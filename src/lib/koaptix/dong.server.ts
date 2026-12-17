import "server-only";
import edition from "./data/dong-edition.json";
import { parseDistrictIdentity, resolveSidoFromUniverseCode } from "./districtIdentity";
import type { getHomeRankDate } from "./queries";

export type District = [code: string, label: string, towns: [string, string][]];
type Entry = [id: string, name: string, won: number, national: number, source: string];
type Board = { held: number; officialHeld: number; reasons: string[]; officialReasons: string[]; rows: Entry[] };
type Pointer = Pick<NonNullable<Awaited<ReturnType<typeof getHomeRankDate>>>, "snapshot_date"|"publication_version"|"generation_id"|"publication_event_id">;
const data = edition as unknown as {
  publication: {date: string; generation: string; version: number; event: string};
  districts: District[]; boards: Record<string, Board>;
};
export const districts = data.districts;

export function districtFor(key: string, region: string) {
  const code = key || region.replace(/^SGG_/, "");
  const byCode = districts.find(d => d[0] === code);
  if (byCode) return byCode;
  const parsed = parseDistrictIdentity(key);
  if (!parsed) return;
  const province = parsed.sido || resolveSidoFromUniverseCode(region);
  const matches = districts.filter(([id, label]) => {
    const candidate = parseDistrictIdentity(label);
    return (!province || province === candidate?.sido) &&
      (!region.startsWith("SGG_") || region === "SGG_" + id) &&
      candidate?.sigungu.replaceAll(" ", "") === parsed.sigungu.replaceAll(" ", "");
  });
  return matches.length === 1 ? matches[0] : undefined;
}

export function currentTowns(current: Pointer | null) {
  const p = data.publication;
  return current && current.snapshot_date === p.date && Number(current.publication_version) === p.version &&
    current.generation_id === p.generation && current.publication_event_id === p.event ? data : null;
}

export function compareTown(board: Board, official = false) {
  const rows = official ? board.rows.filter(row => row[3] > 0) : board.rows;
  const held = rows.length > 1 ? (official ? board.officialHeld : board.held) : 0;
  const reasons = held ? (official ? board.officialReasons : board.reasons) : [];
  return { rows, held, reasons };
}

export function rankText(name: string, board: ReturnType<typeof compareTown>, index: number) {
  if (board.rows.length === 1) return "이 동에서 금액이 확인된 유일한 단지";
  if (board.held && index > 0) {
    return name + " · 금액이 확인된 " + board.rows.length + "곳 중 " + (index + 1) + "번째";
  }
  const position = index === 0 && board.held ? "선두 표시 보류" : (index + 1) + "위";
  return name + " " + position + " · " + board.rows.length + "곳 중";
}

export function townLink(current: Pointer | null, id: string) {
  const active = currentTowns(current);
  if (!active) return;
  for (const [town, b] of Object.entries(active.boards)) {
    const index = b.rows.findIndex(row => row[0] === id);
    if (index < 0) continue;
    const district = districts.find(d => d[0] === town.slice(0,5));
    const name = district?.[2].find(pair => pair[0] === town)?.[1];
    if (!district || !name) return;
    const board = compareTown(b);
    return { reasons: board.reasons, href: "/regions/dong?district=" + district[0] + "&dong=" + town + "#apt-" + id,
      text: district[1] + " " + (b.rows.length === 1 ? name + " · " : "") + rankText(name, board, index) };
  }
}
