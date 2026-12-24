import type { MonthlyReview } from "./areaHistoryReview";

export type AreaPeriod = "weekly" | "monthly" | "yearly";
export type AreaSeries = Partial<MonthlyReview> & {
  publicationPoint?:{date:string;won:number;observed:number|null;note:string};
  dates: string[];
  values: (number | null)[];
  policy: "strict" | "retro";
  cuts: string[];
  estimatedRent: boolean;
  estimateBasis?: {date: string; coverage: number; twoCoverage?: number};
  reasons?: Record<string, string>;
  priceLabels?: Record<string,string[]>;
  revisionNotice?: string;
  previousChart?: "estimate" | "review";
  stockNotes?: Record<string,string>;
  stockRule?: string;
  confirmedValues?: (number|null)[];
};
export const periodNames = {weekly:"주별", monthly:"월별", yearly:"연도별"} as const;
export const holdReasons: Record<string, string> = {
  RECOVERY_OUTSIDE: "복구한 거래 자료로 계산할 수 있는 금액 범위에 이전 금액이 들어가지 않아 값을 비웠습니다.",
  RECOVERY_WIDE: "이전 금액은 계산 범위 안에 있지만, 중복 가능 신고를 포함하면 금액 차이가 2%를 넘어 값을 비웠습니다.",
  RECOVERY_LOW: "복구한 거래 자료에서 가격을 확인한 세대가 부족해 이전 추정 금액을 확정할 수 없습니다.",
  RECOVERY_PARTIAL: "가격을 확인한 세대가 95%에 못 미치고 중복 가능 신고에 따라 가격도 달라져 이전 추정 금액을 확정할 수 없습니다.",

  LOW_TRADES: "이 달은 거래가 적어 계산하지 않았어요.",
  "95_OR_ID": "귀속이 확인된 거래로는 가격 확인 세대가 95%에 미달해요.",
  AMBIGUOUS_PRICE: "미확인 신고의 귀속에 따라 금액이 달라져요.",
  STOCK_VARIANT: "가능한 면적군별 세대 구성에서 금액이 달라져요.",
  H4_ALL_ALLOCATIONS: "임대 세대의 가능한 배분 전체에서 95%를 확인할 수 없어요.",
  STOCK_CHANGE_OR_DATE: "이 날짜에 적용할 면적군별 세대 구성이 확인되지 않았어요.",
  NOT_PUBLISHED: "이 기준일의 확인된 공표 금액이 없어요.",
};
