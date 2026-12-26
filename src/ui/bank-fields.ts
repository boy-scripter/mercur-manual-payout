import { IFSC_PATTERN, INDIA } from "../lib/api-types"

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null

const readText = (record: Record<string, unknown>, key: string): string => {
  const value = record[key]
  return typeof value === "string" ? value : ""
}

export interface SellerBankDetails {
  readonly sellerId: string
  readonly isIndia: boolean
  readonly bankName: string
  readonly accountNumber: string
  /** Empty outside India, where the same column holds a routing number. */
  readonly ifsc: string
}

/** Reads the bank details from the seller that Mercur's own pages have loaded. */
export function readBankDetails(seller: unknown): SellerBankDetails | null {
  if (!isRecord(seller) || !isRecord(seller.payment_details)) return null
  const details = seller.payment_details
  const isIndia = readText(details, "country_code").toLowerCase() === INDIA
  return {
    sellerId: readText(seller, "id"),
    isIndia,
    bankName: readText(details, "bank_name"),
    accountNumber: readText(details, "account_number"),
    ifsc: isIndia ? readText(details, "routing_number") : "",
  }
}

export const isIfscOrEmpty = (value: string): boolean => value.trim() === "" || IFSC_PATTERN.test(value.trim())
