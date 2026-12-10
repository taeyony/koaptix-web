import "server-only";
import { hasPackagedReferenceHistory } from "./complexHistoryReference";
import { hasComplexReferenceUpdate } from "./complexReferenceUpdates";
import { verifiedDirectoryLocations } from "./scopedDirectory.server";
import { districtMatchesSearchScope, getLegacyOperationalMacroRegionCodePrefix } from "./regionAliasLegacyCompatibility";
import { resolveUniverseRequest } from "./universes";

// This only selects candidates. The live chart response verifies its national
// publication and actual priced dates before exposing the disclosure.
export function canRequestMonthlyReference(id: string, universe = "KOREA_ALL", publishedInScope = false) {
  if (!hasPackagedReferenceHistory(id) && !hasComplexReferenceUpdate(id)) return false;
  const scope = resolveUniverseRequest(universe, { capability: "ranking" });
  if (scope.universeUnavailable) return false;
  if (universe === "KOREA_ALL" || publishedInScope) return true;
  const region = universe.startsWith("SGG_") ? universe.slice(4) : getLegacyOperationalMacroRegionCodePrefix(universe);
  const district = region && verifiedDirectoryLocations().find(hit => hit.id === id)?.districtCode;
  return !!district && !!region && districtMatchesSearchScope(district, region);
}
