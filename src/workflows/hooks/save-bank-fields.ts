import { StepResponse } from "@medusajs/framework/workflows-sdk"
import { createSellerAccountWorkflow, updateSellerPaymentDetailsWorkflow } from "@mercurjs/core/workflows"
import { saveBankFields } from "../../lib/save-bank-fields"

// Vendor and admin edit forms.
updateSellerPaymentDetailsWorkflow.hooks.paymentDetailsUpdated(async ({ payment_details, additional_data }, { container }) => {
  await saveBankFields(container, { id: payment_details.id }, additional_data)
  return new StepResponse(undefined)
})

// Vendor registration.
createSellerAccountWorkflow.hooks.sellerAccountCreated(async ({ seller, additional_data }, { container }) => {
  await saveBankFields(container, { seller_id: seller.id }, additional_data)
  return new StepResponse(undefined)
})
