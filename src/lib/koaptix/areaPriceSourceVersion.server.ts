import "server-only";
import { createHash } from "node:crypto";
import archived from "./data/verified-complex-facts.json";
import autumn from "./data/verified-autumn-sales.json";
import history from "./data/verified-facts-history.json";
import reviewedSales from "./data/reviewed-facts-sales.json";
import localities from "./data/verified-localities.json";
import factsDirectory from "./data/verified-facts-search.json";
import { VERIFIED_SALES_AS_OF } from "./salePresentation";

let version: string | undefined;
/** A correction to an already dated release can change the last sale or its location. */
export function areaPriceSourceVersion() {
  if (version) return version;
  const hash = createHash("sha256").update("area-price-peers-v1").update(VERIFIED_SALES_AS_OF);
  for (const source of [archived, autumn, history, reviewedSales, localities, factsDirectory]) {
    hash.update(JSON.stringify(source)).update("\n");
  }
  version = hash.digest("hex");
  return version;
}
