import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import asset from "./data/history-revision.json";
import weekly from "./data/weekly-chain.json";
import prepared from "./data/prepared-area-series.json";
import type { AreaSeries, AreaPeriod } from "./areaHistoryChart";
import type { PublicChartAnchor } from "./retainedChartPublication.server";

type Point = [number|null, number|null, string[], string];
type Changes = Partial<Record<AreaPeriod, Record<string,Point>>>;
type Rule = {priorWon?:number;verifiedWeek?:[string,number,string,number];route:"base"|"prepared"; amount:number; closing:string[]; changes:Changes; constant?:boolean; breaks?:Partial<Record<AreaPeriod,Record<string,"COVER"|"STOCK"|"PROOF"|"BOUNDARY">>>};
type Patch = {prior:{date:string;generation:string;event:string;version:number;count:number};sites:Record<string,Rule>; notice:string; date:string; generation:string; event:string; version:number};
const corrections:Record<string,[number,string]>={"126725|monthly|2025-08-31":[439481630432,"RECOVERY_LOW"],"126725|monthly|2025-10-31":[429003000668,"RECOVERY_LOW"],"126725|weekly|2025-08-26":[439481630432,"RECOVERY_LOW"],"126725|weekly|2025-09-02":[439481630432,"RECOVERY_LOW"],"126725|weekly|2025-09-09":[445235773648,"RECOVERY_LOW"],"126725|weekly|2025-10-14":[430433000525,"RECOVERY_LOW"],"126725|weekly|2025-10-21":[430433000525,"RECOVERY_LOW"],"126725|weekly|2025-10-28":[429003000668,"RECOVERY_LOW"],"126725|weekly|2025-11-04":[429003000668,"RECOVERY_LOW"],"128411|monthly|2024-03-31":[1003934854601,"RECOVERY_PARTIAL"],"128411|weekly|2024-03-05":[998647904902,"RECOVERY_PARTIAL"],"128411|weekly|2024-03-12":[998647904902,"RECOVERY_PARTIAL"],"128411|weekly|2024-03-19":[998647904902,"RECOVERY_PARTIAL"],"128411|weekly|2024-03-26":[998647904902,"RECOVERY_PARTIAL"],"128411|weekly|2024-04-02":[1003934854601,"RECOVERY_PARTIAL"],"170233|monthly|2024-02-29":[91000000260,"RECOVERY_OUTSIDE"],"170233|monthly|2024-03-31":[91000000260,"RECOVERY_WIDE"],"170233|weekly|2024-02-06":[91000000260,"RECOVERY_OUTSIDE"],"170233|weekly|2024-02-13":[91000000260,"RECOVERY_OUTSIDE"],"170233|weekly|2024-02-20":[91000000260,"RECOVERY_OUTSIDE"],"170233|weekly|2024-02-27":[91000000260,"RECOVERY_OUTSIDE"],"170233|weekly|2024-03-05":[91000000260,"RECOVERY_OUTSIDE"],"170233|weekly|2024-03-12":[91000000260,"RECOVERY_WIDE"],"170233|weekly|2024-03-19":[91000000260,"RECOVERY_WIDE"],"170233|weekly|2024-03-26":[91000000260,"RECOVERY_WIDE"],"170233|weekly|2024-04-02":[91000000260,"RECOVERY_WIDE"],"191628|weekly|2024-07-09":[446626666407,"RECOVERY_OUTSIDE"],"191628|weekly|2024-07-16":[446626666407,"RECOVERY_OUTSIDE"],"239778|weekly|2025-05-13":[1164968000568,"RECOVERY_OUTSIDE"],"276264|monthly|2025-08-31":[20107333315,"RECOVERY_OUTSIDE"],"276264|monthly|2025-09-30":[20075500183,"RECOVERY_OUTSIDE"],"276264|monthly|2025-10-31":[20075500183,"RECOVERY_OUTSIDE"],"276264|weekly|2025-09-02":[19974833315,"RECOVERY_OUTSIDE"],"276264|weekly|2025-09-09":[19974833315,"RECOVERY_OUTSIDE"],"276264|weekly|2025-09-16":[20075500183,"RECOVERY_OUTSIDE"],"276264|weekly|2025-09-23":[20075500183,"RECOVERY_OUTSIDE"],"276264|weekly|2025-09-30":[20075500183,"RECOVERY_OUTSIDE"],"276264|weekly|2025-10-07":[20075500183,"RECOVERY_OUTSIDE"],"276264|weekly|2025-10-14":[20075500183,"RECOVERY_OUTSIDE"],"276264|weekly|2025-10-21":[20075500183,"RECOVERY_OUTSIDE"],"276264|weekly|2025-10-28":[20075500183,"RECOVERY_OUTSIDE"],"281815|weekly|2025-02-04":[141886166794,"RECOVERY_OUTSIDE"],"281815|weekly|2025-02-11":[141886166794,"RECOVERY_OUTSIDE"],"281815|weekly|2025-02-18":[144964833146,"RECOVERY_OUTSIDE"]};
let cache: Patch | undefined;
function load(): Patch {
  if (cache) return cache;
  for (const v of [weekly,prepared]) {
    if (asset.date!==v.date || asset.generation!==v.generation || asset.event!==v.event || asset.version!==v.version)
      throw Error("Historical sources have different publication dates or identifiers");
  }
  const raw = gunzipSync(Buffer.from(asset.gzip,"base64"));
  if (createHash("sha256").update(raw).digest("hex") !== asset.sha256) throw Error("Historical data digest mismatch");
  const p: Patch = JSON.parse(raw.toString("utf8"));
  if (p.date !== asset.date || p.generation !== asset.generation || p.event !== asset.event || p.version !== asset.version)
    throw Error("Historical edition mismatch");
  if(p.prior.version+1!==p.version || Date.parse(p.date)-Date.parse(p.prior.date)!==7*86400000 ||
     !p.prior.event || p.prior.event===p.event || !p.prior.generation || p.prior.generation===p.generation ||
     Object.values(p.sites).filter(s=>s.priorWon!=null).length!==p.prior.count) throw Error("Previous publication mismatch");
  cache = p;
  return p;
}

export function revisedSeries(route: Rule["route"], id: string, period: AreaPeriod,
  anchor: PublicChartAnchor | undefined, series: AreaSeries | null): AreaSeries | null {
  if (!series || series.policy!=="retro" || series.dates.at(-1)!==asset.date) return series;
  const p=load();
  if (anchor && (anchor.generationId !== p.generation || anchor.publicationEventId !== p.event ||
      anchor.snapshotDate !== p.date || Number(anchor.publicationVersion) !== p.version)) return null;
  const row=p.sites[id];
  if (!row || row.route!==route || row.amount!==series.values.at(-1)) throw Error("Historical anchor mismatch");
  const values=series.values.slice();
  const reasons={...series.reasons}, reviewRanges={...series.reviewRanges}, basketNotes={...series.basketNotes};
  const priceLabels:Record<string,string[]>={};
  if (row.closing.length) priceLabels[p.date]=row.closing;
  for(const [day,[old,next,labels,reason]] of Object.entries(row.changes[period]??{})) {
    const j=series.dates.indexOf(day);
    const proof=corrections[[id,period,day].join("|")];
    const justified=proof && old===proof[0] && reason===proof[1] && !labels.length;
    if (asset.diagnostic || j<0 || j===values.length-1 || values[j]!==old ||
        (next===null ? !justified : !Number.isSafeInteger(next) || next<=0 || reason.startsWith("RECOVERY_")))
      throw Error("Historical point mismatch");
    values[j]=next;
    if(labels.length) priceLabels[day]=labels;
    if(next!==old) {
      if(reason) reasons[day]=reason; else delete reasons[day];
      delete reviewRanges[day];
      delete basketNotes[day];
    }
  }

  const stockNotes:Record<string,string>={};
  const cuts=new Set(series.cuts);
  if (period==="weekly" && row.verifiedWeek) {
    const [a,u,b,v]=row.verifiedWeek;
    const n=series.dates.length;
    if (n<2 || series.dates[n-2]!==a || series.dates[n-1]!==b || values[n-2]!==u || values[n-1]!==v ||
        series.values[n-2]!==null || series.reasons?.[a]!=="NOT_PUBLISHED" || row.breaks?.weekly?.[b])
      throw Error("Weekly receipt mismatch");
    cuts.delete(b);
  }
  for(const [date,why] of Object.entries(row.breaks?.[period]??{})){
    const j=series.dates.indexOf(date);
    if(j<0 || values[j]===null) throw Error("Unmatched stock break");
    cuts.add(date);
    if(why!=="COVER" && why!=="BOUNDARY" && j+1<values.length) cuts.add(series.dates[j+1]);
    if(why==="BOUNDARY") stockNotes[date]="이웃 주와 같은 기준으로 확인되지 않아 앞 구간과 선을 잇지 않았습니다.";
    else if(why==="COVER") stockNotes[date]="가격을 확인한 면적별 세대 구성이 달라져 앞 구간과 선을 잇지 않았습니다.";
    else if(why==="STOCK" || why==="PROOF") stockNotes[date]="같은 세대 기준으로 다시 계산할 근거가 부족해 이전 금액을 남기고 선을 끊었습니다.";
    else throw Error("Unknown stock reason");
  }
  const stockRule=row.constant?"공표일 외의 추이값은 현재 공식 순위와 같은 면적별 세대수로 다시 계산했습니다.":undefined;
  let publicationPoint: AreaSeries["publicationPoint"];
  // Only a series already checked against the current edition may receive the prior price.
  // Clone the calendar: prepared series share the original dates array across complexes.
  const dates = series.dates.slice();
  if (row.priorWon != null && period !== "yearly") {
    const date = p.prior.date;
    const won = row.priorWon;
    if (!Number.isSafeInteger(won) || won <= 0 || dates.length < 2 || date < dates[0] ||
        date >= p.date || (dates.at(-2)! > date) || (period === "weekly" && dates.at(-2) !== date))
      throw Error("Published chart point mismatch");
    if (dates.at(-2) !== date) {
      dates.splice(-1, 0, date);
      values.splice(-1, 0, won);
    } else {
      values[values.length - 2] = won;
    }
    delete reviewRanges[date];
    delete basketNotes[date];
    delete reasons[date];
    priceLabels[date] = ["당시 공식 공표액"];
    publicationPoint = {date, won, observed:won, note:"이 기준일에는 당시 공표한 금액을 표시합니다."};
  }
  const confirmedValues = values.map((n,j)=>reviewRanges[dates[j]] ? null : n);
  return {...series,dates,publicationPoint,values,reasons,reviewRanges,basketNotes,confirmedValues,priceLabels,revisionNotice:p.notice,stockNotes,stockRule,cuts:dates.filter(d=>cuts.has(d))};
}
