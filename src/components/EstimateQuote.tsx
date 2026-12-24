export type EstimateQuote = {
  name: string; location: string; won: number; rank: number; date: string; previous: boolean;
};

export function DatedEstimate({ quote }: { quote: EstimateQuote }) {
  return <section className="my-4 space-y-2 leading-relaxed" data-prior-estimate={quote.previous || undefined} aria-label="추정 포함 순위">
    <p>{quote.location}</p>
    <p className="text-sm">{quote.previous ? "직전 판 · " : ""}<time dateTime={quote.date}>{quote.date}</time> 기준</p>
    <p className="font-semibold">전국 추정 포함 {quote.rank}위</p>
    <p className="text-xl font-bold tabular-nums">추정 {quote.won.toLocaleString("ko-KR")}원</p>
    {quote.previous && <p className="text-sm">새 판 계산은 아직 반영되지 않았어요.</p>}
  </section>;
}
