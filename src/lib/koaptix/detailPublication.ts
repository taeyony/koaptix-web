import type { DbLatestRankBoardWeeklyRow } from "./types";

import { publicRankScopeLabel } from "./comparisonFacts";

type Row = DbLatestRankBoardWeeklyRow;


export function detailRankLabel(row: Pick<Row,"universe_code"|"sigungu_name">) {
  const code = row.universe_code;
  if ((code === "GWANGJU_ALL" || code === "JEONNAM_ALL") && row.sigungu_name?.startsWith("전남광주통합특별시")) {
    return "전남광주통합특별시 " + (code === "GWANGJU_ALL" ? "광주권" : "전남권") + " 공개 순위";
  }
  return publicRankScopeLabel(code);
}

