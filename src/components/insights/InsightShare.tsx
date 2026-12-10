"use client";

import { useEffect, useRef, useState } from "react";

export function InsightShare({ title, url }: { title: string; url: string }) {
  const [state, setState] = useState<"ready" | "pending" | "copied" | "manual">("ready");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state === "manual") {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    }
  }, [state]);

  async function share() {
    setState("pending");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        setState("ready");
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          setState("ready");
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("manual");
    }
  }

  return (
    <div className="oy-share">
      <button type="button" aria-label={title + " 공유하기"} disabled={state === "pending"} onClick={share}>
        {state === "copied" ? "링크 복사됨" : "공유하기"}
      </button>
      <span className="sr-only" role="status">{state === "copied" ? "글 링크를 복사했어요." : ""}</span>
      {state === "manual" && (
        <label className="oy-share-manual">
          링크를 직접 복사하세요
          <input ref={input} type="text" readOnly value={url} aria-label="공유할 글 주소" onFocus={event => event.currentTarget.select()}/>
        </label>
      )}
    </div>
  );
}
