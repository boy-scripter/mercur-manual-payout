import type { PaymentMethod, SettlementKind } from "./api-types"

export interface NewSettlementLine {
  readonly payout_id: string | null
  readonly reversal_id: string | null
  readonly order_id: string | null
  readonly amount: number
}

export interface NewSettlement {
  readonly seller_id: string
  readonly seller_name: string
  readonly kind: SettlementKind
  readonly currency_code: string
  readonly gross: number
  readonly debits: number
  readonly deduction: number
  readonly deduction_reason: string | null
  readonly net: number
  readonly method: PaymentMethod
  readonly reference: string | null
  readonly paid_on: string
  readonly note: string | null
  readonly bank_name: string | null
  readonly account_last4: string | null
  readonly created_by: string | null
  readonly lines: readonly NewSettlementLine[]
}
