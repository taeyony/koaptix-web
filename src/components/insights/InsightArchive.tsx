"use client";

import { useSyncExternalStore, type ReactNode } from "react";

type View = "cards" | "list";
const preference = "koaptix-insights-view";
let unsavedView: View | null = null;

function readView(): View {
  if (unsavedView) return unsavedView;
  try {
    return window.localStorage.getItem(preference) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

function subscribe(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === preference || event.key === null) notify();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(preference, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(preference, notify);
  };
}

function chooseView(view: View) {
  try {
    window.localStorage.setItem(preference, view);
    unsavedView = null;
  } catch {
    unsavedView = view;
  }
  window.dispatchEvent(new Event(preference));
}

const defaultView = (): View => "cards";

export function InsightArchive({ count, children }: { count: number; children: ReactNode }) {
  const view = useSyncExternalStore(subscribe, readView, defaultView);
  return (
    <section className="oy-archive" data-view={view} aria-labelledby="insights-archive-heading">
      <div className="oy-archive-tools">
        <h2 id="insights-archive-heading">전체 글 <span>{count}편</span></h2>
        <div className="oy-view-switch" role="group" aria-label="콘텐츠 보기 방식">
          <button type="button" aria-pressed={view === "cards"} aria-controls="insights-items" onClick={() => chooseView("cards")}>카드형</button>
          <button type="button" aria-pressed={view === "list"} aria-controls="insights-items" onClick={() => chooseView("list")}>목록형</button>
        </div>
      </div>
      <div className="oy-cards" id="insights-items">{children}</div>
    </section>
  );
}
