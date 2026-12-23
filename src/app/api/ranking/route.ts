import { PublicReadUnavailable } from "../../../lib/koaptix/publicReadError";
import { readPublicResponse } from "../../../lib/koaptix/publicationReadCache.server";
import { getPublicationTotals } from "../../../lib/koaptix/publicationTotals";
import { previousWeekDate, verifiedWeeklyRank } from "../../../lib/koaptix/weeklyRankComparison";
import { currentRankingWeek } from "../../../lib/koaptix/weeklyFreshness";
import { readPriceProvenance } from "../../../lib/koaptix/priceProvenance";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

/**
 * Route role marker:
 * - /api/ranking is the /ranking TOP1000 full-board endpoint.
 * - It accepts the canonical universe_code request contract.
 * - Do not merge with /api/rankings; home tactical board uses the capped route.
 */

import {
  buildUniverseResolutionMetadata,
  resolveUniverseRequest,
  type UniverseRequestResolution,
} from "../../../lib/koaptix/universes";
import {
  getExactWeeklyMarketCapComparisonMap,
  getCommonWeeklyRankComparisons,
  WeeklyPredecessorUnavailable,
  getLatestRankBoard,
  fetchRegionFallbackMap,
  toNullableNumber,
} from "../../../lib/koaptix/queries";
import { requireCompletePublishedRankWindow, requireUniformUniverseServicePublication } from "../../../lib/koaptix/currentness";
import { formatPublicLocation, parsePublicAddress, isLegalDongName } from "../../../lib/koaptix/districtIdentity";
import type {
  DbLatestRankBoardWeeklyRow,
  KoaptixUniverseServicePublicationIdentity,
  NullableNumberLike,
  PublishedRankingItem,
  RankMovement,
  RankingItem,
  WeeklyRankComparisonMetadata,
} from "../../../lib/koaptix/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const FULL_DEFAULT_LIMIT = 1000;
const FULL_MAX_LIMIT = 1000;
const ROUTE_LATEST_BOARD_TIMEOUT_MS = 6_000;
const RANKING_CACHE_CONTROL = "private, no-store, max-age=0";

type RankingApiResponse = {
  ok: boolean;
  universeCode: string;
  requestedUniverseCode: string;
  renderedUniverseCode: string;
  requestedLimit: number;
  renderedLimit: number;
  resultCount: number;
  source: "live_latest" | "empty_degraded";
  cacheState: "bypassed" | "miss";
  fallbackMode:
    | "none"
    | "same_universe_empty_degraded";
  fallbackUsed: boolean;
  degraded: boolean;
  latestBoardDate: string | null;
  filters: {
    q: string;
    tier: TierFilterKey;
    complexId: string | null;
  };
  count: number;
  items: PublishedRankingItem[];
  weeklyRankComparison?: WeeklyRankComparisonMetadata;
  message?: string;
};

type PublishedRankingApiResponse = RankingApiResponse &
  KoaptixUniverseServicePublicationIdentity;

type TierFilterKey = "ALL" | "S" | "A" | "B" | "C" | "D";

type RankingBoardRow = DbLatestRankBoardWeeklyRow & {
  id?: number | string | null;
  name?: string | null;
  snapshot_date?: string | null;
  snapshotDate?: string | null;
  sigungu_full_name?: string | null;
  city_name?: string;
  location_search_label?: string | null;
  total_household_count?: NullableNumberLike;
  households?: NullableNumberLike;
  approval_year?: NullableNumberLike;
  recovery_52w?: NullableNumberLike;
  rank_delta_w?: NullableNumberLike;
  rank_delta_7d?: NullableNumberLike;
  previous_rank_all?: NullableNumberLike;
  market_cap_delta_7d?: NullableNumberLike;
  market_cap_delta_pct_7d?: NullableNumberLike;
  rank_movement?: RankMovement | null;
  __koaptixBoardSource?: string | null;
  __koaptixFallbackMode?: string | null;
};

function createRankingRouteSupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function withRouteQueryTimeout<T>(
  promise: PromiseLike<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve(promise), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchRankingLatestBoardForRoute(
  universeCode: string,
  limit: number,
): Promise<RankingBoardRow[]> {
  const supabase = createRankingRouteSupabase();

  const readBoard = (withPriceSource: boolean) => withRouteQueryTimeout(
    supabase
      .from("v_koaptix_latest_board_read_model_published")
      .select(
        `
          generation_id,
          publication_version,
          publication_event_id,
          published_at,
          surface_code,
          snapshot_date,
          universe_code,
          universe_name,
          universe_scope,
          complex_id,
          apt_name_ko,
          sigungu_name,
          legal_dong_name,
          build_year,
          household_count,
          total_household_count,
          recovery_52w,
          rank_all,
          previous_rank_all,
          rank_delta_w,
          rank_movement,
          market_cap_krw,
          market_cap_trillion_krw,
          market_cap_share,
          market_cap_share_pct,
          tier_code,
          tier_label,
          tier_sort,
          is_top1000${withPriceSource ? ",price_labels,valuation_source" : ""}
        `, { count: "exact" },
      )
      .eq("surface_code", "UNIVERSE_SERVICE")
      .eq("universe_code", universeCode)
      .gte("rank_all", 1).lte("rank_all", limit)
      .order("rank_all", { ascending: true })
      .limit(limit),
    ROUTE_LATEST_BOARD_TIMEOUT_MS,
    "RANKING_ROUTE_LATEST_BOARD_LOCAL_TIMEOUT",
  );
  let result = await readBoard(true);
  if (result.error && ["42703", "PGRST204"].includes(result.error.code) && /price_labels|valuation_source/.test(result.error.message)) {
    result = await readBoard(false);
  }
  const { data, error } = result;

  if (error) {
    throw new Error(
      `Failed to fetch v_koaptix_latest_board_read_model_published: ${error.message}`,
    );
  }

  const rows = (data ?? []) as unknown as RankingBoardRow[];
  requireCompletePublishedRankWindow(rows, result.count, limit);
  const identity = requireUniformUniverseServicePublication(rows, universeCode);

  return rows.map((row) => ({
    ...row,
    ...identity,
    history_snapshot_date: row.history_snapshot_date ?? null,
    rank_delta_7d: row.rank_delta_7d ?? null,
    market_cap_delta_7d: row.market_cap_delta_7d ?? null,
    market_cap_delta_pct_7d: row.market_cap_delta_pct_7d ?? null,
    __koaptixBoardSource: "live_latest",
    __koaptixFallbackMode: "none",
    universe_code: row.universe_code ?? universeCode,
    universe_name: row.universe_name ?? null,
    location_search_label: [
      row.sigungu_name ?? null,
      row.legal_dong_name ?? null,
      row.apt_name_ko ?? null,
    ]
      .filter(Boolean)
      .join(" "),
  }));
}

function parseLimit(
  value: string | null,
  fallback: number,
  min = 50,
  max = FULL_MAX_LIMIT,
) {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(Math.trunc(parsed), max));
}

function parseTier(value: string | null): TierFilterKey {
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

function normalizeQuery(value: string | null) {
  return (value ?? "").trim().toLowerCase();
}

function normalizeBoardDate(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const normalized = value.trim();
  if (!normalized) return null;

  const dateMatch = normalized.match(/^\d{4}-\d{2}-\d{2}/);
  return dateMatch ? dateMatch[0] : null;
}

function deriveLatestBoardDate(rows: RankingBoardRow[]): string | null {
  const dates = new Set(
    rows
      .map((row) => normalizeBoardDate(row.snapshot_date ?? row.snapshotDate))
      .filter((date): date is string => date !== null),
  );

  return dates.size === 1 ? Array.from(dates)[0] : null;
}

function normalizeRankMovement(value: unknown): RankMovement | null {
  if (value === "NEW" || value === "UP" || value === "DOWN" || value === "SAME") {
    return value;
  }

  return null;
}

function deriveBoardSource(rows: RankingBoardRow[]): RankingApiResponse["source"] {
  const firstSource = rows
    .map((row) => row.__koaptixBoardSource)
    .find((value): value is string => Boolean(value));

  if (firstSource === "live_latest") {
    return "live_latest";
  }

  return rows.length > 0 ? "live_latest" : "empty_degraded";
}

function deriveFallbackMode(
  source: RankingApiResponse["source"],
): RankingApiResponse["fallbackMode"] {
  if (source === "empty_degraded") {
    return "same_universe_empty_degraded";
  }

  return "none";
}

function buildUnavailableRankingPayload(
  resolution: UniverseRequestResolution,
  options: {
    limit: number;
    q: string;
    tier: TierFilterKey;
    complexId: string | null;
  },
) {
  return {
    ok: false,
    ...buildUniverseResolutionMetadata(resolution),
    requestedLimit: options.limit,
    renderedLimit: 0,
    resultCount: 0,
    source: "empty_degraded",
    cacheState: "miss",
    fallbackMode: "none",
    fallbackUsed: false,
    degraded: false,
    latestBoardDate: null,
    filters: {
      q: options.q,
      tier: options.tier,
      complexId: options.complexId,
    },
    count: 0,
    items: [],
    message: resolution.reason ?? "universe_unavailable",
  } satisfies RankingApiResponse & {
    universeResolutionStatus: string;
    universeUnavailable: boolean;
    reason: string | null;
  };
}

function getRankValue(item: RankingItem): number | null {
  const value = item.rank_all ?? item.rank ?? null;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function matchesTier(item: RankingItem, tier: TierFilterKey) {
  if (tier === "ALL") return true;

  const rank = getRankValue(item);
  if (rank === null) return false;

  if (tier === "S") return rank >= 1 && rank <= 10;
  if (tier === "A") return rank >= 11 && rank <= 50;
  if (tier === "B") return rank >= 51 && rank <= 100;
  if (tier === "C") return rank >= 101 && rank <= 300;
  return rank >= 301 && rank <= 1000;
}

function matchesQuery(item: RankingItem, query: string) {
  if (!query) return true;

  return [
    item.searchText,
    item.name,
    item.apt_name_ko,
    item.sigunguName,
    item.sigungu_name,
    item.legalDongName,
    item.legal_dong_name,
    item.locationLabel,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .includes(query);
}

function toRankingItem(
  row: RankingBoardRow,
  fallbackUniverseCode: string,
): PublishedRankingItem {
  const buildYear = toNullableNumber(row.build_year ?? row.approval_year);
  const households = toNullableNumber(
    row.household_count ?? row.total_household_count ?? row.households,
  );
  const recovery = toNullableNumber(
    row.recovery_52w ?? row.recovery_rate_52w,
  );
  const rank = toNullableNumber(row.rank_all) ?? 0;
  const marketCapKrw = toNullableNumber(row.market_cap_krw) ?? 0;
  const marketCapTrillionKrw = toNullableNumber(
    row.market_cap_trillion_krw,
  );
  const rankDelta7d = toNullableNumber(
    row.rank_delta_w ?? row.rank_delta_7d,
  );
  const marketCapDelta7d = toNullableNumber(row.market_cap_delta_7d);
  const marketCapDeltaPct7d = toNullableNumber(
    row.market_cap_delta_pct_7d,
  );
  const rankMovement = normalizeRankMovement(row.rank_movement);
  const sigunguName = row.sigungu_name ?? "";
  const legalDongName = row.legal_dong_name ?? "";
  const name = row.apt_name_ko ?? row.name ?? "";
  const cityName = row.city_name || parsePublicAddress(row.sigungu_full_name).cityName;
  const locationLabel = formatPublicLocation({ cityName, sigunguName, legalDongName, universeCode: fallbackUniverseCode });
  const searchText = [name, sigunguName, legalDongName, locationLabel]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return {
    generation_id: row.generation_id,
    publication_version: row.publication_version,
    publication_event_id: row.publication_event_id,
    published_at: row.published_at,
    surface_code: "UNIVERSE_SERVICE",
    complexId: String(row.complex_id ?? row.id ?? ""),
    snapshotDate: row.snapshot_date ?? undefined,

    name,
    apt_name_ko: name,

    rank,
    rank_all: rank,

    sigunguName,
    sigungu_name: sigunguName,

    legalDongName,
    legal_dong_name: legalDongName,
    cityName,

    marketCapKrw,
    ...readPriceProvenance(row),
    market_cap_krw: marketCapKrw,

    marketCapTrillionKrw,
    market_cap_trillion_krw: marketCapTrillionKrw,

    locationLabel,
    searchText,

    historySnapshotDate: row.history_snapshot_date ?? null,
    rankDelta7d,
    rank_delta_w: rankDelta7d,
    marketCapDelta7d,
    marketCapDeltaPct7d,
    deltaWindow: "7d",
    rankDelta1d: 0,

    rankMovement,
    rank_movement: rankMovement,

    previousRankAll: toNullableNumber(row.previous_rank_all),
    previous_rank_all: toNullableNumber(row.previous_rank_all),

    highMarketCap52w: toNullableNumber(row.high_market_cap_52w),
    recoveryRate52w: recovery,
    recovery_52w: recovery,

    households,
    household_count: households,

    buildYear,
    build_year: buildYear,

    ageYears: buildYear ? new Date().getFullYear() - buildYear : null,
    age_years: buildYear ? new Date().getFullYear() - buildYear : null,

    universeCode: row.universe_code ?? fallbackUniverseCode,
    universe_code: row.universe_code ?? fallbackUniverseCode,
    universeName: row.universe_name ?? null,
    universe_name: row.universe_name ?? null,
  };
}

export async function GET(request: NextRequest) {
  return readPublicResponse(request, readLive);
}

async function readLive(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;

  const rawUniverseCode =
    searchParams.get("universe_code") ?? searchParams.get("universe");

  const shortComparison = searchParams.get("limit") === "10" && searchParams.get("comparison") === "common"
    && !["q", "tier", "complexId"].some(key => searchParams.has(key));
  const limit = shortComparison ? 10 : parseLimit(
    searchParams.get("limit"),
    FULL_DEFAULT_LIMIT,
    50,
    FULL_MAX_LIMIT,
  );
  const q = normalizeQuery(searchParams.get("q"));
  const tier = parseTier(searchParams.get("tier"));
  const complexId = searchParams.get("complexId")?.trim() || null;
  const universeResolution = resolveUniverseRequest(rawUniverseCode, {
    capability: "ranking",
  });

  if (universeResolution.universeUnavailable) {
    return NextResponse.json(
      buildUnavailableRankingPayload(universeResolution, {
        limit,
        q,
        tier,
        complexId,
      }),
      {
        status: 400,
        headers: { "Cache-Control": RANKING_CACHE_CONTROL },
      },
    );
  }

  const universeCode = universeResolution.renderedUniverseCode;

  try {
    const plain = !q && !complexId && !searchParams.has("tier");
    const home = plain && searchParams.get("view") === "home" && (limit === 10 || limit === 1000);
    const windowed = plain && searchParams.get("view") === "window" && limit < 1000;
    const small = home || windowed || shortComparison;
    async function readRows(count: number) {
      try {
        return await fetchRankingLatestBoardForRoute(universeCode, count);
      } catch {
        return (await getLatestRankBoard(universeCode, count, undefined, { allowReducedLimitFallback: false })) as RankingBoardRow[];
      }
    }
    const fullHome = plain && searchParams.get("view") === "home-full";
    let rows = await readRows(home ? 10 : windowed ? limit + 1 : limit);
    let latestBoardDate = deriveLatestBoardDate(rows);
    // Common-cohort ranks always use the whole current publication.
    if (!home && small && currentRankingWeek(latestBoardDate)) {
      rows = await readRows(1000);
      latestBoardDate = deriveLatestBoardDate(rows);
    }
    const identity = requireUniformUniverseServicePublication(rows, universeCode);
    const visibleRows = small ? rows.slice(0,home ? 10 : limit) : rows;
    const weekly = !small || currentRankingWeek(latestBoardDate);
    const includeCommonComparison = weekly && searchParams.get("comparison") === "common";
    let missingWeeklyPredecessor = false;
    const [weeklyCapComparisonByComplexId, commonComparison, regions, totals] = await Promise.all([
      latestBoardDate && weekly ? getExactWeeklyMarketCapComparisonMap(latestBoardDate, visibleRows) : Promise.resolve(new Map()),
      includeCommonComparison
        ? getCommonWeeklyRankComparisons(rows).catch((error: unknown) => {
            missingWeeklyPredecessor = error instanceof WeeklyPredecessorUnavailable;
            return null;
          })
        : Promise.resolve(null),
      fetchRegionFallbackMap(createRankingRouteSupabase(), visibleRows.map(row => Number(row.complex_id))),
      home || fullHome ? getPublicationTotals(createRankingRouteSupabase(), identity) : null,
    ]);
    const rowsWithWeeklyCap = visibleRows.map((row) => {
      const complexId = row.complex_id == null ? "" : String(row.complex_id);
      const comparison = weeklyCapComparisonByComplexId.get(complexId);
      const region = regions.get(complexId);
      const address = parsePublicAddress(region?.address_jibun);

      return {
        ...row,
        city_name: address.cityName || parsePublicAddress(region?.sigungu_full_name).cityName,
        sigungu_name: row.sigungu_name || region?.sigungu_name || "",
        legal_dong_name: isLegalDongName(row.legal_dong_name) ? row.legal_dong_name : region?.umd_nm || "",
        history_snapshot_date: comparison?.history_snapshot_date ?? null,
        market_cap_delta_7d: comparison?.market_cap_delta_7d ?? null,
        market_cap_delta_pct_7d:
          comparison?.market_cap_delta_pct_7d ?? null,
      };
    });
    const source = deriveBoardSource(rows);
    const fallbackMode = deriveFallbackMode(source);
    const fallbackUsed = fallbackMode !== "none";
    const weeklyRankComparison: WeeklyRankComparisonMetadata | undefined = includeCommonComparison && latestBoardDate ? {
      status: commonComparison ? "ready" : "unavailable",
      basis: "COMMON_COMPLEXES",
      ...(missingWeeklyPredecessor ? { unavailableReason: "NO_WEEKLY_PREDECESSOR" as const } : {}),
      snapshotDate: latestBoardDate,
      previousSnapshotDate: previousWeekDate(latestBoardDate),
      currentPublishedCount: commonComparison?.currentPublishedCount ?? null,
      commonComplexCount: commonComparison?.commonComplexCount ?? null,
    } : undefined;
    const items = rowsWithWeeklyCap
      .map((row) => verifiedWeeklyRank({
        ...toRankingItem(row, universeCode),
        weeklyRankComparison: commonComparison?.comparisons.get(String(row.complex_id)) ?? null,
      }, weeklyRankComparison))
      .filter((item) => matchesTier(item, tier))
      .filter((item) => matchesQuery(item, q));

    const payload: PublishedRankingApiResponse = {
      ...identity,
      ...totals,
      ok: true,
      universeCode,
      requestedUniverseCode: universeCode,
      renderedUniverseCode: universeCode,
      requestedLimit: limit,
      renderedLimit: visibleRows.length,
      ...(windowed ? {hasMore: rows.length > limit} : {}),
      resultCount: items.length,
      source,
      cacheState: "bypassed",
      fallbackMode,
      fallbackUsed,
      degraded: fallbackUsed,
      latestBoardDate,
      weeklyRankComparison,
      filters: {
        q,
        tier,
        complexId,
      },
      count: items.length,
      items,
    };

    if (home) {
      return NextResponse.json({ ...payload, requestedLimit: 10, renderedLimit:items.length, homePreview:true },
        {headers:{"Cache-Control":RANKING_CACHE_CONTROL}});
    }
    return NextResponse.json(payload, {
      headers: { "Cache-Control": RANKING_CACHE_CONTROL },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown ranking error";

    return NextResponse.json(
      {
        ok: false,
        universeCode,
        requestedUniverseCode: universeCode,
        renderedUniverseCode: universeCode,
        requestedLimit: limit,
        renderedLimit: 0,
        resultCount: 0,
        source: "empty_degraded",
        cacheState: "miss",
        fallbackMode: "same_universe_empty_degraded",
        fallbackUsed: true,
        degraded: true,
        latestBoardDate: null,
        filters: {
          q,
          tier,
          complexId,
        },
        count: 0,
        items: [],
        message,
      } satisfies RankingApiResponse,
      {
        status: error instanceof PublicReadUnavailable ? 503 : 500,
        headers: { "Cache-Control": RANKING_CACHE_CONTROL },
      },
    );
  }
}
