import { PublicReadUnavailable, unavailable } from "../../../lib/koaptix/publicReadError";
import { readPublicResponse } from "../../../lib/koaptix/publicationReadCache.server";
/**
 * Tactical map delivery route.
 * KOREA_ALL / macro map은 source of truth 체인을 유지한 채 delivery 최적화로 안정화한다.
 */

import { readPriceProvenance, type MapPeak } from "../../../lib/koaptix/priceProvenance";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  DEFAULT_UNIVERSE_CODE,
  buildUniverseResolutionMetadata,
  getMapUniverseRegistry,
  getUniverseLabel,
  resolveUniverseRequest,
  type UniverseRequestResolution,
} from "../../../lib/koaptix/universes";
import {
  requireUniformUniverseServicePublication,
  type KoaptixPublicationSelectionIdentity,
} from "../../../lib/koaptix/currentness";

import { getExactWeeklyMarketCapComparisonMap } from "../../../lib/koaptix/queries";
import type { DbLatestRankBoardRow } from "../../../lib/koaptix/types";
import { projectMapSample, summarizeMapComparison, type MapSampleComplex } from "../../../lib/koaptix/mapPresentation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const HOME_BOARD_TACTICAL_LIMIT = 20;

const MAP_DEFAULT_LIMIT_KOREA = 32;
const MAP_DEFAULT_LIMIT_REGIONAL = 44;
const MAP_MAX_LIMIT_KOREA = 52;
const MAP_MAX_LIMIT = 120;

const MAP_CACHE_CONTROL = "private, no-store, max-age=0";

const MAP_AGGREGATION_BASIS = "BOUNDED_PUBLISHED_RANK_SAMPLE" as const;
const MAP_AGGREGATION_GRAIN = "DISTRICT_GROUP" as const;

const LATEST_MAP_TIMEOUT_MS_KOREA = 1_800;
const LATEST_MAP_TIMEOUT_MS_REGIONAL = 1_100;

const UNIVERSE_SCOPE_LABELS: Record<string, string> = {
  SEOUL_ALL: "서울특별시",
  BUSAN_ALL: "부산광역시",
  DAEGU_ALL: "대구광역시",
  INCHEON_ALL: "인천광역시",
  GWANGJU_ALL: "광주광역시",
  DAEJEON_ALL: "대전광역시",
  ULSAN_ALL: "울산광역시",
  SEJONG_ALL: "세종특별자치시",
  GYEONGGI_ALL: "경기도",
  GANGWON_ALL: "강원특별자치도",
  CHUNGBUK_ALL: "충청북도",
  CHUNGNAM_ALL: "충청남도",
  JEONBUK_ALL: "전북특별자치도",
  JEONNAM_ALL: "전라남도",
  GYEONGBUK_ALL: "경상북도",
  GYEONGNAM_ALL: "경상남도",
  JEJU_ALL: "제주특별자치도",
};

const PUBLIC_MACRO_MAP_UNIVERSE_SET: ReadonlySet<string> = new Set(
  getMapUniverseRegistry()
    .filter((universe) => universe.scope === "MACRO")
    .map((universe) => universe.code),
);

const SGG_PREFIX_SCOPE_LABELS: Record<string, string> = {
  "11": "서울특별시",
  "26": "부산광역시",
  "27": "대구광역시",
  "28": "인천광역시",
  "29": "광주광역시",
  "30": "대전광역시",
  "31": "울산광역시",
  "36": "세종특별자치시",
  "41": "경기도",
  "42": "강원특별자치도",
  "43": "충청북도",
  "44": "충청남도",
  "45": "전북특별자치도",
  "46": "전라남도",
  "47": "경상북도",
  "48": "경상남도",
  "50": "제주특별자치도",
  "51": "강원특별자치도",
  "52": "전북특별자치도",
};

const SGG_PREFIX_SCOPE_SHORT_LABELS: Record<string, string> = {
  "11": "서울",
  "26": "부산",
  "27": "대구",
  "28": "인천",
  "29": "광주",
  "30": "대전",
  "31": "울산",
  "36": "세종",
  "41": "경기",
  "42": "강원",
  "43": "충북",
  "44": "충남",
  "45": "전북",
  "46": "전남",
  "47": "경북",
  "48": "경남",
  "50": "제주",
  "51": "강원",
  "52": "전북",
};

type MapDistrictItem = {
  sampleComplexes?: MapSampleComplex[];
  name: string;
  query: string;
  totalMarketCap: number;
  averageDelta: number;
  marketCapChangePct7d?: number | null;
  comparableComplexCount?: number;
  comparisonDate?: string | null;
  comparableCurrentMarketCapKrw?: number;
  comparablePreviousMarketCapKrw?: number;
  count: number;

  boardCount: number;
  isBoardBacked: boolean;

  primaryComplexId: string | null;
  primaryComplexName: string | null;
  primaryRank: number | null;

  peakComplexMarketCap: number;
  peakComplexName: string | null;
  peakPrice: MapPeak | null;
};

type MapAggregationMetadata = {
  aggregationBasis: typeof MAP_AGGREGATION_BASIS | "PUBLISHED_TOP1000";
  isCompleteDistrictTotal: false;
  aggregationGrain: typeof MAP_AGGREGATION_GRAIN;
  sourceRowLimit: number;
  sourceRowsUsed: number;
};

type MapPayload = KoaptixPublicationSelectionIdentity &
  MapAggregationMetadata & {
  ok: true;
  universeCode: string;
  requestedUniverseCode: string;
  renderedUniverseCode: string;
  requestedLimit: number;
  renderedLimit: number;
  resultCount: number;
  mapScopeLabel: string;
  isFallback: boolean;
  fallbackMode: "none";
  source: "live_latest";
  cacheState: "bypassed";
  fallbackUsed: boolean;
  degraded: boolean;
  reason?: string | null;
  count: number;
  items: MapDistrictItem[];
};

function buildMapAggregationMetadata(
  sourceRowLimit: number,
  sourceRowsUsed: number,
): MapAggregationMetadata {
  return {
    aggregationBasis: MAP_AGGREGATION_BASIS,
    isCompleteDistrictTotal: false,
    aggregationGrain: MAP_AGGREGATION_GRAIN,
    sourceRowLimit,
    sourceRowsUsed,
  };
}

type ComplexRegionMapRow = {
  complex_id: number | string | null;
  lawd_cd: number | string | null;
  sgg_cd: number | string | null;
};

type ComplexScopeMeta = {
  fullLabel: string | null;
  shortLabel: string | null;
  districtName?: string | null;
};

// 🚨 지차장 지시 A: 로그 다이어트용 헬퍼 및 상수 추가 🚨
function logQuietMapFallback(
  key: string,
  message: string,
  payload: Record<string, unknown>,
) {
  console.info(message, { key, ...payload });
}

function createServerSupabase() {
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

function parseLimit(
  value: string | null,
  fallback: number,
  min = 20,
  max = MAP_MAX_LIMIT,
) {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(Math.trunc(parsed), max));
}

function getDefaultMapLimit(universeCode: string) {
  return universeCode === DEFAULT_UNIVERSE_CODE
    ? MAP_DEFAULT_LIMIT_KOREA
    : MAP_DEFAULT_LIMIT_REGIONAL;
}

function getMaxMapLimit(universeCode: string) {
  return universeCode === DEFAULT_UNIVERSE_CODE
    ? MAP_MAX_LIMIT_KOREA
    : MAP_MAX_LIMIT;
}

function getEffectiveRequestedLimit(
  requestedLimit: number,
  universeCode: string,
) {
  if (universeCode !== DEFAULT_UNIVERSE_CODE) {
    return requestedLimit;
  }

  if (requestedLimit <= 32) return 32;
  return MAP_MAX_LIMIT_KOREA;
}

function getRetryLimits(requestedLimit: number) {
  const secondary = Math.max(20, Math.floor(requestedLimit * 0.7));

  return Array.from(
    new Set(
      [requestedLimit, secondary].filter(
        (n) => Number.isFinite(n) && n > 0 && n <= requestedLimit,
      ),
    ),
  );
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string") {
    const normalized = value.replace(/,/g, "").trim();
    if (!normalized) return null;

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function toNumber(value: unknown) {
  return toNullableNumber(value) ?? 0;
}

function getUniverseScopeLabel(universeCode: string) {
  if (universeCode.startsWith("SGG_")) {
    const prefix = universeCode.slice(4, 6);
    return SGG_PREFIX_SCOPE_LABELS[prefix] ?? "";
  }

  return UNIVERSE_SCOPE_LABELS[universeCode] ?? "";
}

function isSggUniverseRequest(universeCode: string) {
  return /^SGG_\d{5}$/.test(universeCode);
}

function getUniverseFallbackIdentity(universeCode: string) {
  if (!PUBLIC_MACRO_MAP_UNIVERSE_SET.has(universeCode)) return null;
  if (isSggUniverseRequest(universeCode)) return null;

  const displayName = getUniverseLabel(universeCode);
  if (!displayName || displayName === universeCode) return null;

  const scopeLabel = getUniverseScopeLabel(universeCode);
  const query =
    scopeLabel || displayName.replace(/\s*전체$/, "").trim() || displayName;

  return {
    groupKey: `universe:${universeCode}`,
    displayName,
    query,
  };
}

function resolveScopePrefix(row: ComplexRegionMapRow) {
  if (row.sgg_cd != null && String(row.sgg_cd).trim() !== "") {
    return String(row.sgg_cd).slice(0, 2);
  }

  if (row.lawd_cd != null && String(row.lawd_cd).trim() !== "") {
    return String(row.lawd_cd).slice(0, 2);
  }

  return null;
}

function getScopeMetaByPrefix(prefix: string | null): ComplexScopeMeta {
  if (!prefix) {
    return {
      fullLabel: null,
      shortLabel: null,
    };
  }

  return {
    fullLabel: SGG_PREFIX_SCOPE_LABELS[prefix] ?? null,
    shortLabel: SGG_PREFIX_SCOPE_SHORT_LABELS[prefix] ?? null,
  };
}

function extractComplexIds(rows: any[]): number[] {
  return rows
    .map((row) => {
      const parsed = Number(row.complex_id);
      return Number.isFinite(parsed) ? parsed : null;
    })
    .filter((value): value is number => value !== null);
}

async function fetchComplexScopeMetaMap(
  supabase: ReturnType<typeof createServerSupabase>,
  complexIds: number[],
  recoverMasterRegions = false,
  missingDistrictIds: string[] = [],
): Promise<Map<string, ComplexScopeMeta>> {
  if (complexIds.length === 0) return new Map();

  try {
    const { data, error } = await supabase
      .from("koaptix_complex_region_map")
      .select("complex_id, lawd_cd, sgg_cd")
      .in("complex_id", complexIds);

    if (error) throw error;

    const result = new Map<string, ComplexScopeMeta>();

    for (const row of (data ?? []) as ComplexRegionMapRow[]) {
      const key =
        row.complex_id === null || row.complex_id === undefined
          ? ""
          : String(row.complex_id);

      if (!key || result.has(key)) continue;

      result.set(key, getScopeMetaByPrefix(resolveScopePrefix(row)));
    }

    if (recoverMasterRegions) {
      // Reuse the existing apt_complex.region_id -> region_dim fallback used by
      // the query layer. Never infer a province from an ambiguous district name.
      const missing = complexIds.filter(id => !result.get(String(id))?.shortLabel || missingDistrictIds.includes(String(id)));
      if (missing.length) {
        const masters = await supabase.from("apt_complex").select("complex_id,region_id").in("complex_id", missing);
        const regionIds = [...new Set((masters.data ?? []).map(row => row.region_id).filter(id => id != null))];
        if (!masters.error && regionIds.length) {
          const regions = await supabase.from("region_dim").select("region_id,region_code,region_name_ko").eq("region_type", "sigungu").in("region_id", regionIds);
          if (!regions.error) {
            const byId = new Map((regions.data ?? []).map(row => [row.region_id, row]));
            for (const row of masters.data ?? []) {
              const region = byId.get(row.region_id);
              if (!region || !/^\d{5}$/.test(String(region.region_code))) continue;
              const existing = result.get(String(row.complex_id));
              const fallback = getScopeMetaByPrefix(String(region.region_code).slice(0, 2));
              result.set(String(row.complex_id), { ...(existing?.shortLabel ? existing : fallback), districtName: region.region_name_ko });
            }
          }
        }
      }
    }

    return result;
  } catch (error) {
    console.warn("[API /api/map] scope meta lookup failed:", error);
    return new Map();
  }
}

function buildRepresentativeQuery(
  row: any,
  universeCode: string,
  explicitScopeLabel?: string | null,
) {
  const scopeLabel = explicitScopeLabel ?? getUniverseScopeLabel(universeCode);
  const sigungu = row.sigungu_name?.trim?.() ?? "";
  const dong = row.legal_dong_name?.trim?.() ?? "";
  const aptName = row.apt_name_ko?.trim?.() ?? "";

  if (scopeLabel && sigungu && dong) return `${scopeLabel} ${sigungu} ${dong}`;
  if (scopeLabel && sigungu && aptName)
    return `${scopeLabel} ${sigungu} ${aptName}`;
  if (scopeLabel && sigungu) return `${scopeLabel} ${sigungu}`;

  if (sigungu && dong) return `${sigungu} ${dong}`;
  if (sigungu && aptName) return `${sigungu} ${aptName}`;
  if (sigungu) return sigungu;
  if (dong) return dong;
  return aptName;
}

function buildDistrictIdentity(
  row: any,
  universeCode: string,
  scopeMeta: ComplexScopeMeta | null,
) {
  const district =
    (typeof row.sigungu_name === "string" ? row.sigungu_name.trim() : "") || scopeMeta?.districtName || "";

  if (!district) {
    if (isSggUniverseRequest(universeCode)) {
      const displayName = getUniverseLabel(universeCode);

      if (displayName && displayName !== universeCode) {
        return {
          groupKey: displayName,
          displayName,
          query: displayName,
        };
      }
    }

    return {
      groupKey: "",
      displayName: "",
      query: "",
    };
  }

  if (universeCode === DEFAULT_UNIVERSE_CODE) {
    const [province, ...locality] = district.split(/\s+/);
    const prefix = Object.keys(SGG_PREFIX_SCOPE_LABELS).find(code =>
      SGG_PREFIX_SCOPE_LABELS[code] === province || SGG_PREFIX_SCOPE_SHORT_LABELS[code] === province);
    if (prefix && locality.length && (!scopeMeta?.shortLabel || scopeMeta.shortLabel === SGG_PREFIX_SCOPE_SHORT_LABELS[prefix])) {
      const displayName = [SGG_PREFIX_SCOPE_SHORT_LABELS[prefix], ...locality].join(" ");
      return {groupKey: displayName, displayName, query: district, provinceFromBoard: true};
    }
  }
  if (universeCode === DEFAULT_UNIVERSE_CODE && scopeMeta?.shortLabel) {
    const displayName = `${scopeMeta.shortLabel} ${district}`;

    return {
      groupKey: displayName,
      displayName,
      query: buildRepresentativeQuery(
        row,
        universeCode,
        scopeMeta.fullLabel ?? null,
      ),
    };
  }

  return {
    groupKey: district,
    displayName: district,
    query: buildRepresentativeQuery(
      row,
      universeCode,
      scopeMeta?.fullLabel ?? null,
    ),
  };
}

function buildEmptyMapPayload(
  universeCode: string,
  requestedLimit: number,
  message?: string,
) {
  return {
    ok: false,
    universeCode,
    requestedUniverseCode: universeCode,
    renderedUniverseCode: universeCode,
    requestedLimit,
    renderedLimit: 0,
    ...buildMapAggregationMetadata(requestedLimit, 0),
    resultCount: 0,
    mapScopeLabel: getUniverseLabel(universeCode),
    isFallback: false,
    fallbackMode: "same_universe_empty_degraded",
    source: "empty_degraded",
    cacheState: "miss",
    fallbackUsed: true,
    degraded: true,
    reason: message ?? null,
    count: 0,
    items: [],
    message,
  };
}

function buildUnavailableMapPayload(
  resolution: UniverseRequestResolution,
  requestedLimit: number,
) {
  return {
    ok: false,
    ...buildUniverseResolutionMetadata(resolution),
    requestedLimit,
    renderedLimit: 0,
    ...buildMapAggregationMetadata(requestedLimit, 0),
    resultCount: 0,
    mapScopeLabel: resolution.requestedUniverseCode,
    isFallback: false,
    fallbackMode: "none",
    source: "empty_degraded",
    cacheState: "miss",
    fallbackUsed: false,
    degraded: false,
    count: 0,
    items: [],
    message: resolution.reason ?? "universe_unavailable",
  };
}

async function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("MAP_TIMEOUT"));
    }, ms);
  });

  try {
    return await Promise.race([Promise.resolve(promise), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isTimeoutError(error: unknown) {
  return error instanceof Error && error.message === "MAP_TIMEOUT";
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;

  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }

  return "Unknown map error";
}

async function rowsToMapPayload(
  supabase: ReturnType<typeof createServerSupabase>,
  rows: any[],
  universeCode: string,
  identity: KoaptixPublicationSelectionIdentity,
  options: {
    requestedLimit: number;
    renderedLimit: number;
    source: "live_latest";
    includeChanges: boolean;
    completeTop1000?: boolean;
    includeSejong?: boolean;
  },
): Promise<MapPayload> {
  const comparisonsPromise = options.includeChanges
    ? getExactWeeklyMarketCapComparisonMap(identity.snapshot_date, rows as DbLatestRankBoardRow[])
    : Promise.resolve(new Map());
  const membersByGroup = new Map<string, typeof rows>();
  const complexIds = extractComplexIds(rows);
  const scopeMetaMap =
    universeCode === DEFAULT_UNIVERSE_CODE
      ? await fetchComplexScopeMetaMap(supabase, complexIds, options.completeTop1000, rows.filter(row => !row.sigungu_name?.trim()).map(row => String(row.complex_id)))
      : new Map<string, ComplexScopeMeta>();

  const grouped = new Map<
    string,
    {
      name: string;
      query: string;
      totalMarketCap: number;
      totalDelta: number;
      count: number;
      boardCount: number;
      primaryComplexId: string | null;
      primaryComplexName: string | null;
      primaryRank: number | null;
      peakComplexMarketCap: number;
      peakComplexName: string | null;
  peakPrice: MapPeak | null;
    }
  >();

  for (const row of rows) {
    const complexId =
      row.complex_id === null || row.complex_id === undefined
        ? null
        : String(row.complex_id);

    const scopeMeta = complexId ? scopeMetaMap.get(complexId) ?? null : null;

    const districtIdentity = buildDistrictIdentity(
      row,
      universeCode,
      scopeMeta,
    );
    const unresolved = options.completeTop1000 && (!districtIdentity.groupKey || (universeCode === DEFAULT_UNIVERSE_CODE && !scopeMeta?.shortLabel && !districtIdentity.provinceFromBoard));
    const { groupKey, displayName, query } = unresolved
      ? { groupKey: "unclassified", displayName: "지역 확인 중", query: "" }
      : districtIdentity;

    if (!groupKey || !displayName) continue;
    const members = membersByGroup.get(groupKey) ?? [];
    members.push(row);
    membersByGroup.set(groupKey, members);

    const rankAll = toNullableNumber(row.rank_all);
    const marketCap = toNumber(row.market_cap_krw);
    const delta = toNullableNumber(row.rank_delta_w) ?? 0;
    const complexName =
      typeof row.apt_name_ko === "string" ? row.apt_name_ko : null;

    const existing = grouped.get(groupKey);

    if (existing) {
      existing.totalMarketCap += marketCap;
      existing.totalDelta += delta;
      existing.count += 1;

      if (rankAll !== null && rankAll <= HOME_BOARD_TACTICAL_LIMIT) {
        existing.boardCount += 1;
      }

      if (!existing.query && query) {
        existing.query = query;
      }

      if (marketCap > existing.peakComplexMarketCap) {
        existing.peakComplexMarketCap = marketCap;
        existing.peakComplexName = complexName;
        existing.peakPrice = complexId && complexName ? { id: complexId, name: complexName, rank: rankAll, amount: marketCap, ...readPriceProvenance(row) } : null;
      }

      if (
        rankAll !== null &&
        (existing.primaryRank === null || rankAll < existing.primaryRank)
      ) {
        existing.primaryRank = rankAll;
        existing.primaryComplexId = complexId;
        existing.primaryComplexName = complexName;

        if (query) {
          existing.query = query;
        }
      }

      continue;
    }

    grouped.set(groupKey, {
      name: displayName,
      query,
      totalMarketCap: marketCap,
      totalDelta: delta,
      count: 1,
      boardCount:
        rankAll !== null && rankAll <= HOME_BOARD_TACTICAL_LIMIT ? 1 : 0,
      primaryComplexId: complexId,
      primaryComplexName: complexName,
      primaryRank: rankAll,
      peakComplexMarketCap: marketCap,
      peakComplexName: complexName,
      peakPrice: complexId && complexName ? { id: complexId, name: complexName, rank: rankAll, amount: marketCap, ...readPriceProvenance(row) } : null,
    });
  }

  const fallbackIdentity =
    grouped.size === 0 && rows.length > 0
      ? getUniverseFallbackIdentity(universeCode)
      : null;

  if (fallbackIdentity) {
    let totalMarketCap = 0;
    let totalDelta = 0;
    let count = 0;
    let boardCount = 0;
    let primaryComplexId: string | null = null;
    let primaryComplexName: string | null = null;
    let primaryRank: number | null = null;
    let peakComplexMarketCap = 0;
    let peakComplexName: string | null = null;
    let peakPrice: MapPeak | null = null;

    for (const row of rows) {
      const rankAll = toNullableNumber(row.rank_all);
      const marketCap = toNumber(row.market_cap_krw);
      const delta = toNullableNumber(row.rank_delta_w) ?? 0;
      const complexId =
        row.complex_id === null || row.complex_id === undefined
          ? null
          : String(row.complex_id);
      const complexName =
        typeof row.apt_name_ko === "string" ? row.apt_name_ko : null;

      totalMarketCap += marketCap;
      totalDelta += delta;
      count += 1;

      if (rankAll !== null && rankAll <= HOME_BOARD_TACTICAL_LIMIT) {
        boardCount += 1;
      }

      if (marketCap > peakComplexMarketCap) {
        peakComplexMarketCap = marketCap;
        peakComplexName = complexName;
        peakPrice = complexId && complexName ? { id: complexId, name: complexName, rank: rankAll, amount: marketCap, ...readPriceProvenance(row) } : null;
      }

      if (
        rankAll !== null &&
        (primaryRank === null || rankAll < primaryRank)
      ) {
        primaryRank = rankAll;
        primaryComplexId = complexId;
        primaryComplexName = complexName;
      }
    }

    membersByGroup.set(fallbackIdentity.groupKey, rows);
    grouped.set(fallbackIdentity.groupKey, {
      name: fallbackIdentity.displayName,
      query: fallbackIdentity.query,
      totalMarketCap,
      totalDelta,
      count,
      boardCount,
      primaryComplexId,
      primaryComplexName,
      primaryRank,
      peakComplexMarketCap,
      peakComplexName,
      peakPrice,
    });
  }

  const comparisons = await comparisonsPromise;
  const items: MapDistrictItem[] = Array.from(grouped.entries())
    .map(([key, group]) => ({
      ...(options.includeSejong && group.name.split(" ")[0] === "세종"
        ? { sampleComplexes: projectMapSample(membersByGroup.get(key) ?? []) } : {}),
      ...(options.includeChanges ? summarizeMapComparison(membersByGroup.get(key) ?? [], comparisons, identity.snapshot_date) : {}),
      name: group.name,
      query: group.query,
      totalMarketCap: group.totalMarketCap,
      averageDelta: group.count > 0 ? group.totalDelta / group.count : 0,
      count: group.count,
      boardCount: group.boardCount,
      isBoardBacked: group.boardCount > 0,
      primaryComplexId: group.primaryComplexId,
      primaryComplexName: group.primaryComplexName,
      primaryRank: group.primaryRank,
      peakComplexMarketCap: group.peakComplexMarketCap,
      peakComplexName: group.peakComplexName,
      peakPrice: group.peakPrice,
    }))
    .sort((a, b) => b.totalMarketCap - a.totalMarketCap);

  return {
    ...identity,
    ok: true,
    universeCode,
    requestedUniverseCode: universeCode,
    renderedUniverseCode: universeCode,
    requestedLimit: options.requestedLimit,
    renderedLimit: options.renderedLimit,
    ...buildMapAggregationMetadata(options.renderedLimit, rows.length),
    ...(options.completeTop1000 ? {
      aggregationBasis: "PUBLISHED_TOP1000" as const,
      unclassifiedCount: items.find(item => item.name === "지역 확인 중")?.count ?? 0,
    } : {}),
    resultCount: items.length,
    mapScopeLabel: getUniverseLabel(universeCode),
    isFallback: Boolean(fallbackIdentity),
    fallbackMode: "none",
    source: options.source,
    cacheState: "bypassed",
    fallbackUsed: false,
    degraded: false,
    reason: null,
    count: items.length,
    items,
  };
}

async function fetchMapPayloadFromLatestBoard(
  supabase: ReturnType<typeof createServerSupabase>,
  universeCode: string,
  requestedLimit: number,
  includeChanges: boolean,
  completeTop1000 = false,
  includeSejong = false,
): Promise<MapPayload> {
  const retryLimits = getRetryLimits(requestedLimit);
  let lastError: unknown = new Error("MAP_FAILED");

  for (const attemptLimit of retryLimits) {
    try {
      const queryPromise = supabase
        .from("v_koaptix_latest_board_read_model_published")
        .select(
          "*", completeTop1000 ? { count: "exact" } : undefined,
        )
        .eq("surface_code", "UNIVERSE_SERVICE")
        .eq("universe_code", universeCode)
        .order("rank_all", { ascending: true })
        .limit(attemptLimit);
      if (completeTop1000) queryPromise.gte("rank_all", 1).lte("rank_all", 1000);

      const queryResult = await withTimeout<{
        status?: number;
        data: any[] | null;
        error: { message: string } | null;
        count?: number | null;
      }>(
        queryPromise,
        completeTop1000 ? 4000 : universeCode === DEFAULT_UNIVERSE_CODE
          ? LATEST_MAP_TIMEOUT_MS_KOREA
          : LATEST_MAP_TIMEOUT_MS_REGIONAL,
      );

      const { data, error } = queryResult;
      if (error && unavailable(queryResult.status)) throw new PublicReadUnavailable("Map temporarily unavailable");
      if (error) throw error;
      const rows = data ?? [];
      if (completeTop1000 && (queryResult.count !== rows.length || rows.length === 0 || new Set(rows.map(row => String(row.complex_id))).size !== rows.length || rows.some((row, i) => Number(row.rank_all) !== i + 1 || !Number.isSafeInteger(Number(row.market_cap_krw)) || Number(row.market_cap_krw) <= 0))) {
        throw new Error("Incomplete published TOP1000 aggregation");
      }
      const identity = requireUniformUniverseServicePublication(
        rows,
        universeCode,
      );

      return rowsToMapPayload(supabase, rows, universeCode, identity, {
        requestedLimit,
        renderedLimit: attemptLimit,
        source: "live_latest",
        includeChanges,
        completeTop1000,
        includeSejong,
      });
    } catch (error) {
      lastError = error;

      // 🚨 지차장 지시 B: latest attempt failed warn을 logQuietMapFallback으로 교체 🚨
      logQuietMapFallback(
        `map:latest-attempt:${universeCode}`,
        "[API /api/map] latest board attempt timed out",
        {
          universeCode,
          attemptLimit,
          message: getErrorMessage(error),
        },
      );

      break;
    }
  }

  throw lastError;
}

async function fetchMapPayload(
  supabase: ReturnType<typeof createServerSupabase>,
  universeCode: string,
  requestedLimit: number,
  includeChanges: boolean,
  completeTop1000 = false,
  includeSejong = false,
): Promise<MapPayload> {
  return fetchMapPayloadFromLatestBoard(
    supabase,
    universeCode,
    requestedLimit,
    includeChanges,
    completeTop1000,
    includeSejong,
  );
}

export async function GET(request: NextRequest) {
  return readPublicResponse(request, readLive);
}

async function readLive(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;

  const rawUniverseCode =
    searchParams.get("universe_code") ?? searchParams.get("universe");

  const universeResolution = resolveUniverseRequest(rawUniverseCode, {
    capability: "map",
  });

  if (universeResolution.universeUnavailable) {
    const unavailableLimit = parseLimit(
      searchParams.get("limit"),
      MAP_DEFAULT_LIMIT_REGIONAL,
      20,
      MAP_MAX_LIMIT,
    );

    return NextResponse.json(
      buildUnavailableMapPayload(universeResolution, unavailableLimit),
      {
        status: 400,
        headers: {
          "Cache-Control": MAP_CACHE_CONTROL,
          "X-Koaptix-Map-Cache": "unavailable",
        },
      },
    );
  }

  const universeCode = universeResolution.renderedUniverseCode;

  const completeTop1000 = searchParams.get("aggregation") === "top1000";
  const limit = completeTop1000 ? 1000 : parseLimit(
    searchParams.get("limit"),
    getDefaultMapLimit(universeCode),
    20,
    getMaxMapLimit(universeCode),
  );

  try {
    const supabase = createServerSupabase();
    const includeSejong = completeTop1000 && universeCode === DEFAULT_UNIVERSE_CODE && searchParams.get("include_sejong") === "1";
    const payload = await fetchMapPayload(supabase, universeCode, limit, searchParams.get("include_changes") === "1", completeTop1000, includeSejong);

    return NextResponse.json(
      {
        ...payload,
        cacheState: "bypassed",
        resultCount: payload.items.length,
      },
      {
        headers: {
          "Cache-Control": MAP_CACHE_CONTROL,
          "X-Koaptix-Map-Cache": "live",
        },
      },
    );
  } catch (error) {
    console.error("[API /api/map] failed:", {
      universeCode,
      limit,
      message: getErrorMessage(error),
      isTimeout: isTimeoutError(error),
    });

    return NextResponse.json(
      buildEmptyMapPayload(universeCode, limit, getErrorMessage(error)),
      {
        status: isTimeoutError(error) ? 504 : error instanceof PublicReadUnavailable ? 503 : 500,
        headers: {
          "Cache-Control": "private, no-store",
          "X-Koaptix-Map-Cache": "miss",
        },
      },
    );
  }
}
