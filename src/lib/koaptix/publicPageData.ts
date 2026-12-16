import { cache } from "react";
import { getLatestRankBoard } from "./queries";
import { getUniverseLabel, resolveUniverseRequest } from "./universes";
import { qualifyDistrictLabel, resolveSidoFromUniverseCode } from "./districtIdentity";
import type { DbLatestRankBoardWeeklyRow } from "./types";
import { getComparisonFacts } from "./comparisonFacts";

export const PUBLIC_SITE_ORIGIN = "https://www.koaptix.com";

export function publicRegionLabel(code: string) {
  const label = getUniverseLabel(code);
  const sido = resolveSidoFromUniverseCode(code);
  return code.startsWith("SGG_") && sido
    ? qualifyDistrictLabel(label, getUniverseLabel(sido).replace(/\s*전체$/, "")) : label;
}

export function isPublicPageRow(row: DbLatestRankBoardWeeklyRow) {
  return /^[1-9]\d*$/.test(String(row.complex_id ?? "")) && Boolean(row.apt_name_ko?.trim()) &&
    Number.isInteger(row.rank_all) && Number(row.rank_all) >= 1 && Number(row.rank_all) <= 1000 &&
    Number.isSafeInteger(Number(row.market_cap_krw)) && Number(row.market_cap_krw) > 0;
}

// Request-scoped deduplication only. The existing reader enforces publication
// identity; no legacy, master, discovery or historical fallback is exposed here.
export const getPublicPageBoard = cache(async (code: string, limit: number) => {
  const scope = resolveUniverseRequest(code, { capability: "ranking" });
  if (scope.universeUnavailable) return [];
  try { return (await getLatestRankBoard(scope.requestedUniverseCode, Math.min(1000, limit), undefined, { timeoutMs: 4000 })).filter(isPublicPageRow); }
  catch { return []; }
});

export type PublicComplexResult =
  | { status: "ready"; row: DbLatestRankBoardWeeklyRow }
  | { status: "not_found" | "unavailable" | "unsupported"; row: null };

export const getPublicPageComplexResult = cache(async (id: string, code: string): Promise<PublicComplexResult> => {
  const scope = resolveUniverseRequest(code, { capability: "ranking" });
  if (scope.universeUnavailable) return { status: "unsupported", row: null };
  if (!/^[1-9]\d*$/.test(id)) return { status: "not_found", row: null };
  try {
    const [row] = await getLatestRankBoard(scope.requestedUniverseCode, 1, { complexId: id }, { timeoutMs: 4000, detailRegionalFallback: true });
    if (!row) return { status: "not_found", row: null };
    const regional = code === "KOREA_ALL" && "detailRegionalFallback" in row && row.detailRegionalFallback === true;
    if (String(row.complex_id) !== id || (!regional && (!isPublicPageRow(row) || row.universe_code !== scope.requestedUniverseCode))) {
      return { status: "unavailable", row: null };
    }
    return { status: "ready", row };
  } catch { return { status: "unavailable", row: null }; }
});

export const getPublicPageComplex = cache(async (id: string, code: string) =>
  (await getPublicPageComplexResult(id, code)).row);

export const getPublicPageComparison = cache(async (leftId: string, rightId: string, code: string) => {
  if (leftId === rightId || !/^[1-9]\d*$/.test(leftId) || !/^[1-9]\d*$/.test(rightId)) return null;
  const rows = await Promise.all([getPublicPageComplex(leftId, code), getPublicPageComplex(rightId, code)]);
  if (rows.some(row => !row) || String(rows[0]?.complex_id) !== leftId || String(rows[1]?.complex_id) !== rightId || rows.some(row => row?.universe_code !== code)) return null;
  return getComparisonFacts(rows);
});
