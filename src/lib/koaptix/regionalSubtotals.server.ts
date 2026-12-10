import "server-only";
import { getReviewedFactsSubtotals } from "./complexFacts.server";
import { districtSidoLabel } from "./districtIdentity";
import type { RegionalSubtotal } from "./regionComplexDirectory";
import { searchDistrictKey } from "./regionAliasLegacyCompatibility";
import { verifiedDirectoryLocations } from "./scopedDirectory.server";

let cached: RegionalSubtotal[] | undefined;

export function regionalSubtotals(): RegionalSubtotal[] {
  if (cached) return cached;
  const verified = new Map(getReviewedFactsSubtotals().map(row => [row.id, row]));
  cached = verifiedDirectoryLocations().flatMap(hit => {
    const row = verified.get(hit.id);
    if (!row || hit.name !== row.name || !hit.districtCode) return [];
    const province = districtSidoLabel(searchDistrictKey(hit.districtCode));
    return [{ ...row, districtCode: hit.districtCode, district: hit.district, province,
      location: [province, hit.district, hit.locality].filter(Boolean).join(" ") }];
  });
  return cached;
}
