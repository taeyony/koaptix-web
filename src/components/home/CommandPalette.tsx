"use client";
import { PriceOrigin } from "./PriceOrigin";
import { useReleaseState } from "../../hooks/useReleaseState";
import { formatMarketCapKrw } from "../../lib/formatters";
import { ComplexFactsLink } from "./ComplexFactsLink";
import { isRegionalQuery, regionDirectoryHref } from "../../lib/koaptix/jeonnamGwangju";
import { SearchProgress } from "./SearchProgress";
import { usePublicationRefreshKey } from "./PublicationAutoRefresh";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  DiscoveryCandidate,
  RankingItem,
} from "../../lib/koaptix/types";
import type {
  RegionAliasApiMetadata,
  RegionClarificationChoice,
  RegionResolutionResult,
} from "../../lib/koaptix/regionAliasV1.types";
import { BetaDisclosure } from "./BetaDisclosure";
import { DISCOVERY_SEARCH_REQUEST_TIMEOUT_MS, SEARCH_NAME_LOOKUP_INCOMPLETE, SEARCH_PARTIAL_RESULTS_MESSAGE } from "../../lib/koaptix/discoverySearch";
import {
  DEFAULT_UNIVERSE_CODE,
  getSearchUniverseRegistry,
  resolveUniverseRequest,
  type KnownUniverseCode,
} from "../../lib/koaptix/universes";

interface CommandPaletteProps {
  items: RankingItem[];
  initialUniverseCode?: string;
}

type SearchApiResponse = RegionAliasApiMetadata & {
  ok?: boolean;
  degraded?: boolean;
  universeCode?: string;
  localItems?: RankingItem[];
  globalItems?: RankingItem[];
  discoveryCandidates?: DiscoveryCandidate[];
  message?: string;
};

type SearchResultPayload = {
  localItems: RankingItem[];
  globalItems: RankingItem[];
  discoveryCandidates: DiscoveryCandidate[];
  regionResolution: RegionResolutionResult | null;
  clarificationChoices: RegionClarificationChoice[];
  warnings: string[];
};

type RegionSearchResult = {
  code: KnownUniverseCode;
  label: string;
  displayLabel: string;
};

const SEARCH_API = (query: string, universeCode: string, limit = 12) =>
  `/api/search?q=${encodeURIComponent(query)}&universe_code=${encodeURIComponent(
    universeCode,
  )}&limit=${limit}`;

const MAX_REGION_SEARCH_RESULTS = 4;

const SGG_CODE_PREFIX_LABELS: Record<string, string> = {
  "11": "서울특별시",
  "26": "부산광역시",
  "27": "대구광역시",
  "28": "인천광역시",
  "29": "광주광역시",
  "30": "대전광역시",
  "31": "울산광역시",
  "36": "세종특별자치시",
  "41": "경기도",
  "42": "강원도",
  "43": "충청북도",
  "44": "충청남도",
  "45": "전라북도",
  "46": "전라남도",
  "47": "경상북도",
  "48": "경상남도",
  "50": "제주특별자치도",
  "51": "강원특별자치도",
  "52": "전북특별자치도",
};

function normalizeRegionSearchText(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function getAdministrativeShortLabel(label: string) {
  return label
    .replace(/특별자치도|특별자치시|특별시|광역시|자치도|자치시/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getRegionSearchTerms(label: string, code: string) {
  const administrativeShortLabel = getAdministrativeShortLabel(label);

  return Array.from(
    new Set([
      label,
      label.replace(/\s+/g, ""),
      administrativeShortLabel,
      administrativeShortLabel.replace(/\s+/g, ""),
      code,
    ]),
  ).map(
    normalizeRegionSearchText,
  );
}

function hasAdministrativeContext(label: string) {
  return (
    /\s/.test(label.trim()) ||
    /특별자치도|특별자치시|특별시|광역시/.test(label)
  );
}

function getSggCodePrefixLabel(code: string) {
  if (!code.startsWith("SGG_")) return null;
  return SGG_CODE_PREFIX_LABELS[code.slice(4, 6)] ?? null;
}

function getRegionSearchDisplayLabel(label: string, code: string) {
  if (hasAdministrativeContext(label)) return label;

  const prefixLabel = getSggCodePrefixLabel(code);
  if (!prefixLabel) return label;

  return `${prefixLabel} ${label}`;
}

function getAdministrativeSearchShortLabel(label: string) {
  return label
    .replace(/특별자치도|특별자치시|특별시|광역시|자치시|시/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getRegionSearchPhrasesForScore(label: string, code: string) {
  const displayLabel = getRegionSearchDisplayLabel(label, code);
  const shortLabel = getAdministrativeSearchShortLabel(label);
  const shortDisplayLabel = getAdministrativeSearchShortLabel(displayLabel);

  return Array.from(
    new Set([
      label,
      displayLabel,
      shortLabel,
      shortDisplayLabel,
      code,
      ...getRegionSearchTerms(label, code),
    ]),
  );
}

function getLastAdministrativeToken(value: string) {
  const tokens = value.trim().split(/\s+/).filter(Boolean);
  return tokens[tokens.length - 1] ?? value.trim();
}

function getRegionAdministrativeTokensForScore(label: string, code: string) {
  return Array.from(
    new Set(
      getRegionSearchPhrasesForScore(label, code)
        .filter((phrase) => !phrase.toUpperCase().startsWith("SGG_"))
        .map(getLastAdministrativeToken)
        .filter(Boolean),
    ),
  );
}

function isShortAdministrativeQuery(normalizedQuery: string) {
  return (
    normalizedQuery.length <= 3 &&
    (normalizedQuery.endsWith("구") ||
      normalizedQuery.endsWith("군") ||
      normalizedQuery.endsWith("시"))
  );
}

function scoreRegionSearchResult(
  label: string,
  code: string,
  normalizedQuery: string,
) {
  const normalizedPhrases = getRegionSearchPhrasesForScore(label, code).map(
    normalizeRegionSearchText,
  );
  const normalizedTokens = getRegionAdministrativeTokensForScore(label, code).map(
    normalizeRegionSearchText,
  );
  const normalizedOriginalPhrases = [
    label,
    getAdministrativeSearchShortLabel(label),
  ].map(normalizeRegionSearchText);

  if (normalizeRegionSearchText(code) === normalizedQuery) return 1000;
  if (normalizedPhrases.some((phrase) => phrase === normalizedQuery)) return 900;
  if (normalizedTokens.some((token) => token === normalizedQuery)) return 850;

  if (
    normalizedOriginalPhrases.some((phrase) =>
      phrase.startsWith(normalizedQuery),
    )
  ) {
    return 750;
  }

  if (normalizedPhrases.some((phrase) => phrase.startsWith(normalizedQuery))) {
    return 700;
  }

  if (isShortAdministrativeQuery(normalizedQuery)) return null;

  if (normalizedPhrases.some((phrase) => phrase.includes(normalizedQuery))) {
    return 200;
  }

  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isRegionClarificationChoice(
  value: unknown,
): value is RegionClarificationChoice {
  if (!isRecord(value)) return false;

  return (
    isNonEmptyString(value.canonicalRegionCode) &&
    isNonEmptyString(value.qualifiedNameKo) &&
    (value.regionLevel === "country" ||
      value.regionLevel === "sido" ||
      value.regionLevel === "sigungu") &&
    (value.compatibility === "COMPATIBLE" ||
      value.compatibility === "INCOMPATIBLE" ||
      value.compatibility === "UNKNOWN") &&
    isNonEmptyString(value.replacementQuery)
  );
}

function hasMatchingClarificationChoices(
  left: RegionClarificationChoice[],
  right: RegionClarificationChoice[],
): boolean {
  return (
    left.length === right.length &&
    left.every((choice, index) => {
      const other = right[index];
      return (
        choice.canonicalRegionCode === other.canonicalRegionCode &&
        choice.qualifiedNameKo === other.qualifiedNameKo &&
        choice.regionLevel === other.regionLevel &&
        choice.compatibility === other.compatibility &&
        choice.replacementQuery === other.replacementQuery
      );
    })
  );
}

export function readCurrentSearchClarificationResult(
  response: Response,
  json: SearchApiResponse,
): SearchResultPayload | null {
  const resolution = json.regionResolution;
  const choices = json.clarificationChoices;
  const warnings = json.warnings;

  if (
    response.status !== 409 ||
    json.ok !== false ||
    !resolution ||
    !Array.isArray(choices) ||
    choices.length === 0 ||
    !choices.every(isRegionClarificationChoice) ||
    !Array.isArray(resolution.candidateChoices) ||
    !resolution.candidateChoices.every(isRegionClarificationChoice) ||
    !hasMatchingClarificationChoices(choices, resolution.candidateChoices) ||
    !Array.isArray(json.localItems) ||
    json.localItems.length !== 0 ||
    !Array.isArray(json.globalItems) ||
    json.globalItems.length !== 0 ||
    !Array.isArray(json.discoveryCandidates) ||
    json.discoveryCandidates.length !== 0 ||
    !Array.isArray(warnings) ||
    !warnings.every((warning) => typeof warning === "string") ||
    resolution.rankedSearchAllowed !== false ||
    resolution.discoverySearchAllowed !== false ||
    resolution.globalFallbackAllowed !== false
  ) {
    return null;
  }

  const isCurrentClarificationState =
    (resolution.state === "UNIVERSE_CONFLICT" &&
      resolution.reasonCode ===
        "SELECTED_UNIVERSE_OUTSIDE_RESOLVED_REGION") ||
    (resolution.state === "AMBIGUOUS" &&
      (resolution.reasonCode === "TERMINAL_NAME_COLLISION" ||
        resolution.reasonCode === "COMPACT_KEY_COLLISION" ||
        resolution.reasonCode === "MULTIPLE_EXPLICIT_REGION_TOKENS"));

  if (!isCurrentClarificationState) return null;

  return {
    localItems: [],
    globalItems: [],
    discoveryCandidates: [],
    regionResolution: resolution,
    clarificationChoices: choices,
    warnings,
  };
}

async function readSearchResult(
  input: string,
  signal: AbortSignal,
): Promise<SearchResultPayload> {
  const response = await fetch(input, {
    method: "GET",
    cache: "no-store",
    signal,
  });

  const json = (await response.json()) as SearchApiResponse;
  const clarificationResult = readCurrentSearchClarificationResult(
    response,
    json,
  );

  if (clarificationResult) return clarificationResult;

  if (!response.ok || json.ok !== true || json.degraded) {
    throw new Error(
      "검색을 불러오지 못했어요. 단지가 없다는 뜻은 아니에요. 잠시 후 다시 검색해 주세요.",
    );
  }

  return {
    localItems: json.localItems ?? [],
    globalItems: json.globalItems ?? [],
    discoveryCandidates: json.discoveryCandidates ?? [],
    regionResolution: json.regionResolution ?? null,
    clarificationChoices: json.clarificationChoices ?? [],
    warnings: json.warnings ?? [],
  };
}

export function CommandPalette({
  items,
  initialUniverseCode = DEFAULT_UNIVERSE_CODE,
}: CommandPaletteProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const publicationKey = usePublicationRefreshKey();

  const rawUniverseCode = searchParams
    ? searchParams.get("universe")
    : initialUniverseCode;
  const universeResolution = resolveUniverseRequest(rawUniverseCode, {
    capability: "search",
  });
  const requestedUniverseCode = universeResolution.requestedUniverseCode;
  const effectiveUniverseCode = universeResolution.universeUnavailable
    ? null
    : universeResolution.renderedUniverseCode;
  const universeBoundaryMessage = universeResolution.universeUnavailable
    ? universeResolution.reason === "invalid_or_unknown_universe"
      ? `Invalid universe request: ${requestedUniverseCode}`
      : `Universe is not available for search: ${
          universeResolution.registryItem?.label ?? requestedUniverseCode
        }`
    : null;

  const [isOpen, setIsOpen] = useReleaseState("palette:open", false);
  const [query, setQuery] = useReleaseState("palette:query", "");
  const [localItems, setLocalItems] = useState<RankingItem[]>([]);
  const [globalItems, setGlobalItems] = useState<RankingItem[]>([]);
  const [discoveryCandidates, setDiscoveryCandidates] = useState<
    DiscoveryCandidate[]
  >([]);
  const [regionResolution, setRegionResolution] =
    useState<RegionResolutionResult | null>(null);
  const [clarificationChoices, setClarificationChoices] = useState<
    RegionClarificationChoice[]
  >([]);
  const [regionWarnings, setRegionWarnings] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResultUniverseCode, setSearchResultUniverseCode] = useState<
    string | null
  >(null);
  const [searchResultKey, setSearchResultKey] = useState<string | null>(null);
  const [searchRetry, setSearchRetry] = useState(0);
  const searchKey = `${effectiveUniverseCode}::${query.trim().toLowerCase()}::${publicationKey}`;
  const [searchActivityUniverseCode, setSearchActivityUniverseCode] = useState<
    string | null
  >(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const cacheRef = useRef<Record<string, SearchResultPayload>>({});

  const replaceUrlParams = useCallback(
    (
      updater: (params: URLSearchParams) => void,
      mode: "replace" | "push" = "replace",
    ) => {
      if (typeof window === "undefined") return;

      const params = new URLSearchParams(window.location.search);
      updater(params);

      const nextQuery = params.toString();
      const nextUrl = nextQuery ? `${pathname}?${nextQuery}` : pathname;

      if (mode === "push") {
        window.history.pushState(null, "", nextUrl);
      } else {
        window.history.replaceState(null, "", nextUrl);
      }

      window.dispatchEvent(new PopStateEvent("popstate"));
    },
    [pathname],
  );

  const localFallbackItems = useMemo(() => {
    if (universeResolution.universeUnavailable) return [];

    const q = query.trim().toLowerCase();
    if (!q) return [];

    return items
      .filter((item) => {
        const itemUniverseCode = item.universeCode ?? item.universe_code;
        if (itemUniverseCode && effectiveUniverseCode) {
          const itemUniverseResolution = resolveUniverseRequest(
            itemUniverseCode,
            { capability: "search" },
          );

          if (
            itemUniverseResolution.universeUnavailable ||
            itemUniverseResolution.renderedUniverseCode !==
              effectiveUniverseCode
          ) {
            return false;
          }
        }

        return (
          item.name.toLowerCase().includes(q) ||
          item.sigunguName?.toLowerCase().includes(q) ||
          item.legalDongName?.toLowerCase().includes(q) ||
          item.locationLabel?.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [
    effectiveUniverseCode,
    items,
    query,
    universeResolution.universeUnavailable,
  ]);

  const regionSearchResults = useMemo<RegionSearchResult[]>(() => {
    if (universeResolution.universeUnavailable) return [];

    const normalizedQuery = normalizeRegionSearchText(query);
    if (normalizedQuery.length < 2) return [];

    return getSearchUniverseRegistry()
      .filter((universe) => universe.scope === "SIGUNGU")
      .map((universe) => {
        const score = scoreRegionSearchResult(
          universe.label,
          universe.code,
          normalizedQuery,
        );

        if (score === null) return null;

        return {
          code: universe.code,
          label: universe.label,
          displayLabel: getRegionSearchDisplayLabel(
            universe.label,
            universe.code,
          ),
          order: universe.order,
          score,
        };
      })
      .filter(
        (
          result,
        ): result is RegionSearchResult & { order: number; score: number } =>
          result !== null,
      )
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, MAX_REGION_SEARCH_RESULTS)
      .map(({ code, label, displayLabel }) => ({
        code,
        label,
        displayLabel,
      }));
  }, [query, universeResolution.universeUnavailable]);

  useEffect(() => {
    if (!isOpen) {
      // Reopening also rechecks discovery inputs repaired before a new publication.
      cacheRef.current = {};
      return;
    }

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isMetaK =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const isEsc = event.key === "Escape";

      if (isMetaK) {
        event.preventDefault();
        setSearchResultKey(null);
        setIsOpen((prev) => !prev);
      }

      if (isEsc) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (universeResolution.universeUnavailable || !effectiveUniverseCode) {
      const clearId = window.setTimeout(() => {
        setLocalItems([]);
        setGlobalItems([]);
        setDiscoveryCandidates([]);
        setRegionResolution(null);
        setClarificationChoices([]);
        setRegionWarnings([]);
        setSearchError(null);
        setSearchResultUniverseCode(null);
        setSearchActivityUniverseCode(null);
        setIsSearching(false);
      }, 0);

      return () => {
        window.clearTimeout(clearId);
      };
    }

    if (!isOpen) return;

    const q = query.trim();
    if (q.length < 2) {
      setLocalItems([]);
      setGlobalItems([]);
      setDiscoveryCandidates([]);
      setRegionResolution(null);
      setClarificationChoices([]);
      setRegionWarnings([]);
      setSearchError(null);
      setSearchResultUniverseCode(null);
      setSearchActivityUniverseCode(null);
      setIsSearching(false);
      return;
    }

    const cacheKey = searchKey;
    const cached = cacheRef.current[cacheKey];
    if (cached) {
      setLocalItems(cached.localItems);
      setGlobalItems(cached.globalItems);
      setDiscoveryCandidates(cached.discoveryCandidates);
      setRegionResolution(cached.regionResolution);
      setClarificationChoices(cached.clarificationChoices);
      setRegionWarnings(cached.warnings);
      setSearchError(null);
      setSearchResultUniverseCode(effectiveUniverseCode);
      setSearchResultKey(cacheKey);
      setSearchActivityUniverseCode(null);
      setIsSearching(false);
      return;
    }

    setRegionResolution(null);
    setClarificationChoices([]);
    setRegionWarnings([]);

    const controller = new AbortController();
    let cancelled = false;
    let timedOut = false;

    let fetchTimeoutId: number | undefined;

    const timer = window.setTimeout(async () => {
      setSearchActivityUniverseCode(effectiveUniverseCode);
      setIsSearching(true);
      setSearchError(null);

      fetchTimeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, DISCOVERY_SEARCH_REQUEST_TIMEOUT_MS);

      try {
        const next = await readSearchResult(
          SEARCH_API(q, effectiveUniverseCode, 12),
          controller.signal,
        );

        if (cancelled) return;

        if (!next.warnings.includes(SEARCH_NAME_LOOKUP_INCOMPLETE)) cacheRef.current[cacheKey] = next;
        setLocalItems(next.localItems);
        setGlobalItems(next.globalItems);
        setDiscoveryCandidates(next.discoveryCandidates);
        setRegionResolution(next.regionResolution);
        setClarificationChoices(next.clarificationChoices);
        setRegionWarnings(next.warnings);
        setSearchResultUniverseCode(effectiveUniverseCode);
        setSearchResultKey(cacheKey);
      } catch (error) {
        if (cancelled || (!timedOut && controller.signal.aborted)) return;

        const message = timedOut
          ? "검색 시간 초과"
          : error instanceof Error
            ? error.message
            : "검색 실패";

        if (timedOut) {
          console.warn("[CommandPalette] search fetch timed out", {
            urlUniverseCode: effectiveUniverseCode,
            q,
          });
        } else {
          console.error("[CommandPalette] search failed", {
            urlUniverseCode: effectiveUniverseCode,
            q,
            message,
          });
        }

        setSearchError(message);
        setLocalItems([]);
        setGlobalItems([]);
        setDiscoveryCandidates([]);
        setRegionResolution(null);
        setClarificationChoices([]);
        setRegionWarnings([]);
        setSearchResultUniverseCode(effectiveUniverseCode);
        setSearchResultKey(cacheKey);
      } finally {
        if (fetchTimeoutId !== undefined) window.clearTimeout(fetchTimeoutId);
        if (!cancelled) {
          setIsSearching(false);
          setSearchActivityUniverseCode(null);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
      if (fetchTimeoutId !== undefined) window.clearTimeout(fetchTimeoutId);
    };
  }, [
    effectiveUniverseCode,
    isOpen,
    query,
    searchKey,
    searchRetry,
    universeResolution.universeUnavailable,
  ]);

  const hasCurrentSearchResultScope =
    effectiveUniverseCode !== null &&
    searchResultKey === searchKey &&
    searchResultUniverseCode === effectiveUniverseCode;
  const currentIsSearching =
    isOpen && effectiveUniverseCode !== null && query.trim().length >= 2 &&
    (!hasCurrentSearchResultScope ||
      (isSearching && searchActivityUniverseCode === effectiveUniverseCode));
  const currentSearchError = hasCurrentSearchResultScope ? searchError : null;
  const currentRegionResolution = hasCurrentSearchResultScope
    ? regionResolution
    : null;
  const currentClarificationChoices = hasCurrentSearchResultScope
    ? clarificationChoices
    : [];
  const currentRegionWarnings = hasCurrentSearchResultScope
    ? regionWarnings
    : [];

  const visibleLocalItems = useMemo(() => {
    if (universeResolution.universeUnavailable) return [];
    if (query.trim().length < 2) {
      return localFallbackItems;
    }
    return hasCurrentSearchResultScope ? localItems : [];
  }, [
    hasCurrentSearchResultScope,
    localFallbackItems,
    localItems,
    query,
    universeResolution.universeUnavailable,
  ]);

  const visibleGlobalItems = useMemo(() => {
    if (universeResolution.universeUnavailable) return [];
    if (query.trim().length < 2) return [];
    return hasCurrentSearchResultScope ? globalItems : [];
  }, [
    globalItems,
    hasCurrentSearchResultScope,
    query,
    universeResolution.universeUnavailable,
  ]);

  const visibleDiscoveryCandidates = useMemo(() => {
    if (universeResolution.universeUnavailable) return [];
    if (query.trim().length < 2) return [];
    return hasCurrentSearchResultScope ? discoveryCandidates : [];
  }, [
    discoveryCandidates,
    hasCurrentSearchResultScope,
    query,
    universeResolution.universeUnavailable,
  ]);

  const hasRankedSearchResults =
    visibleLocalItems.length > 0 || visibleGlobalItems.length > 0;
  const hasDiscoveryCandidates = visibleDiscoveryCandidates.length > 0;

  const rankingSearchHref = useMemo(() => {
    if (isRegionalQuery(query)) return regionDirectoryHref(query);
    if (!effectiveUniverseCode) return null;

    const params = new URLSearchParams();
    params.set("universe", effectiveUniverseCode);

    const q = query.trim();
    if (q) {
      params.set("q", q);
    }

    return `/ranking?${params.toString()}`;
  }, [effectiveUniverseCode, query]);

  const handleSelectItem = useCallback(
    (item: RankingItem) => {
      const selected = resolveUniverseRequest(item.universeCode || effectiveUniverseCode, { capability: "search" });
      if (selected.universeUnavailable) return;
      replaceUrlParams((params) => {
        if (
          selected.renderedUniverseCode !== DEFAULT_UNIVERSE_CODE
        ) {
          params.set("universe", selected.renderedUniverseCode);
        } else {
          params.delete("universe");
        }

        params.set("complexId", item.complexId);
      }, "push");

      setIsOpen(false);
    },
    [effectiveUniverseCode, replaceUrlParams],
  );

  const handleOpenRankingSearch = useCallback(() => {
    if (!rankingSearchHref) return;
    router.push(rankingSearchHref);
    setIsOpen(false);
  }, [rankingSearchHref, router]);

  const handleSelectRegionResult = useCallback(
    (result: RegionSearchResult) => {
      const params = new URLSearchParams();
      params.set("universe", result.code);

      router.push(`/ranking?${params.toString()}`);
      setIsOpen(false);
    },
    [router],
  );

  const handleSelectClarification = useCallback(
    (choice: RegionClarificationChoice) => {
      if (choice.compatibility === "INCOMPATIBLE") return;
      setQuery(choice.replacementQuery);
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [],
  );

  const hasRegionResolutionBlock =
    !universeResolution.universeUnavailable &&
    (currentRegionResolution?.state === "AMBIGUOUS" ||
      currentRegionResolution?.state === "UNIVERSE_CONFLICT");

  const renderDiscoveryCandidateCard = (candidate: DiscoveryCandidate) => (
    <ComplexFactsLink key={candidate.discoveryId} id={candidate.complexId} name={candidate.displayName} location={candidate.regionLabel} summary={candidate} testId="command-discovery-candidate-card" />
  );

  const renderResultCard = (item: RankingItem) => (
    <button
      key={`${item.universeCode ?? "KOREA_ALL"}::${item.complexId}`}
      type="button"
      onClick={() => handleSelectItem(item)}
      data-testid="command-result-card"
      data-complex-id={item.complexId}
      data-universe-code={item.universeCode ?? item.universe_code ?? ""}
      className="group flex w-full items-start justify-between rounded-2xl border border-slate-800 bg-[#0f1620] px-4 py-4 text-left transition hover:border-cyan-500/30 hover:bg-[#111b27]"
    >
      <div className="min-w-0 pr-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-slate-700 px-2 py-0.5 text-caption text-slate-400">
            #{item.rank_all ?? item.rank ?? "-"}
          </span>
          <span className="truncate text-section font-semibold leading-none text-white">
            {item.name}
          </span>
        </div>

        <p className="mt-2 truncate text-sm text-slate-400">
          {item.locationLabel || `${item.sigunguName ?? ""} ${item.legalDongName ?? ""}`}
          {" · "}
          단지번호 {item.complexId}
        </p>
        {item.snapshotDate ? <p className="mt-1 text-caption text-slate-400">{item.universeName || item.universeCode} · {item.snapshotDate} 기준</p> : null}
      </div>

      <div className="shrink-0 text-right">
        <p className="text-caption uppercase tracking-label text-slate-500">
          추정 시가총액
        </p>
        <p className="mt-1 text-3xl font-semibold text-slate-100">
          {formatMarketCapKrw(item.marketCapKrw || (item.marketCapTrillionKrw ?? 0) * 1_000_000_000_000)}
        </p>
              {item.marketCapKrw > 0 && <PriceOrigin row={item} />}
      </div>
    </button>
  );

  const renderRegionResultCard = (result: RegionSearchResult) => (
    <button
      key={`region::${result.code}`}
      type="button"
      onClick={() => handleSelectRegionResult(result)}
      data-testid="command-region-result-card"
      data-universe-code={result.code}
      className="group flex w-full items-center justify-between rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-4 text-left transition hover:border-emerald-400/40 hover:bg-emerald-500/15"
    >
      <div className="min-w-0 pr-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-emerald-400/30 px-2 py-0.5 text-caption font-semibold uppercase tracking-label text-emerald-300">
            지역
          </span>
          <span className="truncate text-section font-semibold leading-none text-white">
            {result.displayLabel}
          </span>
        </div>

        <p className="mt-2 truncate text-sm text-emerald-100/70">
          지역별 랭킹
          {result.displayLabel !== result.label ? ` - ${result.label}` : ""}
          {" - 지역별 랭킹 보기"}
        </p>
      </div>

      <div className="shrink-0 text-right text-caption font-semibold uppercase tracking-label text-emerald-300/80">
        보기 ↗
      </div>
    </button>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => { setSearchResultKey(null); setIsOpen(true); }}
        data-testid="command-palette-open"
        className="relative z-[980] ml-auto mr-2 mt-1 flex min-h-11 w-fit items-center rounded-full border border-slate-700 bg-slate-950/95 px-4 py-2 text-xs font-medium text-slate-200 shadow-2xl backdrop-blur transition hover:border-cyan-400/30 hover:text-cyan-300"
      >
        단지·지역 검색
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-sm"
          data-requested-universe-code={requestedUniverseCode}
          data-universe-resolution-status={
            universeResolution.universeResolutionStatus
          }
          data-universe-unavailable={
            universeResolution.universeUnavailable ? "true" : "false"
          }
        >
          <div className="mx-auto mt-24 w-[92%] max-w-[820px] rounded-[28px] border border-cyan-500/20 bg-[#0b1118]/95 shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_24px_80px_rgba(0,0,0,0.55)]">
            <div className="border-b border-slate-800/80 px-6 py-5">
              <p className="text-caption uppercase tracking-label text-cyan-300/80">
                우리 아파트 찾기
              </p>

              <div className="mt-4 flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-cyan-500/20 bg-cyan-500/10 text-cyan-300">
                  🔎
                </div>

                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  data-testid="command-palette-input"
                  placeholder="아파트명, 동네명, 시군구를 입력하세요."
                  className="h-12 w-full rounded-2xl border border-slate-700 bg-black/30 px-4 text-lg text-white outline-none transition focus:border-cyan-400/50"
                />

                <button
                  type="button"
                  onClick={handleOpenRankingSearch}
                  data-testid="command-open-ranking-search"
                  disabled={!rankingSearchHref}
                  className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs uppercase tracking-label text-cyan-300 transition hover:border-cyan-400/50 hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-900/60 disabled:text-slate-500"
                >
                  전체 랭킹
                </button>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-xl border border-slate-700 px-3 py-2 text-xs uppercase tracking-label text-slate-400 transition hover:border-slate-500 hover:text-white"
                >
                  닫기
                </button>
              </div>
            </div>

            <div className="px-6 py-4">
              {isRegionalQuery(query) && <a className="ko-text-link mb-4 inline-block" href={regionDirectoryHref(query)}>전남광주통합특별시 공개 단지에서 찾기</a>}
              {(query.trim().length < 2) && (
                <div className="mb-4 rounded-2xl border border-slate-800 bg-black/20 px-4 py-3 text-sm text-slate-400">
                  두 글자 이상 입력하면 선택한 지역에서 먼저 찾고, 다른 지역의 공개 결과도 함께 찾아드려요.
                </div>
              )}

              {query.trim().length >= 2 &&
                regionSearchResults.length > 0 &&
                !currentIsSearching &&
                !hasRegionResolutionBlock && (
                <div className="mb-4">
                  <div className="mb-3 flex items-center justify-between text-caption uppercase tracking-label text-emerald-300/80">
                    <span>지역 바로가기</span>
                    <span>{regionSearchResults.length}개</span>
                  </div>
                  <div className="space-y-3">
                    {regionSearchResults.map(renderRegionResultCard)}
                  </div>
                </div>
              )}

              {query.trim().length >= 2 &&
                !universeResolution.universeUnavailable &&
                (hasRegionResolutionBlock || currentRegionWarnings.length > 0) && (
                  <div
                    data-testid="command-palette-region-resolution"
                    className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
                  >
                    <p className="font-semibold">
                      {currentRegionResolution?.state === "UNIVERSE_CONFLICT"
                        ? "입력한 지역이 현재 선택한 검색 범위와 다릅니다."
                        : currentRegionResolution?.state === "AMBIGUOUS"
                          ? "어느 지역인지 한 번 더 선택해 주세요."
                          : currentRegionWarnings.includes(SEARCH_NAME_LOOKUP_INCOMPLETE)
                            ? SEARCH_PARTIAL_RESULTS_MESSAGE
                            : "지역 해석 없이 기존 검색 결과를 표시합니다."}
                    </p>
                    {currentClarificationChoices.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {currentClarificationChoices.map((choice) => (
                          <button
                            key={choice.canonicalRegionCode}
                            type="button"
                            disabled={choice.compatibility === "INCOMPATIBLE"}
                            aria-label={`${choice.qualifiedNameKo} 지역으로 검색어 구체화`}
                            onClick={() => handleSelectClarification(choice)}
                            className="rounded-lg border border-amber-300/30 px-3 py-1.5 text-left text-xs text-amber-50 transition hover:bg-amber-300/10 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {choice.qualifiedNameKo}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              {universeBoundaryMessage ? (
                <div
                  data-testid="command-palette-universe-unavailable"
                  className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-5 py-8 text-center text-amber-100"
                >
                  {universeBoundaryMessage}
                </div>
              ) : currentIsSearching ? (
                <div aria-busy="true" className="rounded-2xl border border-[var(--ko-border)] bg-surface py-3"><SearchProgress /></div>
              ) : currentSearchError ? (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-8 text-center text-rose-300">
                  <p role="status">{currentSearchError}</p>
                  <button type="button" className="ko-text-link mt-3 min-h-11" onClick={() => {
                    setSearchResultKey(null);
                    setSearchRetry((value) => value + 1);
                  }}>검색 다시 시도</button>
                </div>
              ) : query.trim().length < 2 ? (
                <div className="space-y-3">
                  {visibleLocalItems.length > 0 ? (
                    <>
                      <div className="mb-2 flex items-center justify-between text-caption uppercase tracking-label text-slate-500">
                        <span>선택한 지역의 랭킹 미리보기</span>
                        <span>{visibleLocalItems.length}개</span>
                      </div>
                      <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                        {visibleLocalItems.map(renderResultCard)}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-2xl border border-slate-800 bg-black/20 px-5 py-8 text-center text-slate-400">
                      아파트 이름이나 지역을 두 글자 이상 입력해 보세요.
                    </div>
                  )}
                </div>
              ) : hasRankedSearchResults || hasDiscoveryCandidates ? (
                <div className="max-h-[520px] space-y-5 overflow-y-auto pr-1">
                  {!hasRankedSearchResults && hasDiscoveryCandidates && (
                    <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-100/85">
                      단지는 찾았어요. 순위를 보여드리기 위한 자료를 확인 중이에요.
                    </div>
                  )}

                  {visibleLocalItems.length > 0 && (
                    <div>
                      <div className="mb-3 flex items-center justify-between text-caption uppercase tracking-label text-cyan-300/80">
                        <span>선택한 지역에서 찾았어요</span>
                        <span>{visibleLocalItems.length}개</span>
                      </div>
                      <div className="space-y-3">
                        {visibleLocalItems.map(renderResultCard)}
                      </div>
                    </div>
                  )}

                  {visibleGlobalItems.length > 0 && (
                    <div>
                      <div className="mb-3 flex items-center justify-between text-caption uppercase tracking-label text-slate-400">
                        <span>전국 결과</span>
                        <span>{visibleGlobalItems.length}개</span>
                      </div>
                      <div className="space-y-3">
                        {visibleGlobalItems.map(renderResultCard)}
                      </div>
                    </div>
                  )}

                  {visibleDiscoveryCandidates.length > 0 && (
                    <div>
                      <div className="mb-3 flex items-center justify-between text-caption uppercase tracking-label text-amber-200/80">
                        <span>순위 확인 중인 단지</span>
                        <span>{visibleDiscoveryCandidates.length}개</span>
                      </div>
                      <div className="space-y-3">
                        {visibleDiscoveryCandidates.map(renderDiscoveryCandidateCard)}
                      </div>

                    </div>
                  )}
                </div>
              ) : hasRegionResolutionBlock || regionSearchResults.length > 0 ? (
                null
              ) : (
                <div className="space-y-2 rounded-2xl border border-slate-800 bg-black/20 px-5 py-8 text-center text-slate-400">
                  <p>현재 검색 범위에서 단지를 찾지 못했어요.</p>
                  <p>
                    공개 순위가 없는 단지도 지역을 먼저 선택하거나
                    지역명과 단지명을 함께 입력해 찾아보세요.
                  </p>
                  <p>결과가 없다고 실제 단지가 없다는 뜻은 아니에요.</p>
                </div>
              )}
            </div>

            <div className="border-t border-slate-800/80 px-6 py-3">
              <BetaDisclosure variant="search" />
              <p className="mt-3 break-words text-caption uppercase tracking-label text-slate-500 [overflow-wrap:break-word] sm:text-caption">
                ↑ ↓ 이동 · Enter 상세 보기 · Esc 닫기 · Ctrl/⌘ + K 검색 열기
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
