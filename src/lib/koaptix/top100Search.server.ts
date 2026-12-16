import "server-only";
import aliases from "./data/top100-search-aliases.json";
import { currentTop100 } from "./top100.server";
import { compactComplexName } from "./nameSearch";
import { exactName, type Top100Match } from "./searchResults";
import { districtMatchesSearchScope } from "./regionAliasLegacyCompatibility";
import { districtSidoLabel, placeStem } from "./districtIdentity";
import { verifiedDirectoryLocations } from "./scopedDirectory.server";

// Match aliases only to a reviewed ID + current name. Provisional IDs can change between editions.
const reviewed: Record<string, { name: string; aliases: string[] }> = aliases;
let placeCodes: Map<string, string | null> | undefined;
function codeForPlace(location: string) {
  if (!placeCodes) {
    placeCodes = new Map();
    for (const hit of verifiedDirectoryLocations()) {
      if (!hit.districtCode) continue;
      const key = compactComplexName(hit.district.replace(/시 (?=\S+구$)/, "") + hit.locality);
      const prior = placeCodes.get(key);
      placeCodes.set(key, prior === undefined || prior === hit.districtCode ? hit.districtCode : null);
    }
  }
  return placeCodes.get(compactComplexName(location)) ?? undefined;
}

export function searchTop100(edition: Parameters<typeof currentTop100>[0], query: string, scope: string | null,
  district = ""): Top100Match[] {
  if (query.trim().length < 2 || query.length > 100) return [];
  const board = currentTop100(edition);
  if (!board) return [];
  const hits: Top100Match[] = [];
  for (const row of board.rows) {
    const entry = reviewed[row.id];
    const names = entry?.name === row.name ? [row.name, ...entry.aliases] : [row.name];
    const code = scope || district ? codeForPlace(row.location) : undefined;
    if (scope && (!code || !districtMatchesSearchScope(code, scope))) continue;
    const places = row.location.split(/\s+/);
    if (district) {
      const label = places.slice(0, -1).join(" ");
      if (!code || ![label, districtSidoLabel(code) + " " + label].includes(district.replace(/시 (?=\S+구$)/, ""))) continue;
    }
    const residual = query.split(/\s+/).filter(word =>
      !places.some(place => word === place || word === placeStem(place))).join(" ");
    const matched = names.find(name => exactName(name, query) || exactName(name, residual));
    if (matched) hits.push({
      complexId: row.id, name: row.name, location: row.location, asOf: board.asOf, rank: row.rank,
      officialRank: row.official, ...(matched !== row.name ? { matchedAlias: matched } : {}),
    });
  }
  return hits.sort((a, b) => Number(!!a.matchedAlias) - Number(!!b.matchedAlias) || a.rank - b.rank);
}
