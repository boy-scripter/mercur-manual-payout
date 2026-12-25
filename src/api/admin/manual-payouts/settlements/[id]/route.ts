import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { AdminSettlementDto, SettlementResponse } from "../../../../../lib/api-types"
import { requireParam } from "../../../../../lib/request"
import { getAdminSettlement } from "../../../../../lib/settlement-queries"

export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<SettlementResponse<AdminSettlementDto>>
): Promise<void> {
  res.json({ settlement: await getAdminSettlement(req.scope, requireParam(req, "id")) })
}
