import { z } from "zod"
import { PAYMENT_METHODS } from "./api-types"
import { MAX_CHECK_MINUTES, MAX_HOLD_DAYS, MIN_CHECK_MINUTES } from "./constants"
import { invalidInput } from "./errors"

const MAX_PAYOUTS_PER_PAYMENT = 500
const MAX_TEXT = 500
const MAX_REFERENCE = 64
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100
const DAY_MS = 24 * 60 * 60 * 1000

const text = z.string().trim().min(1).max(MAX_TEXT)
// Upper case so the same UTR typed in another case is still caught as a duplicate.
const reference = z.string().trim().min(1).max(MAX_REFERENCE).transform((value) => value.toUpperCase())
const currency = z.string().trim().length(3).transform((value) => value.toLowerCase())
const isoDate = z.iso.date()
// One day of slack: "today" in India starts before it does in UTC.
const pastDate = isoDate.refine((value) => Date.parse(value) <= Date.now() + DAY_MS, "The payment date cannot be in the future")

export const paymentSchema = z
  .strictObject({
    seller_id: text,
    currency_code: currency,
    payout_ids: z.array(text).min(1).max(MAX_PAYOUTS_PER_PAYMENT),
    deduction: z.number().min(0).default(0),
    deduction_reason: text.optional(),
    expected_net: z.number().min(0),
    method: z.enum(PAYMENT_METHODS),
    reference: reference.optional(),
    paid_on: pastDate,
    note: text.optional(),
  })
  .refine((body) => body.deduction === 0 || !!body.deduction_reason, "Give a reason for the deduction")
  .refine((body) => body.expected_net === 0 || !!body.reference, "Enter the bank reference (UTR)")

export const repaymentSchema = z.strictObject({
  seller_id: text,
  currency_code: currency,
  amount: z.number().positive(),
  method: z.enum(PAYMENT_METHODS),
  reference,
  paid_on: pastDate,
  note: text.optional(),
})

export const voidSchema = z.strictObject({ reason: text })

export const settingsSchema = z.strictObject({
  enabled: z.boolean(),
  hold_days: z.number().int().min(0).max(MAX_HOLD_DAYS),
  check_minutes: z.number().int().min(MIN_CHECK_MINUTES).max(MAX_CHECK_MINUTES),
  start_date: isoDate,
})

export const settlementListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  offset: z.coerce.number().int().min(0).default(0),
  seller_id: text.optional(),
  reference: reference.optional(),
})

export type PaymentInput = z.infer<typeof paymentSchema>
export type RepaymentInput = z.infer<typeof repaymentSchema>
export type SettingsInput = z.infer<typeof settingsSchema>
export type SettlementListInput = z.infer<typeof settlementListSchema>

const describeIssue = (issue: z.core.$ZodIssue): string =>
  issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message

/** Parses external input and answers with a readable 400 when it is wrong. */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input)
  if (parsed.success) return parsed.data
  throw invalidInput(parsed.error.issues.map(describeIssue).join("; "))
}
