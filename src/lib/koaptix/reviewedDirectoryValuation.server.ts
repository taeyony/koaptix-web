import "server-only";
import { createHash } from "node:crypto";
import evidence from "./data/reviewed-directory-valuations.json";
import { PREVIOUS_VALUATION_AS_OF, type VerifiedSale } from "./salePresentation";
import type { ValuationSubtotal } from "./regionComplexDirectory";

type Profile = { name: string; location: string; households: number | null; sales: readonly VerifiedSale[] };
type Entry = (typeof evidence.rows)[keyof typeof evidence.rows];
type Valuation = {
  groups: [area: string, households: number, contracts: number][];
  reference?: [date: string, amountKrw: number];
  partial?: ValuationSubtotal;
  pending: 0;
  priceReview?: "last3_avg_12m";
};
const entries: Readonly<Record<string, Entry | undefined>> = evidence.rows;

export function reviewedDirectoryValuationIds(): string[] {
  return evidence.verifiedAsOf === PREVIOUS_VALUATION_AS_OF ? Object.keys(entries) : [];
}

/** Reuse a dated reconciliation only while the identity, roster and public contract multiset still agree. */
export function getReviewedDirectoryValuation(id: string, profile: Profile): Valuation | undefined {
  const entry = Object.hasOwn(entries, id) ? entries[id] : undefined;
  if (!entry || evidence.verifiedAsOf !== PREVIOUS_VALUATION_AS_OF || profile.name !== entry.name ||
      profile.location !== entry.location || profile.households !== entry.households ||
      !Number.isSafeInteger(entry.households) || entry.households <= 0) return;

  if (profile.sales.some(([day]) => day > evidence.verifiedAsOf)) return;
  const contracts = profile.sales.filter(([day]) => day > evidence.windowStartExclusive);
  const canonical = "[" + contracts.map(sale => JSON.stringify(sale)).sort().join(",") + "]";
  if (createHash("sha256").update(canonical).digest("hex") !== entry.publicSalesSha256) return;

  const groups: Valuation["groups"] = [];
  const labels = new Set<string>();
  let households = 0, pricedHouseholds = 0, contractCount = 0, subtotal = 0;
  for (const { area, homes, sales, unitKrw } of entry.groups) {
    if (!area || labels.has(area) || !Number.isSafeInteger(homes) || homes <= 0 ||
        !Number.isSafeInteger(sales) || sales < 0) return;
    if (unitKrw !== null) {
      if (sales < 3 || !Number.isSafeInteger(unitKrw) || unitKrw <= 0) return;
      pricedHouseholds += homes;
      subtotal += homes * unitKrw;
    } else if (sales >= 3) return;
    households += homes;
    contractCount += sales;
    labels.add(area);
    groups.push([area, homes, sales]);
  }
  if (households !== entry.households || contractCount !== contracts.length ||
      !Number.isSafeInteger(subtotal) || subtotal <= 0 || subtotal !== entry.pricedSubtotalKrw) return;
  if (100 * pricedHouseholds >= 95 * households) {
    if (entry.referenceCapKrw !== subtotal) return;
    return { groups, pending: 0, priceReview: "last3_avg_12m", reference: [evidence.verifiedAsOf, subtotal] };
  }
  if (entry.referenceCapKrw !== null) return;
  const partial: ValuationSubtotal = { amountKrw: subtotal, pricedHouseholds };
  const model = "modeledArea" in entry ? entry.modeledArea : undefined;
  if (model?.asOf === evidence.verifiedAsOf) {
    const target = entry.groups.find(group => group.area === model.area);
    const anchor = entry.groups.find(group => group.area === model.anchor);
    const amountKrw = model.households * model.unitKrw;
    if (target?.unitKrw === null && target.homes === model.households && anchor?.unitKrw &&
        Number.isSafeInteger(model.unitKrw) && model.unitKrw > 0 &&
        Number.isSafeInteger(amountKrw) && subtotal + amountKrw === model.combinedSubtotalKrw &&
        pricedHouseholds + model.households <= households) {
      partial.modeled = { amountKrw, households: model.households, area: model.area, anchor: model.anchor };
    }
  }
  return { groups, pending: 0, partial };
}
