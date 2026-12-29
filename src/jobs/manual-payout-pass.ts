import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { isCheckDue } from "../lib/check-interval"
import { MANUAL_PAYOUT_MODULE } from "../lib/constants"
import { toErrorMessage } from "../lib/errors"
import { runPayoutPass } from "../lib/payout-pass"
import type { ManualPayoutModuleService } from "../modules/manual-payout"

/**
 * Wakes every minute and starts a pass only when the interval saved in the settings has passed.
 * "Check now" in the admin calls runPayoutPass directly, so it ignores the interval.
 */
export default async function manualPayoutPassJob(container: MedusaContainer): Promise<void> {
  try {
    const settings = await container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE).getSettings()
    if (!settings.enabled || !isCheckDue(settings.last_run_at, settings.check_minutes, new Date())) return
    await runPayoutPass(container)
  } catch (error) {
    // Also saved in the settings, where the admin page shows it. The next run repeats the pass.
    container.resolve(ContainerRegistrationKeys.LOGGER).warn(`[manual-payout] job: ${toErrorMessage(error)}`)
  }
}

export const config = {
  name: "manual-payout-pass",
  // Only how often the saved interval is checked. The real interval is `check_minutes` in the settings.
  schedule: "* * * * *",
}
