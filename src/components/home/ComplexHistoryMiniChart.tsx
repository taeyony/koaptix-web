"use client";

import { formatMarketCapKrw } from "../../lib/formatters";
import { chartWindowTicks, type HistoryChartWindow } from "../../lib/koaptix/historyChartCalendar";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ValuationGapDetails } from "./ValuationGapDetails";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ComplexChartPeriod,
  ComplexChartRange,
  ComplexValuationScope,
  HeldValuationDate,
  HistoryChartPoint,
  HistoryChartSeries,
  NonMissingValuationBreak,
  PublishedHistoryCalendar,
  ValuationCalendarEntry,
} from "../../lib/koaptix/types";
import { deduplicateComplexHistoryObservations, hasComplexHistoryBoundary } from "../../lib/koaptix/mappers";
import type { TrendCalendarEntry, ValuationTrendAdjustment, ValuationTrendProjection } from "../../lib/koaptix/valuationTrendPresentation";

type ComplexHistoryMiniChartProps = {
  data?: HistoryChartPoint[];
  conflictDates?: readonly string[];
  periodEntries?: readonly ValuationCalendarEntry[];
  trend?: ValuationTrendProjection;
  nonMissingBreaks?: readonly NonMissingValuationBreak[];
  period?: ComplexChartPeriod;
  requestedStartDate?: string;
  comparisonWindow?: HistoryChartWindow;
  basis?: "published" | "reference" | "restored-local-review";
  publicationCalendar?: PublishedHistoryCalendar;
  selectedPublicationDate?: string;
  missingMonthEnds?: ComplexChartRange["missingMonthEnds"];
  partialDates?: readonly string[];
  valuationScopes?: readonly ComplexValuationScope[];
  publishedAnchorScope?: ComplexValuationScope;
};

const MIN_CHART_HEIGHT = 260;
const PERIOD_LABELS: Record<ComplexChartPeriod, string> = {
  weekly: "주별 기록",
  monthly: "월간",
  yearly: "연간",
};
const HISTORY_COPY = {
  published: {
    label: "공개 시가총액",
    empty: "이 기간에는 공개된 시가총액 기록이 없어요.",
    caption: "공개 시가총액 이력의 날짜별 기록",
  },
  reference: {
    label: "단지 추정 시가총액",
    empty: "이 기간에는 확인된 추정 시가총액이 없어요.",
    caption: "날짜별 단지 추정 시가총액",
  },
  "restored-local-review": {
    label: "검토용 시총",
    empty: "조회 기간에 검토 가능한 시총 이력이 없습니다.",
    caption: "검토용 시총 이력의 날짜별 값",
  },
};

function formatMarketCapCompact(value: number): string {
  return value === 0 ? "0" : formatMarketCapKrw(value);
}

function formatMarketCapFull(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "-";
  return `${new Intl.NumberFormat("ko-KR").format(value)}원`;
}

function householdBasisLabel(entry?: TrendCalendarEntry) {
  if (entry?.status !== "confirmed") return;
  const basis = entry.correction ?? entry.reconstruction;
  if (!basis) return;
  const { pricedHouseholds, totalHouseholds } = basis;
  return `전체 ${totalHouseholds.toLocaleString("ko-KR")}세대 중 가격이 확인된 ${pricedHouseholds.toLocaleString("ko-KR")}세대 기준`;
}

function adjustedAmount(value: number) {
  return "약 " + formatMarketCapKrw(value);
}

function AdjustmentEvidence({ adjustment, original }: { adjustment: ValuationTrendAdjustment; original?: HeldValuationDate }) {
  return <div className="mt-1 space-y-1 text-left text-sm leading-copy text-muted">
    <p>{adjustment.explanation}</p>
    <p>보정 계산에 포함된 세대 · 전체 {adjustment.totalHouseholds.toLocaleString("ko-KR")}세대 중 {adjustment.pricedHouseholds.toLocaleString("ko-KR")}세대</p>
    {adjustment.scopeNote && <p>{adjustment.scopeNote}</p>}
    <details>
      <summary className="w-fit cursor-pointer py-2 font-semibold text-accent">원 단위 계산값과 원래 산출 상태 보기</summary>
      <p>차트의 보정 계산값 · {formatMarketCapFull(adjustment.value)}</p>
      {adjustment.previousValue != null
        ? <p>정정 전 참고 시총 · {formatMarketCapFull(adjustment.previousValue)}</p>
        : <p>원래 방식의 시총은 미확정이에요.{original?.reason && " " + original.reason}</p>}
      {original?.previousEstimateKrw != null && <p>재검산 전 참고값 · {formatMarketCapFull(original.previousEstimateKrw)}</p>}
    </details>
  </div>;
}

const BREAK_REASONS: Record<NonMissingValuationBreak["reason"], string> = {
  reconstruction: "실거래로 다시 계산한 금액과 이웃한 기록을 같은 기준으로 비교할 수 없어 선을 잇지 않았어요.",
  scope: "두 금액에 포함된 세대 범위가 같은지 확인되지 않아 선을 잇지 않았어요.",
  source: "두 금액을 같은 기준으로 비교할 근거가 부족해 선을 잇지 않았어요.",
};

function BoundaryNotes({ boundaries }: { boundaries: readonly NonMissingValuationBreak[] }) {
  return <div role="group" aria-label="금액이 있는 날짜 사이에 선을 잇지 않은 이유" className="space-y-2 px-3 py-3 text-sm leading-copy text-muted sm:px-4">
    {boundaries.map(b => <p key={b.fromDate + b.toDate}>
    <strong className="font-semibold text-ink">{b.fromDate} → {b.toDate} · 두 날짜 모두 금액 확인</strong>{" "}{BREAK_REASONS[b.reason]}
    </p>)}
  </div>;
}

export function buildComplexHistoryChartModel(series: HistoryChartSeries[]) {
  const merged = new Map<string, Record<string, string | number | null>>();
  const lines: Array<{ key: string; name: string; color?: string; seriesIndex: number }> = [];

  for (const [seriesIndex, entry] of series.entries()) {
    let segmentIndex = -1;
    let lineKey = "";
    let previous: HistoryChartPoint | undefined;
    for (const point of deduplicateComplexHistoryObservations(entry.points)) {
      if (!previous || hasComplexHistoryBoundary(previous, point)) {
        segmentIndex += 1;
        lineKey = `__ko_line_${seriesIndex}_${segmentIndex}`;
        lines.push({ key: lineKey, name: entry.name, color: entry.color, seriesIndex });
      }
      const current = merged.get(point.snapshotDate) ?? {
        snapshotDate: point.snapshotDate,
        label: point.label,
        timestamp: Date.parse(`${point.snapshotDate}T00:00:00Z`),
      };

      current[entry.key] = point.value;
      current[lineKey] = point.value;
      merged.set(point.snapshotDate, current);
      previous = point;
    }
  }

  return {
    data: Array.from(merged.values()).sort((a, b) =>
      String(a.snapshotDate).localeCompare(String(b.snapshotDate)),
    ),
    lines,
  };
}

export function ComplexHistoryMiniChart({
  data: rawData,
  conflictDates,
  periodEntries: rawEntries,
  trend: suppliedTrend,
  nonMissingBreaks: rawBreaks,
  period = "weekly",
  requestedStartDate,
  comparisonWindow,
  basis = "published",
  publicationCalendar,
  selectedPublicationDate,
  missingMonthEnds: rawGaps,
  partialDates,
  valuationScopes,
  publishedAnchorScope,
}: ComplexHistoryMiniChartProps) {
  const trend = basis === "reference" ? suppliedTrend : undefined;
  const data = trend?.points ?? rawData;
  const nonMissingBreaks = trend?.nonMissingBreaks ?? rawBreaks;
  const periodEntries = trend?.periodEntries ?? rawEntries;
  const missingMonthEnds = trend?.remainingGaps ?? rawGaps;
  const adjustmentByDate = useMemo(() => new Map(trend?.adjustments.map(a => [a.date, a])), [trend]);
  const adjustmentPanel = useRef<HTMLDetailsElement>(null);
  const pointerLocation = useRef<{ x: number; y: number } | null>(null);
  const adjustmentId = useId();
  function selectRing(target: SVGGElement, date: string, clickX: number, clickY: number) {
    // Neighbouring months share part of their touch targets on narrow charts.
    // Use the centre of the visible ring nearest the actual tap, regardless of SVG paint order.
    const pointer = pointerLocation.current ?? { x: clickX, y: clickY };
    pointerLocation.current = null;
    let nearest = date;
    let distance = Infinity;
    for (const ring of target.ownerSVGElement?.querySelectorAll<SVGCircleElement>("[data-trend-ring]") ?? []) {
      const box = ring.getBoundingClientRect();
      const delta = Math.hypot(pointer.x - box.left - box.width / 2, pointer.y - box.top - box.height / 2);
      if (delta < distance && ring.dataset.trendRing) {
        distance = delta;
        nearest = ring.dataset.trendRing;
      }
    }
    showAdjustment(nearest);
  }
  function showAdjustment(date: string) {
    const panel = adjustmentPanel.current;
    if (!panel) return;
    panel.open = true;
    const evidence = panel.querySelector<HTMLElement>(`[data-adjustment-date="${date}"]`);
    evidence?.focus({ preventScroll: true });
    evidence?.scrollIntoView({ block: "nearest" });
  }
  function originalDay(date: string) {
    return rawGaps?.find(group => group.first <= date && date <= group.last)?.dates?.find(day => day.date === date);
  }
  const adjustmentNotes = trend && trend.adjustments.length > 0 ? <details id={adjustmentId} ref={adjustmentPanel} className="border-t border-[var(--ko-border)] px-3 py-2 text-sm sm:px-4">
    <summary className="min-h-11 cursor-pointer content-center font-semibold text-accent">보정 추정 {trend.adjustments.length}개 · 계산 근거 보기</summary>
    {trend.adjustments.map(a => <section key={a.date} tabIndex={-1} data-adjustment-date={a.date}
      aria-label={a.date + " 보정 추정 근거"} className="scroll-m-3 border-t border-[var(--ko-border)] py-3 focus-visible:outline-2 focus-visible:outline-[var(--ko-accent)]">
      <h5 className="font-semibold"><time dateTime={a.date}>{a.date}</time> · 보정 추정 {adjustedAmount(a.value)}</h5>
      <AdjustmentEvidence adjustment={a} original={originalDay(a.date)} />
    </section>)}
  </details> : null;
  function scopeLabel(date: string) {
    const scope = basis === "reference"
      ? valuationScopes?.find(entry => entry.dates.includes(date))
      : publishedAnchorScope?.dates.at(-1) === date ? publishedAnchorScope : undefined;
    return scope && `${scope.label} · ${scope.households.toLocaleString("ko-KR")}세대`;
  }
  function dateLabel(date: string) {
    return partialDates?.includes(date) || gapByDate.get(date)?.partial ? date + " (월중)" : date;
  }
  function storageTiming(date: string) {
    if (date === selectedPublicationDate) return "현재 공표";
    if (publicationCalendar && (date < publicationCalendar.start || date > publicationCalendar.end)) return "저장 시점 미확인";
    return publicationCalendar?.lateDates.includes(date) ? "사후 저장" : "당일·익일 저장";
  }
  const periodLabel = PERIOD_LABELS[period];
  const historyCopy = HISTORY_COPY[basis];
  const historyLabel = historyCopy.label;
  const { data: mergedData, lines } = useMemo(
    () => buildComplexHistoryChartModel([{ key: "amount", name: historyLabel, points: data ?? [] }]),
    [data, historyLabel],
  );

  const distinctValueCount = useMemo(() => new Set(mergedData.map(row => row.amount)).size, [mergedData]);
  const gapByDate = useMemo(() => new Map(missingMonthEnds?.flatMap(gap =>
    (gap.dates?.length ? gap.dates : [{ date: gap.first }]).map(day => [day.date, day] as const)
  )), [missingMonthEnds]);
  const tableRows = useMemo(() => {
    if (periodEntries) return [...periodEntries].reverse();
    const entries: ValuationCalendarEntry[] = mergedData.map(row => ({
      date: String(row.snapshotDate), value: Number(row.amount), status: "confirmed",
    }));
    const byDate = new Map(entries.map(entry => [entry.date, entry]));
    for (const date of conflictDates ?? []) byDate.set(date, { date, value: null, status: "conflict" });
    return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [mergedData, conflictDates, periodEntries]);
  const pricedCount = tableRows.filter(row => row.value !== null).length;
  const missingCount = tableRows.length - pricedCount;
  const countLabel = missingCount
    ? `${periodLabel} 기준일 ${tableRows.length}개 · 금액 표시 ${pricedCount}개 · 금액 미확인 ${missingCount}개`
    : `${periodLabel} 기준일 ${pricedCount}개 모두 금액 표시`;
  const entryByDate = useMemo(() => new Map(tableRows.map(entry => [entry.date, entry])), [tableRows]);
  const timelineData = useMemo(() => {
    if (!periodEntries || periodEntries.length === mergedData.length) return mergedData;
    const pointsByDate = new Map(mergedData.map(point => [String(point.snapshotDate), point]));
    return periodEntries.map(entry => pointsByDate.get(entry.date) ?? {
      snapshotDate: entry.date, label: entry.date, timestamp: Date.parse(entry.date), amount: null,
    });
  }, [mergedData, periodEntries]);

  const [isMounted, setIsMounted] = useState(false);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const breakDisclosureRef = useRef<HTMLDetailsElement>(null);
  const gapPanelRef = useRef<HTMLDivElement>(null);
  const gapPanelId = useId();
  const [selectedGap, setSelectedGap] = useState<string | null>(null);
  const [pointingAtGap, setPointingAtGap] = useState(false);
  const [zoomToRecords, setZoomToRecords] = useState(false);
  function openGap(date: string) {
    if (breakDisclosureRef.current) breakDisclosureRef.current.open = true;
    setSelectedGap(date);
    gapPanelRef.current?.focus({ preventScroll: true });
    gapPanelRef.current?.scrollIntoView({ block: "nearest" });
  }
  const gapCount = missingMonthEnds?.length ?? 0;
  const boundaryCount = nonMissingBreaks?.length ?? 0;
  const breakCount = gapCount + boundaryCount;
  const gapPanel = basis === "reference" && breakCount > 0 ? (
    <details ref={breakDisclosureRef} className="border-t border-[var(--ko-border)] px-3 py-2 text-sm sm:px-4">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-accent">
        {gapCount && boundaryCount ? "선이 이어지지 않는 구간" : gapCount ? "시총을 확인할 수 없는 구간" : "금액이 있어도 선을 잇지 않은 구간"} {breakCount}곳 · 이유 보기
      </summary>
      {nonMissingBreaks?.length ? <BoundaryNotes boundaries={nonMissingBreaks} /> : null}
      {missingMonthEnds?.length ? <ValuationGapDetails gaps={missingMonthEnds} selected={selectedGap} onSelect={setSelectedGap}
        onOpen={openGap} panelId={gapPanelId} panelRef={gapPanelRef} scopeLabel={scopeLabel} /> : null}
    </details>
  ) : null;
  const [chartBox, setChartBox] = useState({ width: 0, height: 0 });
  const isSingleObservation = mergedData.length === 1;
  const repeatedPublicValue = basis === "published" && mergedData.length > 1 && distinctValueCount === 1;
  const showAnnualTable = period === "yearly" && basis === "reference" && mergedData.length > 1 && lines.length === mergedData.length;
  const hasTimeline = mergedData.length > 0 && !isSingleObservation && !repeatedPublicValue && !showAnnualTable;

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;

    const node = chartContainerRef.current;
    if (!node) return;

    const updateBox = () => {
      const rect = node.getBoundingClientRect();
      setChartBox({
        width: Math.max(0, Math.floor(rect.width)),
        height: Math.max(0, Math.floor(rect.height)),
      });
    };

    updateBox();

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;

      setChartBox({
        width: Math.max(0, Math.floor(entry.contentRect.width)),
        height: Math.max(0, Math.floor(entry.contentRect.height)),
      });
    });

    observer.observe(node);
    window.addEventListener("resize", updateBox);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateBox);
    };
  }, [isMounted, hasTimeline]);

  const amountsTable = (
      <div className="mt-3 sm:max-h-64 sm:overflow-auto" tabIndex={0} role="region" aria-label={`날짜별 ${historyLabel} 값`}>
        <table className="w-full text-left text-sm tabular-nums">
          <caption className="sr-only">{historyCopy.caption}</caption>
          <thead>
            <tr>
              <th scope="col" aria-sort="descending" className="py-2 pr-3 text-caption text-muted">기준일</th>
              {publicationCalendar && <th scope="col" className="py-2 pr-3 text-caption text-muted">저장 시점</th>}
              <th scope="col" className="py-2 text-right text-caption text-muted">{historyLabel}</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map(entry => {
              const { date, value: amount, status } = entry;
              const householdBasis = householdBasisLabel(entry);
              const adjustment = status === "adjusted" ? adjustmentByDate.get(date) : undefined;
              return (
              <tr key={date} className="border-t border-[var(--ko-border)]">
                <th scope="row" className="py-3 pr-3 font-medium"><time dateTime={date}>{dateLabel(date)}</time></th>
                {publicationCalendar && <td className="py-3 pr-3">{storageTiming(date)}</td>}
                <td className="py-3 text-right">
                  {adjustment
                    ? <details><summary className="min-h-11 cursor-pointer content-center text-accent underline underline-offset-4">
                        {adjustedAmount(adjustment.value)}<span className="block text-caption">보정 추정 · 근거 보기</span></summary>
                        <AdjustmentEvidence adjustment={adjustment} original={originalDay(date)} /></details>
                    : amount === null && gapByDate.has(date)
                    ? <button type="button" aria-label={date + " 시총 " + (status === "unrecorded" ? "기록 없음" : "미확정") + " 이유 보기"}
                        aria-controls={gapPanelId} onClick={() => openGap(date)}
                        className="min-h-11 px-1 font-semibold text-accent underline underline-offset-4">{status === "unrecorded" ? "기록 없음" : "미확정"} · 이유 보기</button>
                    : householdBasis && entry.status === "confirmed"
                      ? <details><summary className="min-h-11 cursor-pointer content-center text-accent underline underline-offset-4">
                          {formatMarketCapFull(entry.value)}{entry.correction && <span className="block text-caption">과거 참고값 정정</span>}<span className="sr-only"> · 계산에 포함된 세대 보기</span></summary>
                          <p className="pb-1 text-caption text-muted">{householdBasis} · 나중에 실거래로 다시 계산한 금액</p></details>
                      : <span>{amount === null ? (status === "unrecorded" ? "기록 없음" : "미확정") : formatMarketCapFull(amount)}</span>}
                  {amount !== null && scopeLabel(date) && <span className="block text-caption text-muted">{scopeLabel(date)}</span>}
                </td>
              </tr>
            );})}
          </tbody>
        </table>
      </div>
  );
  const dateTable = tableRows.length > 0 && <details className="border-t border-[var(--ko-border)] px-3 py-3 sm:px-4">
    <summary className="cursor-pointer text-control font-semibold text-accent underline underline-offset-4">
      날짜별 시가총액 보기 <span className="text-caption text-muted">· 최신순</span>
    </summary>{amountsTable}
  </details>;
  const firstRecord = tableRows.at(-1)?.date;
  const lastRecord = tableRows[0]?.date;
  const firstPrice = mergedData[0]?.snapshotDate?.toString();
  const lastPrice = mergedData.at(-1)?.snapshotDate?.toString();
  const daysOutsidePrices = comparisonWindow && firstPrice && lastPrice
    ? (Date.parse(firstPrice) - Date.parse(comparisonWindow.start) + Date.parse(comparisonWindow.end) - Date.parse(lastPrice)) / 86_400_000 : 0;
  const canZoom = hasTimeline && daysOutsidePrices > 90;
  const zoomed = canZoom && zoomToRecords;
  const calendarSummary = comparisonWindow && (
    <div data-history-calendar="" data-start={comparisonWindow.start} data-end={comparisonWindow.end}
      data-first-price={firstPrice} data-last-price={lastPrice} className="border-b border-[var(--ko-border)] px-3 py-3 text-sm sm:px-4">
      <p className="font-semibold text-ink">전국 공통 비교 기간 <span className="whitespace-nowrap tabular-nums">{comparisonWindow.start} ~ {comparisonWindow.end}</span></p>
      {firstPrice && firstPrice > comparisonWindow.start && <p className="mt-1 text-muted">이 보기에서 첫 금액이 표시되는 날은 {firstPrice}예요.</p>}
      {lastPrice && lastPrice < comparisonWindow.end && <p className="mt-1 text-muted">이 단지의 마지막 확인일은 {lastPrice}예요. 이후 금액은 아직 확인되지 않았어요.</p>}
      {canZoom && <button type="button" aria-pressed={zoomed} onClick={() => setZoomToRecords(value => !value)}
        className="mt-1 min-h-11 py-1 font-semibold text-accent underline underline-offset-4">{zoomed ? "공통 기간으로 돌아가기" : "이 단지 기록 구간 확대"}</button>}
    </div>
  );
  if (mergedData.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--ko-border)] bg-surface text-sm leading-copy text-muted">
        {calendarSummary}
        <p className="px-4 py-5">{historyCopy.empty}</p>
        {missingCount > 0 && <p className="px-4 pb-3 text-caption">{countLabel}</p>}
        {gapPanel}
        {adjustmentNotes}
        {dateTable}
      </div>
    );
  }

  if (isSingleObservation) {
    const date = String(mergedData[0].snapshotDate);
    const entry = entryByDate.get(date);
    const householdBasis = householdBasisLabel(entry);
    return (
      <div role="group" aria-label={`${historyLabel} 단일 기준일 값`} className="rounded-2xl border border-[var(--ko-border)] bg-surface p-4 sm:p-5">
        {calendarSummary}
        <p className="text-caption font-semibold text-accent">{missingCount ? countLabel : `${periodLabel} 기준으로 확인된 금액 1개`}</p>
        <dl className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 tabular-nums">
          <dt className="text-sm text-muted"><time dateTime={date}>{dateLabel(date)}</time>{publicationCalendar && ` · ${storageTiming(date)}`}{scopeLabel(date) && <span className="block">{scopeLabel(date)}</span>}{entry?.status === "confirmed" && entry.correction && <span className="block">과거 참고값 정정</span>}{householdBasis && <span className="block">{householdBasis}</span>}</dt>
          <dd className="text-lg font-bold text-ink">{entry?.status === "adjusted" ? adjustedAmount(entry.value) + " · 보정 추정" : formatMarketCapFull(Number(mergedData[0].amount))}</dd>
        </dl>
        <p className="mt-3 text-sm text-muted">
          두 날짜 이상의 금액이 확인되면 변화를 비교할 수 있어요.
        </p>
        {gapPanel}
        {adjustmentNotes}
        {tableRows.length > 1 && dateTable}
      </div>
    );
  }

  const canRenderMeasuredChart = isMounted && chartBox.width > 0;
  const renderWidth = Math.max(chartBox.width, 1);
  const renderHeight = Math.max(chartBox.height, MIN_CHART_HEIGHT);
  const hasSparseStepSeries =
    mergedData.length >= 4 && distinctValueCount > 0 && distinctValueCount <= 3;
  const firstDate = zoomed ? firstPrice! : comparisonWindow?.start ?? tableRows[tableRows.length - 1].date;
  const lastDate = zoomed ? lastPrice! : comparisonWindow?.end ?? tableRows[0].date;
  const useDateAxis = Boolean(requestedStartDate);
  const visibleGaps = basis === "reference" ? (missingMonthEnds ?? [])
    .filter(gap => gap.first <= lastDate && gap.last >= firstDate) : [];
  const shadedGaps = useDateAxis && hasTimeline ? visibleGaps : [];
  const tickCount = Math.min(5, tableRows.length);
  const axisTicks = comparisonWindow ? chartWindowTicks({ start: firstDate, end: lastDate }, period) : useDateAxis && tickCount > 1
    ? Array.from({ length: tickCount }, (_, i) => Date.parse(tableRows[Math.round((tickCount - 1 - i) * (tableRows.length - 1) / (tickCount - 1))].date))
    : undefined;

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-[var(--ko-border)] bg-surface text-ink">
      {calendarSummary}
      <div className="border-b border-[var(--ko-border)] px-3 py-3 sm:px-4">
        <p className="text-caption tabular-nums text-muted">
          {comparisonWindow ? countLabel : <>
            <time dateTime={firstDate}>{dateLabel(firstDate)}</time> ~ <time dateTime={lastDate}>{dateLabel(lastDate)}</time>
            {" · "}{countLabel}
          </>}
        </p>
        {trend && trend.adjustments.length > 0 && <p className="mt-1 text-caption text-muted">{tableRows.some(row => row.status === "adjusted")
          ? "빈 원은 실거래 자료를 보정해 추정한 금액이에요. 누르면 계산 근거를 볼 수 있어요."
          : "표시한 기준일 사이에 보정 추정한 월말이 있어요. 아래에서 계산 근거를 볼 수 있어요."}</p>}
      </div>

      {showAnnualTable ? <div className="px-3 py-3 sm:px-4" role="group" aria-label="연도별 기준일 금액">
        <h5 className="font-semibold">연도별로 확인된 {mergedData.length}개 기준일 금액</h5>
        <p className="mt-1 text-sm text-muted">각 해에 자료가 있는 마지막 기준일의 추정 가치예요.</p>
        {amountsTable}
      </div> : repeatedPublicValue ? (
        <div className="px-4 py-4 sm:px-5">
          <p className="text-lg font-bold tabular-nums text-ink">{formatMarketCapFull(Number(mergedData[0].amount))}</p>
          <p className="mt-1 text-sm text-muted">{periodLabel} 기록 {mergedData.length}개의 표시 금액이 모두 같습니다. 기록 사이의 가격 변화는 확인할 수 없어요.</p>
        </div>
      ) : <div
        ref={chartContainerRef}
        data-history-axis="" data-start={firstDate} data-end={lastDate}
        role="group"
        aria-label={`${firstDate}부터 ${lastDate}까지 ${periodLabel} ${historyLabel} 이력 차트`}
        className="h-[260px] min-h-[260px] w-full min-w-0 overflow-hidden"
      >
        {!canRenderMeasuredChart ? (
          <div className="h-full w-full animate-pulse bg-[var(--ko-accent-soft)]" />
        ) : (
          <LineChart
            width={renderWidth}
            height={renderHeight}
            data={zoomed ? timelineData.filter(row => String(row.snapshotDate) >= firstDate && String(row.snapshotDate) <= lastDate) : timelineData}
            margin={{ top: 12, right: 12, left: 0, bottom: 4 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--ko-chart-grid)"
              strokeDasharray="3 3"
            />

            <XAxis
              dataKey={useDateAxis ? "timestamp" : "label"}
              type={useDateAxis ? "number" : "category"}
              scale={useDateAxis ? "time" : "auto"}
              domain={useDateAxis ? [Date.parse(firstDate), Date.parse(lastDate)] : undefined}
              ticks={axisTicks}
              interval="preserveStartEnd"
              tickFormatter={useDateAxis ? (value) => {
                const date = new Date(Number(value)).toISOString();
                if (period === "yearly") return date.slice(0, 4);
                return firstDate.slice(0, 4) === lastDate.slice(0, 4) ? date.slice(5, 10).replace("-", ".") : date.slice(0, 7).replace("-", ".");
              } : undefined}
              axisLine={false}
              tickLine={false}
              minTickGap={18}
              tickMargin={10}
              tick={{ fill: "var(--ko-muted)", fontSize: "var(--ko-size-label)" }}
            />

            <YAxis
              width={84}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => formatMarketCapCompact(Number(value))}
              tick={{ fill: "var(--ko-muted)", fontSize: "var(--ko-size-label)" }}
            />

            {comparisonWindow && !zoomed && firstRecord && firstRecord > firstDate && (
              <ReferenceArea x1={Date.parse(firstDate)} x2={Date.parse(firstRecord)} fill="var(--ko-muted)" fillOpacity={0.05}
                strokeOpacity={0} aria-label="첫 기록 전" onPointerEnter={() => setPointingAtGap(true)} onPointerLeave={() => setPointingAtGap(false)} />
            )}
            {comparisonWindow && !zoomed && lastRecord && lastRecord < lastDate && (
              <ReferenceArea x1={Date.parse(lastRecord)} x2={Date.parse(lastDate)} fill="var(--ko-muted)" fillOpacity={0.05}
                strokeOpacity={0} aria-label="마지막 기록 이후" onPointerEnter={() => setPointingAtGap(true)} onPointerLeave={() => setPointingAtGap(false)} />
            )}
            {shadedGaps.map(gap => (
              <ReferenceArea key={gap.first} x1={Math.max(Date.parse(firstDate), Date.parse(gap.after ?? gap.first))}
                x2={Math.min(Date.parse(lastDate), Date.parse(gap.before ?? gap.last))} fill="var(--ko-muted)" fillOpacity={selectedGap && selectedGap >= gap.first && selectedGap <= gap.last ? 0.22 : 0.12}
                strokeOpacity={0} role="button" tabIndex={0} aria-controls={gapPanelId}
                aria-label={`차트에서 ${gap.first} ~ ${gap.last} 시총 미확정 이유 보기`}
                onPointerEnter={() => setPointingAtGap(true)} onPointerLeave={() => setPointingAtGap(false)}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openGap(gap.first);
                  }
                }}
                onClick={() => openGap(gap.first)} className="cursor-pointer" />
            ))}

            <Tooltip
              active={pointingAtGap ? false : undefined}
              cursor={{
                stroke: "var(--ko-border)",
                strokeWidth: 1,
              }}
              contentStyle={{
                background: "var(--ko-surface)",
                color: "var(--ko-ink)",
                fontSize: "var(--ko-size-body)",
                border: "1px solid var(--ko-border)",
                borderRadius: 16,
                whiteSpace: "normal",
                maxWidth: Math.min(renderWidth - 16, 260),
              }}
              labelFormatter={(label, payload) => {
                const point = payload?.[0]?.payload as
                  | { snapshotDate?: string }
                  | undefined;
                const date = point?.snapshotDate ?? String(label);
                const scope = scopeLabel(date);
                const entry = entryByDate.get(date);
                if (entry?.status === "adjusted") return dateLabel(date) + " · 보정 추정 · 누르면 근거 보기";
                const corrected = entry?.status === "confirmed" && entry.correction;
                return [dateLabel(date), corrected && "과거 참고값 정정", scope, householdBasisLabel(entry)].filter(Boolean).join(" · ");
              }}
              formatter={(value, name, item) => [
                adjustmentByDate.has(item.payload?.snapshotDate) ? adjustedAmount(Number(value)) : formatMarketCapFull(Number(value)),
                String(name),
              ]}
            />

            {lines.map((entry) => (
              <Line
                key={entry.key}
                type="linear"
                dataKey={entry.key}
                name={entry.name}
                stroke="var(--ko-accent)"
                strokeWidth={2.5}
                dot={trend ? ({ cx, cy, payload }: { cx?: number; cy?: number; payload?: { snapshotDate?: string } }) => {
                  if (cx == null || cy == null) return <g />;
                  const date = payload?.snapshotDate;
                  if (!date || !adjustmentByDate.has(date)) return <circle className="recharts-line-dot" cx={cx} cy={cy} r={2.5} fill="var(--ko-accent)" />;
                  return <g className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ko-accent)]"
                    role="button" tabIndex={0} aria-label={date + " 보정 추정 근거 보기"} aria-controls={adjustmentId}
                    onPointerUp={event => { pointerLocation.current = { x: event.clientX, y: event.clientY }; }}
                    onClick={event => event.detail === 0 ? showAdjustment(date) : selectRing(event.currentTarget, date, event.clientX, event.clientY)}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); showAdjustment(date); }
                    }}>
                    <circle cx={cx} cy={cy} r={12} fill="transparent" pointerEvents="all" />
                    <circle className="recharts-line-dot" data-trend-ring={date} cx={cx} cy={cy} r={5}
                      fill="var(--ko-surface)" stroke="var(--ko-accent)" strokeWidth={2.5} />
                  </g>;
                } : { r: 2.5, fill: "var(--ko-accent)", strokeWidth: 0 }}
                connectNulls={false}
                isAnimationActive={false}
                activeDot={trend ? { r: 6.5, fill: "none", stroke: "var(--ko-accent)", strokeWidth: 1.2, pointerEvents: "none" } : {
                  r: 4,
                  fill: "var(--ko-accent)",
                  strokeWidth: 0,
                }}
              />
            ))}
          </LineChart>
        )}
      </div>}

      {adjustmentNotes}
      {gapPanel}
      {lines.length > 1 && !gapPanel &&
        <p className="px-4 py-2 text-caption text-muted">{publicationCalendar
          ? "공표 기록이 이어지는 구간만 선으로 연결합니다."
          : "계산 대상과 근거를 같은 기준으로 비교할 수 있는 구간만 선으로 연결했어요."}</p>}
      {hasSparseStepSeries && !repeatedPublicValue ? (
        <div className="border-t border-[var(--ko-border)] px-3 py-3 text-caption text-muted sm:px-4">
          표시된 이력의 서로 다른 금액은 {distinctValueCount}개입니다. 같은 값의 반복을 새로운 계산으로 해석하지 마세요.
        </div>
      ) : null}
      {!showAnnualTable && dateTable}
    </div>
  );
}
