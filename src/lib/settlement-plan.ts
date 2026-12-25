import { invalidInput } from "./errors"

/** All amounts in this file are whole minor units. */
export interface Credit {
  readonly payoutId: string
  readonly amount: number
}

export interface Debit {
  readonly reversalId: string
  /** What is still to be recovered from the vendor. */
  readonly remaining: number
}

export interface AppliedDebit {
  readonly reversalId: string
  readonly amount: number
  /** True when nothing is left to recover after this settlement. */
  readonly isCleared: boolean
}

export interface SettlementPlan {
  readonly gross: number
  readonly debitTotal: number
  readonly deduction: number
  readonly net: number
  readonly appliedDebits: readonly AppliedDebit[]
}

/** Uses up to `available` to clear debits, oldest first. The last one may be cleared partly. */
export function applyDebits(debits: readonly Debit[], available: number): readonly AppliedDebit[] {
  const applied: AppliedDebit[] = []
  let left = available
  for (const debit of debits) {
    const amount = Math.min(debit.remaining, left)
    if (amount <= 0) continue
    applied.push({ reversalId: debit.reversalId, amount, isCleared: amount === debit.remaining })
    left -= amount
  }
  return applied
}

const sumAmounts = (rows: readonly { readonly amount: number }[]): number =>
  rows.reduce((total, row) => total + row.amount, 0)

/**
 * Works out one bank transfer: payouts, minus the manual deduction, minus open refund debits.
 * Debits larger than what is left are carried to the next payment, so `net` is never negative.
 */
export function planSettlement(credits: readonly Credit[], debits: readonly Debit[], deduction: number): SettlementPlan {
  if (credits.length === 0) throw invalidInput("Select at least one payout to pay")

  const gross = sumAmounts(credits)
  if (deduction < 0) throw invalidInput("The deduction cannot be negative")
  if (deduction > gross) throw invalidInput("The deduction cannot be more than the selected payouts")

  const appliedDebits = applyDebits(debits, gross - deduction)
  const debitTotal = sumAmounts(appliedDebits)
  return { gross, debitTotal, deduction, net: gross - deduction - debitTotal, appliedDebits }
}
