"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { ComplexChartRange } from "../../lib/koaptix/types";
import { hasMonthlyReference, projectScopedMonthlyReference } from "../../lib/koaptix/scopedReferenceChart";
import { KOAPTIX_OFFICIAL_BASE_DATE } from "../../types/koaptix";

const chartLoading = <p role="status" className="py-4 text-sm text-muted">월간 시총을 불러오고 있어요.</p>;
const ComplexHistoryMiniChart = dynamic(
  () => import("./ComplexHistoryMiniChart").then(mod => mod.ComplexHistoryMiniChart),
  { ssr: false, loading: () => chartLoading }
);

export function ScopedMonthlyReferenceChart({ complexId }: { complexId: string }) {
  const [range, setRange] = useState<ComplexChartRange | null>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [visited, setVisited] = useState(false);
  const loadIfOpen = useCallback((details: HTMLDetailsElement | null) => {
    if (details?.open) setVisited(true);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    async function load() {
      const query = new URLSearchParams({ complexId, mode: "monthly", range: "since-base", source: "reference", fallback: "none" });
      const response = await fetch(`/api/complex-history?${query}`, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error("History unavailable");
      const payload = await response.json();
      const series = payload.data?.series;
      const result: ComplexChartRange | undefined = Array.isArray(series)
        ? series.find(entry => entry.complexId === complexId)?.range : undefined;
      if (payload.data?.mode !== "monthly" || result?.requestedStartDate !== KOAPTIX_OFFICIAL_BASE_DATE) {
        throw new Error("Unexpected monthly history response");
      }
      if (active) setRange(hasMonthlyReference(result) ? result : null);
    }
    load().catch(() => { if (active) setFailed(true); }).finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [complexId, attempt]);

  if (failed) return <div role="status" className="py-3 text-sm">
    월간 시총을 불러오지 못했어요. <button type="button" className="ko-text-link min-h-11" onClick={() => {
      setFailed(false);
      setAttempt(value => value + 1);
    }}>다시 시도</button>
  </div>;
  if (range === undefined) return chartLoading;
  const history = range?.valuationHistory;
  if (!range || !history) return null;
  return <details ref={loadIfOpen} className="mt-4 rounded-2xl border border-[var(--ko-border)] bg-surface px-4"
    onToggle={event => loadIfOpen(event.currentTarget)}>
    <summary className="cursor-pointer py-3 font-semibold text-accent">이전 산식 월간 기록 보기</summary>
    {visited && <div className="pb-4"><ComplexHistoryMiniChart data={history.points} trend={projectScopedMonthlyReference(complexId, range)}
      periodEntries={history.periodEntries} nonMissingBreaks={history.nonMissingBreaks}
      conflictDates={history.periodConflicts} partialDates={range.referenceUpdate?.partialDates}
      valuationScopes={range.referenceUpdate?.valuationScopes ?? (range.publishedAnchorScope ? [range.publishedAnchorScope] : undefined)}
      publishedAnchorScope={range.publishedAnchorScope} period="monthly" requestedStartDate={range.requestedStartDate}
      comparisonWindow={range.comparisonWindow}
      basis={range.basis} publicationCalendar={range.publicationCalendar} missingMonthEnds={history.gaps} /></div>}
  </details>;
}
