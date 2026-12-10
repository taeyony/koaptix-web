import { getCurrentDirectory } from "../../../lib/koaptix/currentDirectory.server";
import { searchEligibleEdition } from "../../../lib/koaptix/eligibleEdition";

export default async function EligibleSearch({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const current = await getCurrentDirectory();
  if (!current) return <main className="mx-auto max-w-3xl px-5 py-10 text-ink"><h1>전국 적격 단지 검색</h1><p>현재 공표 명단을 불러올 수 없습니다.</p></main>;
  const rows = searchEligibleEdition(query, current.rows);
  const size = 50;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.page || "1", 10) || 1));
  const link = (n: number) => "?" + new URLSearchParams({ q: query, page: String(n) });
  return <main className="mx-auto max-w-3xl px-5 py-10 text-ink">
    <h1 className="text-3xl font-bold">전국 적격 단지 검색</h1>
    <p className="my-4">{current.date} 기준 · {rows.length.toLocaleString("ko-KR")}곳</p>
    <form><label>단지명·지역·단지 ID <input name="q" defaultValue={query} className="border px-2 py-1" /></label> <button>검색</button></form>
    <ul className="my-5">{rows.slice((page-1)*size, page*size).map(row =>
      <li key={row.id} className="border-b py-2">{row.name} · {row.district} {row.dong} · {row.rank <= 1000 ? row.rank+"위" : "적격"}</li>)}</ul>
    <nav aria-label="검색 결과 페이지">{page > 1 && <a href={link(page-1)}>이전 </a>}
      {page} / {pages} {page < pages && <a href={link(page+1)}>다음</a>}</nav>
  </main>;
}
