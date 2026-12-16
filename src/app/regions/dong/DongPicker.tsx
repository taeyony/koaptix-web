"use client";

import { useState } from "react";
import type { District } from "../../../lib/koaptix/dong.server";

const field = "block mt-2 min-h-12 w-full rounded-xl border border-[var(--ko-border)] bg-surface px-3 text-base text-ink";

export function DongPicker({ options, district, town, official }: {
  options: District[]; district: string; town: string; official: boolean;
}) {
  const [area, setArea] = useState(district);
  const [choice, setChoice] = useState(town);
  const towns = options.find(item => item[0] === area)?.[2] || [];
  return <form method="get" action="/regions/dong" className="mt-4 grid grid-cols-[1.25fr_1fr] gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
    <label className="min-w-0 text-sm font-semibold">시·군·구
      <select name="district" required className={field} value={area}
        onChange={e => { setArea(e.target.value); setChoice(""); }}>
        <option value="">시·군·구 선택</option>
        {options.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    <label className="min-w-0 text-sm font-semibold">읍·면·동
      <select name="dong" required className={field} disabled={!area} value={choice}
        onChange={e => setChoice(e.target.value)}>
        <option value="">읍·면·동 선택</option>
        {towns.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    {official && <input type="hidden" name="mode" value="official" />}
    <button disabled={!choice} className="col-span-2 h-12 rounded-xl bg-accent px-6 font-bold text-[color:var(--ko-bg)] disabled:opacity-50 sm:col-span-1">순위 보기</button>
  </form>;
}
