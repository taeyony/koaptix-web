import { VERIFIED_SALES_AS_OF } from "../../lib/koaptix/salePresentation";

type PublicationMetadata = {
  renderedUniverseCode?: string;
  snapshot_date?: string | null;
  published_at?: string | null;
};
type PublicationRow = {
  universeCode?: string | null;
  snapshotDate?: string | null;
  published_at?: string | null;
};

export function publicationForBoard(
  universe: string, snapshotDate: string | null, metadata?: PublicationMetadata | null, firstRow?: PublicationRow,
) {
  if (!snapshotDate) return null;
  if (metadata?.renderedUniverseCode && metadata.renderedUniverseCode !== universe) return null;
  if (metadata?.snapshot_date && metadata.snapshot_date !== snapshotDate) return null;
  if (firstRow && (firstRow.universeCode !== universe || firstRow.snapshotDate !== snapshotDate)) return null;
  const timestamp = metadata?.published_at ?? firstRow?.published_at;
  if (metadata?.published_at && firstRow?.published_at &&
      Date.parse(metadata.published_at) !== Date.parse(firstRow.published_at)) return null;
  return timestamp ?? null;
}

const seoulDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});

function publicationDay(timestamp?: string | null) {
  if (!timestamp || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(timestamp)) return null;
  const instant = Date.parse(timestamp);
  return Number.isFinite(instant) ? seoulDate.format(instant) : null;
}

export default function RankingDataDates({ snapshotDate, publishedAt, pending = false, rankTestId }: {
  snapshotDate: string | null;
  publishedAt?: string | null;
  pending?: boolean;
  rankTestId?: string;
}) {
  const dates = [
    ["순위 기준일", snapshotDate, rankTestId],
    ["공표일", publicationDay(publishedAt)],
    ["이전 실거래 기록 확인일", VERIFIED_SALES_AS_OF],
  ] as const;
  return (
    <dl aria-label="순위와 실거래의 날짜" data-testid="ranking-data-dates"
      className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-caption leading-copy text-muted">
      {dates.map(([label, day, testId]) => (
        <div key={label} className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
          <dt>{label}</dt>
          <dd className="font-semibold tabular-nums text-ink">
            {/* Feedback reads explicit datetime attributes as ranking snapshot dates. */}
            {day ? <time dateTime={label === "순위 기준일" ? day : undefined} data-testid={testId}>{day}</time> : pending ? "확인 중" : "미확인"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
