import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { ExportResponse } from "../../../../lib/api-types"
import { loadBalances } from "../../../../lib/balances"
import { toCsv } from "../../../../lib/csv"

const ISO_DATE_LENGTH = 10
const HEADER = [
  "Vendor",
  "Vendor ID",
  "Account holder",
  "Bank",
  "Account number",
  "IFSC",
  "Currency",
  "Orders",
  "Due",
  "Refund debits",
  "Amount to pay",
]

/** The list the finance team works from: one row per vendor with something to transfer. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse<ExportResponse>): Promise<void> {
  const { balances, owners } = await loadBalances(req.scope)
  const bankBySeller = new Map(owners.map((owner) => [owner.sellerId, owner.bankDetails]))
  const rows = balances
    .filter((balance) => balance.net > 0)
    .map((balance) => {
      const bank = bankBySeller.get(balance.seller_id)
      return [
        balance.seller_name,
        balance.seller_id,
        bank?.holder_name ?? null,
        bank?.bank_name ?? null,
        bank?.account_number ?? null,
        bank?.ifsc ?? null,
        balance.currency_code.toUpperCase(),
        balance.payout_count,
        balance.due,
        balance.debits,
        balance.net,
      ]
    })
  const today = new Date().toISOString().slice(0, ISO_DATE_LENGTH)
  res.json({ filename: `vendor-payments-due-${today}.csv`, csv: toCsv(HEADER, rows) })
}
