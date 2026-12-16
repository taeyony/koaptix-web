import type { MonthlyReview } from "./areaHistoryReview";

export type AreaPeriod = "weekly" | "monthly" | "yearly";
export type AreaSeries = Partial<MonthlyReview> & {
  dates: string[];
  values: (number | null)[];
  policy: "strict" | "retro";
  cuts: string[];
  estimatedRent: boolean;
  estimateBasis?: {date: string; coverage: number; twoCoverage?: number};
  reasons?: Record<string, string>;
};
export const periodNames = {weekly:"주별", monthly:"월별", yearly:"연도별"} as const;
export const holdReasons: Record<string, string> = {
  LOW_TRADES: "이 달은 거래가 적어 계산하지 않았어요.",
  "95_OR_ID": "귀속이 확인된 거래로는 가격 확인 세대가 95%에 미달해요.",
  AMBIGUOUS_PRICE: "미확인 신고의 귀속에 따라 금액이 달라져요.",
  STOCK_VARIANT: "가능한 면적군별 세대 구성에서 금액이 달라져요.",
  H4_ALL_ALLOCATIONS: "임대 세대의 가능한 배분 전체에서 95%를 확인할 수 없어요.",
  STOCK_CHANGE_OR_DATE: "이 날짜에 적용할 면적군별 세대 구성이 확인되지 않았어요.",
  NOT_PUBLISHED: "이 기준일의 확인된 공표 금액이 없어요.",
};
