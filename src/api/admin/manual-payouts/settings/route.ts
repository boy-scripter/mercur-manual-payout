import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { SettingsResponse } from "../../../../lib/api-types"
import { MANUAL_PAYOUT_MODULE } from "../../../../lib/constants"
import { parseInput, settingsSchema } from "../../../../lib/schemas"
import { toSettingsDto } from "../../../../lib/to-dto"
import type { ManualPayoutModuleService } from "../../../../modules/manual-payout"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse<SettingsResponse>): Promise<void> {
  const service = req.scope.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
  res.json({ settings: toSettingsDto(await service.getSettings()) })
}

export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse<SettingsResponse>): Promise<void> {
  const service = req.scope.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
  res.json({ settings: toSettingsDto(await service.saveSettings(parseInput(settingsSchema, req.body))) })
}
