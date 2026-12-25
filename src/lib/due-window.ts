const DAY_MS = 24 * 60 * 60 * 1000
/** Deliveries are re-read this far back, in case one was saved late. Paid orders are skipped, so it is safe. */
const OVERLAP_DAYS = 2

export interface ScanWindow {
  readonly from: Date
  /** Deliveries up to here have completed the hold period. */
  readonly cutoff: Date
}

interface WindowInput {
  readonly now: Date
  readonly holdDays: number
  readonly startDate: Date
  readonly cursor: Date | null
}

export function getScanWindow({ now, holdDays, startDate, cursor }: WindowInput): ScanWindow {
  const cutoff = new Date(now.getTime() - holdDays * DAY_MS)
  return { from: getOverlapStart(startDate, cursor), cutoff }
}

export function getOverlapStart(startDate: Date, cursor: Date | null): Date {
  if (!cursor) return startDate
  return new Date(Math.max(startDate.getTime(), cursor.getTime() - OVERLAP_DAYS * DAY_MS))
}

interface QuantityRow {
  readonly quantity: number
}

export interface OrderDelivery {
  readonly status: string | null
  readonly canceled_at: Date | null
  readonly items: readonly QuantityRow[]
  readonly fulfillments: readonly {
    readonly canceled_at: Date | null
    readonly delivered_at: Date | null
    readonly items: readonly QuantityRow[]
  }[]
}

export type OrderReadiness = "due" | "canceled" | "incomplete" | "in_hold" | "before_start"

const sumQuantity = (items: readonly QuantityRow[]): number => items.reduce((total, item) => total + item.quantity, 0)

/** The hold period runs from the last delivery, so a split shipment is not paid after its first parcel. */
export function getOrderReadiness(order: OrderDelivery, startDate: Date, cutoff: Date): OrderReadiness {
  if (order.canceled_at || order.status === "canceled") return "canceled"

  const delivered = order.fulfillments.filter((row) => !row.canceled_at && row.delivered_at)
  const deliveredQuantity = sumQuantity(delivered.flatMap((row) => row.items))
  const isFullyDelivered = delivered.length > 0 && deliveredQuantity >= sumQuantity(order.items)
  if (!isFullyDelivered) return "incomplete"

  const lastDelivery = Math.max(...delivered.map((row) => row.delivered_at?.getTime() ?? 0))
  if (lastDelivery < startDate.getTime()) return "before_start"
  return lastDelivery <= cutoff.getTime() ? "due" : "in_hold"
}
