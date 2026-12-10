"use client";

import { useState } from "react";
import { buildBetaFeedback } from "../../lib/koaptix/limitedBeta";

export function BetaFeedback() {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  async function prepare() {
    const dates = Array.from(document.querySelectorAll("time[datetime], [data-beta-snapshot-date]"))
      .map(node => node.getAttribute("datetime") ?? node.getAttribute("data-beta-snapshot-date") ?? "");
    const next = buildBetaFeedback(window.location.href, dates);
    setText(next); setCopied(false);
    try { await navigator.clipboard.writeText(next); setCopied(true); } catch { /* Editable manual-copy fallback. */ }
  }
  return <details className="text-caption normal-case">
    <summary className="cursor-pointer py-2 font-semibold">불편한 점 전달하기</summary>
    <p className="my-2 leading-copy">화면과 기준일을 복사해 불편했던 점과 함께 개발팀에 직접 전달해 주세요. 자동으로 전송되지 않습니다.</p>
    <button type="button" onClick={() => void prepare()} className="ko-text-link min-h-11 py-2">화면·기준일 복사</button>
    {text ? <>
      <label className="sr-only" htmlFor="beta-feedback-text">피드백 내용</label>
      <textarea id="beta-feedback-text" value={text} onChange={event => setText(event.target.value)} rows={5}
        className="mt-2 block w-full rounded-lg border border-[var(--ko-border)] bg-surface p-3 text-ink" />
      <p role="status" className="mt-2">{copied ? "복사했어요. 불편했던 점을 덧붙여 전달해 주세요." : "복사가 제한되어 있어요. 위 내용을 선택해 직접 복사해 주세요."}</p>
    </> : null}
  </details>;
}
