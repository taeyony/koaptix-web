import "server-only";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { addMonthlyReview } from "./areaHistoryReview";
import stockPolicy from "./data/area-history-policy.json";
import weeklyData from "./data/area-history-weekly.json";
import edition from "./data/area-history-v2.json";
import type { PublicChartAnchor } from "./retainedChartPublication.server";

type Values = (number | null)[];
type Edition = {generation:string; source:string; dates:string[]; series:Record<string,[Values,Values]>; stock:Record<string,string>; labels:Record<string,string[]>};
type Weekly = {date:string; generation:string; parent:string; source:string; prices:Record<string,number>; stock:Record<string,string>; limited:string[]};
const weekly: readonly Weekly[] = weeklyData;
let cache: Edition | undefined;
function originalAreaHistory(id: string, anchor?: PublicChartAnchor, policy: "strict"|"retro" = stockPolicy.default === "retro" ? "retro" : "strict") {
  if (!anchor) return null;
  if (!cache) {
    const raw = gunzipSync(Buffer.from(edition.gzip, "base64"));
    if (createHash("sha256").update(raw).digest("hex") !== edition.sha256) throw Error("Monthly series digest differs");
    cache = JSON.parse(raw.toString("utf8")) as Edition;
  }
  const rows = cache.series[id];
  const estimatedRent = (cache.labels[id]??[]).includes("임대 세대 배분 추정 포함") || anchor.estimatedRent === true;
  const last = cache.dates.at(-1);
  const base = anchor.generationId === cache.generation;
  const index = weekly.findIndex(w=>w.generation === anchor.generationId);
  if (!base && index < 0) {
    // A later national publication is a dated observation. Its line needs the postcheck stock proof.
    const previous=weekly.at(-1)?.date ?? last;
    if (!previous || anchor.snapshotDate <= previous || !anchor.publicationEventId || !Number.isSafeInteger(anchor.marketCapKrw) || (anchor.marketCapKrw ?? 0)<=0) return null;
    const prior=rows?.[policy === "strict"?0:1] ?? cache.dates.map(()=>null);
    return {dates:[...cache.dates,...weekly.map(w=>w.date),anchor.snapshotDate],
      values:[...prior,...weekly.map(w=>w.prices[id]??null),anchor.marketCapKrw],policy,
      cuts:[...weekly.map(w=>w.date),anchor.snapshotDate],estimatedRent:estimatedRent || weekly.some(w=>w.limited.includes(id)),
      sourceSha256:cache.source,generationId:anchor.generationId,publicationEventId:anchor.publicationEventId};
  }
  const rounds = base ? [] : weekly.slice(0,index+1);
  const expected = base ? rows?.[0].at(-1) : rounds.at(-1)?.prices[id];
  if (!expected || expected !== anchor.marketCapKrw || (rounds.at(-1)?.date ?? last) !== anchor.snapshotDate) return null;
  const values=rows?.[policy === "strict"?0:1] ?? cache.dates.map(()=>null);
  const baseStock=cache.stock[id];
  const cuts=rounds.filter((w,i)=>!w.stock[id] || w.stock[id] !== (i?rounds[i-1].stock[id]:baseStock)).map(w=>w.date);
  return {dates:[...cache.dates,...rounds.map(w=>w.date)],values:[...values,...rounds.map(w=>w.prices[id]??null)],cuts,
    policy, estimatedRent:estimatedRent || rounds.some(w=>w.limited.includes(id)), sourceSha256:rounds.at(-1)?.source ?? cache.source, generationId:anchor.generationId,publicationEventId:anchor.publicationEventId};
}


export function areaHistory(id: string, anchor?: PublicChartAnchor, policy: "strict"|"retro" = stockPolicy.default === "retro" ? "retro" : "strict") {
  const series = originalAreaHistory(id, anchor, policy);
  return series && addMonthlyReview(id, series);
}
