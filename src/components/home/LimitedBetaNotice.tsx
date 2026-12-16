"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export function LimitedBetaNotice() {
  const [closed,setClosed] = useState(false);
  useEffect(() => { try { setClosed(sessionStorage.getItem("koaptix-beta-dismissed")==="1"); } catch {} },[]);
  if (closed) return null;
  return <aside aria-label="시범 운영 범위" data-testid="limited-beta-notice" className="flex items-center justify-center gap-3 border-b border-[var(--ko-border)] bg-surface px-3 text-caption text-muted">
    <span>시범 운영 중 · <Link className="underline" href="/beta#beta-scope" prefetch={false}>제공 범위와 의견 남기기</Link></span>
    <button type="button" className="px-2 py-1" aria-label="시범 운영 안내 닫기" onClick={() => {setClosed(true);try {sessionStorage.setItem("koaptix-beta-dismissed","1");} catch {}}}>닫기</button>
  </aside>;
}
