"use client";

import dynamic from "next/dynamic";
import currentWeek from "../../../lib/weekly/current.json";
const WeeklySummary=dynamic(()=>import("./WeeklySummary"),{ssr:false});
const weeklyHref="/regions/dong/changes/"+currentWeek.date;
import { nationalBoardMinimum } from "../../../lib/koaptix/publicBoardRefresh";
import { PriceOrigin } from "../PriceOrigin";
import { formatMarketCapKrw } from "../../../lib/formatters";
import Link from "next/link";
import type { ReactNode } from "react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { readPublicationStamp, useObserveEdition, useInitialReadPending, usePublicationRefreshKey } from "../PublicationAutoRefresh";
import { useRouter } from "next/navigation";

import { useBookmarks } from "../../../hooks/useBookmarks";
import type { RankingItem, WeeklyRankComparisonMetadata } from "../../../lib/koaptix/types";
import { HomeV2SectionHeading } from "./HomeV2SectionHeading";
import UniverseSelector from "../UniverseSelector";
import { complexDirectoryHref, INTEGRATED_DIRECTORY_SCOPE, publishedDirectoryHref } from "../../../lib/koaptix/regionComplexDirectory";
import ComparisonSheet from "../ComparisonSheet";
import RankingDataDates, { publicationForBoard } from "../RankingDataDates";
import { getHomeUniverseRegistry } from "../../../lib/koaptix/universes";
import { formatRankMovement, selectMovementHighlights } from "../../../lib/koaptix/rankingPresentation";
import { commonRankDelta, verifiedWeeklyRank } from "../../../lib/koaptix/weeklyRankComparison";
import { HomeV2MovementTicker } from "./HomeV2MovementTicker";
import { useRankingClock } from "../../../hooks/useRankingClock";
import { currentRankingWeek } from "../../../lib/koaptix/weeklyFreshness";
import { getWeeklyReferenceChange } from "../../../lib/koaptix/weeklyReferenceChange";
import { WeeklyReferenceChange } from "../WeeklyReferenceChange";
import { HomeV2Insights } from "./HomeV2Insights";
import { HomeV2MyHome } from "./HomeV2MyHome";
import { readMyHomeBoard } from "../../../lib/koaptix/myHomeRanking";
import { readRefreshableRanking } from "../../../lib/koaptix/publicBoardRefresh";
import type { KoaptixPublicationSelectionIdentity } from "../../../lib/koaptix/currentness";

type RankingsPayload = {
  ok?: boolean;
  requestedUniverseCode?: string;
  renderedUniverseCode?: string;
  homePreview?: boolean; publishedCount?: number | null; publishedTotalKrw?: number | string | null;
  renderedLimit?: number;
  resultCount?: number;
  snapshot_date?: string | null;
  published_at?: string | null;
  latestBoardDate?: string | null;
  reason?: string | null;
  items?: RankingItem[];
  weeklyRankComparison?: WeeklyRankComparisonMetadata;
};

type BoardState =
  | { status: "loading"; items: RankingItem[]; metadata: null; error: null }
  | {
      status: "ready";
      items: RankingItem[];
      metadata: RankingsPayload;
      error: string | null;
    }
  | { status: "error"; items: RankingItem[]; metadata: RankingsPayload | null; error: string };

function marketCapLabel(item: RankingItem): string {
  const won = item.marketCapKrw || (item.marketCapTrillionKrw ?? 0) * 1_000_000_000_000;
  return won > 0 ? formatMarketCapKrw(won) : "—";
}

function locationLabel(item: RankingItem): string {
  return [item.sigunguName, item.legalDongName].filter(Boolean).join(" ") || "지역 확인 중";
}

function movementTone(delta: number | null): string {
  if (delta === null || delta === 0) return "text-muted";
  return delta > 0 ? "text-up" : "text-down";
}

function LoadingRows() {
  return (
    <div className="divide-y divide-[var(--ko-border)]" aria-label="랭킹 불러오는 중">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="grid grid-cols-[42px_1fr_84px] gap-4 py-4">
          <span className="h-3 animate-pulse bg-[var(--ko-selected-neutral)]" />
          <span className="h-3 animate-pulse bg-[var(--ko-selected-neutral)]" />
          <span className="h-3 animate-pulse bg-[var(--ko-selected-neutral)]" />
        </div>
      ))}
    </div>
  );
}

export function HomeV2LiveBoard({ universeCode, universeLabel, universeUnavailable, children, initialEdition }: {
  initialEdition?: {snapshotDate: string; publishedAt: string} | null;
  universeCode: string;
  universeLabel: string;
  universeUnavailable: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const rankingClock = useRankingClock();
  const observedPublication = usePublicationRefreshKey();
  const observe = useObserveEdition();
  const pendingEdition = useInitialReadPending();
  const publicationKey = observedPublication || (universeCode === "KOREA_ALL" ? nationalBoardMinimum : "");
  const [retryKey, setRetryKey] = useState(0);
  const [comparisonItems, setComparisonItems] = useState<RankingItem[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const universeOptions = getHomeUniverseRegistry().map(({ code, label }) => ({ code, label }));
  const rankingHref = publishedDirectoryHref({universe:universeCode});
  const [storedState, setState] = useState<BoardState>({
    status: "loading",
    items: [],
    metadata: null,
    error: null,
  });
  const acceptedPublications = useRef<Record<string, KoaptixPublicationSelectionIdentity>>({});
  const state: BoardState = universeUnavailable || (storedState.metadata && storedState.metadata.renderedUniverseCode !== universeCode)
    ? { status: "loading", items: [], metadata: null, error: null }
    : storedState;
  const { bookmarks, bookmarkDetails, toggleBookmark, isLoaded, storageUnavailable, primaryComplexId, setPrimaryBookmark } = useBookmarks();
  const fullBoardNeeded = isLoaded && (bookmarks.length > 0 || Boolean(primaryComplexId));
  const [nationalItems, setNationalItems] = useState<RankingItem[]>([]);
  const [nationalPayload, setNationalPayload] = useState<RankingsPayload | null>(null);
  const [nationalWatchlistState, setNationalWatchlistState] = useState<"pending" | "ready" | "error">("pending");

  useEffect(() => {
    if (pendingEdition || universeUnavailable) return;
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 15_000);

    void fetch(`/api/ranking?universe=${encodeURIComponent(universeCode)}&limit=${fullBoardNeeded ? 1000 : 10}&comparison=common&view=${fullBoardNeeded ? "home-full" : "home"}&edition=${encodeURIComponent(publicationKey)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json()) as RankingsPayload;
        if (
          !response.ok ||
          payload.ok !== true ||
          payload.requestedUniverseCode !== universeCode ||
          payload.renderedUniverseCode !== universeCode ||
          !Array.isArray(payload.items)
        ) {
          throw new Error(
            "선택한 지역의 공개 랭킹을 불러오지 못했습니다.",
          );
        }
        if (active) {
          if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
          const publication = readRefreshableRanking(payload, universeCode, fullBoardNeeded ? 1000 : 10, publicationKey, acceptedPublications.current[universeCode]);
          acceptedPublications.current[universeCode] = publication;
          observe(readPublicationStamp(payload)?.key ?? "");
          payload.items = payload.items.map(item => verifiedWeeklyRank(item, payload.weeklyRankComparison));
          // Preserve the publication originally selected for comparison.
          setState({
            status: "ready",
            items: payload.items,
            metadata: payload,
            error: null,
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState(previous => previous.metadata?.renderedUniverseCode === universeCode
            ? { status: "ready", items: previous.items, metadata: previous.metadata,
                error: "갱신 확인이 지연돼 마지막으로 확인한 공개 자료와 기준일을 유지하고 있어요." }
            : { status: "error", items: [], metadata: null,
                error: error instanceof Error && error.name === "AbortError"
                  ? "랭킹 응답이 지연되고 있습니다. 다시 시도해 주세요."
                  : "선택한 지역의 공개 랭킹을 불러오지 못했습니다." });
        }
      })
      .finally(() => window.clearTimeout(timeout));

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [observe, retryKey, universeCode, universeUnavailable, publicationKey, fullBoardNeeded, pendingEdition]);

  const items = state.items;
  const boardDate = state.metadata ? state.metadata.latestBoardDate ?? state.metadata.snapshot_date ?? null : initialEdition?.snapshotDate ?? null;
  const fresh = currentRankingWeek(boardDate, rankingClock);
  const publishedCount = state.metadata?.publishedCount;
  const publishedTotal = state.metadata?.publishedTotalKrw;
  const needsNationalWatchlist = isLoaded && bookmarks.length > 0 && universeCode !== "KOREA_ALL";
  const waitingFull = fullBoardNeeded && state.metadata?.homePreview === true;
  const watchlistPending = waitingFull || (needsNationalWatchlist && nationalWatchlistState === "pending");
  const watchlistError = state.status === "error" || (needsNationalWatchlist && nationalWatchlistState === "error");
  useEffect(() => {
    if (pendingEdition || !needsNationalWatchlist) return;
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    void fetch("/api/ranking?universe=KOREA_ALL&limit=1000&comparison=common", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json()) as RankingsPayload;
        if (!response.ok || payload.ok !== true || payload.requestedUniverseCode !== "KOREA_ALL" || payload.renderedUniverseCode !== "KOREA_ALL" || !Array.isArray(payload.items)) throw new Error("watchlist_read_failed");
        if (active) {
          if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
          const publication = readRefreshableRanking(payload, "KOREA_ALL", 1000, publicationKey, acceptedPublications.current.KOREA_ALL);
          acceptedPublications.current.KOREA_ALL = publication;
          payload.items = payload.items.map(item => verifiedWeeklyRank(item, payload.weeklyRankComparison));
          setNationalItems(payload.items); setNationalPayload(payload); setNationalWatchlistState("ready");
        }
      })
      .catch(() => { if (active) setNationalWatchlistState("error"); })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [needsNationalWatchlist, retryKey, publicationKey, pendingEdition]);
  const visibleItems = items.slice(0, 10);
  const rising = useMemo(
    () =>
      [...items]
        .filter((item) => (commonRankDelta(item) ?? 0) > 0)
        .sort((a, b) => (commonRankDelta(b) ?? 0) - (commonRankDelta(a) ?? 0))
        .slice(0, 3),
    [items],
  );
  const falling = useMemo(
    () =>
      [...items]
        .filter((item) => (commonRankDelta(item) ?? 0) < 0)
        .sort((a, b) => (commonRankDelta(a) ?? 0) - (commonRankDelta(b) ?? 0))
        .slice(0, 3),
    [items],
  );
  const tickerItems = useMemo(() => {
    const cardIds = new Set([...rising, ...falling].map(item => item.complexId));
    return selectMovementHighlights(items.filter(item => !cardIds.has(item.complexId)), boardDate, "common");
  }, [items, boardDate, rising, falling]);
  const watchlistById = new Map([...nationalItems, ...items].map((item) => [item.complexId, item]));
  const selectedMyHomeBoard = useMemo(() => {
    if (state.status !== "ready" || state.metadata.homePreview) return null;
    try { return readMyHomeBoard(state.metadata, universeCode); } catch { return null; }
  }, [state.status, state.metadata, universeCode]);
  const nationalMyHomeBoard = useMemo(() => {
    if (universeCode === "KOREA_ALL") return selectedMyHomeBoard;
    if (!nationalPayload) return null;
    try { return readMyHomeBoard(nationalPayload, "KOREA_ALL"); } catch { return null; }
  }, [universeCode, selectedMyHomeBoard, nationalPayload]);
  const nationalMyHomeStatus = universeCode === "KOREA_ALL"
    ? waitingFull ? state.error ? "error" : "loading" : state.status === "ready" && !selectedMyHomeBoard ? "error" : state.status
    : nationalWatchlistState === "error" ? "error" : nationalWatchlistState === "pending" ? "loading" : nationalMyHomeBoard ? "ready" : "error";
  function toggleComparison(item: RankingItem) {
    const next = comparisonItems.some((row) => row.complexId === item.complexId)
      ? comparisonItems.filter((row) => row.complexId !== item.complexId)
      : [...comparisonItems.slice(-1), item];
    setComparisonItems(next);
    if (next.length > comparisonItems.length) setComparisonOpen(true);
  }
  function detailHref(item: RankingItem) {
    return `/ranking?${new URLSearchParams({ universe: item.universeCode || universeCode, complexId: item.complexId })}`;
  }
  function retryBoard() {
    setState(previous => previous.metadata?.renderedUniverseCode === universeCode
      ? previous : { status: "loading", items: [], metadata: null, error: null });
    setNationalWatchlistState(previous => nationalPayload ? previous : "pending");
    setRetryKey(value => value + 1);
  }

  return (
    <Fragment>
      <section
        id="koaptix-500"
        tabIndex={-1}
        className="order-1 border-t border-[var(--ko-border)] py-8 lg:order-1 lg:col-span-3"
      >
        <HomeV2MyHome nationalBoard={nationalMyHomeBoard} nationalStatus={nationalMyHomeStatus} selectedBoard={selectedMyHomeBoard} onRetryNational={retryBoard} />
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="v3-market-label text-caption font-semibold tracking-label text-muted">
              KOAPTIX
            </p>
            <h2 className="ko-section-title mt-1 text-section font-bold tracking-heading text-ink">
              아파트 시가총액 순위
            </h2>
            <p className="mt-2 text-caption leading-copy text-muted">
              {universeLabel} · 공개 순위 미리보기 · 순위표 표시 최대 1,000곳
            </p>
          </div>
          <Link
            href={rankingHref} prefetch={false}
            className="ko-text-link inline-flex items-center gap-3 self-start border-b border-[var(--ko-ink)] pb-1 text-xs font-semibold uppercase tracking-label text-ink transition hover:border-accent hover:text-accent"
          >
            전체 랭킹 열기 <span aria-hidden="true">↗</span>
          </Link>
        </div>

        <div className="mt-3 space-y-1 text-caption leading-copy text-muted" data-testid="home-ranking-scope">
          <RankingDataDates snapshotDate={boardDate}
            publishedAt={publicationForBoard(universeCode, boardDate, state.metadata, items[0]) ?? (!state.metadata && boardDate === initialEdition?.snapshotDate ? initialEdition?.publishedAt : null)}
            pending={state.status === "loading"} />
          {state.status === "ready" ? <p>{universeLabel} 공표 {publishedCount == null ? "확인 중" : publishedCount.toLocaleString("ko-KR") + "곳"} · 추정 시가총액 합계 <strong>{publishedTotal ? BigInt(publishedTotal).toLocaleString("ko-KR") + "원" : "확인 중"}</strong></p>
            : universeUnavailable ? <p>선택한 지역의 랭킹은 아직 공개되지 않았어요.</p> : null}
        </div>
        {state.status === "ready" && state.error ? <p className="mt-3 text-caption text-muted" role="status">{state.error}</p> : null}
        {state.status === "ready" && fresh && state.metadata.weeklyRankComparison?.status === "unavailable" ? (
          <p className="mt-3 text-caption text-muted" role="status">{state.metadata.weeklyRankComparison.unavailableReason === "NO_WEEKLY_PREDECESSOR"
            ? `주간 비교에는 일주일 전(${state.metadata.weeklyRankComparison.previousSnapshotDate}) 순위표가 필요해요. 이번 판에는 그 날짜의 비교 자료가 없어요.`
            : "두 주의 공통 단지 순위를 확인할 수 없어 이번 판의 주간 변동을 표시하지 않아요."}</p>
        ) : null}

        <div className="home-v2-region-selector mt-6">
          <UniverseSelector value={universeCode} options={universeOptions} density="compact"
            specialCityHref={publishedDirectoryHref({ universe: INTEGRATED_DIRECTORY_SCOPE })}
            onChange={code => router.push(publishedDirectoryHref({ universe: code }))} />
        </div>
        <nav aria-label="지역 목록 보기" className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
          <Link prefetch={false} href={weeklyHref} className="[font-family:system-ui,sans-serif] inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--ko-accent-soft)] px-3 py-2 text-accent">
            이번 주 동네 변화 {currentWeek.mock?"· 모의":""} →
          </Link>
          <Link href={rankingHref} prefetch={false} aria-current="true" className="inline-flex min-h-11 items-center rounded-lg border border-accent bg-[var(--ko-accent-soft)] px-3 text-accent">공표 순위</Link>
          <Link href={complexDirectoryHref({ universe: universeCode, order: "amount" })} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg border border-[var(--ko-border)] px-3 text-muted hover:text-ink">산정 금액순</Link>
        </nav>
        {universeUnavailable ? <p className="py-6 text-sm text-muted">이 지역의 랭킹은 아직 준비 중이에요. 다른 지역도 찾아보세요.</p> : null}
        {comparisonItems.length ? <div className="sticky top-4 z-20 mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-accent bg-surface p-3 text-control text-ink">
          <span role="status">비교 선택 {comparisonItems.length}/2 · {comparisonItems.map((item) => item.name).join(" · ")}{comparisonItems.length === 1 ? " · 다른 단지의 ‘비교’를 누르면 비교창이 열려요." : ""}</span>
          <button type="button" onClick={() => setComparisonOpen(true)} className="border-b border-accent pb-1 font-semibold text-accent">{comparisonItems.length === 1 ? "비교할 상대 찾기" : "두 단지 비교"}</button>
          <button type="button" onClick={() => setComparisonItems([])} className="text-muted">선택 지우기</button>
        </div> : null}

        <div className="ko-table-scroll mt-8 border-t border-[var(--ko-border)]">
          <div className="ko-table-head hidden items-center gap-4 border-b border-[var(--ko-border)] py-3 text-caption font-semibold uppercase tracking-label text-muted md:grid">
            <span>순위</span>
            <span>아파트</span>
            <span>지역</span>
            <span className="text-right">추정 시가총액</span>
            <span className="text-right">{fresh ? "주간 비교 · 공통 단지" : "기준일"}</span>
            <span />
            <span>비교</span>
          </div>
          {state.status === "loading" && !universeUnavailable ? <LoadingRows /> : null}
          {state.status === "error" ? (
            <div className="flex flex-col items-start gap-3 border-b border-[var(--ko-border)] py-10 text-sm text-muted">
              <p>{state.error}</p>
              {state.items.length > 0 ? <p>아래에는 마지막으로 확인한 공개 자료를 유지하고 있어요. 기준일은 {boardDate}예요.</p> : null}
              <button
                type="button"
                onClick={retryBoard}
                className="border-b border-accent pb-1 text-xs font-semibold text-accent"
              >
                다시 시도
              </button>
            </div>
          ) : null}
          {state.status === "ready" && !visibleItems.length ? (
            <div className="border-b border-[var(--ko-border)] py-12 text-center text-sm text-muted">
              현재 공개된 {universeLabel} 랭킹에 표시할 단지가 없어요.
            </div>
          ) : null}
          {visibleItems.map((item, index) => {
            const bookmarked = bookmarks.includes(item.complexId);
            const referenceWeek = fresh && universeCode === "KOREA_ALL" && item.snapshotDate === boardDate ? getWeeklyReferenceChange(item) : null;
            const comparing = comparisonItems.some((row) => row.complexId === item.complexId);
            return (
              <div
                key={item.complexId}
                data-extra-preview={index >= 3}
                className="ko-table-row grid items-center gap-2 border-b border-[var(--ko-border)] py-[var(--ko-row-padding)] transition hover:bg-surface md:gap-4"
              >
                <span className="font-mono tabular-nums text-sm font-semibold text-ink">
                  {item.rank || "—"}
                </span>
                <div className="min-w-0">
                  <Link href={detailHref(item)} className="block truncate text-sm font-semibold text-ink hover:text-accent">
                    {item.name || "단지명 확인 중"}
                  </Link>
                  <p className="mt-1 truncate text-caption text-muted md:hidden">
                    {locationLabel(item)}
                  </p>
                </div>
                <span className="hidden truncate text-xs text-muted md:block">
                  {locationLabel(item)}
                </span>
                <span className="text-right font-mono tabular-nums text-xs font-semibold text-ink">
                  {marketCapLabel(item)}
                  {item && item.marketCapKrw > 0 && <PriceOrigin row={item} />}
                </span>
                <span
                  className={`hidden text-right font-mono tabular-nums text-xs font-semibold md:block ${movementTone(commonRankDelta(item))}`}
                >
                  {fresh ? formatRankMovement(commonRankDelta(item)) : boardDate}
                </span>
                <button
                  type="button"
                  onClick={() => toggleBookmark(item.complexId, { name: item.name, locationLabel: locationLabel(item) })}
                  aria-label={
                    bookmarked
                      ? `${item.name} 관심목록에서 제거`
                      : `${item.name} 관심목록에 추가`
                  }
                  className={`ko-icon-button text-lg leading-copy transition ${bookmarked ? "text-accent" : "text-muted hover:text-accent"}`}
                  aria-pressed={bookmarked}
                  disabled={!isLoaded}
                >
                  {bookmarked ? "◆" : "◇"}
                </button>
                <button type="button" onClick={() => toggleComparison(item)} aria-label={`${item.name} 비교 ${comparing ? "선택 취소" : "선택"}`} aria-pressed={comparing} className={`ko-icon-button text-control font-semibold ${comparing ? "border border-accent bg-[var(--ko-selected-neutral)] text-ink" : "text-accent"}`}>{comparing ? "✓" : "비교"}</button>
                {fresh && <div className="col-span-full min-h-6 text-caption text-muted">{referenceWeek ? <WeeklyReferenceChange week={referenceWeek} /> : "시총 비교 자료 없음"}</div>}
              </div>
            );
          })}
        </div>
        {state.status === "ready" ? (
          <p className="mt-3 text-caption text-muted">
            랭킹 기준일 {state.metadata.latestBoardDate ?? state.metadata.snapshot_date ?? "확인 중"} · 공표 대상 {publishedCount == null ? "확인 중" : publishedCount.toLocaleString("ko-KR") + "곳 중"} 상위 {visibleItems.length}개
          </p>
        ) : null}
        {state.status === "ready" && fresh && boardDate && tickerItems.length ? <HomeV2MovementTicker key={universeCode + boardDate} items={tickerItems} snapshotDate={boardDate} universeLabel={universeLabel} universeCode={universeCode} /> : null}
      </section>

      {children}

      {fresh ? <HomeV2Insights
        items={items}
        rising={rising}
        falling={falling}
        comparison={state.metadata?.weeklyRankComparison}
        snapshotDate={boardDate}
        status={universeUnavailable ? "unavailable" : state.status}
        universeCode={universeCode}
        universeLabel={state.metadata?.homePreview ? universeLabel + " 상위 10곳" : universeLabel}
      /> : <section id="insights" className="py-4"><Link href="/insights">순위 해설 보기</Link></section>}

      <section
        id="watchlist"
        tabIndex={-1}
        className="order-6 border-t border-[var(--ko-border)] py-7 lg:order-4 lg:border-l lg:pl-8"
      >
        <HomeV2SectionHeading title="관심목록" note={`이 브라우저에만 저장${isLoaded ? ` · ${bookmarks.length}개` : ""}`} />
        {isLoaded && bookmarks.length>0 && <WeeklySummary ids={bookmarks} blocked={storageUnavailable} board={nationalMyHomeStatus==="ready"?nationalMyHomeBoard:null} href={weeklyHref}/>}
        {storageUnavailable ? <p role="status" className="mt-3 text-caption text-muted">브라우저 저장소를 사용할 수 없어 새로고침 후에는 변경 사항이 유지되지 않을 수 있습니다.</p> : null}
        {!isLoaded ? (
          <p className="mt-7 text-sm text-muted">관심목록 확인 중</p>
        ) : bookmarks.length ? (
          <div className="mt-4 max-h-[28rem] overflow-y-auto divide-y divide-slate-200/70">
            {bookmarks.map((id) => {
              const item = watchlistById.get(id);
              const detail = bookmarkDetails[id];
              return (
              <div
                key={id}
                className="flex items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0">
                  {item ? <Link href={detailHref(item)} className="block truncate text-sm font-semibold text-ink hover:text-accent">{item.name}</Link> : <Link href={`/complex/${id}`} className="block truncate text-sm font-semibold text-ink hover:text-accent">{detail?.name || `저장한 단지 ${id}`}</Link>}
                  <p className="mt-1 truncate text-caption text-muted">
                    {item ? locationLabel(item) : detail?.locationLabel || "지역 확인 중"}
                  </p>
                  {!item ? <p className="mt-1 text-caption text-muted">{watchlistPending || state.status === "loading" ? "공개 랭킹 확인 중" : watchlistError ? "공개 랭킹을 불러오지 못했습니다." : "불러온 공개 랭킹에서 확인하지 못했어요."}</p> : null}
                  <button type="button" disabled={primaryComplexId === id} onClick={() => setPrimaryBookmark(id, { name: item?.name || detail?.name || `저장한 단지 ${id}`, locationLabel: item ? locationLabel(item) : detail?.locationLabel || "", universeCode: item?.universeCode || detail?.universeCode })} className="mt-2 inline-flex min-h-10 items-center text-caption font-semibold text-accent underline underline-offset-4 disabled:no-underline">
                    {primaryComplexId === id ? "✓ 내 아파트" : "내 아파트로 지정"}
                  </button>
                </div>
                <span className="shrink-0 font-mono tabular-nums text-xs text-muted">
                  {item ? marketCapLabel(item) : "—"}
                  {item && item.marketCapKrw > 0 && <PriceOrigin row={item} />}
                </span>
                <button type="button" className="ko-icon-button shrink-0 text-accent" aria-label={`${item?.name || detail?.name || id} 관심목록에서 제거`} onClick={() => toggleBookmark(id)}>◆</button>
              </div>
            );})}
            <Link href="/ranking?universe=KOREA_ALL&view=watchlist" className="ko-text-link inline-block py-3 text-control font-semibold text-accent">전체 랭킹에서 관심 단지 확인 ↗</Link>
          </div>
        ) : (
          <div className="mt-4 border-t border-dashed border-[var(--ko-border)] pt-5">
            <p className="text-sm font-medium text-ink">
              아직 저장한 단지가 없습니다.
            </p>
            <p className="ko-copy mt-1 max-w-copy text-sm leading-copy text-muted">
              아파트 시가총액 순위의 ◇를 선택하면 이 브라우저에 저장됩니다.
            </p>
          </div>
        )}
      </section>
      {comparisonOpen ? <ComparisonSheet open items={comparisonItems} publishedItems={items} universeCode={universeCode} onChangeItems={setComparisonItems} onClose={() => setComparisonOpen(false)} onRemoveItem={item => setComparisonItems(previous => previous.filter(row => row !== item))} onClear={() => setComparisonItems([])} /> : null}
    </Fragment>
  );
}
