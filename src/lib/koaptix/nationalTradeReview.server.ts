import "server-only";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import packet from "./data/national-reviewed-trend.json";
import reference from "./data/complex-history-reference-20261015.json";
import trades from "./data/complex-history-trade-review-20261119.json";
import updates from "./data/complex-reference-updates.json";
import type { ComplexHistoryReferenceAnchor } from "./complexHistoryReference";
import type { UnifiedValuationHistory } from "./unifiedValuationHistory";
import type { NationalTradeReview } from "./nationalTradeTrend";

type StoredReview = Pick<NationalTradeReview, "anchorKrw" | "adjustments" | "edges" | "corrections" | "heldReasons"> & { fingerprint: string };
const buckets = new Map<number, Record<string, StoredReview>>();
const referenceById: Record<string, unknown> = reference.series;
const tradesById: Record<string, unknown> = trades.complexes;
const updatesById: Record<string, unknown> = updates.complexes;

/** Only send the current property's reviewed chart evidence on a matching reference-history response. */
export function getNationalTradeReview(id: string, anchor: ComplexHistoryReferenceAnchor | undefined, h: UnifiedValuationHistory) {
  if (!anchor || anchor.generationId !== packet.generationId || anchor.snapshotDate !== packet.snapshotDate ||
      anchor.publicationVersion !== packet.publicationVersion) return;
  const index = Number(id) % packet.shards.length;
  const encoded = packet.shards[index];
  if (!encoded) return;
  let bucket = buckets.get(index);
  if (!bucket) {
    bucket = JSON.parse(gunzipSync(Buffer.from(encoded, "base64")).toString("utf8")) as Record<string, StoredReview>;
    buckets.set(index, bucket);
  }
  const site = bucket[id];
  if (!site || anchor.marketCapKrw !== site.anchorKrw) return;
  function fingerprint(gaps: UnifiedValuationHistory["gaps"], start: string | null) {
    const inputs = [gaps, h.nonMissingBreaks, start, h.calendarTo, h.availableFrom, h.availableTo,
      h.recentObservations, referenceById[id] ?? null, tradesById[id] ?? null, updatesById[id] ?? null];
    return createHash("sha256").update(JSON.stringify(inputs)).digest("hex");
  }
  if (fingerprint(h.gaps,h.calendarFrom) !== site.fingerprint) {
    // Anchor-only reviews originally started at the first public price. Earlier
    // unpriced calendar slots may be displayed independently of that review.
    const start = anchor.snapshotDate;
    const leading = h.gaps[0];
    if (referenceById[id] || tradesById[id] || h.availableFrom !== start ||
        !leading || leading.after !== null || leading.before !== start ||
        leading.first !== h.calendarFrom || leading.last >= start ||
        !leading.dates?.every(day => day.date < start) ||
        site.adjustments.some(p => p.date < start) || site.edges.some(([a,b]) => a < start || b < start) ||
        site.corrections?.some(p => p.date < start) || Object.keys(site.heldReasons ?? {}).some(day => day < start) ||
        fingerprint(h.gaps.slice(1),start) !== site.fingerprint) return;
  }
  return { complexId: id, generationId: anchor.generationId, snapshotDate: anchor.snapshotDate,
    publicationVersion: anchor.publicationVersion, anchorKrw: site.anchorKrw, adjustments: site.adjustments, edges: site.edges,
    ...(site.corrections ? { corrections: site.corrections } : {}),
    ...(site.heldReasons ? { heldReasons: site.heldReasons } : {}) };
}
