import type { InferTypeOf } from "@medusajs/framework/types"
import type { ManualPayoutSetting } from "../modules/manual-payout/models/setting"
import type { ManualSettlement } from "../modules/manual-payout/models/settlement"
import type { AdminSettlementDto, SettingsDto, SettlementDto, SettlementLineDto } from "./api-types"

const ISO_DATE_LENGTH = 10

type SettlementRow = Omit<InferTypeOf<typeof ManualSettlement>, "lines">
type LineRow = Omit<InferTypeOf<typeof ManualSettlement>["lines"][number], "settlement">
type SettingRow = InferTypeOf<typeof ManualPayoutSetting>

/** The vendor's view. Fields are listed one by one so an internal field can never leak by accident. */
export function toSettlementDto(row: SettlementRow): SettlementDto {
  return {
    id: row.id,
    seller_id: row.seller_id,
    seller_name: row.seller_name,
    kind: row.kind,
    status: row.status,
    currency_code: row.currency_code,
    gross: Number(row.gross),
    debits: Number(row.debits),
    deduction: Number(row.deduction),
    deduction_reason: row.deduction_reason,
    net: Number(row.net),
    method: row.method,
    reference: row.reference,
    paid_on: row.paid_on,
    bank_name: row.bank_name,
    account_last4: row.account_last4,
    void_reason: row.void_reason,
    voided_at: row.voided_at?.toISOString() ?? null,
    created_at: row.created_at.toISOString(),
  }
}

export function toAdminSettlementDto(row: SettlementRow): AdminSettlementDto {
  return { ...toSettlementDto(row), note: row.note, created_by: row.created_by, voided_by: row.voided_by }
}

export function toLineDto(line: LineRow): SettlementLineDto {
  return {
    id: line.id,
    type: line.payout_id ? "payout" : "reversal",
    order_id: line.order_id,
    amount: Number(line.amount),
  }
}

export function toSettingsDto(row: SettingRow): SettingsDto {
  return {
    enabled: row.enabled,
    hold_days: row.hold_days,
    check_minutes: row.check_minutes,
    start_date: row.start_date.toISOString().slice(0, ISO_DATE_LENGTH),
    last_run_at: row.last_run_at?.toISOString() ?? null,
    last_error: row.last_error,
  }
}
