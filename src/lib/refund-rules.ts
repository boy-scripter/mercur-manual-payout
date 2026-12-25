import { PayoutStatus } from "@mercurjs/types"
import { z } from "zod"

const absorbedSchema = z.object({ absorbed_refund_ids: z.array(z.string()).nullish() }).nullish()

/** True when a payout is waiting for the bank transfer and was calculated without one of these refunds. */
export function needsRecalculation(status: PayoutStatus, data: unknown, refundIds: readonly string[]): boolean {
  if (status !== PayoutStatus.PROCESSING) return false
  const absorbed = new Set(absorbedSchema.parse(data)?.absorbed_refund_ids ?? [])
  return refundIds.some((id) => !absorbed.has(id))
}
