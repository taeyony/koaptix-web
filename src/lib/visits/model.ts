// Calendar days in Korea, never milliseconds or identifiers on the wire.
const DAY = 86_400_000;
export const koreanDay = (ms: number) => Math.floor((ms + 9 * 3600_000) / DAY);
export const monthOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 7);

export const measurementDate = "2026-12-24";
export const enabled = /^\d{4}-\d{2}-\d{2}$/.test(measurementDate) &&
  Number.isFinite(Date.parse(measurementDate)) &&
  new Date(measurementDate).toISOString().slice(0, 10) === measurementDate;

export const weeks = ["w0", "w1", "w2", "w3", "w4", "w5plus"] as const;
export const gaps = ["first", "d1", "d2_6", "d7_13", "d14_27", "d28plus"] as const;
export type Group = "saved" | "empty";
export type VisitEvent =
  | { name: "visit_saved" | "visit_empty"; data: { week: typeof weeks[number]; gap: typeof gaps[number] } }
  | { name: "month_start" | "return_4w"; data: { month: string; group: Group } }
  | { name: "bookmark_add"; data: { month: string; kind: "first_day" | "later" | "repeat" } }
  | { name: "bookmark_remove" | "home_set"; data: { month: string } };

export type Action = { hadSaved: boolean; change?: "add" | "remove"; homeSet?: boolean };
type Cohort = { start: number; group: Group; converted: boolean; returned: boolean };
type State = { first: number; last: number; cohorts: Cohort[] };

function read(raw: string | null, today: number): State | null {
  if (!raw || raw.length > 768) return null;
  try {
    const s: State = JSON.parse(raw);
    if (!Number.isSafeInteger(s.first) || !Number.isSafeInteger(s.last) ||
        s.first < 0 || s.first > s.last || s.last > today || today - s.last >= 90 ||
        !Array.isArray(s.cohorts) || !s.cohorts.length || s.cohorts.length > 3 ||
        !s.cohorts.every(c => Number.isSafeInteger(c.start) && c.start >= s.first && c.start <= s.last &&
          (c.group === "empty" || c.group === "saved") && typeof c.returned === "boolean" &&
          typeof c.converted === "boolean") ||
        new Set(s.cohorts.map(c => monthOf(c.start))).size !== s.cohorts.length ||
        !s.cohorts.some(c => monthOf(c.start) === monthOf(s.last))) return null;
    return s;
  } catch { return null; }
}

function gap(days: number) {
  if (days === 1) return gaps[1];
  if (days < 7) return gaps[2];
  if (days < 14) return gaps[3];
  if (days < 28) return gaps[4];
  return gaps[5];
}

// Only counts emitted by this browser. The observation window for each monthly
// cohort closes at D+35. Two previous cohorts can overlap in a short February.
export function measure(raw: string | null, day: number, action: Action) {
  const before = read(raw, day);
  const first = before?.first ?? day;
  const events: VisitEvent[] = [];
  const month = monthOf(day);
  if (!before || before.last !== day) {
    events.push({ name: action.hadSaved ? "visit_saved" : "visit_empty", data: {
      week: weeks[Math.min(5, Math.floor((day - first) / 7))],
      gap: before ? gap(day - before.last) : "first",
    } });
  }
  const cohorts = (before?.cohorts ?? []).filter(c => day - c.start < 35);
  for (const c of cohorts) {
    if (day - c.start >= 28 && !c.returned) {
      events.push({ name: "return_4w", data: { month: monthOf(c.start), group: c.group } });
      c.returned = true;
    }
  }
  let current = cohorts.find(c => monthOf(c.start) === month);
  if (!current) {
    const group = action.hadSaved ? "saved" : "empty";
    current = { start: day, group, converted: false, returned: false };
    cohorts.push(current);
    events.push({ name: "month_start", data: { month, group } });
  }
  if (action.change === "add") {
    const kind = current.group === "saved" || current.converted ? "repeat" :
      current.start === day ? "first_day" : "later";
    if (kind === "first_day") current.group = "saved";
    current.converted = true;
    events.push({ name: "bookmark_add", data: { month, kind } });
  } else if (action.change === "remove") {
    events.push({ name: "bookmark_remove", data: { month } });
  }
  if (action.homeSet) events.push({ name: "home_set", data: { month } });
  // Reconstruct explicitly. Nothing else from storage is persisted or forwarded.
  const next: State = { first, last: day, cohorts: cohorts.map(({start,group,converted,returned}) =>
    ({ start, group, converted, returned })) };
  return { events, next: JSON.stringify(next) };
}
