"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { checkSiteRelease, installedRelease, isPublicationPaused } from "../../lib/koaptix/siteRelease";

const PublicationKey = createContext("");
// Never use a newer selection to label data embedded in an older build.
// A validated payload can arrive before the currentness check. Remember its
// identity separately so observing it cannot trigger another data request.
const InlineEdition = createContext("");
const ObserveEdition = createContext<(key: string) => void>(() => {});
export function useObserveEdition() { return useContext(ObserveEdition); }
export function PublishedBlock({ edition, children, fallback }: {
  edition: string; children: ReactNode; fallback?: ReactNode;
}) {
  const checked = usePublicationRefreshKey();
  const observed = useContext(InlineEdition);
  const changed = [checked, observed].some(key => key && !key.startsWith(edition + ":"));
  if (!changed) return children;
  return fallback ?? <p className="py-4 text-control" role="status">
    새 순위가 공표됐어요. 이 목록은 업데이트 중입니다.{" "}
    <a className="underline" href="/ranking?view=published&rankMode=official">최신 공식 순위 보기</a>
  </p>;
}
const InitialReadPending = createContext(false);

// Give the first edition check a short head start. A slow check must not block the page.
export function useInitialReadPending() {
  return useContext(InitialReadPending);
}
const CHECK_INTERVAL_MS = 5 * 60_000;
const CHECK_TIMEOUT_MS = 8_000;
const FOCUS_THROTTLE_MS = 30_000;
const REFRESHED_STAMP = "koaptix:refreshed-publication:v1";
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

// Remember only the last refreshed public identity, never the whole API response.
// A router refresh may become a document navigation, losing all React refs.
function lastRefresh(): PublicationStamp | null {
  try {
    return readPublicationStamp(JSON.parse(sessionStorage.getItem(REFRESHED_STAMP) ?? "null"));
  } catch {
    return null;
  }
}

function rememberRefresh(row: Record<string, unknown>): boolean {
  try {
    const { generation_id, publication_event_id, publication_version, published_at } = row;
    sessionStorage.setItem(REFRESHED_STAMP, JSON.stringify({
      ok: true, generation_id, publication_event_id, publication_version, published_at,
    }));
    return true;
  } catch {
    return false;
  }
}

/** Read existing publication identity only. This never runs ingestion, calculation or publication. */
export function PublicationAutoRefresh({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isMethodologyPage = pathname === "/methodology";
  const [publicationKey, setPublicationKey] = useState("");
  const [inlineEdition, setInlineEdition] = useState("");
  const observe = useCallback((key: string) => {
    if (!/^\d+:[^:]+:[^:]+:./.test(key)) return;
    setInlineEdition(last => !last || Number(key.split(":")[0]) >= Number(last.split(":")[0]) ? key : last);
  }, []);
  const [waiting, setWaiting] = useState(true);
  const selected = useRef<PublicationStamp | null>(null);
  const serverRefreshed = useRef("");
  const lastCheck = useRef(-Infinity);

  useEffect(() => {
    if (isMethodologyPage) return;
    let stopped = false;
    let pending: AbortController | null = null;

    const grace = window.setTimeout(() => setWaiting(false), 250);
    const check = async () => {
      if (stopped || document.visibilityState === "hidden" || pending || isPublicationPaused() ||
          Date.now() - lastCheck.current < FOCUS_THROTTLE_MS) return;
      lastCheck.current = Date.now();
      const controller = new AbortController();
      pending = controller;
      const timeout = window.setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
      try {
        const response = await fetch("/api/currentness?summary=1", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const row = await response.json();
        const next = readPublicationStamp(row);
        if (stopped || controller.signal.aborted || isPublicationPaused() || !next || next.key === serverRefreshed.current) return;
        const previous = lastRefresh();
        if (previous && previous.key !== next.key &&
            (next.version <= previous.version || next.publishedAt < previous.publishedAt)) return;
        const firstInDocument = !selected.current;
        if (next.key !== selected.current?.key) {
          // A conflicting or older response must not replace the last accepted publication.
          if (selected.current && (next.version <= selected.current.version || next.publishedAt < selected.current.publishedAt)) return;
          selected.current = next;
          setPublicationKey(next.key);
        }
        if (previous?.key === next.key) {
          serverRefreshed.current = next.key;
          return;
        }
        // A cross-build router refresh can navigate away from an editor before the visitor accepts.
        const liveRelease = await checkSiteRelease();
        if (!stopped && !controller.signal.aborted && !isPublicationPaused() && (!installedRelease || liveRelease === installedRelease)) {
          // If this tab cannot persist the guard, use the first observation as a baseline.
          // A subsequent publication still refreshes the document once.
          const recorded = rememberRefresh(row);
          serverRefreshed.current = next.key;
          if (recorded || !firstInDocument) router.refresh();
        }
      } catch {
        // Preserve the visible verified data; the next ordinary check can recover.
      } finally {
        if (!stopped) setWaiting(false);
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
      if (pending) {
        pending.abort();
        lastCheck.current = -Infinity;
      }
      window.clearTimeout(grace);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [router, pathname, isMethodologyPage]);

  return <PublicationKey.Provider value={publicationKey}>
    <InitialReadPending.Provider value={!isMethodologyPage && waiting && !publicationKey}>
      <ObserveEdition.Provider value={observe}>
        <InlineEdition.Provider value={inlineEdition}>{children}</InlineEdition.Provider>
      </ObserveEdition.Provider>
    </InitialReadPending.Provider>
  </PublicationKey.Provider>;
}

export function usePublicationRefreshKey() {
  return useContext(PublicationKey);
}
