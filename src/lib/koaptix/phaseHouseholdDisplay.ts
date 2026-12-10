import register from "./data/verified-phase-households.json";
import publication from "./data/phase-published-scopes.json";
import type { KoaptixPublicationIdentity } from "./types";

type Phase = typeof register.complexes[keyof typeof register.complexes];
type PublishedPhase = typeof publication.complexes[keyof typeof publication.complexes];
const phases: Readonly<Record<string, Phase | undefined>> = register.complexes;
const published: Readonly<Record<string, PublishedPhase | undefined>> = publication.complexes;

export const phaseHouseholdSource = `국토교통부 호별 자료 ${register.basis.sourceDate} 기준 · ${register.basis.verifiedOn} 단지별 대조`;

/** The register describes one complex. A combined count belongs only to its verified publication. */
export function getPhaseHouseholdDisplay(id: string | null | undefined, name: string | null | undefined, row: {
  snapshotDate?: string | null; marketCap: number | null; households: number | null;
  universeCode?: string | null; publication: unknown;
}) {
  if (!id || !Object.hasOwn(phases, id)) return null;
  const phase = phases[id];
  if (!phase || phase.name !== name) return null;
  // A later source with a different roster needs its own reconciliation.
  if (row.snapshotDate && row.snapshotDate > register.basis.verifiedOn &&
      row.households != null && row.households !== phase.households) return null;
  const stamp = row.publication as (Partial<KoaptixPublicationIdentity> & {universe_code?: string}) | null | undefined;
  const record = published[id];
  const samePublication = stamp?.surface_code === "UNIVERSE_SERVICE" &&
    row.universeCode === publication.universeCode && stamp.universe_code === publication.universeCode &&
    stamp.published_at === publication.publishedAt &&
    stamp.generation_id === publication.generationId && stamp.publication_version === publication.publicationVersion &&
    stamp.publication_event_id === publication.publicationEventId && row.snapshotDate === publication.snapshotDate;
  const publishedScope = samePublication && record && record.amountKrw === row.marketCap &&
    row.households === phase.combinedHouseholds ? record.scope : null;
  return {current: phase.households, verifiedOn: register.basis.verifiedOn, publishedScope};
}
