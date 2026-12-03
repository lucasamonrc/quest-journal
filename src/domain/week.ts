const DAY_MS = 86_400_000;

/** The Sunday (UTC) that starts the week containing `at`, as `YYYY-MM-DD`. */
export function weekStartUTC(at: Date): string {
  const midnight = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
  const sunday = new Date(midnight - at.getUTCDay() * DAY_MS);
  return sunday.toISOString().slice(0, 10);
}

/** True when `date` is a valid `YYYY-MM-DD` string that falls on a Sunday. */
export function isWeekStart(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().startsWith(date) &&
    parsed.getUTCDay() === 0
  );
}

/** The week `n` weeks after `date` (negative for earlier), as `YYYY-MM-DD`. */
export function addWeeks(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 7 * DAY_MS).toISOString().slice(0, 10);
}
