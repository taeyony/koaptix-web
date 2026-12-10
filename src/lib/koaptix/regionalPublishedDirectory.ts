import { REGIONAL_BOARDS } from "./jeonnamGwangju";

export type RegionalApartment = {
  id: string; name: string; board: string; district: string; dong: string; amount: number;
};
export type RegionalDirectory = { date: string; stamp: string; rows: RegionalApartment[] };

type PublicRow = {
  complexId: string; name: string; sigunguName: string; legalDongName: string;
  universeCode: string; marketCapKrw: number; rank: number; snapshotDate: string;
  generation_id: string; publication_event_id: string; publication_version: number; published_at: string;
};
type PublicBoard = {
  ok: boolean; source: string; degraded: boolean; fallbackUsed: boolean; surface_code: string;
  requestedUniverseCode: string; renderedUniverseCode: string; requestedLimit: number; renderedLimit: number;
  resultCount: number; items: PublicRow[]; snapshot_date: string; latestBoardDate: string;
  publication_version: number; publication_event_id: string; generation_id: string; published_at: string;
};

// Compare complete public boards from the same publication. A full response at
// the API limit cannot prove completeness, even when both row counts agree.
export function readRegionalBoards(boards: PublicBoard[], expectedStamp: string): RegionalDirectory {
  if (boards.length !== REGIONAL_BOARDS.length) throw new Error("Missing regional board");
  const ids = new Set<string>();
  const rows: RegionalApartment[] = [];
  const date = boards[0].snapshot_date;
  for (const [i, board] of boards.entries()) {
    const code = REGIONAL_BOARDS[i];
    const stamp = [board.publication_version, board.generation_id, board.publication_event_id, board.published_at].join(":");
    if (!expectedStamp || stamp !== expectedStamp || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        board.ok !== true || board.degraded !== false || board.fallbackUsed !== false ||
        board.source !== "live_latest" || board.surface_code !== "UNIVERSE_SERVICE" ||
        board.requestedUniverseCode !== code || board.renderedUniverseCode !== code ||
        board.snapshot_date !== date || board.latestBoardDate !== date || board.requestedLimit !== 1000 ||
        !Array.isArray(board.items) || !board.items.length || board.items.length >= board.requestedLimit ||
        board.items.length !== board.renderedLimit || board.items.length !== board.resultCount) {
      throw new Error("Regional publication mismatch or incomplete board");
    }
    for (const item of board.items) {
      if (ids.has(item.complexId) || !/^[1-9]\d*$/.test(item.complexId) || item.universeCode !== code ||
          !Number.isSafeInteger(Number(item.complexId)) || item.generation_id !== board.generation_id ||
          item.publication_event_id !== board.publication_event_id || item.publication_version !== board.publication_version ||
          item.published_at !== board.published_at || item.snapshotDate !== date || !item.name?.trim() || !item.sigunguName?.trim() ||
          !Number.isSafeInteger(item.marketCapKrw) || item.marketCapKrw <= 0) throw new Error("Invalid regional row");
      ids.add(item.complexId);
      rows.push({ id: item.complexId, name: item.name, board: code, district: item.sigunguName,
        dong: item.legalDongName || "", amount: item.marketCapKrw });
    }
  }
  rows.sort((a, b) => b.amount - a.amount || Number(a.id) - Number(b.id));
  return { date, stamp: expectedStamp, rows };
}
