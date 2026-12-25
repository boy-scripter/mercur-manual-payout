import type { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { type IPayoutModuleService, MercurModules } from "@mercurjs/types"
import { PROVIDER_PROBE_ID, PROVIDER_PROBE_KEY } from "./constants"

async function isManualProviderActive(service: IPayoutModuleService): Promise<boolean> {
  try {
    const answer = await service.getWebhookActionAndData({ data: { [PROVIDER_PROBE_KEY]: true }, rawData: "", headers: {} })
    return answer.data?.id === PROVIDER_PROBE_ID
  } catch {
    // Another provider rejecting our unsigned probe also means the manual provider is not the active one.
    return false
  }
}

/**
 * Stops before any payout is created when the provider is not registered. Mercur would otherwise use its
 * built-in `system` provider, which marks every payout as paid without anybody sending money.
 */
export async function assertManualProvider(container: MedusaContainer): Promise<void> {
  const service = container.resolve<IPayoutModuleService>(MercurModules.PAYOUT)
  if (await isManualProviderActive(service)) return
  throw new MedusaError(
    MedusaError.Types.NOT_ALLOWED,
    "The manual payout provider is not registered in medusa-config.ts, so no payouts were created. See the plugin README."
  )
}
