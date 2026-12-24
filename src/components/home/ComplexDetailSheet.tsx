"use client";
import { DatedEstimate } from "../EstimateQuote";
import { calculationScope, detailRankLabel } from "../../lib/koaptix/detailPublication";
import { PriceOrigin } from "./PriceOrigin";
import { useReleaseState } from "../../hooks/useReleaseState";
import { formatMarketCapKrw } from "../../lib/formatters";
import { SearchProgress } from "./SearchProgress";
import { useRankingClock } from "../../hooks/useRankingClock";
import { currentRankingWeek } from "../../lib/koaptix/weeklyFreshness";
import { getWeeklyReferenceChange, weeklyReferenceSnapshotDate } from "../../lib/koaptix/weeklyReferenceChange";
import { projectValuationTrend } from "../../lib/koaptix/valuationTrendPresentation";
import { projectScopedMonthlyReference } from "../../lib/koaptix/scopedReferenceChart";
import { projectPublishedChart } from "../../lib/koaptix/publishedChartSelection";
import { WeeklyReferenceChange } from "./WeeklyReferenceChange";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { buildComplexSharePath } from "../../lib/koaptix/complexShare";
// 🚨 react-dom에서 createPortal을 가져옵니다!!
import { createPortal } from "react-dom";
import { RecoveryGauge } from "./RecoveryGauge";
import { TierBadge } from "./TierBadge";
import { BetaDisclosure } from "./BetaDisclosure";
import type {
  ComplexChartPeriod,
  ComplexChartRange,
  ComplexDetail,
  HistoryChartPoint,
  RankingItem,
} from "../../lib/koaptix/types";
import { KOAPTIX_OFFICIAL_BASE_DATE } from "../../types/koaptix";
import { commonRankDelta, commonRankTransition, needsMarketCapReview } from "../../lib/koaptix/weeklyRankComparison";
import { publicComplexName } from "../../lib/koaptix/rankingPresentation";
import { publicDetailMetrics } from "../../lib/koaptix/complexDetail";
import { getPhaseHouseholdDisplay, phaseHouseholdSource } from "../../lib/koaptix/phaseHouseholdDisplay";
import { MyHomeActions } from "./MyHomeActions";
import { EstimateSummary } from "../EstimateSummary";
import { TradeFrequencyView } from "../TradeFrequencyView";
import { useSheetFrequency } from "./useSheetFrequency";
import { LatestVerifiedSaleClient } from "./LatestVerifiedSaleClient";
import { getComparisonStartPath, publicRankScopeLabel } from "../../lib/koaptix/comparisonFacts";

import { PeriodAreaChart } from "./PeriodAreaChart";
const ComplexHistoryMiniChart = dynamic(
  () =>
    import("./ComplexHistoryMiniChart").then(
      (mod) => mod.ComplexHistoryMiniChart
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[260px] w-full animate-pulse rounded-2xl bg-[var(--ko-accent-soft)]" />
    ),
  }
);

type ComplexDetailSheetProps = {
  open: boolean;
  complexId?: string | null;
  item: RankingItem | null;
  detail: ComplexDetail | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onCompare?: (item: RankingItem) => void;
};

type ToastState = {
  message: string;
  tone: "success" | "error";
} | null;

type ChartState = {
  complexId: string;
  period: ComplexChartPeriod;
  source: "reference" | "published";
  points: HistoryChartPoint[];
  range: ComplexChartRange | null;
  loading: boolean;
  error: string | null;
};

const CHART_PERIODS: Array<{ value: ComplexChartPeriod; label: string; description: string }> = [
  { value: "weekly", label: "주", description: "각 주의 마지막 기준일" },
  { value: "monthly", label: "월", description: "각 월의 마지막 기준일" },
  { value: "yearly", label: "년", description: "각 연도의 마지막 기준일" },
];

function formatSignedNumber(value: number): string {
  if (value > 0) return `+${new Intl.NumberFormat("ko-KR").format(value)}`;
  if (value < 0) return new Intl.NumberFormat("ko-KR").format(value);
  return "0";
}

function formatPercent(value: number): string {
  if (value > 0) return `+${value.toFixed(2)}%`;
  if (value < 0) return `${value.toFixed(2)}%`;
  return "0.00%";
}

function formatRankDelta(delta: number): string {
  if (delta > 0) return `▲ +${delta}`;
  if (delta < 0) return `▼ ${delta}`;
  return "— 0";
}

function rankDeltaTone(delta: number): string {
  if (delta > 0) return "text-emerald-400";
  if (delta < 0) return "text-rose-400";
  return "text-white/45";
}

function momentumTone(value: number): string {
  if (value > 0) return "text-cyan-200";
  if (value < 0) return "text-fuchsia-200";
  return "text-white/45";
}

function recoveryTone(value: number | null | undefined): string {
  if (value == null) return "text-white/50";
  if (value >= 100) return "text-amber-200";
  if (value >= 80) return "text-emerald-200";
  return "text-fuchsia-200";
}

function formatRecoveryGap(value: number | null | undefined): string {
  if (value == null) return "-";
  if (value > 100) return `+${(value - 100).toFixed(1)}% breakout`;
  if (value < 100) return `-${(100 - value).toFixed(1)}% to high`;
  return "At high";
}

function formatCount(value: number | null | undefined): string {
  if (value == null) return "-";
  return `${new Intl.NumberFormat("ko-KR").format(value)}세대`;
}

function formatPlainNumber(value: number | null | undefined): string {
  if (value == null) return "-";
  return new Intl.NumberFormat("ko-KR").format(value);
}

function formatYear(value: number | null | undefined): string {
  if (value == null) return "-";
  return `${value}년`;
}

function Metric({
  label,
  value,
  tone,
  date,
  fromDate,
  note,
  origin,
}: {
  label: string;
  value: string;
  tone?: string;
  date?: string;
  fromDate?: string;
  note?: string;
  origin?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3 sm:p-4">
      <p className="text-caption uppercase tracking-label text-white/40 sm:text-xs">
        {label}
      </p>
      <p className={`mt-1 text-base font-semibold tabular-nums sm:text-lg ${tone ?? ""}`}>
        {value}
      </p>
      {origin}
      {date && <p className="mt-2 text-caption text-muted">
        {fromDate ? <>
          비교 기간 <time className="whitespace-nowrap" dateTime={fromDate}>{fromDate}</time>{" "}
          <span className="whitespace-nowrap">→ <time dateTime={date}>{date}</time></span>
        </> : <><time dateTime={date}>{date}</time> 기준</>}
      </p>}
      {note && <p className="mt-2 text-caption text-muted">{note}</p>}
    </div>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-white/5 py-3 last:border-b-0">
      <span className="text-sm text-white/45">{label}</span>
      <span className="text-right text-sm font-medium text-white">{value}</span>
    </div>
  );
}

function ShareIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 12v7a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-7" />
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
    </svg>
  );
}

export function ComplexDetailSheet(props: ComplexDetailSheetProps) {
  if (!props.open) return null;
  const item = props.item;
  const publication = item && "publication_event_id" in item ? item : props.detail?.publication;
  const session = JSON.stringify([props.complexId ?? item?.complexId ?? props.detail?.complexId,
    item?.universeCode ?? item?.universe_code ?? props.detail?.publication.universe_code,
    item?.snapshotDate ?? props.detail?.publication.snapshot_date, publication?.publication_event_id,
    publication && "generation_id" in publication ? publication.generation_id : null,
    publication && "publication_version" in publication ? publication.publication_version : null,
    publication && "published_at" in publication ? publication.published_at : null]);
  return <OpenComplexDetailSheet key={session} {...props} />;
}

function OpenComplexDetailSheet({
  open,
  complexId: fallbackComplexId,
  item,
  detail,
  loading,
  error,
  onClose,
  onCompare,
}: ComplexDetailSheetProps) {
  const rankingClock = useRankingClock();
  // 🚨 순간이동을 위한 마운트 상태를 추가합니다!
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => { setIsMounted(true); }, []);
  
  const [sharePending, setSharePending] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [chartState, setChartState] = useState<ChartState | null>(null);
  const activeComplexId = fallbackComplexId ?? item?.complexId ?? detail?.complexId ?? null;
  const rankUniverseCode = item ? item.universeCode ?? item.universe_code : detail?.publication.universe_code;
  const regionalSnapshot = item?.snapshotDate ?? detail?.publication.snapshot_date;
  const olderRegionalEdition = !!rankUniverseCode && rankUniverseCode !== "KOREA_ALL" &&
    !!regionalSnapshot && regionalSnapshot < weeklyReferenceSnapshotDate;
  const sheetFacts = useSheetFrequency(open ? activeComplexId : null, detail?.outsideNationalTop ? "KOREA_ALL" : rankUniverseCode ?? "KOREA_ALL");
  const detailKey = "detail:" + (activeComplexId ?? "");
  const [chartPeriod, setChartPeriod] = useReleaseState<ComplexChartPeriod>(detailKey + ":period", "monthly",
    v => v === "weekly" || v === "monthly" || v === "yearly");
  const [chartSource, setChartSource] = useReleaseState<"reference" | "published">(detailKey + ":source", "reference",
    v => v === "reference" || v === "published");
  // Finish the initial reference check even if the visitor selects published
  // history before it returns. Both views use the same verified header.
  const [headerUpdate, setHeaderUpdate] = useState<(Pick<NonNullable<ComplexChartRange["referenceUpdate"]>, "calculationDate" | "value" | "partialDates" | "valuationScopes"> & { latestUnconfirmed?: string }) | null>();
  const [archiveId,setArchiveId] = useState<string|null>(null);
  const requestedSource = headerUpdate === undefined ? "reference" : chartSource;

  const chartAbortRef = useRef<AbortController | null>(null);
  const chartCacheRef = useRef<Record<string, { points: HistoryChartPoint[]; range: ComplexChartRange }>>({});
  const chartComplexId = item?.complexId ?? detail?.complexId ?? null;
  const matchingChart = chartState?.complexId === chartComplexId && chartState.period === chartPeriod && chartState.source === chartSource
    ? chartState
    : null;
  const chartRange = matchingChart?.range ?? null;
  const currentMonthly = chartPeriod === "monthly" && !olderRegionalEdition;
  const displayedChartSource = !currentMonthly && chartRange?.referenceUnavailable ? "published" : chartSource;
  const selectedPublication = item && "publication_event_id" in item ? {
    complexId: item.complexId, marketCapKrw: item.marketCapKrw, snapshotDate: item.snapshotDate,
    universeCode: item.universeCode ?? item.universe_code, identity: item,
  } : detail && (!item || (item.complexId === detail.complexId && item.snapshotDate === detail.publication.snapshot_date &&
    rankUniverseCode === detail.publication.universe_code)) ? {
    complexId: detail.complexId, marketCapKrw: detail.marketCapKrw, snapshotDate: detail.publication.snapshot_date,
    universeCode: detail.publication.universe_code, identity: detail.publication,
  } : undefined;
  const publishedChart = matchingChart && chartRange && !chartRange.localOnly && displayedChartSource === "published" &&
    chartRange.basis !== "reference" && selectedPublication && chartComplexId && rankUniverseCode
    ? projectPublishedChart(matchingChart.points, chartPeriod, selectedPublication, chartComplexId, rankUniverseCode, chartRange.publishedArchiveAnchor) : undefined;
  const publicationCalendar = chartRange?.publicationCalendar && (!publishedChart || rankUniverseCode === "GWANGJU_ALL")
    ? chartRange.publicationCalendar : undefined;
  const chartData = publishedChart?.points ?? matchingChart?.points ?? [];
  const chartLoading = chartComplexId != null && (matchingChart?.loading ?? true);
  const chartError = matchingChart?.error ?? null;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      chartAbortRef.current?.abort();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function showToast(message: string, tone: "success" | "error") {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 2200);
  }

  useEffect(() => {
    if (!open || !chartComplexId || archiveId !== String(chartComplexId)) {
      chartAbortRef.current?.abort();
      return;
    }

    const complexId = chartComplexId;
    const period = chartPeriod;
    const source = requestedSource;
    const localReview = process.env.NODE_ENV === "development"
      && source === "reference"
      && new URLSearchParams(window.location.search).get("historyReview") === "restored";
    const cacheKey = `${complexId}:since-base:${period}:${localReview ? "review" : source}`;
    // A reference must recheck the current publication whenever it is opened;
    // a previous successful anchor check is not a lasting publication grant.
    const cached = localReview || source === "published" ? chartCacheRef.current[cacheKey] : undefined;

    if (cached) {
      setChartState({ complexId, period, source, ...cached, loading: false, error: null });
      return;
    }

    chartAbortRef.current?.abort();
    const controller = new AbortController();
    chartAbortRef.current = controller;
    const timeout = window.setTimeout(() => {
      controller.abort();
      if (source === "reference") setHeaderUpdate(previous => previous ?? null);
      setChartState({ complexId, period, source, points: [], range: null, loading: false, error: "시총 이력 응답 시간 초과" });
    }, 15_000);

    setChartState({ complexId, period, source, points: [], range: null, loading: true, error: null });

    (async () => {
      const response = await fetch(
        `/api/complex-history?complexId=${encodeURIComponent(complexId)}&mode=${period}&range=since-base${localReview ? "&review=restored" : source === "reference" ? "&source=reference" :
          "&source=published&universe=" + encodeURIComponent(rankUniverseCode ?? "KOREA_ALL") + (regionalSnapshot ? "&asOf=" + encodeURIComponent(regionalSnapshot) : "")}`,
        { method: "GET", signal: controller.signal, cache: "no-store" }
      );
      const payload = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(payload.error ?? "히스토리 차트를 불러오지 못했다.");
      if (payload.data?.mode !== period) throw new Error("Chart period does not match the requested period");

      const series = Array.isArray(payload.data?.series) ? payload.data.series : [];
      const matchingSeries = series.find((entry: { complexId?: string }) => String(entry.complexId) === complexId);
      const nextData = Array.isArray(matchingSeries?.points) ? (matchingSeries.points as HistoryChartPoint[]) : [];
      const range = matchingSeries?.range as ComplexChartRange | undefined;
      if (range?.requestedStartDate !== KOAPTIX_OFFICIAL_BASE_DATE) throw new Error("Chart history range does not match the request");
      const expectedBasis = localReview
        ? range.basis === "restored-local-review" && range.localOnly === true
        : source === "reference"
          ? range.basis === "reference" || (range.basis === "published" && range.referenceUnavailable === true)
          : range.basis == null || range.basis === "published";
      if (!expectedBasis) throw new Error("Chart history source does not match the request");
      if (range.basis === "reference" && !range.valuationHistory) throw new Error("Unified valuation history unavailable");
      if (source === "reference") {
        const latest = range.valuationHistory?.recentObservations.at(-1);
        const latestEntry = range.valuationHistory?.latestEntry;
        setHeaderUpdate(latest ? {
          calculationDate: latest.snapshotDate, value: latest.value,
          latestUnconfirmed: latestEntry && latestEntry.status !== "confirmed" ? latestEntry.date : undefined,
          partialDates: range.referenceUpdate?.partialDates ?? [],
          valuationScopes: range.referenceUpdate?.valuationScopes ?? (range.publishedAnchorScope ? [range.publishedAnchorScope] : undefined),
        } : null);
      }

      if (localReview || source === "published") chartCacheRef.current[cacheKey] = { points: nextData, range };
      setChartState({ complexId, period, source, points: range.valuationHistory?.points ?? nextData, range, loading: false, error: null });
    })()
      .catch((fetchError) => {
        if (controller.signal.aborted) return;
        if (source === "reference") setHeaderUpdate(previous => previous ?? null);
        setChartState({
          complexId,
          period,
          source,
          points: [],
          range: null,
          loading: false,
          error: fetchError instanceof Error ? fetchError.message : "히스토리 차트를 불러오지 못했다.",
        });
      }).finally(() => window.clearTimeout(timeout));

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [open, chartComplexId, chartPeriod, requestedSource, archiveId]);

  async function handleShare(copyOnly = false) {
    if (!activeComplexId || typeof window === "undefined") return;
    const shareTitle = detail?.name ?? item?.name ?? "KOAPTIX 단지 정보";
    const selectedUniverse = new URLSearchParams(window.location.search).get("universe") ?? item?.universeCode ?? item?.universe_code;
    const sharePath = buildComplexSharePath(activeComplexId, selectedUniverse);
    const shareUrl = sharePath ? new URL(sharePath, window.location.origin).toString() : null;

    if (!shareUrl) {
      showToast("공유 링크를 만들지 못했다.", "error");
      return;
    }

    setSharePending(true);
    try {
      if (!copyOnly && typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({ title: `${shareTitle} | KOAPTIX`, text: "단지 전체의 추정 시가총액과 공개 순위를 확인해 보세요.", url: shareUrl });
          return;
        } catch (shareError) {
          if (shareError instanceof DOMException && shareError.name === "AbortError") return;
        }
      }
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(shareUrl);
        showToast("링크가 복사되었습니다!", "success");
        return;
      }
      showToast("이 브라우저에서는 링크 공유를 지원하지 않는다.", "error");
    } catch {
      showToast("링크를 복사하지 못했습니다. 잠시 후 다시 시도해주세요.", "error");
    } finally {
      setSharePending(false);
    }
  }

  // 🚨 마운트가 완료되었는지, 그리고 open과 item이 있는지 확인! (없으면 렌더링 X)
  if (!isMounted || !open) return null;

  const review = sheetFacts?.review;
  const estimate = sheetFacts?.estimate;
  const quote = !item && !detail ? sheetFacts?.quote : undefined;
  const previousChart = !item && !detail && sheetFacts?.previousChart;
  if ((!item && !detail) || review || estimate) {
    if (!activeComplexId) return null;

    const emptyContent = (
      <>
        <div className="fixed inset-0 z-[1000] isolate">
          <div
            className="absolute inset-0 z-[1000] bg-[#06090f]/90 backdrop-blur-lg"
            onClick={onClose}
          />

          <section
            style={!quote && !review && !estimate && !previousChart && !error ? {height: "90dvh"} : undefined}
            role="dialog"
            aria-modal="true"
            aria-labelledby="complex-detail-title"
            data-testid="complex-detail-sheet"
            data-complex-id={activeComplexId ?? ""}
            className="absolute inset-x-0 bottom-0 z-[1001] flex max-h-[90dvh] flex-col overflow-hidden rounded-t-3xl border border-cyan-400/15 bg-[#0b1118] shadow-[0_-10px_50px_rgba(0,0,0,0.45)] md:left-1/2 md:top-1/2 md:bottom-auto md:w-[840px] md:max-w-[92vw] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl"
          >
            <div className="shrink-0 border-b border-white/5 bg-[#0b1118] px-4 pb-4 pt-3 md:px-5 md:pt-4">
              <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/10 md:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-caption uppercase tracking-label text-cyan-300/70 sm:text-xs">
                    단지 상세 정보
                  </p>
                  <h3 id="complex-detail-title" className="mt-1 break-words text-xl font-semibold tracking-heading sm:text-2xl">
                    {review || estimate?.name || sheetFacts?.name || (error ? "상세 정보를 불러오지 못했어요" : "단지 정보를 불러오고 있어요")}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  data-testid="complex-detail-close"
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/70 transition hover:bg-white/[0.06]"
                >
                  닫기
                </button>
              </div>
            </div>

            <div data-release-scroll={detailKey} className="min-h-0 overflow-y-auto px-4 pb-6 pt-4 sm:px-5">
              {review && <p className="my-4 text-xl font-semibold" data-testid="rental-review">임대 세대 확인 중</p>}
              {quote && <DatedEstimate quote={quote} />}
              {estimate && <EstimateSummary row={estimate} />}
              {!quote && !review && !estimate && !previousChart && !error && (
                <div aria-hidden="true" className="mb-5 h-96 rounded-2xl bg-white/[0.03] md:h-64" />
              )}
              <TradeFrequencyView record={sheetFacts?.frequency ?? null} />
            {activeComplexId && <LatestVerifiedSaleClient complexId={activeComplexId} />}
              {review || estimate || previousChart ? <PeriodAreaChart key={activeComplexId} complexId={String(activeComplexId)} /> : quote ? null : error ? (
                <div className="rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-4 text-sm text-rose-200">
                  {error}
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="h-4 w-28 animate-pulse rounded bg-white/10" />
                  <div className="h-4 w-full animate-pulse rounded bg-white/10" />
                  <div className="h-4 w-4/5 animate-pulse rounded bg-white/10" />
                  <div className="h-4 w-3/5 animate-pulse rounded bg-white/10" />
                </div>
              )}
            </div>
          </section>
        </div>
      </>
    );

    return createPortal(emptyContent, document.body);
  }

  const sourceName = item?.name ?? detail?.name ?? "단지 상세 정보";
  const title = publicComplexName(sourceName);
  const location = (detail?.locationLabel ?? item?.locationLabel) || "위치 정보 없음";
  const { rank, marketCap, marketCapDelta7d, marketCapDeltaPct7d,
    historySnapshotDate, highMarketCap52w, recoveryRate52w } = publicDetailMetrics(item, detail);
  const tierBadges = item?.tierBadges?.slice(0, 2) ?? [];
  const displayRankDelta7d = item ? commonRankDelta(item) : null;
  const snapshotDate = item ? item.snapshotDate : detail?.publication.snapshot_date;
  const exactWeek = Boolean(currentRankingWeek(snapshotDate, rankingClock) && snapshotDate && historySnapshotDate &&
    Date.parse(snapshotDate) - Date.parse(historySnapshotDate) === 7 * 86_400_000);
  const displayMarketCapDelta7d = exactWeek && Number.isFinite(marketCapDelta7d) ? marketCapDelta7d ?? null : null;
  const displayMarketCapDeltaPct7d = exactWeek && Number.isFinite(marketCapDeltaPct7d) ? marketCapDeltaPct7d ?? null : null;
  const fresh = currentRankingWeek(snapshotDate, rankingClock);
  const hasWeeklyCap = fresh && (displayMarketCapDelta7d !== null || displayMarketCapDeltaPct7d !== null);
  const unified = chartRange?.valuationHistory;
  const trendEdition = item && "generation_id" in item && "publication_version" in item ? item : detail?.publication;
  const historicalAnchor = chartRange?.reviewedNationalAnchor;
  const showScopedMonthly = chartPeriod === "monthly" && !!chartRange?.reviewedNationalAnchor;
  const chartTrend = showScopedMonthly && chartComplexId && chartRange ? projectScopedMonthlyReference(chartComplexId, chartRange)
    : unified && chartComplexId && chartRange?.basis === "reference" ? projectValuationTrend({
    complexId: chartComplexId, basis: chartRange.basis, period: chartPeriod, history: unified,
    generationId: historicalAnchor?.generationId ?? (typeof trendEdition?.generation_id === "string" ? trendEdition.generation_id : undefined),
    publicationVersion: historicalAnchor?.publicationVersion ?? (typeof trendEdition?.publication_version === "number" ? trendEdition.publication_version : undefined),
    snapshotDate: historicalAnchor?.snapshotDate ?? snapshotDate, anchorKrw: historicalAnchor ? historicalAnchor.marketCapKrw : marketCap,
  }) : undefined;
  const chartNationalAnchor = historicalAnchor && (rankUniverseCode !== "KOREA_ALL" || historicalAnchor.snapshotDate !== snapshotDate)
    ? historicalAnchor : undefined;
  const observations = unified?.recentObservations ?? chartRange?.recentObservations;
  const last = observations?.at(-1);
  const prior = last && last.snapshotDate === snapshotDate && last.value === marketCap &&
    chartRange?.basis !== "restored-local-review" ? observations?.at(-2) : undefined;
  const reference = chartRange?.basis === "reference";
  const monthlyRate = reference && unified?.continuousMonthEnds && prior && last
    ? (last.value - prior.value) / prior.value * 100 : null;
  const priorLabel = reference ? "이전 추정 시총" : "이전 공개 시총";
  const tradeHistory = reference ? chartRange?.tradeHistory : undefined;
  const referenceUpdate = reference ? chartRange?.referenceUpdate : undefined;
  const valuationScopes = referenceUpdate?.valuationScopes ?? (chartRange?.publishedAnchorScope ? [chartRange.publishedAnchorScope] : undefined);
  const rankDateScope = snapshotDate ? valuationScopes?.find(scope => scope.dates.includes(snapshotDate)) : undefined;
  const displayedPeriods = chartTrend?.periodEntries ?? unified?.periodEntries;
  const latestPeriod = displayedPeriods?.at(-1);
  const chartStart = publishedChart ? chartData[0]?.snapshotDate : displayedPeriods ? displayedPeriods[0]?.date : chartRange?.availableFrom;
  const chartEnd = publishedChart ? publishedChart.publication.snapshot_date : displayedPeriods ? latestPeriod?.date : chartRange?.availableTo;
  const shownPoints = chartTrend?.points ?? chartData;
  const firstAmountDate = shownPoints[0]?.snapshotDate;
  const leadingEmptyCount = firstAmountDate && displayedPeriods
    ? displayedPeriods.filter(entry => entry.date < firstAmountDate && entry.value === null).length : 0;
  const confirmedThrough = displayedPeriods ? shownPoints.at(-1)?.snapshotDate : chartEnd;
  const latestIsPartial = confirmedThrough && referenceUpdate?.partialDates.includes(confirmedThrough);
  const week = tradeHistory?.week;
  const referenceWeek = fresh && getWeeklyReferenceChange(item ?? (detail ? {
    ...detail.publication, complexId: detail.complexId, marketCapKrw: detail.marketCapKrw,
    snapshotDate: detail.publication.snapshot_date,
  } : null));
  const chartWeek = week && week.date === snapshotDate && week.value === marketCap && week.previousValue > 0 ? week : null;
  // For the audited national board an unverified edition must not recover a cached chart comparison.
  const tradeWeek = rankUniverseCode === "KOREA_ALL" && snapshotDate === weeklyReferenceSnapshotDate ? referenceWeek : chartWeek;
  const publishedAt = item && "published_at" in item ? item.published_at :
    detail?.complexId === activeComplexId && detail.publication.snapshot_date === snapshotDate ? detail.publication.published_at : null;
  const publicationDay = typeof publishedAt === "string" && Number.isFinite(Date.parse(publishedAt))
    ? new Date(Date.parse(publishedAt) + 9 * 3_600_000).toISOString().slice(0, 10) : null;
  const universeCode = rankUniverseCode ?? "KOREA_ALL";
  const comparisonItem = item ?? detail?.comparisonItem;
  const canCompare = Boolean(comparisonItem && getComparisonStartPath(comparisonItem));
  const householdCount = detail?.householdCount ?? item?.households ?? null;
  const phase = getPhaseHouseholdDisplay(activeComplexId, sourceName, {
    snapshotDate, marketCap, households: item?.households ?? householdCount, universeCode: rankUniverseCode,
    publication: item && "publication_event_id" in item ? item : detail?.publication,
  });
  const approvalYear = detail?.approvalYear ?? item?.buildYear ?? null;
  const ageYears = detail?.ageYears ?? item?.ageYears ?? null;

  // 🚨 리턴될 JSX 전체를 'content' 라는 바구니에 담습니다!
  const content = (
    <>
      <div className="fixed inset-0 z-[1000] isolate">
        <div
          className="absolute inset-0 z-[1000] bg-[#06090f]/90 backdrop-blur-lg"
          onClick={onClose}
        />

        <section
          style={{ height: "90dvh" }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="complex-detail-title"
          data-testid="complex-detail-sheet"
          data-complex-id={activeComplexId ?? ""}
          className="absolute inset-x-0 bottom-0 z-[1001] flex max-h-[90dvh] flex-col overflow-hidden rounded-t-3xl border border-cyan-400/15 bg-[#0b1118] shadow-[0_-10px_50px_rgba(0,0,0,0.45)] md:left-1/2 md:top-1/2 md:bottom-auto md:w-[840px] md:max-w-[92vw] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl"
        >
          <div className="shrink-0 border-b border-white/5 bg-[#0b1118] px-4 pb-4 pt-3 md:px-5 md:pt-4">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/10 md:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-caption uppercase tracking-label text-cyan-300/70 sm:text-xs">
                  단지 상세 정보
                </p>
                <h3 id="complex-detail-title" title={title !== sourceName ? `원문 명칭: ${sourceName} · 부가 명칭 확인 중` : undefined} className="mt-1 break-words text-xl font-semibold tracking-heading sm:text-2xl">
                  {title}
                </h3>
                <p className="mt-1 truncate text-sm text-white/50 sm:text-control">
                  {location}
                </p>
                {snapshotDate ? <p className="mt-1 text-caption text-muted">{publicRankScopeLabel(rankUniverseCode)} · 순위 기준일 <time className="inline-block whitespace-nowrap" dateTime={snapshotDate}>{snapshotDate}</time>{publicationDay && <> · 공표일 <time className="inline-block whitespace-nowrap" dateTime={publicationDay}>{publicationDay}</time></>}</p> : null}
                {snapshotDate && marketCap > 0 && <p className="mt-1 text-caption font-semibold text-accent">공표 시가총액 {formatMarketCapKrw(marketCap)} · <time className="inline-block whitespace-nowrap" dateTime={snapshotDate}>{snapshotDate}</time></p>}

                {tierBadges.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {tierBadges.map((badge) => (
                      <TierBadge key={`${activeComplexId ?? "detail"}-${badge.key}-${badge.label}`} badge={badge} />
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleShare(true)}
                  disabled={sharePending}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-3 text-sm text-cyan-100 disabled:opacity-60"
                  aria-label="단지 링크 복사"
                  title="단지 링크 복사"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></svg>
                  <span className="hidden sm:inline">링크 복사</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  disabled={sharePending}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-3 py-2 text-sm font-medium text-cyan-100 transition hover:bg-cyan-300/15 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="공유하기"
                >
                  <ShareIcon />
                  <span className="hidden sm:inline">{sharePending ? "공유 중..." : "공유하기"}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  data-testid="complex-detail-close"
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/70 transition hover:bg-white/[0.06]"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>

          <div data-release-scroll={detailKey} className="min-h-0 overflow-y-auto px-4 pb-6 pt-4 sm:px-5">

            {error ? (
              <div className="mb-4 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}{item ? " 아래 순위와 시총은 보고 있던 기준일의 공개 기록이에요." : ""}
              </div>
            ) : null}

            {activeComplexId ? <div className="mb-5"><MyHomeActions complexId={activeComplexId} name={title} locationLabel={location} universeCode={universeCode}
              publication={item ? { ...item, snapshot_date: item.snapshotDate, universe_code: item.universeCode } : detail?.publication} /></div> : null}

            {onCompare ? <div className="mb-5">
              <button type="button" disabled={!canCompare} onClick={() => { if (comparisonItem && canCompare) onCompare(comparisonItem); }}
                className="inline-flex min-h-12 items-center rounded-xl border border-[var(--ko-border)] bg-[var(--ko-accent-soft)] px-5 text-control font-semibold text-accent disabled:opacity-50">
                이 단지와 비교하기
              </button>
              {!canCompare ? <p className="mt-2 text-caption text-muted">공개 순위·지역·기준일이 확인된 단지만 비교할 수 있어요.</p> : null}
            </div> : null}

            {detail?.regionalRankNote && <p className="my-2 text-sm text-muted">{detail.regionalRankNote}</p>}
            {detail?.outsideNationalTop && <p className="my-2 text-sm text-muted">전국 순위 확인 중</p>}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
              <Metric
                label={detail?.outsideNationalTop ? detailRankLabel({universe_code:detail.publication.universe_code,sigungu_name:detail.locationLabel}) : publicRankScopeLabel(rankUniverseCode)}
                value={rank != null ? `#${formatPlainNumber(rank)}` : "-"}
                date={snapshotDate}
              />
              <Metric label="공표 시가총액" value={formatMarketCapKrw(marketCap)} origin={marketCap > 0 && (item || detail) ? <PriceOrigin row={(item ?? detail)!} /> : null}
                date={snapshotDate}
                note={calculationScope(detail?.householdCount, detail?.valuedHouseholds) ?? (phase?.publishedScope ? `당시 시총 계산 세대수 · ${phase.publishedScope}` : undefined)} />
              <Metric label="세대수" value={householdCount ? formatPlainNumber(householdCount)+"세대" : "확인 중"} />
              {fresh && <Metric
                label="공통 단지 순위 변화"
                value={
                  displayRankDelta7d != null
                    ? formatRankDelta(displayRankDelta7d)
                    : "비교 자료 확인 중"
                }
                tone={
                  displayRankDelta7d != null
                    ? rankDeltaTone(displayRankDelta7d)
                    : "text-white/45"
                }
              />}
              {hasWeeklyCap ? <Metric label="7일 시총 변동"
                fromDate={historySnapshotDate ?? undefined} date={snapshotDate}
                tone={displayMarketCapDeltaPct7d != null ? momentumTone(displayMarketCapDeltaPct7d) : undefined}
                value={displayMarketCapDeltaPct7d != null ? formatPercent(displayMarketCapDeltaPct7d) : `${formatSignedNumber(displayMarketCapDelta7d!)}원`} />
                : referenceWeek ? <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3 sm:p-4"><WeeklyReferenceChange week={referenceWeek} /></div>
                : fresh && tradeWeek ? <Metric label="7일 추정 시총 변동" value={formatPercent((tradeWeek.value - tradeWeek.previousValue) / tradeWeek.previousValue * 100)}
                    fromDate={tradeWeek.previousDate} date={tradeWeek.date} />
                : monthlyRate !== null && prior && last ? <Metric label="전월 말 대비 추정 시총 변동" value={formatPercent(monthlyRate)}
                    fromDate={prior.snapshotDate} date={last.snapshotDate} />
                : prior ? <Metric label={priorLabel} value={formatMarketCapKrw(prior.value)} date={prior.snapshotDate} />
                : null}
            </div>

            <TradeFrequencyView record={sheetFacts?.frequency ?? null} />
            {activeComplexId && <LatestVerifiedSaleClient complexId={activeComplexId} />}
            {fresh && item && displayRankDelta7d !== null && <p className="mt-3 text-caption text-muted">{commonRankTransition(item)} · {item.weeklyRankComparison?.previousSnapshotDate} → {item.snapshotDate}</p>}
            {fresh && needsMarketCapReview({ marketCapDeltaPct7d: displayMarketCapDeltaPct7d }) ? <p className="mt-2 text-caption font-semibold text-muted">큰 시총 변동 · 거래 외에 세대수 등 계산 입력의 변화도 확인이 필요해요.</p> : null}
            {chartComplexId && <PeriodAreaChart key={chartComplexId} complexId={String(chartComplexId)} eventId={selectedPublication?.identity.publication_event_id} />}
            <details key={"legacy-"+chartComplexId} className="my-4" onToggle={e=>setArchiveId(e.currentTarget.open && chartComplexId ? String(chartComplexId) : null)}>
              <summary className="cursor-pointer py-2 text-sm text-muted">이전 산식 기록</summary>
              {archiveId === String(chartComplexId) && <>
            <section aria-label={chartRange?.basis === "reference" ? "단지 추정 시가총액 이력" : chartRange?.basis === "restored-local-review" ? "시총 재구성 검토" : "공개 시총 이력"} className="mt-4 overflow-hidden rounded-2xl border border-[var(--ko-border)] bg-surface">
              <div className="px-4 pb-3 pt-4 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 basis-80">
                    <h4 className="mt-1 text-xl font-bold text-ink">{chartRange?.basis === "restored-local-review" ? "검토용 시총" : displayedChartSource === "published" ? "당시 공개된 시총" : "단지 추정 시가총액"} · {{weekly:"주별 기록", monthly:"월간", yearly:"연간"}[chartPeriod]}</h4>
                    <p className="mt-2 text-sm text-muted">{displayedChartSource === "published" ? "당시 순위 자료에 공개된 금액을 보여드려요." :
                      `면적별 실거래 가격과 세대수로 추정한 금액이에요. 자료가 있는 ${{ weekly: "주", monthly: "달", yearly: "해" }[chartPeriod]}마다 마지막 기록을 보여드려요.`}</p>
                  </div>
                  <div role="group" aria-label="시총 차트 표시 단위" className="inline-flex shrink-0 gap-1 rounded-xl border border-[var(--ko-border)] p-1">
                    {CHART_PERIODS.map((entry) => (
                      <button
                        key={entry.value}
                        type="button"
                        aria-pressed={chartPeriod === entry.value}
                        title={entry.description}
                        onClick={() => setChartPeriod(entry.value)}
                        className={`min-w-12 rounded-lg px-4 py-2 text-control font-semibold transition-colors ${chartPeriod === entry.value ? "bg-[var(--ko-accent-soft)] text-accent" : "text-muted hover:bg-[var(--ko-accent-soft)]"}`}
                      >{entry.label}</button>
                    ))}
                  </div>
                </div>
                <div role="group" aria-label="시총 이력 기준" className="mt-4 flex flex-wrap gap-2">
                  {([{ value: "reference", label: "추정 시총 추이" }, { value: "published", label: "당시 공개된 기록" }] as const).map((entry) => (
                    <button key={entry.value} type="button" aria-pressed={displayedChartSource === entry.value}
                      disabled={entry.value === "reference" && !currentMonthly && chartRange?.referenceUnavailable}
                      onClick={() => {
                        if (entry.value !== displayedChartSource) setChartSource(entry.value);
                      }}
                      className={`min-h-11 rounded-lg border border-[var(--ko-border)] px-3 py-2 text-control font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ko-accent)] ${displayedChartSource === entry.value ? "bg-[var(--ko-accent-soft)] text-accent" : "text-muted hover:bg-[var(--ko-accent-soft)]"}`}>{entry.label}</button>
                  ))}
                </div>
                {!currentMonthly && chartRange?.referenceUnavailable && <p role="status" className="mt-3 text-caption text-[var(--ko-warning)]">{chartRange.referenceHistoryMissing ? "이 단지의 과거 추정값이 확인되지 않아 당시 공개된 기록을 보여드려요." : "추정 이력을 현재 순위 자료와 대조할 수 없어 당시 공개된 기록을 보여드려요."}</p>}
                {reference && <details className="mt-2 text-sm text-muted">
                  <summary className="w-fit cursor-pointer py-2 font-semibold text-accent">계산 기준 보기</summary>
                  <p>각 주·월·년에 자료가 있는 마지막 기준일을 표시해요. {chartTrend ? "원래 방식으로 계산하기 어려운 월말에는 실거래로 보정한 추정값을 구분해 표시해요. 계산에 포함된 세대 수는 달마다 달라질 수 있어요." : "그날 금액을 확정할 수 없으면 날짜만 남겨요."}</p>
                  <p className="mt-1">복원된 월말 금액은 나중에 확인한 실거래 자료로 그달의 가치를 다시 계산한 추정값이에요. 당시 공개된 금액은 ‘당시 공개된 기록’에서 볼 수 있어요.</p>
                  <p className="mt-1">두 점을 이은 선은 추정 가치의 변화를 보여줘요. 실제 매매대금이나 자금 유입액은 이 선으로 알 수 없어요.</p>
                  <p className="mt-1"><a href="/methodology" className="underline underline-offset-4">시가총액 계산 방법</a></p>
                </details>}
                {chartRange?.basis === "restored-local-review" && <p role="status" className="mt-2 text-caption text-muted">로컬 검토 자료 · {chartRange.sourceNote}</p>}
                {chartRange && chartStart && chartEnd ? (
                  <div className="mt-3 rounded-xl border border-[var(--ko-border)] px-3 py-2 text-caption text-muted">
                    {!chartRange.comparisonWindow && <p className="font-semibold text-ink">{displayedPeriods ? "조회한 기준일" : "자료 기간"} {chartStart} ~ {chartEnd}</p>}
                    {publishedChart && <p data-published-chart-date={publishedChart.publication.snapshot_date}
                      data-published-chart-scope={publishedChart.publication.universe_code} className="mt-1">
                      마지막 점은 {publicRankScopeLabel(publishedChart.publication.universe_code)}에 공표된 금액이에요. 기준일 {publishedChart.publication.snapshot_date}
                    </p>}
                    {chartNationalAnchor ? (
                      <p className="mt-1">{snapshotDate && <>{publicRankScopeLabel(rankUniverseCode).replace(/ 공개 순위$/, " 순위")} 기준일 {snapshotDate} · </>}차트 대조에 사용한 전국 순위 기준일 {chartNationalAnchor.snapshotDate}{confirmedThrough && <> · 마지막 시총 확인일 {confirmedThrough}{latestIsPartial && " (월중)"}</>}</p>
                    ) : snapshotDate && (chartRange.comparisonWindow || snapshotDate !== confirmedThrough || confirmedThrough !== chartEnd) ? (
                      <p className="mt-1">순위 기준일 {snapshotDate}{confirmedThrough && <> · {reference ? "마지막 시총 확인일" : "마지막 공개 기록일"} {confirmedThrough}{latestIsPartial && " (월중)"}</>}</p>
                    ) : null}
                    {latestPeriod?.value === null && <p className="mt-1">최근 기준일 {chartEnd} · {latestPeriod.status === "unrecorded" ? "시총 기록 없음" : "시총 미확정"}</p>}
                    {reference && snapshotDate && selectedPublication && confirmedThrough && snapshotDate > confirmedThrough &&
                      <button type="button" onClick={() => setChartSource("published")}
                        className="min-h-11 text-left font-semibold text-accent underline underline-offset-4">{snapshotDate} 순위에 공표된 시총 보기</button>}
                    {!chartRange.comparisonWindow && leadingEmptyCount > 0 && <p className="mt-1 text-[var(--ko-warning)]">첫 금액은 {firstAmountDate}에 확인돼요. 앞선 기준일 {leadingEmptyCount}개의 시총은 아직 확인할 수 없어요.</p>}
                    {publicationCalendar ? (
                      <details className="mt-2">
                        <summary className="cursor-pointer font-semibold text-accent">저장 시점과 빈 날짜 보기</summary>
                        <p className="mt-2">광주 공표 기록 대조 기간 {publicationCalendar.start} ~ {publicationCalendar.end} · 기준일 당일이나 다음 날 저장된 기록 {publicationCalendar.timelyDays}일</p>
                        <p className="mt-1">사후 저장된 기준일 {publicationCalendar.lateDates.length}일 · {publicationCalendar.lateDates.join(", ") || "없음"}</p>
                        <p className="mt-1">공표 기록이 없는 날 {publicationCalendar.missingDates.length}일 · {publicationCalendar.missingDates.join(", ") || "없음"}</p>
                      </details>
                    ) : !displayedPeriods && chartStart > chartRange.requestedStartDate ? (
                      <p className="mt-1 text-muted">조회 시작일은 {chartRange.requestedStartDate}이고, 첫 기록은 {chartStart}에 있어요.</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="px-3 pb-4 sm:px-4">
                {!chartLoading && !chartError && valuationScopes?.length ? (
                  <aside aria-label="단지 참고 시총 계산 범위" className="mb-3 rounded-xl border border-[var(--ko-border)] bg-[var(--ko-accent-soft)] p-3 text-sm text-ink">
                    <h4 className="font-semibold">{valuationScopes.length > 1 ? "시총에 포함된 세대가 달라졌어요" : "여러 단지의 세대수가 포함된 시총이에요"}</h4>
                    <dl className="mt-2 space-y-1">
                      {valuationScopes.map(scope => (
                        <div key={scope.dates[0]} className="flex flex-wrap items-baseline gap-x-3">
                          <dt className="text-caption tabular-nums text-muted">
                            {scope.dates.length <= 3 ? scope.dates.join(" · ") : (
                              <details>
                                <summary className="cursor-pointer">{scope.dates[0]} ~ {scope.dates.at(-1)} 중 {scope.dates.length}개 기준일</summary>
                                <p className="mt-1">{scope.dates.join(" · ")}</p>
                              </details>
                            )}
                          </dt>
                          <dd className="font-semibold">{scope.label} · {formatCount(scope.households)}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-2">{valuationScopes.length > 1 ? "계산 범위가 다른 두 시총의 차이로는 집값이 올랐는지 내렸는지 알 수 없어요." : "표시한 날짜에는 다른 단지의 세대수도 계산에 포함됐어요. 이 단지 한 곳의 시총으로 해석할 수 없어요."}</p>
                  </aside>
                ) : null}
                {currentMonthly && displayedChartSource === "reference" ? (
                  <details className="my-3 text-sm text-muted"><summary className="cursor-pointer">이전 산식 기록 · 날짜별 금액</summary>
                    <ul>{chartData.filter(p=>p.snapshotDate < "2026-11-28").map(p=><li key={p.snapshotDate}>{p.snapshotDate} · {p.value.toLocaleString("ko-KR")}원</li>)}</ul>
                  </details>
                ) : chartError ? (
                  <div role="status" className="rounded-2xl border border-[var(--ko-border)] px-4 py-4 text-sm text-down">시총 이력을 불러오지 못했습니다. 잠시 후 상세 화면을 다시 열어 주세요.</div>
                ) : chartLoading ? (
                  <div aria-busy="true" className="flex h-[260px] items-center justify-center rounded-2xl bg-[var(--ko-accent-soft)]"><SearchProgress label="시총 이력을 불러오고 있어요" /></div>
                ) : (
                  <ComplexHistoryMiniChart key={`${chartComplexId}:${chartPeriod}:${chartSource}`} data={chartData}
                    trend={chartTrend}
                    periodEntries={unified?.periodEntries}
                    nonMissingBreaks={unified?.nonMissingBreaks}
                    conflictDates={unified?.periodConflicts}
                    partialDates={referenceUpdate?.partialDates}
                    valuationScopes={valuationScopes}
                    publishedAnchorScope={publishedChart ? undefined : chartRange?.publishedAnchorScope}
                    selectedPublicationDate={publishedChart?.publication.snapshot_date}
                    period={chartPeriod} requestedStartDate={chartRange?.requestedStartDate} basis={chartRange?.basis}
                    comparisonWindow={chartRange?.comparisonWindow}
                    publicationCalendar={publicationCalendar} missingMonthEnds={unified?.gaps ?? chartRange?.missingMonthEnds} />
                )}
              </div>
            </section>
              </>}
            </details>

            <BetaDisclosure variant="detail" className="mt-4" />

            {highMarketCap52w != null || recoveryRate52w != null ? (
              <div className="mt-4 overflow-hidden rounded-2xl border border-cyan-400/15 bg-[#071018]">
                <div className="border-b border-white/5 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-caption uppercase tracking-label text-cyan-300/70">최근 1년 최고치와 비교</p>
                      <h4 className="mt-1 text-sm font-semibold text-white sm:text-base">{valuationScopes?.length ? "순위 기준일의 시가총액과 최근 1년 최고치" : "최근 1년 최고 시가총액 대비 현재 수준"}</h4>
                      <p className="mt-1 text-xs text-white/45">{valuationScopes?.length ? `순위 기준일 ${snapshotDate}의 공표 금액 기준입니다.` : "이전 고점과 현재 추정치 사이의 거리를 보여주는 참고 지표입니다."}</p>
                    </div>
                    <span className={`shrink-0 text-xs font-semibold tabular-nums ${recoveryTone(recoveryRate52w)}`}>
                      {recoveryRate52w != null ? `${recoveryRate52w.toFixed(1)}%` : "-"}
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:px-4">
                  <RecoveryGauge recoveryRate={recoveryRate52w} />
                  <div className="grid grid-cols-1 gap-3">
                    <Metric label="최근 1년 최고 시가총액" value={highMarketCap52w != null ? formatMarketCapKrw(highMarketCap52w) : "-"} />
                    <Metric label="최고치와의 차이" value={formatRecoveryGap(recoveryRate52w)} tone={recoveryTone(recoveryRate52w)} />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="mt-4 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-2">
              {loading && !detail ? (
                <div className="space-y-3 py-2">
                  <div className="h-4 w-24 animate-pulse rounded bg-white/10" />
                  <div className="h-4 w-full animate-pulse rounded bg-white/10" />
                  <div className="h-4 w-4/5 animate-pulse rounded bg-white/10" />
                  <div className="h-4 w-3/5 animate-pulse rounded bg-white/10" />
                </div>
              ) : (
                <>
                  {hasWeeklyCap ? <>
                    <DetailRow label="7일 시총 변동" value={displayMarketCapDelta7d != null ? `${formatSignedNumber(displayMarketCapDelta7d)}원` : formatPercent(displayMarketCapDeltaPct7d!)} />
                    <DetailRow label="비교 기간" value={`${historySnapshotDate} ~ ${snapshotDate}`} />
                  </> : fresh && tradeWeek ? <>
                    <DetailRow label="7일 추정 시총 변동" value={`${formatSignedNumber(tradeWeek.value - tradeWeek.previousValue)}원`} />
                    <DetailRow label={`추정 시가총액 · ${tradeWeek.previousDate}`} value={`${formatPlainNumber(tradeWeek.previousValue)}원`} />
                    <DetailRow label={`추정 시가총액 · ${tradeWeek.date}`} value={`${formatPlainNumber(tradeWeek.value)}원`} />
                  </> : <>
                    {prior && <DetailRow label={`${priorLabel} · ${prior.snapshotDate}`} value={`${formatPlainNumber(prior.value)}원`} />}
                    {snapshotDate && marketCap > 0 && <DetailRow label={`기준일 추정 시총 · ${snapshotDate}`} value={`${formatPlainNumber(marketCap)}원`} />}
                  </>}
                  {phase ? <div className="border-b border-white/5 py-3">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-control text-muted">현재 확인한 단지 세대수</span>
                      <strong className="text-control">{formatCount(phase.current)}</strong>
                    </div>
                    <p className="mt-1 text-caption text-muted">{phaseHouseholdSource}</p>
                  </div> : householdCount != null ? (
                    <DetailRow label={rankDateScope?.households === householdCount ? "순위 기준일 산정 세대수" : "세대수"} value={formatCount(householdCount)} />
                  ) : null}
                  {approvalYear != null ? (
                    <DetailRow label="준공연도" value={formatYear(approvalYear)} />
                  ) : null}
                  {ageYears != null ? (
                    <DetailRow label="준공 후 지난 기간" value={`${ageYears}년차`} />
                  ) : null}
                  {snapshotDate && marketCap > 0 && <DetailRow label={"공표 시가총액 · "+snapshotDate} value={formatPlainNumber(marketCap)+"원"} />}
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[1060] flex justify-center px-4"
      >
        {toast ? (
          <div
            className={`rounded-full border px-4 py-2 text-sm font-medium shadow-[0_12px_30px_rgba(0,0,0,0.35)] backdrop-blur ${
              toast.tone === "success"
                ? "border-emerald-400/20 bg-emerald-400/12 text-emerald-100"
                : "border-rose-400/20 bg-rose-400/12 text-rose-100"
            }`}
          >
            {toast.message}
          </div>
        ) : null}
      </div>
    </>
  );

  // 🚨 맨 마지막에 펑! 하고 순간이동 포탈로 쏴버립니다!!
  return createPortal(content, document.body);
}
