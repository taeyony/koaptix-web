"use client";

import { useEffect, useState } from "react";
import type { LatestSaleDay } from "../../lib/koaptix/salePresentation";
import { LatestVerifiedSale } from "./LatestVerifiedSale";

type Result = {confirmedOnly?: boolean; asOf?: string; complexId: string; latestSale: LatestSaleDay | null; status?: "error"};

export function LatestVerifiedSaleClient({complexId}: {complexId: string}) {
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    async function load() {
      try {
        const response = await fetch(`/api/complex-sale?complexId=${encodeURIComponent(complexId)}`, {signal: controller.signal});
        if (!response.ok) throw new Error("Sale summary unavailable");
        const payload: Result = await response.json();
        if (payload.complexId !== complexId) throw new Error("Sale summary identity mismatch");
        if (active) setResult({complexId, latestSale: payload.latestSale, asOf: payload.asOf, confirmedOnly: payload.confirmedOnly});
      } catch {
        if (active) setResult({complexId, latestSale: null, status: "error"});
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [complexId]);
  const current = result?.complexId === complexId ? result : null;
  return <LatestVerifiedSale complexId={complexId} asOf={current?.asOf} confirmedOnly={current?.confirmedOnly} sale={current?.latestSale ?? null} status={current ? current.status : "loading"} showAreaComparisonLink />;
}
