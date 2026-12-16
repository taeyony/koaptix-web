import { compactComplexName } from "./nameSearch";
import type { DiscoveryCandidate, RankingItem } from "./types";

/** Separate links for the estimate-inclusive list. Never treat these as official board rows. */
export type Top100Match = {
  complexId: string;
  name: string;
  location: string;
  rank: number;
  officialRank: number | null;
  asOf: string;
  matchedAlias?: string;
};

export function top100Href(id: string) {
  return /^[1-9]\d*$/.test(id) ? "/complex/" + id : "/ranking/top100?site=" + encodeURIComponent(id);
}

export function exactName(name: string, query: string) {
  const normalize = (s: string) => compactComplexName(s).replace(/아파트$/, "");
  const term = normalize(query);
  return term.length >= 2 && normalize(name) === term;
}

function validMatch(row: Top100Match, date: unknown) {
  return row && typeof row.complexId === "string" && /^(?:[1-9]\d*|U\d+|K-[A-Za-z0-9]{1,32})$/.test(row.complexId)
    && typeof row.name === "string" && row.name.trim() && typeof row.location === "string"
    && typeof row.asOf === "string" && row.asOf === date
    && Number.isSafeInteger(row.rank) && row.rank >= 1 && row.rank <= 100
    && (row.officialRank === null || (Number.isSafeInteger(row.officialRank) && row.officialRank > 0))
    && (row.matchedAlias === undefined || typeof row.matchedAlias === "string");
}

/** Sort across sources before truncating. Keep the original published detail link for a matching ranked card. */
export function orderSearchResults(query: string, ranked: RankingItem[], directory: DiscoveryCandidate[],
  matches: Top100Match[] | undefined, date: unknown) {
  const seen = new Set<string>();
  const take = (id: string) => Boolean(id && !seen.has(id) && seen.add(id));
  const validated = (Array.isArray(matches) ? matches : []).filter(row => validMatch(row, date));
  const top = validated.filter(row => !ranked.some(r => r.complexId === row.complexId &&
      r.universeCode === "KOREA_ALL" && r.rank === row.officialRank && exactName(r.name, query)) && take(row.complexId));
  const priority = (item: RankingItem) => validated.some(row => row.complexId === item.complexId) ? 2 : Number(exactName(item.name, query));
  const rankedItems = ranked.filter(item => take(item.complexId))
    .sort((a, b) => priority(b) - priority(a)).slice(0, 5);
  const candidates = directory.filter(item => take(item.complexId));
  return {
    top,
    exactRanked: rankedItems.filter(item => exactName(item.name, query)),
    rankedItems: rankedItems.filter(item => !exactName(item.name, query)),
    exactCandidates: candidates.filter(item => exactName(item.displayName, query)),
    remaining: candidates.filter(item => !exactName(item.displayName, query)),
  };
}
