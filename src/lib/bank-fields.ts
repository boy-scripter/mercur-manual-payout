import { z } from "zod"
import { IFSC_MESSAGE, IFSC_PATTERN, INDIA } from "./api-types"

const MAX_BANK_NAME = 100

const emptyToNull = (value: string): string | null => value || null

/** Fields this plugin adds to Mercur's own bank details forms. Other plugins may send more, so extra keys are allowed. */
export const bankFieldsSchema = z.object({
  bank_name: z.string().trim().max(MAX_BANK_NAME).transform(emptyToNull).nullish(),
  ifsc: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => value === "" || IFSC_PATTERN.test(value), IFSC_MESSAGE)
    .transform(emptyToNull)
    .nullish(),
})

export type BankFields = z.infer<typeof bankFieldsSchema>

export interface BankColumns {
  readonly bank_name?: string | null
  readonly routing_number?: string | null
}

export const isIndia = (countryCode: string | null | undefined): boolean => countryCode?.toLowerCase() === INDIA

/**
 * Maps the extra fields to Mercur's columns. A missing field is left unchanged.
 * Outside India the routing number belongs to Mercur's own form, so the IFSC is ignored.
 */
export function toBankColumns(fields: BankFields, countryCode: string | null | undefined): BankColumns {
  const hasIfsc = fields.ifsc !== undefined && isIndia(countryCode)
  return {
    ...(fields.bank_name !== undefined ? { bank_name: fields.bank_name } : {}),
    ...(hasIfsc ? { routing_number: fields.ifsc ?? null } : {}),
  }
}

/**
 * Mercur's form has no IFSC field and sends an empty routing number for every country except the US.
 * Without this, saving that form would erase the vendor's IFSC.
 */
export function isErasingIfsc(body: { readonly country_code?: unknown; readonly routing_number?: unknown }): boolean {
  return typeof body.country_code === "string" && isIndia(body.country_code) && body.routing_number === null
}
