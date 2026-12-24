import "server-only";
import { cache } from "react";
import board from "./data/top100-edition.json";
import { currentTop100 } from "./top100.server";
import { getHomeRankDate } from "./queries";
import { getPublicPageComplexResult } from "./publicPageData";
import { estimatesMatch, findEstimate, previousChartEdition } from "./estimatedPublication.server";
import type { EstimateQuote } from "../../components/EstimateQuote";

type Pointer = NonNullable<Awaited<ReturnType<typeof getHomeRankDate>>>;
type NationalRow = NonNullable<Awaited<ReturnType<typeof getPublicPageComplexResult>>["row"]>;
function matches(a: Pointer, b: Pointer | NationalRow) {
  return a.snapshot_date === b.snapshot_date && a.generation_id === b.generation_id &&
    a.publication_event_id === b.publication_event_id && Number(a.publication_version) === Number(b.publication_version);
}

export const nationalPointer = cache(() => getHomeRankDate("KOREA_ALL").catch(() => null));
export function estimateSite(id: string) {
  return board.rows.some(r => r.id === id && r.official === null);
}
type State = { kind: "official"; row: NationalRow } | { kind: "estimate"; quote: EstimateQuote } | { kind: "missing" };
const missing = { kind: "missing" } as const;

// Metadata, standalone pages and the sheet all make the same decision. Cache only within a request.
export const topDetail = cache(async (id: string): Promise<State | null> => {
  if (!estimateSite(id)) return null;
  const current = await nationalPointer();
  if (!current) return missing;
  const previous = previousChartEdition(current);
  const numeric = /^[1-9]\d{0,9}$/.test(id);
  if (numeric) {
    const result = await getPublicPageComplexResult(id, "KOREA_ALL");
    if (result.status === "ready") {
      const row = result.row;
      if (row.universe_code !== "KOREA_ALL" || !matches(current, row) ||
          !Number.isSafeInteger(Number(row.market_cap_krw)) || Number(row.market_cap_krw) <= 0 ||
          !row.apt_name_ko || !(Number(row.rank_all) > 0)) return missing;
      return { kind: "official", row };
    }
    if (result.status !== "not_found") return missing;
  }
  if (!estimatesMatch(current) && !previous) return missing;
  if (previous) {
    // A change during the absence check cannot authorize a previous quote.
    const after = await getHomeRankDate("KOREA_ALL").catch(() => null);
    if (!after || !matches(current, after)) return missing;
  }
  const source = previous ?? current;
  const edition = currentTop100(source);
  const row = edition?.rows.find(r => r.id === id);
  if (!row || row.official !== null || !row.name || !row.location || row.rank < 1 ||
      edition?.rows[row.rank - 1]?.id !== id || !Number.isSafeInteger(row.won) || row.won <= 0 ||
      (row.kind !== "조사" && findEstimate(id, source)?.krw !== row.won)) return missing;
  return { kind: "estimate", quote: { name: row.name, location: row.location, won: row.won,
    date: source.snapshot_date, rank: row.rank, previous: !!previous } };
});
