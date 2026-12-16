import Link from "next/link";
import { activeEstimates } from "../../../lib/koaptix/estimatedPublication.server";
export const dynamic = "force-dynamic";
export const metadata = {title:"별도 추정 목록 | KOAPTIX"};
export default async function EstimatesPage({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}) {
  const params = await searchParams;
  const query = String(params.q ?? "").trim().slice(0,100);
  const edition = await activeEstimates();
  const filtered = (edition?.rows ?? []).filter(row => row.name.includes(query) || row.id === query);
  const pages = Math.max(1,Math.ceil(filtered.length / 30));
  const page = Math.min(pages,Math.max(1,Number.parseInt(params.page ?? "1",10) || 1));
  const dest = (n:number) => "?" + new URLSearchParams({q:query,page:String(n)});
  return <main className="mx-auto max-w-3xl px-4 py-10 text-ink">
    <Link href="/ranking" className="text-control text-accent">전국 공식 순위</Link>
    <h1 className="mt-4 text-3xl font-bold">별도 추정 목록</h1>
    <p className="mt-3 text-muted">분양 세대의 90% 이상에서 가격을 확인한 별도 추정입니다. 거래 2건을 활용한 단지는 3건 이상으로 확인한 세대가 70% 이상이며 각 거래 쌍의 가격 차이가 20% 이내입니다. 남은 면적군은 인접 면적군 단가로 보완하며 공식 순위와 합계에서 제외합니다.</p>
    {!edition ? <p className="my-8">현재 공표판에 연결된 별도 추정 목록을 준비하고 있습니다.</p> : <>
      <p className="my-4 text-control">{edition.date} 기준 · 전국 {edition.rows.length.toLocaleString("ko-KR")}곳 · 단지명순</p>
      <form className="mb-5 flex gap-2"><label className="grow"><span className="sr-only">단지명 또는 단지 번호</span><input defaultValue={query} name="q" placeholder="단지명 또는 단지 번호" className="w-full rounded-lg border border-[var(--ko-border)] bg-surface px-3 py-2" /></label><button className="rounded-lg border border-[var(--ko-border)] px-3">검색</button></form>
      {query && <p>{filtered.length}곳 검색됨</p>}
      <ul className="divide-y divide-[var(--ko-border)]">{filtered.slice((page-1)*30,page*30).map(row=><li key={row.id} className="py-3"><Link href={"/complex/"+row.id} className="font-semibold text-accent">{row.name}</Link>
        <p className="tabular-nums">{row.krw.toLocaleString("ko-KR")}원</p><p className="text-caption text-muted">{row.twoCoverage === undefined ? <>일부 면적 추정 포함 · 분양 세대의 {row.coverage.toFixed(2)}% 가격 확인</> : <>일부 면적은 최근 거래 2건으로 계산 · 3건 확인 비율 {row.coverage.toFixed(2)}% · 2건 포함 비율 {row.twoCoverage.toFixed(2)}%</>}</p></li>)}</ul>
      <nav aria-label="페이지" className="mt-5 flex gap-4">{page>1 && <Link href={dest(page-1)}>이전</Link>}<span>{page} / {pages}</span>{page<pages && <Link href={dest(page+1)}>다음</Link>}</nav></>}
  </main>;
}
