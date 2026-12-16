import supplement from "./data/area-history-review.json";

type AmountRange = { low: number; high: number; previous: number };
type BasketNote = { before: number; after: number; group: number };
export type MonthlyReview = {
  reviewRanges: Record<string, AmountRange>;
  basketNotes: Record<string, BasketNote>;
};
type Entry = { shortage?: string[]; restored?: Record<string, number>; ranges?: MonthlyReview["reviewRanges"]; basketNotes?: MonthlyReview["basketNotes"] };
const sites: Record<string, Entry> = supplement.sites;

export function addMonthlyReview<T extends {dates: string[]; values: (number | null)[]; policy: string}>(id: string, series: T) {
  const entry = series.policy === "retro" ? sites[id] : undefined;
  if (!entry) return series;
  const reviewRanges: MonthlyReview["reviewRanges"] = {};
  const basketNotes: MonthlyReview["basketNotes"] = {};
  const values = series.dates.map((date, index) => {
    const previous = series.values[index];
    const restored = entry.restored?.[date];
    if (restored !== undefined && previous !== null && previous !== restored) throw Error("Historical point conflict");
    const range = entry.ranges?.[date];
    if (range) {
      if (range.previous !== previous || range.low > range.previous || range.high < range.previous) throw Error("Historical review range conflict");
      reviewRanges[date] = range;
    }
    const note = entry.basketNotes?.[date];
    if (note && previous !== null) basketNotes[date] = note;
    return previous ?? restored ?? null;
  });
  // Keep every previously displayed value addressable. An unresolved range has no single certified price.
  const confirmedValues = values.map((value, index) => reviewRanges[series.dates[index]] ? null : value);
  const reasons: Record<string, string> = {};
  for (const day of entry.shortage ?? []) {
    if (values[series.dates.indexOf(day)] === null) reasons[day] = "LOW_TRADES";
  }
  return {...series, ...(entry.shortage ? {reasons} : {}), values, confirmedValues, reviewRanges, basketNotes, reviewSha256: supplement.source};
}
