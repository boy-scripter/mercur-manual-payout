import { StepResponse, createStep } from "@medusajs/framework/workflows-sdk"
import { type IPayoutModuleService, MercurModules, type PayoutStatus } from "@mercurjs/types"
import { MANUAL_PAYOUT_MODULE } from "../lib/constants"
import type { NewSettlement } from "../lib/new-settlement"
import type { ManualPayoutModuleService } from "../modules/manual-payout"

export const createSettlementStep = createStep(
  "manual-payout-create-settlement",
  async (input: NewSettlement, { container }) => {
    const service = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
    const { id } = await service.createSettlementWithLines(input)
    return new StepResponse({ id }, id)
  },
  async (id, { container }) => {
    if (!id) return
    await container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE).deleteManualSettlements(id)
  }
)

interface StatusChange {
  readonly ids: readonly string[]
  readonly status: PayoutStatus
}

interface StatusSnapshot {
  readonly id: string
  readonly status: PayoutStatus
}

/** Later refunds need a provider id on a paid payout, so one is added if a crash left it out. */
function withProviderId(id: string, data: Record<string, unknown> | null): Record<string, unknown> {
  const provider = data?.provider
  const hasProviderId = typeof provider === "object" && provider !== null && "id" in provider && !!provider.id
  return hasProviderId ? { ...data } : { ...data, provider: { id: `manual_${id}` } }
}

export const setPayoutStatusStep = createStep(
  "manual-payout-set-payout-status",
  async ({ ids, status }: StatusChange, { container }) => {
    if (ids.length === 0) return new StepResponse(null, [])
    const service = container.resolve<IPayoutModuleService>(MercurModules.PAYOUT)
    const rows = await service.listPayouts({ id: [...ids] }, { take: ids.length })
    await service.updatePayouts(rows.map((row) => ({ id: row.id, status, data: withProviderId(row.id, row.data) })))
    return new StepResponse(null, rows.map((row): StatusSnapshot => ({ id: row.id, status: row.status })))
  },
  async (previous, { container }) => {
    if (!previous?.length) return
    await container.resolve<IPayoutModuleService>(MercurModules.PAYOUT).updatePayouts(previous)
  }
)

export const setReversalStatusStep = createStep(
  "manual-payout-set-reversal-status",
  async ({ ids, status }: StatusChange, { container }) => {
    if (ids.length === 0) return new StepResponse(null, [])
    const service = container.resolve<IPayoutModuleService>(MercurModules.PAYOUT)
    const rows = await service.listPayoutReversals({ id: [...ids] }, { take: ids.length })
    await service.updatePayoutReversals(rows.map((row) => ({ id: row.id, status })))
    return new StepResponse(null, rows.map((row): StatusSnapshot => ({ id: row.id, status: row.status })))
  },
  async (previous, { container }) => {
    if (!previous?.length) return
    await container.resolve<IPayoutModuleService>(MercurModules.PAYOUT).updatePayoutReversals(previous)
  }
)

export interface VoidDetails {
  readonly id: string
  readonly line_ids: readonly string[]
  readonly reason: string
  readonly voided_by: string | null
}

/** Keeps the settlement for the audit trail and frees its payouts and debits. */
export const markSettlementVoidStep = createStep(
  "manual-payout-mark-settlement-void",
  async (input: VoidDetails, { container }) => {
    const service = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
    await service.updateManualSettlements({
      id: input.id,
      status: "voided",
      voided_at: new Date(),
      voided_by: input.voided_by,
      void_reason: input.reason,
    })
    await service.updateManualSettlementLines(input.line_ids.map((id) => ({ id, active: false })))
    return new StepResponse(null, input)
  },
  async (input, { container }) => {
    if (!input) return
    const service = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
    await service.updateManualSettlements({
      id: input.id,
      status: "recorded",
      voided_at: null,
      voided_by: null,
      void_reason: null,
    })
    await service.updateManualSettlementLines(input.line_ids.map((id) => ({ id, active: true })))
  }
)
