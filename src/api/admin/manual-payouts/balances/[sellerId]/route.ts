import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { SellerBalancesResponse } from "../../../../../lib/api-types"
import { getSellerAccount, loadBalances } from "../../../../../lib/balances"
import { requireParam } from "../../../../../lib/request"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse<SellerBalancesResponse>): Promise<void> {
  const owner = await getSellerAccount(req.scope, requireParam(req, "sellerId"))
  if (!owner) {
    res.json({ balances: [], bank_details: null })
    return
  }
  const { balances } = await loadBalances(req.scope, owner)
  res.json({ balances, bank_details: owner.bankDetails })
}
