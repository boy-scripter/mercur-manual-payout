const FORMULA_START = /^[=+\-@\t\r]/

type Cell = string | number | null

/** Quotes a cell and stops spreadsheet apps from running vendor-supplied text as a formula. */
export function toCsvCell(value: Cell): string {
  if (value === null) return ""
  if (typeof value === "number") return String(value)
  const safe = FORMULA_START.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export function toCsv(header: readonly string[], rows: readonly (readonly Cell[])[]): string {
  return [header, ...rows].map((row) => row.map(toCsvCell).join(",")).join("\r\n")
}
