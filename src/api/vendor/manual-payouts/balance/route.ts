import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { VendorBalancesResponse } from "../../../../lib/api-types"
import { getSellerAccount, loadBalances } from "../../../../lib/balances"
import { getSellerId } from "../../../../lib/seller-context"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse<VendorBalancesResponse>): Promise<void> {
  const owner = await getSellerAccount(req.scope, getSellerId(req))
  const balances = owner ? (await loadBalances(req.scope, owner)).balances : []
  res.json({ balances })
}
