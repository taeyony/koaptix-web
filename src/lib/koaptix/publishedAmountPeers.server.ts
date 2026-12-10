import "server-only";
import directoryPrices from "./data/directory-published-prices.json";
import nationalPublication from "./data/facts-national-publication.json";
import publications from "./data/published-peer-boards.json";
import { formatPublicLocation, resolveCanonicalSidoLabel, resolveSidoFromUniverseCode } from "./districtIdentity";
import { searchDistrictKey } from "./regionAliasLegacyCompatibility";
import { verifiedDirectoryLocations } from "./scopedDirectory.server";

export type PublishedAmountPeer = {
  id: string;
  name: string;
  regionLabel: string;
  location: string;
  rank: number;
  amountKrw: number;
  asOf: string;
  href: string;
};

type RegionalPeer = PublishedAmountPeer & { code: string };
type Board = { region: string; asOf: string; rows: [number, number, string, string, string][] };
const boards = publications.boards as unknown as Readonly<Record<string, Board | undefined>>;
const pricesByDate: Readonly<Record<string, Readonly<Record<string, number>>>> = directoryPrices.byDate;
let index: ReturnType<typeof buildIndex> | undefined;
let directoryRegions: Map<string, string> | undefined;

function buildIndex() {
  const byId = new Map<string, RegionalPeer>();
  const byRegion = new Map<string, RegionalPeer[]>();
  const all: RegionalPeer[] = [];
  if (publications.generationId === directoryPrices.generationId && publications.eventId === directoryPrices.eventId &&
      publications.generationId === nationalPublication.generationId && publications.eventId === nationalPublication.publicationEventId) {
    for (const [code, board] of Object.entries(boards)) {
      if (!board) continue;
      const regionRows: RegionalPeer[] = [];
      for (const [complexId, rank, name, district, dong] of board.rows) {
        const id = String(complexId);
        const amountKrw = pricesByDate[board.asOf]?.[id];
        if (!Number.isSafeInteger(amountKrw) || amountKrw <= 0) continue;
        const peer = { id, name, rank, code, amountKrw, regionLabel: board.region, asOf: board.asOf,
          location: formatPublicLocation({ cityName: board.region, sigunguName: district, legalDongName: dong }),
          href: `/complex/${id}?universe=${code}` };
        byId.set(id, peer);
        regionRows.push(peer);
      }
      byRegion.set(code, regionRows.sort(byAmount));
      all.push(...regionRows);
    }
  }
  return { byId, byRegion, all: all.sort(byAmount) };
}

function byAmount(a: RegionalPeer, b: RegionalPeer) {
  return a.amountKrw - b.amountKrw || Number(a.id) - Number(b.id);
}

function directoryRegion(id: string) {
  if (!directoryRegions) {
    directoryRegions = new Map();
    for (const hit of verifiedDirectoryLocations()) {
      const code = hit.districtCode && resolveSidoFromUniverseCode("SGG_" + searchDistrictKey(hit.districtCode));
      if (code) directoryRegions.set(hit.id, code);
    }
  }
  return directoryRegions.get(id);
}

// Between the two neighbors of the target, always take the closer public price.
// Exclude the subject (and, for the second tab, its entire provincial board).
function nearest(rows: RegionalPeer[], target: number, subjectId: string, excludeRegion?: string) {
  let left = 0;
  let right = rows.length;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (rows[middle].amountKrw < target) left = middle + 1;
    else right = middle;
  }
  left--;
  const matches: PublishedAmountPeer[] = [];
  while (matches.length < 3 && (left >= 0 || right < rows.length)) {
    const before = rows[left];
    const after = rows[right];
    const takeBefore = !after || (before && target - before.amountKrw <= after.amountKrw - target);
    const candidate = takeBefore ? rows[left--] : rows[right++];
    if (candidate.id !== subjectId && candidate.code !== excludeRegion) matches.push(candidate);
  }
  return matches;
}

export function getRegionalPublishedPeer(id: string): PublishedAmountPeer | undefined {
  index ??= buildIndex();
  return index.byId.get(id);
}

export function getPublishedAmountPeers(id: string, location: string, amountKrw: number) {
  if (!Number.isSafeInteger(amountKrw) || amountKrw <= 0) return null;
  index ??= buildIndex();
  const code = index.byId.get(id)?.code ?? directoryRegion(id) ?? resolveCanonicalSidoLabel(location.trim().split(/\s+/)[0]);
  if (!code) return null;
  const rows = index.byRegion.get(code);
  if (!rows?.length) return null;
  return { regionLabel: rows[0].regionLabel, regional: nearest(rows, amountKrw, id), other: nearest(index.all, amountKrw, id, code) };
}
