import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { createPayoutReversalsWorkflow } from "@mercurjs/core/workflows"
import type { ManualPayoutModuleService } from "../modules/manual-payout"
import { recordSettlementWorkflow, voidSettlementWorkflow } from "../workflows"
import { BANK_TRANSFER_METHODS, type PaymentMethod, type SellerBalanceDto } from "./api-types"
import { type PayoutAccountOwner, canReceiveBankTransfer, getSellerAccount, loadBalances } from "./balances"
import { MANUAL_PAYOUT_MODULE } from "./constants"
import { conflict, invalidInput, notFound, toErrorMessage } from "./errors"
import { withSellerLock } from "./locks"
import { fromMinor, hasValidPrecision, toMinor } from "./money"
import type { NewSettlement, NewSettlementLine } from "./new-settlement"
import { unique } from "./query"
import type { PaymentInput, RepaymentInput } from "./schemas"
import { type AppliedDebit, type Debit, applyDebits, planSettlement } from "./settlement-plan"

const VISIBLE_ACCOUNT_DIGITS = 4

interface SellerPosition {
  readonly owner: PayoutAccountOwner
  readonly balance: SellerBalanceDto
}

async function loadPosition(container: MedusaContainer, sellerId: string, currency: string): Promise<SellerPosition> {
  const owner = await getSellerAccount(container, sellerId)
  if (!owner) throw notFound("This vendor has no payout account yet")

  const { balances } = await loadBalances(container, owner)
  const balance = balances.find((row) => row.currency_code === currency)
  if (!balance) throw conflict("Nothing is open for this vendor. Refresh the page.")
  return { owner, balance }
}

async function assertNewReference(container: MedusaContainer, reference: string | null): Promise<void> {
  if (!reference) return
  const service = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
  const [existing] = await service.listManualSettlements({ reference, status: "recorded" }, { take: 1 })
  if (existing) throw conflict(`Reference ${reference} is already used for a payment to ${existing.seller_name}`)
}

function assertPrecision(amount: number, currency: string): void {
  if (!hasValidPrecision(amount, currency)) throw invalidInput("The amount has too many decimal places")
}

function assertCanPay(owner: PayoutAccountOwner, method: PaymentMethod, net: number): void {
  const needsBankDetails = net > 0 && BANK_TRANSFER_METHODS.includes(method)
  if (needsBankDetails && !canReceiveBankTransfer(owner.bankDetails)) {
    throw invalidInput("The vendor's account holder, account number or IFSC is missing or not valid")
  }
}

const toDebits = (balance: SellerBalanceDto): readonly Debit[] =>
  balance.open_debits.map((debit) => ({
    reversalId: debit.id,
    remaining: toMinor(debit.remaining, balance.currency_code),
  }))

function toDebitLines(balance: SellerBalanceDto, applied: readonly AppliedDebit[]): readonly NewSettlementLine[] {
  const orderByDebit = new Map(balance.open_debits.map((debit) => [debit.id, debit.order_id]))
  return applied.map((debit) => ({
    payout_id: null,
    reversal_id: debit.reversalId,
    order_id: orderByDebit.get(debit.reversalId) ?? null,
    amount: fromMinor(debit.amount, balance.currency_code),
  }))
}

const getClearedIds = (applied: readonly AppliedDebit[]): readonly string[] =>
  applied.filter((debit) => debit.isCleared).map((debit) => debit.reversalId)

/** What both kinds of settlement save about the vendor, the account and the admin. */
function toCommonFields(owner: PayoutAccountOwner, input: PaymentInput | RepaymentInput, adminId: string | null) {
  return {
    seller_id: owner.sellerId,
    seller_name: owner.sellerName,
    currency_code: input.currency_code,
    method: input.method,
    reference: input.reference ?? null,
    paid_on: input.paid_on,
    note: input.note ?? null,
    created_by: adminId,
  }
}

/** A refund that waited for this payout to be paid becomes a debit now. The next pass retries on failure. */
async function createWaitingDebits(container: MedusaContainer, orderIds: readonly string[]): Promise<void> {
  try {
    await createPayoutReversalsWorkflow(container).run({ input: { order_ids: unique(orderIds) } })
  } catch (error) {
    const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
    logger.warn(`[manual-payout] refunds will be retried by the next pass: ${toErrorMessage(error)}`)
  }
}

/** Records one bank transfer that pays the selected payouts of a vendor. */
export async function recordPayment(container: MedusaContainer, input: PaymentInput, adminId: string | null): Promise<string> {
  return await withSellerLock(container, input.seller_id, async () => {
    const currency = input.currency_code
    const { owner, balance } = await loadPosition(container, input.seller_id, currency)

    const selectedIds = new Set(input.payout_ids)
    const selected = balance.payouts.filter((payout) => selectedIds.has(payout.id))
    if (selected.length !== selectedIds.size) {
      throw conflict("Some selected payouts are already paid or have changed. Refresh and try again.")
    }

    assertPrecision(input.deduction, currency)
    const credits = selected.map((payout) => ({ payoutId: payout.id, amount: toMinor(payout.amount, currency) }))
    const plan = planSettlement(credits, toDebits(balance), toMinor(input.deduction, currency))
    if (plan.net !== toMinor(input.expected_net, currency)) {
      throw conflict(`The amount to pay is now ${fromMinor(plan.net, currency)}. Refresh and check it before you record the payment.`)
    }
    assertCanPay(owner, input.method, plan.net)
    await assertNewReference(container, input.reference ?? null)

    const settlement: NewSettlement = {
      ...toCommonFields(owner, input, adminId),
      kind: "payment",
      gross: fromMinor(plan.gross, currency),
      debits: fromMinor(plan.debitTotal, currency),
      deduction: fromMinor(plan.deduction, currency),
      deduction_reason: input.deduction_reason ?? null,
      net: fromMinor(plan.net, currency),
      bank_name: owner.bankDetails?.bank_name ?? null,
      account_last4: owner.bankDetails?.account_number?.slice(-VISIBLE_ACCOUNT_DIGITS) ?? null,
      lines: [
        ...selected.map((payout) => ({
          payout_id: payout.id,
          reversal_id: null,
          order_id: payout.order_id,
          amount: payout.amount,
        })),
        ...toDebitLines(balance, plan.appliedDebits),
      ],
    }
    const { result } = await recordSettlementWorkflow(container).run({
      input: {
        settlement,
        payout_ids: selected.map((payout) => payout.id),
        cleared_reversal_ids: getClearedIds(plan.appliedDebits),
      },
    })
    await createWaitingDebits(container, selected.flatMap((payout) => payout.order_id ?? []))
    return result.id
  })
}

/** Records money a vendor sent back for refunds, instead of taking it off their next payment. */
export async function recordRepayment(container: MedusaContainer, input: RepaymentInput, adminId: string | null): Promise<string> {
  return await withSellerLock(container, input.seller_id, async () => {
    const currency = input.currency_code
    const { owner, balance } = await loadPosition(container, input.seller_id, currency)

    assertPrecision(input.amount, currency)
    const amount = toMinor(input.amount, currency)
    if (amount > toMinor(balance.debits, currency)) {
      throw invalidInput(`The vendor only owes ${balance.debits}`)
    }
    await assertNewReference(container, input.reference)

    const applied = applyDebits(toDebits(balance), amount)
    const { result } = await recordSettlementWorkflow(container).run({
      input: {
        settlement: {
          ...toCommonFields(owner, input, adminId),
          kind: "repayment",
          gross: 0,
          debits: input.amount,
          deduction: 0,
          deduction_reason: null,
          net: input.amount,
          bank_name: null,
          account_last4: null,
          lines: toDebitLines(balance, applied),
        },
        payout_ids: [],
        cleared_reversal_ids: getClearedIds(applied),
      },
    })
    return result.id
  })
}

interface VoidInput {
  readonly id: string
  readonly reason: string
  readonly adminId: string | null
}

/** Reopens everything a settlement covered, for a bounced transfer or a typing mistake. */
export async function voidSettlement(container: MedusaContainer, { id, reason, adminId }: VoidInput): Promise<void> {
  const service = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
  const { seller_id: sellerId } = await service.retrieveManualSettlement(id)

  await withSellerLock(container, sellerId, async () => {
    const settlement = await service.retrieveManualSettlement(id, { relations: ["lines"] })
    if (settlement.status === "voided") throw conflict("This payment is already voided")

    await voidSettlementWorkflow(container).run({
      input: {
        details: { id, reason, voided_by: adminId, line_ids: settlement.lines.map((line) => line.id) },
        seller_id: sellerId,
        payout_ids: settlement.lines.flatMap((line) => line.payout_id ?? []),
        reversal_ids: settlement.lines.flatMap((line) => line.reversal_id ?? []),
      },
    })
  })
}
