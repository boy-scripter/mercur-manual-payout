import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { SettlementsResponse } from "../../../../lib/api-types"
import { parseInput, settlementListSchema } from "../../../../lib/schemas"
import { getSellerId } from "../../../../lib/seller-context"
import { listSettlements } from "../../../../lib/settlement-queries"
import { toSettlementDto } from "../../../../lib/to-dto"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse<SettlementsResponse>): Promise<void> {
  // The verified vendor id goes last, so a seller_id in the URL can never replace it.
  const input = { ...parseInput(settlementListSchema, req.query), seller_id: getSellerId(req) }
  const { rows, count } = await listSettlements(req.scope, input)
  res.json({ settlements: rows.map(toSettlementDto), count, offset: input.offset, limit: input.limit })
}
