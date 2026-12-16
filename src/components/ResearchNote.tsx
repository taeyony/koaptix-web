import "server-only";
import evidence from "../lib/koaptix/data/detail-research.json";
import type { RankRow } from "./study/Top100";
import type { getHomeRankDate } from "../lib/koaptix/queries";

const explanations = {
  rebuild: "재건축 전후의 주소가 달라 공식 단지 연결과 임대 세대의 면적별 구성을 확인하고 있어요.",
  unlinked: "거래를 공식 단지 정보에 연결하지 못했어요. 일부 면적은 가격을 확인할 거래도 부족해요.",
  gaepo: "재건축 전후 주소가 같은 단지로 확인됐어요. 공식 단지 등록과 임대 220세대의 면적별 배분은 확인 중이에요.",
  insufficient: "신고 주소와 등록 주소가 달라 단지 연결을 확인하고 있어요. 가격을 확인할 거래도 부족해요.",
  ledger: "공식 계산에 필요한 세대 구성을 아직 확정하지 못했어요.",
  raw: "공식 가격 계산에 넣을 거래 신고를 아직 확정하지 못했어요.",
  coverage: "가격을 확인한 세대가 공식 순위 기준인 95%에 미치지 못했어요.",
  identity: "단지 연결 정보와 공식 원천이 서로 달라 대조가 필요해요.",
  range: "거래나 세대를 어떻게 연결하느냐에 따라 금액 또는 판정이 달라져요.",
  excess: "세대 자료가 등록된 세대수를 초과해 확인이 필요해요.",
  source: "현재 단지 코드에 연결된 공식 자료를 아직 확인하지 못했어요.",
  unknown: "이번 판의 구체적인 제외 사유는 아직 확인되지 않았어요.",
};
type RecordMap = Record<string, [number, keyof typeof explanations]>;
type Pointer = Awaited<ReturnType<typeof getHomeRankDate>> | null;
export function ResearchNote({ row, pointer }: {row: RankRow; pointer: Pointer}) {
  if (!pointer || row.kind !== "조사" || row.official !== null) return null;
  const {publication: p, olympic} = evidence;
  const entry = (evidence.reasons as unknown as RecordMap)[row.id];
  const same = p.date === pointer.snapshot_date && p.generation === pointer.generation_id &&
    p.event === pointer.publication_event_id && p.version === Number(pointer.publication_version) &&
    entry?.[0] === row.won;
  const reason = same ? explanations[entry[1]] : undefined;
  return <section className="my-5 rounded-2xl border border-[var(--ko-border)] bg-surface p-4 text-sm leading-6">
    {row.supplement && <p className="mb-1 text-muted">조사 추정에 쓰인 {row.supplement}세대 자료를 공시로 보완했어요.</p>}
    <p className="font-semibold text-muted">{pointer.snapshot_date} 기준 · 조사 추정</p>
    <p data-testid="current-exclusion" className="mt-2">공식 순위 미포함 · {reason ?? explanations.unknown}</p>
    {same && row.id === olympic.id && <>
      <h2 className="mt-5 font-bold">추정에 사용한 자료</h2>
      <p className="mt-1">K-apt 전체 {olympic.total.toLocaleString("ko-KR")}세대의 면적 분포를 분양 {olympic.sale.toLocaleString("ko-KR")}세대에 적용했어요. 최근 12개월 동안 조사용으로 대조한 매매 신고는 {olympic.checked}건이에요.</p>
      <details className="mt-2 text-muted"><summary className="cursor-pointer">면적별 가격 계산 방법</summary>
        면적 차이가 2㎡ 이내인 최근 거래 최대 3건의 ㎡당 가격 중앙값을 사용해요. 해당 거래가 없으면 가장 가까운 면적의 거래를 사용해요. 면적별 가격을 세대 비중으로 가중 평균한 뒤 분양 세대수를 곱해요.
      </details>
      <h2 className="mt-5 font-bold">최근 매매 · 조사 자료</h2>
      <p className="mt-1 text-muted">국토교통부 신고 중 단지명과 필지 등을 대조한 거래예요. 공식 순위의 거래 귀속과는 별도로 확인했어요.</p>
      <ul className="mt-2 divide-y divide-[var(--ko-border)]">
        {olympic.latest.map(([date,won,area],i)=><li key={i} className="flex flex-wrap justify-between gap-x-3 py-2 tabular-nums">
          <span>{date} · 전용 {area}㎡</span><strong>{won.toLocaleString("ko-KR")}원</strong>
        </li>)}
      </ul>
      <p className="mt-2 text-muted">같은 방식으로 검증한 과거 금액이 없어 차트는 제공하지 않아요.</p>
    </>}
  </section>;
}
