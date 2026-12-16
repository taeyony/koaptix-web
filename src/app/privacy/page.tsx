import Link from "next/link";
import type { Metadata } from "next";
import styles from "./privacy.module.css";

export const metadata: Metadata = {
  title: "개인정보 처리방침 | KOAPTIX",
  description: "KOAPTIX의 단지 검색, 관심목록, 지도 이용 시 처리되는 정보와 개인정보 관련 권리를 확인하세요.",
  robots: { index: false, follow: false },
};

const sections = [
  ["search", "검색과 접속 기록"],
  ["browser", "내 기기에 저장되는 정보"],
  ["providers", "외부 서비스와 국외 이전"],
  ["retention", "보관·파기와 보호조치"],
  ["contact", "내 권리와 문의"],
  ["history", "시행일과 변경 이력"],
] as const;

export default function PrivacyPage() {
  return (
    <main className={styles.policy}>
      <Link prefetch={false} className={styles.home} href="/">KOAPTIX 홈</Link>
      <header>
        <h1>개인정보 처리방침</h1>
        <p>KOAPTIX에서 아파트를 검색하거나 관심 단지를 저장할 때 어떤 정보가 어디에서 처리되는지 안내합니다.</p>
        <aside className={styles.status} aria-label="방침 상태">
          <strong>시행 전 검토본</strong>
          <p>2026년 11월 27일 작성했습니다. 운영자 연락처, 서버 기록의 보관 기간과 외부 업체의 처리 조건을 확인한 뒤 시행일을 정합니다.</p>
        </aside>
      </header>

      <nav className={styles.contents} aria-label="처리방침 목차">
        {sections.map(([id, title]) => <a key={id} href={`#${id}`}>{title}</a>)}
      </nav>

      <section aria-labelledby="search">
        <h2 id="search" tabIndex={-1}>검색과 접속 기록</h2>
        <p>공개 순위와 실거래 자료는 회원가입 없이 볼 수 있습니다. 홈에서 두 글자 이상 입력하면 자동완성을 위해 검색어와 선택한 지역이 KOAPTIX 서버로 전달됩니다. 이름이나 전화번호 등 개인정보는 검색창에 입력하지 마세요.</p>
        <p>검색 결과를 불러오는 과정에서 일부 오류가 발생하면 서버가 오류 내용과 함께 검색어 원문과 지역 코드를 로그에 출력합니다. 호스팅 서비스의 접속 기록에 IP 주소나 검색어가 담긴 요청 주소가 남는 범위와 기간은 확인 중입니다.</p>
        <p>‘불편한 점 전달하기’는 보고 있는 화면과 자료 기준일을 복사해 주는 기능입니다. 복사한 내용이나 편집한 문장이 이 기능을 통해 운영자에게 전송되지는 않습니다.</p>
      </section>

      <section aria-labelledby="browser">
        <h2 id="browser" tabIndex={-1}>내 기기에 저장되는 정보</h2>
        <dl>
          <dt>관심목록과 내 아파트</dt>
          <dd>관심 단지의 번호·이름·지역, 내 아파트로 지정한 단지와 마지막으로 본 순위 자료를 브라우저에 저장합니다. 관심목록에서 ‘제거’를 누르면 해당 단지의 저장 정보가 지워집니다. ‘내 아파트 지정 해제’는 관심목록에 담은 단지를 그대로 둡니다.</dd>
          <dt>지역과 보기 설정</dt>
          <dd>최근 선택 지역, 주간·야간 모드, 기사 목록 보기 방식을 같은 브라우저의 다음 방문에 적용합니다. 직접 바꾸거나 사이트 데이터를 삭제할 때까지 남을 수 있습니다.</dd>
          <dt>검색으로 돌아가기와 지도</dt>
          <dd>홈 검색 결과를 열면 검색어·지역·검색 방식·선택한 결과·스크롤 위치 등 복귀 정보가 방문 기록과 탭 저장소에 남습니다. 탭 저장소는 최근 16건까지 보관합니다. 새 버전으로 화면을 복원할 때의 입력·위치와 상세 지도에 표시할 지역의 좌표도 탭 단위로 저장될 수 있습니다.</dd>
        </dl>
        <p><strong>직접 지우려면</strong> 브라우저 설정의 ‘사이트 데이터’에서 KOAPTIX를 찾아 삭제하세요. 관심목록과 보기 설정도 함께 초기화됩니다. 방문 주소에 남은 검색어는 브라우저의 방문 기록에서 별도로 삭제할 수 있습니다.</p>
        <p>브라우저에서 사이트 데이터 저장을 차단할 수도 있습니다. 이 경우 관심목록 저장과 검색 화면 복귀 등 일부 기능이 제한될 수 있습니다.</p>
      </section>

      <section aria-labelledby="providers">
        <h2 id="providers" tabIndex={-1}>외부 서비스와 국외 이전</h2>
        <dl>
          <dt>Vercel · 웹 호스팅</dt>
          <dd>브라우저가 요청한 페이지와 검색 결과를 전달하고 서버 기능을 실행합니다.</dd>
          <dt>Supabase · 자료 조회</dt>
          <dd>KOAPTIX 서버가 아파트 순위와 검색 결과에 필요한 자료를 조회할 때 사용합니다.</dd>
          <dt>카카오맵 · 상세 지도</dt>
          <dd>상세 지도를 열면 지원 지역에 한해 브라우저가 카카오 지도 도구를 불러옵니다. 지도에 표시할 행정구역 이름으로 좌표를 조회합니다. 홈의 지역별 시가총액 지도는 서비스 자체 지도를 사용합니다.</dd>
        </dl>
        <p>위 목록은 서비스가 사용하는 기술을 설명합니다. 방문자 개인정보의 위탁·재위탁, 제3자 제공, 국외 보관·조회 여부와 범위는 실제 설정과 계약을 확인 중입니다. 해당하는 경우 정식 방침에 업체·업무·항목을 밝히고, 국외 이전은 근거, 이전 국가·시기·방법, 받는 자와 연락처, 이용 목적·기간 및 거부 방법·효과를 기재합니다.</p>
      </section>

      <section aria-labelledby="retention">
        <h2 id="retention" tabIndex={-1}>보관·파기와 보호조치</h2>
        <p>브라우저의 관심목록과 설정은 이용자가 직접 지울 수 있습니다. 탭 저장소는 일반적으로 탭을 닫으면 정리되지만 브라우저의 세션 복원 설정에 따라 복원될 수 있습니다.</p>
        <p>공개 사이트와의 통신은 HTTPS로 암호화됩니다. 운영 서버의 접속·오류 기록에 대해서는 실제 항목과 처리 근거, 기록별 보유 기간, 접근 권한, 로그 내보내기와 백업 보관 여부를 확인하고 있습니다.</p>
        <p>시행할 방침에는 보유 기간이 끝나거나 목적을 달성한 개인정보를 지체 없이 파기하는 절차와 방법을 명시합니다. 다른 법령이 보존을 요구하는 정보가 있으면 그 항목·근거·기간과 분리 보관 방법도 안내합니다.</p>
      </section>

      <section aria-labelledby="contact">
        <h2 id="contact" tabIndex={-1}>내 권리와 문의</h2>
        <p>이용자와 법정대리인은 개인정보의 열람, 정정·삭제, 처리정지를 요청할 수 있습니다. 동의를 근거로 처리하는 정보는 동의를 철회할 수 있습니다. 운영자는 요청에 필요한 범위에서 본인 또는 대리 권한을 확인하고 법정 기한에 따라 결과를 알립니다. 제한하거나 거절하는 경우에는 사유와 이의제기 방법을 안내합니다.</p>
        <div className={styles.contact}>
          <h3>운영자 문의 창구 준비 중</h3>
          <p>개인정보 보호책임자와 업무용 연락처는 아직 확정되지 않았습니다. 운영자가 실제로 수신하고 답장할 수 있는지 확인한 뒤 이곳에 안내합니다. 이 검토 화면에서는 개인정보 문의를 접수하지 않습니다.</p>
        </div>
        <p>외부 기관의 상담이나 분쟁조정을 이용할 수 있습니다.</p>
        <ul>
          <li><a href="https://privacy.kisa.or.kr/">한국인터넷진흥원 개인정보침해신고센터</a> · 국번 없이 118</li>
          <li><a href="https://www.privacy.go.kr/front/reqDis/reqDisStep1.do">개인정보분쟁조정위원회</a> · 1833-6972</li>
        </ul>
      </section>

      <section aria-labelledby="history">
        <h2 id="history" tabIndex={-1}>시행일과 변경 이력</h2>
        <p>초안 작성일은 <time dateTime="2026-11-27">2026년 11월 27일</time>이며 시행일은 미정입니다. 정식 시행 후 방침을 변경하면 변경한 내용과 적용일, 이전 방침을 이곳에서 확인할 수 있도록 안내합니다.</p>
      </section>
    </main>
  );
}
