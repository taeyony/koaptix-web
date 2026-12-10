import type { Ref } from "react";
import { formatMarketCapKrw } from "../../lib/formatters";
import { formatSaleAmount } from "../../lib/koaptix/salePresentation";
import type { ComplexValuationGap, HeldValuationDate } from "../../lib/koaptix/types";

function SaleNote({ day }: { day: HeldValuationDate }) {
  const sale = day.sale;
  if (!sale) return <p className="mt-2 text-muted">이달 공개 실거래 건수는 미확인이에요.</p>;
  const price = sale.low === sale.high ? formatSaleAmount(sale.low) : formatSaleAmount(sale.low) + " ~ " + formatSaleAmount(sale.high);
  return <p className="mt-2 text-muted">공개 상세에서 확인한 실거래 {sale.count.toLocaleString("ko-KR")}건
    <span className="block text-caption">계약일 {day.date.slice(0, 7)}-01 ~ {day.date}</span>
    <span className="block">{sale.count > 1 && "최근 "}<time dateTime={sale.latestDate}>{sale.latestDate}</time>
      {sale.latestCount === 1 && sale.area && " · 전용 " + sale.area + "㎡"}{sale.floor != null && " · " + sale.floor + "층"}
      {" · "}{price}{sale.latestCount > 1 && " · 당일 " + sale.latestCount + "건"}</span></p>;
}

function GapComparison({ group, scopeLabel }: { group: ComplexValuationGap; scopeLabel?: (date: string) => string | undefined }) {
  const comparison = group.comparison;
  const previous = group.previousValues?.length === 1 ? group.previousValues[0] : undefined;
  const prior = comparison?.from ?? (group.after && previous ? { date: group.after, value: previous.value } : undefined);
  const next = comparison?.to;
  const priorScope = prior && (scopeLabel?.(prior.date) ?? previous?.scope);
  const nextScope = next && scopeLabel?.(next.date);
  const change = comparison?.status === "comparable" ? comparison.changeKrw : undefined;
  return <div className="mt-3 border-t border-[var(--ko-border)] pt-2 tabular-nums">
    {prior && <p>직전 확인 시총 · <time dateTime={prior.date}>{prior.date}</time> · {formatMarketCapKrw(prior.value)}{priorScope && " · " + priorScope}</p>}
    {next && <p>다음 확인 시총 · <time dateTime={next.date}>{next.date}</time> · {formatMarketCapKrw(next.value)}{nextScope && " · " + nextScope}</p>}
    {change !== undefined ? <>
      <p className="mt-1 font-semibold">두 기준일 사이의 추정 가치 {change === 0 ? "변동 없음" : formatMarketCapKrw(Math.abs(change)) + (change > 0 ? " 증가" : " 감소")}</p>
      <p className="text-caption text-muted">같은 기준으로 계산한 두 금액의 차이예요. 그사이 실제로 오간 매매대금은 실거래 내역에서 확인할 수 있어요.</p>
    </> : <p className="mt-1 text-muted">증감 비교 불가 · {comparison?.status === "unverified" && comparison.reason === "scope-or-method"
      ? "두 금액의 계산 대상과 산출 방법이 같다는 근거가 없어요."
      : "구간 앞뒤에 같은 기준으로 확인된 금액이 모두 필요해요."}</p>}
  </div>;
}

export function ValuationGapDetails({ gaps, selected, onSelect, onOpen, panelId, panelRef, scopeLabel }: {
  gaps: ComplexValuationGap[]; selected: string | null; onSelect: (date: string) => void;
  onOpen: (date: string) => void; panelId: string; panelRef: Ref<HTMLDivElement>;
  scopeLabel?: (date: string) => string | undefined;
}) {
  const group = gaps.find(g => g.first === selected || g.dates?.some(d => d.date === selected)) ?? gaps.at(-1);
  if (!group) return null;
  const dates: HeldValuationDate[] = group.dates?.length ? group.dates : [{date: group.first}];
  const day = dates.find(d => d.date === selected) ?? dates.at(-1)!;
  return <section aria-label="미확정 시가총액" className="border-t border-[var(--ko-border)] px-3 py-3 text-sm sm:px-4">
    <h5 className="font-semibold">시가총액이 미확정인 날짜</h5>
    <div className="mt-2 flex flex-wrap gap-2">
      {gaps.map(g => <button key={g.first} type="button" aria-pressed={g === group} aria-controls={panelId}
        className="min-h-11 rounded-lg border border-[var(--ko-border)] px-3 text-left tabular-nums text-accent aria-pressed:bg-[var(--ko-accent-soft)]"
        onClick={() => onOpen(g.first)}>
        {g.first}{g.last !== g.first && " ~ " + g.last} · 이유 보기
      </button>)}
    </div>
    {dates.length > 1 && <label className="mt-2 flex flex-wrap items-center gap-2 text-caption text-muted">확인할 날짜
      <select className="min-h-11 rounded-lg border border-[var(--ko-border)] bg-surface px-2 text-sm text-ink" aria-controls={panelId}
        value={day.date} onChange={e => onSelect(e.target.value)}>
        {dates.map(d => <option key={d.date} value={d.date}>{d.date}{d.partial && " (월중)"}</option>)}
      </select>
    </label>}
    <div ref={panelRef} id={panelId} tabIndex={-1} aria-live="polite" className="mt-2 scroll-m-2 rounded-lg bg-[var(--ko-accent-soft)] px-3 py-3 leading-copy focus-visible:outline-2 focus-visible:outline-[var(--ko-accent)]">
      <p className="font-semibold tabular-nums"><time dateTime={day.date}>{day.date}</time>{day.partial && " (월중)"} {day.status === "unrecorded" ? "시총 기록 없음" : "시총 미확정"}</p>
      <p className="mt-2 text-muted">{day.reason ?? "이 날짜의 시가총액은 확인할 근거가 부족해요."}</p>
      {day.previousEstimateKrw != null && <details key={day.date} className="mt-1 text-sm">
        <summary className="w-fit cursor-pointer py-2 font-semibold text-accent">이전 참고값(재검산 전) 보기</summary>
        <p className="tabular-nums">{day.date} 이전 참고값 {day.previousEstimateKrw.toLocaleString("ko-KR")}원 · 현재 시총은 미확정이에요.</p>
      </details>}
      <SaleNote day={day} />
      <GapComparison group={group} scopeLabel={scopeLabel} />
    </div>
  </section>;
}
