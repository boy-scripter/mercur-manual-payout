import { defineCustomFieldsConfig } from "@mercurjs/dashboard-sdk"
import { SellerBankSection } from "../components/seller-bank-section"

export default defineCustomFieldsConfig({
  model: "seller",
  displays: [{ zone: "payment-details", fields: [{ id: "manual_payout_bank", component: SellerBankSection }] }],
})
