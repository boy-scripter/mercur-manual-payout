import type { MedusaContainer } from "@medusajs/framework/types"
import { MercurModules } from "@mercurjs/types"
import { type BankColumns, bankFieldsSchema, toBankColumns } from "./bank-fields"
import { parseInput } from "./schemas"

type PaymentDetailsFilter = { readonly id: string } | { readonly seller_id: string }

/** The part of Mercur's seller service used here. Mercur does not export its type. */
interface PaymentDetailsStore {
  listPaymentDetails(filter: PaymentDetailsFilter): Promise<readonly { readonly id: string; readonly country_code: string | null }[]>
  updatePaymentDetails(data: BankColumns & { readonly id: string }): Promise<unknown>
}

/** Stores the bank name and IFSC that arrived as `additional_data`. */
export async function saveBankFields(container: MedusaContainer, filter: PaymentDetailsFilter, additionalData: unknown): Promise<void> {
  if (!additionalData) return
  const fields = parseInput(bankFieldsSchema, additionalData)
  const store = container.resolve<PaymentDetailsStore>(MercurModules.SELLER)
  const [details] = await store.listPaymentDetails(filter)
  if (!details) return

  const columns = toBankColumns(fields, details.country_code)
  if (Object.keys(columns).length === 0) return
  await store.updatePaymentDetails({ id: details.id, ...columns })
}
