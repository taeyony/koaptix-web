import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import shards from "./data/verified-complex-facts.json";
import autumnShards from "./data/verified-autumn-sales.json";
import verifiedHouseholds from "./data/verified-household-corrections.json";
import phaseRegister from "./data/verified-phase-households.json";
import history from "./data/verified-facts-history.json";
import reviewedSales from "./data/reviewed-facts-sales.json";
import nationalPublication from "./data/facts-national-publication.json";
import regionalPublication from "./data/directory-published-prices.json";
import { requireUniformUniverseServicePublication } from "./currentness";
import type { PublicComplexResult } from "./publicPageData";
import { getWeeklyReferenceChange } from "./weeklyReferenceChange";
import { getReviewedDirectoryValuation, reviewedDirectoryValuationIds } from "./reviewedDirectoryValuation.server";
import { summarizeLatestSales, ARCHIVED_SALES_AS_OF, PREVIOUS_VALUATION_AS_OF, type VerifiedSale as Sale } from "./salePresentation";
import type { ValuationSubtotal } from "./regionComplexDirectory";

type ArchivedFacts = [name: string, location: string, households: number | null, sales: Sale[]];
type AutumnFacts = { sales: Sale[]; profileAsOf?: string; historyAsOf?: string; registeredOn?: string; profile?: [name: string, location: string, households: number | null] };
type PhaseProfile = { name: string; location: string; combinedHouseholds: number; households: number };
const phaseProfiles: Readonly<Record<string, PhaseProfile | undefined>> = phaseRegister.complexes;
export type FactsValuation = {
  groups?: [area: string, households: number, contracts: number][];
  needs?: "site" | "roster" | "reconciliation";
  published?: [date: string, amountKrw: number];
  reference?: [date: string, amountKrw: number];
  partial?: ValuationSubtotal;
  priceReview?: "last3_avg_12m" | "trade_order_pending";
  apartmentRegister?: {edition: string; households: number; otherUnits: number};
  pending: number;
};
type PublishedRankRow = {
  rank: number;
  publishedKrw: number;
  publishedScope?: string;
  reference?: { date: string; value: number; midMonth: boolean; scope?: string };
};
const rankedRows: Readonly<Record<string, PublishedRankRow | undefined>> = nationalPublication.rows;
export const factsPublicationCoverage = {
  snapshotDate: nationalPublication.snapshotDate,
  count: Object.keys(rankedRows).length,
  sourceCutoff: nationalPublication.sourceCutoff,
};
const lastPublished = Object.values(rankedRows).find(row => row?.rank === factsPublicationCoverage.count);
const regionalAmountsByDate: Readonly<Record<string, Readonly<Record<string, number>>>> = regionalPublication.byDate;

export function regionalAmountBelowNationalCutoff(id: string) {
  if (!lastPublished || regionalPublication.generationId !== nationalPublication.generationId ||
      regionalPublication.eventId !== nationalPublication.publicationEventId) return;
  const amount = regionalAmountsByDate[factsPublicationCoverage.snapshotDate]?.[id];
  if (Number.isSafeInteger(amount) && amount > 0 && amount < lastPublished.publishedKrw) {
    return { amount, cutoff: lastPublished.publishedKrw };
  }
}

/** Historical snapshot from the public board, with reference amounts verified by the chart reader. */
export function getPublishedFactsRank(id: string) {
  const row = Object.hasOwn(rankedRows, id) ? rankedRows[id] : undefined;
  if (!row) return;
  const { snapshotDate, publishedOn, sourceCutoff } = nationalPublication;
  const referenceWeek = getWeeklyReferenceChange({ complexId: id, marketCapKrw: row.publishedKrw, snapshotDate,
    universeCode: "KOREA_ALL", surface_code: "UNIVERSE_SERVICE", generation_id: nationalPublication.generationId,
    publication_version: nationalPublication.publicationVersion, publication_event_id: nationalPublication.publicationEventId }, publishedOn);
  return { ...row, snapshotDate, publishedOn, sourceCutoff, referenceWeek };
}

// A publication can change without any new dated reference valuation.
export function getFactsRankForPublication(id: string, result: PublicComplexResult) {
  const saved = getPublishedFactsRank(id);
  if (result.status !== "ready") return saved;
  const row = result.row;
  const edition = requireUniformUniverseServicePublication([row], "KOREA_ALL");
  const rank = Number(row.rank_all), amount = Number(row.market_cap_krw);
  if (String(row.complex_id) !== id || !Number.isSafeInteger(rank) || rank < 1 || rank > 1000 ||
      !Number.isSafeInteger(amount) || amount <= 0) return saved;
  // ROLLBACK also advances the global pointer version; its valuation date can legitimately move back.
  if (edition.publication_version <= nationalPublication.publicationVersion ||
      edition.publication_event_id === nationalPublication.publicationEventId) return saved;
  const publishedOn = new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Seoul"}).format(new Date(edition.published_at));
  if (publishedOn < nationalPublication.publishedOn) return saved;
  return { snapshotDate: edition.snapshot_date, publishedOn, rank, publishedKrw: amount,
    sourceCutoff: nationalPublication.sourceCutoff, reference: saved?.reference, publishedScope: undefined, referenceWeek: null };
}
type HistoricalSupplement = FactsValuation & {sales: Sale[]};
export type ComplexFacts = {name: string; location: string; households: number | null; sales: Sale[]; archived: boolean; profileAsOf?: string; registeredOn?: string; householdBasis?: typeof phaseRegister.basis; valuation?: FactsValuation};
const historyIds = new Set(history.ids);
const historyCache = new Map<number, Record<string, HistoricalSupplement>>();

function historicalSupplement(id: string) {
  if (history.asOf !== PREVIOUS_VALUATION_AS_OF || !historyIds.has(Number(id))) return;
  const index = Number(id) % history.shards.length;
  let records = historyCache.get(index);
  if (!records) {
    // A refreshed source can cancel or reassign a contract. Only reuse the supplement
    // with the exact archived and autumn inputs reviewed together for this cutoff.
    const baseHash = createHash("sha256").update(shards[index]).update(".").update(autumnShards[index]).digest("hex");
    records = baseHash === history.baseHashes[index]
      ? JSON.parse(gunzipSync(Buffer.from(history.shards[index], "base64")).toString("utf8")) as Record<string, HistoricalSupplement>
      : {};
    historyCache.set(index, records);
  }
  return records[id];
}

function readShardRows<T>(entries: string[], index: number): Record<string, T> {
  return JSON.parse(gunzipSync(Buffer.from(entries[index], "base64")).toString("utf8"));
}

function readShard<T>(entries: string[], id: string): T | undefined {
  return readShardRows<T>(entries, Number(id) % entries.length)[id];
}

type ReviewedSales = {name: string; location: string; baseHash: string; sales: Sale[]};
const publicSaleReviews = reviewedSales.records as unknown as Readonly<Record<string, ReviewedSales | undefined>>;

// Match a reviewed public filing to the same frozen detail. A changed source may cancel or reassign it.
function withReviewedPublicSales(id: string, base?: ArchivedFacts): ArchivedFacts | undefined {
  const review = publicSaleReviews[id];
  if (!review || !base || reviewedSales.asOf !== ARCHIVED_SALES_AS_OF ||
      review.name !== base[0] || review.location !== base[1]) return base;
  const index = Number(id) % shards.length;
  const hash = createHash("sha256").update(shards[index]).update(".").update(autumnShards[index]).digest("hex");
  if (hash !== review.baseHash) return base;
  const sales = [...base[3], ...review.sales].sort((a,b) => b[0].localeCompare(a[0]));
  return [base[0], base[1], base[2], sales];
}

function readLocalFacts(id: string) {
  const archived = withReviewedPublicSales(id, readShard<ArchivedFacts>(shards, id));
  const autumn = readShard<AutumnFacts>(autumnShards, id);
  return {archived, autumn};
}

/** Only references already available on the public facts route, from the same verified sale shards. */
export function getSupplementalFactsReferences(): Map<string, [string, number]> {
  const values = new Map<string, [string, number]>();
  for (const key of historyIds) {
    const id = String(key);
    const reference = historicalSupplement(id)?.reference;
    if (reference?.[0] !== PREVIOUS_VALUATION_AS_OF || !Number.isSafeInteger(reference[1]) || reference[1] <= 0) continue;
    const { archived, autumn } = readLocalFacts(id);
    if (!archived && autumn?.profile) values.set(id, reference);
  }
  for (const id of reviewedDirectoryValuationIds()) {
    const reference = frozenFacts(id).facts?.valuation?.reference;
    if (reference) values.set(id, reference);
  }
  return values;
}

/** Only surface the same substantiated, partial valuation as the public detail. */
export function getReviewedFactsSubtotals() {
  return reviewedDirectoryValuationIds().flatMap(id => {
    const facts = frozenFacts(id).facts;
    const partial = facts?.valuation?.partial;
    if (!facts?.households || !partial || facts.valuation?.reference) return [];
    return [{ id, name: facts.name, date: PREVIOUS_VALUATION_AS_OF, totalHouseholds: facts.households, ...partial }];
  });
}

export function getLocalSaleSnapshot(id: string) {
  if (!/^[1-9]\d{0,9}$/.test(id)) return null;
  const {archived, autumn} = readLocalFacts(id);
  if (!archived && !autumn) return null;
  const historical = !archived && autumn?.profile && !autumn.sales.length && autumn.historyAsOf === PREVIOUS_VALUATION_AS_OF
    ? historicalSupplement(id)?.sales : undefined;
  return {
    name: archived?.[0] ?? autumn?.profile?.[0] ?? null,
    latestSale: summarizeLatestSales([...(autumn?.sales ?? []), ...(archived?.[3] ?? historical ?? [])]),
  };
}

type HouseholdCorrection = (typeof verifiedHouseholds)[keyof typeof verifiedHouseholds];
const householdCorrections: Readonly<Record<string, HouseholdCorrection | undefined>> = verifiedHouseholds;

function displayHouseholds(id: string, facts: ComplexFacts | null): ComplexFacts | null {
  const correction = householdCorrections[id];
  if (!facts || !correction || phaseProfiles[id] || facts.name !== correction.name ||
      facts.location !== correction.location || facts.households !== correction.before) return facts;
  return {...facts, households: correction.after, householdBasis: {sourceDate: "2026-01-01", verifiedOn: correction.asOf}};
}

export function getLocalComplexFacts(id: string): ComplexFacts | null {
  return /^[1-9]\d{0,9}$/.test(id) ? displayHouseholds(id, frozenFacts(id).facts) : null;
}

function applyReviewedValuation(id: string, facts: ComplexFacts): ComplexFacts {
  const reviewed = getReviewedDirectoryValuation(id, facts);
  if (!reviewed) return facts;
  const prior = facts.valuation?.reference;
  if (prior && (!reviewed.reference || prior[0] !== reviewed.reference[0] || prior[1] !== reviewed.reference[1])) return facts;
  return {...facts, valuation: {...facts.valuation, ...reviewed}};
}

/** Offline projections use the same contracts and dated identity as the public detail. */
export function* publicFactsForAreaPrices() {
  if (shards.length !== autumnShards.length) throw new Error("Public facts shard layout changed");
  for (let index = 0; index < shards.length; index++) {
    const archived = readShardRows<ArchivedFacts>(shards, index);
    const autumn = readShardRows<AutumnFacts>(autumnShards, index);
    for (const id of new Set([...Object.keys(archived), ...Object.keys(autumn)])) {
      const {facts} = frozenFacts(id, {archived: withReviewedPublicSales(id, archived[id]), autumn: autumn[id]});
      if (facts) yield {id, facts};
    }
  }
}

function frozenFacts(id: string, {archived, autumn} = readLocalFacts(id)) {
  const recent = autumn?.sales ?? [];
  if (archived) {
    const [name, location, households, sales] = archived;
    const facts = {name, location, households, sales: [...recent, ...sales], archived: true};
    const phase = phaseProfiles[id];
    if (phase && phase.name === name && phase.location === location &&
        (households === phase.combinedHouseholds || households === phase.households)) {
      return {facts: applyReviewedValuation(id, {...facts, households: phase.households, householdBasis: phaseRegister.basis}), complete: true, sales: facts.sales};
    }
    return {facts: applyReviewedValuation(id, facts), complete: true, sales: facts.sales};
  }
  const profile = autumn?.profile;
  const supplement = profile && historicalSupplement(id);
  // Every admitted historical contract predates every sale in the autumn snapshot.
  const sales = supplement ? [...recent, ...supplement.sales] : recent;
  const frozen: ComplexFacts | null = profile
    ? {name: profile[0], location: profile[1], households: supplement?.apartmentRegister?.households ?? profile[2],
      sales, valuation: supplement, archived: !autumn?.registeredOn, registeredOn: autumn?.registeredOn, profileAsOf: autumn?.profileAsOf}
    : null;
  return {facts: frozen && applyReviewedValuation(id, frozen), complete: !!frozen?.households, sales, supplement};
}

export async function getComplexFacts(id: string): Promise<ComplexFacts | null> {
  if (!/^[1-9]\d{0,9}$/.test(id)) return null;
  const {facts: frozen, complete, sales, supplement} = frozenFacts(id);
  if (complete) return displayHouseholds(id, frozen);

  // For a frozen profile this lookup can fill missing household information.
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
  });
  const {data, error} = await client.from("apt_complex")
    .select("apt_name_ko,address_jibun,total_household_count")
    .eq("complex_id", id).eq("is_active", true).is("merged_into_complex_id", null).maybeSingle();
  if (error) {
    if (frozen) return frozen;
    throw new Error("단지 기본정보를 불러오지 못했습니다.");
  }
  if (!data?.apt_name_ko) return supplement ? frozen : null;
  // Keep dated evidence on its frozen identity when the current display name differs.
  if (supplement && frozen && data.apt_name_ko !== frozen.name) return frozen;
  const households = Number(data.total_household_count);
  return {name: data.apt_name_ko, location: data.address_jibun?.trim() || frozen?.location || "주소 확인 중",
    households: Number.isSafeInteger(households) && households > 0 ? households : null, sales, valuation: supplement, archived: false};
}
