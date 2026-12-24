import "server-only";
import data from "./data/estimated-publication.json";
import { estimatesMatch, previousChartEdition, findEstimate } from "./estimatedPublication.server";
import { getHomeRankDate } from "./queries";
import type { PublicChartAnchor } from "./retainedChartPublication.server";

type Pointer = Parameters<typeof estimatesMatch>[0];
const holds: Readonly<Record<string,string>> = (data as {rentalReview?:Record<string,string>}).rentalReview ?? {};
const previous: Readonly<Record<string,number>> = {
  "179984": 631195666875,
  "179948": 573299999532,
  "204575": 562760000000,
  "307420": 482144000000,
  "132395": 328725000040,
  "141166": 274720250000,
  "238925": 234893333398,
  "132254": 170011666390,
  "270317": 30937333392
};
export function reviewName(id:string, pointer:Pointer) {
  return estimatesMatch(pointer) ? holds[id] : undefined;
}
export function previousChartName(id:string, pointer:Pointer) {
  const previous = previousChartEdition(pointer);
  if (!previous) return;
  return findEstimate(id, previous)?.name ??
    (previousReviewAnchor(id) ? reviewName(id, previous) : undefined);
}
export async function activeReview(id:string) {
  if (!holds[id]) return undefined;
  return reviewName(id, await getHomeRankDate("KOREA_ALL").catch(() => null));
}
export function previousReviewAnchor(id:string):PublicChartAnchor | undefined {
  const marketCapKrw = previous[id];
  if (!marketCapKrw) return undefined;
  return {marketCapKrw, snapshotDate:"2026-12-08", generationId:"304c7388-44ae-5e78-bd38-92f3b1ab93b4",
    publicationEventId:"4bf08c7f-8ca2-4678-a34e-dce57ba41389", publicationVersion:5};
}
export function hasReview(id:string) { return !!holds[id]; }
