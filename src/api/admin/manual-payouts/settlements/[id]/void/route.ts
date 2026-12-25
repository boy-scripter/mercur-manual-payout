import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { AdminSettlementDto, SettlementResponse } from "../../../../../../lib/api-types"
import { requireParam } from "../../../../../../lib/request"
import { parseInput, voidSchema } from "../../../../../../lib/schemas"
import { getAdminSettlement } from "../../../../../../lib/settlement-queries"
import { voidSettlement } from "../../../../../../lib/settlements"

export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<SettlementResponse<AdminSettlementDto>>
): Promise<void> {
  const id = requireParam(req, "id")
  const { reason } = parseInput(voidSchema, req.body)
  await voidSettlement(req.scope, { id, reason, adminId: req.auth_context.actor_id })
  res.json({ settlement: await getAdminSettlement(req.scope, id) })
}
