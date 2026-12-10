"use client";
import { useEffect } from "react";

export function InsightEvents({ article }: { article?: string }) {
  useEffect(() => {
    function emit(action: string, slug: string) {
      window.dispatchEvent(new CustomEvent("koaptix:insight", {detail:{ action, slug }}));
    }
    if (article) emit("read", article);
    function click(event: MouseEvent) {
      const link = (event.target instanceof Element) && event.target.closest<HTMLElement>("[data-insight-action][data-insight-slug]");
      if (link && link.dataset.insightAction && link.dataset.insightSlug) emit(link.dataset.insightAction, link.dataset.insightSlug);
    }
    document.addEventListener("click",click);
    return () => document.removeEventListener("click",click);
  },[article]);
  return null;
}
