import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { createOrderPayoutsWorkflow, createPayoutAccountWorkflow, processPayoutWorkflow } from "@mercurjs/core/workflows"
import { PayoutStatus } from "@mercurjs/types"
import { z } from "zod"
import type { ManualPayoutModuleService } from "../modules/manual-payout"
import { MANUAL_PAYOUT_MODULE, REQUIRED_FULFILLMENT_STATUS, SETTINGS_ID } from "./constants"
import { type OrderReadiness, getOrderReadiness, getOverlapStart, getScanWindow } from "./due-window"
import { toErrorMessage } from "./errors"
import { withPassLock } from "./locks"
import { assertManualProvider } from "./provider-check"
import { amountValue, chunk, dateValue, fetchAll, fetchByIds, unique } from "./query"
import { getOrderIdsOfPayments, processRefundedOrders } from "./refunds"

const ORDERS_PER_RUN = 50

const quantityRow = z.object({ quantity: amountValue })
const orderRow = z.object({
  id: z.string(),
  status: z.string().nullable(),
  canceled_at: dateValue.nullable(),
  items: z.array(quantityRow),
  fulfillments: z.array(
    z.object({ canceled_at: dateValue.nullable(), delivered_at: dateValue.nullable(), items: z.array(quantityRow) })
  ),
  seller: z.object({ id: z.string(), payout_account: z.object({ id: z.string() }).nullish() }).nullish(),
})

const ORDER_FIELDS = [
  "id",
  "status",
  "canceled_at",
  "items.id",
  "items.quantity",
  "fulfillments.canceled_at",
  "fulfillments.delivered_at",
  "fulfillments.items.quantity",
  "seller.id",
  "seller.payout_account.id",
]

interface Period {
  readonly from: Date
  readonly cutoff: Date
  readonly startDate: Date
}

type OrderRow = z.infer<typeof orderRow>

// An incomplete order gets a payout on hold, so it is looked at again on every pass until it is delivered.
const NEW_ORDER_READINESS: readonly OrderReadiness[] = ["due", "incomplete"]
// Mercur aborts the payout of a canceled order. The rest stay on hold, which enforces the hold period.
const HELD_ORDER_READINESS: readonly OrderReadiness[] = ["due", "canceled"]

async function listOrderIdsWithPayoutStatus(container: MedusaContainer, status: readonly PayoutStatus[]): Promise<readonly string[]> {
  const rows = await fetchAll(container, {
    entity: "payout",
    fields: ["id", "order_id"],
    filters: { status: [...status] },
    row: z.object({ id: z.string(), order_id: z.string().nullable() }),
  })
  return rows.flatMap((row) => row.order_id ?? [])
}

async function listDeliveredOrderIds(container: MedusaContainer, period: Period): Promise<readonly string[]> {
  const rows = await fetchAll(container, {
    entity: "fulfillment",
    fields: ["id", "order.id"],
    filters: { delivered_at: { $gte: period.from.toISOString(), $lte: period.cutoff.toISOString() } },
    row: z.object({ id: z.string(), order: z.object({ id: z.string() }).nullish() }),
  })
  return unique(rows.flatMap((row) => row.order?.id ?? []))
}

/** One broken order or vendor must not stop everyone else's payouts. */
async function collectFailure(failures: string[], label: string, job: () => Promise<unknown>): Promise<void> {
  try {
    await job()
  } catch (error) {
    failures.push(`${label}: ${toErrorMessage(error)}`)
  }
}

/** Mercur creates no payout for a vendor without a payout account, so the plugin opens it for them. */
async function ensurePayoutAccounts(container: MedusaContainer, orders: readonly OrderRow[], failures: string[]): Promise<void> {
  const sellerIds = unique(orders.flatMap((order) => (order.seller && !order.seller.payout_account ? order.seller.id : [])))
  for (const sellerId of sellerIds) {
    await collectFailure(failures, `payout account of ${sellerId}`, () =>
      createPayoutAccountWorkflow(container).run({ input: { seller_id: sellerId } })
    )
  }
}

async function createDuePayouts(container: MedusaContainer, period: Period): Promise<void> {
  const heldIds = new Set(await listOrderIdsWithPayoutStatus(container, [PayoutStatus.ON_HOLD, PayoutStatus.FAILED]))
  const deliveredIds = await listDeliveredOrderIds(container, period)
  const orders = await fetchByIds(container, {
    entity: "order",
    fields: ORDER_FIELDS,
    ids: [...heldIds, ...deliveredIds],
    row: orderRow,
  })
  const ready = orders.filter((order) => {
    const accepted = heldIds.has(order.id) ? HELD_ORDER_READINESS : NEW_ORDER_READINESS
    return accepted.includes(getOrderReadiness(order, period.startDate, period.cutoff))
  })

  const failures: string[] = []
  await ensurePayoutAccounts(container, ready, failures)
  for (const batch of chunk(ready, ORDERS_PER_RUN)) {
    await createPayoutsOf(container, batch.map((order) => order.id), failures)
  }
  // Thrown last, so the pass is marked failed and starts from the same point next time.
  if (failures.length > 0) throw new Error(failures.join("; "))
}

async function createPayoutsOf(container: MedusaContainer, orderIds: readonly string[], failures: string[]): Promise<void> {
  const run = (ids: readonly string[]) =>
    createOrderPayoutsWorkflow(container).run({
      input: { order_ids: [...ids], required_fulfillment_status: REQUIRED_FULFILLMENT_STATUS },
    })
  try {
    await run(orderIds)
  } catch {
    // Find the order that broke the batch by running them one by one.
    for (const id of orderIds) await collectFailure(failures, `order ${id}`, () => run([id]))
  }
}

/** Finishes payouts that a crash left between "created" and "handed to the provider". */
async function resumePendingPayouts(container: MedusaContainer): Promise<void> {
  const rows = await fetchAll(container, {
    entity: "payout",
    fields: ["id"],
    filters: { status: PayoutStatus.PENDING },
    row: z.object({ id: z.string() }),
  })
  if (rows.length === 0) return
  await processPayoutWorkflow(container).run({ input: { payout_ids: rows.map((row) => row.id) } })
}

async function applyRefunds(container: MedusaContainer, from: Date): Promise<void> {
  const refunds = await fetchAll(container, {
    entity: "refund",
    fields: ["id", "payment_id"],
    filters: { created_at: { $gte: from.toISOString() } },
    row: z.object({ id: z.string(), payment_id: z.string() }),
  })
  const heldReversals = await fetchAll(container, {
    entity: "payout_reversal",
    fields: ["id", "payout.order_id"],
    filters: { status: [PayoutStatus.ON_HOLD, PayoutStatus.FAILED] },
    row: z.object({ id: z.string(), payout: z.object({ order_id: z.string().nullable() }).nullish() }),
  })
  const refundedIds = await getOrderIdsOfPayments(container, refunds.map((refund) => refund.payment_id))
  const heldIds = heldReversals.flatMap((reversal) => reversal.payout?.order_id ?? [])
  await processRefundedOrders(container, unique([...refundedIds, ...heldIds]))
}

/**
 * Finds orders that completed the hold period and lists them for payment, then applies refunds.
 * Safe to run at any time: an order gets one payout only, and a failed pass is repeated from the same point.
 */
export async function runPayoutPass(container: MedusaContainer, now: Date = new Date()): Promise<{ readonly ran: boolean }> {
  const manual = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
  return await withPassLock(container, async () => {
    const settings = await manual.getSettings()
    if (!settings.enabled) return { ran: false }

    const startDate = settings.start_date
    const window = getScanWindow({ now, holdDays: settings.hold_days, startDate, cursor: settings.delivery_cursor })
    try {
      await assertManualProvider(container)
      await resumePendingPayouts(container)
      await createDuePayouts(container, { ...window, startDate })
      await applyRefunds(container, getOverlapStart(startDate, settings.refund_cursor))
    } catch (error) {
      const message = toErrorMessage(error)
      container.resolve(ContainerRegistrationKeys.LOGGER).error(`[manual-payout] pass failed: ${message}`)
      await manual.updateManualPayoutSettings({ id: SETTINGS_ID, last_run_at: now, last_error: message })
      throw error
    }
    await manual.updateManualPayoutSettings({
      id: SETTINGS_ID,
      delivery_cursor: window.cutoff,
      refund_cursor: now,
      last_run_at: now,
      last_error: null,
    })
    return { ran: true }
  })
}
