"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import "./LimitedBetaNotice.css";

const dismissal = "koaptix-beta-dismissed";

export function LimitedBetaNotice() {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    try { setClosed(sessionStorage.getItem(dismissal) === "1"); } catch {}
  }, []);

  function dismiss() {
    setClosed(true);
    try { sessionStorage.setItem(dismissal, "1"); } catch {}
  }

  if (closed) return null;
  return (
    <aside aria-label="시범 운영 범위" data-testid="limited-beta-notice"
      className="ko-scope border-b border-[var(--ko-border)] bg-surface text-caption text-muted sm:[font-family:system-ui,sans-serif]">
      <span>공식 순위 기준 · 분양 세대의 95% 이상 가격 확인</span>
      <Link href="/beta#beta-scope" prefetch={false} aria-label="자료 범위와 한계">자료 범위</Link>
      <button type="button" aria-label="시범 운영 안내 닫기" onClick={dismiss}>닫기</button>
    </aside>
  );
}
