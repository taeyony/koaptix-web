export const provinceNames: Record<string, string> = {
  서울특별시: "서울", 경기도: "경기", 인천광역시: "인천", 강원특별자치도: "강원",
  대전광역시: "대전", 세종특별자치시: "세종", 충청북도: "충북", 충청남도: "충남",
  전북특별자치도: "전북", 광주광역시: "광주", 전라남도: "전남", 경상북도: "경북",
  대구광역시: "대구", 경상남도: "경남", 부산광역시: "부산", 울산광역시: "울산", 제주특별자치도: "제주",
};

export function locationParts(text: string) {
  const [first, ...rest] = text.trim().split(/\s+/);
  const city = rest.join(" ") || first;
  const province = first === "전남광주통합특별시"
    ? (["동구", "서구", "남구", "북구", "광산구"].includes(city) ? "광주" : "전남")
    : provinceNames[first] ?? first;
  return { province, city, full: text };
}

export function provinces(values: string[]) {
  return [...new Set([...Object.values(provinceNames), ...values])].filter(v => values.includes(v));
}

export function Choice({label, value, options, select}: {
  label: string; value: string; options: [string, number][]; select: (name: string) => void;
}) {
  return <fieldset className="mt-4 min-w-0">
    <legend className="mb-2 text-sm font-semibold">{label}</legend>
    <div className="flex flex-wrap gap-1.5">
      {options.map(([name, count]) => <button key={name} type="button" aria-pressed={name === value}
        onClick={() => select(name)} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--ko-border)] bg-surface px-3 py-2 text-sm font-semibold hover:border-accent aria-pressed:border-accent aria-pressed:bg-[var(--ko-accent-soft)] aria-pressed:text-accent">
        {name}<span className="text-xs font-normal tabular-nums opacity-80">{count}</span>
      </button>)}
    </div>
  </fieldset>;
}
