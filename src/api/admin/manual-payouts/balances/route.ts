import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { BalancesResponse } from "../../../../lib/api-types"
import { loadBalances, toBalanceSummary } from "../../../../lib/balances"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse<BalancesResponse>): Promise<void> {
  const { balances } = await loadBalances(req.scope)
  res.json({ balances: balances.map(toBalanceSummary) })
}
