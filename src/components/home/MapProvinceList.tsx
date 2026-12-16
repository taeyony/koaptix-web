import Link from "next/link";
import { formatMarketCapKrw } from "../../lib/formatters";
import { getDistrictRankingHref } from "../../lib/koaptix/districtRankingHref";
import { SPECIAL_CITY, REGION_DIRECTORY } from "../../lib/koaptix/jeonnamGwangju";
import { unclassifiedMapNote, type MapDirectory } from "../../lib/koaptix/mapPresentation";

export function MapProvinceList({ directory }: { directory: MapDirectory }) {
  const { entries, universeCode, unclassifiedCount, complexCount, sejongComplexes } = directory;
  const national = universeCode === "KOREA_ALL";
  const sejong = national ? entries.find(entry => entry.name === "세종") : null;
  const sejongHref = sejong && getDistrictRankingHref(sejong.name, universeCode);
  const classified = entries.reduce((count, entry) => count + entry.count, 0);
  return (
    <section aria-label="지도 표본 지역 목록" data-testid="map-province-list"
      className="shrink-0 rounded-xl border border-[var(--ko-border)] bg-surface px-3 text-sm text-ink">
      <div className="flex flex-wrap items-center gap-x-5">
        <Link href="/regions/dong" prefetch={false} className="inline-flex min-h-11 items-center font-semibold text-accent">동 순위 보기 ↗</Link>
        <details name="map-lists" className="min-w-0 open:w-full">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            {national ? "시도별" : "지역별"} 목록 · 표본 {complexCount.toLocaleString("ko-KR")}곳 중 {classified.toLocaleString("ko-KR")}곳
          </summary>
          <p className="pb-2 text-xs text-muted">
            {directory.snapshotDate} 기준 · 지도에 원이 없어도 표본의 추정 시총에 포함돼요. 지역 이름을 누르면 해당 지역 전체 랭킹을 열어요.
          </p>
          <ul className="grid max-h-[min(35dvh,270px)] gap-x-6 overflow-y-auto overscroll-contain sm:grid-cols-2 lg:grid-cols-3">
            {entries.map(entry => {
              const href = entry.name === SPECIAL_CITY ? REGION_DIRECTORY : getDistrictRankingHref(entry.name, universeCode);
              return <li key={entry.name} className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 border-t border-[var(--ko-border)]">
                {href ? <Link className="ko-text-link inline-flex min-h-11 items-center font-semibold" href={href} prefetch={false}>
                  {entry.name} ↗
                </Link> : <span>{entry.name}</span>}
                <span className="tabular-nums">{entry.count}곳 · <strong>{formatMarketCapKrw(entry.totalMarketCap)}</strong></span>
              </li>;
            })}
          </ul>
        </details>
        {sejong && sejongComplexes.length ? <details name="map-lists" className="min-w-0 open:w-full" data-testid="map-sejong">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold tabular-nums">
            세종 {sejong.count}곳 · {formatMarketCapKrw(sejong.totalMarketCap)} · 단지 목록
          </summary>
          <p className="pb-2 text-xs text-muted">전국 표본에 포함된 세종 단지별 추정 시가총액이에요. <span className="sm:hidden">목록을 내려 나머지 단지도 확인하세요.</span></p>
          <ul className="grid max-h-[min(35dvh,264px)] gap-x-6 overflow-y-auto overscroll-contain sm:grid-cols-2 lg:grid-cols-3">
            {sejongComplexes.map(complex => <li key={complex.id}>
              <Link href={`/complex/${complex.id}`} prefetch={false}
                className="flex min-h-11 items-center justify-between gap-3 border-t border-[var(--ko-border)] py-2">
                <span className="ko-text-link break-words">{complex.name} ↗</span>
                <strong className="shrink-0 tabular-nums">{formatMarketCapKrw(complex.marketCapKrw)}</strong>
              </Link>
            </li>)}
          </ul>
          {sejongHref ? <Link href={sejongHref} prefetch={false} className="ko-text-link inline-flex min-h-11 items-center">세종 전체 랭킹 ↗</Link> : null}
        </details> : sejong && sejongHref ? <Link className="ko-text-link inline-flex min-h-11 items-center font-semibold tabular-nums" prefetch={false}
          href={sejongHref} data-testid="map-sejong">
          세종 {sejong.count}곳 · {formatMarketCapKrw(sejong.totalMarketCap)} · 세종 전체 랭킹 ↗
        </Link> : null}
        {unclassifiedCount ? <p className="py-2 text-xs leading-relaxed text-muted">{unclassifiedMapNote(unclassifiedCount)}</p> : null}
      </div>
    </section>
  );
}
