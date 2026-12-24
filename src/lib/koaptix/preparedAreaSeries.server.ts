import { revisedSeries } from "./historyRevision.server";
import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import prepared from "./data/prepared-area-series.json";
import estimates from "./data/estimated-publication.json";
import { findEstimate } from "./estimatedPublication.server";
import type { AreaPeriod, AreaSeries } from "./areaHistoryChart";
import type { PublicChartAnchor } from "./retainedChartPublication.server";

type Pointer = Parameters<typeof findEstimate>[1];
type Entry = Record<AreaPeriod, (number | null)[]> & {
  category: string; target: number; reasons: Record<string, string>; estimatedRent: boolean;
};
type Bank = { dates: Record<AreaPeriod, string[]>; sites: Record<string, Entry> };
let bank: Bank | undefined;

function currentBank(): Bank | undefined {
  if (!prepared.event || !prepared.gzip) return;
  if (!bank) {
    const bytes = gunzipSync(Buffer.from(prepared.gzip, "base64"));
    if (createHash("sha256").update(bytes).digest("hex") !== prepared.sha256) throw Error("Chart source digest differs");
    bank = JSON.parse(bytes.toString("utf8")) as Bank;
  }
  return bank;
}
export function hasPreparedEstimate(id: string, amount?: number) {
  if (!prepared.event || prepared.date !== estimates.date || prepared.event !== estimates.event ||
      prepared.generation !== estimates.generation || prepared.version !== estimates.version) return false;
  const site = currentBank()?.sites[id];
  return site?.category === "별도" && (amount === undefined || amount === site.target);
}
function originalpreparedSeries(id: string, period: AreaPeriod, anchor?: PublicChartAnchor, pointer?: Pointer): AreaSeries | null {
  const data = currentBank();
  const site = data?.sites[id];
  if (!data || !site) return null;
  if (anchor) {
    if (site.category !== "공식" || anchor.generationId !== prepared.generation || anchor.publicationEventId !== prepared.event ||
        anchor.snapshotDate !== prepared.date || Number(anchor.publicationVersion) !== prepared.version || anchor.marketCapKrw !== site.target) return null;
  } else if (!hasPreparedEstimate(id) || findEstimate(id, pointer)?.krw !== site.target) return null;
  const dates = data.dates[period], values = site[period];
  if (!dates.length || dates.length !== values.length || dates.at(-1) !== prepared.date || values.at(-1) !== site.target) return null;
  const current = !anchor ? findEstimate(id,pointer) : undefined;
  const estimateBasis = current && {date:current.date, coverage:current.coverage, twoCoverage:current.twoCoverage};
  return {dates, values, policy:"retro", cuts:[], estimatedRent:site.estimatedRent, reasons:site.reasons, estimateBasis};
}

export function preparedSeries(id: string, period: AreaPeriod, anchor?: PublicChartAnchor, pointer?: Pointer): AreaSeries | null {
  const series = originalpreparedSeries(id,period,anchor,pointer);
  return revisedSeries("prepared",id,period,anchor,series);
}
