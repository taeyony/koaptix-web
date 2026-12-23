"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { hasSavedBookmark } from "../lib/visits/bookmarkState";
import { recordVisit, preference } from "../lib/visits/browser";

export function VisitCounter() {
  const path = usePathname();
  useEffect(() => {
    // A direct visit to the opt-out page must not trigger an event.
    if (!path || path === "/privacy" || path.startsWith("/privacy/")) return;
    const visit = () => {
      if (document.visibilityState !== "visible" || preference() !== "on") return;
      try { recordVisit({ hadSaved: hasSavedBookmark() }); } catch { /* Storage blocked. */ }
    };
    visit();
    document.addEventListener("visibilitychange", visit);
    window.addEventListener("pageshow", visit);
    return () => {
      document.removeEventListener("visibilitychange", visit);
      window.removeEventListener("pageshow", visit);
    };
  }, [path]);
  return null;
}
