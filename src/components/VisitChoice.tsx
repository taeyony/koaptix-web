"use client";

import { useEffect, useState } from "react";
import { preference, setExcluded } from "../lib/visits/browser";

const messages = {
  on: "이 브라우저의 방문 통계가 켜져 있습니다.",
  off: "이 브라우저의 방문 통계가 꺼져 있습니다.",
  inactive: "아직 방문 통계를 수집하지 않습니다.",
  browser: "브라우저의 추적 거부 설정에 따라 방문 통계를 수집하지 않습니다.",
  unavailable: "선택을 저장할 수 없어 이 화면에서는 방문 통계를 보내지 않습니다. 브라우저의 추적 거부 설정도 이용할 수 있습니다.",
};

export function VisitChoice() {
  const [choice, setChoice] = useState<keyof typeof messages | null>(null);
  useEffect(() => {
    const refresh = () => setChoice(preference());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return <div className="mt-3">
    <p role="status">{choice && messages[choice]}</p>
    {(choice === "on" || choice === "off") && <button type="button"
      className="mt-2 min-h-11 rounded-xl border border-current px-4 font-semibold"
      onClick={() => setChoice(setExcluded(choice === "on"))}>
      {choice === "on" ? "방문 통계 끄기" : "방문 통계 켜기"}
    </button>}
  </div>;
}
