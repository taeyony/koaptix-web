import { requireUniformUniverseServicePublication } from "./currentness";
import { mapComplexChartHistoryRows } from "./mappers";
import type { ComplexChartPeriod, ComplexChartRange, HistoryChartPoint } from "./types";

type SelectedPublication = {
  complexId: string;
  marketCapKrw: number;
  snapshotDate: string | undefined;
  universeCode: string | undefined;
  identity: object;
};

/** The open ranking result already carries the verified public row. Date-specific estimates never enter this path. */
export function projectPublishedChart(
  points: HistoryChartPoint[], period: ComplexChartPeriod, elected: SelectedPublication,
  complexId: string, universeCode: string, archive?: ComplexChartRange["publishedArchiveAnchor"],
) {
  if (elected.complexId !== complexId || elected.universeCode !== universeCode ||
      !Number.isSafeInteger(elected.marketCapKrw) || elected.marketCapKrw <= 0 || !elected.snapshotDate) return;
  let publication;
  try {
    publication = requireUniformUniverseServicePublication([{
      snapshot_date: elected.snapshotDate, universe_code: elected.universeCode, ...elected.identity,
    }], universeCode);
  } catch {
    return;
  }
  if (publication.snapshot_date !== elected.snapshotDate) return;
  const prefix = "publication:" + universeCode + ":";
  const sourceKey = prefix + publication.publication_event_id;
  // complex_rank_history has no regional universe. Only the independently verified
  // Gwangju archive and explicitly scoped points can supply earlier regional observations.
  const scoped = points.filter(p => p.sourceKey?.startsWith(prefix) ||
    (universeCode === "KOREA_ALL" && !p.sourceKey) ||
    (universeCode === "GWANGJU_ALL" && p.sourceKey === "gwangju-published-20261119"));
  const accepted = scoped.find(p => p.snapshotDate === publication.snapshot_date && p.value === elected.marketCapKrw);
  const sameEdition = accepted && (accepted.sourceKey === sourceKey ||
    (archive?.date === accepted.snapshotDate && archive.value === accepted.value && archive.universe === universeCode &&
      archive.event === publication.publication_event_id && archive.version === publication.publication_version &&
      archive.generation === publication.generation_id && Date.parse(archive.publishedAt) === Date.parse(publication.published_at)));
  const selected = scoped.filter(p => p.snapshotDate < publication.snapshot_date);
  if (sameEdition) return { points: [...selected, accepted], publication };
  const rows = selected.map(p => ({
    complex_id: complexId, snapshot_date: p.snapshotDate, market_cap_krw: p.value, rank_all: null,
    sourceKey: p.sourceKey, segmentKey: p.segmentKey, breakBefore: p.breakBefore,
  }));
  rows.push({ complex_id: complexId, snapshot_date: publication.snapshot_date, market_cap_krw: elected.marketCapKrw,
    rank_all: null, sourceKey, segmentKey: undefined, breakBefore: true });
  return { points: mapComplexChartHistoryRows(rows, { mode: period, maxPoints: rows.length }), publication };
}
