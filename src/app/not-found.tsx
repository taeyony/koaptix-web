import Link from "next/link";
import { HomeV2Search } from "../components/home/v2/HomeV2Search";
export default function NotFound() {
  return <main data-publication-paused className="mx-auto max-w-2xl px-5 py-14 text-ink"><h1 className="text-3xl font-bold">페이지를 찾을 수 없어요</h1>
    <p className="my-5">주소를 확인하거나 아래에서 아파트를 검색해 보세요.</p><HomeV2Search universeCode="KOREA_ALL" />
    <Link prefetch={false} href="/" className="mt-8 block underline">홈으로 돌아가기</Link></main>;
}
