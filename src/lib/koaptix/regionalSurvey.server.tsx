import "server-only";
import type { ReactNode } from "react";
import Link from "next/link";
import asset from "./data/regional-survey.json";
import { top100Href } from "./searchResults";

type Row = [string,string,number,number,string];
type Entry = {add:Row[]; block:string[]; overlap:string[]};
type Ptr = {date:string; version:number; event:string; generation:string};
const {publication,ids,towns,zones,band}=asset as unknown as {
  publication: Ptr; ids: Record<string,[number,number]>;
  towns: Record<string,Entry>; zones: Record<string,Entry>; band:number
};

export function compatible(p:Ptr) {
  return publication.date===p.date && publication.version===p.version &&
    publication.generation===p.generation && publication.event===p.event;
}
export function patchFor(key:string, kind:"towns"|"zones") {
  const dict=kind==="towns"?towns:zones;
  return Object.hasOwn(dict,key)?dict[key]:undefined;
}
export function combined(rows:Row[], patch?:Entry) {
  return patch?.add.length ? [...rows,...patch.add].sort((a,b)=>b[2]-a[2] || (a[0]<b[0]?-1:a[0]===b[0]?0:1)) : rows;
}
export function SurveyNotice({overlap}:{overlap:string[]}) {
  return <details className="mt-3 rounded-xl border border-[var(--ko-border)] px-4 py-3 text-sm leading-6">
    <summary className="cursor-pointer font-medium text-accent">조사 추정 금액과 1위는 어떻게 정하나요?</summary>
    <p className="mt-2">최근 12개월 매매를 비슷한 전용면적별로 모아 세대수에 맞춰 계산했어요. 한 채의 가격이나 공식 시가총액이 아니에요.</p>
    <p className="mt-2">조사 추정이 1위 경쟁에 있으면 선두 금액이 비교 단지보다 {band}% 이상 커야 1위를 표시해요. 비교하는 조사 추정 단지마다 거래가 20건 이상이면 12%를 적용해요.</p>
    {!!overlap.length && <p className="mt-2 break-words">선두와 금액이 가까운 단지 · {overlap.join(", ")}</p>}
  </details>;
}
export function Listing({id,children,className,extra}:{id:string; children:ReactNode; className:string; extra:boolean}) {
  const metrics=extra && Object.hasOwn(ids,id) ? ids[id] : null;
  if (!metrics) return <Link prefetch={false} className={className} href={top100Href(id)}>{children}</Link>;
  return <Link prefetch={false} href={"/complex/"+id+"/facts"} className={className} data-testid="regional-survey">
    {children}
    <p className="mt-2 text-sm leading-5 text-muted">최근 12개월 매매 {metrics[0]}건 · 거래 면적 세대 비중 {metrics[1]}% (전용면적 ±2㎡) · 실거래 보기 →</p>
  </Link>;
}

import { districts, compareTown, rankText, currentTowns as published } from "./dong.server";
type Edition = NonNullable<ReturnType<typeof published>>;
type Pointer = Parameters<typeof published>[0];
let cache: Edition | undefined;
export function currentTowns(current:Pointer,official=false) {
  const data=published(current);
  if (!data || official || !compatible(data.publication)) return data;
  if (cache) return cache;
  const regional = {...data, boards: {...data.boards}};
{
  for (const [, , towns] of districts) for (const [code] of towns) {
    const patch=patchFor(code,"towns");
    if (!patch) continue;
    const base=data.boards[code];
    const reasons=[...patch.block,...patch.overlap];
    regional.boards[code]={...base,rows:combined(base?.rows ?? [],patch),reasons,held:reasons.length,
      officialHeld:base?.officialHeld ?? 0,officialReasons:base?.officialReasons ?? []};
  }
}

  cache=regional;
  return cache;
}
export function townLink(current: Pointer | null, id: string) {
  const active = currentTowns(current);
  if (!active) return;
  for (const [town, b] of Object.entries(active.boards)) {
    const index = b.rows.findIndex(row => row[0] === id);
    if (index < 0) continue;
    const district = districts.find(d => d[0] === town.slice(0,5));
    const name = district?.[2].find(pair => pair[0] === town)?.[1];
    if (!district || !name) return;
    const board = compareTown(b);
    const patch=compatible(active.publication)?patchFor(town,"towns"):undefined;
    return { reasons: patch?.block??board.reasons, overlap:patch?.overlap??[], href: "/regions/dong?district=" + district[0] + "&dong=" + town + "#apt-" + id,
      text: district[1] + " " + (b.rows.length === 1 ? name + " · " : "") + rankText(name, board, index) };
  }
}
