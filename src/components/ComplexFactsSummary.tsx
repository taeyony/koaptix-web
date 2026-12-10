import { formatKrwCompact } from "../lib/formatters";
import {factsPublicationCoverage, type getPublishedFactsRank} from "../lib/koaptix/complexFacts.server";
export function ComplexFactsSummary({ranking, households, absent, scope="전국 순위"}: {
  ranking?: ReturnType<typeof getPublishedFactsRank>; households:number|null; absent:boolean; scope?:string;
}) {
  const entries = [[scope,ranking ? ranking.rank+"위" : absent ? "당시 공표 목록 미포함" : "확인 중"],
    ["공표 시가총액",ranking ? formatKrwCompact(ranking.publishedKrw) : absent ? "해당 순위표에 미공표" : "확인 중"],
    ["확인된 세대수",households ? households.toLocaleString("ko-KR")+"세대" : "확인 중"],
    ["순위 기준일",ranking?.snapshotDate ?? (absent ? factsPublicationCoverage.snapshotDate : "확인 중")]];
  return <dl aria-label="단지 요약" className="my-4 grid grid-cols-2 gap-3 rounded-xl border border-[var(--ko-border)] bg-surface p-4 sm:grid-cols-4">
    {entries.map(([label,value])=><div key={label}><dt className="text-caption text-muted">{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>;
}
