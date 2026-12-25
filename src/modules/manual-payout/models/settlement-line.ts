import { model } from "@medusajs/framework/utils"
import { ManualSettlement } from "./settlement"

/** What a settlement paid (a payout) or recovered (a payout reversal). Voiding sets `active` to false. */
export const ManualSettlementLine = model
  .define("manual_settlement_line", {
    id: model.id({ prefix: "mpline" }).primaryKey(),
    payout_id: model.text().nullable(),
    reversal_id: model.text().nullable(),
    order_id: model.text().nullable(),
    amount: model.bigNumber(),
    active: model.boolean().default(true),
    settlement: model.belongsTo(() => ManualSettlement, { mappedBy: "lines" }),
  })
  .indexes([
    {
      // The last line of defence against paying the same order twice.
      name: "IDX_manual_settlement_line_payout",
      on: ["payout_id"],
      unique: true,
      where: "deleted_at IS NULL AND payout_id IS NOT NULL AND active",
    },
    {
      name: "IDX_manual_settlement_line_reversal",
      on: ["reversal_id"],
      where: "deleted_at IS NULL AND reversal_id IS NOT NULL",
    },
  ])
