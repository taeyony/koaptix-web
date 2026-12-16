export type VerifiedSale = [contractDate: string, priceManwon: number, areaM2: string, floor: number | null];

export type LatestSaleDay = {
  contractDate: string;
  count: number;
  minPriceManwon: number;
  maxPriceManwon: number;
  minAreaM2: string;
  maxAreaM2: string;
  floor: number | null;
};

const numbers = new Intl.NumberFormat("ko-KR");
export const ARCHIVED_SALES_AS_OF = "2026-11-14";
export const PREVIOUS_VALUATION_AS_OF = "2026-11-14";
export const VERIFIED_SALES_AS_OF = ARCHIVED_SALES_AS_OF;
export const FACTS_SALES_PAGE_SIZE = 25;

// Older search responses only carried the contract date and used the archived sales.
export function latestSaleCaption(asOf = ARCHIVED_SALES_AS_OF) {
  return `${asOf.replaceAll("-", "/")}까지 확보한 신고 중 최근 계약`;
}

export function formatSaleAmount(manwon: number) {
  const eok = Math.floor(manwon / 10000);
  const rest = manwon % 10000;
  if (!eok) return numbers.format(rest) + "만 원";
  return numbers.format(eok) + "억" + (rest ? " " + numbers.format(rest) + "만 원" : " 원");
}

export function summarizeLatestSales(sales: readonly VerifiedSale[]): LatestSaleDay | null {
  let latest: LatestSaleDay | null = null;
  for (const [contractDate, price, area, floor] of sales) {
    if (!latest || contractDate > latest.contractDate) {
      latest = {contractDate, count: 1, minPriceManwon: price, maxPriceManwon: price, minAreaM2: area, maxAreaM2: area, floor};
    } else if (contractDate === latest.contractDate) {
      latest.count++;
      latest.minPriceManwon = Math.min(latest.minPriceManwon, price);
      latest.maxPriceManwon = Math.max(latest.maxPriceManwon, price);
      if (Number(area) < Number(latest.minAreaM2)) latest.minAreaM2 = area;
      if (Number(area) > Number(latest.maxAreaM2)) latest.maxAreaM2 = area;
      latest.floor = null;
    }
  }
  return latest;
}
