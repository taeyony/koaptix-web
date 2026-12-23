"use client";
import { enabled, koreanDay, measure, measurementDate, type Action } from "./model";

const STATE = "koaptix_visit_summary_1";
const OFF = "koaptix_visits_off";
let stopped = false;

export function preference() {
  if (!enabled || koreanDay(Date.now()) < koreanDay(Date.parse(measurementDate))) return "inactive";
  try {
    if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl)
      return "browser";
    if (stopped || localStorage.getItem(OFF) === "1") return "off";
    return "on";
  } catch { return "unavailable"; }
}

export function setExcluded(exclude: boolean) {
  stopped = exclude;
  try {
    if (exclude) {
      localStorage.setItem(OFF, "1");
      localStorage.removeItem(STATE);
    } else localStorage.removeItem(OFF);
    stopped = false;
    return preference();
  } catch {
    stopped = true;
    return "unavailable";
  }
}

export function recordVisit(action: Action) {
  if (!enabled || preference() !== "on") return;
  const day = koreanDay(Date.now());
  const update = () => {
    try {
      if (preference() !== "on") return;
      const { events, next } = measure(localStorage.getItem(STATE), day, action);
      if (!events.length) return;
      // Commit before sending. Never maintain a retry queue or send a raw action.
      localStorage.setItem(STATE, next);
      if (preference() !== "on") return;
      void fetch("/api/visit", {
        method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
        mode: "same-origin", redirect: "error", cache: "no-store", keepalive: true,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(events),
      }).catch(() => undefined);
    } catch { /* Statistics must not interfere with saving a home. */ }
  };
  try {
    if (navigator.locks) void navigator.locks.request(STATE, update).catch(() => undefined);
    else update();
  } catch { /* Storage or browser policy unavailable. */ }
}
