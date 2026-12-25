import type { MedusaContainer } from "@medusajs/framework/types"
import { createOrderPayoutsWorkflow, createPayoutReversalsWorkflow } from "@mercurjs/core/workflows"
import { type IPayoutModuleService, MercurModules, PayoutStatus } from "@mercurjs/types"
import { z } from "zod"
import type { ManualPayoutModuleService } from "../modules/manual-payout"
import { MANUAL_PAYOUT_MODULE, REQUIRED_FULFILLMENT_STATUS } from "./constants"
import { withSellerLock } from "./locks"
import { chunk, fetchByIds, unique } from "./query"
import { needsRecalculation } from "./refund-rules"

const ORDERS_PER_RUN = 50

const refundOrderRow = z.object({
  id: z.string(),
  seller: z.object({ id: z.string() }).nullish(),
  payment_collections: z
    .array(z.object({ payments: z.array(z.object({ refunds: z.array(z.object({ id: z.string() })).nullish() })).nullish() }))
    .nullish(),
})

const refundPaymentRow = z.object({
  id: z.string(),
  payment_collection: z.object({ order: z.object({ id: z.string() }).nullish() }).nullish(),
})

/**
 * Lowers a payout nobody has paid yet by the refund. Mercur itself leaves a `processing` payout alone, but
 * for this provider `processing` only means "waiting for our transfer", so recalculating it is safe.
 */
async function recalculateUnpaidPayout(container: MedusaContainer, orderId: string, refundIds: readonly string[]): Promise<void> {
  const payouts = container.resolve<IPayoutModuleService>(MercurModules.PAYOUT)
  const manual = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)

  const [payout] = await payouts.listPayouts({ order_id: orderId }, { relations: ["reversals"] })
  if (!payout || !needsRecalculation(payout.status, payout.data, refundIds)) return

  const settled = await manual.getSettledPayoutIds([payout.id])
  // After a voided payment the refund may already be an open debit. Lowering the payout too would count it twice.
  const hasLiveReversal = (payout.reversals ?? []).some(
    (reversal) => reversal.status === PayoutStatus.PROCESSING || reversal.status === PayoutStatus.PAID
  )
  if (settled.has(payout.id) || hasLiveReversal) return

  await payouts.updatePayouts({ id: payout.id, status: PayoutStatus.ON_HOLD })
  await createOrderPayoutsWorkflow(container).run({
    input: { order_ids: [orderId], required_fulfillment_status: REQUIRED_FULFILLMENT_STATUS },
  })
}

/** Applies refunds: an unpaid payout is lowered, a paid one gets a debit to recover from the vendor. */
export async function processRefundedOrders(container: MedusaContainer, orderIds: readonly string[]): Promise<void> {
  const orders = await fetchByIds(container, {
    entity: "order",
    fields: ["id", "seller.id", "payment_collections.payments.refunds.id"],
    ids: orderIds,
    row: refundOrderRow,
  })
  for (const order of orders) {
    const sellerId = order.seller?.id
    if (!sellerId) continue
    const refundIds = (order.payment_collections ?? [])
      .flatMap((collection) => collection.payments ?? [])
      .flatMap((payment) => (payment.refunds ?? []).map((refund) => refund.id))
    await withSellerLock(container, sellerId, () => recalculateUnpaidPayout(container, order.id, refundIds))
  }
  for (const ids of chunk(unique(orderIds), ORDERS_PER_RUN)) {
    await createPayoutReversalsWorkflow(container).run({ input: { order_ids: [...ids] } })
  }
}

export async function getOrderIdsOfPayments(container: MedusaContainer, paymentIds: readonly string[]): Promise<readonly string[]> {
  const payments = await fetchByIds(container, {
    entity: "payment",
    fields: ["id", "payment_collection.order.id"],
    ids: paymentIds,
    row: refundPaymentRow,
  })
  return unique(payments.flatMap((payment) => payment.payment_collection?.order?.id ?? []))
}
