import { share } from "../../../lib/koaptix/share/cards";
import { districtFor } from "../../../lib/koaptix/dong.server";
import { findEstimate } from "../../../lib/koaptix/estimatedPublication.server";
import { getCurrentDirectory } from "../../../lib/koaptix/currentDirectory.server";
import { regionChoices } from "../../../lib/koaptix/regionChoices";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatKrwCompact } from "../../../lib/formatters";
import { SubtotalValue } from "../../../components/RegionalSubtotal";
import { DirectoryModeNav } from "../../../components/DirectoryModeNav";
import { browseRegionComplexes } from "../../../lib/koaptix/regionComplexBrowse.server";
import { complexDirectoryHref, directoryDateLabel, INTEGRATED_DIRECTORY_SCOPE, type DirectoryFilters } from "../../../lib/koaptix/regionComplexDirectory";
import { DEFAULT_UNIVERSE_CODE, getSearchUniverseRegistry } from "../../../lib/koaptix/universes";

export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const q=await searchParams;
  const read=(k:string)=>typeof q[k]==="string" ? q[k].trim() : "";
  const id=read("universe")||DEFAULT_UNIVERSE_CODE;
  const district=read("district");
  const code=district?districtFor(district,id)?.[0]:undefined;
  const url="/regions/complexes?"+new URLSearchParams({universe:id,...(district?{district}:{})});
  const tags=share(read("asOf")||read("q")||(district&&!code)?"default":"region",url,code?"SGG_"+code:id);
  return {...tags,robots:{index:false,follow:true}};
}
type Params = Record<string,string | string[] | undefined>;
const macros = getSearchUniverseRegistry().filter(option => option.scope === "MACRO");
const field = "mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-[var(--ko-border)] bg-surface px-3 text-ink";
const submit = "self-end min-h-11 rounded-lg border border-[var(--ko-border)] px-4 font-semibold text-accent";
const number = new Intl.NumberFormat("ko-KR");

export default async function RegionalComplexDirectory({searchParams}: {searchParams: Promise<Params>}) {
  const params = await searchParams;
  const read = (key: string) => typeof params[key] === "string" ? params[key].trim() : "";
  const byAmount = read("order") !== "name";
  const filters: DirectoryFilters = {universe:read("universe") || DEFAULT_UNIVERSE_CODE, district:read("district"), q:read("q"), asOf:read("asOf"), order:byAmount ? "amount" : "name"};
  const current = filters.asOf ? null : await getCurrentDirectory();
  const data = browseRegionComplexes(filters, Number(read("page") || 1), current);
  if (!data) notFound();
  const selected = filters.asOf ? directoryDateLabel(filters.asOf) : null;
  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-8 text-ink sm:px-8">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--ko-border)] pb-4">
      <Link href="/" prefetch={false} className="font-bold">KOAPTIX</Link>
      <DirectoryModeNav active={byAmount ? "amount" : "directory"} filters={filters} />
    </header>
    <h1 className="mt-7 text-3xl font-bold">{byAmount ? "산정 금액순" : "전체 단지"}</h1>
    <p className="mt-2 text-muted">{data.label}에서 찾을 수 있는 {number.format(data.scopedCount)}곳 · 공표 순위에 없는 단지도 함께 보여드려요.</p>
    {filters.universe === INTEGRATED_DIRECTORY_SCOPE && <a href="/regions/jeonnam-gwangju?view=map" className="ko-text-link inline-flex min-h-11 items-center">지도 보기</a>}
    {!filters.asOf && <p className="mt-2 text-sm text-muted">{current ? `전국 공표 단지는 ${current.date} 공표 금액을 표시합니다. 다른 단지는 행에 적힌 날짜의 참고 자료를 사용합니다.` : "현재 전국 공표 금액을 불러올 수 없어 행에 적힌 날짜의 보존 자료를 표시합니다."}</p>}
    <form action="/regions/complexes" className="mt-5 flex flex-wrap items-end gap-2">
      <div><label className="font-semibold" htmlFor="directory-region">권역</label><select id="directory-region" className={field} name="universe" defaultValue={filters.universe}>
        
        {regionChoices(macros,filters.universe).map(r=><option key={r.code} value={r.code}>{r.label}</option>)}
        {filters.universe.startsWith("SGG_") && <option value={filters.universe}>{data.label}</option>}
      </select></div>
      {filters.q && <input type="hidden" name="q" value={filters.q}/>}
      {filters.asOf && <input type="hidden" name="asOf" value={filters.asOf}/>}
      <input type="hidden" name="order" value={filters.order}/>
      <button className={submit}>권역 변경</button>
    </form>
    <form action="/regions/complexes" className="my-4 grid gap-2 sm:grid-cols-[1fr_1.3fr_1fr_auto]">
      <input type="hidden" name="universe" value={filters.universe}/>
      <input type="hidden" name="order" value={filters.order}/>
      <div className="min-w-0"><label className="font-semibold" htmlFor="directory-district">시·군·구</label><select id="directory-district" className={field} name="district" defaultValue={data.activeDistrict}>
        <option value="">전체</option>
        {data.activeDistrict && !data.districts.includes(data.activeDistrict) && <option value={data.activeDistrict}>{data.activeDistrict} · 지역 확인 필요</option>}
        {data.districts.map(name=><option key={name} value={name}>{name}</option>)}
      </select></div>
      <label className="min-w-0 font-semibold">단지명·동네<input type="search" name="q" defaultValue={filters.q} maxLength={100} className={field} placeholder="단지명 또는 동네"/></label>
      <div className="min-w-0"><label className="font-semibold" htmlFor="directory-order">{byAmount ? "금액 기준일" : "정렬 기준"}</label><select id="directory-order" className={field} name="asOf" defaultValue={filters.asOf}>
        <option value="">{byAmount ? "단지별 최근 금액" : "단지명순"}</option>{data.dates.map(key=>{const {date,basis}=directoryDateLabel(key);return <option key={key} value={key}>{date} {basis}{byAmount ? "" : "순"}</option>})}
      </select></div>
      <button className={submit}>찾기</button>
    </form>
    {filters.q && <Link href={"/ranking/estimates?"+new URLSearchParams({q:filters.q})} className="mt-3 inline-block text-control text-accent">별도 추정 목록에서 검색</Link>}
    {filters.q && !selected && <p className="mt-2 text-sm text-muted">단지명이나 등록된 별칭이 일치하는 곳을 먼저 보여드려요.</p>}
    <p role="status" className="mt-5 border-t border-[var(--ko-border)] pt-4 text-sm text-muted">검색 결과 {number.format(data.foundCount)}곳{(selected || byAmount) &&
      <> · {selected ? selected.date + " " + selected.basis : "최근 산정 금액"} 확인 {number.format(data.pricedCount)}곳{data.partialCount > 0 && <> (일부 세대 소계 {number.format(data.partialCount)}곳 포함)</>} · 미확인 {number.format(data.foundCount-data.pricedCount)}곳</>}</p>
    {byAmount ? <p className="mt-1 text-sm text-muted">{selected ? "선택한 기준일의 금액이 큰 순서예요." : "단지마다 최근 금액의 기준일이 달라요. 같은 날짜끼리 보려면 기준일을 골라 주세요."} 일부 세대만 계산한 곳은 ‘참고 소계’로 표시해요.</p> :
      selected && <p className="mt-1 text-sm text-muted">{selected.basis === "당시 공표 시총" ? "그날의 전국·권역 공표 자료에서 확인된 단지부터 금액순으로 표시합니다." : "같은 날짜에 검산된 단지부터 참고 시총순으로 표시합니다."} 공식 공표 순위는 별도로 유지됩니다.</p>}
    <ul aria-label="찾아본 단지" className="divide-y divide-[var(--ko-border)]">
      {data.rows.map(row=>{const estimate=findEstimate(row.id,current?.edition);return <li key={row.id}><a href={estimate ? "/complex/"+row.id : row.href} data-complex-id={row.id} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:text-accent">
        <span><strong>{row.name}</strong>{estimate && <span className="ml-2 rounded border border-[var(--ko-border)] px-2 text-caption text-accent">별도 추정 · {estimate.coverage.toLocaleString("ko-KR",{maximumFractionDigits:2})}% 가격 확인</span>}
          {row.top && <span className="block text-sm text-accent">전국 추정 포함 {row.top.rank}위 · {row.top.officialRank == null ? "공식 순위 없음" : "공식 " + row.top.officialRank + "위"} · {row.top.asOf} 기준</span>}
          <span className="block text-sm text-muted">{row.location}{row.publishedDate && <> · 권역 공표 상세 · {row.publishedDate} 기준</>}</span></span>
        <span className="flex items-center gap-2 text-sm"><span>{row.amount !== null && row.date ? <><strong>{row.basis} <data value={row.amount} title={number.format(row.amount)+"원"}>{formatKrwCompact(row.amount)}</data></strong><time dateTime={row.date} className="block text-muted">{row.date} 기준</time></> : row.partial ? <SubtotalValue row={row.partial}/> : (selected?.basis ?? "시총")+" 미확인"}</span><span aria-hidden="true">↗</span></span>
      </a></li>})}
    </ul>
    {!data.rows.length && <p className="py-4">선택한 지역에서 일치하는 단지를 찾지 못했습니다. 동네나 단지명을 바꿔 검색해 보세요.</p>}
    {data.pages > 1 && <nav aria-label="단지 목록 페이지" className="mt-4 flex items-center justify-between gap-4 border-t border-[var(--ko-border)] pt-3">
      {data.page > 1 && <a className="ko-text-link min-h-11 py-2" href={complexDirectoryHref(filters,data.page-1)}>이전</a>}
      <span>{number.format(data.page)} / {number.format(data.pages)}페이지</span>
      {data.page < data.pages && <a className="ko-text-link min-h-11 py-2" href={complexDirectoryHref(filters,data.page+1)}>다음</a>}
    </nav>}
  </main>;
}
