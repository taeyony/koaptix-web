import type { ComplexChartPeriod } from "./types";

export type HistoryChartWindow = { start: string; end: string };

export function referenceChartWindow(base: string, cutoff: string, period: ComplexChartPeriod): HistoryChartWindow {
  if (period !== "monthly") return { start: base, end: cutoff };
  const firstMonthEnd = new Date(base + "T00:00:00Z");
  firstMonthEnd.setUTCMonth(firstMonthEnd.getUTCMonth() + 1, 0);
  const close = firstMonthEnd.toISOString().slice(0, 10);
  return { start: close <= cutoff ? close : base, end: cutoff };
}

/** Calendar ticks depend only on the selected time window, never on one complex's observations. */
export function chartWindowTicks({ start, end }: HistoryChartWindow, period: ComplexChartPeriod) {
  const from = Date.parse(start), to = Date.parse(end);
  if (from === to) return [from];
  if (period === "yearly") {
    const years = Number(end.slice(0, 4)) - Number(start.slice(0, 4));
    const inner: number[] = [];
    for (let offset = Math.max(1, Math.ceil(years / 4)); offset < years; offset += Math.max(1, Math.ceil(years / 4))) {
      inner.push(Date.UTC(Number(start.slice(0, 4)) + offset, 0, 1));
    }
    return years ? [from, ...inner, to] : [from];
  }
  const day = 86_400_000;
  const steps = Math.min(4, Math.round((to - from) / day));
  return Array.from({ length: steps + 1 }, (_, i) => from + Math.round((to - from) / day * i / steps) * day);
}
