import type { DiscoveryRegionEvidenceSource } from "./discoverySearch";

export type NullableNumberLike = number | string | null;

export type KoaptixPublicationSurfaceCode =
  | "GLOBAL_LATEST"
  | "UNIVERSE_SERVICE";

export type KoaptixPublicationIdentity = {
  generation_id: string;
  publication_version: number;
  publication_event_id: string;
  published_at: string;
  surface_code: KoaptixPublicationSurfaceCode;
};

export type KoaptixUniverseServicePublicationIdentity =
  KoaptixPublicationIdentity & {
    surface_code: "UNIVERSE_SERVICE";
  };

export type ComplexDetailPublication = KoaptixUniverseServicePublicationIdentity & {
  snapshot_date: string;
  universe_code: string;
};

export type WeeklyDeltaWindow = "7d";

export type RankMovement = "NEW" | "UP" | "DOWN" | "SAME";

export type WeeklyDeltaPayload = {
  history_snapshot_date: string | null;
  rank_delta_7d: number | null;
  market_cap_delta_7d: number | null;
  market_cap_delta_pct_7d: number | null;
};

export type DbLatestRankBoardRow =
  KoaptixUniverseServicePublicationIdentity & {
  snapshot_date: string;
  complex_id: number | string | null;
  apt_name_ko: string | null;
  rank_all: number | null;
  market_cap_krw: number | string | null;
  price_labels?: string[] | null;
  valuation_source?: "OFFICIAL" | "LIMITED_H4" | null;
  market_cap_trillion_krw: number | string | null;
  sigungu_name: string | null;
  legal_dong_name: string | null;

  household_count?: NullableNumberLike;
  total_household_count?: NullableNumberLike;
  build_year?: NullableNumberLike;

  universe_code: string;
  universe_name?: string | null;

  previous_rank_all?: NullableNumberLike;
  rank_delta_w?: NullableNumberLike;
  rank_movement?: RankMovement | null;
};

export type DbRankHistoryRow = {
  snapshot_date: string;
  complex_id: number | string | null;
  market_cap_krw: number | string | null;
  rank_all: number | null;
  total_market_cap?: number | string | null;
};

export type DbComplexDetailSheetBaseRow = {
  publication: ComplexDetailPublication;
  address_jibun?: string | null;
  complex_id: number | string | null;
  apt_name_ko: string | null;
  rank_all: number | null;
  market_cap_krw: number | string | null;
  price_labels?: string[] | null;
  valuation_source?: "OFFICIAL" | "LIMITED_H4" | null;
  market_cap_trillion_krw: number | string | null;
  sigungu_name: string | null;
  legal_dong_name: string | null;
  household_count: number | null;
  valued_households?: number | null;
  approval_year: number | null;
  building_count: number | null;
  parking_count: number | null;
  updated_at: string | null;
};

export type DbIndexHistoryRow = {
  snapshot_date: string;
  total_market_cap: number | string | null;
};

export type TierBadgeTone = "gold" | "cyan" | "fuchsia" | "steel";

export type TierBadgeData = {
  key: "national" | "district" | "city";
  label: string;
  icon: "👑" | "💠" | "⚡";
  tone: TierBadgeTone;
};

export type TierStats = {
  nationalRank: number;
  nationalTierCode: string;
  localRank?: number;
  cityRank?: number;
  districtLabel?: string;
  cityLabel?: string;
};

export type DiscoveryStatus =
  | "OBSERVATION_READY"
  | "SOURCE_IDENTITY_AMBIGUOUS"
  | "SOURCE_PRESENT_REGION_MISSING"
  | "SOURCE_ABSENT";

export type DiscoveryWarning =
  | "SOURCE_IDENTITY_AMBIGUOUS"
  | "AREA_HOUSEHOLD_GAP"
  | "TRADE_CLEAN_GAP"
  | "MARKET_CAP_SOURCE_GAP"
  | "ELIGIBILITY_OR_RANK_GAP";

export type DiscoveryCandidate = {
  estimatedCoverage?: number;
  saleSummary?: {asOf:string; date:string; low:number; high:number};
  nationalRankNote?: string;
  discoveryId: string;
  complexId: string;
  displayName: string;
  regionLabel: string;
  sigunguName?: string | null;
  umdName?: string | null;
  regionEvidence?: DiscoveryRegionEvidenceSource;
  discoveryStatus: DiscoveryStatus;
  evidenceFlags: {
    hasComplex: boolean;
    hasAlias: boolean;
    hasExternalId: boolean;
    hasRegionMap: boolean;
    hasAreaHousehold: boolean;
    hasTradeClean: boolean;
    hasPriceSnapshot?: boolean;
    hasComponentSnapshot?: boolean;
    hasMarketCap: boolean;
    hasEligibility: boolean;
    hasRank: boolean;
    hasLatestBoard?: boolean;
    hasDetail: boolean;
  };
  warnings: DiscoveryWarning[];
  copy: {
    badge: string;
    message: string;
    helperText: string;
  };
  disabledActions: {
    openRankedDetail: true;
    showMarketCap: true;
    showRank: true;
    showChart: true;
  };
};

export type HistoryChartSeries = {
  key: string;
  name: string;
  color?: string;
  points: HistoryChartPoint[];
};

export type DbLatestRankBoardWeeklyRow = DbLatestRankBoardRow & { regionalRankNote?: string; detailRegionalFallback?: boolean } &
  WeeklyDeltaPayload & {
    high_market_cap_52w?: number | string | null;
    recovery_rate_52w?: number | string | null;
  };

export type DbComplexDetailSheetWeeklyRow =
  DbComplexDetailSheetBaseRow & { comparisonRow?: DbLatestRankBoardWeeklyRow; regionalRankNote?: string } &
  WeeklyDeltaPayload & {
    high_market_cap_52w?: number | string | null;
    recovery_rate_52w?: number | string | null;
  };

export type WeeklyRankComparison = {
  currentRank: number;
  previousRank: number;
  delta: number;
  cohortSize: number;
  previousSnapshotDate: string;
};

export type WeeklyRankComparisonMetadata = {
  unavailableReason?: "NO_WEEKLY_PREDECESSOR";
  status: "ready" | "unavailable";
  basis: "COMMON_COMPLEXES";
  snapshotDate: string;
  previousSnapshotDate: string;
  currentPublishedCount: number | null;
  commonComplexCount: number | null;
};

export type RankingItem = import("./priceProvenance").PriceProvenance & {
  complexId: string;
  name: string;
  apt_name_ko?: string;

  rank: number;
  rank_all?: number;

  marketCapKrw: number;
  market_cap_krw?: number;

  marketCapTrillionKrw: number | null;
  market_cap_trillion_krw?: number | null;

  sigunguName: string;
  sigungu_name?: string;

  legalDongName: string;
  legal_dong_name?: string;

  cityName?: string;
  locationLabel: string;
  searchText?: string;
  snapshotDate?: string;

  historySnapshotDate?: string | null;
  rankDelta7d: number | null;
  weeklyRankComparison?: WeeklyRankComparison | null;
  /** Exact predecessor date only for confirmed entrants to a verified table. */
  weeklyEntryDate?: string;
  rank_delta_w?: number | null;

  marketCapDelta7d?: number | null;
  marketCapDeltaPct7d?: number | null;
  deltaWindow?: "7d";

  rankDelta1d?: number | null;

  rankMovement?: string | null;
  rank_movement?: string | null;

  previousRankAll?: number | null;
  previous_rank_all?: number | null;

  tierBadges?: TierBadgeData[];
  tierStats?: TierStats;

  highMarketCap52w?: number | null;
  recoveryRate52w: number | null;
  recovery_52w?: number | null;

  households?: number | null;
  buildYear?: number | null;
  household_count?: number | null;
  build_year?: number | null;
  ageYears?: number | null;
  age_years?: number | null;

  universeCode?: string;
  universe_code?: string;
  universeName?: string | null;
  universe_name?: string | null;
};

export type PublishedRankingItem = RankingItem &
  KoaptixUniverseServicePublicationIdentity;
export type ComplexDetail = import("./priceProvenance").PriceProvenance & {
  comparisonItem?: RankingItem;
  regionalRankNote?: string;
  outsideNationalTop?: boolean;
  publication: ComplexDetailPublication;
  complexId: string;
  name: string;
  rank: number;
  marketCapKrw: number;
  marketCapTrillionKrw: number | null;

  sigunguName: string;
  legalDongName: string;
  cityName?: string;
  locationLabel: string;

  householdCount: number | null;
  valuedHouseholds?: number | null;
  approvalYear: number | null;
  ageYears: number | null;
  buildingCount: number | null;
  parkingCount: number | null;
  updatedAt: string | null;

  historySnapshotDate: string | null;
  rankDelta7d: number;
  marketCapDelta7d: number;
  marketCapDeltaPct7d: number;
  weeklyComparisonAvailable: boolean;
  rankDelta7dNullable: number | null;
  marketCapDelta7dNullable: number | null;
  marketCapDeltaPct7dNullable: number | null;
  deltaWindow: "7d";

  rankDelta1d: number;

  tierBadges?: TierBadgeData[];
  tierStats?: TierStats;

  highMarketCap52w: number | null;
  recoveryRate52w: number | null;
};

// Optional provenance is supplied by a verified history adapter. It does not
// imply new database columns or permission to combine different sources.
export type ComplexChartContinuity = {
  sourceKey?: string;
  segmentKey?: string;
  breakBefore?: boolean;
};

export type DbComplexChartHistoryRow = ComplexChartContinuity & {
  snapshot_date: string;
  complex_id: number | string | null;
  market_cap_krw: number | string | null;
  rank_all: number | null;
};

export type HistoryChartPoint = ComplexChartContinuity & {
  snapshotDate: string;
  label: string;
  value: number;
};

export type ComplexChartPeriod = "weekly" | "monthly" | "yearly";
export type ComplexChartMode = ComplexChartPeriod | "ma7";

export type PublishedHistoryCalendar = {
  start: string;
  end: string;
  timelyDays: number;
  lateDates: string[];
  missingDates: string[];
};

export type ComplexValuationScope = {
  label: string;
  households: number;
  dates: string[];
};

export type HeldValuationDate = {
  date: string;
  status?: "held" | "conflict" | "unrecorded";
  reviewedTradeInputs?: true;
  previousEstimateKrw?: number;
  partial?: boolean;
  reason?: string;
  sale?: { count: number; latestDate: string; latestCount: number; low: number; high: number; area?: string; floor?: number | null };
};

export type ComplexValuationGap = {
  after: string | null; before: string | null; first: string; last: string;
  previousValues?: { value: number; series: "published" | "reference" | "trades" | "update"; scope?: string }[];
  dates?: HeldValuationDate[];
  comparison?:
    | { status: "comparable"; from: ValuationEndpoint; to: ValuationEndpoint; changeKrw: number }
    | { status: "unverified"; from?: ValuationEndpoint; to?: ValuationEndpoint; reason: "missing-endpoint" | "scope-or-method" };
};

export type ValuationEndpoint = { date: string; value: number };
/** Adjacent confirmed dates whose estimates cannot support a continuous line. */
export type NonMissingValuationBreak = { fromDate: string; toDate: string; reason: "reconstruction" | "scope" | "source" };
export type ValuationCalendarEntry =
  | { date: string; status: "confirmed"; value: number;
      reconstruction?: { pricedHouseholds: number; totalHouseholds: number };
      correction?: { pricedHouseholds: number; totalHouseholds: number } }
  | { date: string; status: "held" | "conflict" | "unrecorded"; value: null };

export type ComplexChartRange = {
  comparisonWindow?: import("./historyChartCalendar").HistoryChartWindow;
  publishedArchiveAnchor?: { date: string; value: number; universe: string; event: string;
    generation: string; version: number; publishedAt: string };
  valuationHistory?: import("./unifiedValuationHistory").UnifiedValuationHistory;
  reviewedNationalAnchor?: import("./complexHistoryReference").ComplexHistoryReferenceAnchor;
  publishedAnchorScope?: ComplexValuationScope;
  referenceUpdate?: {
    calculationDate: string;
    value: number;
    partialDates: string[];
    valuationScopes?: ComplexValuationScope[];
    points: HistoryChartPoint[];
  };
  tradeHistory?: {
    availableFrom: string;
    verifiedOn: string;
    households: number;
    points: HistoryChartPoint[];
    week?: { previousDate: string; previousValue: number; date: string; value: number };
  };
  recentObservations?: { snapshotDate: string; value: number }[];
  continuousMonthEnds?: boolean;
  missingMonthEnds?: ComplexValuationGap[];
  requestedStartDate: string;
  availableFrom: string | null;
  availableTo: string | null;
  basis?: "published" | "reference" | "restored-local-review";
  sourceObservedAt?: string;
  excludedPointCount?: number;
  expectedPointCount?: number;
  sourceNote?: string;
  reviewBlockedReasons?: string[];
  localOnly?: boolean;
  referenceUnavailable?: boolean;
  referenceHistoryMissing?: boolean;
  publicationCalendar?: PublishedHistoryCalendar;
};

export type KpiItem = {
  label: string;
  value: string;
  subValue?: string;
};

export type ChartPoint = {
  label: string;
  value: number;
};

export type HomePageData = {
  kpis: KpiItem[];
  index: {
    valueLabel: string;
    changePct: number;
    chartData: ChartPoint[];
  };
  rankings: RankingItem[];
  rankingsError?: string | null;
};
