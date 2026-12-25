const FALLBACK_MESSAGE = "Something went wrong. Please try again."
const VISIBLE_ID_CHARS = 8

export const formatMoney = (amount: number, currencyCode: string): string =>
  new Intl.NumberFormat(currencyCode.toLowerCase() === "inr" ? "en-IN" : undefined, {
    style: "currency",
    currency: currencyCode,
  }).format(amount)

export const formatDate = (value: string): string => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" })

export const formatDateTime = (value: string): string =>
  new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })

/** The end of an id is the part that differs, so that is what is shown. */
export const shortId = (id: string | null): string => (id ? `…${id.slice(-VISIBLE_ID_CHARS)}` : "-")

/** Today as YYYY-MM-DD in the user's own time zone. */
export function todayIso(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export const toMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : FALLBACK_MESSAGE
