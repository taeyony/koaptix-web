import archivePolicy from "./data/weekly-sales/archive-policy.json";
import "server-only";
import { gunzipSync } from "node:zlib";
import archived from "./data/area-price-peers.json";
import { areaPriceSourceVersion } from "./areaPriceSourceVersion.server";
import weekly from "./data/weekly-sales/peers.json";
import edition from "./data/weekly-sales/sale-edition.json";
import { ARCHIVED_SALES_AS_OF } from "./salePresentation";

export type AreaPriceBasis = {
  band: number;
  priceManwon: number;
  date: string;
  daySales: number;
  totalSales: number;
  minArea: string;
  maxArea: string;
};
export type AreaPricePeer = AreaPriceBasis & { id: string; name: string; location: string; regionLabel: string; href: string };
type Scope = "regional" | "other";
type EarlierSale = {
  id: string; name: string; location: string; date: string; priceManwon: number; area: string;
  latest: AreaPriceBasis; href: string;
};
type NoMatch = { comparableSites: number; earlierSale?: EarlierSale };
export type AreaPriceComparison = {
  asOf: string;
  regionLabel: string;
  types: { band: number; totalSales: number }[];
  selected: AreaPriceBasis;
  regional: AreaPricePeer[];
  other: AreaPricePeer[];
  noMatch: Partial<Record<Scope, NoMatch>>;
};

type Site = [name: string, region: string, location: string, types: [band: number, sales: number][]];
type Row = [id: number, region: string, price: number, date: string, daySales: number, totalSales: number, minArea: string, maxArea: string];
type Band = { rows: Row[]; byId: Map<number, Row>; regionCounts: Map<string, number> };
type Example = [peer: number, date: string, price: number, area: string, page: number];
type ExampleShard = Record<string, Record<string, Partial<Record<Scope, Example>>>>;
type IndexData = {asOf:string; from:string; sourceVersion:string; sites:string[]; bands:Record<string,string>; historicalExamples:string[]};
const withdrawals: Record<string, string[][] | undefined> = archivePolicy.withdrawals;
function affectedArchiveBand(data: IndexData, id: number, band: number) {
  return data === archived && withdrawals[String(id)]?.some(row => Math.floor(Number(row[2])) === band);
}
function makeReader(data: IndexData) {
const compressedBands: Readonly<Record<string, string | undefined>> = data.bands;
const siteCache = new Map<number, Record<string, Site>>();
const bandCache = new Map<number, Band>();
const exampleCache = new Map<number, ExampleShard>();

function decompress<T>(encoded: string): T {
  return JSON.parse(gunzipSync(Buffer.from(encoded, "base64")).toString("utf8"));
}

function siteFor(id: number): Site | undefined {
  const bucket = id % data.sites.length;
  let records = siteCache.get(bucket);
  if (!records) {
    records = decompress<Record<string, Site>>(data.sites[bucket]);
    siteCache.set(bucket, records);
  }
  return records[id];
}

function bandFor(band: number): Band | undefined {
  const cached = bandCache.get(band);
  if (cached) return cached;
  const compressed = compressedBands[band];
  if (!compressed) return;
  const rows = decompress<Row[]>(compressed);
  const regionCounts = new Map<string, number>();
  const byId = new Map<number, Row>();
  for (const row of rows) {
    byId.set(row[0], row);
    regionCounts.set(row[1], (regionCounts.get(row[1]) ?? 0) + 1);
  }
  const index = { rows, byId, regionCounts };
  bandCache.set(band, index);
  return index;
}

function basisFor(band: number, row: Row): AreaPriceBasis {
  const [, , priceManwon, date, daySales, totalSales, minArea, maxArea] = row;
  return { band, priceManwon, date, daySales, totalSales, minArea, maxArea };
}

function emptyScope(index: Band, target: Row, band: number, scope: Scope): NoMatch {
  const [id, region, price] = target;
  const localCount = index.regionCounts.get(region) ?? 0;
  const comparableSites = scope === "regional" ? localCount - 1 : index.rows.length - localCount;
  if (!comparableSites) return { comparableSites };
  const bucket = id % data.historicalExamples.length;
  let shard = exampleCache.get(bucket);
  if (!shard) {
    shard = decompress<ExampleShard>(data.historicalExamples[bucket]);
    exampleCache.set(bucket, shard);
  }
  const example = shard[id]?.[band]?.[scope];
  if (!example) return { comparableSites };
  const [peerId, date, amount, exactArea, page] = example;
  const peer = siteFor(peerId);
  const latest = index.byId.get(peerId);
  if (affectedArchiveBand(data,peerId,band) || !peer || !latest || peerId === id || (latest[1] === region) !== (scope === "regional") ||
      Math.floor(Number(exactArea)) !== band || date < data.from || date > latest[3] ||
      Math.abs(amount - price) * 10 > price || Math.abs(latest[2] - price) * 10 <= price ||
      !Number.isSafeInteger(page) || page < 1) return { comparableSites };
  const area = String(Number(exactArea));
  const query = new URLSearchParams({ area });
  if (page > 1) query.set("page", String(page));
  return { comparableSites, earlierSale: { id: String(peerId), name: peer[0], location: peer[2],
    date, priceManwon: amount, area, latest: basisFor(band, latest), href: `/complex/${peerId}/facts?${query}#sales-list` } };
}

// Work in tenths of the target price to include exact boundaries and half-manwon medians.
function firstWithinRange(rows: Row[], price: number) {
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (rows[mid][2] * 10 < price * 9) low = mid + 1;
    else high = mid;
  }
  return low;
}

return function comparison(id: string, preferredBand?: number): AreaPriceComparison | null {
  if (!/^[1-9]\d{0,9}$/.test(id)) return null;
  const site = siteFor(Number(id));
  if (!site) return null;
  const [, regionLabel, , bands] = site;
  const band = bands.find(([n]) => n === preferredBand)?.[0] ?? bands[0][0];
  const index = bandFor(band);
  const target = index?.byId.get(Number(id));
  if (!index || !target || affectedArchiveBand(data,Number(id),band)) return null;
  const price = target[2];
  const regional: Row[] = [];
  const other: Row[] = [];
  const nearestFirst = (a: Row, b: Row) => Math.abs(a[2] - price) - Math.abs(b[2] - price) ||
    b[3].localeCompare(a[3]) || b[5] - a[5] || a[0] - b[0];
  for (let i = firstWithinRange(index.rows, price); i < index.rows.length; i++) {
    const row = index.rows[i];
    if (row[2] * 10 > price * 11) break;
    if (row[0] === target[0] || affectedArchiveBand(data,row[0],band)) continue;
    const list = row[1] === regionLabel ? regional : other;
    if (list.length === 3 && nearestFirst(row, list[2]) >= 0) continue;
    list.push(row);
    list.sort(nearestFirst);
    if (list.length > 3) list.pop();
  }
  const peers = (list: Row[]): AreaPricePeer[] => list.flatMap(row => {
    const peer = siteFor(row[0]);
    if (!peer) return [];
    const [name, regionLabel, location] = peer;
    const href = "/complex/" + row[0] + "/facts?peerArea=" + band + "#area-price-peers";
    return [{ ...basisFor(band, row), id: String(row[0]), name, location, regionLabel, href }];
  });
  return {
    asOf: data.asOf, regionLabel, types: bands.map(([band, totalSales]) => ({ band, totalSales })),
    selected: basisFor(band, target), regional: peers(regional), other: peers(other),
    noMatch: {
      ...(!regional.length && { regional: emptyScope(index, target, band, "regional") }),
      ...(!other.length && { other: emptyScope(index, target, band, "other") }),
    },
  };
}

}
const archivedReader = makeReader(archived);
const weeklyReader = makeReader(weekly);
export function getAreaPriceComparison(id: string, band?: number, useWeekly = false) {
  if (useWeekly) return weekly.asOf === edition.asOf && weekly.sourceVersion === edition.salesDigest ? weeklyReader(id, band) : null;
  return archived.asOf === ARCHIVED_SALES_AS_OF && archived.sourceVersion === areaPriceSourceVersion() ? archivedReader(id, band) : null;
}
