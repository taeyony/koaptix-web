export type Area = {
  key: string; label: string; region: string; origin: string; count: number;
  state: "1위" | "1위 보류" | "1위 접전" | "유일 단지";
  name: string; amount: number; estimate: boolean;
};
export function areaHref(key:string, params:string) {
  return "/regions/jigu?id="+encodeURIComponent(key)+(params ? "&"+params : "");
}
export function Summary({item}: {item: Area}) {
  return <div className="mt-3 border-t border-[var(--ko-border)] pt-3 text-sm leading-6">
    <div className="flex flex-wrap items-baseline gap-x-2">
      <strong className="text-accent">{item.state}</strong>
      <span className="min-w-0 break-words font-medium [font-family:system-ui,sans-serif]">{item.name}</span>
    </div>
    <div className="mt-0.5 text-muted">
      {item.state === "1위 접전" || item.state === "1위 보류" ? "목록 최고액 · " : ""}
      {item.estimate && "추정 "}<span className="tabular-nums">{item.amount.toLocaleString("ko-KR")}원</span>
    </div>
  </div>;
}
