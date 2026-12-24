import "server-only";
import data from "./data/estimated-publication.json";
import { getHomeRankDate } from "./queries";
export type Estimate = {id:string; name:string; totalHouseholds?: number; confirmed:number; sale:number; coverage:number; method:string; includedTwo?:number; twoCoverage?:number; krw:number; date:string};
type Pointer = { snapshot_date:string; generation_id?:string|null; publication_event_id?:string|null; publication_version?:number|string|null };
const rows: readonly Estimate[] = data.rows;
const index = new Map(rows.map(row => [row.id, row]));
export function estimatesMatch(pointer: Pointer | null | undefined) {
  return !!pointer && !!data.event && pointer.snapshot_date === data.date && pointer.generation_id === data.generation &&
    pointer.publication_event_id === data.event && Number(pointer.publication_version) === data.version;
}
export function findEstimate(id: string, pointer: Pointer | null | undefined) {
  return estimatesMatch(pointer) ? index.get(id) : undefined;
}
// The old edition is only a lookup key for a dated chart, never for a live quote.
export function previousChartEdition(pointer: Pointer | null | undefined): Pointer | undefined {
  if (!pointer || !data.event || !data.generation ||
      !pointer.generation_id || !pointer.publication_event_id ||
      pointer.generation_id === data.generation || pointer.publication_event_id === data.event ||
      Number(pointer.publication_version) !== data.version + 1 ||
      !(Date.parse(pointer.snapshot_date) > Date.parse(data.date))) return;
  return {snapshot_date:data.date, generation_id:data.generation,
    publication_event_id:data.event, publication_version:data.version};
}

export async function activeEstimates() {
  const pointer = await getHomeRankDate("KOREA_ALL").catch(() => null);
  return estimatesMatch(pointer) ? {date:data.date, rows} : null;
}
