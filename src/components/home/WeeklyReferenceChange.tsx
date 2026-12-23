"use client";
import { useRankingClock } from "../../hooks/useRankingClock";
import { currentRankingWeek } from "../../lib/koaptix/weeklyFreshness";
import { formatPercent } from "../../lib/formatters";
import type { WeeklyReferenceChange as Comparison } from "../../lib/koaptix/weeklyReferenceChange";

export function WeeklyReferenceChange({ week }: { week: Comparison }) {
  const rankingClock = useRankingClock();
  if (!currentRankingWeek(week.date, rankingClock)) return null;
  const rate = (week.value - week.previousValue) / week.previousValue * 100;
  return <span data-testid="weekly-reference-change" className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-caption text-muted">
    <span>7일 추정 시총 변동</span>
    <strong className="tabular-nums text-ink">{formatPercent(rate)}</strong>
    <span className="tabular-nums"><time dateTime={week.previousDate}>{week.previousDate}</time>{" → "}
      <time dateTime={week.date}>{week.date}</time></span>
    {week.combinedHouseholds && <span>당시 합산 {week.combinedHouseholds.toLocaleString("ko-KR")}세대 기준</span>}
  </span>;
}
