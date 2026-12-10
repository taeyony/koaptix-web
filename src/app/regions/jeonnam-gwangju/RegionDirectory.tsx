"use client";

import { useEffect, useMemo, useState } from "react";

import { usePublicationRefreshKey } from "../../../components/home/PublicationAutoRefresh";
import { publicComplexName } from "../../../lib/koaptix/rankingPresentation";
import { CapitalMapV2 as RegionalMap, type MapPayload } from "../../../components/home/v2/CapitalMapV2";
import { REGIONAL_BOARDS, REGION_DIRECTORY, SPECIAL_CITY, specialCityDistricts, matchesRegionQuery, broaderSearches } from "../../../lib/koaptix/jeonnamGwangju";
import { readRegionalBoards, type RegionalDirectory } from "../../../lib/koaptix/regionalPublishedDirectory";
import { complexDirectoryHref, INTEGRATED_DIRECTORY_SCOPE, publishedDirectoryHref } from "../../../lib/koaptix/regionComplexDirectory";
const won = new Intl.NumberFormat("ko-KR");
const regionLabel = (code: string) => code === "GWANGJU_ALL" ? "광주권" : "전남권";

type LocationRow = {id:string;name:string;aliases:string[];district:string;dong:string;board:string};
type DirectoryProps = {locations: LocationRow[]};
export default function RegionDirectory({locations, queryString, initialDirectory, initialMap}: DirectoryProps & { queryString: string; initialDirectory: RegionalDirectory | null; initialMap: MapPayload | null }) {
  const params = new URLSearchParams(queryString);
  const initialQuery = params.get("q") || "";
  const mapOpen = params.get("view") === "map";
  const filters = { universe: INTEGRATED_DIRECTORY_SCOPE, q: initialQuery, district: params.get("district") ?? "", asOf: params.get("asOf") ?? "" };
  return <>
    <nav aria-label="통합특별시 탐색" className="mt-4 flex flex-wrap gap-5">
      <a className="ko-text-link" href={publishedDirectoryHref({ universe: INTEGRATED_DIRECTORY_SCOPE, q: initialQuery })}>권역별 공표 순위</a>
      <a className="ko-text-link" href={complexDirectoryHref({ ...filters, order: "amount" })}>산정 금액순</a>
      <a className="ko-text-link" href={complexDirectoryHref(filters)}>전체 단지</a>
      <a className="ko-text-link" href={REGION_DIRECTORY+"?view=published"} aria-current={!mapOpen ? "page" : undefined}>권역별 공표 비교</a>
      <a className="ko-text-link" href={REGION_DIRECTORY+"?view=map"} aria-current={mapOpen ? "page" : undefined}>전국 공개 표본 지도</a>
    </nav>
    {mapOpen ? <RegionalMap universeCode="KOREA_ALL" universeLabel="전국" universeUnavailable={false} initialPayload={initialMap} initialProvince={SPECIAL_CITY} /> :
      <DirectorySearch key={queryString + (initialDirectory?.stamp ?? "")} initialDirectory={initialDirectory} initialQuery={initialQuery} initialDistrict={params.get("district")?.split(/\s+/).pop() ?? ""} locations={locations} />}
  </>;
}

function DirectorySearch({ initialQuery, initialDistrict, locations, initialDirectory }: DirectoryProps & { initialDirectory: RegionalDirectory | null; initialQuery: string; initialDistrict: string }) {
  const stamp = usePublicationRefreshKey();
  const [directory, setDirectory] = useState(initialDirectory);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [district, setDistrict] = useState(initialDistrict);
  const [limit, setLimit] = useState(30);

  useEffect(() => {
    if (!stamp || stamp === directory?.stamp) return;
    if (directory && Number(stamp.split(":")[0]) <= Number(directory.stamp.split(":")[0])) { setRefreshFailed(true); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    let active = true;
    setRefreshFailed(false);
    Promise.all(REGIONAL_BOARDS.map(async code => {
      const response = await fetch("/api/ranking?" + new URLSearchParams({universe_code: code, limit: "1000"}), { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error("Public board unavailable");
      return response.json();
    })).then(boards => {
      const next = readRegionalBoards(boards, stamp);
      if (active) { setDirectory(next); setLimit(30); }
    }).catch(() => { if (active) setRefreshFailed(true); })
      .finally(() => window.clearTimeout(timer));
    return () => { active = false; window.clearTimeout(timer); controller.abort(); };
  }, [stamp, directory]);

  const districts = useMemo(() => Array.from(new Set([...specialCityDistricts, ...(directory?.rows ?? []).map(r => r.district)])).sort((a,b) => a.localeCompare(b,"ko")), [directory]);
  const visibleDistrict = districts.includes(district) ? district : "";
  const matchingLocations = useMemo(() => query.trim().length < 2 ? [] : locations.filter(row =>
    (!visibleDistrict || row.district === visibleDistrict) &&
    [row.name,...row.aliases].some(name=>matchesRegionQuery({...row,name},query))
  ),[query,locations,visibleDistrict]);
  const matchedBoards = useMemo(() => new Map(matchingLocations.map(row => [row.id, row.board])), [matchingLocations]);
  const rows = useMemo(() => (directory?.rows ?? []).filter(row =>
    (!visibleDistrict || row.district === visibleDistrict) &&
    (matchesRegionQuery(row,query) || matchedBoards.get(String(row.id)) === row.board)
  ), [directory,query,visibleDistrict,matchedBoards]);
  if (!directory || (stamp && stamp !== directory.stamp)) return <p role="status" className="mt-4">{refreshFailed || !directory ? "현재 공표 행사의 두 권역 목록을 함께 확인할 수 없습니다." : "새 공표 행사의 두 권역 목록을 불러오는 중입니다."}</p>;
  return <>
    <h2 className="mt-6 text-xl font-bold">광주권·전남권 공표 시가총액 비교</h2>
    <p className="mt-2 text-sm text-muted"><time dateTime={directory.date}>{directory.date}</time> 기준 · 두 권역이 공표한 {won.format(directory.rows.length)}곳을 금액순으로 표시합니다. 마지막 금액은 이 목록 안의 최솟값입니다.</p>
    <a className="ko-text-link inline-flex min-h-11 items-center" href={complexDirectoryHref({universe: INTEGRATED_DIRECTORY_SCOPE, district: visibleDistrict, q: query})}>공표 순위 밖 단지와 참고 시총 찾기 ↗</a>
    <div className="my-6 grid gap-3 sm:grid-cols-[2fr_1fr]">
      <label className="font-semibold">단지명·지역명
        <input type="search" value={query} onChange={e=>{setQuery(e.target.value);setLimit(30);}} placeholder="예: 광주 서구 더샵염주, 전남 순천시"
          className="mt-1 min-h-11 w-full rounded-lg border border-[var(--ko-border)] bg-surface px-3" />
      </label>
      <label className="font-semibold">시·군·구
        <select value={visibleDistrict} onChange={e=>{setDistrict(e.target.value);setLimit(30);}} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--ko-border)] bg-surface px-3">
          <option value="">전체</option>{districts.map(name=><option key={name}>{name}</option>)}
        </select>
      </label>
    </div>
    <p className="mb-2 text-sm text-muted" role="status">공표 시총 {won.format(rows.length)}곳</p>
    <ul className="divide-y divide-[var(--ko-border)]">{rows.slice(0,limit).map(row=><li key={row.id}>
      <a href={"/ranking?" + new URLSearchParams({universe:row.board,complexId:row.id})} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:text-accent">
        <span><strong>{publicComplexName(row.name)}</strong><span className="block text-sm text-muted">{regionLabel(row.board)} · {row.district} {row.dong}</span></span>
        <span className="tabular-nums">{won.format(row.amount)}원</span>
      </a>
    </li>)}</ul>
    {!rows.length && <div className="py-5">
      <p className="text-muted">이 기준일의 공개 단지 목록에서 일치하는 결과가 없습니다.</p>
      {broaderSearches([visibleDistrict,query].filter(Boolean).join(" ")).map(({board,href}) =>
        <a key={board} href={href} className="ko-text-link mr-4 inline-flex min-h-11 items-center">{regionLabel(board)} 기존 검색에서 더 찾기</a>)}
    </div>}
    {rows.length > limit && <button type="button" onClick={()=>setLimit(n=>n+30)} className="ko-text-link min-h-11">단지 더 보기</button>}
    <nav aria-label="권역별 공표 순위와 지도" className="mt-8 flex flex-wrap gap-4 border-t border-[var(--ko-border)] pt-4">
      {REGIONAL_BOARDS.map(code=><span key={code} className="flex gap-3">
        <a className="ko-text-link" href={"/ranking?" + new URLSearchParams({universe:code,view:"published",...(query ? {q:query} : {}),...(visibleDistrict ? {district:visibleDistrict} : {})})}>{regionLabel(code)} 공표 순위</a>
        <a className="ko-text-link" href={"/map?universe="+code}>{regionLabel(code)} 상세 지도</a>
      </span>)}
    </nav>
  </>;
}
