import "server-only";
import series from "./data/weekly-chain.json";
import { cache } from "react";

// One stable server timestamp per render. The release check rejects stale HITs.
export const renderStarted = cache(() => Date.now());

export const editionKey = [series.date,series.version,series.generation,series.event].join(":");

export function verifyEdition(row: unknown) {
  if (!row || typeof row !== "object") throw new Error("PUBLIC_EDITION_UNAVAILABLE");
  const r = row as Record<string,unknown>;
  const key = [r.snapshotDate ?? r.snapshot_date, r.version ?? r.publication_version,
    r.generation ?? r.generation_id, r.event ?? r.publication_event_id].join(":");
  if (key !== editionKey) throw new Error("PUBLIC_EDITION_MISMATCH");
}
