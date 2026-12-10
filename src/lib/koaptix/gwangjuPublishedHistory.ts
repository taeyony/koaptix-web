import "server-only";
import { createHash } from "node:crypto";
import data from "./data/gwangju-published-history-20261119.json";
import type { DbComplexChartHistoryRow, PublishedHistoryCalendar } from "./types";

const valid = createHash("sha256").update(JSON.stringify(data)).digest("hex")
  === "675b8171f8556826e3bfe2764951db7db9db25a3e5ed38d4d1db7a36d280de01";
const complexes: Record<string, (string | number)[]> = data.complexes;
const calendars: Record<string, string> = data.calendars;

export function hasGwangjuPublishedHistory(id: string): boolean {
  if (!valid) throw new Error("Published history package checksum mismatch");
  return Object.hasOwn(complexes, id);
}

export function readGwangjuPublishedHistory(id: string) {
  if (!hasGwangjuPublishedHistory(id)) throw new Error("Unknown published history ID");
  const [amount, calendarId] = complexes[id];
  const calendar: PublishedHistoryCalendar = {
    start: data.start, end: data.end, timelyDays: 0, lateDates: [], missingDates: [],
  };
  const cursor = new Date(data.start + "T00:00:00Z");
  const rows: DbComplexChartHistoryRow[] = [];
  for (const status of calendars[calendarId]) {
    const date = cursor.toISOString().slice(0, 10);
    if (status === "T") calendar.timelyDays++;
    else if (status === "L") calendar.lateDates.push(date);
    else if (status === "-") calendar.missingDates.push(date);
    else throw new Error("Invalid publication calendar");
    rows.push({ complex_id: id, snapshot_date: date, market_cap_krw: status === "-" ? null : amount,
      rank_all: null, sourceKey: "gwangju-published-20261119" });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return { rows, calendar };
}
