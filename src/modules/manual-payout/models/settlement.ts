import { model } from "@medusajs/framework/utils"
import { PAYMENT_METHODS } from "../../../lib/api-types"
import { ManualSettlementLine } from "./settlement-line"

/** One real movement of money: a transfer to a vendor, or a vendor paying a refund share back. */
export const ManualSettlement = model
  .define("manual_settlement", {
    id: model.id({ prefix: "mpstl" }).primaryKey(),
    seller_id: model.text(),
    seller_name: model.text(),
    kind: model.enum(["payment", "repayment"]),
    status: model.enum(["recorded", "voided"]).default("recorded"),
    currency_code: model.text(),
    gross: model.bigNumber(),
    debits: model.bigNumber(),
    deduction: model.bigNumber(),
    deduction_reason: model.text().nullable(),
    net: model.bigNumber(),
    method: model.enum([...PAYMENT_METHODS]),
    reference: model.text().nullable(),
    paid_on: model.text(),
    note: model.text().nullable(),
    bank_name: model.text().nullable(),
    account_last4: model.text().nullable(),
    created_by: model.text().nullable(),
    voided_at: model.dateTime().nullable(),
    voided_by: model.text().nullable(),
    void_reason: model.text().nullable(),
    lines: model.hasMany(() => ManualSettlementLine, { mappedBy: "settlement" }),
  })
  .cascades({ delete: ["lines"] })
  .indexes([
    { name: "IDX_manual_settlement_seller", on: ["seller_id", "created_at"], where: "deleted_at IS NULL" },
    {
      name: "IDX_manual_settlement_reference",
      on: ["reference"],
      unique: true,
      where: "deleted_at IS NULL AND reference IS NOT NULL AND status = 'recorded'",
    },
  ])
