"use client";

import { useLayoutEffect, useRef, useState } from "react";

const STORAGE = "koaptix:release-visit:v1";
const COLLECT = "koaptix:save-release-fields";
type Fields = Record<string, unknown>;
type Anchor = { id: string; top: number };
type Visit = {
  url: string; at: number; x: number; y: number; anchor: Anchor | null;
  panels: Record<string, number>; fields: Fields; openDetails: string[];
};
let visit: Visit | null | undefined;
const address = () => location.pathname + location.search + location.hash;
const panels = () => Array.from(document.querySelectorAll<HTMLElement>("[data-release-scroll]"));

function detailsKey(el: HTMLDetailsElement) {
  const label = el.querySelector(":scope > summary")?.textContent?.trim();
  return el.id || (label ? (el.closest("section[id],article[id]")?.id ?? "") + "/" + label : "");
}

function anchorAtReadingPosition(): Anchor | null {
  const line = Math.min(160, window.innerHeight / 3);
  const elements = document.elementsFromPoint(window.innerWidth / 2, line);
  for (const hit of elements) {
    const section = hit.closest<HTMLElement>("section[id],article[id],main[id]");
    if (section) return { id: section.id, top: section.getBoundingClientRect().top };
  }
  return null;
}

/** Capture only the mounted application's opted-in state, when the visitor accepts. */
export function saveReleaseVisit() {
  const fields: Fields = {};
  window.dispatchEvent(new CustomEvent(COLLECT, { detail: fields }));
  const saved: Visit = {
    url: address(), at: Date.now(), x: window.scrollX, y: window.scrollY,
    anchor: anchorAtReadingPosition(), fields, panels: {},
    openDetails: Array.from(document.querySelectorAll<HTMLDetailsElement>("details[open]"), detailsKey).filter(Boolean),
  };
  for (const el of panels()) {
    if (el.scrollTop) saved.panels[el.dataset.releaseScroll!] = el.scrollTop;
  }
  try {
    sessionStorage.setItem(STORAGE, JSON.stringify(saved));
    return true;
  } catch {
    try {
      history.replaceState({ ...history.state, [STORAGE]: saved }, "");
      return true;
    } catch { return false; }
  }
}

export function restoredVisit(): Visit | null {
  if (visit === undefined) {
    visit = null;
    let saved;
    try {
      const raw = sessionStorage.getItem(STORAGE);
      sessionStorage.removeItem(STORAGE);
      if (raw) saved = JSON.parse(raw);
    } catch { /* Storage may be disabled for this tab. */ }
    if (!saved && history.state?.[STORAGE]) {
      saved = history.state[STORAGE];
      const state = { ...history.state };
      delete state[STORAGE];
      try { history.replaceState(state, ""); } catch { /* The entry also expires. */ }
    }
    if (saved?.url === address() && Date.now() >= saved.at && Date.now() - saved.at < 10 * 60_000 &&
        Number.isFinite(saved.x) && Number.isFinite(saved.y) && Array.isArray(saved.openDetails) &&
        saved.fields && typeof saved.fields === "object" && saved.panels && typeof saved.panels === "object") visit = saved;
  }
  if (visit && visit.url !== address()) visit = null;
  return visit ?? null;
}

export function useReleaseState<T>(key: string, initial: T, accepts?: (v: unknown) => boolean) {
  const [value, setValue] = useState<T>(initial);
  const adopted = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (adopted.current === key) return;
    adopted.current = key;
    const fields = restoredVisit()?.fields;
    if (!fields || !Object.hasOwn(fields, key)) return;
    const saved = fields[key];
    if (accepts ? accepts(saved) : typeof saved === typeof initial && (typeof saved === "string" || typeof saved === "boolean")) {
      // One-time adoption of external tab state before paint keeps the first search in the saved region.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValue(saved as T);
    }
  }, [key, initial, accepts]);
  useLayoutEffect(() => {
    const collect = (event: Event) => { (event as CustomEvent<Fields>).detail[key] = value; };
    window.addEventListener(COLLECT, collect);
    return () => window.removeEventListener(COLLECT, collect);
  }, [key, value]);
  return [value, setValue] as const;
}

/** Reapply across late ranking rows, fonts and dialog content. Direct visitor input wins. */
export function restoreReadingPosition(saved: Visit) {
  let frame = 0;
  const opened = new Set(saved.openDetails);
  function align() {
    if (address() !== saved.url) { finish(); return; }
    if (opened.size) {
      for (const el of document.querySelectorAll<HTMLDetailsElement>("details:not([open])")) {
        if (opened.has(detailsKey(el))) el.open = true;
      }
    }
    const anchor = saved.anchor && document.getElementById(saved.anchor.id);
    const top = anchor && saved.anchor ? window.scrollY + anchor.getBoundingClientRect().top - saved.anchor.top : saved.y;
    if (Math.abs(window.scrollY - top) > 1 || Math.abs(window.scrollX - saved.x) > 1) {
      window.scrollTo({ left: saved.x, top, behavior: "instant" });
    }
    for (const el of panels()) {
      const y = saved.panels[el.dataset.releaseScroll!];
      if (Number.isFinite(y) && Math.abs(el.scrollTop - y) > 1) el.scrollTop = y;
    }
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(align); };
  const sizes = new ResizeObserver(schedule);
  sizes.observe(document.body);
  const content = new MutationObserver(schedule);
  content.observe(document.body, { childList: true, subtree: true });
  const inputs = ["wheel", "touchstart", "pointerdown", "keydown", "popstate", "hashchange", "pagehide"];
  function finish() {
    if (visit === saved) visit = null;
    stop();
  }
  function stop() {
    sizes.disconnect(); content.disconnect(); cancelAnimationFrame(frame);
    window.clearTimeout(timeout);
    window.removeEventListener("load", schedule);
    for (const type of inputs) window.removeEventListener(type, finish, true);
  }
  const timeout = window.setTimeout(finish, 12_000);
  for (const type of inputs) window.addEventListener(type, finish, { capture: true, passive: true });
  window.addEventListener("load", schedule);
  schedule();
  return stop;
}
