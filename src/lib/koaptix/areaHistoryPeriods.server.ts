import "server-only";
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

export function areaPeriodHistory(id:string, anchor:PublicChartAnchor | undefined, period:AreaPeriod) {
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
