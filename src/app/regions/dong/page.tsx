import week from "../../../lib/weekly/current.json";
import { share } from "../../../lib/koaptix/share/cards";
import { currentTowns, compatible, patchFor, closeRace, CloseRace, Listing, SurveyNotice } from "../../../lib/koaptix/regionalSurvey.server";
import Link from "next/link";
import { getHomeRankDate } from "../../../lib/koaptix/queries";
import { compareTown, districtFor, districts, rankText } from "../../../lib/koaptix/dong.server";
import { DongPicker } from "./DongPicker";

export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const q=await searchParams;
  const read=(k:string)=>typeof q[k]==="string" ? q[k].trim() : "";
  const district=districtFor(read("district"),read("region"));
  const key=district?.[2].find(t=>t[0]===read("dong"))?.[0];
  const official=read("mode")==="official";
  const tags=key?share("dong","/regions/dong?district="+district![0]+"&dong="+key+(official?"&mode=official":""),key,official):share("towns","/regions/dong");
  return Object.keys(q).length ? {...tags,robots:{index:false,follow:true}} : {...tags,alternates:{canonical:"https://www.koaptix.com/regions/dong"}};
}
const money = (won: number) => won >= 1e12 ? (won / 1e12).toFixed(2) + "조 원" :
  won >= 1e8 ? (won / 1e8).toLocaleString("ko-KR", {maximumFractionDigits: 1}) + "억 원" : won.toLocaleString("ko-KR") + "원";

type Params = Record<string, string | string[] | undefined>;
export default async function TownPage({searchParams}: {searchParams: Promise<Params>}) {
  const params = await searchParams;
  const read = (k: string) => typeof params[k] === "string" ? params[k].trim() : "";
  const district = districtFor(read("district"), read("region"));
  const town = district?.[2].find(item => item[0] === read("dong"));
  const official = read("mode") === "official";
  const active = town ? currentTowns(await getHomeRankDate("KOREA_ALL").catch(() => null), official) : null;
  const extra=active && !official && compatible(active.publication) && town ? patchFor(town[0],"towns") : undefined;
  const raw = active && town && active.boards[town[0]];
  const board = raw && compareTown(raw, official);
  const link = "/regions/dong?district=" + district?.[0] + "&dong=" + town?.[0];
  const published = new Date(Date.parse(week.published) + 9 * 3600000).toISOString().slice(0, 10);
  const race = board && closeRace(board.rows, extra);
  return <main className="mx-auto max-w-3xl px-4 py-5 text-ink sm:px-8 sm:py-8">
    <nav className="flex gap-5 text-sm font-semibold text-accent">
      <Link prefetch={false} href="/regions/jigu">지구 순위</Link>
      <Link prefetch={false} href="/regions/complexes">지역별 단지</Link>
      <Link prefetch={false} href="/ranking?universe=KOREA_ALL&view=published">전국 공식 순위</Link>
    </nav>
    <h1 className="mt-4 text-2xl sm:mt-7 sm:text-3xl font-bold tracking-tight">동별 시가총액 순위</h1>
    {(!town || active?.publication.event === week.event) && (
      <p className="mt-2 flex flex-wrap gap-x-2 text-sm leading-6 text-muted">
        <span>순위 기준일 {week.date}</span><span>공표일 {published}</span>
      </p>
    )}
    <p className="mt-2 text-sm leading-6 text-muted">법정동 기준 · 이 페이지 주소로 목록을 공유해요.</p>
    <DongPicker selected={read("sido")} key={link} options={districts} district={district?.[0] || ""} town={town?.[0] || ""} official={official} />
    {!town && params.dong !== undefined && <p role="alert" className="mt-5">시·군·구와 읍·면·동을 다시 확인해 주세요.</p>}
    {district && town && <section className="mt-6 sm:mt-10" aria-label="동별 비교">
      <p className="text-sm text-muted">{district[1]}</p>
      <h2 className="mt-1 text-2xl font-bold">{town[1]}</h2>
      <nav aria-label="비교 범위" className="my-3 flex gap-1 rounded-xl border border-[var(--ko-border)] p-1 text-sm font-semibold">
        {["추정 포함","공식 단지만"].map((label,i) => <a key={label}
          aria-current={official === Boolean(i) ? "page" : undefined}
          className="flex min-h-11 flex-1 items-center justify-center rounded-lg text-muted aria-[current=page]:bg-[var(--ko-accent-soft)] aria-[current=page]:text-accent"
          href={link + (i ? "&mode=official" : "")}>{label}</a>)}
      </nav>
      {!active ? <p>현재 공표판과 동별 자료를 대조하고 있어요. 대조가 끝나면 순위를 표시합니다.</p> :
        !board || !board.rows.length ? <p>선택한 범위에서 금액을 확인한 단지가 없어요.</p> :
        <>
          <p className="text-sm leading-6 text-muted">{official ? "전국 공식 순위에 든 단지끼리 비교해요." :
            "추정 금액은 공식 순위와 합계에서 제외해요."}</p>
          {extra && board.rows.some(r=>r[4]==="조사 추정") && <SurveyNotice overlap={extra.overlap} />}
          {race ? <CloseRace race={race}/> : board.held > 0 && <aside role="note" className="mt-3 rounded-xl bg-[var(--ko-accent-soft)] p-4 text-sm leading-6">
            <p className="font-semibold">1위 표시 보류</p>
            {(extra?.block ?? board.reasons).length>0 && <p className="mt-1 break-words">금액 미확인 · {(extra?.block ?? board.reasons).join(" · ")}</p>}
            {!!extra?.overlap.length && <p className="mt-1 break-words">1위 표시 기준보다 금액 차이가 작아요 · {extra.overlap.join(" · ")}</p>}
            <details className="mt-2 text-muted">
              <summary className="cursor-pointer">어떻게 확인하나요?</summary>
              <p className="mt-1">최근 12개월 매매를 전용면적별로 비교해요. 거래가 없으면 이 동에서 확인된 세대당 최고 금액을 참고해요. 세대수가 더 많은 단지도 살피고, 모든 면적에 거래가 있어 최고가로 계산해도 선두에 못 미치면 제외해요.</p><p className="mt-1">K-apt에서 임대 전용으로 확인한 단지는 제외해요. 분양과 임대가 섞인 단지는 양쪽의 분양 세대수를 알 때 그 수로 비교해요. 확인이 어려우면 전체 세대수로 비교해요.</p>
            </details>
          </aside>}
          <ul className="mt-4 space-y-3">
            {board.rows.map(([id, name, won, national, source], index) =>
              <li key={id} id={"apt-" + id} className="scroll-mt-24 rounded-2xl border border-[var(--ko-border)] bg-surface target:border-accent">
                <Listing className="block p-4 sm:p-5" extra={!!extra} id={id}>
                  <span className="text-sm font-semibold text-accent" data-testid="dong-rank">
                    {official && board.rows.length === 1 && raw.rows.length > 1 ?
                      "이 동에서 공식 순위에 든 유일한 단지" : race && !index ? town[1] + " · 금액이 확인된 " + board.rows.length + "곳 중 1번째" : rankText(town[1], board, index)}
                  </span>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:justify-between">
                    <div><h3 className="text-lg font-bold">{name}</h3>
                      <p className="mt-1 text-sm text-muted">{national ? "전국 공식 " + national.toLocaleString("ko-KR") + "위" :
                        <span className="font-semibold text-accent">{source} · 공식 순위 밖</span>}</p></div>
                    <div className="tabular-nums sm:text-right">
                      <p className="text-lg font-bold">{!national && "추정 "}{money(won)}</p>
                      <p className="mt-1 text-sm text-muted">{won.toLocaleString("ko-KR")}원</p>
                    </div>
                  </div>
                </Listing>
              </li>)}
          </ul>
        </>}
    </section>}
  </main>;
}
