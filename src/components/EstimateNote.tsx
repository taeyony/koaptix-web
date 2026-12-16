import { EstimateSummary } from "./EstimateSummary";
import { PeriodAreaChart } from "./home/PeriodAreaChart";
import { hasPreparedEstimate } from "../lib/koaptix/preparedAreaSeries.server";
import type { Estimate } from "../lib/koaptix/estimatedPublication.server";
export function EstimateNote({row}:{row: Estimate}) {
  return <EstimateSummary row={row}>{hasPreparedEstimate(row.id, row.krw) && <PeriodAreaChart complexId={row.id} />}</EstimateSummary>;
}
