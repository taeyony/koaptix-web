import { PublicReadUnavailable } from "../../../lib/koaptix/publicReadError";
import { applyValuationScopes, mapComplexChartHistoryMap, mapComplexChartHistoryRows } from "../../../lib/koaptix/mappers";
import { describeComplexHistory } from "../../../lib/koaptix/complexHistoryCoverage";
import { getReferenceComparisonWindow } from "../../../lib/koaptix/complexReferenceUpdates";
import { buildUnifiedValuationHistory } from "../../../lib/koaptix/unifiedValuationHistory";
import { getVerifiedValuationRestoration } from "../../../lib/koaptix/verifiedValuationRestoration";
import { getNationalTradeReview } from "../../../lib/koaptix/nationalTradeReview.server";
import { verifiedTradeHistory } from "../../../lib/koaptix/verifiedTradeHistory";
import { getComplexReferenceUpdate, getPublishedAnchorScope, getReferenceGapDetails, getUpdateFromPublicAnchor, hasComplexReferenceUpdate } from "../../../lib/koaptix/complexReferenceUpdates";
import { COMPLEX_CHART_HISTORY_ROW_LIMIT, getComplexChartHistories, getComplexHistoryPublicAnchors } from "../../../lib/koaptix/queries";
import type { ComplexChartMode } from "../../../lib/koaptix/types";
import { KOAPTIX_OFFICIAL_BASE_DATE } from "../../../types/koaptix";
import { isLocalHistoryReview, readLocalHistoryRecovery } from "../../../lib/koaptix/complexHistoryRecovery";
import { hasPackagedReferenceHistory, selectComplexHistoryReference } from "../../../lib/koaptix/complexHistoryReference";
import { hasGwangjuPublishedHistory, readGwangjuPublishedHistory } from "../../../lib/koaptix/gwangjuPublishedHistory";
import { retainedPublishedChartPoint, selectDatedChartAnchors } from "../../../lib/koaptix/retainedChartPublication.server";

function parseComplexIds(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const complexIds = parseComplexIds(searchParams.get("complexId"));
  const requestedMode = searchParams.get("mode");
  const mode: ComplexChartMode =
    requestedMode === "monthly" || requestedMode === "yearly" || requestedMode === "ma7"
      ? requestedMode
      : "weekly";
  const daysParam = Number(searchParams.get("days") ?? "180");
  const days = Number.isFinite(daysParam) ? daysParam : 180;
  const sinceBase = searchParams.get("range") === "since-base";
  const referenceRequested = searchParams.get("source") === "reference" && sinceBase && mode !== "ma7";
  const referenceOnly = referenceRequested && searchParams.get("fallback") === "none";
  const publishedRequested = sinceBase && mode !== "ma7" && searchParams.get("source") === "published" && searchParams.has("universe");
  const publishedUniverse = searchParams.get("universe") ?? "KOREA_ALL";
  const asOf = publishedRequested ? searchParams.get("asOf") : null;
  if (asOf && !/^\d{4}-\d\d-\d\d$/.test(asOf)) return Response.json({ error: "Invalid publication date" }, { status: 400 });

  if (complexIds.length === 0) {
    return Response.json(
      { error: "complexId is required" },
      { status: 400, ...(referenceRequested ? { headers: { "Cache-Control": "no-store" } } : {}) }
    );
  }
  if (referenceRequested && (complexIds.length > 10 || complexIds.some((id) => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))))) {
    return Response.json({ error: "Reference history requires 1 to 10 valid complex IDs" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  if (searchParams.get("source") === "area-v2") {
    if (!sinceBase || !["monthly","weekly","yearly"].includes(requestedMode ?? "") || mode === "ma7" || complexIds.length > 10 || complexIds.some(id => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) {
      return Response.json({error:"Invalid area history period or complex IDs"}, {status:400});
    }
    try {
      const {areaPeriodHistory}=await import("../../../lib/koaptix/areaHistoryPeriods.server");
      const anchors=await getComplexHistoryPublicAnchors(complexIds);
      const {preparedSeries, hasPreparedEstimate} = await import("../../../lib/koaptix/preparedAreaSeries.server");
      const {hasReview,reviewName,previousReviewAnchor}=await import("../../../lib/koaptix/rentalReview.server");
      const needsEstimate = complexIds.some(hasReview) || complexIds.some(id => !anchors[id] && hasPreparedEstimate(id));
      const pointer = needsEstimate ? await (await import("../../../lib/koaptix/queries")).getHomeRankDate("KOREA_ALL") : null;
      if (needsEstimate && !pointer) throw Error("Chart edition unavailable");
      if (pointer && complexIds.some(id => {
        const a = anchors[id];
        return a && (a.snapshotDate !== pointer.snapshot_date || a.generationId !== pointer.generation_id ||
          a.publicationEventId !== pointer.publication_event_id || Number(a.publicationVersion) !== Number(pointer.publication_version));
      })) throw Error("Chart edition changed while loading");
      const previous = pointer
        ? (await import("../../../lib/koaptix/estimatedPublication.server")).previousChartEdition(pointer)
        : undefined;
      const series = Object.fromEntries(complexIds.map(id => {
        const anchor = anchors[id];
        // Never fall through to the prior estimate for a newly ranked site.
        if (!anchor && previous) {
          const review = reviewName(id,previous);
          const saved = review ? areaPeriodHistory(id,previousReviewAnchor(id),mode)
                               : preparedSeries(id,mode,undefined,previous);
          if (saved && (review || saved.estimateBasis)) {
            return [id, {...saved, previousChart: review ? "review" : "estimate"}];
          }
        }
        return [id, reviewName(id,pointer) ? areaPeriodHistory(id,previousReviewAnchor(id),mode) :
          preparedSeries(id, mode, anchor, pointer) ?? areaPeriodHistory(id, anchor, mode)];
      }));
      return Response.json({mode,method:"third_day_inclusive_avg_12m",series},{headers:{"Cache-Control":"private, no-store"}});
    } catch { return Response.json({error:"Current chart reference unavailable"},{status:503,headers:{"Cache-Control":"no-store"}}); }
  }
  try {
    const recovery = isLocalHistoryReview(request.url) ? await readLocalHistoryRecovery(complexIds) : null;
    const auditedIds = new Set(!recovery && sinceBase && mode !== "ma7" && (!publishedRequested || publishedUniverse === "GWANGJU_ALL")
      ? complexIds.filter(hasGwangjuPublishedHistory) : []);
    const anchorIds = !recovery && referenceRequested
      ? complexIds.filter(id => !auditedIds.has(id) || hasPackagedReferenceHistory(id) || hasComplexReferenceUpdate(id))
      : [];
    const liveAnchors = anchorIds.length ? await getComplexHistoryPublicAnchors(anchorIds) : {};
    const anchors = selectDatedChartAnchors(liveAnchors);
    const reference = !recovery && referenceRequested
      ? selectComplexHistoryReference(complexIds, anchors)
      : null;
    const supplemental = new Map<string, NonNullable<ReturnType<typeof getUpdateFromPublicAnchor>>>();
    if (reference && mode !== "ma7") {
      for (const id of complexIds) {
        if (reference.metadataById[id]?.reason !== "NO_REFERENCE_HISTORY") continue;
        const update = getUpdateFromPublicAnchor(id, reference.source, anchors[id], mode);
        if (update) supplemental.set(id, update);
      }
    }
    const publishedIds = reference
      ? complexIds.filter((id) => !reference.metadataById[id]?.available && !supplemental.has(id))
      : complexIds;
    const historicalIds = referenceOnly || (publishedRequested && publishedUniverse !== "KOREA_ALL")
      ? [] : publishedIds.filter(id => !auditedIds.has(id));
    const audited = new Map(publishedIds.filter(id => auditedIds.has(id)).map(id => [id, readGwangjuPublishedHistory(id)]));
    const publishedRows = !recovery && historicalIds.length
      ? await getComplexChartHistories(historicalIds, { days, ...(sinceBase ? { sinceBase: true } : {}) })
      : {};
    // One basis per complex: never join retrospective recalculations to older
    // publication vintages. A rejected reference explicitly falls back below.
    const sourceRows = recovery?.rowsById ?? { ...reference?.rowsById, ...publishedRows,
      ...Object.fromEntries(Array.from(audited, ([id, history]) => [id, history.rows])) };
    const rowsById = asOf ? Object.fromEntries(Object.entries(sourceRows).map(([id, rows]) =>
      [id, rows.filter(row => row.snapshot_date <= asOf)])) : sourceRows;
    const mappedById = mapComplexChartHistoryMap(rowsById, {
      mode,
      maxPoints: sinceBase ? COMPLEX_CHART_HISTORY_ROW_LIMIT : mode === "ma7" ? 60 : 26,
    });

    const series = complexIds.map((complexId) => {
      const points = mappedById[complexId] ?? [];
      if (!sinceBase) return { complexId, points };
      const refRows = reference?.rowsById[complexId] ?? [];
      const publishedAnchorScope = reference ? getPublishedAnchorScope(complexId, anchors[complexId], refRows, reference.source) : undefined;
      const referenceMeta = reference?.metadataById[complexId];
      const verifiedUpdate = referenceMeta?.available && reference && mode !== "ma7"
        ? getComplexReferenceUpdate(complexId, reference.source, refRows, mode) : supplemental.get(complexId);
      const { observations: updateRows = [], ...update } = verifiedUpdate ?? {};
      const scopes = verifiedUpdate?.referenceUpdate.valuationScopes ?? (publishedAnchorScope ? [publishedAnchorScope] : undefined);
      const verifiedTrades = referenceMeta?.available && reference && mode !== "ma7"
        ? verifiedTradeHistory(complexId, reference.source, refRows.at(-1)?.market_cap_krw ?? null, mode, scopes) : undefined;
      const { observations: tradeRows = [], ...tradeHistory } = verifiedTrades ?? {};
      const scopedRefRows = scopes ? applyValuationScopes(refRows, scopes) : refRows;
      const gaps = reference && (referenceMeta?.available || referenceMeta?.reason === "NO_REFERENCE_HISTORY")
        ? getReferenceGapDetails(complexId, reference.source, refRows, anchors[complexId], !!verifiedUpdate, scopes) : undefined;
      const valuationHistory = (referenceMeta?.available || verifiedUpdate) && mode !== "ma7"
        ? buildUnifiedValuationHistory({
            sources: [scopedRefRows, tradeRows, updateRows], gaps, scopes, tradeHouseholds: verifiedTrades?.households,
            restoration: referenceMeta?.available && reference ? getVerifiedValuationRestoration(complexId, reference.source, anchors[complexId]) : undefined,
            period: mode, maxPoints: COMPLEX_CHART_HISTORY_ROW_LIMIT,
          })
        : undefined;
      if (valuationHistory && reference && !audited.has(complexId)) {
        const review = getNationalTradeReview(complexId, anchors[complexId], valuationHistory);
        if (review) valuationHistory.tradeTrendReview = review;
      }
      const dates = (rowsById[complexId] ?? [])
        .filter((row) => Number.isFinite(Number(row.market_cap_krw)) && Number(row.market_cap_krw) > 0)
        .map((row) => row.snapshot_date)
        .sort();
      const publishedArchiveAnchor = !recovery && !valuationHistory && searchParams.get("source") === "published"
        ? retainedPublishedChartPoint(complexId, rowsById[complexId] ?? []) : undefined;
      return {
        complexId,
        points: scopes && refRows.length
          ? mapComplexChartHistoryRows(scopedRefRows, { mode, maxPoints: COMPLEX_CHART_HISTORY_ROW_LIMIT }) : points,
        range: {
          ...((mode === "monthly" || (anchors[complexId] && anchors[complexId].publicationVersion !== liveAnchors[complexId]?.publicationVersion)) && valuationHistory?.points.length && !audited.has(complexId)
            ? { reviewedNationalAnchor: anchors[complexId] } : {}),
          ...(publishedAnchorScope ? { publishedAnchorScope } : {}),
          ...describeComplexHistory(rowsById[complexId] ?? [], reference?.metadataById[complexId]?.available === true && !recovery),
          requestedStartDate: KOAPTIX_OFFICIAL_BASE_DATE,
          ...(publishedArchiveAnchor ? { publishedArchiveAnchor } : {}),
          ...(valuationHistory && mode !== "ma7" ? {
            comparisonWindow: getReferenceComparisonWindow(mode),
          } : {}),
          availableFrom: dates[0] ?? null,
          availableTo: dates[dates.length - 1] ?? null,
          ...(recovery ? {
            basis: "restored-local-review",
            localOnly: true,
            sourceObservedAt: recovery.sourceObservedAt,
            sourceNote: recovery.sourceNote,
            expectedPointCount: recovery.expectedPointCount,
            excludedPointCount: recovery.expectedPointCount - dates.length,
            reviewBlockedReasons: recovery.reasonsById[complexId] ?? [],
          } : reference?.metadataById[complexId]?.available ? {
            basis: "reference",
            tradeHistory: verifiedTrades ? tradeHistory : undefined,
            sourceObservedAt: reference.source.sourceObservedAt,
            sourceNote: reference.source.sourceNote,
            expectedPointCount: reference.source.expectedPointCount,
            excludedPointCount: reference.source.expectedPointCount - dates.length,
            ...update,
          } : supplemental.has(complexId) ? {
            basis: "reference",
            sourceNote: "8월 31일 전국 순위에 공표된 금액을 기준으로, 이후 거래와 세대수가 확인된 날짜의 참고 시총을 보여드려요.",
            ...update,
          } : reference ? {
            basis: "published",
            referenceUnavailable: true,
            ...(reference.metadataById[complexId]?.reason === "NO_REFERENCE_HISTORY" ? { referenceHistoryMissing: true } : {}),
          } : {}),
          ...(audited.has(complexId) ? { basis: "published", publicationCalendar: audited.get(complexId)!.calendar } : {}),
          ...(gaps ? { missingMonthEnds: gaps } : {}),
          ...(valuationHistory ? { valuationHistory } : {}),
        },
      };
    });

    return Response.json(
      {
        data: {
          mode,
          series,
          ...(referenceRequested && mode === "monthly" ? {areaHistorySource:"area-v2",areaHistoryMethod:"third_day_inclusive_avg_12m"} : {}),
        },
      },
      { status: 200, ...(referenceRequested ? { headers: { "Cache-Control": "no-store" } } : {}) }
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "히스토리 차트를 불러오지 못했다.",
      },
      { status: error instanceof PublicReadUnavailable ? 503 : 500, ...(referenceRequested || error instanceof PublicReadUnavailable ? { headers: { "Cache-Control": "no-store" } } : {}) }
    );
  }
}
