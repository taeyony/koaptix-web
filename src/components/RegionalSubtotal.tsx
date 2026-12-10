import { formatKrw, formatKrwCompact } from "../lib/formatters";
import type { RegionalSubtotal, ValuationSubtotal } from "../lib/koaptix/regionComplexDirectory";
import { valuationSubtotalKrw } from "../lib/koaptix/regionComplexDirectory";

export function PartialValuationSummary({ partial, total }: { partial: ValuationSubtotal; total: number }) {
  const model = partial.modeled;
  const counted = partial.pricedHouseholds + (model?.households ?? 0);
  const subtotal = valuationSubtotalKrw(partial);
  return <span className="block" data-testid="partial-valuation">
    <strong className="block">{total.toLocaleString("ko-KR")}세대 중 {counted.toLocaleString("ko-KR")}세대 참고 소계 <data data-value-kind="subtotal" value={subtotal} title={formatKrw(subtotal)}>약 {formatKrwCompact(subtotal)}</data></strong>
    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
      <span>실거래 기반 <data data-value-kind="direct" value={partial.amountKrw} title={formatKrw(partial.amountKrw)}>{formatKrwCompact(partial.amountKrw)}</data> · {partial.pricedHouseholds}세대</span>
      {model && <span>추정 <data data-value-kind="modeled" value={model.amountKrw} title={formatKrw(model.amountKrw)}>{formatKrwCompact(model.amountKrw)}</data> · {model.households}세대</span>}
      <span>미확인 <data data-value-kind="unpriced" value={total-counted}>{(total-counted).toLocaleString("ko-KR")}세대</data></span>
    </span>
  </span>;
}

export function SubtotalValue({ row }: { row: RegionalSubtotal }) {
  return <span className="block text-sm">
    <PartialValuationSummary partial={row} total={row.totalHouseholds} />
    <time className="mt-1 block text-muted" dateTime={row.date}>{row.date} 기준</time>
  </span>;
}

export function RegionalSubtotalList({ rows }: { rows: RegionalSubtotal[] }) {
  if (!rows.length) return null;
  return <section id="regional-subtotals" aria-label="공표 순위 밖에서 가격을 확인한 단지" className="mt-3 rounded-xl border border-[var(--ko-border)] bg-surface p-4">
    <h3 className="font-semibold text-ink">공표 순위 밖에서 가격을 확인한 단지</h3>
    <p className="mt-1 text-sm text-muted">금액을 계산할 수 있는 세대만 더했어요. 추정한 금액은 따로 표시해요.</p>
    <ul>{rows.map(row => <li key={row.id}><a href={`/complex/${row.id}/facts`} data-complex-id={row.id} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[var(--ko-border)] py-3 hover:text-accent">
      <span><strong>{row.name}</strong><span className="block text-sm text-muted">{row.location}</span></span>
      <SubtotalValue row={row} />
    </a></li>)}</ul>
  </section>;
}
