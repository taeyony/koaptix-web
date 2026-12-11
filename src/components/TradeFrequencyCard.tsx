import { VERIFIED_SALES_AS_OF } from "../lib/koaptix/salePresentation";
import { getHomeRankDate } from "../lib/koaptix/queries";
import edition8 from "../lib/koaptix/data/edition8-trade-frequency.json";

type Group = [string, number, number | null, number?];
type Pointer = {snapshot_date: string; generation_id?: string | null; publication_event_id?: string | null; publication_version?: number | string | null};
type Edition = {date: string; generation: string; event: string; version: number};

function matches(asset: Edition, pointer: Pointer) {
  return asset.date === pointer.snapshot_date && asset.event === pointer.publication_event_id &&
    asset.generation === pointer.generation_id && asset.version === Number(pointer.publication_version);
}

function cadence(count: number) {
  if (count === 0) return "최근 1년 거래 없음";
  if (count <= 2) return `1년에 ${count}번`;
  const days = 365 / count;
  if (count <= 6) return ["", "한 달", "두 달", "석 달", "넉 달"][Math.round(12 / count)] + "에 한 번꼴";
  if (count >= 11 && count <= 14) return "한 달에 한 번꼴";
  if (count < 30) return `${Math.round(days / 7)}주에 한 번꼴`;
  if (count <= 44) return "열흘에 한 번꼴";
  if (count <= 74) {
    return count >= 66 ? `일주일에 한 번꼴 (평균 ${days.toFixed(1)}일)` : "일주일에 한 번꼴";
  }
  if (days >= 2.5) return `${Math.round(days)}일에 한 번꼴`;
  if (days >= 0.9 && days <= 1.1) return "하루에 한 번꼴";
  return `${Math.round(days * 24)}시간에 한 번꼴`;
}

type RecordGroup = [string, number, number];
type FrequencyRecord = {groups: RecordGroup[]; date: string};

export function previousFrequency(groups: RecordGroup[] | undefined, households: number | null | undefined, cutoff = VERIFIED_SALES_AS_OF): FrequencyRecord | undefined {
  const total = groups?.reduce((sum, [, homes]) => sum + homes, 0);
  return groups && total && total === households ? {groups, date:cutoff} : undefined;
}

export async function TradeFrequencyCard({id, pointer, archived}: {
  id: string; pointer?: Pointer | null; archived?: FrequencyRecord;
}) {
  const current = await getHomeRankDate("KOREA_ALL").catch(() => null);
  const saved = (edition8.sites as Record<string, (string | number | null)[][]>)[id] as Group[] | undefined;
  const currentEdition = !!current && matches(edition8,current) && (!pointer || matches(edition8,pointer));
  const priorEdition = !!current && current.snapshot_date > edition8.date && Number(current.publication_version) > edition8.version;
  const record = saved?.length && (currentEdition || priorEdition)
    ? {groups:saved, date:edition8.date, historical:!currentEdition}
    : archived && {...archived, historical:true};
  const groups: Group[] | undefined = record?.groups;
  if (!record || !groups?.length) return null;
  return <section className="my-5 rounded-2xl border border-[var(--ko-border)] bg-surface p-5" aria-label="얼마나 자주 거래되나요?">
    <div className="flex items-start justify-between gap-3">
      <div><h2 className="text-lg font-bold">얼마나 자주 거래되나요?</h2>
        <p className="mt-1 text-caption text-muted">{record.historical && "이전 기록 · "}최근 1년 매매 기준 · <time dateTime={record.date}>{record.date}</time></p></div>
      <details className="max-w-[50%] text-sm"><summary aria-label="거래 빈도 도움말" className="ml-auto flex min-h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[var(--ko-border)] font-bold">?</summary>
        <p className="my-2">자주 거래될수록 최근 시세가 잘 반영돼요. 거래가 많다고 값이 오른다는 뜻은 아니에요. 계약 신고에 최대 30일이 걸려 최근 거래는 덜 보일 수 있어요.</p></details>
    </div>
    <ul className="mt-3 divide-y divide-[var(--ko-border)]">{groups.map(([label,homes,count,unassigned = 0])=>{
      const level = count === null || count === 0 ? 0 : count >= 24 ? 3 : count >= 6 ? 2 : 1;
      const waiting = count === null || (count === 0 && unassigned > 0);
      return <li className="py-3" key={label}>
        <p className="text-sm text-muted">{label} · {homes.toLocaleString("ko-KR")}세대</p>
        <p className="mt-1 text-xl font-semibold">{waiting || count === null ? "거래 건수 확인 중" : cadence(count)}</p>
        {!waiting && count !== null && <><div className="mt-1 flex items-center gap-2"><span className="flex gap-1" aria-hidden="true">{[1,2,3].map(n=><span key={n} className={"inline-block h-2 w-4 rounded-sm border border-[var(--ko-border)] "+(n<=level ? "bg-[var(--ko-accent)]" : "")}/>)}</span>
          <span className="text-caption text-muted">1년 동안 {count.toLocaleString("ko-KR")}건{unassigned > 0 && " 이상"}{level>0 && " · "+["","드물게","가끔","자주"][level]+" 거래돼요"}</span></div>
          {level<=1 && count + unassigned < 6 && <p className="mt-1 text-caption text-muted">거래가 적어 실제 가격과 차이가 클 수 있어요</p>}</>}
      </li>;
    })}</ul>
  </section>;
}

