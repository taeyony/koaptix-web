import evidence from "./data/complex-valuation-gap-evidence.json";
import type { ComplexValuationGap, ComplexValuationScope, DbComplexChartHistoryRow, HeldValuationDate } from "./types";
import type { ComplexHistoryReferenceSource } from "./complexHistoryReference";

type Valuation = { date: string; valueKrw: number };
type HistoricTrade = { snapshotDate: string; value: number };
type EvidenceRow = [reason: number, saleCount?: number, latestDate?: string, latestCount?: number, low?: number, high?: number, area?: string, floor?: number | null];
const sites = evidence.sites as unknown as Readonly<Record<string, Readonly<Record<string, EvidenceRow>> | undefined>>;
const indexes = new Map(evidence.dates.map((date, index) => [date, String(index)]));
const publishedAnchors: Readonly<Record<string, number | undefined>> = evidence.publicAnchors;

function isMonthEnd(date: string) {
  const following = new Date(Date.parse(date + "T00:00:00Z") + 86400000);
  return following.getUTCDate() === 1;
}

function labelHeldDate(date: string, row?: EvidenceRow): HeldValuationDate {
  const reason = row && row[0] >= 0 ? evidence.reasons[row[0]] : undefined;
  const [, count, latestDate, latestCount, low, high, area, floor] = row ?? [];
  const sale = count && latestDate && latestCount && low && high
    ? { count, latestDate, latestCount, low, high, area, floor } : undefined;
  return { date, ...(!isMonthEnd(date) ? { partial: true } : {}), reason, sale };
}

/** Work on the ungrouped dates. These labels never supply values to a chart series. */
export function describeValuationGaps(id: string, source: ComplexHistoryReferenceSource,
  history: readonly DbComplexChartHistoryRow[], trades: readonly HistoricTrade[], updates: readonly Valuation[],
  scopes: readonly ComplexValuationScope[], anchorOnly: boolean, tradeHouseholds?: number): ComplexValuationGap[] | undefined {
  const sameEdition = source.snapshotDate === evidence.anchorDate && source.generationId === evidence.generationId &&
    source.publicationVersion === evidence.publicationVersion;
  const anchorPrice = history.find(row => row.snapshot_date === source.snapshotDate)?.market_cap_krw;
  const reviewedAnchor = sameEdition && anchorPrice != null && publishedAnchors[id] === Number(anchorPrice);
  if (anchorOnly && !updates.length && !reviewedAnchor) return;
  const notes = sameEdition ? sites[id] : undefined;
  type Amount = NonNullable<ComplexValuationGap["previousValues"]>[number];
  const calendar = new Map<string, Amount[]>();
  function add(date: string, value: number | null, series: Amount["series"]) {
    const amounts = calendar.get(date) ?? [];
    if (!calendar.has(date)) calendar.set(date, amounts);
    if (value === null || !Number.isSafeInteger(value) || value <= 0) return;
    const scope = scopes.find(s => s.dates.includes(date) && (series !== "trades" || s.households === tradeHouseholds));
    const scopeText = scope ? scope.label + " · " + scope.households.toLocaleString("ko-KR") + "세대" : undefined;
    if (!amounts.some(a => a.value === value && a.scope === scopeText)) amounts.push({ value, series, scope: scopeText });
  }
  for (const row of history) add(row.snapshot_date, row.market_cap_krw == null ? null : Number(row.market_cap_krw), anchorOnly ? "published" : "reference");
  for (const row of trades) add(row.snapshotDate, row.value, "trades");
  for (const row of updates) add(row.date, row.valueKrw, "update");
  // Only reviewed dates and month ends bounded by an accepted supplement are expected.
  const lastUpdate = updates.at(-1)?.date;
  for (const month = new Date(source.snapshotDate + "T00:00:00Z"); lastUpdate;) {
    month.setUTCMonth(month.getUTCMonth() + 2, 0);
    const date = month.toISOString().slice(0, 10);
    if (date >= lastUpdate) break;
    add(date, null, "update");
  }
  for (const [date, index] of indexes) {
    // A supplement can start later than the dates already reviewed for the same
    // published complex. Surface those reviewed slots without creating prices.
    if (notes?.[index] && (date > source.snapshotDate || (anchorOnly && reviewedAnchor))) add(date, null, "update");
  }
  const result: ComplexValuationGap[] = [];
  let previousDate: string | null = null;
  let previousValues: Amount[] = [];
  let gap: ComplexValuationGap | undefined;
  for (const [date, values] of Array.from(calendar).sort(([a], [b]) => a.localeCompare(b))) {
    if (values.length) {
      if (gap) gap.before = date;
      gap = undefined;
      previousDate = date;
      previousValues = values;
      continue;
    }
    const key = indexes.get(date);
    const note = key === undefined ? undefined : notes?.[key];
    if (!isMonthEnd(date) && !note) continue; // A missing start marker is not a valuation date.
    if (!gap) {
      gap = { after: previousDate, before: null, first: date, last: date, previousValues, dates: [] };
      result.push(gap);
    }
    gap.last = date;
    const held = labelHeldDate(date, note);
    if (date < source.snapshotDate && anchorOnly && reviewedAnchor && !held.reason && held.sale) {
      held.reason = "이 달의 거래는 확인됐지만, 같은 기준으로 계산한 단지 시총은 확인되지 않았어요.";
    }
    gap.dates!.push(held);
  }
  return result;
}
