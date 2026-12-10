import "server-only";
import { NextRequest } from "next/server";
import { GET as readMap } from "../../app/api/map/route";
import { groupMapProvinces, summarizePublishedMap } from "./mapPresentation";
import { getHomeRankDate } from "./queries";
import { getUniverseLabel } from "./universes";

export type HomeMapEdition = {snapshotDate: string; publishedAt: string; copy: string};
export async function readHomeMapEdition(scope: string): Promise<HomeMapEdition | null> {
  try {
    // Call the same public-view handler in process so the first render uses one edition.
    const request = new NextRequest("https://koaptix.invalid/api/map?aggregation=top1000&universe_code="+encodeURIComponent(scope));
    const [response, rank] = await Promise.all([readMap(request).catch(() => null), getHomeRankDate(scope)]);
    if (!rank) return null;
    const dates={snapshotDate:rank.snapshot_date,publishedAt:rank.published_at};
    if (!response?.ok) return {...dates,copy:"지역별 공표 합계를 확인 중이에요."};
    const payload = await response.json();
    const summary = summarizePublishedMap(payload, scope);
    if (!summary || rank.publication_event_id !== payload.publication_event_id) return {...dates,copy:"순위와 같은 공표 행사의 지도 집계를 확인 중이에요."};
    const rows = scope === "KOREA_ALL" ? groupMapProvinces(payload.items, summary.snapshotDate >= "2026-07-01") : [...payload.items];
    const regions = rows.sort((a,b)=>b.totalMarketCap-a.totalMarketCap).slice(0,2)
      .map(row=>row.name+" "+(row.totalMarketCap/1e12).toLocaleString("ko-KR",{maximumFractionDigits:2})+"조 원");
    return { snapshotDate: rank.snapshot_date, publishedAt: rank.published_at,
      copy: (rank.snapshot_date === summary.snapshotDate ? "" : "순위 기준일 "+rank.snapshot_date+" · 지도 기준일 ")+summary.snapshotDate+" "+getUniverseLabel(scope)+" 순위 상위 "+summary.complexCount.toLocaleString("ko-KR")+"곳의 지도 표본 · "+(regions.length ? regions.join(", ") : "시도별 분류 근거를 확인 중이에요.") };
  } catch { return null; }
}

