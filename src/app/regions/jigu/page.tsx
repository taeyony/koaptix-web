import { share } from "../../../lib/koaptix/share/cards";
import type { Area } from "./AreaSummary";
import { compatible, patchFor, closeRace, CloseRace, Listing, SurveyNotice, combined } from "../../../lib/koaptix/regionalSurvey.server";
import Link from "next/link";
import edition from "../../../lib/koaptix/data/district-edition.json";
import { getHomeRankDate } from "../../../lib/koaptix/queries";
import { AreaList } from "./AreaList";

type Board = {
  label: string; region: string; origin: string;
  rows: [string, string, number, number, string][];
  held: [string, string][][];
};
type Query = Record<string, string | string[] | undefined>;
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const q=await searchParams;
  const read=(k:string)=>typeof q[k]==="string" ? q[k].trim() : "";
  const id=read("id"), official=read("mode")==="official";
  const tags=id?share("jigu","/regions/jigu?id="+encodeURIComponent(id)+(official?"&mode=official":""),id,official):share("zones","/regions/jigu");
  return {...tags,robots:{index:false,follow:true}};
}
const boards = edition.boards as unknown as Record<string, Board>;
const won = (n: number) => n >= 1e12 ? (n / 1e12).toFixed(2) + "조 원" :
  (n / 1e8).toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "억 원";
const modes = ["추정 포함", "공식 단지만"];
const control = "inline-flex min-h-11 flex-1 items-center justify-center rounded-lg text-sm font-semibold text-muted aria-[current=page]:bg-[var(--ko-accent-soft)] aria-[current=page]:text-accent";

export default async function AreaPage({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams;
  const id = typeof q.id === "string" ? q.id : "";
  const official = q.mode === "official";
  const pointer = await getHomeRankDate("KOREA_ALL").catch(() => null);
  const p = edition.publication;
  const active = pointer && pointer.snapshot_date === p.date && pointer.generation_id === p.generation &&
    Number(pointer.publication_version) === p.version && pointer.publication_event_id === p.event;
  const board = Object.hasOwn(boards, id) ? boards[id] : undefined;
  const expanded=!official && compatible(p);
  const extra=expanded ? patchFor(id,"zones") : undefined;
  const rows=combined(board?.rows.filter(r => !official || r[3]) ?? [], extra);
  const race = closeRace(rows, extra);
  const held = extra ? [...extra.block,...extra.overlap].map(name=>[name]) : board?.held[Number(official)] ?? [];
  const pparams = new URLSearchParams();
  for (const k of ["sido","sgg","q"]) {
    const value=q[k];
    if (typeof value === "string" && value) pparams.set(k,value);
  }
  const back="/regions/jigu"+(pparams.size ? "?"+pparams : "");
  // The list and detail share the exact same weekly rows and held states.
  const index: Area[] = board || !active ? [] : Object.entries(boards).map(([key, b]): Area => {
    const patch = compatible(p) ? patchFor(key,"zones") : undefined;
    const all = combined(b.rows, patch);
    const locked = patch ? patch.block.length + patch.overlap.length : b.held[0].length;
    const state = all.length === 1 ? "유일 단지" : closeRace(all,patch) ? "1위 접전" : locked ? "1위 보류" : "1위";
    const [,name,amount,national]=all[0];
    return {key, label:b.label, region:b.region, origin:b.origin, count:all.length,
      state, name, amount, estimate: !national};
  }).sort((a,b) => b.count - a.count || a.label.localeCompare(b.label, "ko"));
  return <main className="mx-auto max-w-4xl px-4 py-6 text-ink sm:px-8 sm:py-9">
    <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-accent">
      <Link prefetch={false} href="/regions/complexes">지역별 단지</Link>
      <Link prefetch={false} href="/regions/dong">동 순위</Link>
      {id && <a href={back}>모든 지구</a>}
    </nav>
    <h1 className="mt-5 break-keep text-2xl font-bold tracking-tight sm:text-3xl">
      {active && board ? board.label : "지구별 시가총액 순위"}
    </h1>
    {!active ? <p role="status" className="mt-6">현재 공표판과 지구 자료를 대조하고 있어요.</p> : <>
      <p className="mt-2 break-keep text-sm leading-6 text-muted">
        {board && <>{board.region}{board.origin !== board.label && " · 원사업명 " + board.origin}<br /></>}
        {p.date} 기준 · 사업지구 경계는 실제 생활권과 다를 수 있어요.
      </p>
      {!board ? <>
        {id && id !== "26350DA1987001" && <p role="alert" className="mt-3">해당 지구를 찾을 수 없어요.</p>}
        <AreaList items={index} />
      </> : <>
        <nav className="my-5 flex gap-1 rounded-xl border border-[var(--ko-border)] p-1" aria-label="비교 범위">
          {modes.map((mode,i) => <a key={mode} className={control} aria-current={Number(official) === i ? "page" : undefined}
            href={"/regions/jigu?id=" + encodeURIComponent(id) + (pparams.size ? "&" + pparams : "") + (i ? "&mode=official" : "")}>{mode}</a>)}
        </nav>
        <p className="text-sm font-semibold">{rows.length.toLocaleString("ko-KR")}곳 · 시가총액순</p>
        {!official && <p className="mt-1 text-sm text-muted">추정 금액은 전국 공식 순위와 합계에 포함되지 않아요.</p>}
        {extra && rows.some(r=>r[4]==="조사 추정") && <SurveyNotice overlap={extra.overlap} />}
        {race ? <CloseRace race={race}/> : rows.length > 1 && held.length > 0 && <aside data-testid="leader-hold" className="mt-4 rounded-xl bg-[var(--ko-accent-soft)] p-4 text-sm leading-6">
          <h2 className="font-bold">1위 표시 보류</h2>
          <p className="mt-1 break-keep">{extra?.overlap.length ? "1위 표시 기준보다 금액 차이가 작아요. 위치나 금액도 함께 확인해요." : "금액이나 위치가 확인되면 1위가 바뀔 수 있어요."}</p>
          <p className="mt-1 break-words">확인 대상 · {held.map(([name]) => name).join(", ")}</p>
          <details className="mt-2"><summary className="cursor-pointer font-semibold">어떻게 확인하나요?</summary><p className="mt-1">최근 12개월 매매를 전용면적별로 비교해요. 거래가 없으면 이 지구에서 확인된 세대당 최고 금액을 참고해요. 세대수가 더 많은 단지도 살피고, 모든 면적에 거래가 있어 최고가로 계산해도 선두에 못 미치면 제외해요.</p></details>
        </aside>}
        {!rows.length && <p className="mt-4">이 지구에는 공식 순위에 든 단지가 없어요.</p>}
        <ol className="mt-4 divide-y divide-[var(--ko-border)] rounded-2xl border border-[var(--ko-border)] bg-surface">
          {rows.map(([key,name,amt,national,kind],i) =>
            <li key={key} id={"apt-"+key}>
              <Listing extra={!!extra} id={key} className="block rounded-xl p-4 hover:bg-[var(--ko-accent-soft)] sm:p-5">
                <span data-testid="area-rank" className="text-sm font-semibold text-accent">
                  {rows.length === 1 ? official ? "이 지구에서 공식 순위에 든 유일한 단지" : "이 지구에서 금액이 확인된 유일한 단지" :
                    held.length ? "금액이 확인된 "+rows.length+"곳 중 "+(i+1)+"번째" :
                    (i+1)+"위 · "+rows.length+"곳 중"}
                </span>
                <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:justify-between">
                  <div><h2 className="break-words text-lg font-bold">{name}</h2>
                    <p className="text-sm text-muted">{national ? "전국 공식 "+national.toLocaleString("ko-KR")+"위" : kind+" · 공식 순위 밖"}</p>
                  </div>
                  <div className="tabular-nums sm:text-right"><strong className="text-lg">{!national && "추정 "}{won(amt)}</strong>
                    <p className="text-sm text-muted">{amt.toLocaleString("ko-KR")}원</p>
                  </div>
                </div>
              </Listing>
            </li>)}
        </ol>
      </>}
    </>}
    <footer className="mt-7 space-y-1 border-t border-[var(--ko-border)] pt-4 text-xs leading-5 text-muted">
      <p>주소가 일치하는 모든 위치가 경계에서 30m 이상 안쪽인 단지만 표시해요.</p>
      <p>출처 · <a className="underline" href="https://openapi.jigu.go.kr/down/detail.do?table=BLS5_GIS_DSTRC_BNDRY">택지정보시스템 전국 지구경계</a> {edition.boundaries} ·
        국가공간정보포털 브이월드 법정동 경계 {edition.legal} · 소상공인시장진흥공단 상가정보 등</p>
    </footer>
  </main>;
}
