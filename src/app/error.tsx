"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main data-publication-paused className="mx-auto max-w-2xl px-5 py-14 text-ink">
    <h1 className="text-3xl font-bold">페이지를 불러오지 못했어요</h1>
    <p role="alert" className="my-5">잠시 후 다시 시도해 주세요.</p>
    <button type="button" onClick={reset} className="mr-6 min-h-11 underline">다시 시도</button>
    <Link prefetch={false} href="/" className="underline">홈으로 돌아가기</Link>
  </main>;
}
