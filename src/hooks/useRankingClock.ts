"use client";
import { useSyncExternalStore } from "react";

// ISR pages can be opened on another KST day. Make the first render independent
// of the build clock. Recheck at midnight and when a suspended tab comes back.
const day = 86_400_000;
const offset = 9 * 3_600_000;
const dayStart = () => Math.floor((Date.now() + offset) / day) * day - offset;
const initial = () => 0;
const listeners = new Set<() => void>();
let timer: number | undefined;
function check() {
  window.clearTimeout(timer);
  timer = window.setTimeout(check, Math.max(20, dayStart() + day - Date.now() + 10));
  listeners.forEach(notify => notify());
}
function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    check();
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    }
  };
}
export function useRankingClock() {
  return useSyncExternalStore(subscribe, dayStart, initial);
}
