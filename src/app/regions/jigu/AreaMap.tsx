"use client";

import { useKakaoLoader } from "react-kakao-maps-sdk";
import { useEffect, useRef, useState } from "react";
import raw from "./centers.json";
import { type Area, Summary, areaHref } from "./AreaSummary";
import { locationParts, provinces } from "../RegionControls";

const points: Record<string, number[]> = raw;
type Place = {id:string; label:string; count:number; coord:number[]; area?:Area};
type Pin = {item:Place; left:number; top:number; dot:boolean; anchor?:{x:number;y:number}};
function centerOf(group: Area[]) {
  const positions = group.map(item=>points[item.key]);
  return [0,1].map(axis=>positions.reduce((sum,p)=>sum+p[axis],0)/positions.length);
}
function markers(items:Area[], nationwide:boolean) {
  const areas: Place[] = items.map(item=>({id:item.key, label:item.label, count:item.count, coord:points[item.key],area:item}));
  const clusters:Place[] = [];
  if (nationwide) {
    const regions = items.map(x=>x.region.split(" · ").map(p=>locationParts(p).province));
    for (const name of provinces(regions.flat())) {
      const group=items.filter((_,i)=>regions[i].includes(name));
      clusters.push({id:name,label:name,count:group.length,coord:centerOf(group)});
    }
  }
  return {areas,clusters};
}
type Props = {items: Area[]; nationwide:boolean; params:string; choose:(sido:string)=>void; fallback:()=>void};
export default function AreaMap({items,nationwide,params,choose,fallback}:Props) {
  const [loading,error] = useKakaoLoader({
    appkey:process.env.NEXT_PUBLIC_KAKAO_MAP_API_KEY as string, libraries:["services"], retries:0,
  });
  const host=useRef<HTMLDivElement>(null);
  const [pins,setPins]=useState<Pin[]>([]);
  const [current,setCurrent]=useState<Area>();
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    const target=host.current;
    if (!target) return;
    if (loading) {
      const timer=window.setTimeout(fallback,9000);
      return ()=>window.clearTimeout(timer);
    }
    if (error || !window.kakao?.maps || items.some(x=>!points[x.key])) {fallback();return;}
    let frame=0;
    try {
      const maps=window.kakao.maps;
      const {clusters,areas}=markers(items,nationwide);
      const loc=([lat,lng]:number[])=>new maps.LatLng(lat,lng);
      const map=new maps.Map(target,{center:loc(centerOf(items)),level:9});
      map.addControl(new maps.ZoomControl(),maps.ControlPosition.RIGHT);
      const fit=()=>{
        if(areas.length===1){ map.setCenter(loc(areas[0].coord)); map.setLevel(6); }
        else {
          const bounds=new maps.LatLngBounds();
          areas.forEach(m=>bounds.extend(loc(m.coord)));
          map.setBounds(bounds,44,42,44,42);
        }
      };
      const draw=()=>{
        const width=target.clientWidth,height=target.clientHeight;
        const active=nationwide && map.getLevel()>=12 && areas.length>1 ? clusters : areas;
        target.dataset.mapLevel=String(map.getLevel());
        target.dataset.mapMode=active===clusters ? "province" : "area";
        const projection=map.getProjection();
        const next:Pin[]=[];
        const visible=active.map(item=>{
          const {x,y}=projection.containerPointFromCoords(loc(item.coord));
          return {item,x,y};
        }).filter(p=>p.x>=0 && p.x<=width && p.y>=0 && p.y<=height);
        // Keep anchors in Kakao container pixels. Two ordered rails leave the map readable.
        if(active===clusters){
          const sorted=visible.slice().sort((a,b)=>a.x-b.x || a.y-b.y);
          const split=Math.ceil(sorted.length/2);
          [sorted.slice(0,split),sorted.slice(split)].forEach((rail,side)=>{
            rail.sort((a,b)=>a.y-b.y || a.x-b.x);
            const gap=Math.min(36,(height-44)/Math.max(1,rail.length-1));
            const start=Math.max(19,Math.min(height-22-gap*(rail.length-1),
              rail.reduce((a,p)=>a+p.y,0)/rail.length-gap*(rail.length-1)/2));
            rail.forEach(({item,x,y},i)=>{
              const top=start+i*gap;
              const left=side ? width-(top<205?76:42) : 42;
              next.push({item,left,top,dot:false,anchor:{x,y}});
            });
          });
        } else for(const {item,x,y} of visible){
          const w=146;
          const px=Math.min(width-w/2-3,Math.max(w/2+3,x));
          const py=Math.min(height-23,Math.max(23,y));
          const free=(x:number,y:number)=>next.every(p=>p.dot || Math.abs(p.left-x)>=w || Math.abs(p.top-y)>=44);
          const dot=!free(px,py);
          next.push({item,left:dot?x:px,top:dot?y:py,dot,anchor:dot?undefined:{x,y}});
        }
        setPins(next);
        setLoaded(true);
      };
      const redraw=()=>{
        cancelAnimationFrame(frame);
        frame=requestAnimationFrame(()=>{try{draw();}catch{fallback();}});
      };
      fit();
      const observer=new ResizeObserver(()=>{ map.relayout(); redraw(); });
      observer.observe(target);
      maps.event.addListener(map,"bounds_changed",redraw);
      maps.event.addListener(map,"idle",redraw);
      redraw();
      return ()=>{
        cancelAnimationFrame(frame);
        observer.disconnect();
        maps.event.removeListener(map,"bounds_changed",redraw);
        maps.event.removeListener(map,"idle",redraw);
        target.replaceChildren();
      };
    } catch {fallback();}
  },[items,loading,error,nationwide,fallback]);
  const pick=(m:Place)=>m.area ? setCurrent(m.area) : choose(m.label);
  return <section aria-label="지구 지도" className="mt-4">
    <div className="relative isolate h-[380px] overflow-hidden rounded-2xl border border-[var(--ko-border)] bg-surface sm:h-[500px]">
      <div aria-label="카카오 지도" className="absolute inset-0" ref={host}/>
      {!loaded && <p role="status" className="absolute inset-x-0 top-1/2 text-center">지도를 불러오는 중이에요.</p>}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full">
        {pins.map(({item,left,top,anchor})=>anchor && <g key={item.id} data-anchor={item.id}>
          <line x1={anchor.x} y1={anchor.y} x2={left} y2={top} stroke="white" strokeWidth="3.5"/>
          <line x1={anchor.x} y1={anchor.y} x2={left} y2={top} stroke="#185561" strokeWidth="1.4" />
        </g>)}
        {pins.map(({item,anchor})=>anchor && <circle key={item.id} data-point={item.id} cx={anchor.x} cy={anchor.y} r="3.5" fill="#075664" stroke="white" strokeWidth="1.5"/>)}
      </svg>
      {pins.map(({item,left,top,dot})=>
        <button key={item.id} type="button" aria-label={item.label+" "+item.count+(item.area?"곳":"개")}
          data-pin={item.id} style={{left,top}} onClick={()=>pick(item)}
          className={"absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-accent shadow-md focus:z-30 " +
            (dot ? "z-10 h-4 w-4 min-h-0! min-w-0! border-none bg-transparent p-0" : !item.area ? "z-20 flex min-h-0! h-[28px] w-[70px] items-center justify-center gap-1 whitespace-nowrap bg-surface text-[11px] font-bold text-ink" : "z-20 flex max-w-[144px] items-center gap-1 whitespace-nowrap bg-surface px-2 py-1.5 text-xs font-bold text-ink")}>
          {dot ? <span className="block h-3 w-3 rounded-full border-2 border-white bg-sky-700 shadow-sm"/> : <><span className="truncate">{item.label}</span><span className="text-accent">{item.count}{item.area ? "곳":"개"}</span></>}
        </button>)}
    </div>
    {current && <div data-testid="map-selection" className="mt-3 rounded-xl border border-[var(--ko-border)] bg-surface p-4">
      <h3 className="font-bold">{current.label} · {current.count}곳</h3>
      <p className="mt-1 text-sm text-muted">{current.region}</p>
      <Summary item={current}/>
      <a className="mt-3 inline-flex min-h-10 items-center font-semibold text-accent" href={areaHref(current.key,params)}>순위 보기 →</a>
    </div>}
    <p className="mt-3 text-sm leading-6 text-muted">전국 지도에서 선 끝의 점은 해당 지역에 속한 지구들의 평균 위치예요. 확대하면 지구 안의 대표 위치를 볼 수 있어요. 겹친 지구는 아래에서 선택하세요.</p>
    <div className="mt-2 flex max-h-44 flex-wrap gap-2 overflow-y-auto" aria-label="지도 안의 지역과 지구">
      {pins.map(({item})=><button key={item.id} type="button" data-map-choice={item.id} onClick={()=>pick(item)}
        className="rounded-lg border border-[var(--ko-border)] px-3 py-2 text-sm font-semibold hover:border-accent">
        {item.label} · {item.count}{item.area?"곳":"개"}</button>)}
    </div>
  </section>;
}
