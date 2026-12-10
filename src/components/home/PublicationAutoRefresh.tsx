"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { checkSiteRelease, installedRelease } from "../../lib/koaptix/siteRelease";

const PublicationKey = createContext("");
const CHECK_INTERVAL_MS = 5 * 60_000;
const CHECK_TIMEOUT_MS = 8_000;
const FOCUS_THROTTLE_MS = 30_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PublicationStamp = { key: string; version: number; publishedAt: number };

export function readPublicationStamp(value: unknown): PublicationStamp | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row.ok !== true || !UUID.test(String(row.generation_id ?? "")) ||
      !UUID.test(String(row.publication_event_id ?? "")) ||
      !Number.isSafeInteger(row.publication_version) || Number(row.publication_version) < 1 ||
      typeof row.published_at !== "string" || !Number.isFinite(Date.parse(row.published_at))) return null;
  return {
    key: `${row.publication_version}:${row.generation_id}:${row.publication_event_id}:${row.published_at}`,
    version: Number(row.publication_version),
    publishedAt: Date.parse(row.published_at),
  };
}

/** Read existing publication identity only. This never runs ingestion, calculation or publication. */
export function PublicationAutoRefresh({ children }: { children: ReactNode }) {
  const router = useRouter();
  const isMethodologyPage = usePathname() === "/methodology";
  const [publicationKey, setPublicationKey] = useState("");
  const selected = useRef<PublicationStamp | null>(null);
  const serverRefreshed = useRef("");

  useEffect(() => {
    if (isMethodologyPage) return;
    let stopped = false;
    let pending: AbortController | null = null;
    let lastCheck = -Infinity;

    const check = async () => {
      if (stopped || document.visibilityState === "hidden" || pending || Date.now() - lastCheck < FOCUS_THROTTLE_MS) return;
      lastCheck = Date.now();
      const controller = new AbortController();
      pending = controller;
      const timeout = window.setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
      try {
        const response = await fetch("/api/currentness?summary=1", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const next = readPublicationStamp(await response.json());
        if (stopped || controller.signal.aborted || !next || next.key === serverRefreshed.current) return;
        if (next.key !== selected.current?.key) {
          // A conflicting or older response must not replace the last accepted publication.
          if (selected.current && (next.version <= selected.current.version || next.publishedAt < selected.current.publishedAt)) return;
          selected.current = next;
          setPublicationKey(next.key);
        }
        // A cross-build router refresh can navigate away from an editor before the visitor accepts.
        const liveRelease = await checkSiteRelease();
        if (!stopped && (!installedRelease || liveRelease === installedRelease)) {
          serverRefreshed.current = next.key;
          router.refresh();
        }
      } catch {
        // Preserve the visible verified data; the next ordinary check can recover.
      } finally {
        window.clearTimeout(timeout);
        if (pending === controller) pending = null;
      }
    };

    const onVisible = () => { void check(); };
    void check();
    const interval = window.setInterval(onVisible, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      stopped = true;
      pending?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [router, isMethodologyPage]);

  return <PublicationKey.Provider value={publicationKey}>{children}</PublicationKey.Provider>;
}

export function usePublicationRefreshKey() {
  return useContext(PublicationKey);
}
