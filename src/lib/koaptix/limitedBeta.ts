import { requirePublicationIdentity } from "./currentness";
import type { DiscoveryCandidate, PublishedRankingItem } from "./types";

export const LIMITED_BETA_SCOPE = [
  { feature: "단지 검색", scope: "공개 랭킹과 신원이 확인된 검색 후보에서 찾아요. 모든 아파트가 포함된 것은 아닙니다." },
  { feature: "순위·추정 시가총액", scope: "공표된 기록만 표시해요. 전국·지역별로 표시된 기준일이 다를 수 있으며, 오늘의 시장값이 아닐 수 있어요." },
  { feature: "상세·차트·비교", scope: "공개 근거가 연결된 단지만 제공해요. 참고 이력은 공개 기록과 구분하고, 자료가 없는 기간은 채우지 않아요." },
  { feature: "매매 실거래", scope: "단지 상세에서 확인된 계약의 날짜·전용면적·층·금액을 볼 수 있어요. 조회 기간과 신고자료 기준일은 거래표 위에 표시합니다. 확인된 해제 거래는 제외합니다." },
  { feature: "공식 지수", scope: "공식 지수 제공은 보류 중입니다." },
] as const;

export function isBetaSnapshotDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function isPublishedSearchItem(value: unknown): value is PublishedRankingItem {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  try { requirePublicationIdentity(row, "UNIVERSE_SERVICE"); } catch { return false; }
  return typeof row.complexId === "string" && /^[1-9]\d*$/.test(row.complexId) &&
    typeof row.name === "string" && Boolean(row.name.trim()) &&
    typeof row.universeCode === "string" && Boolean(row.universeCode) &&
    isBetaSnapshotDate(row.snapshotDate) &&
    Number.isSafeInteger(row.rank) && Number(row.rank) > 0 &&
    typeof row.marketCapKrw === "number" && Number.isFinite(row.marketCapKrw) && row.marketCapKrw > 0;
}

function isDiscoveryCandidate(value: unknown): value is DiscoveryCandidate {
  if (!value || typeof value !== "object") return false;
  const row = value as DiscoveryCandidate;
  return typeof row.complexId === "string" && /^[1-9]\d*$/.test(row.complexId) &&
    typeof row.discoveryId === "string" && typeof row.displayName === "string" && Boolean(row.displayName.trim()) &&
    row.discoveryStatus === "OBSERVATION_READY" &&
    row.disabledActions?.openRankedDetail === true && row.disabledActions?.showRank === true &&
    row.disabledActions?.showMarketCap === true && row.disabledActions?.showChart === true &&
    typeof row.copy?.helperText === "string" && typeof row.copy?.message === "string";
}

// Validate only delivery/display evidence. This neither changes rank eligibility
// nor accepts unpublished financial snapshots as public rows.
export function readBetaSearchResults(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("SEARCH_RESPONSE_INCOMPLETE");
  const payload = value as Record<string, unknown>;
  if (payload.ok !== true || payload.degraded || !Array.isArray(payload.localItems) ||
      !Array.isArray(payload.globalItems) || !Array.isArray(payload.discoveryCandidates)) {
    throw new Error("SEARCH_RESPONSE_INCOMPLETE");
  }
  const localItems = payload.localItems.filter(isPublishedSearchItem);
  const globalItems = payload.globalItems.filter(isPublishedSearchItem);
  const discoveryCandidates = payload.discoveryCandidates.filter(isDiscoveryCandidate);
  const hidden = payload.localItems.length + payload.globalItems.length + payload.discoveryCandidates.length -
    localItems.length - globalItems.length - discoveryCandidates.length;
  return { localItems, globalItems, discoveryCandidates,
    message: hidden > 0 ? "일부 결과의 공개 기준일이나 연결 근거를 확인하지 못해 표시하지 않았어요." :
      typeof payload.message === "string" ? payload.message : null };
}

export function buildBetaFeedback(href: string, displayedDates: readonly string[]) {
  const url = new URL(href);
  const params = new URLSearchParams();
  // Never copy arbitrary URL credentials, fragments or unknown query tokens.
  for (const key of ["universe", "universe_code", "complexId", "comparisonDate", "q"]) {
    const value = url.searchParams.get(key);
    if (value) params.set(key, value.slice(0, 200));
  }
  const dates = [...new Set(displayedDates.filter(isBetaSnapshotDate))].sort();
  return `KOAPTIX 제한 beta 피드백\n화면: ${url.pathname}${params.size ? `?${params}` : ""}\n화면에 표시된 기준일: ${dates.join(", ") || "확인하지 못함"}\n불편했던 점: \n기대했던 동작: `;
}
