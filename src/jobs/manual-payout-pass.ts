import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { toErrorMessage } from "../lib/errors"
import { runPayoutPass } from "../lib/payout-pass"

export default async function manualPayoutPassJob(container: MedusaContainer): Promise<void> {
  try {
    await runPayoutPass(container)
  } catch (error) {
    // Also saved in the settings, where the admin page shows it. The next run repeats the pass.
    container.resolve(ContainerRegistrationKeys.LOGGER).warn(`[manual-payout] job: ${toErrorMessage(error)}`)
  }
}

export const config = {
  name: "manual-payout-pass",
  schedule: "*/15 * * * *",
}
