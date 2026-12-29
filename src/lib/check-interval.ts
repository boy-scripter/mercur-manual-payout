const MINUTE_MS = 60_000

/** True when the saved interval has passed since the last pass. A pass that never ran is always due. */
export function isCheckDue(lastRunAt: Date | null, checkMinutes: number, now: Date): boolean {
  if (!lastRunAt) return true
  return now.getTime() - lastRunAt.getTime() >= checkMinutes * MINUTE_MS
}
