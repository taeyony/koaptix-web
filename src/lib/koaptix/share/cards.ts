import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Metadata } from "next";
import { getInsight } from "../insights";
import { getUniverseLabel } from "../universes";
import { closeRace, combined, compatible, currentSurvey, currentTowns, patchFor } from "../regionalSurvey.server";
import { compareTown, districts } from "../dong.server";
import weekly from "../data/weekly-chain.json";
import towns from "../data/dong-edition.json";
import areas from "../data/district-edition.json";
import estimates from "../data/estimated-publication.json";
import top from "../data/top100-edition.json";

type Publication = typeof towns.publication;
type Row = [id:string, name:string, won:number, rank:number, kind:string];
type Person = [name:string, location:string, won?:number, rank?:number];
type Boards = {
  publication:Publication;
  people:Record<string,Person>;
  regions:Record<string,{rows:Row[];date:string;mode:string}>;
};
type Zone = {label:string;rows:Row[];held:unknown[][]};
export type Card = {
  kind:"lead"|"place"|"list"|"article";
  title:string; description:string; label:string; date?:string; location?:string;
  position?:string; amount?:string; trend?:number[]; rows?:{label:string;name:string;amount:string}[];
};
const p=towns.publication;
export const edition = ["s1",p.date,p.version,p.generation,p.event].join("-");
const pointer={snapshot_date:p.date,generation_id:p.generation,publication_event_id:p.event,publication_version:p.version};
const same=(v:Publication)=>v.date===p.date && v.generation===p.generation && v.version===p.version && v.event===p.event;
const matches=Boolean(p.event && p.generation && p.version>0 && same(areas.publication) && same(top.publication) &&
  top.asOf===p.date && same(estimates) && same(weekly) && compatible(p));
let cache: Boards | undefined;
function published() {
  if (!cache) {
    const data:Boards=JSON.parse(gunzipSync(readFileSync(join(process.cwd(),"src/lib/koaptix/share/public-boards.gz"))).toString());
    if (!same(data.publication)) throw Error("SHARE_EDITION");
    cache=data;
  }
  return cache;
}
export const fallback:Card = {
  kind:"lead",title:"우리 아파트, 전국 몇 등일까?",label:"아파트 시가총액 순위",
  description:"아파트 이름을 검색하고 전국과 우리 동네에서 단지 전체의 추정 시가총액을 비교해 보세요."
};
const amount=(n:number)=>{
  if (!Number.isSafeInteger(n) || n<=0) throw Error("SHARE_AMOUNT");
  return n>=1e12 ? (n/1e12).toFixed(2)+"조 원" : Math.round(n/1e8).toLocaleString("ko-KR")+"억 원";
};
const estimatesById=new Map(estimates.rows.map(r=>[r.id,r]));
const review:Record<string,string>=estimates.rentalReview;
function regionName(code:string) {
  return districts.find(d=>"SGG_"+d[0]===code)?.[1] ?? getUniverseLabel(code).replace(/\s*전체$/,"");
}
function place(id:string,view:string,region?:string):Card {
  const person=published().people[id];
  const study=top.rows.find(r=>r.id===id);
  if (!person && !study) return fallback;
  const [name,location,won,rank]=person ?? [study!.name,study!.location];
  if (!name || !location || (view==="site" && !study)) return fallback;
  const hold=Object.hasOwn(review,id);
  if (region && !hold) {
    const board=published().regions[region];
    if (!board) return fallback;
    const row=board.rows.find(r=>r[0]===id);
    const area=regionName(region);
    const position=row ? area.split(" ").at(-1)+" "+row[3].toLocaleString("ko-KR")+"위" : "지역 순위 없음";
    const money=row ? "시가총액 "+amount(row[2]) : undefined;
    return {kind:"place",title:name,label:area,location,date:board.date,position,amount:money,
      description:[board.date+" 기준",row?area+" 공개 랭킹 "+row[3]+"위":area+" "+position,money,location].filter(Boolean).join(" · ")};
  }
  const estimate=estimatesById.get(id);
  const shown=hold || rank ? undefined : estimate?.krw ??
    (study?.kind==="조사" && !study.official ? study.won : view==="facts" ? currentSurvey(pointer,id)?.won : undefined);
  const included = study?.official === null && !rank && !hold && shown === study.won;
  if (included) {
    const position = "추정 포함 " + study.rank + "위";
    return {kind:"place", title:study.name, label:"전국 시가총액 · 추정 포함", location:study.location,
      date:p.date, position, amount:"추정 " + amount(study.won),
      description:[p.date + " 기준", study.location, "전국 " + position, "추정 시가총액 " + amount(study.won)].join(" · ")};
  }
  const position=rank && !hold ? "전국 "+rank.toLocaleString("ko-KR")+"위" : hold ? "임대 세대 확인 중" : shown ? "시가총액 추정" : "공식 순위 없음";
  const money=rank && won && !hold ? "시가총액 "+amount(won) : shown ? "추정 "+amount(shown) : undefined;
  return {kind:"place",title:name,label:"단지 전체 시가총액",location,date:p.date,position,amount:money,
    description:[p.date+" 기준",rank && !hold?"전국 공개 랭킹 "+position.slice(3):position,money,location,"단지 전체의 추정 시가총액 기준입니다."].filter(Boolean).join(" · ")};
}
function list(title:string,rows:Row[],label:string,state="",date=p.date):Card {
  if (!rows.length || !title) return fallback;
  const shown=rows.slice(0,3).map(([,name,won,n],i)=>({
    label:state ? "" : i+1+"위", name, amount:(n?"":"추정 ")+amount(won)
  }));
  return {kind:"list",date,title,label:state||label,rows:shown,
    description:[title,state||label,...shown.map(r=>[r.label,r.name,r.amount].filter(Boolean).join(" ")),date+" 기준"].join(" · ")};
}
function state(rows:Row[],held:number,race:unknown) {
  return rows.length===1 ? "유일 단지" : race ? "1위 접전" : held ? "1위 보류" : "";
}
function resolve(view:string,id:string,official:boolean):Card {
  if (view==="article") {
    const a=getInsight(id);
    return a ? {kind:"article",title:a.title,label:"코앱틱스의 생각",date:a.asOf,description:a.summary} : fallback;
  }
  if (view==="insights") return {kind:"article",title:"코앱틱스의 생각",label:"데이터 이야기",description:"실거래, 단지 순위와 지역 지도를 읽는 방법을 소개합니다."};
  if (!matches || view==="default") return fallback;
  if ((view==="site" && /^[A-Za-z0-9]{1,20}$/.test(id)) || (["complex","facts"].includes(view) && /^[1-9]\d{0,9}$/.test(id))) return place(id,view);
  if (view==="complex" && /^[1-9]\d{0,9}@[A-Z_0-9]{2,32}$/.test(id)) {
    const [key,region]=id.split("@");
    return place(key,view,region);
  }
  if (view==="region") {
    if (!/^[A-Z0-9_]{2,32}$/.test(id)) return fallback;
    const b=published().regions[id];
    if (!b || !b.date || !b.rows.length) return fallback;
    const area=regionName(id);
    return list((id==="KOREA_ALL"?"전국":area)+" 시가총액",b.rows,b.mode==="HOLD"?"이전 공개판":"공식 순위","",b.date);
  }
  if (view==="top" && top.rows.length===100) {
    return list("전국 상위 100",top.rows.map(r=>[r.id,r.name,r.won,r.official??0,r.kind]),"추정 포함");
  }
  if (view==="dong" && /^\d{8,10}$/.test(id)) {
    const district=districts.find(d=>d[0]===id.slice(0,5));
    const town=district?.[2].find(t=>t[0]===id);
    const raw=currentTowns(pointer,official)?.boards[id];
    if (!raw || !town || !district) return fallback;
    const {rows,held}=compareTown(raw,official);
    const race=closeRace(rows,official?undefined:patchFor(id,"towns"));
    return list(district[1].split(" ").at(-1)+" "+town[1],rows,official?"공식 단지만":"추정 포함",state(rows,held,race));
  }
  if (view==="jigu" && Object.hasOwn(areas.boards,id)) {
    const area=(areas.boards as unknown as Record<string,Zone>)[id];
    const extra=official ? undefined : patchFor(id,"zones");
    const rows=combined(area.rows.filter(r=>!official || r[3]>0),extra);
    const held=extra?extra.block.length+extra.overlap.length:area.held[Number(official)].length;
    return list(area.label.endsWith("지구")?area.label:area.label+" 지구",rows,official?"공식 단지만":"추정 포함",state(rows,held,closeRace(rows,extra)));
  }
  const leads:Record<string,[string,string,string]>={
    home:[fallback.title,"전국 주간 시범 지수",fallback.description],
    play:["우리 아파트 순위 맞히기","우리 동네 순위 찾기","아파트 이름으로 단지 전체의 추정 시가총액 순위를 찾아보세요."],
    map:["시가총액으로 보는 우리 동네","지역별 네온맵","공개된 아파트 시가총액의 지역별 분포를 지도에서 살펴보세요."],
    towns:["우리 동네 아파트 순위","법정동별 시가총액","동을 선택해 단지별 시가총액을 비교해 보세요."],
    zones:["지구별 아파트 순위","지구별 시가총액","지구 경계 안의 아파트를 단지 전체 추정 금액으로 비교해 보세요."],
  };
  if (!Object.hasOwn(leads,view) || !weekly.available || weekly.points.length<2 || !weekly.points.every(n=>Number.isFinite(n)&&n>0)) return fallback;
  const [title,label,description]=leads[view];
  return {kind:"lead",date:p.date,title,label,description,trend:weekly.points};
}
export function card(view:string,id="",official=false):Card {
  try { return resolve(view,id,official); } catch { return fallback; }
}
export function share(view:string,url:string,id="",official=false):Metadata {
  const data=card(view,id,official);
  const title=data.title + (data.position?", "+data.position:"")+" | KOAPTIX";
  const description=data.description;
  const query=new URLSearchParams({v:edition,view:data===fallback?"default":view});
  if (data!==fallback && id) query.set("id",id);
  if (official) query.set("mode","official");
  if (data.position?.includes("추정")) query.set("estimate","1");
  const image="/share-card?"+query;
  return {title,description,openGraph:{title,description,type:"website",siteName:"KOAPTIX",locale:"ko_KR",url,
    images:[{url:image,width:1200,height:630,alt:data.title+" · "+description}]},
    twitter:{card:"summary_large_image",title,description,images:[image]}};
}
