"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useBookmarks } from "../../../hooks/useBookmarks";
import { restoredVisit } from "../../../hooks/useReleaseState";
import { ThemeToggle } from "../ThemeToggle";
import { complexDirectoryHref, publishedDirectoryHref } from "../../../lib/koaptix/regionComplexDirectory";

const primarySections = [
  { id: "capital-map", label: "지역" },
  { id: "home-search", label: "검색" },
];

const moreSections = [
  { id: "index", label: "시장 지수" },
  { id: "insights", label: "순위 변화 요약" },
  { id: "watchlist", label: "관심목록" },
];

export function HomeV2Navigation() {
  const pathname = usePathname();
  const universeCode = useSearchParams()?.get("universe") || "KOREA_ALL";
  const home = universeCode === "KOREA_ALL" ? "/" : "/?" + new URLSearchParams({universe:universeCode});
  const [active, setActive] = useState("");
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const { bookmarks, isLoaded, primaryComplexId } = useBookmarks();
  const personalSections = primaryComplexId ? [{ id: "my-apartment", label: "내 아파트" }, ...moreSections] : moreSections;
  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main.home-v2");
    let stopPending = () => {};
    const updateOffset = () => main?.style.setProperty("--ko-anchor-offset", `${Math.ceil((navRef.current?.getBoundingClientRect().height ?? 80) + 16)}px`);
    const headerObserver = new ResizeObserver(updateOffset);
    if (navRef.current) headerObserver.observe(navRef.current);
    updateOffset();
    const sync = (event?: Event) => {
      stopPending();
      const id = window.location.hash.slice(1);
      setActive(id);
      if (!event && restoredVisit()) return;
      if (!(id === "my-apartment" || [...primarySections, ...moreSections].some(section => section.id === id)) || !main) return;
      const target = document.getElementById(id);
      if (!target) return;
      let frame = 0;
      const align = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => { updateOffset(); target.scrollIntoView({ block: "start", behavior: "instant" }); });
      };
      const observer = new ResizeObserver(align);
      // The board, map and summary load independently above these anchors.
      // Follow their layout changes only until loading settles or the user acts.
      observer.observe(main);
      main.querySelectorAll("section, header").forEach(element => observer.observe(element));
      const stop = () => {
        observer.disconnect(); cancelAnimationFrame(frame); window.clearTimeout(timeout);
        window.removeEventListener("wheel", stop); window.removeEventListener("touchstart", stop);
        window.removeEventListener("keydown", stop); window.removeEventListener("pointerdown", pointerStop);
      };
      const pointerStop = (event: PointerEvent) => { if (!navRef.current?.contains(event.target as Node)) stop(); };
      const timeout = window.setTimeout(stop, 16_000);
      stopPending = stop;
      window.addEventListener("wheel", stop, { passive: true }); window.addEventListener("touchstart", stop, { passive: true });
      window.addEventListener("keydown", stop); window.addEventListener("pointerdown", pointerStop);
      target.focus({ preventScroll: true }); align();
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => { stopPending(); headerObserver.disconnect(); window.removeEventListener("hashchange", sync); window.removeEventListener("popstate", sync); };
  }, [pathname, universeCode, primaryComplexId]);

  function sectionLink({ id, label }: { id: string; label: string }) {
    return (
      <a key={id} href={pathname === "/" ? `#${id}` : `${home}#${id}`} aria-current={active === id ? "location" : undefined}
        onClick={event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          if (menuRef.current) menuRef.current.open = false;
          if (pathname === "/" && window.location.hash === `#${id}`) {
            event.preventDefault();
            window.dispatchEvent(new HashChangeEvent("hashchange"));
          }
        }}>
        {label}{id === "watchlist" && isLoaded && bookmarks.length ? ` ${bookmarks.length}` : ""}
      </a>
    );
  }

  return (
    <nav ref={navRef} aria-label="주요 메뉴" className="home-v3 ko-home-navigation v3-nav">
      <div className="v3-shell v3-nav-inner">
        <Link href="/" prefetch={false} className="v3-wordmark" aria-label="KOAPTIX 홈">
          <span className="v3-brand-mark" aria-hidden="true">K</span>KOAPTIX
        </Link>
        <div className="v3-nav-links" style={{fontFamily:"system-ui, sans-serif"}}>
          <Link prefetch={false} href={universeCode === "KOREA_ALL" ? "/ranking" : publishedDirectoryHref({universe:universeCode})}>랭킹</Link>
          {sectionLink(primarySections[0])}
          {sectionLink(primarySections[1])}
          <Link href="/insights" prefetch={false}>인사이트</Link>
          <details ref={menuRef} className="v3-nav-more"
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={event => {
              if (event.key === "Escape" && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}>
            <summary>더보기 <span aria-hidden="true"><svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3 6 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span></summary>
            <div className="v3-more-list">
              <Link href={`/map?universe=${encodeURIComponent(universeCode)}`} prefetch={false}>상세 지도</Link>
              <Link href={complexDirectoryHref({universe:universeCode,order:"amount"})} prefetch={false}>전체 단지</Link>
              {personalSections.map(sectionLink)}
              <Link href="/play" prefetch={false}>전국 TOP 5</Link>
              <Link href="/methodology" prefetch={false}>산정 방법</Link>
            </div>
          </details>
        </div>
        <div className="v3-theme"><ThemeToggle /></div>
      </div>
    </nav>
  );
}
