import { usePublicationRefreshKey } from "./PublicationAutoRefresh";
import type { Estimate } from "../../lib/koaptix/estimatedPublication.server";
import { useEffect, useState } from "react";
import type { FrequencyDisplay } from "../TradeFrequencyView";

type Result = {quote?: import("../EstimateQuote").EstimateQuote; id: string; name?: string; frequency: FrequencyDisplay | null; previousChart?: boolean; review?: string; estimate?: Estimate};
export function useSheetFrequency(id: string | null, universe: string) {
  const [loaded, setLoaded] = useState<{key: string; result: Result} | null>(null);
  const key = JSON.stringify([id, universe, usePublicationRefreshKey()]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    async function load() {
      const params = new URLSearchParams({complexId: String(id), universe});
      const response = await fetch("/api/complex-frequency?" + params, {signal: controller.signal});
      if (!response.ok) return;
      const result: Result = await response.json();
      if (result.id === id && !controller.signal.aborted) setLoaded({key, result});
    }
    void load().catch(() => {}).finally(() => window.clearTimeout(timeout));
    return () => {window.clearTimeout(timeout); controller.abort();};
  }, [id, universe, key]);
  return loaded?.key === key ? loaded.result : null;
}
