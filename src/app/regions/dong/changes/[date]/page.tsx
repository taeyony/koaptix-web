import Movers from "../../../../../lib/weekly/Movers";
import board from "../../../../../lib/weekly/leaders.json";
import { notFound } from "next/navigation";
import { issues, type Change } from "../../../../../lib/weekly/archive";
import type { Metadata } from "next";

type Props={params:Promise<{date:string}>};
export const dynamicParams=false;
export function generateStaticParams(){return issues.map(({date})=>({date}));}
const path=(d:string)=>"/regions/dong/changes/"+d;
function get(d:string){
  const issue=issues.find(s=>s.date===d);
  if(!issue) notFound();
  return issue;
}
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const {date,mock}=get((await params).date);
  const title="이번 주 동네 변화 · "+date+" | KOAPTIX";
  const description="시도별 공식 시가총액 변동률과 이번 주 동 1위 교체 및 접전을 확인하세요.";
  return {title,description,alternates:{canonical:path(date)},robots:mock?{index:false,follow:false}:undefined,
    openGraph:{title,description,url:path(date),images:["/opengraph-image.jpg"]}};
}
const amount=(n:number)=>n.toLocaleString("ko-KR")+"원";
const md=(s:string)=>s.slice(5).replace("-","/");
const sections=[
  ["교체","두 주 모두 1위를 표시한 곳","추정도 포함한 동 순위에서 두 주 모두 비교할 단지가 있고 1위가 달라졌어요."],
  ["접전","1위 접전","두 주 중 한 번이라도 추정 금액이 선두와 가까웠어요. 보류도 겹치면 이곳에만 실었어요."],
  ["보류","1위 표시 보류","거래나 세대수 등 추가 확인이 필요한 주가 있어요. 첫 줄이 바뀌어도 교체로 세지 않아요."],
  ["단독","비교 대상 부족","한 주 이상 금액을 표시할 수 있는 단지가 한 곳뿐이에요."],
  ["재확인","실거래 재확인","순위 밖 단지의 규모를 확인하기 어려워 교체 수에서 뺐어요."],
  ["공식만","공식 순위에서만 첫 줄이 바뀐 곳","추정을 포함한 동네 첫 줄은 그대로예요. 아래에는 공식 단지만 놓고 본 첫 줄을 표시합니다."]
];
function Point({value,when,strict}:{value:Change["after"];when:string;strict:boolean}){
  const row=strict?value.official:value.top;
  if (!row) return null;
  const state=strict?value.officialState:value.state;
  return <div className="min-w-0 rounded-xl bg-[var(--ko-bg)] px-4 py-3">
    <div className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-muted">
      <time dateTime={when}>{md(when)}</time>
      <span>{state==="표시"?(strict?"공식 중 첫 줄":"1위"):state==="경합"?"접전":state==="유일"?"한 곳만 표시":"1위 보류"}</span>
    </div>
    <p className="mt-1 break-keep font-bold [overflow-wrap:anywhere]">{row[1]}</p>
    <p className="mt-1 break-words text-sm tabular-nums"><span className="font-semibold text-accent">{row[4]}</span> {amount(Number(row[2]))}</p>
    {!strict && <p className="mt-1 text-sm text-muted">최근 1년 거래 {value.risk.sales}건</p>}
    {value.risk.above>0 && <p className="mt-1 text-sm text-muted">공식 첫 단지 금액 이상인 추정 단지 {value.risk.above}곳</p>}
  </div>;
}
export default async function Neighborhood({params}:Props){
  const {date,previous,rows,mock}=get((await params).date);
  const count=(name:string)=>rows.filter(x=>x.group===name).length;
  return <main data-weekly="town" className="mx-auto max-w-3xl break-keep px-4 py-8 text-ink sm:px-8 sm:py-12">
    <a href="/" className="text-sm font-bold text-accent">← 홈</a>
    <p className="mt-6 text-sm font-semibold text-accent">{date} 이번 주 기준{mock?" · 모의 비교":""}</p>
    <h1 className="mt-2 text-3xl font-bold leading-tight">이번 주 동네 변화</h1>
    <p className="mt-3 leading-7">{md(previous)} → {md(date)} · 동 1위 교체 <b>{count("교체")}곳</b>, 접전 <b>{count("접전")}곳</b>. 과거 모의에서 교체의 절반 이상이 4주 안에 되돌아갔어요.</p>
    {board.current.date===date && board.previous.date===previous && <Movers groups={board.groups}/>}
    <h2 className="mt-8 text-xl font-bold">동네 순위표 첫 줄의 변화</h2>
    <p className="mt-3 leading-7">{md(previous)} → {md(date)} 첫 단지가 바뀐 읍·면·동 {rows.length-count("공식만")}곳 중 두 주 모두 1위를 표시한 곳은 <strong>{count("교체")}곳</strong>입니다. {count("교체")===1 && rows.find(x=>x.group==="교체")?.name+"입니다."}</p>
    <p className="mt-3 rounded-xl bg-[var(--ko-accent-soft)] p-4 text-sm leading-6">순위는 다시 바뀔 수 있어요. 과거 26주 모의 비교에서 교체 445건 중 55.3%는 4주 안에 이전 선두가 돌아왔어요.</p>
    <nav aria-label="변동 분류" className="mt-4 flex flex-wrap gap-2">
      {sections.map(([name],i)=>count(name)>0 && <a key={name} className="rounded-full border border-[var(--ko-border)] px-3 py-2 text-sm font-bold text-accent" href={"#section-"+i}>{name==="단독"?"비교 부족":name==="공식만"?"공식만 별도":name} {count(name)}</a>)}
    </nav>
    {sections.map(([name,label,note],i)=>{
      const items=rows.filter(x=>x.group===name);
      const strict=name==="공식만";
      if (!items.length) return null;
      return <section className="mt-8 scroll-mt-24" id={"section-"+i} key={name}>
        <h2 className="text-xl font-bold">{label} · {items.length}곳</h2>
        {name!=="교체" && <p className="mt-2 text-sm leading-6 text-muted">{note}</p>}
        <details open={["교체","접전"].includes(name)}><summary className="mt-2 cursor-pointer text-sm text-accent">동네별 금액 비교</summary>
        {items.map(x=><article key={x.code} className="mt-4 rounded-2xl border border-[var(--ko-border)] bg-[var(--ko-surface)] p-4 sm:p-5">
          <h3 className="text-lg font-bold">{x.name}</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Point when={previous} value={x.before} strict={strict}/>
            <Point when={date} value={x.after} strict={strict}/>
          </div>
          {!strict && x.after.gap!==null && <p className="mt-3 text-sm font-semibold">이번 주 첫 두 단지 차이 {amount(x.after.gap)}</p>}
          {x.after.risk.hidden>0 && <p className="mt-2 text-sm text-muted">순위표 밖 {x.after.risk.hidden}곳은 거래 평균과 세대수로 볼 때 선두보다 클 수 있어요. 공식 금액은 확인되지 않았어요.</p>}
          {x.after.risk.unknown>0 && <p className="mt-2 text-sm text-muted">이번 주 순위표 밖에서 최근 1년 거래가 확인되지 않은 단지 {x.after.risk.unknown}곳</p>}
          <a className="mt-2 inline-block py-2 text-sm font-bold text-accent" href={"/regions/dong?district="+x.code.slice(0,5)+"&dong="+x.code}>현재 동 순위 보기 →</a>
        </article>)}</details>
      </section>;
    })}
    <p className="mt-8 text-sm leading-6 text-muted">과거 모의 비교는 2026년 10월 27일까지의 26주를 같은 명단으로 다시 계산한 결과입니다. 이 페이지는 각 기준일의 공식·별도 추정·조사 추정 금액을 비교했습니다. 순위표 밖은 확인한 거래와 세대수로 살폈습니다. 거래가 없거나 귀속이 불명확한 단지의 가치는 알 수 없습니다. 현재 동 순위는 이후 공표로 달라질 수 있습니다.</p>
    <nav className="mt-4 flex gap-3" aria-label="기준일별 기록">{issues.map(x=><a className="text-accent" key={x.date} href={path(x.date)}>{x.date}</a>)}</nav>
  </main>;
}
