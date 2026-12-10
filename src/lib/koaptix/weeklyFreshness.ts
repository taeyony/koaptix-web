/** A dated ranking can describe the current week until its next seven-day cycle (KST). */
export function currentRankingWeek(day?: string | null, now = Date.now()): boolean {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const timestamp = Date.parse(day + "T00:00:00Z");
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== day) return false;
  const age = Math.floor((now + 9 * 3600000) / 86400000) - timestamp / 86400000;
  return age >= 0 && age < 7;
}
