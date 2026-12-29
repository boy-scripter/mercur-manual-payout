import type { Context } from "@medusajs/framework/types"
import { InjectTransactionManager, MedusaContext, MedusaService } from "@medusajs/framework/utils"
import { SETTINGS_ID } from "../../lib/constants"
import type { NewSettlement } from "../../lib/new-settlement"
import type { SettingsInput } from "../../lib/schemas"
import { ManualPayoutSetting } from "./models/setting"
import { ManualSettlement } from "./models/settlement"
import { ManualSettlementLine } from "./models/settlement-line"

const ISO_DATE_LENGTH = 10

class ManualPayoutModuleService extends MedusaService({ ManualPayoutSetting, ManualSettlement, ManualSettlementLine }) {
  /** The settings row. Created on first use with the current time as the start date. */
  async getSettings() {
    const [existing] = await this.listManualPayoutSettings({ id: SETTINGS_ID })
    return existing ?? (await this.createManualPayoutSettings({ id: SETTINGS_ID, start_date: new Date() }))
  }

  async saveSettings(input: SettingsInput) {
    const current = await this.getSettings()
    const isSameDay = current.start_date.toISOString().slice(0, ISO_DATE_LENGTH) === input.start_date
    // A new start date needs a full re-scan. An unchanged one keeps its exact install time.
    const startChange = isSameDay
      ? {}
      : { start_date: new Date(input.start_date), delivery_cursor: null, refund_cursor: null }
    return await this.updateManualPayoutSettings({
      id: SETTINGS_ID,
      enabled: input.enabled,
      hold_days: input.hold_days,
      check_minutes: input.check_minutes,
      ...startChange,
    })
  }

  /** Saves the settlement and its lines together, or neither. */
  @InjectTransactionManager()
  async createSettlementWithLines(
    input: NewSettlement,
    @MedusaContext() context: Context = {}
  ): Promise<{ readonly id: string }> {
    const { lines, ...settlement } = input
    const { id } = await this.createManualSettlements(settlement, context)
    await this.createManualSettlementLines(lines.map((line) => ({ ...line, settlement_id: id })), context)
    return { id }
  }

  /** How much of each reversal has already been recovered. */
  async getRecoveredAmounts(reversalIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const totals = new Map<string, number>()
    if (reversalIds.length === 0) return totals

    const lines = await this.listManualSettlementLines({ reversal_id: [...reversalIds], active: true }, { take: null })
    for (const line of lines) {
      if (!line.reversal_id) continue
      totals.set(line.reversal_id, (totals.get(line.reversal_id) ?? 0) + Number(line.amount))
    }
    return totals
  }

  async getSettledPayoutIds(payoutIds: readonly string[]): Promise<ReadonlySet<string>> {
    if (payoutIds.length === 0) return new Set()
    const lines = await this.listManualSettlementLines({ payout_id: [...payoutIds], active: true }, { take: null })
    return new Set(lines.flatMap((line) => (line.payout_id ? [line.payout_id] : [])))
  }
}

export default ManualPayoutModuleService
