import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { SettlementResponse } from "../../../../../lib/api-types"
import { requireParam } from "../../../../../lib/request"
import { getSellerId } from "../../../../../lib/seller-context"
import { getVendorSettlement } from "../../../../../lib/settlement-queries"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse<SettlementResponse>): Promise<void> {
  res.json({ settlement: await getVendorSettlement(req.scope, requireParam(req, "id"), getSellerId(req)) })
}
