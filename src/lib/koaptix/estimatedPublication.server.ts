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
export async function activeEstimates() {
  const pointer = await getHomeRankDate("KOREA_ALL").catch(() => null);
  return estimatesMatch(pointer) ? {date:data.date, rows} : null;
}
