"use client";

import type { District } from "../../../lib/koaptix/dong.server";
import { Choice, locationParts, provinces } from "../RegionControls";

export function DongPicker({options, district, town, official, selected}: {
  options: District[]; district: string; town: string; official: boolean; selected: string;
}) {
  const entries = options.filter(d => d[2].length).map(([code, label, towns]) =>
    ({code, ...locationParts(label), towns}));
  const area = entries.find(r => r.code === district);
  const current = area?.province ?? selected;
  const list = entries.filter(row => row.province === current);
  const cities = list.filter(r => r.city !== r.full);
  function visit(params: Record<string,string>) {
    const query = new URLSearchParams(params);
    if (official) query.set("mode","official");
    window.location.assign("/regions/dong?" + query);
  }
  const groups = provinces(entries.map(r => r.province));
  return <div className="mt-4">
    <Choice label="시·도 · 시군구 수" value={current} options={groups.map(name =>
      [name, entries.filter(r => r.province === name).length])}
      select={sido => visit(sido === "세종" && entries.find(r=>r.province===sido)?.code
        ? { district: entries.find(r=>r.province===sido)!.code } : { sido })} />
    {cities.length > 0 && <Choice label="시·군·구 · 읍면동 수" value={area?.city ?? ""}
      options={cities.map(r=>[r.city,r.towns.length])}
      select={city=>visit({district: cities.find(r => r.city === city)!.code})}/>}
    {area && <form method="get" action="/regions/dong" className="mt-4 flex items-end gap-2">
      <input type="hidden" name="district" value={area.code}/>
      {official && <input type="hidden" name="mode" value="official"/>}
      <label className="min-w-0 flex-1 text-sm font-semibold">{area.full} · 읍·면·동
        <select className="mt-2 block min-h-12 w-full rounded-xl border border-[var(--ko-border)] bg-surface px-3 text-base text-ink"
          name="dong" required defaultValue={town}>
          <option value="">읍·면·동 선택</option>
          {area.towns.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <button className="h-12 shrink-0 rounded-xl bg-accent px-5 font-bold text-[color:var(--ko-bg)]">순위 보기</button>
    </form>}
  </div>;
}
