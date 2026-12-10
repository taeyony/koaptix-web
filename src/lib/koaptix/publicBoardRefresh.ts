import seed from "./data/national-board-seed.json";
export const nationalBoardMinimum = [seed.publication_version, seed.generation_id, seed.publication_event_id, seed.published_at].join(":");
import {
  requirePublicationIdentity,
  requireUniformUniverseServicePublication,
  type KoaptixPublicationSelectionIdentity,
} from "./currentness";
import { readMyHomeBoard } from "./myHomeRanking";
import { summarizePublishedMap } from "./mapPresentation";
import type { KoaptixPublicationIdentity } from "./types";
type ResponseIdentity = KoaptixPublicationIdentity & Partial<Pick<KoaptixPublicationSelectionIdentity, "universe_code" | "snapshot_date">>;

/** Same existing publication identity; a later response must not rewind it. */
export function requireNonRegressingPublication(
  next: ResponseIdentity,
  minimumKey: string,
  previous?: ResponseIdentity | null,
): void {
  const minimum = minimumKey ? (() => {
    const [version, generation, event, ...timestamp] = minimumKey.split(":");
    return requirePublicationIdentity({
      publication_version: Number(version), generation_id: generation,
      publication_event_id: event, published_at: timestamp.join(":"),
      surface_code: "UNIVERSE_SERVICE",
    }, "UNIVERSE_SERVICE");
  })() : null;
  for (const base of [minimum, previous]) {
    if (!base) continue;
    const same = next.publication_version === base.publication_version &&
      next.generation_id === base.generation_id && next.publication_event_id === base.publication_event_id &&
      Date.parse(next.published_at) === Date.parse(base.published_at);
    if (!same && !(next.publication_version > base.publication_version &&
      Date.parse(next.published_at) >= Date.parse(base.published_at))) {
      throw new Error("PUBLICATION_RESPONSE_OLDER_OR_CONFLICTING");
    }
    if (same && base === previous && previous?.universe_code === next.universe_code &&
        previous?.snapshot_date !== undefined && next.snapshot_date !== previous.snapshot_date) {
      throw new Error("PUBLICATION_RESPONSE_DATE_CONFLICT");
    }
  }
}

/** Validate identity and declared counts; self-consistent omissions remain unproven. */
export function readRefreshableRanking(
  value: unknown, universeCode: string, requestedLimit: number,
  minimumKey = "", previous?: ResponseIdentity | null,
): KoaptixPublicationSelectionIdentity {
  const board = readMyHomeBoard(value, universeCode);
  const row = value as Record<string, unknown>;
  if (row.requestedLimit !== requestedLimit || row.resultCount !== board.items.length ||
      row.renderedLimit !== board.items.length || board.items.length > requestedLimit ||
      (row.count !== undefined && row.count !== board.items.length)) {
    throw new Error("PUBLIC_RANKING_RESPONSE_INCOMPLETE");
  }
  requireNonRegressingPublication(board.publication, minimumKey, previous);
  return board.publication;
}

/** Map totals must retain their source count, scope, date and publication together. */
export function readRefreshableMap(
  value: unknown, universeCode: string, minimumKey = "",
  previous?: ResponseIdentity | null,
): KoaptixPublicationSelectionIdentity {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("PUBLIC_MAP_RESPONSE_INCOMPLETE");
  const row = value as Record<string, unknown>;
  const summary = summarizePublishedMap(value as Parameters<typeof summarizePublishedMap>[0], universeCode);
  if (!summary || !Array.isArray(row.items) || row.resultCount !== row.items.length ||
      !Number.isSafeInteger(row.renderedLimit) || Number(row.renderedLimit) < summary.complexCount ||
      Number(row.renderedLimit) > 1000 || (row.count !== undefined && row.count !== row.items.length)) {
    throw new Error("PUBLIC_MAP_RESPONSE_INCOMPLETE");
  }
  const publication = requireUniformUniverseServicePublication([row], universeCode);
  requireNonRegressingPublication(publication, minimumKey, previous);
  return publication;
}
