export type Group = [string, number, number | null, number?];
export type FrequencyDisplay = {groups: Group[]; date: string; historical: boolean};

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

export function TradeFrequencyView({record}: {record: FrequencyDisplay | null}) {
  if (!record?.groups.length) return null;
  const groups = record.groups;
  const [label, , count] = groups.reduce((best, row) =>
    (row[2] ?? 0) > (best[2] ?? 0) ? row : best
  );
  const pending = groups.some(([, , n, unassigned]) => n === null || (!n && !!unassigned));
  const highlight = count ? label + " · " + cadence(count)
    : pending ? "거래 건수 확인 중" : cadence(0);

  return <section className="my-5 rounded-2xl border border-[var(--ko-border)] bg-surface" aria-label="얼마나 자주 거래되나요?">
    <details key={JSON.stringify(record)} className="group/frequency">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
        <h2 className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="text-base font-bold sm:text-lg">얼마나 자주 거래되나요?</span>
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-[var(--ko-accent)]">
            <span className="group-open/frequency:hidden">면적별 보기</span>
            <span className="hidden group-open/frequency:inline">접기</span>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="group-open/frequency:rotate-180">
              <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
          <span className="w-full text-sm font-medium text-muted group-open/frequency:hidden">
            {record.historical && "이전 기록 · "}{highlight}
          </span>
        </h2>
      </summary>
      <div className="px-4 pb-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <p className="mt-1 text-caption text-muted">{record.historical && "이전 기록 · "}최근 1년 매매 기준 · <time dateTime={record.date}>{record.date}</time></p>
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
      </div>
    </details>
  </section>;
}
