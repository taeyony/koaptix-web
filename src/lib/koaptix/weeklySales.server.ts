import "server-only";
import { cache } from "react";
import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import edition from "./data/weekly-sales/sale-edition.json";
import policy from "./data/weekly-sales/archive-policy.json";
import { getHomeRankDate } from "./queries";
import { getLocalComplexFacts } from "./complexFacts.server";
import { ARCHIVED_SALES_AS_OF, type VerifiedSale } from "./salePresentation";

type Pointer = {snapshot_date: string; publication_event_id?: string | null; generation_id?: string | null; publication_version?: string | number | null};
type RecordView = {asOf: string; from: string; name?: string; location?: string; sales: VerifiedSale[]; confirmedOnly?: boolean; historical: boolean};
type Offset = [offset: number, length: number, digest: string];
const withdrawals: Record<string, string[][] | undefined> = policy.withdrawals;
const confirmedOnly = new Set<string>(policy.confirmedOnly);
const historicalSites = new Set<string>(policy.historicalSites);
export function matchesSalesEdition(pointer: Pointer | null | undefined) {
  return !!pointer && !!edition.event && pointer.snapshot_date === edition.date && edition.date === edition.asOf &&
    pointer.publication_event_id === edition.event && pointer.generation_id === edition.generation && Number(pointer.publication_version) === edition.version;
}
const current = cache(async () => matchesSalesEdition(await getHomeRankDate("KOREA_ALL").catch(() => null)));
const keyOf = (day: string, amount: number | string, area: string, floor: number | string | null) =>
  [day, Number(amount), Number(area), floor ?? ""].join("|");
export function historicalSales(id: string, sales: VerifiedSale[]) {
  const removed = withdrawals[id];
  if (!removed) return sales;
  const keys = new Set(removed.map(([day, amount, area, floor]) => keyOf(day, amount, area, floor)));
  return sales.filter(([day, amount, area, floor]) => !keys.has(keyOf(day, amount, area, floor)));
}
function archived(id: string): RecordView | null {
  const facts = getLocalComplexFacts(id);
  if (!facts && !withdrawals[id]) return null;
  return {asOf: ARCHIVED_SALES_AS_OF, from: "", name: facts?.name, location: facts?.location,
    sales: historicalSales(id, facts?.sales ?? []), historical: true};
}
function isSale(row: unknown): row is VerifiedSale {
  return Array.isArray(row) && row.length === 4 && typeof row[0] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row[0]) &&
    Number.isSafeInteger(row[1]) && row[1] > 0 && typeof row[2] === "string" && Number(row[2]) > 0 && (row[3] === null || Number.isSafeInteger(row[3]));
}
export const weeklySaleRecord = cache(async (id: string): Promise<RecordView | null> => {
  if (!/^[1-9]\d{0,9}$/.test(id) || !await current()) return null;
  if (historicalSites.has(id)) return archived(id);
  const shard = String(Number(id) % 64).padStart(2, "0");
  try {
    const {default: offsets} = await import(`./data/weekly-sales/records/${shard}.json`);
    const span = (offsets as Record<string, Offset>)[id];
    if (!span) return {asOf:edition.asOf, from:edition.from, sales:[], historical:false};
    const [offset, length, digest] = span;
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length <= 0 || length > 8 * 1024 * 1024) throw new Error("Invalid sale index");
    const file = await open(path.join(process.cwd(),"src/lib/koaptix/data/weekly-sales/records", shard + ".bin"), "r");
    try {
      const bytes = Buffer.alloc(length);
      let count = 0;
      while (count < length) {
        const {bytesRead} = await file.read(bytes,count,length-count,offset+count);
        if (!bytesRead) throw new Error("Incomplete sale record");
        count += bytesRead;
      }
      if (createHash("sha256").update(bytes).digest("hex") !== digest) throw new Error("Sale digest mismatch");
      const site: unknown = JSON.parse(gunzipSync(bytes,{maxOutputLength:16*1024*1024}).toString("utf8"));
      if (!Array.isArray(site) || site.length !== 3 || typeof site[0] !== "string" || typeof site[1] !== "string" ||
          !Array.isArray(site[2]) || !site[2].every(isSale)) throw new Error("Invalid sale schema");
      return {asOf:edition.asOf,from:edition.from,name:site[0],location:site[1],sales:site[2],confirmedOnly:confirmedOnly.has(id),historical:false};
    } finally { await file.close(); }
  } catch {
    return archived(id);
  }
});
