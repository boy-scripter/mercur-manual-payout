import { WorkflowResponse, createWorkflow, transform } from "@medusajs/framework/workflows-sdk"
import { emitEventStep } from "@medusajs/medusa/core-flows"
import { PayoutStatus } from "@mercurjs/types"
import { ManualPayoutEvents } from "../lib/constants"
import type { NewSettlement } from "../lib/new-settlement"
import {
  type VoidDetails,
  createSettlementStep,
  markSettlementVoidStep,
  setPayoutStatusStep,
  setReversalStatusStep,
} from "./steps"

export interface RecordSettlementInput {
  readonly settlement: NewSettlement
  readonly payout_ids: readonly string[]
  /** Debits with nothing left to recover after this settlement. */
  readonly cleared_reversal_ids: readonly string[]
}

/** Saves a bank transfer and marks what it covers as paid. All of it is undone if one step fails. */
export const recordSettlementWorkflow = createWorkflow(
  "manual-payout-record-settlement",
  function (input: RecordSettlementInput) {
    const settlement = createSettlementStep(input.settlement)
    setPayoutStatusStep({ ids: input.payout_ids, status: PayoutStatus.PAID })
    setReversalStatusStep({ ids: input.cleared_reversal_ids, status: PayoutStatus.PAID })
    emitEventStep({
      eventName: ManualPayoutEvents.SETTLEMENT_RECORDED,
      data: transform({ settlement, input }, (data) => ({
        id: data.settlement.id,
        seller_id: data.input.settlement.seller_id,
      })),
    })
    return new WorkflowResponse(settlement)
  }
)

export interface VoidSettlementInput {
  readonly details: VoidDetails
  readonly seller_id: string
  readonly payout_ids: readonly string[]
  readonly reversal_ids: readonly string[]
}

/** Undoes a wrongly recorded or bounced transfer: its payouts and debits are open again. */
export const voidSettlementWorkflow = createWorkflow(
  "manual-payout-void-settlement",
  function (input: VoidSettlementInput) {
    markSettlementVoidStep(input.details)
    setPayoutStatusStep({ ids: input.payout_ids, status: PayoutStatus.PROCESSING })
    setReversalStatusStep({ ids: input.reversal_ids, status: PayoutStatus.PROCESSING })
    emitEventStep({
      eventName: ManualPayoutEvents.SETTLEMENT_VOIDED,
      data: transform({ input }, (data) => ({ id: data.input.details.id, seller_id: data.input.seller_id })),
    })
    return new WorkflowResponse(input.details)
  }
)
