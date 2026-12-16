import React from "react";

export type RankRow = {
  id: string;
  name: string;
  location: string;
  rank: number;
  official: number | null;
  won: number;
  kind: string;
  supplement?: number;
};

export type Board = { asOf: string; rows: RankRow[]; waiting: string[] };

const help = "거래나 세대 자료가 부족해 어림한 금액이에요. 실제와 차이가 날 수 있어요.";
const wonText = (amount: number) => (amount / 1e12).toLocaleString("ko-KR", { maximumFractionDigits: 2 }) + "조 원";

export function RankPair({ row }: { row: RankRow }) {
  return <dl className="rank-pair"><div><dt>추정 포함 순위</dt><dd>추정 포함 {row.rank}위</dd></div>
    <div><dt>공식 순위</dt><dd>{row.official == null ? "공식 순위 없음" : `공식 ${row.official}위`}</dd></div></dl>;
}

function EstimateHelp() {
  return <details className="estimate-help"><summary aria-label="추정 금액 설명">?</summary><p>{help}</p></details>;
}

export function SiteView({ row, back, children }: { row: RankRow; back: string; children?: React.ReactNode }) {
  return <main className="top-study"><a href={back}>← 전국 상위 100곳</a><h1>{row.name}</h1><p>{row.location}</p>{row.supplement && <p>{row.supplement}세대 자료를 공시로 보완했어요.</p>}
    <RankPair row={row}/>{row.kind !== "별도" && <p className="site-money">{row.won.toLocaleString("ko-KR")}원
    {row.official == null && <> <span className="estimate-tag">추정</span></>}</p>}
    {children ?? (row.official == null && <EstimateHelp/>)}</main>;
}

export function TopTable({ board, link }: { board: Board; link: (row: RankRow) => string }) {
  return <section className="top-study"><h1>전국 상위 100곳</h1>
    <p>{board.asOf} 기준</p>
    <EstimateHelp/><table><thead><tr><th scope="col">추정 포함 순위</th><th scope="col">단지</th><th scope="col">시가총액</th></tr></thead>
      <tbody>{board.rows.map(row => <tr key={row.id}><td>{row.rank}위</td>
        <th scope="row"><a href={link(row)}>{row.name}</a><small className="rank-address">{row.location}{row.supplement && <span className="block">{row.supplement}세대 자료를 공시로 보완했어요.</span>}</small></th><td title={row.won.toLocaleString("ko-KR")+"원"}>{wonText(row.won)}
        {row.official == null && <> <span className="estimate-tag">추정</span></>}</td></tr>)}</tbody></table>
    <section><h2>확인 중인 단지</h2><ul>{board.waiting.map(name=><li key={name}>{name}</li>)}</ul></section></section>;
}

export function RankMode({official}:{official:boolean}) {
  return <nav aria-label="전국 랭킹 보기" className="rank-mode">
    <a href="/ranking" aria-current={official ? undefined : "page"}>추정 포함 상위 100</a>
    <a href="/ranking?universe=KOREA_ALL&view=published&rankMode=official" aria-current={official ? "page" : undefined}>공식 순위</a>
  </nav>;
}
