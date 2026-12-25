import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { getOrderIdsOfPayments, processRefundedOrders } from "../lib/refunds"

/** Updates the vendor's balance right after a refund. The scheduled pass catches any refund missed here. */
export default async function paymentRefundedHandler({ event, container }: SubscriberArgs<{ id: string }>): Promise<void> {
  const orderIds = await getOrderIdsOfPayments(container, [event.data.id])
  await processRefundedOrders(container, orderIds)
}

export const config: SubscriberConfig = {
  event: "payment.refunded",
  context: { subscriberId: "manual-payout-payment-refunded" },
}
