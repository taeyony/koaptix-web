import correction from "../lib/koaptix/data/household-correction-20261202.json";
import { getPublicPageBoard } from "../lib/koaptix/publicPageData";

const correctedIds = new Set(correction.correctedIds);

export async function HouseholdCorrectionNote({ id }: { id: string }) {
  if (!correctedIds.has(Number(id))) return null;

  // This notice describes the interval between the ledger correction and the next publication.
  const [board] = await getPublicPageBoard("KOREA_ALL", 1);
  if (board?.publication_event_id !== correction.event ||
      board.generation_id !== correction.generation ||
      board.publication_version !== correction.version) return null;

  return <p className="mb-4 text-sm text-muted" data-testid="household-correction-note">
    12월 2일 세대수 장부 교정 완료, 다음 순위 계산부터 반영
  </p>;
}
