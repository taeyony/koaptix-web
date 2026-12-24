"use client";

import { useState } from "react";

export function ComplexShareActions({ url }: { url: string }) {
  const [state, setState] = useState<"idle" | "pending" | "copied" | "manual">("idle");
  async function send(native: boolean) {
    setState("pending");
    if (native && navigator.share) {
      try {
        await navigator.share({ title: document.title, url });
        setState("idle");
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") { setState("idle"); return; }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("manual");
    }
  }
  const style = "min-h-11 rounded-xl border border-[var(--ko-border)] bg-surface px-3 text-sm font-semibold text-accent";
  return <div className="relative flex flex-wrap gap-2" data-testid="complex-share-actions">
    <button className={style} type="button" disabled={state === "pending"} onClick={() => void send(false)}>링크 복사</button>
    <button className={style} type="button" disabled={state === "pending"} onClick={() => void send(true)}>공유하기</button>
    <span role="status" className="absolute top-full text-sm">{state === "copied" ? "링크를 복사했어요." : ""}</span>
    {state === "manual" && <div className="absolute top-full z-10 flex w-full gap-2 rounded-lg border border-[var(--ko-border)] bg-surface p-2">
      <input aria-label="직접 복사할 주소" className="min-w-0 flex-1" readOnly value={url} ref={el => el?.select()} />
      <button type="button" onClick={() => setState("idle")}>닫기</button>
    </div>}
  </div>;
}
