"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { restoredVisit, restoreReadingPosition, saveReleaseVisit } from "../../hooks/useReleaseState";
import { checkSiteRelease, installedRelease, isPublicationPaused, releaseChanged } from "../../lib/koaptix/siteRelease";
import styles from "./SiteUpdateNotice.module.css";

export function SiteUpdateNotice() {
  const [available, setAvailable] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const applying = useRef(false);

  useLayoutEffect(() => {
    const saved = restoredVisit();
    if (saved) return restoreReadingPosition(saved);
  }, []);

  useEffect(() => {
    if (!installedRelease) return;
    let active = true;
    const update = (event: Event) => {
      const next = (event as CustomEvent<string>).detail;
      setAvailable(next === installedRelease ? null : next);
      setMessage("");
    };
    const check = () => {
      if (isPublicationPaused()) return;
      void checkSiteRelease().then(next => {
        if (active && next) setAvailable(next === installedRelease ? null : next);
      });
    };
    window.addEventListener(releaseChanged, update);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    const interval = window.setInterval(check, 5 * 60_000);
    check();
    return () => {
      active = false;
      window.removeEventListener(releaseChanged, update);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(interval);
    };
  }, []);

  async function applyUpdate() {
    if (applying.current) return;
    applying.current = true;
    setBusy(true);
    try {
      const current = await checkSiteRelease(true);
      if (!current) { setMessage("연결을 확인한 뒤 다시 눌러 주세요."); return; }
      if (current === installedRelease) { setAvailable(null); return; }
      if (!saveReleaseVisit()) { setMessage("이 탭에 검색어와 위치를 저장할 수 없어요."); return; }
      window.location.reload();
    } finally {
      applying.current = false;
      setBusy(false);
    }
  }
  if (!available || available === dismissed) return null;
  return <aside className={styles.notice} aria-label="사이트 업데이트"
    onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
    <p role="status">{message || "새 버전이 준비됐어요."}</p>
    <div className={styles.actions}>
      <button type="button" disabled={busy} onClick={applyUpdate}>{busy ? "확인 중" : "새 버전 보기"}</button>
      <button type="button" disabled={busy} onClick={() => setDismissed(available)}>나중에</button>
    </div>
  </aside>;
}
