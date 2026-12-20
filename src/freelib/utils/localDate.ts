/**
 * Returns today's date in the user's local timezone formatted as YYYY-MM-DD.
 * Avoids `toISOString()` which returns the UTC date and can be off by a day.
 */
export function getLocalTodayISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD input value as a local date (noon) instead of UTC
 * midnight, so the stored timestamp lands on the selected calendar day in
 * every timezone and falls inside the intended payment period.
 */
export function parseLocalDateToTimestamp(
  value: string,
  fallback: number = Date.now(),
): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return fallback;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(year, month - 1, day, 12, 0, 0, 0).getTime();
}
