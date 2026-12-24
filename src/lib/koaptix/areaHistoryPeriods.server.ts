import { revisedSeries } from "./historyRevision.server";
import "server-only";
import { preparedSeries } from "./preparedAreaSeries.server";
import publishedWeeks from "./data/area-history-weekly.json";
import editionRef from "./data/history-revision.json";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import weeklyAsset from "./data/area-history-tuesdays.json";
import { areaHistory } from "./areaHistoryV2.server";
import type { AreaPeriod, AreaSeries } from "./areaHistoryChart";
import type { PublicChartAnchor } from "./retainedChartPublication.server";

type Weeks = {dates:string[]; generation:string; codes:string[]; series:Record<string,[(number|null)[],string]>};
let weeks: Weeks | undefined;
function weeklyHistory() {
  if (!weeks) {
    const raw = gunzipSync(Buffer.from(weeklyAsset.gzip, "base64"));
    if (createHash("sha256").update(raw).digest("hex") !== weeklyAsset.sha256) throw Error("Weekly evidence digest differs");
    weeks = JSON.parse(raw.toString("utf8")) as Weeks;
  }
  return weeks;
}
function pickDates<T>(rows:Record<string,T> | undefined, dates:Set<string>) {
  return Object.fromEntries(Object.entries(rows ?? {}).filter(([date]) => dates.has(date)));
}

function originalareaPeriodHistory(id:string, anchor:PublicChartAnchor | undefined, period:AreaPeriod) {
  const monthly = areaHistory(id, anchor);
  if (!monthly || !anchor) return null;
  if (period === "monthly") return monthly;
  const reviewed: AreaSeries = monthly;
  if (period === "yearly") {
    const latest = monthly.dates[monthly.dates.length-1];
    const years = Number(latest.slice(0,4)) - Number(monthly.dates[0].slice(0,4));
    const dates = Array.from({length:years},(_,i) => String(Number(monthly.dates[0].slice(0,4))+i)+"-12-31").concat(latest);
    const indices = dates.map(date => monthly.dates.indexOf(date));
    const include = new Set(dates);
    const values = indices.map(i => i < 0 ? null : monthly.values[i]);
    const reasons = Object.fromEntries(dates.filter((_,i) => indices[i] < 0).map(date => [date,"NOT_PUBLISHED"]));
    const cuts = dates.filter((date,j) => j>0 && monthly.dates.some((day,i) =>
      day>dates[j-1] && day<=date && (monthly.cuts.includes(day) || monthly.values[i] === null)));
    const reviewRanges=pickDates(reviewed.reviewRanges,include);
    return {...monthly,dates,values,cuts,reasons,reviewRanges,basketNotes:pickDates(reviewed.basketNotes,include),
      confirmedValues: values.map((v,i)=>reviewRanges[dates[i]] ? null : v)};
  }

  const data = weeklyHistory();
  const baseDate = data.dates[data.dates.length-1];
  if (monthly.policy !== "retro" || monthly.dates.at(-1)! < baseDate ||
      (anchor.snapshotDate === baseDate && anchor.generationId !== data.generation)) return null;
  const row = data.series[id];
  const dates = [...data.dates];
  const values = row ? [...row[0]] : dates.map(()=>null);
  const reasons: Record<string,string> = {};
  const cuts: string[] = [];
  for (let i=0;i<dates.length;i++) if (values[i] === null) reasons[dates[i]]=row ? data.codes[Number(row[1][i])] : "NOT_PUBLISHED";
  for (const [index,day] of monthly.dates.entries()) {
    if (day <= baseDate) continue;
    // Preserve missed weekly periods. A verified off-cycle publication still has its own date.
    let t = Date.parse(dates[dates.length-1]) + 86400000;
    for (; t<Date.parse(day); t+=86400000) {
      const stamp = new Date(t);
      if (stamp.getUTCDay() !== 2) continue;
      const missing = stamp.toISOString().slice(0,10);
      dates.push(missing); values.push(null); reasons[missing]="NOT_PUBLISHED";
    }
    dates.push(day); values.push(monthly.values[index]);
    if (monthly.values[index] === null) reasons[day]="NOT_PUBLISHED";
    if (monthly.cuts.includes(day)) cuts.push(day);
  }
  if (values.at(-1) !== anchor.marketCapKrw) return null;
  return {...monthly,dates,values,confirmedValues:values,cuts,reasons,reviewRanges:{},basketNotes:{},weeklySha256:weeklyAsset.sha256};
}

function datedSeries(id: string, anchor: PublicChartAnchor | undefined, period: AreaPeriod): AreaSeries | null {
  const series = revisedSeries("base",id,period,anchor,originalareaPeriodHistory(id,anchor,period));
  if (!series || period !== "yearly" || !series.revisionNotice) return series;
  const monthly = revisedSeries("base",id,"monthly",anchor,originalareaPeriodHistory(id,anchor,"monthly"));
  if (!monthly) throw Error("Annual source missing");
  const cuts=series.dates.filter((end,j)=>j>0 && monthly.dates.some((d,k)=>
    d>series.dates[j-1] && d<=end && (monthly.cuts.includes(d) || monthly.values[k]===null)));
  return {...series,cuts:Array.from(new Set([...Object.keys(series.stockNotes??{}),...cuts]))};
}

// During the gap between publication and screen deployment the database knows the
// next official point, but its fallback history predates the approved revision.
// Replay the frozen edition through the same readers. Do not connect a new point
// until that edition's household comparison has been built.
const retained = publishedWeeks.at(-1);
const retainedPrices: Partial<Record<string, number>> = retained?.prices ?? {};
const retainedLimited = new Set(retained?.limited ?? []);

function carryForward(id: string, period: AreaPeriod, current: PublicChartAnchor, incoming: AreaSeries): AreaSeries | null {
  const price = retainedPrices[id];
  if (!retained || !price) return incoming; // New entrant without an earlier official series.
  if (current.publicationVersion <= editionRef.version || current.generationId === editionRef.generation ||
      !current.publicationEventId || current.publicationEventId === editionRef.event ||
      current.snapshotDate !== incoming.dates.at(-1) || current.marketCapKrw !== incoming.values.at(-1) ||
      retained.date !== editionRef.date || retained.generation !== editionRef.generation) return null;

  const previous: PublicChartAnchor = {
    generationId: editionRef.generation, publicationEventId: editionRef.event,
    publicationVersion: editionRef.version, snapshotDate: retained.date, marketCapKrw: price,
    estimatedRent: retainedLimited.has(id),
  };
  const saved = preparedSeries(id,period,previous) ?? datedSeries(id,previous,period);
  if (!saved || saved.dates.at(-1) !== retained.date || saved.values.at(-1) !== price) return null;
  const sameYear = period === "yearly" && retained.date.slice(0,4) === current.snapshotDate.slice(0,4);
  const end = saved.dates.length - Number(sameYear);
  const start = incoming.dates.findIndex(day => day > retained.date);
  if (start < 0) return null;
  const later = incoming.dates.slice(start);
  const dates = [...saved.dates.slice(0,end), ...later];
  const values = [...saved.values.slice(0,end), ...incoming.values.slice(start)];
  const reasons = {...saved.reasons};
  for (const day of later) if (incoming.reasons?.[day]) reasons[day] = incoming.reasons[day];
  const cuts = [...saved.cuts.filter(d=>dates.includes(d)),current.snapshotDate];
  return {
    ...incoming, dates, values, cuts, reasons, publicationPoint:saved.publicationPoint,
    stockRule:saved.stockRule, stockNotes:saved.stockNotes, revisionNotice:saved.revisionNotice,
    reviewRanges:saved.reviewRanges, basketNotes:saved.basketNotes,
    priceLabels:pickDates(saved.priceLabels,new Set(dates)),
    confirmedValues:values.map((v,i)=>saved.reviewRanges?.[dates[i]] ? null : v)
  };
}

export function areaPeriodHistory(id:string, anchor:PublicChartAnchor | undefined, period:AreaPeriod): AreaSeries | null {
  if (!anchor || anchor.snapshotDate <= editionRef.date) return datedSeries(id,anchor,period);
  const incoming = originalareaPeriodHistory(id,anchor,period);
  return incoming && carryForward(id,period,anchor,incoming);
}
