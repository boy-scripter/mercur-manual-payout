import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { AdminSettlementDto, SettlementResponse, SettlementsResponse } from "../../../../lib/api-types"
import { parseInput, paymentSchema, settlementListSchema } from "../../../../lib/schemas"
import { getAdminSettlement, listSettlements } from "../../../../lib/settlement-queries"
import { recordPayment } from "../../../../lib/settlements"
import { toAdminSettlementDto } from "../../../../lib/to-dto"

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<SettlementsResponse<AdminSettlementDto>>
): Promise<void> {
  const input = parseInput(settlementListSchema, req.query)
  const { rows, count } = await listSettlements(req.scope, input)
  res.json({ settlements: rows.map(toAdminSettlementDto), count, offset: input.offset, limit: input.limit })
}

export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<SettlementResponse<AdminSettlementDto>>
): Promise<void> {
  const id = await recordPayment(req.scope, parseInput(paymentSchema, req.body), req.auth_context.actor_id)
  res.status(201).json({ settlement: await getAdminSettlement(req.scope, id) })
}
