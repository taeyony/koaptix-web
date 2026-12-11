import { TradeFrequencyView, type FrequencyDisplay, type Group } from "./TradeFrequencyView";
import { VERIFIED_SALES_AS_OF } from "../lib/koaptix/salePresentation";
import { getHomeRankDate } from "../lib/koaptix/queries";
import edition8 from "../lib/koaptix/data/edition8-trade-frequency.json";

type Pointer = {snapshot_date: string; generation_id?: string | null; publication_event_id?: string | null; publication_version?: number | string | null};
type Edition = {date: string; generation: string; event: string; version: number};

function matches(asset: Edition, pointer: Pointer) {
  return asset.date === pointer.snapshot_date && asset.event === pointer.publication_event_id &&
    asset.generation === pointer.generation_id && asset.version === Number(pointer.publication_version);
}

type RecordGroup = [string, number, number];
type FrequencyRecord = {groups: RecordGroup[]; date: string};

export function previousFrequency(groups: RecordGroup[] | undefined, households: number | null | undefined, cutoff = VERIFIED_SALES_AS_OF): FrequencyRecord | undefined {
  const total = groups?.reduce((sum, [, homes]) => sum + homes, 0);
  return groups && total && total === households ? {groups, date:cutoff} : undefined;
}

type FrequencyProps = {
  id: string; pointer?: Pointer | null; archived?: FrequencyRecord;
};

export async function frequencyForSite({id, pointer, archived}: FrequencyProps): Promise<FrequencyDisplay | null> {
  const current = await getHomeRankDate("KOREA_ALL").catch(() => null);
  const saved = (edition8.sites as Record<string, (string | number | null)[][]>)[id] as Group[] | undefined;
  const currentEdition = !!current && matches(edition8,current) && (!pointer || matches(edition8,pointer));
  const priorEdition = !!current && current.snapshot_date > edition8.date && Number(current.publication_version) > edition8.version;
  const record = saved?.length && (currentEdition || priorEdition)
    ? {groups:saved, date:edition8.date, historical:!currentEdition}
    : archived && {...archived, historical:true};
  return record?.groups.length ? record : null;
}

export async function TradeFrequencyCard(props: FrequencyProps) {
  return <TradeFrequencyView record={await frequencyForSite(props)} />;
}
