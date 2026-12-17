"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { PublishedMapSummary } from "../../../lib/koaptix/mapPresentation";
import { CapitalMapV2 } from "./CapitalMapV2";
import { HomeV2IndexPanel } from "./HomeV2IndexPanel";

/** Share the existing map response with the index summary; no second data request. */
export function HomeV2MarketOverview({ universeCode, universeLabel, universeUnavailable, children }: {
  universeCode: string; universeLabel: string; universeUnavailable: boolean;
  children?: ReactNode;
}) {
  const [state, setState] = useState<{ summary: PublishedMapSummary | null; status: "loading" | "ready" | "error" }>({ summary: null, status: "loading" });
  const receiveSummary = useCallback((summary: PublishedMapSummary | null) => {
    setState({ summary, status: summary ? "ready" : "error" });
  }, []);
  return <>
    <CapitalMapV2 universeCode={universeCode} universeLabel={universeLabel} universeUnavailable={universeUnavailable} onSummary={receiveSummary} />
    {children}
    <HomeV2IndexPanel universeCode={universeCode} summary={state.summary} summaryStatus={universeUnavailable ? "unavailable" : state.status} />
  </>;
}
