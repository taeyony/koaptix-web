import "server-only";
import edition from "./data/retained-chart-publication.json";
import type { ComplexHistoryReferenceAnchor } from "./complexHistoryReference";

export type PublicChartAnchor = ComplexHistoryReferenceAnchor & { publicationEventId?: string; publishedAt?: string; estimatedRent?: boolean };
const amounts: Readonly<Record<string, number | undefined>> = edition.amounts;

export function retainedPublishedChartPoint(id: string, rows: readonly { snapshot_date: string; market_cap_krw: number | string | null; sourceKey?: string }[]) {
  const value = amounts[id];
  if (!value || !rows.some(row => !row.sourceKey && row.snapshot_date === edition.snapshotDate && Number(row.market_cap_krw) === value)) return;
  return { date: edition.snapshotDate, value, universe: "KOREA_ALL", event: edition.publicationEventId,
    generation: edition.generationId, version: edition.publicationVersion, publishedAt: edition.publishedAt };
}

// A verified successor authorizes showing the same site's dated history. It never supplies
// an amount for that earlier date. A missing, withdrawn or contradictory current row fails closed.
export function selectDatedChartAnchors(live: Readonly<Record<string, PublicChartAnchor | undefined>>) {
  const result: Record<string, ComplexHistoryReferenceAnchor> = Object.create(null);
  for (const [id, current] of Object.entries(live)) {
    if (!current) continue;
    const { snapshotDate, generationId, publicationVersion, marketCapKrw } = current;
    if (generationId === edition.generationId && publicationVersion === edition.publicationVersion) {
      if (current.publicationEventId && current.publicationEventId !== edition.publicationEventId) continue;
      if (current.publishedAt && Date.parse(current.publishedAt) !== Date.parse(edition.publishedAt)) continue;
      result[id] = {snapshotDate, generationId, publicationVersion, marketCapKrw};
      continue;
    }
    const amount = amounts[id];
    if (amount === undefined || !current.publicationEventId || !current.publishedAt ||
        current.publicationEventId === edition.publicationEventId || publicationVersion <= edition.publicationVersion ||
        !(Date.parse(current.publishedAt) >= Date.parse(edition.publishedAt)) || snapshotDate < edition.snapshotDate ||
        !Number.isSafeInteger(marketCapKrw) || Number(marketCapKrw) <= 0 ||
        (snapshotDate === edition.snapshotDate && marketCapKrw !== amount)) continue;
    result[id] = {snapshotDate: edition.snapshotDate, generationId: edition.generationId,
      publicationVersion: edition.publicationVersion, marketCapKrw: amount};
  }
  return result;
}
