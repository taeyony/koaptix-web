"use client";
import { nationalBoardMinimum } from "../../lib/koaptix/publicBoardRefresh";
import { useRankingClock } from "../../hooks/useRankingClock";
import { currentRankingWeek } from "../../lib/koaptix/weeklyFreshness";
import { useReleaseState } from "../../hooks/useReleaseState";

import { ComplexFactsLink } from "./ComplexFactsLink";
import { DirectoryModeNav } from "../DirectoryModeNav";
import Link from "next/link";
import { startTransition, useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useSearchParams, usePathname, useRouter } from "next/navigation";
import { RankingCard } from "./RankingCard";
import { DISCOVERY_SEARCH_REQUEST_TIMEOUT_MS, SEARCH_NAME_LOOKUP_INCOMPLETE, SEARCH_PARTIAL_RESULTS_MESSAGE } from "../../lib/koaptix/discoverySearch";
import { matchesComplexNameQuery } from "../../lib/koaptix/nameSearch";
import { SearchProgress } from "./SearchProgress";
import type {
  DiscoveryCandidate,
  RankingItem,
  ComplexDetail,
  WeeklyRankComparisonMetadata,
} from "../../lib/koaptix/types";
import type {
  RegionAliasApiMetadata,
  RegionClarificationChoice,
  RegionResolutionResult,
} from "../../lib/koaptix/regionAliasV1.types";
import type { UniverseOption } from "../../lib/koaptix/universes";
import { useBookmarks } from "../../hooks/useBookmarks";
import ComparisonSheet from "./ComparisonSheet";
import RankingDataDates, { publicationForBoard } from "./RankingDataDates";
import { getComparisonFacts, getComparisonStartPath } from "../../lib/koaptix/comparisonFacts";
import { useInitialReadPending, usePublicationRefreshKey } from "./PublicationAutoRefresh";
import { parseRankingSort, sortRankingItems, type RankingSort } from "../../lib/koaptix/rankingPresentation";
import { commonRankMovement as normalizeRankMovement, verifiedWeeklyRank } from "../../lib/koaptix/weeklyRankComparison";
import { parseComparisonIds, isComparisonDate } from "../../lib/koaptix/complexShare";
import { matchesPublishedNameAndPlace, matchesStructuredDistrict, parseDistrictIdentity, resolveSidoFromUniverseCode } from "../../lib/koaptix/districtIdentity";
import { readRefreshableRanking, requireNonRegressingPublication } from "../../lib/koaptix/publicBoardRefresh";
import { requireUniformUniverseServicePublication, type KoaptixPublicationSelectionIdentity } from "../../lib/koaptix/currentness";
export { parseDistrictIdentity, resolveSidoFromUniverseCode } from "../../lib/koaptix/districtIdentity";
import { ComplexDetailSheet } from "./ComplexDetailSheet";
import UniverseSelector from "./UniverseSelector";
import { isRegionalBoard, isRegionalQuery, regionDirectoryHref } from "../../lib/koaptix/jeonnamGwangju";
import { complexDirectoryHref, INTEGRATED_DIRECTORY_SCOPE, publishedDirectoryHref } from "../../lib/koaptix/regionComplexDirectory";
import {
  BetaDisclosure,
  LAUNCH_COPY,
} from "./BetaDisclosure";
import {
  DEFAULT_UNIVERSE_CODE,
  getUniverseLabel,
  resolveUniverseRequest,
  RANKING_UNIVERSE_OPTIONS,
} from "../../lib/koaptix/universes";

interface RankingBoardClientProps {
  items: RankingItem[];
  initialUniverseCode?: string;
  boardError?: string | null;
  initialLatestBoardDate?: string | null;
  initialPublishedAt?: string | null;

  title?: string;
  apiBasePath?: string;
  universeOptions?: UniverseOption[];
  boardLimit?: number;
  emptyMessage?: string;

  enableTierFilters?: boolean;
  useInternalScroll?: boolean;
  presentation?: "default" | "home-flagship" | "weekly-movement-full-board";
}

type UniverseCodeValue = string;

type RankingsApiResponse = {
  weeklyRankComparison?: WeeklyRankComparisonMetadata;
  ok?: boolean;
  universeCode?: string;
  requestedUniverseCode?: string;
  renderedUniverseCode?: string;
  requestedLimit?: number;
  renderedLimit?: number;
  resultCount?: number;
  source?: string;
  cacheState?: string;
  fallbackMode?: string;
  fallbackUsed?: boolean;
  degraded?: boolean;
  latestBoardDate?: string | null;
  snapshot_date?: string | null;
  published_at?: string | null;
  reason?: string | null;
  count?: number;
  items?: RankingItem[];
  message?: string;
};

type DiscoverySearchApiResponse = RegionAliasApiMetadata & {
  ok?: boolean;
  partial?: boolean;
  degraded?: boolean;
  localItems?: RankingItem[];
  globalItems?: RankingItem[];
  discoveryCandidates?: DiscoveryCandidate[];
  directoryCandidates?: DiscoveryCandidate[];
  directoryChoices?: { label: string; query: string }[];
  directoryHasMore?: boolean;
  source?: string;
  renderedUniverseCode?: string;
  message?: string;
};

type DiscoverySearchPayload = {
  completeDirectory: boolean;
  rankedMatchIds: string[];
  choices: { label: string; query: string }[];
  hasMore: boolean;
  globalItems: RankingItem[];
  discoveryCandidates: DiscoveryCandidate[];
  regionResolution: RegionResolutionResult | null;
  clarificationChoices: RegionClarificationChoice[];
  warnings: string[];
};

type DiscoverySearchOutcome = {
  key: string;
  // A complete directory response contains no published rank or valuation.
  publication: string | null;
  result: DiscoverySearchPayload | null;
  error?: string;
};

type RankingBoardDeliveryMeta = {
  requestedUniverseCode: string;
  renderedUniverseCode: string;
  requestedLimit: number | null;
  renderedLimit: number | null;
  resultCount: number | null;
  source: string;
  cacheState: string;
  fallbackMode: string;
  fallbackUsed: boolean;
  degraded: boolean;
  latestBoardDate: string | null;
  hasMore?: boolean;
  publishedAt?: string | null;
  reason: string | null;
};

type RankingBoardPayload = {
  items: RankingItem[];
  delivery: RankingBoardDeliveryMeta;
  publication?: KoaptixPublicationSelectionIdentity;
};

type BoardRequestStatus =
  | "pending"
  | "fulfilled"
  | "aborted"
  | "rejected";

type InflightBoardRequest = {
  promise: Promise<RankingBoardPayload>;
  ownerSignal: AbortSignal;
  status: BoardRequestStatus;
};

type TierFilterKey = "ALL" | "S" | "A" | "B" | "C" | "D";
type MovementFilterKey = "ALL" | "UP" | "DOWN" | "NEW";

const TIER_FILTER_OPTIONS: Array<{
  key: TierFilterKey;
  label: string;
}> = [
    { key: "ALL", label: "전체" },
    { key: "S", label: "1~10위" },
    { key: "A", label: "11~50위" },
    { key: "B", label: "51~100위" },
    { key: "C", label: "101~300위" },
    { key: "D", label: "301~1,000위" },
  ];

const MOVEMENT_FILTER_OPTIONS: Array<{
  key: MovementFilterKey;
  label: string;
}> = [
  { key: "ALL", label: "전체" },
  { key: "UP", label: "순위 ▲" },
  { key: "DOWN", label: "순위 ▼" },
  { key: "NEW", label: "새로 진입" },
];

function parseTierFilter(value?: string | null): TierFilterKey {
  if (
    value === "S" ||
    value === "A" ||
    value === "B" ||
    value === "C" ||
    value === "D"
  ) {
    return value;
  }

  return "ALL";
}

function parseMovementFilter(value?: string | null): MovementFilterKey {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "up") return "UP";
  if (normalized === "down") return "DOWN";
  if (normalized === "new") return "NEW";
  return "ALL";
}

function formatSnapshotDate(value: string | null): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function getRankValue(item: RankingItem): number | null {
  const value = item.rank_all ?? item.rank ?? null;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function matchesTierFilter(
  item: RankingItem,
  selectedTierFilter: TierFilterKey,
): boolean {
  if (selectedTierFilter === "ALL") return true;

  const rank = getRankValue(item);
  if (rank == null) return false;

  if (selectedTierFilter === "S") return rank >= 1 && rank <= 10;
  if (selectedTierFilter === "A") return rank >= 11 && rank <= 50;
  if (selectedTierFilter === "B") return rank >= 51 && rank <= 100;
  if (selectedTierFilter === "C") return rank >= 101 && rank <= 300;
  if (selectedTierFilter === "D") return rank >= 301 && rank <= 1000;

  return true;
}

function isAbortError(error: unknown) {
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }

  if (error instanceof Error) {
    return (
      error.name === "AbortError" ||
      error.message.toLowerCase().includes("aborted")
    );
  }

  return false;
}

function toFiniteNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function buildLocalRankingPayload(
  items: RankingItem[],
  universeCode: string,
  requestedLimit: number,
  delivery?: Partial<RankingBoardDeliveryMeta>,
): RankingBoardPayload {
  return {
    items,
    delivery: {
      requestedUniverseCode:
        delivery?.requestedUniverseCode ?? universeCode,
      renderedUniverseCode: delivery?.renderedUniverseCode ?? universeCode,
      requestedLimit:
        delivery?.requestedLimit ?? requestedLimit,
      renderedLimit:
        delivery?.renderedLimit ?? items.length,
      resultCount: delivery?.resultCount ?? items.length,
      source: delivery?.source ?? "client_state",
      cacheState: delivery?.cacheState ?? "client_state",
      fallbackMode: delivery?.fallbackMode ?? "none",
      fallbackUsed: delivery?.fallbackUsed ?? false,
      degraded: delivery?.degraded ?? false,
      latestBoardDate: delivery?.latestBoardDate ?? null,
      publishedAt: publicationForBoard(universeCode, delivery?.latestBoardDate ?? null, {
        renderedUniverseCode: delivery?.renderedUniverseCode ?? universeCode,
        published_at: delivery?.publishedAt,
      }, items[0]),
      reason: delivery?.reason ?? null,
    },
  };
}

function buildRankingPayload(
  json: RankingsApiResponse,
  expectedUniverseCode: string,
  requestedLimit: number,
): RankingBoardPayload {
  const items = (json.items ?? []).map(item => verifiedWeeklyRank(item, json.weeklyRankComparison));
  const requestedUniverseCode =
    json.requestedUniverseCode ?? expectedUniverseCode;
  const renderedUniverseCode =
    json.renderedUniverseCode ?? json.universeCode ?? requestedUniverseCode;
  const resultCount =
    toFiniteNumberOrNull(json.resultCount) ??
    toFiniteNumberOrNull(json.count) ??
    items.length;
  const fallbackMode = json.fallbackMode ?? "unknown";
  const fallbackUsed =
    typeof json.fallbackUsed === "boolean"
      ? json.fallbackUsed
      : fallbackMode !== "none" && fallbackMode !== "unknown";
  const degraded =
    typeof json.degraded === "boolean" ? json.degraded : fallbackUsed;
  const latestBoardDate = json.latestBoardDate ?? null;

  return {
    items,
    delivery: {
      requestedUniverseCode,
      renderedUniverseCode,
      requestedLimit:
        toFiniteNumberOrNull(json.requestedLimit) ?? requestedLimit,
      renderedLimit:
        toFiniteNumberOrNull(json.renderedLimit) ??
        toFiniteNumberOrNull(json.count) ??
        items.length,
      resultCount,
      hasMore: (json as RankingsApiResponse & {hasMore?: boolean}).hasMore === true,
      source: json.source ?? "unknown",
      cacheState: json.cacheState ?? "unknown",
      fallbackMode,
      fallbackUsed,
      degraded,
      latestBoardDate: latestBoardDate ?? json.snapshot_date ?? null,
      publishedAt: publicationForBoard(renderedUniverseCode, latestBoardDate ?? json.snapshot_date ?? null, json, items[0]),
      reason: json.reason ?? json.message ?? null,
    },
  };
}

const COMPLEX_DETAIL_API = (id: string, universe: string, snapshotDate: string | null) =>
  `/api/complex-detail?${new URLSearchParams({ complexId: id, universe_code: universe,
    ...(snapshotDate ? { snapshot_date: snapshotDate } : {}) })}`;

const KOREA_ALL_HOME_BOARD_LIMIT = 12;
const RANKING_DISCOVERY_SEARCH_LIMIT = 8;
const RANKING_DISCOVERY_SEARCH_MIN_QUERY_LENGTH = 2;
const RANKING_DISCOVERY_SEARCH_DEBOUNCE_MS = 250;

// The DOM exposes the text before hydration, but an unfinished IME composition
// is observable only via events. Capture that state until React takes over.
const initialCompositionScript = `{
  const script = document.currentScript;
  const board = script.parentElement;
  let composing = null;
  const remember = event => { composing = event.type === "compositionstart" ? event.target : null; };
  board.addEventListener("compositionstart", remember);
  board.addEventListener("compositionend", remember);
  script.takeComposingInput = () => {
    board.removeEventListener("compositionstart", remember);
    board.removeEventListener("compositionend", remember);
    delete script.takeComposingInput;
    return composing;
  };
}`;

function discoverySearchUrl(query: string, universe: string, district: string, localOnly = false) {
  const params = new URLSearchParams({ q: query, universe_code: universe,
    mode: localOnly ? "board_facts" : "board", limit: String(RANKING_DISCOVERY_SEARCH_LIMIT) });
  if (district) params.set("district", district);
  return "/api/search?" + params.toString();
}

function getHomeBoardRequestLimit(
  apiBasePath: string,
  universeCode: string,
  requestedLimit: number,
) {
  if (apiBasePath === "/api/rankings" && universeCode === DEFAULT_UNIVERSE_CODE) {
    return Math.min(requestedLimit, KOREA_ALL_HOME_BOARD_LIMIT);
  }

  return requestedLimit;
}

const RANKINGS_API = (
  apiBasePath: string,
  universeCode: string,
  limit: number,
) =>
  // Canonical contract: both tactical (/api/rankings) and TOP1000
  // (/api/ranking) use universe_code in API requests.
  `${apiBasePath}?universe_code=${encodeURIComponent(universeCode)}&limit=${limit}${apiBasePath === "/api/ranking" ? "&comparison=common" : ""}`;

function resolveBoardUniverseCode(input?: string | null) {
  return resolveUniverseRequest(input).requestedUniverseCode;
}


function hasValidClarificationChoices(
  value: unknown,
): value is RegionClarificationChoice[] {
  return (
    Array.isArray(value) &&
    value.every(
      (choice) =>
        choice !== null &&
        typeof choice === "object" &&
        "canonicalRegionCode" in choice &&
        "qualifiedNameKo" in choice &&
        "regionLevel" in choice &&
        "replacementQuery" in choice &&
        "compatibility" in choice &&
        typeof choice.canonicalRegionCode === "string" &&
        typeof choice.qualifiedNameKo === "string" &&
        typeof choice.regionLevel === "string" &&
        typeof choice.replacementQuery === "string" &&
        (choice.compatibility === "COMPATIBLE" ||
          choice.compatibility === "INCOMPATIBLE" ||
          choice.compatibility === "UNKNOWN"),
    )
  );
}

async function readDiscoveryCandidates(
  input: string,
  signal: AbortSignal,
  universeCode: string,
): Promise<DiscoverySearchPayload> {
  const response = await fetch(input, {
    method: "GET",
    cache: "no-store",
    signal,
  });

  const json = (await response.json()) as DiscoverySearchApiResponse;

  const isValidClarificationConflict =
    response.status === 409 &&
    (json.regionResolution?.state === "AMBIGUOUS" ||
      json.regionResolution?.state === "UNIVERSE_CONFLICT") &&
    hasValidClarificationChoices(json.clarificationChoices);

  if ((json.renderedUniverseCode && json.renderedUniverseCode !== universeCode) || json.degraded ||
      (!isValidClarificationConflict && (!response.ok || json.ok !== true ||
        !Array.isArray(json.localItems) || !Array.isArray(json.globalItems) || !Array.isArray(json.discoveryCandidates)))) {
    throw new Error(
      "검색을 불러오지 못했어요. 단지가 없다는 뜻은 아니에요. 잠시 후 다시 검색해 주세요.",
    );
  }

  const verified = (json.source === "verified_facts_directory" ? json.discoveryCandidates : json.directoryCandidates) ?? [];
  const candidates = new Map<string, DiscoveryCandidate>();
  for (const candidate of [...verified, ...(json.discoveryCandidates ?? [])]) {
    if (candidate.discoveryStatus === "OBSERVATION_READY" && !candidates.has(candidate.complexId)) candidates.set(candidate.complexId, candidate);
  }
  return {
    completeDirectory: json.source === "verified_facts_directory" && json.partial === false &&
      json.localItems?.length === 0 && json.globalItems?.length === 0 && !json.warnings?.length,
    rankedMatchIds: [...(json.localItems ?? []).filter(item => item.universeCode === universeCode).map(item => item.complexId), ...verified.map(item => item.complexId)],
    globalItems: (json.globalItems ?? []).filter(item => item.universeCode && item.universeCode !== universeCode),
    discoveryCandidates: [...candidates.values()],
    choices: json.directoryChoices ?? [],
    hasMore: json.directoryHasMore === true,
    regionResolution: json.regionResolution ?? null,
    clarificationChoices: json.clarificationChoices ?? [],
    warnings: json.warnings ?? [],
  };
}

async function readRankingPayload(
  input: string,
  signal: AbortSignal,
  expectedUniverseCode: string,
  requestedLimit: number,
  strictUniverseIdentity: boolean,
  minimumPublicationKey: string,
  previousPublication?: KoaptixPublicationSelectionIdentity,
): Promise<RankingBoardPayload> {
  const response = await fetch(input, {
    method: "GET",
    cache: "no-store",
    signal,
  });

  const json = (await response.json()) as RankingsApiResponse;
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");

  if (!response.ok || json.ok === false) {
    throw new Error(
      json.message ?? `Request failed: ${response.status} ${input}`,
    );
  }
  const publication = strictUniverseIdentity
    ? readRefreshableRanking(json, expectedUniverseCode, requestedLimit, minimumPublicationKey, previousPublication)
    : undefined;

  const payload = buildRankingPayload(
    json,
    expectedUniverseCode,
    requestedLimit,
  );

  if (
    strictUniverseIdentity &&
    (payload.delivery.requestedUniverseCode !== expectedUniverseCode ||
      payload.delivery.renderedUniverseCode !== expectedUniverseCode)
  ) {
    throw new Error(
      `Ranking universe mismatch: requested ${expectedUniverseCode}, api-requested ${payload.delivery.requestedUniverseCode}, rendered ${payload.delivery.renderedUniverseCode}`,
    );
  }

  return { ...payload, publication };
}

export function RankingBoardClient({
  items,
  initialUniverseCode = DEFAULT_UNIVERSE_CODE,
  boardError,
  initialLatestBoardDate = null,
  initialPublishedAt = null,

  title = "KOAPTIX 500",
  apiBasePath = "/api/rankings",
  universeOptions = RANKING_UNIVERSE_OPTIONS,
  boardLimit = 20,
  emptyMessage = "데이터가 없습니다.",
  enableTierFilters = false,
  useInternalScroll = true,
  presentation = "default",
}: RankingBoardClientProps) {
  const pathname = usePathname();
  const observedPublication = usePublicationRefreshKey();
  const pendingEdition = useInitialReadPending();
  const router = useRouter();
  const rankingClock = useRankingClock();
  const searchParams = useSearchParams();

  const initialDistrictQuery = searchParams?.get("district") ?? "";
  const initialSelectedComplexId = searchParams?.get("complexId") ?? null;
  const initialSearchQuery = searchParams?.get("q") ?? "";
  const initialSelectedTierFilter = parseTierFilter(searchParams?.get("tier"));
  const initialMovementFilter = parseMovementFilter(
    searchParams?.get("movement"),
  );
  const isWeeklyMovementFullBoard =
    presentation === "weekly-movement-full-board";
  const explicitPublished = isWeeklyMovementFullBoard && searchParams?.get("view") === "published";
  const isHomeFlagship = presentation === "home-flagship";

  const urlUniverseCode = resolveBoardUniverseCode(
    searchParams?.get("universe") ?? initialUniverseCode,
  );

  const syncRankingUrlState =
    apiBasePath === "/api/ranking" || enableTierFilters;
  const initialBoardRequestLimit = getHomeBoardRequestLimit(
    apiBasePath,
    urlUniverseCode,
    boardLimit,
  );

  const [boardUniverseCode, setBoardUniverseCode] =
    useState<UniverseCodeValue>(urlUniverseCode);
  const publicationKey = observedPublication || (boardUniverseCode === "KOREA_ALL" ? nationalBoardMinimum : "");
  const [boardItems, setBoardItems] = useState<RankingItem[]>(items);
  const [boardDeliveryMeta, setBoardDeliveryMeta] =
    useState<RankingBoardDeliveryMeta>(
      () =>
        buildLocalRankingPayload(items, urlUniverseCode, initialBoardRequestLimit, {
          source: items.length > 0 ? "server_seed" : "client_pending",
          cacheState: items.length > 0 ? "server_seed" : "miss",
          fallbackMode: boardError ? "server_seed_degraded" : "none",
          latestBoardDate: urlUniverseCode === initialUniverseCode ? initialLatestBoardDate : null,
          publishedAt: urlUniverseCode === initialUniverseCode ? initialPublishedAt : null,
        }).delivery,
    );
  const [liveBoardError, setLiveBoardError] = useState<string | null>(
    boardError ?? null,
  );
  const [isBoardLoading, setIsBoardLoading] = useState(false);
  const [staleBoardUniverseCode, setStaleBoardUniverseCode] =
    useState<string | null>(null);

  const [districtQueryLocal, setDistrictQueryLocal] =
    useState<string>(initialDistrictQuery);
  const [selectedComplexId, setSelectedComplexId] = useState<string | null>(
    initialSelectedComplexId,
  );

  const [searchQuery, setSearchQuery] = useReleaseState("ranking:" + presentation + ":query", syncRankingUrlState ? initialSearchQuery : "");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const compositionScriptRef = useRef<HTMLScriptElement & {takeComposingInput?: () => EventTarget | null}>(null);
  const [composingSearch, setComposingSearch] = useState(false);
  const discoveryScopeKey = JSON.stringify([boardUniverseCode, districtQueryLocal, searchQuery.trim().toLowerCase()]);
  const regionalSearchLink = isRegionalQuery(searchQuery) ? <a href={regionDirectoryHref(searchQuery)} className="ko-text-link inline-flex min-h-10 items-center">전남광주통합특별시 공개 단지에서 찾기</a> : null;
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [searchOutcome, setSearchOutcome] = useState<DiscoverySearchOutcome | null>(null);
  const scopedOutcome = !composingSearch && searchOutcome?.key === discoveryScopeKey ? searchOutcome : null;
  const staleSearch = Boolean(scopedOutcome && scopedOutcome.publication !== null && scopedOutcome.publication !== publicationKey);
  const activeOutcome = staleSearch ? null : scopedOutcome;
  const activeSearch = activeOutcome?.result;
  const hasCurrentDiscoveryResponse = Boolean(activeSearch);
  const currentDiscoverySearchError = activeOutcome?.error;
  const needsSecondCharacter = searchQuery.trim().length === 1;
  const isDiscoverySearchPending = !composingSearch && searchQuery.trim().length >= RANKING_DISCOVERY_SEARCH_MIN_QUERY_LENGTH && !activeOutcome;
  const searchRegionResolution = activeSearch?.regionResolution;
  const searchClarificationChoices = activeSearch?.clarificationChoices ?? [];
  const searchRegionWarnings = activeSearch?.warnings ?? [];
  const [selectedTierFilter, setSelectedTierFilter] =
    useState<TierFilterKey>(initialSelectedTierFilter);
  const [selectedMovementFilter, setSelectedMovementFilter] =
    useState<MovementFilterKey>(
      isWeeklyMovementFullBoard ? initialMovementFilter : "ALL",
    );

  const { bookmarks, toggleBookmark, isLoaded } = useBookmarks();
  const [showBookmarksOnly, setShowBookmarksOnly] = useState(searchParams?.get("view") === "watchlist");

  const [comparisonItems, setComparisonItems] = useState<RankingItem[]>([]);
  const [rankingSort, setRankingSort] = useState<RankingSort>(() => parseRankingSort(searchParams?.get("sort")));
  const [listPage, setListPage] = useReleaseState("ranking:" + presentation + ":page", { key: "", count: 50 },
    v => !!v && typeof v === "object" && "key" in v && typeof v.key === "string" &&
      "count" in v && typeof v.count === "number" && Number.isSafeInteger(v.count) && v.count >= 50);
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const comparisonRestoreRef = useRef("");
  const [comparisonLinkError, setComparisonLinkError] = useState<{ key: string; message: string } | null>(null);
  const requestedComparison = searchParams?.get("compare") ?? "";
  const requestedComparisonSeed = searchParams?.get("compareWith") ?? "";
  const requestedComparisonDate = searchParams?.get("comparisonDate") ?? null;
  const requestedComparisonEvent = searchParams?.get("comparisonEvent") ?? null;
  const comparisonRequestKey = `${boardUniverseCode}:${requestedComparison}:${requestedComparisonSeed}:${requestedComparisonDate}:${requestedComparisonEvent}:${publicationKey}`;

  const windowed = isWeeklyMovementFullBoard && !searchQuery.trim() && !districtQueryLocal &&
    selectedMovementFilter === "ALL" && selectedTierFilter === "ALL" && !showBookmarksOnly &&
    rankingSort === "rank" && !requestedComparison && !requestedComparisonSeed && !selectedComplexId;
  const activePageKey = JSON.stringify([boardUniverseCode, boardDeliveryMeta.latestBoardDate, selectedMovementFilter,
    selectedTierFilter, districtQueryLocal, searchQuery, rankingSort, showBookmarksOnly]);
  const activeLimit = windowed ? Math.min(boardLimit, listPage.key === activePageKey ? listPage.count : 50) : boardLimit;
  const [complexDetail, setComplexDetail] = useState<ComplexDetail | null>(
    null,
  );
  const [isComplexDetailLoading, setIsComplexDetailLoading] = useState(false);
  const [complexDetailError, setComplexDetailError] = useState<string | null>(
    null,
  );

  const initialItemsRef = useRef(items);
  const initialBoardErrorRef = useRef(boardError ?? null);
  const initialDatesRef = useRef({ universe: initialUniverseCode, latestBoardDate: initialLatestBoardDate, publishedAt: initialPublishedAt });
  const initializedFromServerRef = useRef(false);
  const acceptedBoardPublicationsRef = useRef<Record<string, KoaptixPublicationSelectionIdentity>>({});
  const boardCacheRef = useRef<Partial<Record<string, RankingBoardPayload>>>(
    {},
  );
  const inflightBoardRef = useRef<
    Partial<Record<string, InflightBoardRequest>>
  >({});
  const discoverySearchCacheRef = useRef<Record<string, DiscoverySearchOutcome>>({});
  const latestPublicationRef = useRef(publicationKey);

  useLayoutEffect(() => {
    latestPublicationRef.current = publicationKey;
  }, [publicationKey]);

  useLayoutEffect(() => {
    // The server-rendered input can receive edits before React attaches its handlers.
    const input = searchInputRef.current;
    const composing = compositionScriptRef.current?.takeComposingInput?.();
    if (input && composing === input) setComposingSearch(true);
    if (input && input.value !== input.defaultValue) setSearchQuery(input.value);
  }, []);

  const getBoardCacheKey = useCallback(
    (universeCode: UniverseCodeValue) => {
      const requestLimit = getHomeBoardRequestLimit(
        apiBasePath,
        universeCode,
        activeLimit,
      );

      return `${apiBasePath}::${requestLimit}::${universeCode}::${publicationKey}`;
    },
    [apiBasePath, activeLimit, publicationKey],
  );

  const syncLocalStateFromUrl = useCallback(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);

    setBoardUniverseCode(
      resolveBoardUniverseCode(params.get("universe") ?? initialUniverseCode),
    );
    setDistrictQueryLocal(params.get("district") ?? "");
    setSelectedComplexId(params.get("complexId"));
    setShowBookmarksOnly(params.get("view") === "watchlist");

    if (syncRankingUrlState) {
      setSearchQuery(params.get("q") ?? "");
      setSelectedTierFilter(parseTierFilter(params.get("tier")));
      setSelectedMovementFilter(
        isWeeklyMovementFullBoard
          ? parseMovementFilter(params.get("movement"))
          : "ALL",
      );
    } else {
      setSearchQuery("");
      setSelectedTierFilter("ALL");
      setSelectedMovementFilter("ALL");
    }
  }, [
    initialUniverseCode,
    isWeeklyMovementFullBoard,
    syncRankingUrlState,
  ]);

  useEffect(() => {
    const onPopState = () => {
      syncLocalStateFromUrl();
    };

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [syncLocalStateFromUrl]);

  const replaceUrlParams = useCallback(
    (
      updater: (params: URLSearchParams) => void,
      mode: "replace" | "push" = "replace",
      syncServerRoute = false,
    ) => {
      if (typeof window === "undefined") return;

      const params = new URLSearchParams(window.location.search);
      updater(params);

      const nextQuery = params.toString();
      const nextUrl = nextQuery ? `${pathname}?${nextQuery}` : pathname;
      const currentUrl = `${window.location.pathname}${window.location.search}`;

      if (nextUrl === currentUrl) {
        return;
      }

      if (syncServerRoute) {
        if (mode === "push") {
          router.push(nextUrl, { scroll: false });
        } else {
          router.replace(nextUrl, { scroll: false });
        }

        return;
      }

      if (mode === "push") {
        window.history.pushState(null, "", nextUrl);
      } else {
        window.history.replaceState(null, "", nextUrl);
      }

      window.dispatchEvent(new PopStateEvent("popstate"));
    },
    [pathname, router],
  );

  useEffect(() => {
    if (!syncRankingUrlState) return;

    replaceUrlParams((params) => {
      if (searchQuery.trim()) {
        params.set("q", searchQuery);
      } else {
        params.delete("q");
      }

      if (selectedTierFilter !== "ALL") {
        params.set("tier", selectedTierFilter);
      } else {
        params.delete("tier");
      }

      if (isWeeklyMovementFullBoard && selectedMovementFilter !== "ALL") {
        params.set("movement", selectedMovementFilter.toLowerCase());
      } else {
        params.delete("movement");
      }
      if (rankingSort !== "rank") params.set("sort", rankingSort);
      else params.delete("sort");
    }, "replace");
  }, [
    isWeeklyMovementFullBoard,
    searchQuery,
    selectedMovementFilter,
    selectedTierFilter,
    rankingSort,
    syncRankingUrlState,
    replaceUrlParams,
  ]);

  function retrySearch() {
    delete discoverySearchCacheRef.current[discoveryScopeKey];
    setSearchOutcome(null);
    setSearchAttempt(count => count + 1);
  }

  useEffect(() => {
    if (staleSearch) {
      setSearchOutcome(null);
      setSearchAttempt(count => count + 1);
    }
  }, [staleSearch]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (composingSearch || query.length < RANKING_DISCOVERY_SEARCH_MIN_QUERY_LENGTH) return;
    const key = discoveryScopeKey;
    let controller: AbortController | undefined;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const publication = latestPublicationRef.current;
      const cached = discoverySearchCacheRef.current[key];
      if (cached && (cached.publication === null || cached.publication === publication)) {
        setSearchOutcome(cached);
        return;
      }
      const request = async (localOnly: boolean) => {
        controller = new AbortController();
        const timerId = window.setTimeout(() => controller?.abort(), DISCOVERY_SEARCH_REQUEST_TIMEOUT_MS);
        try {
          return await readDiscoveryCandidates(discoverySearchUrl(query, boardUniverseCode, districtQueryLocal, localOnly), controller.signal, boardUniverseCode);
        } finally { window.clearTimeout(timerId); }
      };
      try {
        const result = await request(false);
        if (cancelled) return;
        const outcome = {key, publication: result.completeDirectory ? null : publication, result};
        if (!result.warnings.includes(SEARCH_NAME_LOOKUP_INCOMPLETE)) discoverySearchCacheRef.current[key] = outcome;
        setSearchOutcome(outcome);
      } catch (error) {
        if (cancelled) return;
        const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        let result: DiscoverySearchPayload | null = null;
        if (timedOut) {
          try { result = await request(true); } catch { /* The same retry control covers both sources. */ }
        }
        if (!cancelled) setSearchOutcome({ key, result, publication,
          error: timedOut ? "공개 순위 검색이 지연됐어요." : "검색 결과를 불러오지 못했어요." });
      }
    }, discoverySearchCacheRef.current[key] ? 0 : RANKING_DISCOVERY_SEARCH_DEBOUNCE_MS);
    return () => { cancelled = true; controller?.abort(); window.clearTimeout(timer); };
  }, [boardUniverseCode, districtQueryLocal, searchQuery, discoveryScopeKey, searchAttempt, composingSearch]);

  const fetchBoardUniverse = useCallback(
    async (universeCode: UniverseCodeValue, signal?: AbortSignal) => {
      const cacheKey = getBoardCacheKey(universeCode);

      const cached = boardCacheRef.current[cacheKey];
      if (cached !== undefined) {
        return cached;
      }

      const inflight = inflightBoardRef.current[cacheKey];
      if (
        inflight !== undefined &&
        inflight.status === "pending" &&
        !inflight.ownerSignal.aborted
      ) {
        return inflight.promise;
      }

      if (
        inflight !== undefined &&
        inflightBoardRef.current[cacheKey] === inflight
      ) {
        delete inflightBoardRef.current[cacheKey];
      }

      const localController = signal ? null : new AbortController();
      const nextSignal = signal ?? localController!.signal;
      const strictUniverseIdentity =
        apiBasePath === "/api/rankings" || apiBasePath === "/api/ranking";
      const requestLimit = getHomeBoardRequestLimit(
        apiBasePath,
        universeCode,
        activeLimit,
      );

      const baseRequest = readRankingPayload(
        RANKINGS_API(apiBasePath, universeCode, requestLimit) + (windowed && requestLimit < 1000 ? "&view=window" : ""),
        nextSignal,
        universeCode,
        requestLimit,
        strictUniverseIdentity,
        publicationKey,
        acceptedBoardPublicationsRef.current[universeCode],
      );

      const entry: InflightBoardRequest = {
        promise: baseRequest,
        ownerSignal: nextSignal,
        status: "pending",
      };

      const request = baseRequest
        .then(
          (nextPayload) => {
            if (nextSignal.aborted) throw new DOMException("Aborted", "AbortError");
            if (nextPayload.publication) {
              requireNonRegressingPublication(nextPayload.publication, publicationKey, acceptedBoardPublicationsRef.current[universeCode]);
              acceptedBoardPublicationsRef.current[universeCode] = nextPayload.publication;
            }
            entry.status = "fulfilled";

            if (inflightBoardRef.current[cacheKey] === entry) {
              boardCacheRef.current[cacheKey] = nextPayload;
            }

            return nextPayload;
          },
          (error: unknown) => {
            entry.status =
              nextSignal.aborted || isAbortError(error)
                ? "aborted"
                : "rejected";
            throw error;
          },
        )
        .finally(() => {
          if (inflightBoardRef.current[cacheKey] === entry) {
            delete inflightBoardRef.current[cacheKey];
          }
        });

      entry.promise = request;
      inflightBoardRef.current[cacheKey] = entry;
      return request;
    },
    [apiBasePath, activeLimit, getBoardCacheKey, publicationKey, windowed],
  );

  useEffect(() => {
    if (pendingEdition) return;
    if (!initializedFromServerRef.current) {
      initializedFromServerRef.current = true;

      const initialItems = initialItemsRef.current;
      const dates = initialDatesRef.current.universe === boardUniverseCode ? initialDatesRef.current : null;
      const initialBoardError = initialBoardErrorRef.current;

      setBoardItems(initialItems);
      setLiveBoardError(initialBoardError);

      const hasUsableServerSeed = !initialBoardError && initialItems.length > 0;
      const boardRequestLimit = getHomeBoardRequestLimit(
        apiBasePath,
        boardUniverseCode,
        activeLimit,
      );

      if (hasUsableServerSeed) {
        // Seed identity is the first lower bound; a slow older response cannot
        // replace a newer verified server board on the first refresh.
        try {
          acceptedBoardPublicationsRef.current[boardUniverseCode] =
            requireUniformUniverseServicePublication(initialItems.map(item => ({
              ...item, universe_code: item.universe_code ?? item.universeCode,
              snapshot_date: item.snapshotDate,
            })), boardUniverseCode);
        } catch {
          // Legacy non-identity seeds remain unchanged; HTTP adoption still
          // requires the current public response contract above.
        }
        const serverSeedPayload = buildLocalRankingPayload(
          initialItems,
          boardUniverseCode,
          boardRequestLimit,
          {
            source: "server_seed",
            cacheState: "server_seed",
            fallbackMode: "none",
            fallbackUsed: false,
            degraded: false,
            latestBoardDate: dates?.latestBoardDate,
            publishedAt: dates?.publishedAt,
            reason: null,
          },
        );

        boardCacheRef.current[getBoardCacheKey(boardUniverseCode)] =
          serverSeedPayload;
        setBoardDeliveryMeta(serverSeedPayload.delivery);
        setStaleBoardUniverseCode(null);
        setIsBoardLoading(false);
        return;
      }

      delete boardCacheRef.current[getBoardCacheKey(boardUniverseCode)];
      setBoardDeliveryMeta(
        buildLocalRankingPayload([], boardUniverseCode, boardRequestLimit, {
          source: "client_pending",
          cacheState: "miss",
          fallbackMode: initialBoardError ? "server_seed_degraded" : "none",
          fallbackUsed: Boolean(initialBoardError),
          degraded: Boolean(initialBoardError),
          latestBoardDate: dates?.latestBoardDate,
          publishedAt: dates?.publishedAt,
          reason: initialBoardError,
        }).delivery,
      );
      setIsBoardLoading(true);
    }

    const cachedPayload =
      boardCacheRef.current[getBoardCacheKey(boardUniverseCode)];
    if (cachedPayload !== undefined) {
      setBoardItems(cachedPayload.items);
      setBoardDeliveryMeta(cachedPayload.delivery);
      setLiveBoardError(null);
      setStaleBoardUniverseCode(null);
      setIsBoardLoading(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    let timedOut = false;

    const boardFetchTimeoutMs = 7000;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, boardFetchTimeoutMs);

    const loadBoard = async () => {
      setIsBoardLoading(true);
      setLiveBoardError(null);

      const acquireBoard = () =>
        fetchBoardUniverse(boardUniverseCode, controller.signal);

      const acquireBoardWithOneReacquisition = async () => {
        try {
          return await acquireBoard();
        } catch (error) {
          const borrowedAbort =
            !timedOut &&
            !cancelled &&
            !controller.signal.aborted &&
            isAbortError(error);

          if (!borrowedAbort) throw error;
          return acquireBoard();
        }
      };

      try {
        const nextPayload = await acquireBoardWithOneReacquisition();

        if (cancelled) return;
        setBoardItems(nextPayload.items);
        // Keep the selected publication intact. New search results must satisfy
        // the existing comparison contract before replacing a selected row.
        setBoardDeliveryMeta(nextPayload.delivery);
        setStaleBoardUniverseCode(null);
      } catch (error) {
        // Only cancellation owned by this effect may exit silently.
        if (cancelled || (!timedOut && controller.signal.aborted)) {
          return;
        }

        const message = timedOut
          ? "Ranking request timed out"
          : error instanceof Error
            ? error.message
            : "랭킹을 불러오지 못했어요";

        setBoardItems((prev) => (prev.length > 0 ? prev : []));
        setBoardDeliveryMeta((prev) => ({
          ...prev,
          requestedUniverseCode: boardUniverseCode,
          source: prev.source === "client_pending" ? "client_error" : prev.source,
          cacheState: timedOut ? "client_timeout" : "client_error",
          fallbackMode: timedOut
            ? "client_timeout_preserve_previous"
            : "client_error_preserve_previous",
          fallbackUsed: true,
          degraded: true,
          reason: message,
        }));
        setLiveBoardError(timedOut ? "랭킹 응답이 지연되고 있어요. 잠시 후 다시 확인해 주세요." : "선택한 지역의 랭킹을 불러오지 못했어요.");

        if (timedOut) {
          console.warn("[RankingBoardClient] board fetch timeout", {
            boardUniverseCode,
            boardFetchTimeoutMs,
          });
        } else {
          console.warn("[RankingBoardClient] board fetch warn", {
            boardUniverseCode,
            message,
          });
        }
      } finally {
        clearTimeout(timeoutId);
        if (!cancelled) {
          setIsBoardLoading(false);
        }
      }
    };

    void loadBoard();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    boardUniverseCode,
    activeLimit,
    apiBasePath,
    fetchBoardUniverse,
    getBoardCacheKey,
    pendingEdition,
  ]);

  function handleUniverseChange(nextUniverseCode: string) {
      const normalizedNext = resolveBoardUniverseCode(nextUniverseCode);

      if (normalizedNext === boardUniverseCode) {
        return;
      }
      if (explicitPublished) {
        router.push(publishedDirectoryHref({ universe: normalizedNext, q: searchQuery }));
        return;
      }
      if (isWeeklyMovementFullBoard && normalizedNext !== DEFAULT_UNIVERSE_CODE) {
        router.push(complexDirectoryHref({universe:normalizedNext, q:searchQuery, asOf:searchParams?.get("asOf") ?? ""}));
        return;
      }
      if (isWeeklyMovementFullBoard) {
        router.push("/ranking");
        return;
      }

      const cachedNextPayload =
        boardCacheRef.current[getBoardCacheKey(normalizedNext)];

      setComparisonItems([]);
      setIsComparisonOpen(false);
      setComplexDetail(null);
      setComplexDetailError(null);
      setSelectedComplexId(null);
      setDistrictQueryLocal("");

      setBoardItems(cachedNextPayload?.items ?? boardItems);
      setBoardDeliveryMeta(
        cachedNextPayload?.delivery ?? {
          requestedUniverseCode: normalizedNext,
          renderedUniverseCode: boardDeliveryMeta.renderedUniverseCode,
          requestedLimit: getHomeBoardRequestLimit(
            apiBasePath,
            normalizedNext,
            activeLimit,
          ),
          renderedLimit: boardItems.length,
          resultCount: boardItems.length,
          source: boardDeliveryMeta.source,
          cacheState: "client_stale",
          fallbackMode: "stale_while_syncing",
          fallbackUsed: true,
          degraded: true,
          latestBoardDate: null,
          reason: "stale_while_syncing",
        },
      );
      setLiveBoardError(null);
      setStaleBoardUniverseCode(
        cachedNextPayload === undefined ? boardUniverseCode : null,
      );
      setIsBoardLoading(cachedNextPayload === undefined);

      replaceUrlParams((params) => {
        params.delete("district");
        params.delete("complexId");
        params.delete("compare");
        params.delete("comparisonDate");
        params.delete("compareWith");
        params.delete("comparisonEvent");

        if (normalizedNext === DEFAULT_UNIVERSE_CODE) {
          params.delete("universe");
        } else {
          params.set("universe", normalizedNext);
        }
      }, "replace", true);

      setBoardUniverseCode(normalizedNext);
  }

  const toggleComparisonItem = useCallback((item: RankingItem) => {
    replaceUrlParams(params => { params.delete("compare"); params.delete("compareWith"); params.delete("comparisonDate"); params.delete("comparisonEvent"); });
    const isAlreadyIn = comparisonItems.some(p => p.complexId === item.complexId);
    setComparisonItems(isAlreadyIn ? comparisonItems.filter(p => p.complexId !== item.complexId)
      : comparisonItems.length < 2 ? [...comparisonItems, item] : [comparisonItems[1], item]);
    if (!isAlreadyIn) setIsComparisonOpen(true);
  }, [replaceUrlParams, comparisonItems]);

  function changeComparisonItems(next: RankingItem[]) {
    replaceUrlParams(params => { params.delete("compare"); params.delete("compareWith"); params.delete("comparisonDate"); params.delete("comparisonEvent"); });
    setComparisonItems(next);
  }

  const clearDistrict = useCallback(() => {
    replaceUrlParams((params) => {
      params.delete("district");
    }, "replace");

    setDistrictQueryLocal("");
  }, [replaceUrlParams]);

  const hasSearchRegionBlock = searchRegionResolution?.state === "AMBIGUOUS" || searchRegionResolution?.state === "UNIVERSE_CONFLICT";
  const shouldSuppressSearchResults = hasSearchRegionBlock || isDiscoverySearchPending || needsSecondCharacter;

  const presentationBoardItems = useMemo(() => {
    const deliveryIdentityMatches =
      boardDeliveryMeta.requestedUniverseCode === boardUniverseCode &&
      boardDeliveryMeta.renderedUniverseCode === boardUniverseCode;
    if (!deliveryIdentityMatches) return [];

    const containsMismatchedUniverse = boardItems.some((item) => {
      const itemUniverseCode = item.universeCode ?? item.universe_code;
      return Boolean(itemUniverseCode && itemUniverseCode !== boardUniverseCode);
    });

    return containsMismatchedUniverse ? [] : boardItems;
  }, [boardDeliveryMeta, boardItems, boardUniverseCode]);

  useEffect(() => {
    if (!requestedComparison && !requestedComparisonSeed) { comparisonRestoreRef.current = ""; return; }
    if (isBoardLoading || boardDeliveryMeta.source === "client_pending" || boardDeliveryMeta.source === "client_error" ||
      boardDeliveryMeta.renderedUniverseCode !== boardUniverseCode || comparisonRestoreRef.current === comparisonRequestKey) return;
    const controller = new AbortController();
    async function resolveComparison(id: string) {
      const present = presentationBoardItems.find(row => row.complexId === id);
      if (present) return present;
      if (!/^[1-9]\d*$/.test(id)) return null;
      const response = await fetch(COMPLEX_DETAIL_API(id, boardUniverseCode, requestedComparisonDate), {
        signal: controller.signal, cache: "no-store",
      });
      const payload = response.ok ? await response.json() : null;
      const item: RankingItem | undefined = payload?.data?.comparisonItem;
      return item?.complexId === id && item.universeCode === boardUniverseCode ? item : null;
    }
    const ids = requestedComparisonSeed && !requestedComparison ? [requestedComparisonSeed] : parseComparisonIds(requestedComparison);
    void Promise.all(ids.map(resolveComparison)).then(items => {
      if (controller.signal.aborted) return;
      const selected = items.filter((item): item is RankingItem => Boolean(item));
      const valid = selected.length === ids.length && (requestedComparisonSeed
        ? ids.length === 1 && getComparisonStartPath(selected[0]) === `/ranking?${new URLSearchParams({
          universe: boardUniverseCode, compareWith: requestedComparisonSeed, comparisonDate: requestedComparisonDate ?? "", comparisonEvent: requestedComparisonEvent ?? "",
        })}` : ids.length === 2 && Boolean(getComparisonFacts(selected)));
      if (!valid) throw new Error("comparison unavailable");
      comparisonRestoreRef.current = comparisonRequestKey;
      startTransition(() => { setComparisonLinkError(null); setComparisonItems(selected); setIsComparisonOpen(true); });
    }).catch(() => {
      if (!controller.signal.aborted) setComparisonLinkError({ key: comparisonRequestKey, message: "선택한 단지의 해당 공표 자료를 확인하지 못했어요. 현재 순위를 확인한 뒤 다시 비교해 주세요." });
    });
    return () => controller.abort();
  }, [requestedComparison, requestedComparisonSeed, requestedComparisonDate, requestedComparisonEvent, comparisonRequestKey, boardUniverseCode, boardDeliveryMeta, presentationBoardItems, isBoardLoading]);

  const fresh = currentRankingWeek(presentationBoardItems[0]?.snapshotDate, rankingClock);
  const hasRankComparisons = fresh && presentationBoardItems.some(item => normalizeRankMovement(item) !== null);
  // Bookmarked movement links must still show the current ranking when this week has no table.
  const activeSort = !fresh || (!hasRankComparisons && rankingSort.startsWith("rank-")) ? "rank" : rankingSort;
  const filteredItems = useMemo(() => {
    if (shouldSuppressSearchResults) return [];
    let result = presentationBoardItems;

    if (hasRankComparisons && isWeeklyMovementFullBoard && selectedMovementFilter !== "ALL") {
      result = result.filter(
        (item) => normalizeRankMovement(item) === selectedMovementFilter,
      );
    }

    if (enableTierFilters && selectedTierFilter !== "ALL") {
      result = result.filter((item) =>
        matchesTierFilter(item, selectedTierFilter),
      );
    }

    if (districtQueryLocal) {
      result = result.filter((item) =>
        matchesStructuredDistrict(
          item,
          districtQueryLocal,
          boardUniverseCode,
        ),
      );
    }

    if (searchQuery) {
      const lowerQ = searchQuery.trim().toLowerCase();
      const apiMatches = new Set(activeSearch?.rankedMatchIds);
      result = result.filter(
        (item) =>
          apiMatches.has(item.complexId) ||
          matchesPublishedNameAndPlace(item, searchQuery) ||
          matchesComplexNameQuery(item.name, searchQuery) ||
          item.name.toLowerCase().includes(lowerQ) ||
          item.sigunguName?.toLowerCase().includes(lowerQ) ||
          item.legalDongName?.toLowerCase().includes(lowerQ) ||
          item.locationLabel?.toLowerCase().includes(lowerQ),
      );
    }

    if (showBookmarksOnly && isLoaded) {
      result = result.filter((item) => bookmarks.includes(item.complexId));
    }

    return sortRankingItems(result, activeSort);
  }, [
    presentationBoardItems, hasRankComparisons,
    activeSort,
    enableTierFilters,
    isWeeklyMovementFullBoard,
    selectedMovementFilter,
    selectedTierFilter,
    districtQueryLocal,
    boardUniverseCode,
    searchQuery,
    activeSearch,
    showBookmarksOnly,
    bookmarks,
    isLoaded,
    shouldSuppressSearchResults,
  ]);

  const listPageKey = JSON.stringify([boardUniverseCode, boardDeliveryMeta.latestBoardDate, selectedMovementFilter,
    selectedTierFilter, districtQueryLocal, searchQuery, rankingSort, showBookmarksOnly]);
  const listVisibleCount = isWeeklyMovementFullBoard ? listPage.key === listPageKey ? listPage.count : 50 : filteredItems.length;
  const visibleItems = isWeeklyMovementFullBoard ? filteredItems.slice(0, listVisibleCount) : filteredItems;
  const hasCapComparisons = fresh && presentationBoardItems.some(item => typeof item.marketCapDeltaPct7d === "number" && Number.isFinite(item.marketCapDeltaPct7d));

  const filteredZeroMessage = useMemo(() => {
    if (presentationBoardItems.length === 0 || filteredItems.length > 0) {
      return null;
    }

    if (searchQuery.trim()) {
      return "이 범위에서 검색 조건에 맞는 단지를 찾지 못했어요.";
    }

    const hasMovementFilter =
      hasRankComparisons && isWeeklyMovementFullBoard && selectedMovementFilter !== "ALL";
    const hasOtherLocalFilter =
      (enableTierFilters && selectedTierFilter !== "ALL") ||
      Boolean(districtQueryLocal) ||
      (showBookmarksOnly && isLoaded);

    if (hasMovementFilter && !hasOtherLocalFilter) {
      if (selectedMovementFilter === "UP") {
        return "현재 상승 조건에 해당하는 단지가 없습니다.";
      }
      if (selectedMovementFilter === "DOWN") {
        return "현재 하락 조건에 해당하는 단지가 없습니다.";
      }
      if (selectedMovementFilter === "NEW") {
        return "현재 신규 진입 조건에 해당하는 단지가 없습니다.";
      }
    }

    if (hasMovementFilter || hasOtherLocalFilter) {
      return "현재 선택한 조건에 해당하는 단지가 없습니다.";
    }

    return null;
  }, [
    districtQueryLocal,
    enableTierFilters,
    filteredItems.length,
    hasRankComparisons,
    isLoaded,
    isWeeklyMovementFullBoard,
    presentationBoardItems.length,
    searchQuery,
    selectedMovementFilter,
    selectedTierFilter,
    showBookmarksOnly,
  ]);

  const otherRegionSearchItems = useMemo(() => {
    if (explicitPublished || !activeSearch || shouldSuppressSearchResults || boardUniverseCode !== DEFAULT_UNIVERSE_CODE || districtQueryLocal) return [];
    const seen = new Set(presentationBoardItems.map(item => item.complexId));
    return activeSearch.globalItems.filter(item => {
      if (seen.has(item.complexId)) return false;
      seen.add(item.complexId);
      return true;
    });
  }, [activeSearch, explicitPublished, shouldSuppressSearchResults, boardUniverseCode, districtQueryLocal, presentationBoardItems]);
  const visibleDiscoveryCandidates = useMemo(() => {
    if (explicitPublished || !activeSearch) return [];
    const ranked = new Set(presentationBoardItems.map(item => item.complexId));
    if (boardUniverseCode === DEFAULT_UNIVERSE_CODE && !districtQueryLocal) {
      for (const item of activeSearch.globalItems) ranked.add(item.complexId);
    }
    return activeSearch.discoveryCandidates.filter(candidate => !ranked.has(candidate.complexId));
  }, [activeSearch, explicitPublished, presentationBoardItems, boardUniverseCode, districtQueryLocal]);
  const hasDiscoveryCandidates = visibleDiscoveryCandidates.length > 0;

  const activeDistrictLabel = useMemo(() => {
    if (!districtQueryLocal) return "";

    if (boardUniverseCode === DEFAULT_UNIVERSE_CODE) {
      return districtQueryLocal;
    }

    const scopeLabel = getUniverseLabel(boardUniverseCode).replace(/\s*전체$/, "");
    return `${scopeLabel} ${districtQueryLocal}`.trim();
  }, [boardUniverseCode, districtQueryLocal]);
  const selectedItem = presentationBoardItems.find((i) => i.complexId === selectedComplexId) ?? null;
  const selectedDetailDate = selectedItem?.snapshotDate ??
    (boardDeliveryMeta.renderedUniverseCode === boardUniverseCode ? boardDeliveryMeta.latestBoardDate : null);
  const selectedDetail = complexDetail?.complexId === selectedComplexId &&
    (complexDetail.publication.universe_code === boardUniverseCode || (boardUniverseCode === "KOREA_ALL" && complexDetail.outsideNationalTop === true && !selectedItem)) &&
    (!selectedDetailDate || complexDetail.publication.snapshot_date === selectedDetailDate) ? complexDetail : null;

  useEffect(() => {
    if (!selectedComplexId) {
      setComplexDetail(null);
      setIsComplexDetailLoading(false);
      setComplexDetailError(null);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    const loadComplexDetail = async () => {
      setComplexDetail(null);
      setComplexDetailError(null);
      setIsComplexDetailLoading(true);
      try {
        const response = await fetch(COMPLEX_DETAIL_API(selectedComplexId, boardUniverseCode, selectedDetailDate), {
          method: "GET", cache: "no-store", signal: controller.signal,
        });
        const payload = await response.json() as { data?: ComplexDetail; error?: string };
        if (cancelled) return;
        if (!response.ok || !payload.data) {
          setComplexDetailError(response.status === 404
            ? "이번 공표 목록에 이 단지가 없어요."
            : response.status === 409 ? "공개 기준일이 바뀌었어요. 랭킹을 새로고침해 주세요."
            : "기본정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.");
          return;
        }
        const detail = payload.data;
        if (detail.complexId !== selectedComplexId || (detail.publication?.universe_code !== boardUniverseCode && !(boardUniverseCode === "KOREA_ALL" && detail.outsideNationalTop)) ||
            (selectedDetailDate && detail.publication.snapshot_date !== selectedDetailDate)) {
          setComplexDetailError("선택한 지역·기준일의 정보와 일치하지 않아 기본정보를 표시하지 않았어요.");
          return;
        }
        setComplexDetail(detail);
      } catch {
        if (!cancelled && !controller.signal.aborted) setComplexDetailError("기본정보 연결이 지연되고 있어요. 잠시 후 다시 열어 주세요.");
      } finally {
        if (!cancelled) setIsComplexDetailLoading(false);
      }
    };
    void loadComplexDetail();
    return () => { cancelled = true; controller.abort(); };
  }, [selectedComplexId, boardUniverseCode, selectedDetailDate, publicationKey]);
  const isSuppressingStaleBoard =
    staleBoardUniverseCode !== null &&
    boardItems.length > 0 &&
    presentationBoardItems.length === 0;
  const boardDeliveryState = isBoardLoading
    ? isSuppressingStaleBoard
      ? "stale-suppressed"
      : "loading"
    : liveBoardError
      ? "degraded"
      : "ready";
  const boardPending = !liveBoardError && (isBoardLoading || boardDeliveryMeta.source === "client_pending");
  const formattedLatestBoardDate =
    boardDeliveryMeta.requestedUniverseCode === boardUniverseCode &&
    boardDeliveryMeta.renderedUniverseCode === boardUniverseCode
      ? formatSnapshotDate(boardDeliveryMeta.latestBoardDate)
      : null;
  const renderDiscoveryCandidatesSection = () => {
    if (!hasDiscoveryCandidates) return null;
    const hits = visibleDiscoveryCandidates.slice(0, RANKING_DISCOVERY_SEARCH_LIMIT);
    if (!hits.length && !activeSearch?.hasMore && visibleDiscoveryCandidates.length <= RANKING_DISCOVERY_SEARCH_LIMIT) return null;

    return (
      <div
        data-testid="ranking-discovery-section"
        className="rounded-xl border border-[var(--ko-border)] bg-surface px-4 py-3 text-left"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-control font-semibold text-ink">단지명·위치 검색 결과</h3>
          <span className="text-caption text-muted">{hits.length}곳 표시</span>
        </div>
        <div className="mt-2">
          {hits.map(candidate => (
            <ComplexFactsLink key={candidate.complexId} id={candidate.complexId} name={candidate.displayName} location={candidate.regionLabel} summary={candidate.estimatedCoverage !== undefined ? candidate : undefined} hasSales={candidate.evidenceFlags.hasTradeClean} testId="ranking-discovery-candidate" />
          ))}
        </div>
        {(activeSearch?.hasMore || visibleDiscoveryCandidates.length > RANKING_DISCOVERY_SEARCH_LIMIT) &&
          <p className="mt-2 text-caption text-muted">일치하는 단지가 더 있어요. 지역을 선택하거나 동네를 함께 입력해 주세요.</p>}
      </div>
    );
  };

  const renderRegionResolutionNotice = () => {
    if (searchRegionResolution?.state === "AMBIGUOUS" && activeSearch?.choices.length) return null;
    if (!hasCurrentDiscoveryResponse || (!hasSearchRegionBlock && !searchRegionWarnings.length)) return null;

    return (
      <div
        data-testid="ranking-region-resolution"
        className="mb-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
      >
        <p className="font-semibold">
          {searchRegionResolution?.state === "UNIVERSE_CONFLICT"
            ? "입력한 지역이 현재 선택한 랭킹 범위와 다릅니다."
            : searchRegionResolution?.state === "AMBIGUOUS"
              ? "검색할 지역을 구체적으로 선택해 주세요."
              : searchRegionWarnings.includes(SEARCH_NAME_LOOKUP_INCOMPLETE)
                ? SEARCH_PARTIAL_RESULTS_MESSAGE
                : "지역 해석 없이 기존 검색을 사용합니다."}
        </p>
        {searchRegionWarnings.includes(SEARCH_NAME_LOOKUP_INCOMPLETE) &&
          <button type="button" onClick={() => retrySearch()} className="ko-text-link min-h-11">검색 다시 시도</button>}
        {searchClarificationChoices.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {searchClarificationChoices.map((choice) => (
              <button
                key={choice.canonicalRegionCode}
                type="button"
                disabled={choice.compatibility === "INCOMPATIBLE"}
                aria-label={`${choice.qualifiedNameKo} 지역으로 랭킹 검색어 구체화`}
                onClick={() => setSearchQuery(choice.replacementQuery)}
                className="rounded-lg border border-amber-300/30 px-3 py-1.5 text-left text-xs disabled:cursor-not-allowed disabled:opacity-45"
              >
                {choice.qualifiedNameKo}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className={`flex w-full min-w-0 max-w-full min-h-0 flex-col border backdrop-blur-sm ${
          isHomeFlagship
            ? "rounded-[1.35rem] border-slate-600/70 bg-[#090f16] shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_20px_50px_rgba(0,0,0,0.42)]"
            : "rounded-2xl border-slate-700/50 bg-[#0b1118]/90 shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_18px_40px_rgba(0,0,0,0.4)]"
        } ${useInternalScroll ? "h-full overflow-hidden" : "overflow-visible"
          }`}
        style={isWeeklyMovementFullBoard && boardPending && !presentationBoardItems.length
          ? { minHeight: "100svh" } : undefined}
        data-testid="ranking-board"
        data-universe-code={boardUniverseCode}
        data-api-base-path={apiBasePath}
        data-requested-universe-code={boardDeliveryMeta.requestedUniverseCode}
        data-rendered-universe-code={boardDeliveryMeta.renderedUniverseCode}
        data-board-delivery-state={boardDeliveryState}
        data-board-source={boardDeliveryMeta.source}
        data-board-cache-state={boardDeliveryMeta.cacheState}
        data-board-fallback-mode={boardDeliveryMeta.fallbackMode}
        data-board-fallback-used={boardDeliveryMeta.fallbackUsed ? "true" : "false"}
        data-board-degraded={boardDeliveryMeta.degraded ? "true" : "false"}
        data-board-stale-universe-code={staleBoardUniverseCode ?? ""}
        data-latest-board-date={boardDeliveryMeta.latestBoardDate ?? ""}
        data-ranking-presentation={presentation}
      >
        <script ref={compositionScriptRef} dangerouslySetInnerHTML={{__html: initialCompositionScript}} />
        <div
          className={`flex min-w-0 max-w-full shrink-0 flex-col border-b border-slate-800/80 ${
            isWeeklyMovementFullBoard
              ? "gap-2 p-3 sm:p-4 lg:p-4"
              : isHomeFlagship
                ? "gap-1 p-2 sm:gap-2 sm:p-4"
                : "gap-3 p-4 lg:p-5"
          }`}
        >
          {isWeeklyMovementFullBoard ? <>
            <DirectoryModeNav active="published"
              publishedArea={isRegionalBoard(boardUniverseCode) && searchParams?.get("area") === INTEGRATED_DIRECTORY_SCOPE}
              filters={{universe:boardUniverseCode,district:districtQueryLocal,q:searchQuery,asOf:searchParams?.get("asOf") ?? ""}} />
            <RankingDataDates snapshotDate={formattedLatestBoardDate}
              publishedAt={formattedLatestBoardDate ? boardDeliveryMeta.publishedAt : null}
              pending={isBoardLoading || boardDeliveryMeta.source === "client_pending"} rankTestId="ranking-freshness" />
            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(160px,0.9fr)_minmax(200px,1.4fr)_minmax(190px,1fr)]" data-testid="ranking-toolbar">
              <UniverseSelector value={boardUniverseCode} options={universeOptions} onChange={handleUniverseChange} density="toolbar"
                specialCityHref={explicitPublished ? publishedDirectoryHref({ universe: INTEGRATED_DIRECTORY_SCOPE }) : undefined} />
              <div className="min-w-0"><form action="/regions/complexes" className="flex items-center gap-1" onSubmit={event => {if (composingSearch) event.preventDefault();}}>
                <input type="hidden" name="universe" value={boardUniverseCode}/>
                {districtQueryLocal && <input type="hidden" name="district" value={districtQueryLocal}/>}
                {searchParams?.get("asOf") && <input type="hidden" name="asOf" value={searchParams.get("asOf")!}/>}
                <input type="search" name="q" maxLength={100} ref={searchInputRef} aria-label="아파트 이름·지역 검색" aria-busy={isDiscoverySearchPending} placeholder="단지명 또는 동네" value={searchQuery}
                  onChange={event => setSearchQuery(event.target.value)} onCompositionStart={() => setComposingSearch(true)} onCompositionEnd={() => setComposingSearch(false)}
                  onCompositionUpdate={() => setComposingSearch(true)}
                  onKeyDown={event => {if (event.key === "Enter" && (composingSearch || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault();}}
                  className="min-h-11 w-full rounded-lg border border-[var(--ko-border)] bg-surface px-3 py-2 text-input text-ink outline-none focus:border-accent" />
                <button className="min-h-11 shrink-0 rounded-lg border border-[var(--ko-border)] px-3 font-semibold text-accent" type="submit">전체 단지 검색</button>
              </form>{regionalSearchLink}</div>
              <label className="min-w-0"><span className="sr-only">랭킹 정렬</span><select aria-label="랭킹 정렬" className="ko-index-select min-h-11 w-full rounded-lg border border-[var(--ko-border)] px-3 py-2 text-control font-semibold" value={activeSort} disabled={!hasRankComparisons && !hasCapComparisons} onChange={event => setRankingSort(parseRankingSort(event.target.value))}>
                <option value="rank">시가총액 순위순</option>{hasRankComparisons && <><option value="rank-up">순위가 많이 오른 순</option><option value="rank-down">순위가 많이 내린 순</option></>}<option value="cap-up" disabled={!hasCapComparisons}>시총 증가율순{hasCapComparisons ? "" : " · 비교 준비 중"}</option><option value="cap-down" disabled={!hasCapComparisons}>시총 감소율순{hasCapComparisons ? "" : " · 비교 준비 중"}</option>
              </select></label>
            </div>
            <div className="flex min-h-[4.55rem] flex-col items-start justify-center gap-2 lg:min-h-11 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-h-11 flex-wrap items-center gap-2 empty:hidden" role="group" aria-label="공통 단지 순위 비교" data-testid="ranking-movement-filters">
                {fresh && !hasRankComparisons && !boardPending && <span role="status" className="text-caption text-muted">7일 전 같은 기준의 순위표를 확인할 수 없어 현재 순위만 표시해요.</span>}
                {hasRankComparisons && MOVEMENT_FILTER_OPTIONS.map(movement => <button key={movement.key} type="button" data-movement-filter={movement.key.toLowerCase()} aria-pressed={selectedMovementFilter === movement.key} onClick={() => setSelectedMovementFilter(movement.key)} className={`min-h-11 rounded-lg border px-2 py-2 sm:px-3 text-control font-semibold ${selectedMovementFilter === movement.key ? "border-accent bg-[var(--ko-accent-soft)] text-accent" : "border-[var(--ko-border)] bg-surface text-muted"}`}>{movement.label}</button>)}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-caption text-muted lg:ml-auto lg:min-w-[21rem] lg:justify-end">
                {boardPending ? <span role="status">랭킹 불러오는 중</span> : null}
                {presentationBoardItems.length > 0 || (!boardPending && !liveBoardError) ? (
                <span aria-live="polite" data-testid="ranking-visible-count">{searchQuery.trim() ? (isDiscoverySearchPending ? "단지 검색 중" : needsSecondCharacter ? null :
                  currentDiscoverySearchError || searchRegionWarnings.includes(SEARCH_NAME_LOOKUP_INCOMPLETE) ? "확인된 검색 결과만 표시" :
                  <>공개 순위 {filteredItems.length}곳{hasDiscoveryCandidates && <> · 단지 상세 {Math.min(visibleDiscoveryCandidates.length, RANKING_DISCOVERY_SEARCH_LIMIT)}곳 표시</>}</>) :
                  <>{windowed && boardDeliveryMeta.hasMore ? `공표 순위 상위 ${visibleItems.length}곳 표시` : `표시 ${visibleItems.length}곳 / 검색·필터 결과 ${filteredItems.length}곳 / 불러온 목록 ${presentationBoardItems.length}곳`}</>}</span>
                ) : null}
              </div>
            </div>
            <details className="text-caption text-muted" data-testid="ranking-extra-filters">
              <summary className="w-fit cursor-pointer py-1 font-semibold text-ink">등급·관심 단지 필터{selectedTierFilter !== "ALL" || showBookmarksOnly || districtQueryLocal ? " · 적용 중" : ""}</summary>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {enableTierFilters ? TIER_FILTER_OPTIONS.map(tier => <button key={tier.key} type="button" aria-pressed={selectedTierFilter === tier.key} onClick={() => setSelectedTierFilter(tier.key)} className={`min-h-10 rounded-lg border px-3 py-2 text-control ${selectedTierFilter === tier.key ? "border-accent text-accent" : "border-[var(--ko-border)] text-muted"}`}>{tier.label}</button>) : null}
                <button type="button" aria-pressed={showBookmarksOnly} onClick={() => setShowBookmarksOnly(value => !value)} className="min-h-10 rounded-lg border border-[var(--ko-border)] px-3 py-2 text-control">★ 관심 단지만{showBookmarksOnly ? " · 켜짐" : ""}</button>
                {districtQueryLocal ? <button type="button" onClick={clearDistrict} className="min-h-10 rounded-lg border border-[var(--ko-border)] px-3 py-2 text-control">{activeDistrictLabel} 조건 지우기 ×</button> : null}
              </div>
            </details>
            <div className="flex flex-wrap items-center gap-x-4 text-caption text-muted">
              <span>이 순위표에는 기준일의 시가총액을 공개한 단지만 나와요. 공통 단지는 두 기준일 모두 순위표에 든 곳이에요.</span>
            </div>
            {liveBoardError && presentationBoardItems.length > 0 ? (
              <p role="alert" className="text-caption text-down">새 랭킹을 확인하지 못했어요. 마지막으로 확인한 {formattedLatestBoardDate && <>{formattedLatestBoardDate} 기준 </>}{presentationBoardItems.length.toLocaleString("ko-KR")}개 단지를 표시합니다.</p>
            ) : null}
            {comparisonLinkError?.key === comparisonRequestKey ? <p role="alert" className="text-caption text-down">{comparisonLinkError.message}</p> : null}
            {boardPending && isSuppressingStaleBoard ? <p data-testid="ranking-board-degraded-state" className="text-caption text-muted">선택한 지역의 랭킹을 불러오고 있어요.</p> : null}
          </> : <>
          <div
            className={
              isHomeFlagship
                ? "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:flex sm:items-start sm:justify-between"
                : `flex flex-col sm:flex-row sm:items-start sm:justify-between ${
                    isWeeklyMovementFullBoard ? "gap-2" : "gap-3"
                  }`
            }
          >
            <div className="w-full min-w-0 max-w-full">
              <h2
                className={`ko-section-title break-words font-bold text-slate-100 [overflow-wrap:break-word] ${
                  isHomeFlagship
                    ? "font-mono tabular-nums text-xl tracking-heading sm:text-2xl"
                    : "text-section tracking-heading"
                }`}
              >
                {title}
              </h2>

              {isWeeklyMovementFullBoard && (
                <p className="mt-1 text-caption font-semibold uppercase tracking-label text-cyan-300">
                  {fresh ? "두 주에 모두 있는 단지끼리 순위를 비교해요." : "표시한 기준일에 공표된 순위예요."}
                </p>
              )}

              {!isWeeklyMovementFullBoard && (
                <p
                  className={`ko-copy mt-1 max-w-copy break-words text-sm leading-copy text-slate-500 [overflow-wrap:break-word] ${
                    isHomeFlagship ? "hidden sm:block" : ""
                  }`}
                >
                  {isHomeFlagship
                    ? "기준일의 단지 전체 추정 가치와 순위를 확인해 보세요."
                    : LAUNCH_COPY.boardIntro}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {isWeeklyMovementFullBoard && formattedLatestBoardDate && (
                <time
                  className="w-fit rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-caption font-semibold uppercase tracking-label text-slate-300"
                  dateTime={formattedLatestBoardDate}
                  data-testid="ranking-freshness"
                >
                  기준일 {formattedLatestBoardDate}
                </time>
              )}
              {isHomeFlagship && formattedLatestBoardDate && (
                <time
                  className="w-fit rounded-full border border-slate-700 bg-slate-950/80 px-2.5 py-1 font-mono tabular-nums text-caption font-semibold uppercase tracking-label text-slate-300"
                  dateTime={formattedLatestBoardDate}
                  data-testid="home-ranking-freshness"
                >
                  기준일 {formattedLatestBoardDate}
                </time>
              )}
              {isBoardLoading && (
                <span className="w-fit rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-caption font-semibold uppercase tracking-label text-cyan-300">
                  랭킹 불러오는 중
                </span>
              )}
            </div>
          </div>

          {!isHomeFlagship && <BetaDisclosure variant="compact" />}

          <div
            className={
              isWeeklyMovementFullBoard || isHomeFlagship ? "" : "mt-3"
            }
          >
            <UniverseSelector
              value={boardUniverseCode}
              options={universeOptions}
              onChange={handleUniverseChange}
              density={
                isWeeklyMovementFullBoard || isHomeFlagship
                  ? "compact"
                  : "default"
              }
            />
          </div>

          {isWeeklyMovementFullBoard && (
            <div
              className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.04] p-2.5"
              data-testid="ranking-movement-filters"
            >
              {comparisonLinkError?.key === comparisonRequestKey ? <p role="alert" className="mb-3 text-control text-amber-300">{comparisonLinkError.message}</p> : null}
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-caption font-semibold uppercase tracking-label text-cyan-300">
                  공개 기록 간 순위 변화
                </span>
                <span className="text-caption text-slate-500">
                  공개된 자료 기준
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
                {hasRankComparisons && MOVEMENT_FILTER_OPTIONS.map((movement) => {
                  const isActive = selectedMovementFilter === movement.key;

                  return (
                    <button
                      key={movement.key}
                      type="button"
                      data-movement-filter={movement.key.toLowerCase()}
                      aria-pressed={isActive}
                      onClick={() => setSelectedMovementFilter(movement.key)}
                      className={`min-h-11 rounded-lg border px-2 py-2 text-xs font-semibold transition-all sm:min-h-0 sm:px-3 ${
                        isActive
                          ? "border-cyan-300/60 bg-cyan-400/15 text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.08)]"
                          : "border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500 hover:text-slate-200"
                      }`}
                    >
                      {movement.label}
                    </button>
                  );
                })}
              </div>
              <label className="mt-3 flex flex-wrap items-center gap-3 text-control text-slate-300">
                정렬
                <select aria-label="랭킹 정렬" className="ko-index-select min-h-11 max-w-full rounded-lg border border-[var(--ko-border)] px-3 py-2 font-semibold text-ink" value={activeSort} disabled={!hasRankComparisons && !hasCapComparisons} onChange={event => setRankingSort(parseRankingSort(event.target.value))}>
                  <option value="rank">시가총액 순위순</option>{hasRankComparisons && <><option value="rank-up">순위가 많이 오른 순</option><option value="rank-down">순위가 많이 내린 순</option></>}<option value="cap-up">시총 증가율이 큰 순</option><option value="cap-down">시총 감소율이 큰 순</option>
                </select>
              </label>
              <p className="mt-2 text-caption text-slate-400">{fresh ? "변동은 7일 전과 비교해요." : "기준일의 공표 순위순으로 표시해요."}</p>
            </div>
          )}

          {enableTierFilters && (
            <div
              className={
                isWeeklyMovementFullBoard
                  ? "flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
                  : "mt-3 flex flex-wrap items-center gap-2"
              }
            >
              {TIER_FILTER_OPTIONS.map((tier) => {
                const isActive = selectedTierFilter === tier.key;

                return (
                  <button
                    key={tier.key}
                    type="button"
                    onClick={() => setSelectedTierFilter(tier.key)}
                    className={`rounded-lg border px-3 py-1.5 text-caption font-semibold transition-all ${
                      isWeeklyMovementFullBoard
                        ? "min-h-11 shrink-0 whitespace-nowrap sm:min-h-0 "
                        : ""
                    }${isActive
                      ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-300"
                      : "border-slate-700 bg-slate-800/30 text-slate-400 hover:border-slate-500 hover:text-slate-200"
                      }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
            </div>
          )}

          <div
            className={
              isHomeFlagship
                ? "grid grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] items-stretch gap-2 sm:flex sm:items-center sm:justify-between"
                : "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
            }
          >
            <div
              className={`flex min-w-0 w-full rounded-lg border border-slate-700/50 bg-black/40 p-1 ${
                isHomeFlagship ? "sm:w-auto" : "lg:w-auto"
              }`}
            >
              <button
                onClick={() => setShowBookmarksOnly(false)}
                className={`min-h-11 flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-bold transition-all sm:min-h-0 ${!showBookmarksOnly
                  ? "bg-slate-700 text-white shadow"
                  : "text-slate-500 hover:text-slate-300"
                  }`}
              >
                전체 보기
              </button>
              <button
                onClick={() => setShowBookmarksOnly(true)}
                className={`min-h-11 flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-bold transition-all sm:min-h-0 ${showBookmarksOnly
                  ? "bg-yellow-500/10 text-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.1)]"
                  : "text-slate-500 hover:text-slate-300"
                  }`}
              >
                ★ 관심 단지
              </button>
            </div>

            <div
              className={
                isHomeFlagship
                  ? "min-w-0 w-full sm:max-w-[200px]"
                  : "w-full lg:max-w-[200px]"
              }
            >
              <input
                type="text"
                placeholder="단지명 또는 동네 (주월 한양 등)"
                aria-label="아파트 이름·지역 검색"
                aria-busy={isDiscoverySearchPending}
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onCompositionStart={() => setComposingSearch(true)}
                onCompositionUpdate={() => setComposingSearch(true)}
                onCompositionEnd={() => setComposingSearch(false)}
                className="min-h-11 w-full rounded-lg border border-slate-700/50 bg-slate-800/30 px-3 py-2 text-sm text-slate-200 outline-none transition-all focus:border-cyan-500/50 focus:bg-slate-800/60 sm:min-h-0"
              />
              {regionalSearchLink}
            </div>
          </div>

          {liveBoardError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {liveBoardError}
            </div>
          )}

          {isBoardLoading && isSuppressingStaleBoard && (
            <div
              className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
              data-testid="ranking-board-degraded-state"
              data-board-delivery-state={boardDeliveryState}
              data-requested-universe-code={boardDeliveryMeta.requestedUniverseCode}
              data-rendered-universe-code={boardDeliveryMeta.renderedUniverseCode}
              data-board-fallback-mode={boardDeliveryMeta.fallbackMode}
              data-board-fallback-used={boardDeliveryMeta.fallbackUsed ? "true" : "false"}
              data-board-degraded={boardDeliveryMeta.degraded ? "true" : "false"}
              data-board-stale-universe-code={staleBoardUniverseCode ?? ""}
            >
              {getUniverseLabel(boardUniverseCode)} 랭킹을 다시 불러오고 있어요.
              선택한 지역의 자료가 준비되면 표시할게요.
            </div>
          )}

          {(districtQueryLocal ||
            searchQuery ||
            (hasRankComparisons && isWeeklyMovementFullBoard && selectedMovementFilter !== "ALL") ||
            (enableTierFilters && selectedTierFilter !== "ALL")) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-caption uppercase tracking-label text-slate-500">
                  적용 중
                </span>

                {enableTierFilters && selectedTierFilter !== "ALL" && (
                  <div className="flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-caption font-semibold text-cyan-300">
                    <span>🏷 {TIER_FILTER_OPTIONS.find((option) => option.key === selectedTierFilter)?.label}</span>
                    <button
                      onClick={() => setSelectedTierFilter("ALL")}
                      className="ml-1 flex h-4 w-4 items-center justify-center rounded-full text-cyan-300/70 transition-all hover:bg-cyan-500/20 hover:text-cyan-200"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {hasRankComparisons && isWeeklyMovementFullBoard &&
                  selectedMovementFilter !== "ALL" && (
                    <div className="flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-caption font-semibold text-cyan-200">
                      <span>{MOVEMENT_FILTER_OPTIONS.find((option) => option.key === selectedMovementFilter)?.label}</span>
                      <button
                        type="button"
                        aria-label="순위 변화 조건 지우기"
                        onClick={() => setSelectedMovementFilter("ALL")}
                        className="ml-1 flex h-4 w-4 items-center justify-center rounded-full text-cyan-300/70 transition-all hover:bg-cyan-500/20 hover:text-cyan-100"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                {districtQueryLocal && (
                  <div className="flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-caption font-semibold text-cyan-400">
                    <span>📍 {activeDistrictLabel}</span>
                    <button
                      onClick={clearDistrict}
                      className="ml-1 flex h-4 w-4 items-center justify-center rounded-full text-cyan-400/60 transition-all hover:bg-cyan-500/20 hover:text-cyan-300"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {searchQuery && (
                  <div className="flex items-center gap-1 rounded-full border border-slate-600 bg-slate-700 px-2.5 py-1 text-caption font-semibold text-slate-200">
                    <span>🔍 {searchQuery}</span>
                    <button
                      onClick={() => setSearchQuery("")}
                      className="ml-1 flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-all hover:bg-slate-600 hover:text-white"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            )}

          <div
            className={`mt-1 justify-between text-caption text-slate-500 ${
              isHomeFlagship ? "hidden sm:flex" : "flex"
            }`}
          >
            <span>표시 {filteredItems.length}개</span>
            <span>불러온 목록 {presentationBoardItems.length}개</span>
          </div>
          </>}
        </div>

        <div
          className={useInternalScroll ? "min-h-0 flex-1 overflow-hidden rounded-b-2xl" : "min-h-0"}
        >
          <div
            data-release-scroll={useInternalScroll ? "ranking:" + presentation : undefined}
            className={`min-h-0 p-2 sm:p-3 ${useInternalScroll
              ? "ranking-board-scroll h-full overflow-y-auto overscroll-contain pr-1 sm:pr-2"
              : "h-auto overflow-visible"
              }`}
          >
            {renderRegionResolutionNotice()}
            {activeSearch && activeSearch.choices.length > 1 && <div role="group" aria-label="동네로 좁히기" className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-caption text-muted">동네로 좁히기</span>
              {activeSearch.choices.map(choice => <button key={choice.label} type="button" onClick={() => setSearchQuery(choice.query)}
                className="min-h-11 rounded-lg border border-[var(--ko-border)] px-3 text-control text-accent">{choice.label}</button>)}
            </div>}
            {currentDiscoverySearchError &&
              <div role="status" className="mb-3 flex flex-wrap items-center gap-3 px-3 text-control text-ink">
                {currentDiscoverySearchError}
                <button type="button" onClick={retrySearch} className="ko-text-link min-h-11">검색 다시 시도</button>
              </div>}
            {renderDiscoveryCandidatesSection()}
            {boardPending && presentationBoardItems.length === 0 ? (
              <div aria-busy="true" style={{fontFamily:"system-ui, sans-serif"}} className="flex h-32 items-center justify-center"><SearchProgress label="공개 랭킹을 불러오고 있어요" /></div>
            ) : liveBoardError && presentationBoardItems.length === 0 ? (
              <div
                className="flex h-32 flex-col items-center justify-center gap-2 text-rose-300"
                data-testid="ranking-board-error-state"
                role="alert"
              >
                <span className="text-2xl opacity-60">!</span>
                <p className="text-sm">{liveBoardError}</p>
              </div>
            ) : composingSearch ? null : needsSecondCharacter ? (
              <p role="status" className="px-4 py-6 text-control text-muted">단지명이나 동네를 두 글자 이상 입력해 주세요.</p>
            ) : isDiscoverySearchPending ? (
              <div aria-busy="true" className="flex h-32 items-center justify-center"><SearchProgress /></div>
            ) : filteredItems.length > 0 || otherRegionSearchItems.length > 0 ? (
              <div className="flex flex-col gap-2 pb-2">
                {visibleItems.map((item) => (
                  <RankingCard
                    key={item.complexId}
                    item={item}
                    variant={
                      isWeeklyMovementFullBoard ? "full-board" : "default"
                    }
                    currentSnapshotDate={boardDeliveryMeta.latestBoardDate}
                    isBookmarked={bookmarks.includes(item.complexId)}
                    onToggleBookmark={(id) => toggleBookmark(id, { name: item.name, locationLabel: [item.sigunguName, item.legalDongName].filter(Boolean).join(" ") })}
                    isCompared={comparisonItems.some(
                      (p) => p.complexId === item.complexId,
                    )}
                    onCompare={(e) => {
                      e.stopPropagation();
                      toggleComparisonItem(item);
                    }}
                    onClick={() => {
                      replaceUrlParams((params) => {
                        params.set("complexId", item.complexId);
                      }, "push");

                      setSelectedComplexId(item.complexId);
                    }}
                  />
                ))}
                {isWeeklyMovementFullBoard && (visibleItems.length < filteredItems.length || (windowed && boardDeliveryMeta.hasMore)) ? <button type="button" data-testid="ranking-load-more" onClick={() => setListPage({ key: listPageKey, count: listVisibleCount + 50 })} className="min-h-12 rounded-xl border border-[var(--ko-border)] bg-surface px-4 py-3 text-control font-semibold text-accent">50개 더 보기{!windowed && ` · ${filteredItems.length - visibleItems.length}개 남음`}</button> : null}
                {otherRegionSearchItems.length > 0 ? (
                  <section aria-label="다른 지역의 공개 검색 결과" className="rounded-xl border border-[var(--ko-border)] bg-surface p-4">
                    <h3 className="text-control font-semibold text-ink">다른 지역의 공개 결과에서 찾았어요</h3>
                    <p className="mt-1 text-caption text-muted">전국 순위가 아니라, 해당 지역 안에서의 순위예요.</p>
                    {otherRegionSearchItems.map(item => (
                      <Link key={`${item.universeCode}:${item.complexId}`} href={`/ranking?${new URLSearchParams({ universe: item.universeCode!, complexId: item.complexId })}`}
                        className="mt-3 flex min-h-11 items-center justify-between gap-4 rounded-lg border border-[var(--ko-border)] px-4 py-3 hover:bg-[var(--ko-accent-soft)] focus-visible:outline-2 focus-visible:outline-[var(--ko-focus)]">
                        <span className="min-w-0"><strong className="block text-control text-ink">{item.name}</strong><span className="text-caption text-muted">{item.locationLabel}</span></span>
                        <span className="shrink-0 text-right text-control font-semibold text-accent">{getUniverseLabel(item.universeCode!)} · {item.rank}위{item.snapshotDate ? <time dateTime={item.snapshotDate} className="block text-caption font-normal text-muted">{item.snapshotDate} 기준</time> : null}</span>
                      </Link>
                    ))}
                  </section>
                ) : null}
              </div>
            ) : hasDiscoveryCandidates || currentDiscoverySearchError || searchRegionWarnings.includes(SEARCH_NAME_LOOKUP_INCOMPLETE) || hasSearchRegionBlock ? null : (
              <div className="flex h-32 flex-col items-center justify-center gap-2 text-slate-500">
                <span className="text-2xl opacity-50">
                  {filteredZeroMessage ? "⌕" : "📡"}
                </span>
                <p
                  className="text-center text-sm"
                  data-testid="ranking-empty-message"
                >
                  {filteredZeroMessage ?? emptyMessage}
                </p>
              </div>
            )}
            {searchQuery.trim().length >= RANKING_DISCOVERY_SEARCH_MIN_QUERY_LENGTH && !isDiscoverySearchPending &&
              (boardUniverseCode !== DEFAULT_UNIVERSE_CODE || districtQueryLocal) &&
              !filteredItems.length && !hasDiscoveryCandidates &&
              <button type="button" className="ko-text-link min-h-11 px-3" onClick={() =>
                boardUniverseCode === DEFAULT_UNIVERSE_CODE ? clearDistrict() : handleUniverseChange(DEFAULT_UNIVERSE_CODE)}>
                전국에서 같은 검색어로 찾기
              </button>}
          </div>
        </div>
      </div>

      <ComparisonSheet
        open={isComparisonOpen}
        items={comparisonItems}
        publishedItems={presentationBoardItems}
        universeCode={boardUniverseCode}
        onChangeItems={changeComparisonItems}
        sharedDate={isComparisonDate(requestedComparisonDate) && parseComparisonIds(requestedComparison).length === 2 && parseComparisonIds(requestedComparison).every(id => comparisonItems.some(item => item.complexId === id)) ? requestedComparisonDate : null}
        onClose={() => setIsComparisonOpen(false)}
        onRemoveItem={item => changeComparisonItems(comparisonItems.filter(row => row !== item))}
        onClear={() => changeComparisonItems([])}
      />

      <ComplexDetailSheet
        open={!!selectedComplexId}
        complexId={selectedComplexId}
        item={selectedItem}
        detail={selectedDetail}
        loading={isComplexDetailLoading}
        error={complexDetailError}
        onCompare={item => {
          const other = comparisonItems.find(row => row.complexId !== item.complexId && getComparisonFacts([item, row]));
          setComparisonItems(other ? [item, other] : [item]);
          replaceUrlParams(params => { params.delete("complexId"); params.delete("compare"); params.delete("compareWith"); params.delete("comparisonDate"); params.delete("comparisonEvent"); });
          setSelectedComplexId(null);
          setIsComparisonOpen(true);
        }}
        onClose={() => {
          replaceUrlParams((params) => {
            params.delete("complexId");
          }, "replace");

          setSelectedComplexId(null);
          setComplexDetailError(null);
        }}
      />

      {comparisonItems.length > 0 && !isComparisonOpen && !selectedComplexId && (
        <button
          onClick={() => setIsComparisonOpen(true)}
          className="fixed bottom-6 left-1/2 z-[990] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-2xl border border-slate-700 bg-slate-950/95 px-4 py-3 text-control font-medium text-slate-200 shadow-2xl backdrop-blur transition hover:border-cyan-400/30 hover:text-cyan-300"
        >
          <span role="status">{comparisonItems.length === 1 ? `${comparisonItems[0].name} 선택됨 · 비교할 단지를 하나 더 골라주세요` : "2/2개 선택 · 비교 다시 열기"}</span>
        </button>
      )}
    </>
  );
}
