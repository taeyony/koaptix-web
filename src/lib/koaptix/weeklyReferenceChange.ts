import projection from "./data/verified-weekly-reference.json";
import type { KoaptixUniverseServicePublicationIdentity, RankingItem } from "./types";

type Anchor = Pick<RankingItem, "complexId" | "marketCapKrw" | "market_cap_krw" | "snapshotDate" | "universeCode" | "universe_code" | "households" | "household_count"> &
  Partial<KoaptixUniverseServicePublicationIdentity> & {snapshot_date?: string};

export type WeeklyReferenceChange = {
  previousDate: string; date: string; previousValue: number; value: number; combinedHouseholds?: number;
};

const rows: Readonly<Record<string, readonly number[] | undefined>> = projection.rows;
export const weeklyReferenceSnapshotDate = projection.snapshotDate;

/** Bind the archived two-point comparison to the same public national row. */
export function getWeeklyReferenceChange(anchor?: Anchor | null, archivedPublishedDay?: string): WeeklyReferenceChange | null {
  if (!anchor || anchor.surface_code !== "UNIVERSE_SERVICE" ||
      (anchor.universeCode ?? anchor.universe_code) !== "KOREA_ALL" ||
      (anchor.universe_code !== undefined && anchor.universe_code !== "KOREA_ALL") ||
      anchor.generation_id !== projection.generationId || anchor.publication_version !== projection.publicationVersion ||
      anchor.publication_event_id !== projection.publicationEventId || anchor.snapshotDate !== projection.snapshotDate ||
      (anchor.snapshot_date !== undefined && anchor.snapshot_date !== anchor.snapshotDate)) return null;
  // The immutable facts index has the Korean publication day. Live ranking rows carry the full timestamp.
  if (anchor.published_at === undefined ? archivedPublishedDay !== projection.publishedDay : anchor.published_at !== projection.publishedAt) return null;
  const row = Object.hasOwn(rows, anchor.complexId) ? rows[anchor.complexId] : undefined;
  if (!row) return null;
  const [previousValue, value, households, combined] = row;
  if (anchor.marketCapKrw !== value || (anchor.market_cap_krw !== undefined && anchor.market_cap_krw !== value) ||
      (anchor.households != null && anchor.households !== households) ||
      (anchor.household_count != null && anchor.household_count !== households)) return null;
  return { previousDate: projection.previousDate, date: projection.snapshotDate, previousValue, value,
    ...(combined === 1 ? { combinedHouseholds: households } : {}) };
}
