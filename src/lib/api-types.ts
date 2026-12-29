/** Shapes shared by the API routes and both panels. No server imports here: the panels bundle this file. */
export const PAYMENT_METHODS = ["neft", "rtgs", "imps", "upi", "cheque", "cash", "other"] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  neft: "NEFT",
  rtgs: "RTGS",
  imps: "IMPS",
  upi: "UPI",
  cheque: "Cheque",
  cash: "Cash",
  other: "Other",
}

/** These cannot be sent without an account number and IFSC. */
export const BANK_TRANSFER_METHODS: readonly PaymentMethod[] = ["neft", "rtgs", "imps"]

export const INDIA = "in"
/** Four letters, a zero, then six letters or digits. */
export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/i
export const IFSC_MESSAGE = "Enter a valid 11-character IFSC, for example HDFC0001234"

export interface BankDetailsDto {
  readonly holder_name: string | null
  readonly bank_name: string | null
  readonly account_number: string | null
  /** Stored in Mercur's `routing_number` column. This plugin adds the IFSC field to the forms. */
  readonly ifsc: string | null
  readonly updated_at: string | null
}

export interface BalanceDto {
  readonly seller_id: string
  readonly seller_name: string
  readonly currency_code: string
  readonly payout_count: number
  readonly due: number
  readonly debits: number
  /** What paying everything due would transfer today. Debits above `due` are carried forward. */
  readonly net: number
  readonly has_bank_details: boolean
}

export interface DuePayoutDto {
  readonly id: string
  readonly display_id: number | null
  readonly order_id: string | null
  readonly amount: number
  readonly created_at: string
}

export interface OpenDebitDto {
  readonly id: string
  readonly payout_id: string
  readonly order_id: string | null
  readonly amount: number
  readonly remaining: number
  readonly created_at: string
}

export interface SellerBalanceDto extends BalanceDto {
  readonly payouts: readonly DuePayoutDto[]
  readonly open_debits: readonly OpenDebitDto[]
}

export type SettlementKind = "payment" | "repayment"
export type SettlementStatus = "recorded" | "voided"

export interface SettlementLineDto {
  readonly id: string
  readonly type: "payout" | "reversal"
  readonly order_id: string | null
  readonly amount: number
}

export interface SettlementDto {
  readonly id: string
  readonly seller_id: string
  readonly seller_name: string
  readonly kind: SettlementKind
  readonly status: SettlementStatus
  readonly currency_code: string
  readonly gross: number
  readonly debits: number
  readonly deduction: number
  readonly deduction_reason: string | null
  readonly net: number
  readonly method: PaymentMethod
  readonly reference: string | null
  readonly paid_on: string
  readonly bank_name: string | null
  readonly account_last4: string | null
  readonly void_reason: string | null
  readonly voided_at: string | null
  readonly created_at: string
}

/** Adds the internal fields. Never sent to vendors. */
export interface AdminSettlementDto extends SettlementDto {
  readonly note: string | null
  readonly created_by: string | null
  readonly voided_by: string | null
}

export interface SettingsDto {
  readonly enabled: boolean
  readonly hold_days: number
  /** Minutes between scheduled passes. */
  readonly check_minutes: number
  readonly start_date: string
  readonly last_run_at: string | null
  readonly last_error: string | null
}

export interface BalancesResponse {
  readonly balances: readonly BalanceDto[]
}

export interface SellerBalancesResponse {
  readonly balances: readonly SellerBalanceDto[]
  readonly bank_details: BankDetailsDto | null
}

export interface VendorBalancesResponse {
  readonly balances: readonly SellerBalanceDto[]
}

export interface SettlementsResponse<T extends SettlementDto = SettlementDto> {
  readonly settlements: readonly T[]
  readonly count: number
  readonly offset: number
  readonly limit: number
}

export interface SettlementResponse<T extends SettlementDto = SettlementDto> {
  readonly settlement: T & { readonly lines: readonly SettlementLineDto[] }
}

export interface SettingsResponse {
  readonly settings: SettingsDto
}

export interface RunResponse extends SettingsResponse {
  /** False when automatic payouts are switched off. */
  readonly ran: boolean
}

export interface ExportResponse {
  readonly filename: string
  readonly csv: string
}

export interface PaymentBody {
  readonly seller_id: string
  readonly currency_code: string
  readonly payout_ids: readonly string[]
  readonly deduction: number
  readonly deduction_reason?: string
  /** The net the admin saw. The server refuses the payment if its own figure differs. */
  readonly expected_net: number
  readonly method: PaymentMethod
  readonly reference?: string
  readonly paid_on: string
  readonly note?: string
}

export interface RepaymentBody {
  readonly seller_id: string
  readonly currency_code: string
  readonly amount: number
  readonly method: PaymentMethod
  readonly reference: string
  readonly paid_on: string
  readonly note?: string
}

export interface SettingsBody {
  readonly enabled: boolean
  readonly hold_days: number
  readonly check_minutes: number
  readonly start_date: string
}
