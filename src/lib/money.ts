const DEFAULT_DECIMALS = 2
const FLOAT_TOLERANCE = 1e-6

/** Decimal places of a currency, e.g. 2 for INR and 0 for JPY. */
export function currencyDecimals(currencyCode: string): number {
  const format = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode })
  return format.resolvedOptions().maximumFractionDigits ?? DEFAULT_DECIMALS
}

/** Whole minor units (paise), so sums never pick up floating point errors. */
export function toMinor(amount: number, currencyCode: string): number {
  return Math.round(amount * 10 ** currencyDecimals(currencyCode))
}

export function fromMinor(minor: number, currencyCode: string): number {
  return minor / 10 ** currencyDecimals(currencyCode)
}

/** False for an amount with more decimals than the currency has, e.g. 10.005 INR. */
export function hasValidPrecision(amount: number, currencyCode: string): boolean {
  const scaled = amount * 10 ** currencyDecimals(currencyCode)
  return Math.abs(scaled - Math.round(scaled)) < FLOAT_TOLERANCE
}
