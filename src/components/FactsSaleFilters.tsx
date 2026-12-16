"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

export function FactsSaleScopeField() {
  const query = useSearchParams();
  return query.get("peerScope") === "other" ? <input type="hidden" name="peerScope" value="other" /> : null;
}

export function FactsSalePages({ id, page, last, area, homeVisit }: {
  id: string; page: number; last: number; area: string; homeVisit?: string;
}) {
  const current = useSearchParams();
  function salesPageHref(target: number) {
    const query = new URLSearchParams();
    if (current.get("salesEdition") === "archive") query.set("salesEdition", "archive");
    if (area) query.set("area", area);
    if (target > 1) query.set("page", String(target));
    if (homeVisit) query.set("homeVisit", homeVisit);
    const band = current.get("peerArea");
    if (band && /^\d{1,4}$/.test(band)) query.set("peerArea", band);
    if (current.get("peerScope") === "other") query.set("peerScope", "other");
    return `/complex/${id}/facts${query.size ? "?" + query : ""}#sales-list`;
  }
  return <nav aria-label="실거래 페이지" className="my-4 flex items-center justify-between">
    {page > 1 ? <Link prefetch={false} href={salesPageHref(page - 1)}>이전 거래 페이지</Link> : <span />}
    <span>{page} / {last}</span>
    {page < last ? <Link prefetch={false} href={salesPageHref(page + 1)}>다음 거래 페이지</Link> : <span />}
  </nav>;
}
