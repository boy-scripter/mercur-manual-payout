import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { AdminSettlementDto, SettlementResponse } from "../../../../lib/api-types"
import { parseInput, repaymentSchema } from "../../../../lib/schemas"
import { getAdminSettlement } from "../../../../lib/settlement-queries"
import { recordRepayment } from "../../../../lib/settlements"

export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<SettlementResponse<AdminSettlementDto>>
): Promise<void> {
  const id = await recordRepayment(req.scope, parseInput(repaymentSchema, req.body), req.auth_context.actor_id)
  res.status(201).json({ settlement: await getAdminSettlement(req.scope, id) })
}
