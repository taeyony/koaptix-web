"use client";

import { PriceOrigin } from "../PriceOrigin";
import { ComplexFactsLink } from "../ComplexFactsLink";
import Link from "next/link";
import { isRegionalQuery, REGION_DIRECTORY, regionDirectoryHref } from "../../../lib/koaptix/jeonnamGwangju";
import { complexDirectoryHref } from "../../../lib/koaptix/regionComplexDirectory";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useObserveEdition, readPublicationStamp, usePublicationRefreshKey } from "../PublicationAutoRefresh";
import { requirePublicationIdentity } from "../../../lib/koaptix/currentness";
import { requireNonRegressingPublication } from "../../../lib/koaptix/publicBoardRefresh";
import { useReleaseState } from "../../../hooks/useReleaseState";
import { rememberHomeSearch, takeHomeSearchVisit, type HomeSearchVisit } from "../../../lib/koaptix/homeSearchVisit";

import type {
  DiscoveryCandidate,
  RankingItem,
} from "../../../lib/koaptix/types";
import type { RegionAliasApiMetadata } from "../../../lib/koaptix/regionAliasV1.types";
import { readCurrentSearchClarificationResult } from "../CommandPalette";
import { DISCOVERY_SEARCH_REQUEST_TIMEOUT_MS } from "../../../lib/koaptix/discoverySearch";
import { formatKrwCompact } from "../../../lib/formatters";
import { DEFAULT_UNIVERSE_CODE, getSearchUniverseRegistry } from "../../../lib/koaptix/universes";
import { publicRankScopeLabel } from "../../../lib/koaptix/comparisonFacts";
import { SearchProgress } from "../SearchProgress";
import { publicComplexName } from "../../../lib/koaptix/rankingPresentation";
import { readBetaSearchResults } from "../../../lib/koaptix/limitedBeta";
import { orderSearchResults, top100Href, type Top100Match } from "../../../lib/koaptix/searchResults";

type HomeV2SearchProps = {
  universeCode: string;
  presentation?: "default" | "landing";
  examples?: { name: string; query?: string; complexId?: string }[];
  inputId?: string;
  label?: string;
  onSelectRankedItem?: (item: RankingItem) => void;
  inlineResults?: boolean;
};

type SearchPayload = RegionAliasApiMetadata & {
  ok?: boolean;
  degraded?: boolean;
  message?: string;
  localItems?: RankingItem[];
  globalItems?: RankingItem[];
  top100Matches?: Top100Match[];
  snapshot_date?: string;
  discoveryCandidates?: DiscoveryCandidate[];
  directoryChoices?: { label: string; query: string }[];
};

type SearchState =
  | { status: "idle"; payload: null; message: null }
  | { status: "loading"; payload: null; message: null }
  | { status: "ready"; payload: SearchPayload; message: string | null }
  | { status: "error"; payload: null; message: string };

const INITIAL_STATE: SearchState = {
  status: "idle",
  payload: null,
  message: null,
};

const salesRegions = getSearchUniverseRegistry().filter(region => region.scope === "MACRO");

// A visitor can start composing before the input has React event handlers.
const compositionScript = `{
  const script = document.currentScript;
  const root = script.parentElement;
  let composing = null;
  const track = event => { composing = event.type === "compositionend" ? null : event.target; };
  const guard = event => {
    if (event.target === composing && event.key === "Enter") event.preventDefault();
  };
  root.addEventListener("compositionstart", track);
  root.addEventListener("compositionend", track);
  root.addEventListener("keydown", guard);
  script.takeComposition = () => {
    root.removeEventListener("compositionstart", track);
    root.removeEventListener("compositionend", track);
    root.removeEventListener("keydown", guard);
    delete script.takeComposition;
    return composing;
  };
}`;

function rankingHref(item: RankingItem): string {
  const params = new URLSearchParams({
    universe: item.universeCode || "KOREA_ALL",
    complexId: item.complexId,
  });
  return `/ranking?${params.toString()}`;
}

export function HomeV2Search({
  universeCode,
  presentation = "default",
  examples = [],
  inputId = "home-v2-search",
  label = "우리 단지 찾기",
  onSelectRankedItem,
  inlineResults = false,
}: HomeV2SearchProps) {
  const isLanding = presentation === "landing";
  const searchFacts = !onSelectRankedItem;
  const observe = useObserveEdition();
  const publicationKey = usePublicationRefreshKey();
  const resultsId = `${inputId}-results`;
  const searchRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const compositionRef = useRef<HTMLScriptElement & { takeComposition?: () => EventTarget | null }>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const returnPosition = useRef<HomeSearchVisit | null>(null);
  const requestVersion = useRef(0);
  const restoreKey = `search:${inputId}:${universeCode}`;
  const [query, setQuery] = useReleaseState(restoreKey, "");
  const [composing, setComposing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [expandedQuery, setExpandedQuery] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [mode, setMode] = useReleaseState<"rank" | "sales">(restoreKey + ":mode", "rank", v => v === "rank" || v === "sales");
  const [salesRegion, setSalesRegion] = useReleaseState<string>(restoreKey + ":region", DEFAULT_UNIVERSE_CODE,
    v => v === DEFAULT_UNIVERSE_CODE || salesRegions.some(region => region.code === v));
  const salesOnly = searchFacts && mode === "sales";
  // The first currentness response establishes the baseline for the search already in flight.
  const [firstPublication, setFirstPublication] = useState(publicationKey);
  if (!firstPublication && publicationKey) setFirstPublication(publicationKey);
  const recentQueries = useRef(new Map<string,{at:number; state: SearchState}>());
  const currentPublication = useRef(publicationKey);
  useLayoutEffect(() => { currentPublication.current = publicationKey; }, [publicationKey]);
  const rankedPublicationKey = salesOnly || !firstPublication || firstPublication === publicationKey ? "" : publicationKey;
  const searchUniverse = salesOnly && universeCode === DEFAULT_UNIVERSE_CODE ? salesRegion : universeCode;
  const regionalSearch = !salesOnly && isRegionalQuery(query);
  const requestQuery = regionalSearch ? "" : query.trim();
  const [state, setState] = useState<SearchState>(INITIAL_STATE);
  const [popupLayout, setPopupLayout] = useState({ above: false, maxHeight: 384, top: 0, bottom: 0 });

  useLayoutEffect(() => {
    const input = inputRef.current;
    const composition = compositionRef.current?.takeComposition?.();
    if (input && composition === input) setComposing(true);
    const saved = location.pathname === "/" ? takeHomeSearchVisit(restoreKey) : null;
    const typed = input && input.value !== input.defaultValue ? input.value : null;
    if (saved) {
      setMode(saved.mode);
      if (salesRegions.some(region => region.code === saved.region)) setSalesRegion(saved.region);
      if (typed === null || typed === saved.query) {
        // Adopt browser state before first paint, alongside the saved mode and query.
        setExpandedQuery(saved.expanded ? saved.query : null);
        returnPosition.current = saved;
        window.scrollTo({ top: saved.pageY, behavior: "instant" });
      }
    }
    // A new edit made before hydration also wins on history traversal.
    if (typed !== null) setQuery(typed);
    else if (saved) setQuery(saved.query);
  }, [restoreKey, setQuery, setMode, setSalesRegion]);

  useEffect(() => {
    if (!returnPosition.current) return;
    const cancel = () => { returnPosition.current = null; };
    const events = ["wheel", "touchstart", "pointerdown", "keydown"];
    for (const name of events) window.addEventListener(name, cancel, { capture: true, passive: true });
    return () => { for (const name of events) window.removeEventListener(name, cancel, true); };
  }, [restoreKey]);

  useLayoutEffect(() => {
    const saved = returnPosition.current;
    if (saved && state.status === "ready" && query === saved.query && resultsRef.current) {
      resultsRef.current.scrollTop = saved.listY;
      window.scrollTo({ top: saved.pageY, behavior: "instant" });
      returnPosition.current = null;
    }
  }, [query, state.status]);

  function rememberResult(event: MouseEvent<HTMLDivElement>) {
    if (location.pathname !== "/" || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || link.origin !== location.origin) return;
    const complexId = /^\/complex\/(\d+)\/facts$/.exec(link.pathname)?.[1] ?? "";
    const token = rememberHomeSearch({ scope: restoreKey, query, mode, region: salesRegion,
      expanded: expandedQuery === query, listY: resultsRef.current?.scrollTop ?? 0, complexId });
    if (complexId && token) {
      const href = new URL(link.href);
      href.searchParams.set("homeVisit", token);
      link.href = href.href;
    }
  }

  function resetResults() {
    requestVersion.current += 1;
    setExpandedQuery(null);
    setDismissed(false);
    setState(query.trim().length >= 2 ? { status: "loading", payload: null, message: null } : INITIAL_STATE);
  }

  function changeQuery(value: string) {
    if (value.trim() === query.trim()) {
      setQuery(value);
      setDismissed(false);
      return;
    }
    setExpandedQuery(null);
    requestVersion.current += 1;
    setQuery(value);
    setDismissed(false);
    setState(value.trim().length >= 2 ? { status: "loading", payload: null, message: null } : INITIAL_STATE);
  }

  useEffect(() => {
    const normalized = requestQuery.trim();
    if (normalized.length < 2 || composing) {
      return;
    }

    const controller = new AbortController();
    const factsController = new AbortController();
    const version = requestVersion.current;
    const isCurrent = () => active && requestVersion.current === version;
    let active = true;
    const debounce = window.setTimeout(() => {
      setState({ status: "loading", payload: null, message: null });
      const timeout = window.setTimeout(() => controller.abort(), DISCOVERY_SEARCH_REQUEST_TIMEOUT_MS);
      const params = new URLSearchParams({
        q: normalized,
        universe_code: searchUniverse,
        limit: "8",
      });
      if (salesOnly) params.set("mode", "sales");
      else if (isLanding) params.set("mode", "autocomplete");
      let allowFacts = searchFacts && !salesOnly;
      const publicationAtDispatch = currentPublication.current;

      const cacheKey = JSON.stringify([params.toString(),publicationAtDispatch,searchFacts]);
      const cached = recentQueries.current.get(cacheKey);
      if (cached && Date.now()-cached.at<30000) {
        window.clearTimeout(timeout);
        setState(cached.state);
        return;
      }
      void fetch(`/api/search?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          if (response.status >= 400 && response.status < 500) allowFacts = false;
          const payload = (await response.json()) as SearchPayload;
          const clarification = readCurrentSearchClarificationResult(response, payload);
          if (clarification) {
            if (isCurrent()) {
              setState({
                status: "ready",
                payload: {
                  ...payload,
                  ...clarification,
                  regionResolution: clarification.regionResolution ?? undefined,
                },
                message: "지역을 확인한 뒤 검색합니다. 원하는 지역을 선택해 주세요.",
              });
            }
            return;
          }
          if (!response.ok || payload.ok !== true || payload.degraded) {
            throw new Error(
              "검색을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
            );
          }
          if (!isCurrent()) return;
          const stamp = salesOnly ? null : readPublicationStamp(payload);
          if (stamp) {
            const floor = currentPublication.current;
            if (floor) {
              try {
                requireNonRegressingPublication(requirePublicationIdentity(payload, "UNIVERSE_SERVICE"), floor);
              } catch (error) {
                if (!publicationAtDispatch && stamp.key !== floor) {
                  // A genuine publication change raced the first search. Fetch its replacement once.
                  setFirstPublication(stamp.key);
                  return;
                }
                throw error;
              }
            } else {
              setFirstPublication(first => first || stamp.key);
            }
          }
          const results = readBetaSearchResults(payload);
          if (isCurrent()) {
            if (stamp) observe(stamp.key);
            const ready: SearchState = {
              status: "ready",
              payload: { ...payload, ...results, message: results.message ?? undefined },
              message: results.message,
            };
            if (!results.message && (stamp || salesOnly) && !controller.signal.aborted) {
              if (recentQueries.current.size >= 24) recentQueries.current.clear();
              recentQueries.current.set(cacheKey,{at:Date.now(),state:ready});
            }
            setState(ready);
          }
        })
        .catch(async (error: unknown) => {
          if (!isCurrent()) return;
          if (allowFacts) {
            const factsTimeout = window.setTimeout(() => factsController.abort(), DISCOVERY_SEARCH_REQUEST_TIMEOUT_MS);
            try {
              const fallback = new URLSearchParams(params);
              fallback.set("mode", "facts_only");
              const response = await fetch(`/api/search?${fallback}`, {cache:"no-store", signal:factsController.signal});
              if (response.ok) {
                const results = readBetaSearchResults(await response.json());
                if (results.discoveryCandidates.length && isCurrent()) {
                  setState({status:"ready", payload:{...results, message:results.message ?? undefined}, message:results.message});
                  return;
                }
              }
            } catch {
              // Keep the ordinary retry action if neither source is available.
            } finally { window.clearTimeout(factsTimeout); }
          }
          if (isCurrent()) {
            setState({
              status: "error",
              payload: null,
              message:
                salesOnly ? "실거래 단지를 불러오지 못했어요. 다시 시도해 주세요." : isLanding ? "검색 미리보기를 불러오지 못했어요. 다시 시도하거나 검색 버튼·엔터로 계속해 보세요." : error instanceof Error && error.name === "AbortError"
                  ? "검색 응답이 지연되고 있습니다. 다시 검색해 주세요."
                  : "검색을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
            });
          }
        })
        .finally(() => window.clearTimeout(timeout));
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(debounce);
      controller.abort();
      factsController.abort();
    };
  }, [observe, requestQuery, searchUniverse, isLanding, composing, retry, rankedPublicationKey, searchFacts, salesOnly]);

  const {top, exactRanked, rankedItems, exactCandidates, remaining} = useMemo(() => {
    const data = state.payload;
    const ranked = [...(data?.localItems ?? []), ...(data?.globalItems ?? [])]
      .filter(item => !onSelectRankedItem || item.universeCode === universeCode);
    return orderSearchResults(query, ranked, searchFacts ? data?.discoveryCandidates ?? [] : [],
      searchFacts && !salesOnly && data?.top100Matches?.length && readPublicationStamp(data)
        ? data.top100Matches : undefined, data?.snapshot_date);
  }, [state, query, onSelectRankedItem, universeCode, searchFacts, salesOnly]);
  const candidates = [...exactCandidates, ...remaining];
  const discoveryItems = expandedQuery === query ? candidates : candidates.slice(0, 3);
  const factsLink = (item: DiscoveryCandidate) =>
    <ComplexFactsLink key={item.discoveryId} id={item.complexId} name={item.displayName} location={item.regionLabel} summary={item} landing={isLanding} />;
  const rankedLink = (item: RankingItem) => {
    const contents = <>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink">
          {publicComplexName(item.name)}
        </span>
        <span className="mt-0.5 block truncate text-caption text-muted">
          {item.locationLabel || "지역 확인 중"}
        </span>
      </span>
      {isLanding ? (
        <span data-search-metrics className="shrink-0 text-right tabular-nums">
          <span className="block text-caption text-muted">추정 시가총액</span>
          <strong className="block text-lg font-bold text-ink">{formatKrwCompact(item.marketCapKrw)}</strong>
          {item.marketCapKrw > 0 && <PriceOrigin row={item} />}
          <span className="block text-control font-semibold text-accent">{publicRankScopeLabel(item.universeCode || "KOREA_ALL")} {item.rank.toLocaleString("ko-KR")}위</span>
          {item.snapshotDate ? <time dateTime={item.snapshotDate} className="block text-caption text-muted">{item.snapshotDate} 기준</time> : null}
        </span>
      ) : (
        <span className="shrink-0 font-mono tabular-nums text-xs text-muted">
          {publicRankScopeLabel(item.universeCode || universeCode)} {item.rank.toLocaleString("ko-KR")}위 · 시총 {formatKrwCompact(item.marketCapKrw)}
          {item.snapshotDate ? <time dateTime={item.snapshotDate} className="block text-caption">{item.snapshotDate} 기준</time> : null}
        </span>
      )}
    </>;
    return onSelectRankedItem ? <button key={item.complexId} type="button" data-result-kind="ranked" aria-label={`${publicComplexName(item.name)} 비교 단지로 선택`}
      onClick={() => { onSelectRankedItem(item); changeQuery(""); setDismissed(true); }}
      className="flex w-full flex-col items-stretch gap-2 border-b border-[var(--ko-border)] py-3 text-left last:border-b-0 hover:text-accent">{contents}</button>
      : <Link key={item.complexId} href={rankingHref(item)} data-result-kind={isLanding ? "ranked" : undefined} className="flex items-center justify-between gap-4 border-b border-[var(--ko-border)] py-3 last:border-b-0 hover:text-accent">{contents}</Link>;
  };
  const showResults = !regionalSearch && !composing && query.trim().length >= 2 && state.status !== "idle" && (!isLanding || !dismissed);
  const clarificationChoices = state.status === "ready" ? state.payload.clarificationChoices ?? [] : [];
  const directoryChoices = state.status === "ready" ? state.payload.directoryChoices ?? [] : [];
  const fullSearchHref = complexDirectoryHref({ universe: searchUniverse, q: query.trim() });

  useEffect(() => {
    if (!showResults) return;
    const viewport = window.visualViewport;
    const updateLayout = () => {
      if (!searchRef.current) return;
      const bounds = searchRef.current.getBoundingClientRect();
      const anchor = isLanding && formRef.current ? formRef.current.getBoundingClientRect() : bounds;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const below = Math.max(0, viewportBottom - anchor.bottom - 20);
      const above = Math.max(0, anchor.top - viewportTop - 20);
      const openAbove = below < 160 && above > below;
      const maxHeight = Math.floor(Math.min(384, openAbove ? above : below));
      const top = anchor.bottom - bounds.top + 8;
      const bottom = bounds.bottom - anchor.top + 8;
      setPopupLayout((previous) =>
        previous.above === openAbove && previous.maxHeight === maxHeight && previous.top === top && previous.bottom === bottom
          ? previous
          : { above: openAbove, maxHeight, top, bottom },
      );
    };
    updateLayout();
    window.addEventListener("resize", updateLayout);
    window.addEventListener("scroll", updateLayout, true);
    viewport?.addEventListener("resize", updateLayout);
    viewport?.addEventListener("scroll", updateLayout);
    return () => {
      window.removeEventListener("resize", updateLayout);
      window.removeEventListener("scroll", updateLayout, true);
      viewport?.removeEventListener("resize", updateLayout);
      viewport?.removeEventListener("scroll", updateLayout);
    };
  }, [showResults, isLanding]);

  useEffect(() => {
    if (!isLanding || !showResults) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !searchRef.current?.contains(event.target)) setDismissed(true);
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [isLanding, showResults]);

  return (
    <div ref={searchRef} data-presentation={isLanding ? "landing" : undefined} className="relative mt-6 max-w-2xl">
      <script ref={compositionRef} dangerouslySetInnerHTML={{ __html: compositionScript }} />
      <label htmlFor={inputId} className="mb-2 block text-control font-semibold text-ink">
        {label}
      </label>
      {searchFacts && <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <div role="group" aria-label="검색 대상" className="inline-flex rounded-lg border border-[var(--ko-border)] bg-surface p-0.5">
          {(["rank", "sales"] as const).map(value => <button key={value} type="button" aria-pressed={value === mode}
            onClick={() => { if (mode !== value) { resetResults(); setMode(value); } }}
            className={`min-h-11 rounded-md px-3 text-control font-semibold ${value === mode ? "bg-[var(--ko-accent-soft)] text-accent" : "text-muted hover:text-ink"}`}>
            {value === "sales" ? "매매 실거래" : "전체 단지"}
          </button>)}
        </div>
        {salesOnly && universeCode === DEFAULT_UNIVERSE_CODE && <select aria-label="실거래 검색 지역" value={salesRegion}
          onChange={event => { resetResults(); setSalesRegion(event.target.value); }}
          className="min-h-11 max-w-full rounded-lg border border-[var(--ko-border)] bg-surface px-2 text-control text-ink">
          {salesRegions.map(region => <option key={region.code} value={region.code}>{region.label}</option>)}
        </select>}
      </div>}
      <form ref={formRef} action={regionalSearch ? REGION_DIRECTORY : (searchFacts ? "/regions/complexes" : "/ranking")} onSubmit={(salesOnly || isLanding) && !regionalSearch ? (event) => {
        if (onSelectRankedItem || salesOnly) { event.preventDefault(); setDismissed(false); }
        if ((inputRef.current?.value ?? query).trim().length < 2) { event.preventDefault(); inputRef.current?.focus(); }
      } : undefined} className="flex items-center gap-2 rounded-xl border border-[var(--ko-border)] bg-surface px-4 py-2 focus-within:border-accent focus-within:ring-1 focus-within:ring-[var(--ko-focus)]">
        {!regionalSearch && <input type="hidden" name="universe" value={universeCode} />}
        <input
          ref={inputRef}
          id={inputId}
          name="q"
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          onCompositionStart={() => setComposing(true)}
          onCompositionUpdate={() => setComposing(true)}
          onCompositionEnd={event => { setComposing(false); changeQuery(event.currentTarget.value); }}
          onFocus={isLanding ? () => setDismissed(false) : undefined}
          minLength={isLanding ? 2 : undefined}
          enterKeyHint={isLanding ? "search" : undefined}
          placeholder="아파트 이름 또는 지역"
          autoComplete="off"
          aria-controls={resultsId}
          aria-busy={state.status === "loading"}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (composing || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault();
            if (event.key === "Escape") {
              if (showResults) event.stopPropagation();
              if (isLanding) setDismissed(true);
              else changeQuery("");
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-muted"
        />
        {query ? <button type="button" aria-label="검색어 지우기" onClick={() => changeQuery("")} className="ko-icon-button text-sm text-muted">×</button> : null}
        <button type="submit" aria-label={salesOnly ? "실거래 단지 검색" : onSelectRankedItem ? `${label} 검색` : "전체 단지 검색"} className="shrink-0 rounded-lg bg-[var(--ko-accent-soft)] px-4 text-control font-semibold text-accent">
          검색
        </button>
      </form>
      {regionalSearch && (!isLanding || !composing) && <a className="ko-text-link mt-2 inline-block" href={regionDirectoryHref(query)}>전남광주통합특별시 공개 단지에서 찾기</a>}
      <p className="mt-2 text-caption leading-copy text-muted">
        {salesOnly ? "‘주월동 한양’처럼 동네와 단지 이름을 함께 입력해 보세요."
          : onSelectRankedItem ? "비교할 단지 이름을 두 글자 이상 입력하세요." : "두 글자 이상 입력하세요."}
      </p>
      {isLanding && !salesOnly && examples.length > 0 ? (
        <div data-search-examples role="group" aria-label="단지명·지역명 검색 예시" className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-caption text-muted">검색 예시</span>
          {examples.map((example) => (
            <button
              key={example.query ?? example.name}
              type="button"
              onClick={() => {
                changeQuery(example.query ?? example.name);
                inputRef.current?.focus();
              }}
              className="rounded-full border border-[var(--ko-border)] px-3 py-2 text-control font-semibold text-ink hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ko-focus)]"
            >
              {example.name}
            </button>
          ))}
        </div>
      ) : null}

      {showResults ? (
        <div
          id={resultsId}
          ref={resultsRef}
          onClickCapture={rememberResult}
          role="region"
          aria-label={onSelectRankedItem ? `${label} 검색 결과` : "검색 결과"}
          aria-live="polite"
          aria-busy={state.status === "loading"}
          style={inlineResults ? undefined : {
            top: popupLayout.above ? "auto" : isLanding ? popupLayout.top : "calc(100% + var(--ko-space-1))",
            bottom: popupLayout.above ? (isLanding ? popupLayout.bottom : "calc(100% + 8px)") : "auto",
            maxHeight: popupLayout.maxHeight,
          }}
          className={`${inlineResults ? "relative mt-3 max-h-80" : "absolute left-0 right-0 z-30"} overflow-y-auto overscroll-contain border border-[var(--ko-border)] bg-surface p-3 shadow-[0_18px_45px_rgba(15,23,42,0.13)]`}
        >
          {state.status === "loading" ? (
            <SearchProgress />
          ) : null}
          {state.status === "error" ? (
            <div className="py-4 text-xs text-down">
              <p role="status">{state.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <button type="button" className="ko-text-link min-h-11 text-control" onClick={() => { requestVersion.current += 1; setState({ status: "loading", payload: null, message: null }); setRetry((value) => value + 1); }}>검색 다시 시도</button>
                {isLanding ? <Link href={fullSearchHref} className="ko-text-link min-h-11 py-2 text-control">전체 단지에서 검색 ↗</Link> : null}
              </div>
            </div>
          ) : null}
          {state.status === "ready" ? (
            <>
              {state.message && !clarificationChoices.length && (top.length > 0 || exactRanked.length > 0 || rankedItems.length > 0 || discoveryItems.length > 0) ? <p role="status" className="py-2 text-caption text-muted">{state.message}</p> : null}
              {top.map(item => (
                <a key={item.complexId} href={top100Href(item.complexId)} data-result-kind="top100" data-complex-id={item.complexId}
                  className="flex min-h-11 items-center justify-between gap-3 border-b border-[var(--ko-border)] py-3 text-left hover:text-accent">
                  <span className="min-w-0 text-sm text-ink">
                    <strong className="block">{item.name}</strong>
                    {item.matchedAlias && <span className="block text-caption text-muted">검색명 · {item.matchedAlias}</span>}
                    <span className="block text-caption text-muted">{item.location}</span>
                  </span>
                  <span className="shrink-0 text-right text-control">
                    <strong className="block text-accent">전국 추정 포함 {item.rank}위</strong>
                    <span className="block">{item.officialRank == null ? "공식 순위 없음" : "공식 " + item.officialRank + "위"}</span>
                    <time className="block text-caption text-muted" dateTime={item.asOf}>{item.asOf} 기준</time>
                  </span>
                </a>
              ))}
              {exactRanked.map(rankedLink)}
              {discoveryItems.slice(0, exactCandidates.length).map(factsLink)}
              {rankedItems.map(rankedLink)}
              {clarificationChoices.length ? <p className="ko-copy py-2 text-sm text-muted">{state.message}</p> : null}
              {directoryChoices.length > 0 && <div role="group" aria-label="검색할 동네 선택" className="flex flex-wrap gap-2">
                <p className="w-full text-sm text-muted">{state.message}</p>
                {directoryChoices.map(choice => <button key={choice.label} type="button" className="min-h-11 rounded-lg border border-[var(--ko-border)] px-3 text-control text-accent"
                  onClick={() => changeQuery(choice.query)}>{choice.label}</button>)}
              </div>}
              {clarificationChoices.map((choice) => choice.compatibility === "INCOMPATIBLE"
                ? <Link key={choice.canonicalRegionCode} href={`/ranking?${new URLSearchParams({ universe: "KOREA_ALL", q: choice.replacementQuery })}`} className="block border-b border-[var(--ko-border)] py-3 text-xs text-accent">전국에서 {choice.qualifiedNameKo} 검색 ↗</Link>
                : <button key={choice.canonicalRegionCode} type="button" onClick={() => changeQuery(choice.replacementQuery)} className="block w-full border-b border-[var(--ko-border)] py-3 text-left text-xs text-ink hover:text-accent">{choice.qualifiedNameKo}</button>)}
              {discoveryItems.slice(exactCandidates.length).map(factsLink)}
              {candidates.length > discoveryItems.length && (
                <button type="button" className="ko-text-link min-h-11" onClick={() => setExpandedQuery(query)}>
                  단지 {candidates.length - discoveryItems.length}곳 더 보기
                </button>
              )}
              {!top.length && !exactRanked.length && !rankedItems.length && !discoveryItems.length && !clarificationChoices.length && !directoryChoices.length ? (
                <p data-search-empty={isLanding ? true : undefined} className="py-4 text-xs text-muted">
                  {state.message || (salesOnly ? "이 검색어로 확인된 실거래 단지를 찾지 못했어요. 단지명만 입력하거나 검색 지역을 좁혀 보세요." : onSelectRankedItem ? "선택한 지역의 공개 순위에서 찾지 못했어요. 비교 지역이나 검색어를 바꿔 보세요." : isLanding
                    ? "일치하는 공개 결과를 아직 찾지 못했어요. 단지명과 지역 이름을 함께 입력해 보세요."
                    : "현재 검색 범위에서 찾지 못했어요. 지역을 선택하거나 지역명과 단지명을 함께 입력해 보세요.")}
                </p>
              ) : null}
              <Link href={fullSearchHref} className="ko-text-link mt-3 block text-sm font-semibold text-accent">전체 단지에서 검색 이어보기 ↗</Link>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
