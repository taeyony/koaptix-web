import evidence from "./data/regional-survey.json";
import "server-only";
import data from "./data/top100-edition.json";
import type { Board } from "../../components/study/Top100";
import type { getHomeRankDate } from "./queries";

type Pointer = NonNullable<Awaited<ReturnType<typeof getHomeRankDate>>>;
type Edition = Board & { publication: { date: string; event: string; generation: string; version: number } };

export function currentTop100(current: Pointer | null | undefined): Board | null {
  const board = data as unknown as Edition;
  const p = board?.publication;
  if (!current || !p || !p.event || !p.generation || p.version <= 0 ||
      board.asOf !== p.date || current.snapshot_date !== p.date ||
      current.publication_event_id !== p.event || current.generation_id !== p.generation ||
      Number(current.publication_version) !== p.version || board.rows?.length !== 100) return null;
  const e = evidence.publication;
  if (p.date !== e.date || p.version !== e.version || p.generation !== e.generation || p.event !== e.event) return board;
  const notes: Record<string, number> = evidence.supplements;
  return {...board, rows: board.rows.map(r => r.kind === "조사" && notes[r.id] > 0 ? {...r, supplement: notes[r.id]} : r)};
}
