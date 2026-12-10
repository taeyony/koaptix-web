"use client";

import { useSyncExternalStore } from "react";
import { homeSearchReturnHref } from "../../lib/koaptix/homeSearchVisit";

const subscribe = () => () => {};

export function FactsSearchReturn({ complexId, visitToken }: { complexId: string; visitToken?: string }) {
  const href = useSyncExternalStore(subscribe,
    () => visitToken ? homeSearchReturnHref(visitToken, complexId) : null, () => null);
  return <a href={href ?? "/"} className="ko-text-link mt-7 inline-flex min-h-11 items-center">
    {href ? "검색 결과로 돌아가기" : "단지 다시 찾기"}
  </a>;
}
