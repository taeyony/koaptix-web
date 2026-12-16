import { readPublicResponse } from "../../../lib/koaptix/publicationReadCache.server";
import { searchTop100 } from "../../../lib/koaptix/top100Search.server";
import { exactName } from "../../../lib/koaptix/searchResults";
import { reviewName } from "../../../lib/koaptix/rentalReview.server";
import { getCurrentDirectory } from "../../../lib/koaptix/currentDirectory.server";
import { getLocalSaleSnapshot } from "../../../lib/koaptix/complexFacts.server";
import { ARCHIVED_SALES_AS_OF } from "../../../lib/koaptix/salePresentation";
import { readPriceProvenance } from "../../../lib/koaptix/priceProvenance";
import { withVerifiedPropertyProfile } from "../../../lib/koaptix/verifiedPropertyProfile";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import {
  DEFAULT_UNIVERSE_CODE,
  buildUniverseResolutionMetadata,
  resolveUniverseRequest,
  type UniverseRequestResolution,
} from "../../../lib/koaptix/universes";
import { getLatestRankBoard } from "../../../lib/koaptix/queries";
import {
  getKoaptixDeploymentHeaders,
  requirePublicationIdentity,
  requireUniformUniverseServicePublication,
  type KoaptixPublicationSelectionIdentity,
} from "../../../lib/koaptix/currentness";
import {
  createRegionAliasSourceUnavailableResolution,
  resolveRegionAliasV1,
} from "../../../lib/koaptix/regionAliasV1";
import { getRegionAliasV1Source } from "../../../lib/koaptix/regionAliasV1.server";
import type {
  EffectiveRegionScope,
  RegionAliasApiMetadata,
  RegionResolutionResult,
} from "../../../lib/koaptix/regionAliasV1.types";
import {
  DISCOVERY_REGION_FALLBACK_CANDIDATE_CAP,
  SEARCH_NAME_LOOKUP_INCOMPLETE,
  SEARCH_PARTIAL_RESULTS_MESSAGE,
  dedupeDiscoveryByComplexId,
  getDiscoveryRegionEvidencePriority,
  getMissingDiscoveryRegionComplexIds,
  isDiscoveryOnlyEligible,
  mergeDiscoveryRegionEvidence,
  prioritizeExistingFullExactDiscoveryTerm,
  type DiscoveryRegionEvidence,
} from "../../../lib/koaptix/discoverySearch";
import { hydrateDiscoveryRegionFallbacks } from "../../../lib/koaptix/discoverySearch.server";
import { loadPublishedNameMatches, regionalPublishedNameQuery, type PublishedNameSearchRow } from "../../../lib/koaptix/publishedNameSearch.server";
import { matchesComplexNameQuery } from "../../../lib/koaptix/nameSearch";
import { directoryCard, fitsLocation, planDirectory, searchDirectory, searchFactsByLiteralAddress, searchRegionalMaster, searchVerifiedDirectory, sortHits } from "../../../lib/koaptix/scopedDirectory.server";
import {
  buildBoundedKoreaRankAuthoritySeedPlan,
  fetchBoundedKoreaRankAuthorityRows,
  filterRankedSearchCandidatesByRegionScope,
  mergeKoreaRankedAuthorityCandidates,
  shouldCollectScopedKoreaRankAuthoritySeeds,
  shouldHydrateScopedKoreaRankedCandidates,
} from "../../../lib/koaptix/rankedSearchRegionScope.server";
import {
  LEGACY_DISCOVERY_ACCEPTANCE_SEEDS as DISCOVERY_ACCEPTANCE_SEEDS,
  LEGACY_DISCOVERY_ACCEPTANCE_TERMS as DISCOVERY_ACCEPTANCE_TERMS,
  LEGACY_DISCOVERY_BROAD_GENERIC_BASE_TERMS as DISCOVERY_BROAD_GENERIC_BASE_TERMS,
  LEGACY_DISCOVERY_COMPATIBLE_UNIVERSE_CODES as DISCOVERY_COMPATIBLE_UNIVERSE_CODES,
  LEGACY_DISCOVERY_REGION_CONTEXT_TERMS as DISCOVERY_REGION_CONTEXT_TERMS,
  LEGACY_OPERATIONAL_MACRO_SGG_PREFIX as DISCOVERY_MACRO_SGG_PREFIX,
  LEGACY_REGION_AUXILIARY_CANDIDATES as REGION_AUXILIARY_CANDIDATES,
  districtMatchesSearchScope,
  getLegacyOperationalMacroRegionCodePrefix,
  type LegacyDiscoveryFixtureSeed,
} from "../../../lib/koaptix/regionAliasLegacyCompatibility";
import type {
  DiscoveryCandidate,
  DiscoveryWarning,
  PublishedRankingItem,
  RankingItem,
} from "../../../lib/koaptix/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const SEARCH_REGIONAL_RETRY_LIMIT = 40;
const SEARCH_RANK_VISIBLE_FALLBACK_RESULT_LIMIT = 8;
const SEARCH_KOREA_ALL_DONG_AUXILIARY_RESULT_LIMIT = 10;
const SEARCH_REGIONAL_NAME_AUXILIARY_RESULT_LIMIT = 8;
const SEARCH_REGIONAL_NAME_AUXILIARY_PER_UNIVERSE_LIMIT = 8;
const SEARCH_DISCOVERY_CANDIDATE_LIMIT = 5;
const SEARCH_DISCOVERY_NAME_SOURCE_LIMIT = 120;
const SEARCH_DISCOVERY_REGION_SOURCE_LIMIT = 80;
const SEARCH_DISCOVERY_HYDRATION_LIMIT = 120;
const SEARCH_DISCOVERY_QUERY_TERM_LIMIT = 8;
const SEARCH_CACHE_CONTROL = "private, no-store, max-age=0";

type SearchSourceResult = KoaptixPublicationSelectionIdentity & {
  items: PublishedRankingItem[];
  source: "live_latest";
  cacheState: "bypassed";
  fallbackMode: "none";
};

type SearchBoardRow = {
  generation_id: string;
  publication_version: number;
  publication_event_id: string;
  published_at: string;
  surface_code: "UNIVERSE_SERVICE";
  snapshot_date: string;
  complex_id?: number | string | null;
  id?: number | string | null;
  apt_name_ko?: string | null;
  name?: string | null;
  rank_all?: number | string | null;
  rank?: number | string | null;
  sigungu_name?: string | null;
  legal_dong_name?: string | null;
  build_year?: number | string | null;
  approval_year?: number | string | null;
  household_count?: number | string | null;
  total_household_count?: number | string | null;
  households?: number | string | null;
  recovery_52w?: number | string | null;
  recovery_rate_52w?: number | string | null;
  rank_delta_w?: number | string | null;
  rank_delta_7d?: number | string | null;
  rank_movement?: string | null;
  previous_rank_all?: number | string | null;
  market_cap_krw?: number | string | null;
  market_cap_trillion_krw?: number | string | null;
  universe_code: string;
  universe_name?: string | null;
  is_top1000?: boolean | null;
};

type DiscoveryAptComplexRow = {
  complex_id?: number | string | null;
  apt_name_ko?: string | null;
  region_id?: number | string | null;
  address_jibun?: string | null;
};

type DiscoveryRegionMapRow = {
  complex_id?: number | string | null;
  lawd_cd?: number | string | null;
  sgg_cd?: number | string | null;
  sigungu_name?: string | null;
  umd_nm?: string | null;
};

type DiscoveryAliasRow = {
  complex_id?: number | string | null;
  alias_name?: string | null;
};

type DiscoveryExternalIdRow = {
  complex_id?: number | string | null;
  source_system?: string | null;
  external_id?: string | null;
};

type DiscoverySeed = LegacyDiscoveryFixtureSeed & {
  matchScore: number;
  source: "fixture" | "generic";
  regionEvidence?: DiscoveryRegionEvidence;
};

type DiscoveryMatchAssessment = {
  passes: boolean;
  score: number;
  warnings: DiscoveryWarning[];
};

type DiscoveryCopyEvidence = {
  warnings: DiscoveryWarning[];
  hasAreaHousehold: boolean;
  hasTradeClean: boolean;
};

type DiscoveryMode =
  | "DISABLED_FOR_BROAD_NATIONAL"
  | "SCOPED_ONLY"
  | "CONTEXT_RICH_ALLOWED"
  | "POSITIVE_CONTROL_ALLOWED";

type SearchQueryClassification = {
  normalizedQuery: string;
  compactQuery: string;
  tokens: string[];
  hasRegionToken: boolean;
  hasDongToken: boolean;
  hasSigunguToken: boolean;
  hasApartmentSuffix: boolean;
  hasSelectedScopedUniverse: boolean;
  isKoreaAllUnscoped: boolean;
  isBroadGenericTerm: boolean;
  isPositiveControlIntent: boolean;
  isContextRichIntent: boolean;
  discoveryMode: DiscoveryMode;
};

function parseLimit(value: string | null, fallback = 12, min = 5, max = 20) {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(parsed, max));
}

function createDiscoverySupabase() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function normalizeDiscoveryComplexId(value: unknown) {
  return String(value ?? "").trim();
}

function keyRowsByComplexId<T extends { complex_id?: number | string | null }>(
  rows: T[] | null | undefined,
) {
  const result = new Map<string, T>();
  for (const row of rows ?? []) {
    const complexId = normalizeDiscoveryComplexId(row.complex_id);
    if (complexId && !result.has(complexId)) {
      result.set(complexId, row);
    }
  }
  return result;
}

function toDiscoveryRegionMapEvidence(
  row: DiscoveryRegionMapRow,
): DiscoveryRegionEvidence | null {
  const complexId = String(row.complex_id ?? "").trim();
  if (!complexId) return null;

  const lawdCode = String(row.lawd_cd ?? "").trim() || null;
  const sggCode = String(row.sgg_cd ?? "").trim() || null;
  const sigunguName = String(row.sigungu_name ?? "").trim() || null;
  const umdName = String(row.umd_nm ?? "").trim() || null;

  return {
    complexId,
    regionCode: sggCode ?? lawdCode?.slice(0, 5) ?? null,
    lawdCode,
    sggCode,
    sigunguName,
    umdName,
    qualifiedRegionName: sigunguName,
    source: "REGION_MAP",
  };
}

function toDiscoveryRegionMapRow(
  evidence: DiscoveryRegionEvidence | null,
): DiscoveryRegionMapRow | null {
  if (!evidence) return null;

  return {
    complex_id: evidence.complexId,
    lawd_cd: evidence.lawdCode ?? evidence.regionCode,
    sgg_cd: evidence.sggCode ?? evidence.regionCode,
    sigungu_name: evidence.sigunguName,
    umd_nm: evidence.umdName,
  };
}

function groupRowsByComplexId<T extends { complex_id?: number | string | null }>(
  rows: T[] | null | undefined,
) {
  const result = new Map<string, T[]>();
  for (const row of rows ?? []) {
    const complexId = normalizeDiscoveryComplexId(row.complex_id);
    if (!complexId) continue;
    const existing = result.get(complexId) ?? [];
    existing.push(row);
    result.set(complexId, existing);
  }
  return result;
}

function complexIdSetFromRows(
  rows: { complex_id?: number | string | null }[] | null | undefined,
) {
  return new Set(
    (rows ?? [])
      .map((row) => normalizeDiscoveryComplexId(row.complex_id))
      .filter(Boolean),
  );
}

function normalizeDiscoveryNameTerm(value: unknown) {
  let normalized = normalizeSearchToken(value)
    .replace(/아파트$/i, "")
    .replace(/apt$/i, "")
    .replace(/단지$/i, "");

  // Handle common context-glued Korean searches such as "진월동새한아파트".
  const lastLocationSuffixIndex = Math.max(
    normalized.lastIndexOf("동"),
    normalized.lastIndexOf("구"),
    normalized.lastIndexOf("시"),
    normalized.lastIndexOf("군"),
    normalized.lastIndexOf("읍"),
    normalized.lastIndexOf("면"),
    normalized.lastIndexOf("리"),
  );

  if (
    lastLocationSuffixIndex >= 0 &&
    lastLocationSuffixIndex < normalized.length - 1
  ) {
    normalized = normalized.slice(lastLocationSuffixIndex + 1);
    normalized = normalized
      .replace(/아파트$/i, "")
      .replace(/apt$/i, "")
      .replace(/단지$/i, "");
  }

  return normalized;
}

function isDiscoveryLocationTerm(value: string) {
  const normalized = normalizeSearchToken(value);
  if (normalized.length < 2) return false;

  return (
    /[시군구동읍면리]$/.test(normalized) ||
    normalized === "광주" ||
    normalized === "진월"
  );
}

function getDiscoveryNameTerms(q: string) {
  const terms = new Set<string>();
  const raw = String(q ?? "").trim();
  const normalizedQuery = normalizeSearchToken(raw);

  if (normalizedQuery) {
    terms.add(normalizeDiscoveryNameTerm(normalizedQuery));
  }

  const compactWithoutKnownContext = normalizedQuery.replace(
    /(광주광역시|광주|남구|진월동|진월)/g,
    "",
  );
  if (compactWithoutKnownContext) {
    terms.add(normalizeDiscoveryNameTerm(compactWithoutKnownContext));
  }

  for (const token of raw.split(/\s+/)) {
    const normalizedToken = normalizeSearchToken(token);
    if (!normalizedToken || isDiscoveryLocationTerm(normalizedToken)) continue;
    terms.add(normalizedToken);
    terms.add(normalizeDiscoveryNameTerm(normalizedToken));
  }

  return Array.from(terms)
    .filter((term) => term.length >= 2 && hasHangul(term))
    .slice(0, SEARCH_DISCOVERY_QUERY_TERM_LIMIT);
}

function getDiscoveryLocationTerms(q: string) {
  const terms = new Set<string>();
  const raw = String(q ?? "").trim();
  const normalizedQuery = normalizeSearchToken(raw);

  for (const token of raw.split(/\s+/)) {
    const normalizedToken = normalizeSearchToken(token);
    if (!normalizedToken) continue;
    if (isDiscoveryLocationTerm(normalizedToken)) {
      terms.add(normalizedToken);
      terms.add(stripKoreanLocationSuffix(normalizedToken));
    }
  }

  for (const knownTerm of ["광주", "남구", "진월동", "진월"]) {
    if (normalizedQuery.includes(knownTerm)) {
      terms.add(knownTerm);
      terms.add(stripKoreanLocationSuffix(knownTerm));
    }
  }

  return Array.from(terms)
    .map(normalizeSearchToken)
    .filter((term) => term.length >= 2 && hasHangul(term))
    .slice(0, SEARCH_DISCOVERY_QUERY_TERM_LIMIT);
}

function normalizeBroadGenericBaseTerm(value: string) {
  return normalizeSearchToken(value)
    .replace(/아파트$/i, "")
    .replace(/apt$/i, "")
    .replace(/단지$/i, "");
}

function hasPositiveControlDiscoveryIntent(normalizedQuery: string) {
  return DISCOVERY_ACCEPTANCE_TERMS.some((term) => {
    const normalizedTerm = normalizeSearchToken(term);
    return (
      normalizedQuery.includes(normalizedTerm) ||
      normalizedTerm.includes(normalizedQuery)
    );
  });
}

function getNormalizedSearchTokens(q: string) {
  return String(q ?? "")
    .trim()
    .split(/\s+/)
    .map(normalizeSearchToken)
    .filter(Boolean);
}

function includesNormalizedTerm(normalizedQuery: string, terms: string[]) {
  return terms
    .map(normalizeSearchToken)
    .some((term) => term.length >= 2 && normalizedQuery.includes(term));
}

function classifySearchQuery(
  q: string,
  universeCode: string,
): SearchQueryClassification {
  const normalizedQuery = normalizeSearchToken(q);
  const compactQuery = normalizedQuery;
  const tokens = getNormalizedSearchTokens(q);
  const nameTerms = getDiscoveryNameTerms(q);
  const hasKnownRegionToken = includesNormalizedTerm(
    normalizedQuery,
    DISCOVERY_REGION_CONTEXT_TERMS,
  );
  const hasLocationTerm = getDiscoveryLocationTerms(q).length > 0;
  const hasDongToken =
    /[\uAC00-\uD7A3]+동/.test(normalizedQuery) ||
    tokens.some((token) => token.endsWith("동"));
  const hasSigunguToken =
    /[\uAC00-\uD7A3]+[시군구]/.test(normalizedQuery) ||
    tokens.some((token) => /[시군구]$/.test(token));
  const hasRegionToken = hasKnownRegionToken || hasLocationTerm;
  const hasApartmentSuffix =
    /(아파트|apt|단지)$/i.test(String(q ?? "").trim()) ||
    /(아파트|apt|단지)/i.test(normalizedQuery);
  const hasSelectedScopedUniverse = universeCode !== DEFAULT_UNIVERSE_CODE;
  const isPositiveControlIntent = hasPositiveControlDiscoveryIntent(normalizedQuery);
  const hasSpecificNameTerm = nameTerms.some(
    (term) => normalizeBroadGenericBaseTerm(term).length >= 2,
  );
  const isContextRichIntent =
    hasRegionToken && (hasSpecificNameTerm || hasApartmentSuffix);
  const isKoreaAllUnscoped =
    universeCode === DEFAULT_UNIVERSE_CODE &&
    !hasRegionToken &&
    !isPositiveControlIntent;
  const genericBaseTerm = normalizeBroadGenericBaseTerm(normalizedQuery);
  const isBroadGenericTerm =
    !hasRegionToken &&
    !hasSelectedScopedUniverse &&
    !isPositiveControlIntent &&
    (genericBaseTerm.length <= 4 ||
      DISCOVERY_BROAD_GENERIC_BASE_TERMS.has(genericBaseTerm));

  let discoveryMode: DiscoveryMode = "DISABLED_FOR_BROAD_NATIONAL";
  if (isPositiveControlIntent) {
    discoveryMode = "POSITIVE_CONTROL_ALLOWED";
  } else if (isContextRichIntent) {
    discoveryMode = "CONTEXT_RICH_ALLOWED";
  } else if (hasSelectedScopedUniverse) {
    discoveryMode = "SCOPED_ONLY";
  } else if (!isKoreaAllUnscoped && !isBroadGenericTerm) {
    discoveryMode = "CONTEXT_RICH_ALLOWED";
  }

  return {
    normalizedQuery,
    compactQuery,
    tokens,
    hasRegionToken,
    hasDongToken,
    hasSigunguToken,
    hasApartmentSuffix,
    hasSelectedScopedUniverse,
    isKoreaAllUnscoped,
    isBroadGenericTerm,
    isPositiveControlIntent,
    isContextRichIntent,
    discoveryMode,
  };
}

function shouldLoadGenericDiscoverySeeds(classification: SearchQueryClassification) {
  if (classification.discoveryMode === "DISABLED_FOR_BROAD_NATIONAL") {
    return false;
  }

  if (
    classification.discoveryMode === "POSITIVE_CONTROL_ALLOWED" &&
    !classification.isContextRichIntent &&
    !classification.hasSelectedScopedUniverse
  ) {
    return false;
  }

  return true;
}

function getDiscoveryNameSourceLimit(classification: SearchQueryClassification) {
  if (classification.discoveryMode === "DISABLED_FOR_BROAD_NATIONAL") return 0;
  if (classification.isContextRichIntent) return SEARCH_DISCOVERY_NAME_SOURCE_LIMIT;
  if (classification.discoveryMode === "SCOPED_ONLY") return 32;
  return DISCOVERY_REGION_FALLBACK_CANDIDATE_CAP;
}

function getDiscoveryRegionSourceLimit(classification: SearchQueryClassification) {
  if (classification.discoveryMode === "DISABLED_FOR_BROAD_NATIONAL") return 0;
  if (!classification.hasRegionToken) return 0;
  if (classification.isContextRichIntent) return SEARCH_DISCOVERY_REGION_SOURCE_LIMIT;
  return 32;
}

function getDiscoveryHydrationLimit(classification: SearchQueryClassification) {
  if (classification.discoveryMode === "DISABLED_FOR_BROAD_NATIONAL") return 0;
  if (classification.isContextRichIntent) {
    return Math.min(
      DISCOVERY_REGION_FALLBACK_CANDIDATE_CAP,
      SEARCH_DISCOVERY_HYDRATION_LIMIT,
    );
  }
  if (classification.discoveryMode === "SCOPED_ONLY") {
    return Math.min(32, SEARCH_DISCOVERY_HYDRATION_LIMIT);
  }
  return Math.min(SEARCH_DISCOVERY_CANDIDATE_LIMIT, SEARCH_DISCOVERY_HYDRATION_LIMIT);
}

function sggPrefixForDiscoveryUniverse(universeCode: string) {
  if (universeCode === DEFAULT_UNIVERSE_CODE) return null;
  if (/^SGG_\d{5}$/.test(universeCode)) return universeCode.slice(4);
  return DISCOVERY_MACRO_SGG_PREFIX[universeCode] ?? null;
}

function regionMapMatchesDiscoveryScope(
  regionMap: DiscoveryRegionMapRow | null,
  universeCode: string,
  effectiveRegionCode: string | null = null,
) {
  if (!regionMap) return false;

  const sggCode = normalizeSearchToken(regionMap.sgg_cd);
  const lawdCode = normalizeSearchToken(regionMap.lawd_cd);

  const scopeCode = effectiveRegionCode || sggPrefixForDiscoveryUniverse(universeCode);
  if (!scopeCode) return true;
  if (/^\d{5}$/.test(sggCode)) return districtMatchesSearchScope(sggCode, scopeCode);
  const lawdDistrict = /^\d{5}(?:\d{5})?$/.test(lawdCode) ? lawdCode.slice(0, 5) : "";
  return districtMatchesSearchScope(lawdDistrict, scopeCode);
}

function intersectDiscoveryIds(left: Set<string>, right: Set<string>) {
  return Array.from(left).filter((id) => right.has(id));
}

function hasStrongDiscoveryContext(q: string, regionMap: DiscoveryRegionMapRow | null) {
  if (!regionMap) return false;

  const locationTerms = getDiscoveryLocationTerms(q);
  if (locationTerms.length === 0) return false;

  const regionValues = [
    regionMap.sigungu_name,
    regionMap.umd_nm,
    stripKoreanLocationSuffix(regionMap.umd_nm ?? ""),
    regionMap.sgg_cd,
    regionMap.lawd_cd,
  ]
    .map(normalizeSearchToken)
    .filter(Boolean);

  return locationTerms.some((term) =>
    regionValues.some((value) => value === term || value.includes(term)),
  );
}

function scoreDiscoveryNameMatch(
  q: string,
  complex: DiscoveryAptComplexRow | null,
  aliases: DiscoveryAliasRow[],
) {
  const nameTerms = getDiscoveryNameTerms(q);
  if (nameTerms.length === 0) return { matched: false, exact: false, score: 0 };

  const names = [complex?.apt_name_ko, ...aliases.map((row) => row.alias_name)]
    .map((value) => normalizeDiscoveryNameTerm(value))
    .filter(Boolean);

  const exact = nameTerms.some((term) => names.some((name) => name === term));
  if (exact) return { matched: true, exact: true, score: 120 };

  const contains = nameTerms.some((term) =>
    names.some((name) => name.includes(term) || term.includes(name)),
  );
  if (contains) return { matched: true, exact: false, score: 80 };

  return { matched: false, exact: false, score: 0 };
}

function assessDiscoveryCandidate(
  q: string,
  complex: DiscoveryAptComplexRow | null,
  regionMap: DiscoveryRegionMapRow | null,
  aliases: DiscoveryAliasRow[],
  effectiveRegionCode: string | null,
  flags: {
    hasAlias: boolean;
    hasExternalId: boolean;
    hasAreaHousehold: boolean;
    hasTradeClean: boolean;
    hasPriceSnapshot: boolean;
    hasComponentSnapshot: boolean;
    hasMarketCap: boolean;
    hasEligibility: boolean;
    hasLatestBoard: boolean;
    hasDetail: boolean;
  },
): DiscoveryMatchAssessment {
  if (!complex || !regionMap || flags.hasLatestBoard || flags.hasDetail) {
    return { passes: false, score: 0, warnings: [] };
  }

  const nameMatch = scoreDiscoveryNameMatch(q, complex, aliases);
  if (!nameMatch.matched) return { passes: false, score: 0, warnings: [] };

  const hasRegionContext =
    hasStrongDiscoveryContext(q, regionMap) ||
    Boolean(
      effectiveRegionCode &&
        regionMapMatchesDiscoveryScope(
          regionMap,
          DEFAULT_UNIVERSE_CODE,
          effectiveRegionCode,
        ),
    );
  const normalizedQuery = normalizeSearchToken(q);
  const broadNameOnly = normalizedQuery.length <= 4 && !hasRegionContext;
  const downstreamEvidence =
    flags.hasAreaHousehold ||
    flags.hasTradeClean ||
    flags.hasPriceSnapshot ||
    flags.hasComponentSnapshot ||
    flags.hasMarketCap;

  if (
    broadNameOnly &&
    (!nameMatch.exact || !flags.hasExternalId || !downstreamEvidence)
  ) {
    return { passes: false, score: 0, warnings: [] };
  }

  const warnings = new Set<DiscoveryWarning>();
  if (!flags.hasAreaHousehold) warnings.add("AREA_HOUSEHOLD_GAP");
  if (!flags.hasTradeClean) warnings.add("TRADE_CLEAN_GAP");
  if (!flags.hasMarketCap) warnings.add("MARKET_CAP_SOURCE_GAP");
  if (
    (flags.hasPriceSnapshot || flags.hasComponentSnapshot || flags.hasMarketCap) &&
    !flags.hasEligibility
  ) {
    warnings.add("ELIGIBILITY_OR_RANK_GAP");
  }

  const score =
    nameMatch.score +
    (hasRegionContext ? 80 : 0) +
    (flags.hasExternalId ? 40 : 0) +
    (flags.hasTradeClean ? 20 : 0) +
    (flags.hasPriceSnapshot || flags.hasComponentSnapshot ? 20 : 0);

  return {
    passes: score >= (hasRegionContext ? 140 : 180),
    score,
    warnings: Array.from(warnings),
  };
}

async function fetchDiscoveryCandidateIds(
  supabase: ReturnType<typeof createDiscoverySupabase>,
  q: string,
  classification: SearchQueryClassification,
) {
  if (classification.discoveryMode === "DISABLED_FOR_BROAD_NATIONAL") {
    return [];
  }

  const candidateIds = new Set<string>();
  const nameCandidateIds = new Set<string>();
  const locationCandidateIds = new Set<string>();
  const nameTerms = prioritizeExistingFullExactDiscoveryTerm(
    getDiscoveryNameTerms(q),
    q,
  );
  const locationTerms = getDiscoveryLocationTerms(q);
  const nameSourceLimit = getDiscoveryNameSourceLimit(classification);
  const regionSourceLimit = getDiscoveryRegionSourceLimit(classification);

  for (const term of nameSourceLimit > 0 ? nameTerms : []) {
    const [complexResult, aliasResult] = await Promise.all([
      supabase
        .from("apt_complex")
        .select("complex_id")
        .ilike("apt_name_ko", `%${term}%`)
        .order("complex_id", { ascending: true })
        .limit(nameSourceLimit),
      supabase
        .from("complex_name_alias")
        .select("complex_id")
        .ilike("alias_name", `%${term}%`)
        .order("complex_id", { ascending: true })
        .limit(nameSourceLimit),
    ]);

    if (complexResult.error) {
      console.info("[API /api/search] discovery complex-name probe skipped", {
        queryLength: q.length,
        message: complexResult.error.message,
      });
    }

    if (aliasResult.error) {
      console.info("[API /api/search] discovery alias-name probe skipped", {
        queryLength: q.length,
        message: aliasResult.error.message,
      });
    }

    for (const id of complexIdSetFromRows(complexResult.data)) {
      nameCandidateIds.add(id);
      candidateIds.add(id);
    }
    for (const id of complexIdSetFromRows(aliasResult.data)) {
      nameCandidateIds.add(id);
      candidateIds.add(id);
    }
  }

  for (const term of regionSourceLimit > 0 ? locationTerms : []) {
    const regionResult = await supabase
      .from("koaptix_complex_region_map")
      .select("complex_id")
      .or(`umd_nm.ilike.%${term}%,sigungu_name.ilike.%${term}%`)
      .order("complex_id", { ascending: true })
      .limit(regionSourceLimit);

    if (regionResult.error) {
      console.info("[API /api/search] discovery region probe skipped", {
        queryLength: q.length,
        message: regionResult.error.message,
      });
      continue;
    }

    for (const id of complexIdSetFromRows(regionResult.data)) {
      locationCandidateIds.add(id);
      candidateIds.add(id);
    }
  }

  if (
    classification.isContextRichIntent &&
    nameCandidateIds.size > 0 &&
    locationCandidateIds.size > 0
  ) {
    const intersectedIds = intersectDiscoveryIds(
      nameCandidateIds,
      locationCandidateIds,
    );
    if (intersectedIds.length > 0) {
      return intersectedIds.slice(0, getDiscoveryHydrationLimit(classification));
    }
  }

  return Array.from(candidateIds).slice(0, getDiscoveryHydrationLimit(classification));
}

function mergeDiscoverySeeds(seeds: DiscoverySeed[]) {
  const byId = new Map<string, DiscoverySeed>();

  for (const seed of seeds) {
    const existing = byId.get(seed.complexId);
    if (!existing || seed.matchScore > existing.matchScore) {
      byId.set(seed.complexId, {
        ...seed,
        warnings: Array.from(
          new Set([...(existing?.warnings ?? []), ...seed.warnings]),
        ),
      });
    } else {
      byId.set(seed.complexId, {
        ...existing,
        warnings: Array.from(
          new Set([...existing.warnings, ...seed.warnings]),
        ),
      });
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) =>
      b.matchScore - a.matchScore ||
      getDiscoveryRegionEvidencePriority(a.regionEvidence?.source) -
        getDiscoveryRegionEvidencePriority(b.regionEvidence?.source) ||
      a.complexId.localeCompare(b.complexId),
  );
}

function getDiscoveryFixtureSeeds(
  q: string,
  universeCode: string,
  effectiveRegionCode: string | null,
) {
  const selectedSggCode = /^SGG_(\d{5})$/.exec(universeCode)?.[1] ?? null;
  const hasCompatibleCanonicalSggScope =
    selectedSggCode !== null && effectiveRegionCode !== null &&
    /^\d{5}$/.test(effectiveRegionCode) && districtMatchesSearchScope(selectedSggCode, effectiveRegionCode);
  if (
    !DISCOVERY_COMPATIBLE_UNIVERSE_CODES.has(universeCode) &&
    !hasCompatibleCanonicalSggScope
  ) {
    return [];
  }

  const normalizedQuery = normalizeSearchToken(q);
  if (normalizedQuery.length < 2) return [];

  const hasAcceptanceIntent = DISCOVERY_ACCEPTANCE_TERMS.some((term) => {
    const normalizedTerm = normalizeSearchToken(term);
    return (
      normalizedQuery.includes(normalizedTerm) ||
      normalizedTerm.includes(normalizedQuery)
    );
  });

  return hasAcceptanceIntent ? DISCOVERY_ACCEPTANCE_SEEDS : [];
}

async function fetchDiscoveryEvidenceSet(
  supabase: ReturnType<typeof createDiscoverySupabase>,
  tableName: string,
  complexIds: string[],
) {
  if (complexIds.length === 0) return new Set<string>();

  const { data, error } = await supabase
    .from(tableName)
    .select("complex_id")
    .in("complex_id", complexIds)
    .limit(complexIds.length * 4);

  if (error) {
    console.info("[API /api/search] discovery evidence skipped", {
      tableName,
      message: error.message,
    });
    return new Set<string>();
  }

  return complexIdSetFromRows(data);
}

async function fetchDiscoveryLatestBoardSet(
  supabase: ReturnType<typeof createDiscoverySupabase>,
  complexIds: string[],
  universeCode: string,
  publication: KoaptixPublicationSelectionIdentity,
) {
  if (complexIds.length === 0) return new Set<string>();

  const { data, error } = await supabase
    .from("v_koaptix_latest_board_read_model_published")
    .select("complex_id,generation_id,publication_version,publication_event_id,published_at,surface_code,universe_code,snapshot_date")
    .eq("surface_code", "UNIVERSE_SERVICE")
    .eq("universe_code", universeCode)
    .gte("rank_all", 1)
    .lte("rank_all", 1000)
    .in("complex_id", complexIds)
    .limit(complexIds.length);

  if (error) throw new Error("DISCOVERY_PUBLICATION_LOOKUP_FAILED");
  if (data?.length) {
    const identity = requireUniformUniverseServicePublication(data, universeCode);
    if (identity.generation_id !== publication.generation_id ||
        identity.publication_version !== publication.publication_version ||
        identity.publication_event_id !== publication.publication_event_id ||
        identity.published_at !== publication.published_at ||
        identity.snapshot_date !== publication.snapshot_date ||
        data.some(row => !complexIds.includes(String(row.complex_id))) ||
        new Set(data.map(row => String(row.complex_id))).size !== data.length) {
      throw new Error("DISCOVERY_PUBLICATION_CHANGED");
    }
  }

  return complexIdSetFromRows(data);
}

async function loadGenericDiscoverySeeds(
  supabase: ReturnType<typeof createDiscoverySupabase>,
  q: string,
  universeCode: string,
  alreadyRankedIds: Set<string>,
  classification: SearchQueryClassification,
  effectiveRegionCode: string | null,
  publication: KoaptixPublicationSelectionIdentity,
): Promise<DiscoverySeed[]> {
  if (!universeCode) return [];
  if (!shouldLoadGenericDiscoverySeeds(classification)) return [];

  const normalizedQuery = normalizeSearchToken(q);
  if (normalizedQuery.length < 2) return [];

  const candidateIds = await fetchDiscoveryCandidateIds(
    supabase,
    q,
    classification,
  );
  if (candidateIds.length === 0) return [];

  const [
    complexResult,
    regionMapResult,
    aliasResult,
    externalIdResult,
    areaHouseholdIds,
    tradeCleanIds,
    priceSnapshotIds,
    componentSnapshotIds,
    marketCapIds,
    eligibilityIds,
    latestBoardIds,
  ] = await Promise.all([
    supabase
      .from("apt_complex")
      .select("complex_id, apt_name_ko, region_id, address_jibun")
      .in("complex_id", candidateIds)
      .limit(candidateIds.length),
    supabase
      .from("koaptix_complex_region_map")
      .select("complex_id, lawd_cd, sgg_cd, sigungu_name, umd_nm")
      .in("complex_id", candidateIds)
      .limit(candidateIds.length),
    supabase
      .from("complex_name_alias")
      .select("complex_id, alias_name")
      .in("complex_id", candidateIds)
      .limit(candidateIds.length * 4),
    supabase
      .from("complex_external_id")
      .select("complex_id, source_system, external_id")
      .in("complex_id", candidateIds)
      .limit(candidateIds.length * 4),
    fetchDiscoveryEvidenceSet(
      supabase,
      "apt_complex_area_cluster_household",
      candidateIds,
    ),
    fetchDiscoveryEvidenceSet(supabase, "apt_trade_clean", candidateIds),
    fetchDiscoveryEvidenceSet(
      supabase,
      "apt_area_cluster_price_snapshot",
      candidateIds,
    ),
    fetchDiscoveryEvidenceSet(
      supabase,
      "apt_market_cap_cluster_component_snapshot",
      candidateIds,
    ),
    fetchDiscoveryEvidenceSet(supabase, "apt_market_cap_snapshot", candidateIds),
    fetchDiscoveryEvidenceSet(
      supabase,
      "complex_eligibility_snapshot",
      candidateIds,
    ),
    fetchDiscoveryLatestBoardSet(supabase, candidateIds, universeCode, publication),
  ]);
  // Public detail now uses the same selected public TOP1000 as ranked search.
  // Historical/internal detail existence must not hide an unranked candidate.
  const detailIds = latestBoardIds;

  if (complexResult.error) throw complexResult.error;
  if (regionMapResult.error) throw regionMapResult.error;

  if (aliasResult.error) {
    console.info("[API /api/search] discovery generic alias evidence skipped", {
      message: aliasResult.error.message,
    });
  }

  if (externalIdResult.error) {
    console.info("[API /api/search] discovery generic external-id evidence skipped", {
      message: externalIdResult.error.message,
    });
  }

  const complexById = keyRowsByComplexId(
    (complexResult.data ?? []) as DiscoveryAptComplexRow[],
  );
  const regionMapById = keyRowsByComplexId(
    (regionMapResult.data ?? []) as DiscoveryRegionMapRow[],
  );
  const mapEvidence = ((regionMapResult.data ?? []) as DiscoveryRegionMapRow[])
    .map(toDiscoveryRegionMapEvidence)
    .filter((row): row is DiscoveryRegionEvidence => row !== null);
  const missingRegionIds = getMissingDiscoveryRegionComplexIds(
    candidateIds,
    mapEvidence,
  );
  const fallbackHydration = await hydrateDiscoveryRegionFallbacks(
    supabase,
    missingRegionIds,
  );
  if (fallbackHydration.failure) {
    console.info("[API /api/search] discovery region fallback skipped", {
      failure: fallbackHydration.failure,
      candidateCount: missingRegionIds.length,
    });
  } else if (
    missingRegionIds.length > 0 &&
    fallbackHydration.evidence.length === 0
  ) {
    console.info("[API /api/search] discovery region fallback unresolved", {
      candidateCount: missingRegionIds.length,
    });
  }
  const resolvedRegionById = mergeDiscoveryRegionEvidence(
    candidateIds,
    mapEvidence,
    fallbackHydration.evidence,
  );
  const aliasesById = groupRowsByComplexId(
    (aliasResult.data ?? []) as DiscoveryAliasRow[],
  );
  const externalIdIds = complexIdSetFromRows(
    ((externalIdResult.data ?? []) as DiscoveryExternalIdRow[]).filter((row) =>
      String(row.source_system ?? "").toLowerCase().includes("kapt"),
    ),
  );

  return candidateIds
    .map((complexId): DiscoverySeed | null => {
      if (alreadyRankedIds.has(complexId)) return null;

      const complex = complexById.get(complexId) ?? null;
      const regionEvidence = resolvedRegionById.get(complexId) ?? null;
      const regionMap = toDiscoveryRegionMapRow(regionEvidence);
      if (
        !regionMapMatchesDiscoveryScope(
          regionMap,
          universeCode,
          effectiveRegionCode,
        )
      ) {
        return null;
      }

      const aliases = aliasesById.get(complexId) ?? [];
      const flags = {
        hasAlias: aliases.length > 0,
        hasExternalId: externalIdIds.has(complexId),
        hasAreaHousehold: areaHouseholdIds.has(complexId),
        hasTradeClean: tradeCleanIds.has(complexId),
        hasPriceSnapshot: priceSnapshotIds.has(complexId),
        hasComponentSnapshot: componentSnapshotIds.has(complexId),
        hasMarketCap: marketCapIds.has(complexId),
        hasEligibility: eligibilityIds.has(complexId),
        hasLatestBoard: latestBoardIds.has(complexId),
        hasDetail: detailIds.has(complexId),
      };
      const assessment = assessDiscoveryCandidate(
        q,
        complex,
        regionMap,
        aliases,
        effectiveRegionCode,
        flags,
      );

      if (!assessment.passes || !complex || !regionMap) {
        if (regionEvidence?.source === "APT_COMPLEX_REGION_FALLBACK") {
          console.info("[API /api/search] discovery fallback assessment excluded", {
            score: assessment.score,
            hasLatestBoard: flags.hasLatestBoard,
            hasDetail: flags.hasDetail,
          });
        }
        return null;
      }

      const regionLabel =
        [regionMap.sigungu_name ?? null, regionMap.umd_nm ?? null]
          .filter(Boolean)
          .join(" ") || "지역 확인";

      return {
        complexId,
        fallbackName: complex.apt_name_ko ?? "관측 후보",
        fallbackRegionLabel: regionLabel,
        warnings: assessment.warnings,
        matchScore: assessment.score,
        source: "generic",
        regionEvidence: regionEvidence ?? undefined,
      };
    })
    .filter((seed): seed is DiscoverySeed => seed !== null)
    .sort((a, b) => b.matchScore - a.matchScore || a.complexId.localeCompare(b.complexId))
    .slice(0, SEARCH_DISCOVERY_CANDIDATE_LIMIT);
}

function buildDiscoveryCopy({
  warnings,
  hasAreaHousehold,
  hasTradeClean,
}: DiscoveryCopyEvidence) {
  const hasSourceWarning = warnings.includes("SOURCE_IDENTITY_AMBIGUOUS");
  let message =
    "면적별 세대수와 실제 거래를 확인 중이에요. 확인이 끝나면 시가총액과 순위를 계산할 수 있어요.";

  if (hasAreaHousehold && hasTradeClean) {
    message =
      "실제 거래와 면적별 세대수는 확인했어요. 시가총액과 순위를 공개하기 위한 나머지 확인이 필요해요.";
  } else if (hasAreaHousehold) {
    message =
      "면적별 세대수는 확인했어요. 실제 거래와 시가총액·순위 자료는 아직 확인 중이에요.";
  } else if (hasTradeClean) {
    message =
      "실제 거래는 확인했어요. 면적별 세대수와 시가총액·순위 자료는 아직 확인 중이에요.";
  }

  return {
    badge: "순위 준비 중",
    message,
    helperText: hasSourceWarning
      ? "순위를 공개하기 전에 거래·세대수 자료가 이 단지의 자료인지, 공개 조건을 충족하는지 확인하고 있어요. 일부 자료는 출처를 더 확인해야 해요."
      : "순위를 공개하기 전에 거래·세대수 자료가 이 단지의 자료인지, 공개 조건을 충족하는지 확인하고 있어요.",
  };
}

async function loadDiscoveryCandidates(
  q: string,
  universeCode: string,
  alreadyRankedIds: Set<string>,
  classification: SearchQueryClassification,
  effectiveRegionScope: EffectiveRegionScope | null,
  publication: KoaptixPublicationSelectionIdentity,
): Promise<DiscoveryCandidate[]> {
  if (classification.discoveryMode === "DISABLED_FOR_BROAD_NATIONAL") {
    return [];
  }

  try {
    const supabase = createDiscoverySupabase();
    const fixtureSeeds: DiscoverySeed[] = getDiscoveryFixtureSeeds(
      q,
      universeCode,
      effectiveRegionScope?.regionCode ?? null,
    ).map((seed) => ({
      ...seed,
      matchScore: 10_000,
      source: "fixture",
    }));
    const genericSeeds = await loadGenericDiscoverySeeds(
      supabase,
      q,
      universeCode,
      alreadyRankedIds,
      classification,
      effectiveRegionScope?.regionCode ?? null,
      publication,
    );
    const seeds = mergeDiscoverySeeds([...fixtureSeeds, ...genericSeeds]);
    if (seeds.length === 0) return [];

    const candidateIds = seeds.map((seed) => seed.complexId);

    const [
      complexResult,
      regionMapResult,
      aliasResult,
      externalIdResult,
      areaHouseholdIds,
      tradeCleanIds,
      priceSnapshotIds,
      componentSnapshotIds,
      marketCapIds,
      eligibilityIds,
      latestBoardIds,
    ] = await Promise.all([
      supabase
        .from("apt_complex")
        .select("complex_id, apt_name_ko, region_id, address_jibun")
        .in("complex_id", candidateIds),
      supabase
        .from("koaptix_complex_region_map")
        .select("complex_id, lawd_cd, sgg_cd, sigungu_name, umd_nm")
        .in("complex_id", candidateIds),
      supabase
        .from("complex_name_alias")
        .select("complex_id, alias_name")
        .in("complex_id", candidateIds),
      supabase
        .from("complex_external_id")
        .select("complex_id, source_system, external_id")
        .in("complex_id", candidateIds),
      fetchDiscoveryEvidenceSet(
        supabase,
        "apt_complex_area_cluster_household",
        candidateIds,
      ),
      fetchDiscoveryEvidenceSet(supabase, "apt_trade_clean", candidateIds),
      fetchDiscoveryEvidenceSet(
        supabase,
        "apt_area_cluster_price_snapshot",
        candidateIds,
      ),
      fetchDiscoveryEvidenceSet(
        supabase,
        "apt_market_cap_cluster_component_snapshot",
        candidateIds,
      ),
      fetchDiscoveryEvidenceSet(supabase, "apt_market_cap_snapshot", candidateIds),
      fetchDiscoveryEvidenceSet(
        supabase,
        "complex_eligibility_snapshot",
        candidateIds,
      ),
      fetchDiscoveryLatestBoardSet(supabase, candidateIds, universeCode, publication),
    ]);
    const detailIds = latestBoardIds;

    if (complexResult.error) throw complexResult.error;
    if (regionMapResult.error) throw regionMapResult.error;

    const complexById = keyRowsByComplexId(
      (complexResult.data ?? []) as DiscoveryAptComplexRow[],
    );
    const regionMapById = keyRowsByComplexId(
      (regionMapResult.data ?? []) as DiscoveryRegionMapRow[],
    );
    const mapEvidence = ((regionMapResult.data ?? []) as DiscoveryRegionMapRow[])
      .map(toDiscoveryRegionMapEvidence)
      .filter((row): row is DiscoveryRegionEvidence => row !== null);
    const resolvedRegionById = mergeDiscoveryRegionEvidence(
      candidateIds,
      mapEvidence,
      seeds
        .map((seed) => seed.regionEvidence ?? null)
        .filter(
          (row): row is DiscoveryRegionEvidence =>
            row?.source === "APT_COMPLEX_REGION_FALLBACK",
        ),
    );
    const aliasIds = complexIdSetFromRows(
      (aliasResult.data ?? []) as DiscoveryAliasRow[],
    );
    const externalIdIds = complexIdSetFromRows(
      ((externalIdResult.data ?? []) as DiscoveryExternalIdRow[]).filter((row) =>
        String(row.source_system ?? "").toLowerCase().includes("kapt"),
      ),
    );

    if (aliasResult.error) {
      console.info("[API /api/search] discovery alias evidence skipped", {
        message: aliasResult.error.message,
      });
    }

    if (externalIdResult.error) {
      console.info("[API /api/search] discovery external-id evidence skipped", {
        message: externalIdResult.error.message,
      });
    }

    return dedupeDiscoveryByComplexId(
      seeds
      .map((seed): DiscoveryCandidate | null => {
        const complexId = seed.complexId;

        const complex = complexById.get(complexId) ?? null;
        const regionEvidence = resolvedRegionById.get(complexId) ?? null;
        const regionMap = toDiscoveryRegionMapRow(regionEvidence);
        if (!complex || !regionMap) return null;
        if (
          !regionMapMatchesDiscoveryScope(
            regionMap,
            universeCode,
            effectiveRegionScope?.regionCode ?? null,
          )
        ) {
          return null;
        }

        const hasRank = alreadyRankedIds.has(complexId);
        const hasDetail = detailIds.has(complexId);
        const hasLatestBoard = latestBoardIds.has(complexId);
        if (
          !isDiscoveryOnlyEligible(
            complexId,
            alreadyRankedIds,
            latestBoardIds,
            detailIds,
          )
        ) {
          if (regionEvidence?.source === "APT_COMPLEX_REGION_FALLBACK") {
            console.info("[API /api/search] discovery fallback partition excluded", {
              hasRank,
              hasLatestBoard,
              hasDetail,
            });
          }
          return null;
        }

        const sigunguName = regionMap.sigungu_name ?? null;
        const umdName = regionMap.umd_nm ?? null;
        const regionLabel =
          [sigunguName, umdName].filter(Boolean).join(" ") ||
          seed.fallbackRegionLabel;
        const warnings = Array.from(new Set(seed.warnings));
        const hasAreaHousehold = areaHouseholdIds.has(complexId);
        const hasTradeClean = tradeCleanIds.has(complexId);

        return {
          discoveryId: `observation-ready:${complexId}`,
          complexId,
          displayName: complex.apt_name_ko ?? seed.fallbackName,
          regionLabel,
          sigunguName,
          umdName,
          regionEvidence: regionEvidence?.source,
          discoveryStatus: "OBSERVATION_READY",
          evidenceFlags: {
            hasComplex: true,
            hasAlias: aliasIds.has(complexId),
            hasExternalId: externalIdIds.has(complexId),
            hasRegionMap: regionEvidence?.source === "REGION_MAP",
            hasAreaHousehold,
            hasTradeClean,
            hasPriceSnapshot: priceSnapshotIds.has(complexId),
            hasComponentSnapshot: componentSnapshotIds.has(complexId),
            hasMarketCap: marketCapIds.has(complexId),
            hasEligibility: eligibilityIds.has(complexId),
            hasRank,
            hasLatestBoard,
            hasDetail,
          },
          warnings,
          copy: buildDiscoveryCopy({
            warnings,
            hasAreaHousehold,
            hasTradeClean,
          }),
          disabledActions: {
            openRankedDetail: true,
            showMarketCap: true,
            showRank: true,
            showChart: true,
          },
        };
      })
      .filter((candidate): candidate is DiscoveryCandidate => candidate !== null),
      alreadyRankedIds,
    )
      .slice(0, SEARCH_DISCOVERY_CANDIDATE_LIMIT);
  } catch (error) {
    console.info("[API /api/search] discovery candidates skipped", {
      universeCode,
      queryLength: q.length,
      message: getErrorMessage(error),
    });

    throw new Error("DISCOVERY_LOOKUP_FAILED");
  }
}

function getSearchSourceLimit() {
  // Keep the source window modest so command/search does not hit the slower
  // large regional board path during cold starts.
  return 80;
}

type RegionalNameCompanionIntent = {
  nameQuery: string;
  normalizedNameTerms: string[];
  normalizedLocationTerms: string[];
  candidateUniverseCodes: string[];
};

type ScoredRegionalNameCompanionItem = {
  item: PublishedRankingItem;
  score: number;
  universeIndex: number;
  sourceIndex: number;
};

const SUPPORTED_MACRO_AUXILIARY_UNIVERSE_CODES = Array.from(
  new Set(
    REGION_AUXILIARY_CANDIDATES.map((candidate) => candidate.universeCode),
  ),
).filter((universeCode) => universeCode !== DEFAULT_UNIVERSE_CODE);

const STRICT_REGION_QUERY_ALIASES = new Set(
  REGION_AUXILIARY_CANDIDATES.flatMap((candidate) =>
    candidate.aliases.map(normalizeSearchToken),
  ),
);

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const normalized = value.replace(/,/g, "").trim();
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toRankingItem(
  source: SearchBoardRow,
  fallbackUniverseCode: string,
): PublishedRankingItem {
  const row = withVerifiedPropertyProfile(source);
  const buildYear = toNullableNumber(row.build_year ?? row.approval_year);
  const households = toNullableNumber(
    row.household_count ?? row.total_household_count ?? row.households,
  );
  const recovery = toNullableNumber(
    row.recovery_52w ?? row.recovery_rate_52w,
  );
  const identity = {
    ...requirePublicationIdentity(row, "UNIVERSE_SERVICE"),
    surface_code: "UNIVERSE_SERVICE" as const,
  };
  const rank = toNullableNumber(row.rank_all ?? row.rank) ?? 0;
  const marketCapKrw = toNullableNumber(row.market_cap_krw) ?? 0;
  const marketCapTrillionKrw = toNullableNumber(
    row.market_cap_trillion_krw,
  );

  return {
    ...identity,
    complexId: String(row.complex_id ?? row.id),

    name: row.apt_name_ko ?? row.name ?? "",
    apt_name_ko: row.apt_name_ko ?? row.name ?? "",
    snapshotDate: row.snapshot_date,

    rank,
    rank_all: rank,

    sigunguName: row.sigungu_name ?? "",
    sigungu_name: row.sigungu_name ?? "",

    legalDongName: row.legal_dong_name ?? "",
    legal_dong_name: row.legal_dong_name ?? "",

    marketCapKrw,
    ...readPriceProvenance(row),
    market_cap_krw: marketCapKrw,

    marketCapTrillionKrw,
    market_cap_trillion_krw: marketCapTrillionKrw,

    rankDelta7d: toNullableNumber(row.rank_delta_w ?? row.rank_delta_7d),
    rank_delta_w: toNullableNumber(row.rank_delta_w ?? row.rank_delta_7d),

    rankMovement: row.rank_movement ?? null,
    rank_movement: row.rank_movement ?? null,

    previousRankAll: toNullableNumber(row.previous_rank_all),
    previous_rank_all: toNullableNumber(row.previous_rank_all),

    recoveryRate52w: recovery,
    recovery_52w: recovery,

    locationLabel: [
      row.sigungu_name ?? "",
      row.legal_dong_name ?? "",
      row.apt_name_ko ?? "",
    ]
      .filter(Boolean)
      .join(" "),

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

function selectMatchingPublicationItems(
  items: readonly RankingItem[],
  expected: KoaptixPublicationSelectionIdentity,
): PublishedRankingItem[] {
  return items.filter((item): item is PublishedRankingItem => {
    try {
      const identity = requirePublicationIdentity(item, "UNIVERSE_SERVICE");
      return (
        identity.generation_id === expected.generation_id &&
        identity.publication_version === expected.publication_version &&
        identity.publication_event_id === expected.publication_event_id &&
        identity.published_at === expected.published_at &&
        identity.surface_code === expected.surface_code
      );
    } catch {
      return false;
    }
  });
}

function isPublishedRankingVisibleTop1000(item: RankingItem): boolean {
  const rank = toNullableNumber(item.rank_all ?? item.rank);
  return rank !== null && rank >= 1 && rank <= 1000;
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

  return "Unknown search error";
}

function normalizeSearchToken(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

function stripKoreanLocationSuffix(value: unknown) {
  const normalized = String(value ?? "").trim();
  if (normalized.length <= 2) return normalized;

  return normalized.replace(/(\uB3D9|\uAC00)$/, "");
}

function hasHangul(value: string) {
  return /[\uAC00-\uD7A3]/.test(value);
}

function isKoreanLocationToken(value: string) {
  return /[\uB3D9\uAC00\uC74D\uBA74\uB9AC\uAD6C\uAD70\uC2DC]$/.test(
    value.trim(),
  );
}

function getSearchTextFields(item: RankingItem) {
  const names = [item.name, item.apt_name_ko, item.searchText].filter(Boolean);
  const regions = [item.sigunguName, item.sigungu_name].filter(Boolean);
  const districts = [item.legalDongName, item.legal_dong_name].filter(Boolean);
  const districtBases = districts
    .map(stripKoreanLocationSuffix)
    .filter((value) => value.length >= 2);
  const regionDistrictCombos = [
    ...regions.flatMap((region) =>
      districts.map((district) => `${region} ${district}`),
    ),
    ...regions.flatMap((region) =>
      districtBases.map((district) => `${region} ${district}`),
    ),
  ];
  const locationCombos = [
    ...districts.flatMap((district) =>
      names.map((name) => `${district} ${name}`),
    ),
    ...districtBases.flatMap((district) =>
      names.map((name) => `${district} ${name}`),
    ),
    ...regions.flatMap((region) => names.map((name) => `${region} ${name}`)),
  ];

  return {
    name: names,
    region: regions,
    district: districts,
    location: [item.locationLabel, ...regionDistrictCombos, ...locationCombos],
  };
}

function isStrictRegionIntentQuery(normalizedQuery: string) {
  return STRICT_REGION_QUERY_ALIASES.has(normalizedQuery);
}

function scoreFieldMatch(
  values: unknown[],
  normalizedQuery: string,
  scores: { exact: number; startsWith: number; includes: number },
  allowContains: boolean,
) {
  const normalizedValues = values
    .map(normalizeSearchToken)
    .filter(Boolean);

  if (normalizedValues.some((value) => value === normalizedQuery)) {
    return scores.exact;
  }

  if (normalizedValues.some((value) => value.startsWith(normalizedQuery))) {
    return scores.startsWith;
  }

  if (
    allowContains &&
    normalizedValues.some((value) => value.includes(normalizedQuery))
  ) {
    return scores.includes;
  }

  return null;
}

function scoreItemSearchMatch(item: RankingItem, q: string) {
  const normalizedQuery = normalizeSearchToken(q);
  if (!normalizedQuery) return null;

  const fields = getSearchTextFields(item);
  const strictRegionIntent = isStrictRegionIntentQuery(normalizedQuery);
  const nameScore = scoreFieldMatch(
    fields.name,
    normalizedQuery,
    { exact: 1000, startsWith: 900, includes: 800 },
    true,
  );

  if (nameScore !== null) return nameScore;
  if (!strictRegionIntent && fields.name.some(name => matchesComplexNameQuery(name, q))) return 780;

  const regionScore = scoreFieldMatch(
    fields.region,
    normalizedQuery,
    { exact: 760, startsWith: 720, includes: 520 },
    !strictRegionIntent,
  );

  if (regionScore !== null) return regionScore;

  const districtScore = scoreFieldMatch(
    fields.district,
    normalizedQuery,
    { exact: 700, startsWith: 660, includes: 460 },
    !strictRegionIntent,
  );

  if (districtScore !== null) return districtScore;

  return scoreFieldMatch(
    fields.location,
    normalizedQuery,
    { exact: 640, startsWith: 600, includes: 400 },
    !strictRegionIntent,
  );
}

function filterItemsByQuery(items: RankingItem[], q: string) {
  return items
    .map((item, index) => ({
      item,
      index,
      score: scoreItemSearchMatch(item, q),
    }))
    .filter(
      (entry): entry is { item: RankingItem; index: number; score: number } =>
        entry.score !== null,
    )
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}

function scoreItemRegionalAuxiliaryMatch(item: RankingItem, terms: string[]) {
  const normalizedTerms = terms.map(normalizeSearchToken).filter(Boolean);
  if (normalizedTerms.length === 0) return null;

  const fields = getSearchTextFields(item);
  let bestScore: number | null = null;

  for (const normalizedTerm of normalizedTerms) {
    const regionScore = scoreFieldMatch(
      fields.region,
      normalizedTerm,
      { exact: 760, startsWith: 720, includes: 0 },
      false,
    );
    const districtScore = scoreFieldMatch(
      fields.district,
      normalizedTerm,
      { exact: 800, startsWith: 760, includes: 0 },
      false,
    );
    const locationScore = scoreFieldMatch(
      fields.location,
      normalizedTerm,
      { exact: 740, startsWith: 700, includes: 560 },
      normalizedTerm.length >= 3,
    );
    const score = Math.max(
      regionScore ?? -1,
      districtScore ?? -1,
      locationScore ?? -1,
    );

    if (score >= 0) {
      bestScore = Math.max(bestScore ?? 0, score);
    }
  }

  return bestScore;
}

function filterItemsByRegionalAuxiliaryTerms(
  items: RankingItem[],
  terms: string[],
) {
  return items
    .map((item, index) => ({
      item,
      index,
      score: scoreItemRegionalAuxiliaryMatch(item, terms),
    }))
    .filter(
      (entry): entry is { item: RankingItem; index: number; score: number } =>
        entry.score !== null,
    )
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
}

function normalizeExactName(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function mergeUniqueByComplexId(items: RankingItem[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = String(item.complexId ?? "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function excludeAlreadyShownItems(
  items: RankingItem[],
  alreadyShownItems: RankingItem[],
) {
  const shownIds = new Set(alreadyShownItems.map((item) => item.complexId));
  return items.filter((item) => !shownIds.has(item.complexId));
}

function getRegionAuxiliaryUniverseCodes(q: string) {
  return Array.from(
    new Set(
      getRegionAuxiliaryCandidateMatches(q).map(
        (candidate) => candidate.universeCode,
      ),
    ),
  );
}

function getRegionAuxiliaryCandidateMatches(q: string) {
  const normalizedQuery = normalizeSearchToken(q);
  if (normalizedQuery.length < 2) return [];

  return REGION_AUXILIARY_CANDIDATES.filter((candidate) =>
    candidate.aliases.some((alias) => {
      const normalizedAlias = normalizeSearchToken(alias);
      return (
        normalizedQuery === normalizedAlias ||
        normalizedAlias.startsWith(normalizedQuery)
      );
    }),
  );
}

function getUniqueNormalizedTerms(values: string[]) {
  return Array.from(
    new Set(values.map(normalizeSearchToken).filter((value) => value.length >= 2)),
  );
}

function getQueryTokens(q: string) {
  return q.trim().split(/\s+/).filter(Boolean);
}

function getMacroUniverseCodesForRegionToken(token: string) {
  const normalizedToken = normalizeSearchToken(token);
  if (normalizedToken.length < 2) return [];

  return Array.from(
    new Set(
      REGION_AUXILIARY_CANDIDATES.filter((candidate) =>
        [...candidate.aliases, ...(candidate.broadAliases ?? [])].some(
          (alias) => normalizeSearchToken(alias) === normalizedToken,
        ),
      ).map((candidate) => candidate.universeCode),
    ),
  ).filter((universeCode) => universeCode !== DEFAULT_UNIVERSE_CODE);
}

function isMacroRegionToken(token: string) {
  return getMacroUniverseCodesForRegionToken(token).length > 0;
}

function isExplicitRegionalNameLocationToken(token: string) {
  return isKoreanLocationToken(token) || isMacroRegionToken(token);
}

function buildRegionalNameCompanionIntent(
  q: string,
): RegionalNameCompanionIntent | null {
  const trimmed = q.trim();
  const normalizedQuery = normalizeSearchToken(trimmed);
  if (normalizedQuery.length < 2 || !hasHangul(trimmed)) return null;

  const tokens = getQueryTokens(trimmed);
  const locationTokens = tokens.filter(isExplicitRegionalNameLocationToken);
  const nameTokens = tokens.filter(
    (token) => !isExplicitRegionalNameLocationToken(token),
  );

  if (locationTokens.length > 0 && nameTokens.length === 0) return null;

  const rawNameTerms = [
    ...(locationTokens.length === 0 ? [trimmed] : []),
    ...(nameTokens.length > 0 ? [nameTokens.join(" ")] : []),
    ...(nameTokens.length === 1 ? nameTokens : []),
  ];
  const normalizedNameTerms = getUniqueNormalizedTerms(rawNameTerms);

  if (normalizedNameTerms.length === 0) return null;

  const macroCandidateCodes = Array.from(
    new Set(locationTokens.flatMap(getMacroUniverseCodesForRegionToken)),
  );

  return {
    nameQuery: locationTokens.length ? nameTokens.join(" ") : trimmed,
    normalizedNameTerms,
    normalizedLocationTerms: getUniqueNormalizedTerms(locationTokens),
    candidateUniverseCodes:
      macroCandidateCodes.length > 0
        ? macroCandidateCodes
        : SUPPORTED_MACRO_AUXILIARY_UNIVERSE_CODES,
  };
}

function isMacroLocationTermSatisfiedByUniverse(
  normalizedLocationTerm: string,
  universeCode: string,
) {
  return REGION_AUXILIARY_CANDIDATES.some(
    (candidate) =>
      candidate.universeCode === universeCode &&
      [...candidate.aliases, ...(candidate.broadAliases ?? [])].some(
        (alias) => normalizeSearchToken(alias) === normalizedLocationTerm,
      ),
  );
}

function scoreRegionalNameCompanionLocationTerm(
  item: RankingItem,
  normalizedLocationTerm: string,
  universeCode: string,
) {
  if (
    isMacroLocationTermSatisfiedByUniverse(normalizedLocationTerm, universeCode)
  ) {
    return 900;
  }

  const fields = getSearchTextFields(item);
  const regionScore = scoreFieldMatch(
    fields.region,
    normalizedLocationTerm,
    { exact: 820, startsWith: 760, includes: 0 },
    false,
  );
  const districtScore = scoreFieldMatch(
    fields.district,
    normalizedLocationTerm,
    { exact: 860, startsWith: 800, includes: 0 },
    false,
  );
  const locationScore = scoreFieldMatch(
    fields.location,
    normalizedLocationTerm,
    { exact: 780, startsWith: 740, includes: 620 },
    normalizedLocationTerm.length >= 3,
  );
  const score = Math.max(
    regionScore ?? -1,
    districtScore ?? -1,
    locationScore ?? -1,
  );

  return score >= 0 ? score : null;
}

function scoreRegionalNameCompanionLocationMatch(
  item: RankingItem,
  normalizedLocationTerms: string[],
  universeCode: string,
) {
  if (normalizedLocationTerms.length === 0) return 0;

  let totalScore = 0;

  for (const normalizedLocationTerm of normalizedLocationTerms) {
    const termScore = scoreRegionalNameCompanionLocationTerm(
      item,
      normalizedLocationTerm,
      universeCode,
    );

    if (termScore === null) return null;
    totalScore += termScore;
  }

  return totalScore;
}

function scoreRegionalNameCompanionNameMatch(
  item: RankingItem,
  normalizedNameTerms: string[],
) {
  const fields = getSearchTextFields(item);
  let bestScore: number | null = null;

  normalizedNameTerms.forEach((normalizedNameTerm, index) => {
    const score = scoreFieldMatch(
      fields.name,
      normalizedNameTerm,
      { exact: 1120, startsWith: 1040, includes: 920 },
      true,
    );

    if (score !== null) {
      bestScore = Math.max(bestScore ?? 0, score - index * 20);
    }
  });

  return bestScore;
}

function scoreRegionalNameCompanionItem(
  item: RankingItem,
  intent: RegionalNameCompanionIntent,
  universeCode: string,
) {
  const nameScore = scoreRegionalNameCompanionNameMatch(
    item,
    intent.normalizedNameTerms,
  );
  const resolvedNameScore = nameScore ?? (getSearchTextFields(item).name.some(name => matchesComplexNameQuery(name, intent.nameQuery)) ? 880 : null);
  if (resolvedNameScore === null) return null;

  const locationScore = scoreRegionalNameCompanionLocationMatch(
    item,
    intent.normalizedLocationTerms,
    universeCode,
  );
  if (locationScore === null) return null;

  return resolvedNameScore + locationScore;
}

function getRegionAuxiliaryFallbackSearchTerms(q: string, universeCode: string) {
  return Array.from(
    new Set(
      getRegionAuxiliaryCandidateMatches(q)
        .filter((candidate) => candidate.universeCode === universeCode)
        .flatMap((candidate) => candidate.fallbackSearchTerms ?? []),
    ),
  );
}

function getKoreaAllDongAuxiliarySearchTerms(q: string) {
  const trimmed = q.trim();
  const normalizedQuery = normalizeSearchToken(trimmed);
  if (normalizedQuery.length < 2 || !hasHangul(trimmed)) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const lastToken = tokens[tokens.length - 1] ?? trimmed;
  const explicitLocationTokens = tokens.filter(isKoreanLocationToken);
  const hasNonLocationNameToken = tokens.some(
    (token) => !isKoreanLocationToken(token) && !isMacroRegionToken(token),
  );

  if (explicitLocationTokens.length > 0 && hasNonLocationNameToken) {
    return [];
  }

  const looksLocationLike =
    isKoreanLocationToken(lastToken) ||
    explicitLocationTokens.length > 0 ||
    normalizedQuery.length <= 3;

  if (!looksLocationLike) return [];

  const terms = new Set<string>([trimmed]);

  if (tokens.length >= 2) {
    terms.add(tokens.slice(-2).join(" "));
  }

  terms.add(lastToken);

  const lastTokenBase = stripKoreanLocationSuffix(lastToken);
  if (lastTokenBase.length >= 2 && lastTokenBase !== lastToken) {
    terms.add(lastTokenBase);
  }

  return Array.from(terms);
}

function isBroadRegionUniverseQuery(q: string, universeCode: string) {
  const normalizedQuery = normalizeSearchToken(q);
  const candidate = REGION_AUXILIARY_CANDIDATES.find(
    (entry) => entry.universeCode === universeCode,
  );

  return Boolean(
    candidate?.broadAliases?.some(
      (alias) => normalizeSearchToken(alias) === normalizedQuery,
    ),
  );
}

async function loadRegionAuxiliaryItems(
  q: string,
  localItems: RankingItem[],
  limit: number,
) {
  let candidateCodes = getRegionAuxiliaryUniverseCodes(q);
  const dongAuxiliarySearchTerms =
    candidateCodes.length === 0 && localItems.length === 0
      ? getKoreaAllDongAuxiliarySearchTerms(q)
      : [];
  const auxiliaryLimit = Math.max(
    0,
    Math.min(
      dongAuxiliarySearchTerms.length > 0
        ? SEARCH_KOREA_ALL_DONG_AUXILIARY_RESULT_LIMIT
        : 8,
      limit,
    ),
  );
  if (auxiliaryLimit <= 0) return [];

  if (candidateCodes.length === 0 && dongAuxiliarySearchTerms.length > 0) {
    // V2.1 bounded dong fallback: only for KOREA_ALL misses and only across
    // macro universes already proven usable by the current search route.
    candidateCodes = SUPPORTED_MACRO_AUXILIARY_UNIVERSE_CODES;
  }

  if (candidateCodes.length === 0) return [];

  const candidateResults = await Promise.all(
    candidateCodes.map(async (candidateCode) => {
      const resolution = resolveUniverseRequest(candidateCode, {
        capability: "search",
      });

      if (resolution.universeUnavailable) {
        return [] as RankingItem[];
      }

      try {
        const source = await loadSourceItems(resolution.renderedUniverseCode);
        let matchedItems =
          dongAuxiliarySearchTerms.length > 0
            ? filterItemsByRegionalAuxiliaryTerms(
                source.items,
                dongAuxiliarySearchTerms,
              )
            : filterItemsByQuery(source.items, q);

        if (
          matchedItems.length === 0 &&
          dongAuxiliarySearchTerms.length === 0
        ) {
          const fallbackTerms = getRegionAuxiliaryFallbackSearchTerms(
            q,
            resolution.renderedUniverseCode,
          );
          matchedItems = mergeUniqueByComplexId(
            fallbackTerms.flatMap((term) => filterItemsByQuery(source.items, term)),
          );
        }

        if (
          matchedItems.length === 0 &&
          dongAuxiliarySearchTerms.length > 0
        ) {
          matchedItems = fetchRankVisibleRegionalAuxiliaryItems(
            source.items,
            dongAuxiliarySearchTerms,
          );
        }

        if (
          matchedItems.length === 0 &&
          isBroadRegionUniverseQuery(q, resolution.renderedUniverseCode)
        ) {
          return source.items;
        }

        return matchedItems;
      } catch (error) {
        console.info("[API /api/search] regional auxiliary skipped", {
          candidateCode,
          queryLength: q.length,
          message: getErrorMessage(error),
        });

        return [] as RankingItem[];
      }
    }),
  );

  return excludeAlreadyShownItems(
    mergeUniqueByComplexId(candidateResults.flat()),
    localItems,
  ).slice(0, auxiliaryLimit);
}

function buildUnavailableSearchPayload(
  resolution: UniverseRequestResolution,
  limit: number,
) {
  return {
    ok: false,
    ...buildUniverseResolutionMetadata(resolution),
    requestedLimit: limit,
    resultCount: 0,
    source: "empty_degraded",
    cacheState: "miss",
    fallbackMode: "none",
    fallbackUsed: false,
    degraded: false,
    resultOrder: ["localItems", "globalItems"],
    localItems: [],
    globalItems: [],
    discoveryCandidates: [],
    message: resolution.reason ?? "universe_unavailable",
  };
}

async function fetchSourceItems(
  universeCode: string,
  sourceLimit: number,
) {
  const rows: SearchBoardRow[] = await getLatestRankBoard(
    universeCode,
    sourceLimit,
  );
  const identity = requireUniformUniverseServicePublication(rows, universeCode);
  const items = rows.map((row) =>
    toRankingItem({ ...row, ...identity }, universeCode),
  );

  return { identity, items };
}

async function fetchRankVisibleFallbackItems(
  items: PublishedRankingItem[],
  q: string,
  universeCode: string,
  preloadedRows?: PublishedNameSearchRow[],
): Promise<PublishedRankingItem[]> {
  const normalizedQ = normalizeExactName(q);
  if (!normalizedQ) return [];

  // Bounded rank-visible fallback: search only the approved Top1000-style
  // rank-board path, never apt_complex-only discovery or unranked rows.
  const namedRows = preloadedRows ?? await loadPublishedNameMatches(createDiscoverySupabase(), q, [universeCode]);
  return mergeUniqueByComplexId([...filterItemsByQuery(
    items.filter(isPublishedRankingVisibleTop1000),
    q,
  ), ...namedRows.map(row => ({ ...toRankingItem(row, universeCode), searchText: row.searchText }))])
    .slice(0, SEARCH_RANK_VISIBLE_FALLBACK_RESULT_LIMIT) as PublishedRankingItem[];
}

function fetchRankVisibleRegionalAuxiliaryItems(
  items: PublishedRankingItem[],
  terms: string[],
): PublishedRankingItem[] {
  if (terms.length === 0) return [];

  return filterItemsByRegionalAuxiliaryTerms(
    items.filter(isPublishedRankingVisibleTop1000),
    terms,
  ).slice(0, SEARCH_KOREA_ALL_DONG_AUXILIARY_RESULT_LIMIT) as PublishedRankingItem[];
}

async function fetchRankVisibleRegionalNameCompanionItems(
  universeCode: string,
  intent: RegionalNameCompanionIntent,
  universeIndex: number,
  namedRows?: PublishedNameSearchRow[],
): Promise<ScoredRegionalNameCompanionItem[]> {
  const source = namedRows ? { items: namedRows.map(row => ({ ...toRankingItem(row, universeCode), searchText: row.searchText })) } : await loadSourceItems(universeCode);

  // KOREA_ALL companion search stays bounded to rank-visible regional boards.
  return source.items
    .filter(isPublishedRankingVisibleTop1000)
    .map((item, sourceIndex) => ({
      item,
      sourceIndex,
    }))
    .map(({ item, sourceIndex }) => ({
      item,
      sourceIndex,
      universeIndex,
      score: scoreRegionalNameCompanionItem(item, intent, universeCode),
    }))
    .filter(
      (
        entry,
      ): entry is ScoredRegionalNameCompanionItem =>
        entry.score !== null,
    )
    .sort((a, b) => b.score - a.score || a.sourceIndex - b.sourceIndex)
    .slice(0, SEARCH_REGIONAL_NAME_AUXILIARY_PER_UNIVERSE_LIMIT);
}

async function loadRegionalNameCompanionItems(
  q: string,
  alreadyShownItems: RankingItem[],
  limit: number,
  preloadedRows?: PublishedNameSearchRow[],
) {
  const intent = buildRegionalNameCompanionIntent(q);
  const auxiliaryLimit = Math.max(
    0,
    Math.min(SEARCH_REGIONAL_NAME_AUXILIARY_RESULT_LIMIT, limit),
  );
  if (!intent || auxiliaryLimit <= 0) return [];

  const enabledCodes = intent.candidateUniverseCodes.filter(code => !resolveUniverseRequest(code, { capability: "search" }).universeUnavailable);
  let namedRows: PublishedNameSearchRow[];
  try {
    namedRows = preloadedRows ?? await loadPublishedNameMatches(createDiscoverySupabase(), intent.nameQuery, enabledCodes);
  } catch {
    console.info("[API /api/search] regional named publication lookup unavailable");
    return [];
  }

  const candidateResults = await Promise.all(
    intent.candidateUniverseCodes.map(async (candidateCode, universeIndex) => {
      const resolution = resolveUniverseRequest(candidateCode, {
        capability: "search",
      });

      if (resolution.universeUnavailable) {
        return [] as ScoredRegionalNameCompanionItem[];
      }

      try {
        return await fetchRankVisibleRegionalNameCompanionItems(
          resolution.renderedUniverseCode,
          intent,
          universeIndex,
          namedRows.filter(row => row.universe_code === resolution.renderedUniverseCode),
        );
      } catch (error) {
        console.info("[API /api/search] regional name companion skipped", {
          candidateCode,
          queryLength: q.length,
          message: getErrorMessage(error),
        });

        return [] as ScoredRegionalNameCompanionItem[];
      }
    }),
  );

  const orderedItems = candidateResults
    .flat()
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.universeIndex - b.universeIndex ||
        a.sourceIndex - b.sourceIndex,
    )
    .map((entry) => entry.item);

  return excludeAlreadyShownItems(
    mergeUniqueByComplexId(orderedItems),
    alreadyShownItems,
  ).slice(0, auxiliaryLimit);
}

async function loadSourceItems(
  universeCode: string,
): Promise<SearchSourceResult> {
  const sourceLimit = getSearchSourceLimit();
  try {
    const { identity, items } = await fetchSourceItems(
      universeCode,
      sourceLimit,
    );
    return {
      ...identity,
      items,
      source: "live_latest",
      cacheState: "bypassed",
      fallbackMode: "none",
    };
  } catch {
    const retryLimit = Math.min(sourceLimit, SEARCH_REGIONAL_RETRY_LIMIT);
    const { identity, items } = await fetchSourceItems(
      universeCode,
      retryLimit,
    );
    return {
      ...identity,
      items,
      source: "live_latest",
      cacheState: "bypassed",
      fallbackMode: "none",
    };
  }
}

async function loadGlobalAuxiliaryItems(
  q: string,
  requestedUniverseCode: string,
  localItems: RankingItem[],
  limit: number,
  preloadedRows?: PublishedNameSearchRow[],
) {
  if (requestedUniverseCode === DEFAULT_UNIVERSE_CODE) {
    const regionalAuxiliaryItems = await loadRegionAuxiliaryItems(
      q,
      localItems,
      limit,
    );
    const regionalNameCompanionItems = await loadRegionalNameCompanionItems(
      q,
      [...localItems, ...regionalAuxiliaryItems],
      limit,
      preloadedRows,
    );

    return mergeUniqueByComplexId([
      ...regionalAuxiliaryItems,
      ...regionalNameCompanionItems,
    ]).slice(0, limit);
  }

  const globalLimit = Math.max(0, Math.min(4, limit));
  if (globalLimit <= 0) {
    return [];
  }

  try {
    const globalSource = await loadSourceItems(DEFAULT_UNIVERSE_CODE);
    const matchedGlobalItems = filterItemsByQuery(globalSource.items, q);
    return excludeAlreadyShownItems(matchedGlobalItems, localItems).slice(
      0,
      globalLimit,
    );
  } catch (error) {
    console.info("[API /api/search] global auxiliary skipped", {
      requestedUniverseCode,
      q,
      message: getErrorMessage(error),
    });

    return [];
  }
}

function buildRegionAliasResponseMetadata(
  resolution: RegionResolutionResult,
  sourceWarning: string | null,
): RegionAliasApiMetadata {
  return {
    regionResolution: resolution,
    clarificationChoices: resolution.candidateChoices,
    selectedUniverse: resolution.selectedUniverse,
    effectiveSearchScope: resolution.effectiveRegionScope,
    warnings: Array.from(
      new Set([resolution.warning, sourceWarning].filter(Boolean) as string[]),
    ),
  };
}

function buildRegionAliasFailClosedPayload(
  universeCode: string,
  limit: number,
  metadata: RegionAliasApiMetadata,
) {
  return {
    ok: false,
    universeCode,
    requestedUniverseCode: universeCode,
    renderedUniverseCode: universeCode,
    requestedLimit: limit,
    resultCount: 0,
    source: "empty_degraded",
    cacheState: "bypassed",
    fallbackMode: "same_universe_empty_degraded",
    resultOrder: ["localItems", "globalItems"],
    localItems: [],
    globalItems: [],
    discoveryCandidates: [],
    ...metadata,
  };
}

import { findEstimate } from "../../../lib/koaptix/estimatedPublication.server";

async function currentDiscoveryPrice(candidates: DiscoveryCandidate[]) {
  const edition = candidates.length ? await getCurrentDirectory() : null;
  const ranks = new Map(edition?.rows.map(row => [row.id, row.rank]));
  return (candidate: DiscoveryCandidate): DiscoveryCandidate => {
    const latest = getLocalSaleSnapshot(candidate.complexId)?.latestSale;
    const rank = ranks.get(String(candidate.complexId));
    const nationalRankNote = reviewName(String(candidate.complexId),edition?.edition) ? "임대 세대 확인 중" : !edition ? "현재 전국 공표 순위를 확인할 수 없습니다." :
      rank === undefined ? edition.date + " 전국 순위 미포함" : edition.date + " 전국 " + rank + "위";
    const estimate = rank === undefined ? findEstimate(String(candidate.complexId), edition?.edition) : undefined;
    return {...candidate, nationalRankNote, ...(estimate ? {estimatedCoverage:estimate.coverage} : {}),
      ...(latest ? {saleSummary: {asOf: ARCHIVED_SALES_AS_OF, date: latest.contractDate, low: latest.minPriceManwon, high: latest.maxPriceManwon}} : {})};
  };
}

export async function GET(request: NextRequest) {
  return readPublicResponse(request, readLive);
}

async function readLive(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;

  const enteredQuery = (searchParams.get("q") ?? "").trim();
  const mode = searchParams.get("mode");
  const boardSearch = mode === "board" || mode === "board_facts";
  const districtFilter = boardSearch ? (searchParams.get("district") ?? "").trim() : "";
  const q = [districtFilter, enteredQuery].filter(Boolean).join(" ");
  const autocomplete = searchParams.get("mode") === "autocomplete";
  const rawUniverseCode =
    searchParams.get("universe_code") ?? searchParams.get("universe");

  const limit = parseLimit(searchParams.get("limit"), 12, 5, 20);
  const universeResolution = resolveUniverseRequest(rawUniverseCode, {
    capability: "search",
  });

  if (universeResolution.universeUnavailable) {
    return NextResponse.json(
      buildUnavailableSearchPayload(universeResolution, limit),
      {
        status: 400,
        headers: {
          "Cache-Control": SEARCH_CACHE_CONTROL,
          ...getKoaptixDeploymentHeaders(),
        },
      },
    );
  }

  const requestedUniverseCode = universeResolution.renderedUniverseCode;

  if (normalizeSearchToken(enteredQuery).length < 2) {
    return NextResponse.json(
      {
        ok: false,
        universeCode: requestedUniverseCode,
        requestedUniverseCode,
        renderedUniverseCode: requestedUniverseCode,
        requestedLimit: limit,
        resultCount: 0,
        source: "empty_degraded",
        cacheState: "bypassed",
        fallbackMode: "same_universe_empty_degraded",
        resultOrder: ["localItems", "globalItems"],
        localItems: [],
        globalItems: [],
        discoveryCandidates: [],
      },
      {
        status: 400,
        headers: {
          "Cache-Control": SEARCH_CACHE_CONTROL,
          ...getKoaptixDeploymentHeaders(),
        },
      },
    );
  }

  // Keep the recovery response inside the user's selected geography.
  const salesSearch = mode === "sales";
  const scope = sggPrefixForDiscoveryUniverse(requestedUniverseCode);
  const supportedScope = Boolean(scope) || requestedUniverseCode === DEFAULT_UNIVERSE_CODE;
  const searchAddress = mode === "facts_only" || salesSearch || boardSearch || (autocomplete && /\s/.test(enteredQuery));
  const directory = searchAddress && supportedScope ? searchVerifiedDirectory(enteredQuery, scope, districtFilter, mode !== "board") : null;
  const directoryFields = boardSearch && directory ? {
    directoryCandidates: directory.hits.slice(0, limit).map(directoryCard),
    directoryHasMore: directory.hits.length > limit,
    directoryChoices: directory.choices,
  } : {};
  // With a verified neighbourhood + name, the full ranking board can resolve
  // these IDs against its current publication without a second search.
  const resolvedOnBoard = boardSearch && directory?.localityMatch && directory.hits.length <= limit;
  if (salesSearch || resolvedOnBoard || mode === "board_facts" || mode === "facts_only") {
    const chooseArea = salesSearch && directory?.ambiguousAddress && directory.choices.length > 0;
    const hits = chooseArea ? [] : directory?.hits ?? (supportedScope ? searchFactsByLiteralAddress(q, scope, limit) : []);
    const hasMore = hits.length > limit;
    const candidates = hits.slice(0, limit).map(directoryCard);
    const message = salesSearch
      ? (chooseArea ? "같은 지명이 여러 지역에 있어요. 단지가 확인된 동네를 선택하세요." :
        hasMore ? `일치하는 단지가 더 있어요. 최대 ${candidates.length}곳을 보여드려요. 지역을 선택하거나 동 이름을 함께 입력해 보세요.` : null)
      : resolvedOnBoard ? null : "공개 순위 검색이 지연되어, 이름이 일치하고 실거래가 확인된 단지를 표시합니다.";
    const discoveryPrice = await currentDiscoveryPrice(candidates);
    return NextResponse.json({
      ok: true, partial: mode === "facts_only" || mode === "board_facts" || hasMore, source: "verified_facts_directory", universeCode: requestedUniverseCode,
      requestedUniverseCode, renderedUniverseCode: requestedUniverseCode, requestedLimit: limit,
      localItems: [], globalItems: [], discoveryCandidates: candidates.map(discoveryPrice), message,
      ...(salesSearch ? { hasMore, directoryChoices: chooseArea ? directory.choices : [] } :
        boardSearch ? { directoryHasMore: hasMore, directoryChoices: directory?.choices ?? [] } : {}),
    }, {headers: {"Cache-Control": "no-store", ...getKoaptixDeploymentHeaders()}});
  }

  let locationOnly: DiscoveryCandidate[] = [];
  try {
    const regionAliasSource = await getRegionAliasV1Source();
    const regionResolution = regionAliasSource.index
      ? resolveRegionAliasV1(q, regionAliasSource.index, {
          selectedUniverseCode: requestedUniverseCode,
          macroRegionCodePrefix:
            getLegacyOperationalMacroRegionCodePrefix(requestedUniverseCode),
        })
      : createRegionAliasSourceUnavailableResolution(q, requestedUniverseCode);
    const regionAliasMetadata = buildRegionAliasResponseMetadata(
      regionResolution,
      regionAliasSource.warning,
    );

    if (
      regionResolution.state === "AMBIGUOUS" ||
      regionResolution.state === "UNIVERSE_CONFLICT" ||
      !regionResolution.rankedSearchAllowed ||
      !regionResolution.discoverySearchAllowed
    ) {
      return NextResponse.json(
        { ...buildRegionAliasFailClosedPayload(
          requestedUniverseCode,
          limit,
          regionAliasMetadata,
        ), ...directoryFields },
        {
          status: 409,
          headers: {
            "Cache-Control": SEARCH_CACHE_CONTROL,
            ...getKoaptixDeploymentHeaders(),
          },
        },
      );
    }

    const effectiveQuery =
      regionResolution.effectiveRegionScope && regionResolution.residualQuery
        ? regionResolution.residualQuery
        : q;
    const queryClassification = classifySearchQuery(
      regionResolution.effectiveRegionScope ? q.normalize("NFC") : effectiveQuery,
      requestedUniverseCode,
    );
    const districtScope = regionResolution.effectiveRegionScope?.regionCode ?? sggPrefixForDiscoveryUniverse(requestedUniverseCode);
    const plan = planDirectory(effectiveQuery, districtScope, q);
    const directoryMatches = plan ? searchDirectory(plan, 48) : [];
    let masterIncomplete = false;
    const scopedMasters = plan && districtScope
      ? await searchRegionalMaster(createDiscoverySupabase(), regionAliasSource.index, plan).catch(() => {
          masterIncomplete = true;
          return [];
        })
      : [];
    const directoryById = new Map(scopedMasters.map(hit => [hit.id, hit]));
    for (const hit of directoryMatches) directoryById.set(hit.id, hit);
    if (autocomplete && directory?.localityMatch) {
      for (const hit of directory.hits) {
        if (!districtScope || (hit.districtCode && districtMatchesSearchScope(hit.districtCode, districtScope))) directoryById.set(hit.id, hit);
      }
    }
    const scopedHits = plan ? sortHits([...directoryById.values()], plan.name).slice(0, 48) : [];
    locationOnly = scopedHits.slice(0, limit).map(directoryCard);
    const qualified = Boolean(plan?.qualifiers.length);
    const namedIntent = buildRegionalNameCompanionIntent(effectiveQuery);
    const district = requestedUniverseCode !== DEFAULT_UNIVERSE_CODE &&
      regionResolution.effectiveRegionScope?.regionLevel === "sigungu" && regionResolution.residualQuery
      ? regionAliasSource.index?.canonicalByCode.get(regionResolution.effectiveRegionScope.regionCode) : null;
    const regionalQuery = district ? regionalPublishedNameQuery(district, effectiveQuery) : null;
    const canShareRegionalNames = requestedUniverseCode === DEFAULT_UNIVERSE_CODE
      && !regionResolution.effectiveRegionScope && regionResolution.globalFallbackAllowed
      && namedIntent?.normalizedNameTerms[0] === normalizeSearchToken(effectiveQuery);
    const namedCodes = [...new Set([requestedUniverseCode, ...(canShareRegionalNames ? namedIntent!.candidateUniverseCodes : [])])]
      .filter(code => !resolveUniverseRequest(code, { capability: "search" }).universeUnavailable);
    // The landing preview can return already-published matches without waiting
    // for alias/discovery expansion. A miss still uses the complete old path.
    // Explicit region intent always retains its existing authority checks.
    const previewSource = autocomplete && !regionResolution.effectiveRegionScope &&
      !isStrictRegionIntentQuery(queryClassification.normalizedQuery)
      ? await loadSourceItems(requestedUniverseCode) : null;
    const previewTop = previewSource && supportedScope
      ? searchTop100(previewSource, effectiveQuery, districtScope) : [];
    const autocompletePreview = Boolean(!districtScope && !qualified && !scopedHits.length && previewSource && filterItemsByQuery(previewSource.items, effectiveQuery).length)
      || Boolean(!districtScope && !qualified && previewTop.length);
    let nameLookupFailed = false;
    const [localSource, namedMatches] = await Promise.all([
      previewSource ? Promise.resolve(previewSource) : loadSourceItems(requestedUniverseCode),
      autocompletePreview || isStrictRegionIntentQuery(queryClassification.normalizedQuery) ? Promise.resolve([]) :
        loadPublishedNameMatches(createDiscoverySupabase(), regionalQuery?.name ?? plan?.name ?? effectiveQuery, namedCodes, regionalQuery ?? undefined,
          scopedHits.map(hit => hit.id), plan?.qualifiers.find(word => /[읍면동리가]$/.test(word))).then(async rows => {
          // A locality-shaped word can also be part of the registered apartment name.
          if (!rows.length && regionalQuery?.locality) {
            return loadPublishedNameMatches(createDiscoverySupabase(), effectiveQuery, namedCodes, { districts: regionalQuery.districts });
          }
          return rows;
        }).catch(() => {
          // Preserve independently verified public matches, but never present
          // this failed expansion as evidence that an apartment is absent.
          nameLookupFailed = true;
          return [] as PublishedNameSearchRow[];
        }),
    ]);
    // These are links to the separate national list, never seeds for the official board or sales.
    const top100Matches = (previewSource ? previewTop : boardSearch || !supportedScope ? [] :
      searchTop100(localSource, effectiveQuery, districtScope)).slice(0, limit);
    const localPool = regionalQuery
      ? localSource.items.filter(item => regionalQuery.districts.includes(item.sigunguName ?? "") &&
        (!regionalQuery.locality || item.legalDongName === regionalQuery.locality || matchesComplexNameQuery(item.name, effectiveQuery)))
      : localSource.items;
    let matchedLocalItems = filterItemsByQuery(localPool, regionalQuery?.name ?? effectiveQuery);
    let rankVisibleFallbackItems: PublishedRankingItem[] = [];

    if (!regionalQuery && matchedLocalItems.length === 0) {
      const localFallbackTerms = getRegionAuxiliaryFallbackSearchTerms(
        effectiveQuery,
        requestedUniverseCode,
      );
      matchedLocalItems = mergeUniqueByComplexId(
        localFallbackTerms.flatMap((term) =>
          filterItemsByQuery(localSource.items, term),
        ),
      );
    }

    if (regionalQuery) {
      // Score the geographically constrained public rows before applying the display limit.
      matchedLocalItems = filterItemsByQuery(mergeUniqueByComplexId([
        ...selectMatchingPublicationItems(namedMatches.map(row => ({ ...toRankingItem(row, requestedUniverseCode), searchText: row.searchText })), localSource),
        ...matchedLocalItems,
      ]), regionalQuery.name);
    } else if (
      !autocompletePreview && matchedLocalItems.length < limit &&
      !isStrictRegionIntentQuery(queryClassification.normalizedQuery)
    ) {
      try {
        rankVisibleFallbackItems = await fetchRankVisibleFallbackItems(
          localSource.items,
          effectiveQuery,
          requestedUniverseCode,
          namedMatches.filter(row => row.universe_code === requestedUniverseCode),
        );
      } catch (fallbackError) {
        console.info("[API /api/search] rank-visible fallback skipped", {
          universeCode: requestedUniverseCode,
          queryLength: q.length,
          message: getErrorMessage(fallbackError),
        });
      }
    }

    const resolvedDistrict = regionResolution.effectiveRegionScope?.regionLevel === "sigungu"
      ? regionAliasSource.index?.canonicalByCode.get(districtScope!)?.fullNameKo.split(/\s+/).at(-1) : null;
    const insideLocality = (item: RankingItem) => {
      const hit = directoryById.get(item.complexId);
      const district = item.sigunguName || hit?.district || "";
      const locality = item.legalDongName || hit?.locality || "";
      if (resolvedDistrict && !district.split(/\s+/).includes(resolvedDistrict)) return false;
      return !plan || !qualified || fitsLocation(plan, district, locality);
    };
    let rankedCandidateItems = mergeUniqueByComplexId([
      ...matchedLocalItems,
      ...rankVisibleFallbackItems,
      ...namedMatches.filter(row => row.universe_code === requestedUniverseCode).map(row => toRankingItem(row, requestedUniverseCode)),
    ]).filter(insideLocality);
    rankedCandidateItems = selectMatchingPublicationItems(
      rankedCandidateItems,
      localSource,
    );
    let scopedRankAuthorityFailure: string | null = null;
    let scopedRankedSupabase:
      | ReturnType<typeof createDiscoverySupabase>
      | null = null;

    if (
      shouldCollectScopedKoreaRankAuthoritySeeds({
        requestedUniverseCode: universeResolution.requestedUniverseCode,
        renderedUniverseCode: universeResolution.renderedUniverseCode,
        regionState: regionResolution.state,
        rankedSearchAllowed: regionResolution.rankedSearchAllowed,
        effectiveRegionScope: regionResolution.effectiveRegionScope,
        residualQuery: regionResolution.residualQuery,
      })
    ) {
      try {
        const regionalCompanionSeedItems =
          selectMatchingPublicationItems(
            await loadRegionalNameCompanionItems(
              q,
              rankedCandidateItems,
              limit,
            ),
            localSource,
          );
        const seedPlan = buildBoundedKoreaRankAuthoritySeedPlan(
          rankedCandidateItems,
          regionalCompanionSeedItems,
        );

        if (seedPlan.failure) {
          scopedRankAuthorityFailure = seedPlan.failure;
        } else {
          scopedRankedSupabase = createDiscoverySupabase();
          const authorityResult = await fetchBoundedKoreaRankAuthorityRows(
            scopedRankedSupabase,
            seedPlan.authorityLookupIds,
          );

          if (authorityResult.failure) {
            scopedRankAuthorityFailure = authorityResult.failure;
          } else {
            const regionalCompanionById = new Map(
              regionalCompanionSeedItems.map((item) => [
                String(item.complexId).trim(),
                item,
              ]),
            );
            const recoveredKoreaRankedItems = authorityResult.rows.flatMap(
              (row): PublishedRankingItem[] => {
                const complexId = String(row.complex_id ?? "").trim();
                const companion = regionalCompanionById.get(complexId);
                const rank = toNullableNumber(row.rank_all);
                if (
                  !companion ||
                  rank === null ||
                  row.snapshot_date !== localSource.snapshot_date
                ) {
                  return [];
                }

                const recoveredItem: PublishedRankingItem & {
                  snapshot_date: string;
                } = {
                  ...companion,
                  complexId,
                  name: row.apt_name_ko ?? companion.name,
                  apt_name_ko:
                    row.apt_name_ko ?? companion.apt_name_ko ?? companion.name,
                  rank,
                  rank_all: rank,
                  snapshot_date: localSource.snapshot_date,
                  snapshotDate: localSource.snapshot_date,
                  universeCode: DEFAULT_UNIVERSE_CODE,
                  universe_code: DEFAULT_UNIVERSE_CODE,
                  universeName: row.universe_name ?? companion.universeName,
                  universe_name:
                    row.universe_name ?? companion.universe_name ?? null,
                };
                return [recoveredItem];
              },
            );

            if (
              recoveredKoreaRankedItems.length !== authorityResult.rows.length
            ) {
              scopedRankAuthorityFailure = "KOREA_RANK_AUTHORITY_MALFORMED";
            } else {
              rankedCandidateItems = selectMatchingPublicationItems(
                mergeKoreaRankedAuthorityCandidates(
                  rankedCandidateItems,
                  recoveredKoreaRankedItems,
                ),
                localSource,
              );
            }
          }
        }

        if (scopedRankAuthorityFailure) {
          console.info("[API /api/search] scoped KOREA authority skipped", {
            universeCode: requestedUniverseCode,
            candidateCount: seedPlan.stats.sharedUniqueCandidateCount,
            lookupCount: seedPlan.stats.authorityLookupIdCount,
            failure: scopedRankAuthorityFailure,
          });
        }
      } catch {
        scopedRankAuthorityFailure =
          "KOREA_RANK_AUTHORITY_LOOKUP_FAILED";
        console.info("[API /api/search] scoped KOREA authority skipped", {
          universeCode: requestedUniverseCode,
          candidateCount: rankedCandidateItems.length,
          failure: scopedRankAuthorityFailure,
        });
      }
    }

    const suppressUnscopedKoreaRankedResults =
      requestedUniverseCode === DEFAULT_UNIVERSE_CODE &&
      regionResolution.effectiveRegionScope !== null;
    // Sort before either window is cut. A later exact match must survive the limit.
    const exactFirst = (a: RankingItem, b: RankingItem) =>
      Number(exactName(b.name, effectiveQuery)) - Number(exactName(a.name, effectiveQuery));
    let localItems: RankingItem[] = suppressUnscopedKoreaRankedResults
      ? []
      : rankedCandidateItems.sort(exactFirst).slice(0, limit);

    if (
      scopedRankAuthorityFailure === null &&
      shouldHydrateScopedKoreaRankedCandidates({
        requestedUniverseCode: universeResolution.requestedUniverseCode,
        renderedUniverseCode: universeResolution.renderedUniverseCode,
        regionState: regionResolution.state,
        rankedSearchAllowed: regionResolution.rankedSearchAllowed,
        effectiveRegionScope: regionResolution.effectiveRegionScope,
        residualQuery: regionResolution.residualQuery,
        candidateCount: rankedCandidateItems.length,
      })
    ) {
      try {
        const scopedRankedResult =
          await filterRankedSearchCandidatesByRegionScope(
            scopedRankedSupabase ?? createDiscoverySupabase(),
            rankedCandidateItems,
            regionResolution.effectiveRegionScope!,
          );
        scopedRankedResult.items.sort(exactFirst);
        localItems = scopedRankedResult.items.slice(0, limit);
        localItems = selectMatchingPublicationItems(
          localItems,
          localSource,
        );

        if (scopedRankedResult.failure) {
          console.info("[API /api/search] scoped ranked restoration skipped", {
            universeCode: requestedUniverseCode,
            candidateCount: rankedCandidateItems.length,
            failure: scopedRankedResult.failure,
          });
        } else if (
          scopedRankedResult.stats.mapCanonicalDisagreementCount > 0
        ) {
          console.info("[API /api/search] scoped ranked map authority retained", {
            universeCode: requestedUniverseCode,
            disagreementCount:
              scopedRankedResult.stats.mapCanonicalDisagreementCount,
          });
        }
      } catch {
        localItems = [];
        console.info("[API /api/search] scoped ranked restoration skipped", {
          universeCode: requestedUniverseCode,
          candidateCount: rankedCandidateItems.length,
          failure: "REGION_EVIDENCE_LOOKUP_FAILED",
        });
      }
    }
    const globalItems =
      nameLookupFailed || autocompletePreview || districtScope || qualified || regionResolution.effectiveRegionScope ||
      !regionResolution.globalFallbackAllowed
        ? []
        : selectMatchingPublicationItems(
            await loadGlobalAuxiliaryItems(
              effectiveQuery,
              requestedUniverseCode,
              localItems,
              limit,
              canShareRegionalNames ? namedMatches : undefined,
            ),
            localSource,
          );
    const rankedIds = new Set([...localItems, ...globalItems, ...rankedCandidateItems, ...top100Matches].map(item => item.complexId));
    const knownCandidates = scopedHits.filter(hit => !rankedIds.has(hit.id)).map(directoryCard);
    const fastPreview = previewTop.length > 0 || Boolean(previewSource && filterItemsByQuery(previewSource.items, effectiveQuery).length);
    const previousCandidates = nameLookupFailed || fastPreview ? [] : await loadDiscoveryCandidates(
      effectiveQuery,
      requestedUniverseCode,
      new Set(
        [...localItems, ...globalItems]
          .map((item) => String(item.complexId ?? "").trim())
          .filter(Boolean),
      ),
      queryClassification,
      regionResolution.effectiveRegionScope,
      localSource,
    ).catch(error => {
      if (!knownCandidates.length) throw error;
      masterIncomplete = true;
      return [];
    });
    const discoveryCandidates = dedupeDiscoveryByComplexId([
      ...knownCandidates,
      ...previousCandidates.filter(candidate => !plan || fitsLocation(plan, candidate.sigunguName ?? "", candidate.umdName ?? "")),
    ], rankedIds).sort((a, b) =>
      Number(exactName(b.displayName, effectiveQuery)) - Number(exactName(a.displayName, effectiveQuery))
    ).slice(0, limit);
    if (nameLookupFailed && !top100Matches.length && localItems.length === 0 && discoveryCandidates.length === 0) {
      throw new Error("SEARCH_NAME_LOOKUP_FAILED");
    }

    const discoveryPrice = await currentDiscoveryPrice(discoveryCandidates);
    return NextResponse.json(
      {
        ok: true,
        generation_id: localSource.generation_id,
        publication_version: localSource.publication_version,
        publication_event_id: localSource.publication_event_id,
        published_at: localSource.published_at,
        snapshot_date: localSource.snapshot_date,
        surface_code: localSource.surface_code,
        universeCode: requestedUniverseCode,
        requestedUniverseCode,
        renderedUniverseCode: requestedUniverseCode,
        requestedLimit: limit,
        resultCount: new Set([...top100Matches, ...localItems].map(row => row.complexId)).size,
        source: localSource.source,
        cacheState: localSource.cacheState,
        fallbackMode: localSource.fallbackMode,
        resultOrder: top100Matches.length ? ["top100Matches", "localItems", "globalItems"] : ["localItems", "globalItems"],
        ...(top100Matches.length ? { top100Matches } : {}),
        autocompletePreview,
        localItems,
        globalItems,
        discoveryCandidates: discoveryCandidates.map(discoveryPrice),
        ...directoryFields,
        ...regionAliasMetadata,
        ...(nameLookupFailed || masterIncomplete ? {
          partial: true,
          message: SEARCH_PARTIAL_RESULTS_MESSAGE,
          warnings: [...(regionAliasMetadata.warnings ?? []), SEARCH_NAME_LOOKUP_INCOMPLETE],
        } : {}),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": SEARCH_CACHE_CONTROL,
          ...getKoaptixDeploymentHeaders(),
        },
      },
    );
  } catch (error) {
    const message = getErrorMessage(error);

    console.error("[API /api/search] failed:", {
      universeCode: requestedUniverseCode,
      q,
      message,
    });
    if (locationOnly.length || directory?.hits.length) {
      const discoveryPrice = await currentDiscoveryPrice(locationOnly);
      return NextResponse.json({
        ok:true, partial:true, universeCode:requestedUniverseCode, requestedUniverseCode,
        renderedUniverseCode:requestedUniverseCode, requestedLimit:limit, resultCount:0,
        source:"verified_locations", localItems:[], globalItems:[], discoveryCandidates:locationOnly.map(discoveryPrice), ...directoryFields,
        message:SEARCH_PARTIAL_RESULTS_MESSAGE, warnings:[SEARCH_NAME_LOOKUP_INCOMPLETE],
      }, {headers:{"Cache-Control":"no-store", ...getKoaptixDeploymentHeaders()}});
    }

    // Search keeps the requested universe identity and never revives global fallback.
    // On local source timeout/cold miss, degrade to an empty same-universe payload
    // instead of surfacing an intermittent 500 to the command/search path.
    return NextResponse.json(
      {
        ok: true,
        universeCode: requestedUniverseCode,
        requestedUniverseCode,
        renderedUniverseCode: requestedUniverseCode,
        requestedLimit: limit,
        resultCount: 0,
        source: "empty_degraded",
        cacheState: "miss",
        fallbackMode: "same_universe_empty_degraded",
        resultOrder: ["localItems", "globalItems"],
        localItems: [],
        globalItems: [],
        discoveryCandidates: [],
        degraded: true,
        message: "검색을 불러오지 못했어요. 단지가 없다는 뜻은 아니에요. 잠시 후 다시 검색해 주세요.",
      },
      {
        headers: {
          "Cache-Control": SEARCH_CACHE_CONTROL,
          ...getKoaptixDeploymentHeaders(),
        },
      },
    );
  }
}
