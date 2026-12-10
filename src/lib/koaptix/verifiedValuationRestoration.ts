import { createHash } from "node:crypto";
import packet from "./data/complex-history-restorations.json";
import referenceData from "./data/complex-history-reference-20261015.json";
import type { ComplexHistoryReferenceAnchor, ComplexHistoryReferenceSource } from "./complexHistoryReference";

type Basis = {
  date: string;
  capKrw: number;
  scopeKey: string;
  priceMethod: "last3_avg_12m";
  proofId: string;
};
type PricedBasis = Basis & { pricedHouseholds: number; totalHouseholds: number };
type RestoredPoint = PricedBasis & { source: "historical-reconstruction" };
type Correction = PricedBasis & { source: "historical-correction"; previousCapKrw: number };
type PendingCorrection = { date: string; previousCapKrw: number; publicReason: string; proofId: string };
type RestoredHold = { date: string; code: string; publicReason: string; proofId: string };

export type VerifiedValuationRestoration = {
  points: ReadonlyMap<string, RestoredPoint>;
  holds: ReadonlyMap<string, RestoredHold>;
  bases: ReadonlyMap<string, Basis>;
  revisions?: {
    complexId: string; referenceSourceKey: string;
    corrections: ReadonlyMap<string, Correction>; pending: ReadonlyMap<string, PendingCorrection>;
  };
};

type ReviewPacket = {
  schemaVersion: number; cutoff: string; complexId: string; generationId: string;
  publicationVersion: number; anchorDate: string; anchorCapKrw: number; evidenceSha256: string | null;
  points: RestoredPoint[]; holds: RestoredHold[]; comparableEndpoints: Basis[];
  correctionVersion?: number; correctionEvidenceSha256?: string; pinnedReferenceSha256?: string;
  corrections?: Correction[]; pendingCorrections?: PendingCorrection[];
};
type Registry = { schemaVersion: number; complexes: Record<string, ReviewPacket> };

// The review digest pins the public projection, including dated identity and pricing-basis evidence.
const reviewedProjectionSha256 = "a9cac04a901473db3d7ae942bb2e27dbad6ba69c234314c614ea1cb095107937";
const isDigest = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
const isAmount = (value: number) => Number.isSafeInteger(value) && value > 0;
const hasText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const method = "last3_avg_12m" as const;
const referenceSeries: Readonly<Record<string, readonly (number | null)[]>> = referenceData.series;
const referenceDigest = createHash("sha256").update(JSON.stringify(referenceData)).digest("hex");

function isSuppliedDate(date: string, cutoff: string) {
  const millis = Date.parse(date + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(millis) &&
    new Date(millis).toISOString().slice(0, 10) === date && date <= cutoff &&
    (date === cutoff || new Date(millis + 86_400_000).getUTCDate() === 1);
}

function validPricedBasis(point: PricedBasis) {
  return isAmount(point.capKrw) && isAmount(point.pricedHouseholds) && isAmount(point.totalHouseholds) &&
    point.pricedHouseholds <= point.totalHouseholds && BigInt(point.pricedHouseholds) * 100n >= BigInt(point.totalHouseholds) * 95n &&
    hasText(point.proofId) && point.priceMethod === method && isDigest(point.scopeKey);
}

function loadRevisions(data: ReviewPacket, review: VerifiedValuationRestoration): VerifiedValuationRestoration["revisions"] {
  const original = referenceSeries[data.complexId];
  if (!original || data.correctionVersion !== 1 || data.pinnedReferenceSha256 !== referenceDigest ||
      !isDigest(data.correctionEvidenceSha256) || !Array.isArray(data.corrections) || !Array.isArray(data.pendingCorrections)) return;
  const corrections = new Map<string, Correction>(), pending = new Map<string, PendingCorrection>();
  function targetsExactOriginal(item: Correction | PendingCorrection) {
    const { date, previousCapKrw } = item;
    return isSuppliedDate(date, data.cutoff) && date < data.anchorDate && isAmount(previousCapKrw) &&
      original[referenceData.dates.indexOf(date)] === previousCapKrw && hasText(item.proofId) &&
      !review.points.has(date) && !review.holds.has(date) && !corrections.has(date) && !pending.has(date);
  }
  for (const item of data.corrections) {
    const basis = review.bases.get(item.date);
    if (!targetsExactOriginal(item) || !validPricedBasis(item) || item.source !== "historical-correction" ||
        item.capKrw === item.previousCapKrw || (basis && (basis.capKrw !== item.capKrw || basis.scopeKey !== item.scopeKey))) return;
    corrections.set(item.date, item);
  }
  for (const item of data.pendingCorrections) {
    if (!targetsExactOriginal(item) || !hasText(item.publicReason) || review.bases.has(item.date)) return;
    pending.set(item.date, item);
  }
  return { complexId: data.complexId, referenceSourceKey: referenceData.source.sourceKey, corrections, pending };
}

/** The pinned review and the live public anchor jointly identify the allowed edition. */
function loadReview(data: ReviewPacket): VerifiedValuationRestoration | undefined {
  if (data.schemaVersion !== 1 || data.cutoff !== "2026-11-14" || !isDigest(data.evidenceSha256) ||
      !Array.isArray(data.points) || !Array.isArray(data.holds) || !Array.isArray(data.comparableEndpoints)) return;
  const points = new Map<string, RestoredPoint>(), holds = new Map<string, RestoredHold>(), bases = new Map<string, Basis>();
  for (const point of data.points) {
    if (!isSuppliedDate(point.date, data.cutoff) || !validPricedBasis(point) ||
        point.source !== "historical-reconstruction" || points.has(point.date)) return;
    points.set(point.date, point);
    bases.set(point.date, point);
  }
  for (const item of data.holds) {
    if (!isSuppliedDate(item.date, data.cutoff) || !hasText(item.code) || !hasText(item.publicReason) ||
        !hasText(item.proofId) || points.has(item.date) || holds.has(item.date)) return;
    holds.set(item.date, item);
  }
  for (const basis of data.comparableEndpoints) {
    const previous = bases.get(basis.date);
    if (!isSuppliedDate(basis.date, data.cutoff) || !isAmount(basis.capKrw) || !isDigest(basis.scopeKey) ||
        basis.priceMethod !== method || !hasText(basis.proofId) || holds.has(basis.date) ||
        (points.has(basis.date) && points.get(basis.date)!.capKrw !== basis.capKrw) ||
        (previous && (previous.capKrw !== basis.capKrw || previous.scopeKey !== basis.scopeKey))) return;
    bases.set(basis.date, basis);
  }
  const review = { points, holds, bases };
  const revisions = loadRevisions(data, review);
  if (!revisions) return review;
  for (const [date, correction] of revisions.corrections) bases.set(date, correction);
  return { ...review, revisions };
}

const reviews = new Map<string, { anchor: ReviewPacket; review: VerifiedValuationRestoration }>();
const registry = packet as unknown as Registry;
if (createHash("sha256").update(JSON.stringify(registry)).digest("hex") === reviewedProjectionSha256 &&
    registry.schemaVersion === 1 && registry.complexes) {
  for (const [id, data] of Object.entries(registry.complexes)) {
    if (data.complexId !== id || !/^[1-9]\d*$/.test(id)) continue;
    const review = loadReview(data);
    if (review) reviews.set(id, { anchor: data, review });
  }
}

export function getVerifiedValuationRestoration(id: string, source: ComplexHistoryReferenceSource, anchor?: ComplexHistoryReferenceAnchor) {
  const record = reviews.get(id);
  if (!record || !anchor || source.sourceKey !== referenceData.source.sourceKey || anchor.generationId !== record.anchor.generationId ||
      anchor.publicationVersion !== record.anchor.publicationVersion || anchor.snapshotDate !== record.anchor.anchorDate ||
      anchor.marketCapKrw !== record.anchor.anchorCapKrw || source.generationId !== anchor.generationId ||
      source.publicationVersion !== anchor.publicationVersion || source.snapshotDate !== anchor.snapshotDate) return;
  return record.review;
}

