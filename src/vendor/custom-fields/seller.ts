import { defineCustomFieldsConfig } from "@mercurjs/dashboard-sdk"
import { createFormHelper } from "@mercurjs/dashboard-shared"
import { IFSC_MESSAGE } from "../../lib/api-types"
import { isIfscOrEmpty, readBankDetails } from "../../ui/bank-fields"

const form = createFormHelper<unknown>()

// The values are sent as `additional_data` and saved by the plugin's workflow hooks.
const bankFields = {
  bank_name: form.define({
    validation: form.string(),
    type: "text",
    defaultValue: (seller: unknown) => readBankDetails(seller)?.bankName ?? "",
    label: "Bank name",
    placeholder: "HDFC Bank",
  }),
  ifsc: form.define({
    validation: form.string().refine(isIfscOrEmpty, IFSC_MESSAGE),
    type: "text",
    defaultValue: (seller: unknown) => readBankDetails(seller)?.ifsc ?? "",
    label: "IFSC code",
    description: "Needed for bank accounts in India",
    placeholder: "HDFC0001234",
  }),
}

export default defineCustomFieldsConfig({
  model: "seller",
  forms: [
    { zone: "payment-details", fields: bankFields },
    { zone: "onboarding", tab: "payment", fields: bankFields },
  ],
})
