import { Guide, Mail, MailPolicy } from "../../components/ServiceGuide";
import styles from "./privacy.module.css";

import { VisitChoice } from "../../components/VisitChoice";
import { measurementDate } from "../../lib/visits/model";

// Change only with the policy text, independently of ranking editions.
const currentPolicyDate = "2026-12-24";

const sections = {
  search: "검색과 접속 기록",
  email: "문의 메일",
  browser: "내 기기에 남는 정보",
  providers: "외부 서비스와 국외 처리",
  retention: "보관과 파기, 안전조치",
  contact: "권리 행사와 고충 처리",
  history: "방침 변경",
} as const;

const makeServices = (current: boolean) => [
  {
    name: "Vercel Inc.", feature: "사이트 접속",
    contact: ["privacy@vercel.com", "mailto:privacy@vercel.com"],
    location: "서버 함수는 대한민국 서울에서 실행됩니다. Vercel은 미국 및 서비스를 운영하는 다른 국가에서도 정보를 처리할 수 있습니다.",
    data: "IP, 브라우저 정보, 요청 시각, 경로와 검색 조건, 응답 상태, 실행 기록",
    when: "페이지를 열거나 검색할 때 브라우저에서 HTTPS로 요청합니다.",
    purpose: "화면 전송, 서버 실행, 오류 확인과 비정상 이용 방지",
    retention: "Pro 실행 로그는 기본 1일, Observability Plus 적용 시 30일입니다. 이 기간은 실행 로그에만 해당합니다.",
    choice: "사이트에 접속하지 않으면 요청이 전송되지 않습니다. 전송을 차단하면 페이지를 열 수 없습니다.",
    references: [
      ["개인정보 안내", "https://vercel.com/legal/privacy-notice"],
      ["실행 로그", "https://vercel.com/docs/logs/runtime"],
      ["실행 지역", "https://vercel.com/docs/regions"],
    ],
  },
  {
    name: "Supabase Pte. Ltd.", feature: "공개 자료 조회",
    contact: ["privacy@supabase.com", "mailto:privacy@supabase.com"],
    location: "데이터베이스와 백업은 대한민국 서울에 있습니다. 싱가포르 법인이 서비스를 제공하며 기술 지원이나 운영에 필요할 때 미국 법인이 참여합니다. 로그와 서비스 운영 정보는 선택한 지역 밖에서도 처리됩니다.",
    data: "단지 번호, 지역, 검색어에서 추린 문자열 등 조회 조건과 서버 요청 경로, 시각, 응답 상태",
    when: "검색하거나 순위 자료를 조회할 때 KOAPTIX 서버가 HTTPS로 조회 조건을 보냅니다.",
    purpose: "검색 결과와 단지·순위 자료 제공, 조회 오류 확인",
    retention: "Pro의 API 및 데이터베이스 로그는 7일입니다. 이 기간은 공개 자료 자체의 보관 기간과 구분됩니다.",
    choice: "검색어 전송을 원하지 않으면 검색창에 입력하지 마세요. 자료 조회를 제한하면 검색과 해당 순위 확인이 어려울 수 있습니다.",
    references: [
      ["개인정보 안내", "https://supabase.com/privacy"],
      ["처리 지역과 지원", "https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq"],
      ["서버 지역", "https://supabase.com/docs/guides/platform/regions"],
      ["기록 항목", "https://supabase.com/docs/guides/observability/log-field-reference"],
      ["로그 기간", "https://supabase.com/pricing"],
    ],
  },
  {
    name: "주식회사 카카오", feature: "지도",
    contact: ["카카오 개인정보보호 문의", "https://cs.kakao.com/requests?category=262&locale=ko&node=66240&select=combo2&service=87"],
    location: "카카오는 일부 업무를 국외 업체에 맡길 수 있다고 안내합니다. 지도 요청이 처리되는 국가는 공개 문서에서 따로 확인되지 않습니다.",
    data: current ? "지도 범위 등이 전달됩니다. 미리 준비한 좌표가 없는 지역은 위치를 찾기 위해 지역명도 보냅니다. 카카오의 일반 방침에 따르면 IP, 기기 정보, 쿠키와 방문 시각 등이 수집될 수 있습니다." : "지도 범위와 좌표 조회에 쓰이는 지역명 등이 전달됩니다. 카카오의 일반 방침에 따르면 IP, 기기 정보, 쿠키와 방문 시각 등이 수집될 수 있습니다.",
    when: "지도 화면을 열면 브라우저가 카카오 지도 도구와 지도 자료를 HTTPS로 요청합니다. 기기의 현재 위치 권한은 요청하지 않습니다.",
    purpose: "위치 검색과 지도 표시",
    retention: "카카오는 원칙적으로 수집·이용 목적을 달성하면 지체 없이 파기하며 법령 등에 따른 예외를 둡니다. 지도 요청만의 보관 일수는 공개 문서에서 확인되지 않습니다.",
    choice: "지도를 열지 않고 순위 목록을 이용할 수 있습니다. 요청을 차단하면 지도가 표시되지 않습니다.",
    references: [
      ["개인정보 처리방침", "https://www.kakao.com/policy/privacy"],
      ["자동 수집 항목", "https://privacy.kakao.com/policy?lang=ko"],
      ["지도 API 안내", "https://devtalk.kakao.com/t/sdk-api/153557"],
    ],
  },
  {
    name: "Google LLC", feature: "Gmail 문의",
    contact: ["googlekrsupport@google.com", "mailto:googlekrsupport@google.com"],
    location: "Google은 전 세계에 있는 서버에서 정보를 처리합니다. 개별 메일이 처리되는 국가는 공개 문서만으로 알 수 없습니다.",
    data: "발신 이메일과 표시 이름, 제목, 본문, 수발신 시각, 첨부파일과 답장",
    when: "메일 앱에서 직접 전송할 때 이메일로 전달되어 Gmail에서 수신됩니다. 문의 링크를 누르는 것만으로는 메일이 전송되지 않습니다.",
    purpose: "문의 접수와 회신, 후속 요청 및 분쟁 처리",
    retention: "운영팀은 처리 완료 후 1년간 보관한 뒤 휴지통에서도 영구 삭제합니다. Google은 일반적으로 시스템 삭제에 약 2개월이 걸리며 암호화된 백업에 최대 6개월간 남을 수 있다고 안내합니다.",
    choice: "메일을 보내지 않아도 사이트를 이용할 수 있습니다. 메일을 보내지 않으면 해당 문의를 접수하거나 답변할 수 없습니다.",
    references: [
      ["개인정보 안내", "https://policies.google.com/privacy?hl=ko"],
      ["국외 처리", "https://policies.google.com/privacy/frameworks?hl=ko"],
      ["Gmail 영구 삭제", "https://support.google.com/mail/answer/7401?hl=ko"],
      ["삭제와 백업", "https://policies.google.com/technologies/retention?hl=ko"],
    ],
  },
] as const;

const analytics = {
  name: "Vercel Inc. (Web Analytics)", feature: "방문 통계",
  contact: ["privacy@vercel.com", "mailto:privacy@vercel.com"],
  location: "미국과 Vercel이 서비스를 운영하는 다른 국가에서 처리될 수 있습니다. 통계 처리 국가를 하나로 확정할 수 없습니다.",
  data: "월 단위 방문 집단, 관심 단지 보유 여부와 추가·삭제, 내 아파트 지정, 이용 기간과 방문 간격의 구간, 4주 뒤 재방문 여부, 이벤트 시각",
  when: "방문하거나 저장 내용을 바꿀 때 브라우저가 KOAPTIX에 HTTPS로 보내고, 서버가 정해진 항목만 Vercel에 전달합니다.",
  purpose: "월간 이용 규모와 관심 단지 등록, 재방문 경향을 파악해 서비스를 개선합니다. 광고에 쓰지 않습니다.",
  retention: "Vercel의 방문 구분 정보는 24시간 뒤 폐기됩니다. 현재 요금제에서 통계는 12개월간 조회할 수 있습니다. 집계 자료가 서버에서 완전히 삭제되는 시점은 공개 문서에서 확인되지 않습니다.",
  choice: "이 페이지의 ‘방문 통계 끄기’를 선택해도 검색과 관심목록을 그대로 이용할 수 있습니다.",
  references: [
    ["통계 처리 방식", "https://vercel.com/docs/analytics/privacy-policy"],
    ["통계 조회 기간", "https://vercel.com/docs/analytics/limits-and-pricing"],
    ["처리 국가와 문의처", "https://vercel.com/legal/privacy-notice"],
  ],
};

function ProviderTables({current}: {current: boolean}) {
  return <>
    <p>기능에 따라 정보가 전달되는 시점과 처리 장소가 다릅니다. 아래 표에서 KOAPTIX의 이용 방식과 각 업체가 공식 문서에 안내한 범위를 확인할 수 있습니다.</p>
    <p>국외 처리에 대한 문의와 거부 요청은 <a href="#contact">KOAPTIX 개인정보 담당</a>에게 보내 주세요. 업체별 문의처는 해당 업체에 직접 문의할 때 이용할 수 있습니다.</p>
    {(current ? [...makeServices(true), analytics] : makeServices(false)).map(s => (
      <table className={styles.provider} key={s.name}>
        <caption>{s.feature}<span>{s.name}</span></caption>
        <tbody>
          <tr><th scope="row">개인정보 문의처</th><td><a href={s.contact[1]}>{s.contact[0]}</a></td></tr>
          <tr><th scope="row">처리 국가</th><td>{s.location}</td></tr>
          <tr><th scope="row">처리 항목</th><td>{s.data}</td></tr>
          <tr><th scope="row">시기와 방법</th><td>{s.when}</td></tr>
          <tr><th scope="row">목적</th><td>{s.purpose}</td></tr>
          <tr><th scope="row">보관 기간</th><td>{s.retention}</td></tr>
          <tr><th scope="row">거부 방법과 영향</th><td>{s.choice}</td></tr>
          <tr><th scope="row">공식 문서</th><td><div className={styles.sources}>{s.references.map(([label, href]) => <a key={href} href={href}>{label}</a>)}</div></td></tr>
        </tbody>
      </table>
    ))}
  </>;
}


export function PrivacyPolicy({current,summary=false}: {current: boolean;summary?:boolean}) {
  const contents = current ? { visits: "방문 통계와 거부 방법", ...sections } : sections;
  return <Guide page="privacy" date={current ? (summary ? currentPolicyDate : measurementDate) : undefined} intro="회원가입 없이 이용할 수 있습니다. 관심목록은 내 기기에 저장되고 문의 메일은 운영팀에 전달됩니다.">
    <nav className={styles.contents} aria-label="개인정보 처리방침 목차">
      {Object.entries(contents).map(([id, title]) => <a key={id} href={"#" + id}>{title}</a>)}
    </nav>
    {current && <section aria-labelledby="visits">
      <h2 id="visits" tabIndex={-1}>방문 통계와 거부 방법</h2>
      <p>관심목록을 저장한 분들이 다시 찾아오는지 알아보기 위해 Vercel Web Analytics로 통계를 냅니다. 통계는 브라우저 단위로 셉니다. 방문 통계용 쿠키나 개인별 번호는 만들지 않습니다.</p>
      <p>한국시간 하루 첫 방문에 관심 단지 보유 여부, 첫 이용 후 몇 주가 지났는지와 직전 방문 간격을 구간으로 보냅니다. 월 첫 방문, 관심 단지 추가·삭제, 내 아파트 지정, 월 첫 방문일에서 28~34일 뒤 다시 왔는지도 집계합니다.</p>
      <p>검색어, 단지 이름이나 번호, 관심목록, 보고 있는 페이지 주소, 기기 고유값은 통계에 넣지 않습니다. 접속을 처리할 때는 아래 ‘검색과 접속 기록’에 설명한 정보가 처리될 수 있습니다.</p>
      <VisitChoice />
      <p>끄면 이 브라우저에서 통계용 방문 기록을 지우고 앞으로의 전송을 멈춥니다. 이미 합산한 통계에서 개인 기록을 따로 찾아 지울 수는 없습니다. 관심 단지와 내 아파트는 유지됩니다.</p>
      <p>다른 기기나 브라우저에서는 각각 설정해 주세요. 사이트 데이터를 지우면 거부 설정도 지워집니다. 브라우저가 추적 거부(DNT) 또는 글로벌 개인정보 보호 신호(GPC)를 보내면 방문 통계를 보내지 않습니다.</p>
    </section>}
    <section aria-labelledby="search">
      <h2 id="search" tabIndex={-1}>{sections.search}</h2>
      <p>홈에서 두 글자 이상 입력하면 자동완성과 단지 조회를 위해 입력한 검색어와 선택한 지역, 검색 방식이 KOAPTIX 서버에 전달됩니다. 개인을 알아볼 수 있는 내용은 입력하지 마세요.</p>
      <p>검색 프로그램은 장애 원인을 구분하기 위해 정해진 오류 코드만 기록합니다. 검색어와 예외 원문은 이 오류 메시지에서 제외합니다. 다만 검색어가 요청 URL이나 자료 조회 조건에 포함되므로 호스팅 및 자료 조회 서비스의 요청 기록에는 남을 수 있습니다.</p>
      <p>접속 시 서비스 제공과 장애 대응, 비정상 접근 방지를 위해 IP, 요청 시각과 경로, 브라우저 정보, 응답 상태가 처리될 수 있습니다. {current ? "이 사이트에는 광고 태그를 설치하지 않았습니다. 방문 통계는 맞춤 광고나 광고 대상 선정에 사용하지 않습니다." : "이 사이트에는 광고 태그를 설치하지 않았습니다."}</p>
    </section>
    <section aria-labelledby="email">
      <h2 id="email" tabIndex={-1}>{sections.email}</h2>
      <MailPolicy />
      <p>처리 항목은 발신 이메일과 표시 이름, 제목과 본문, 수발신 시각, 첨부한 파일과 답변 기록입니다. 문의 답변과 자료 정정, 권리 요청 처리에 사용하고, 처리 후에는 후속 문의와 분쟁 시 처리 경위를 확인하기 위해 보관합니다.</p>
      <p>‘불편한 점 전달하기’는 화면 정보와 기준일을 복사하는 기능입니다. 메일 앱에서 직접 보낼 때에만 운영팀이 메일을 받습니다. 주민등록번호나 신분증, 동·호수 등은 보내지 마세요.</p>
    </section>
    <section aria-labelledby="browser">
      <h2 id="browser" tabIndex={-1}>{sections.browser}</h2>
      <dl>
        {current && <>
          <dt>방문 통계와 거부 설정</dt>
          <dd>이 브라우저에 첫 방문일과 마지막 방문일, 월별 첫 방문일과 등록·재방문 여부를 저장합니다. 월별 기록은 첫 방문일에서 35일이 지난 뒤 다음 방문 때 정리합니다. 90일 이상 방문하지 않으면 다음 방문 때 이전 통계 기록을 초기화합니다. 방문하지 않는 동안에는 기기에 남을 수 있습니다. 거부 설정은 다시 켜거나 사이트 데이터를 지울 때까지 유지됩니다.</dd>
        </>}
        <dt>관심목록과 보기 설정</dt>
        {current && summary && <dd>지난 방문과 비교하려고 이 브라우저에 홈에서 확인한 시점과 공표 기준일, 관심 단지의 공식 시가총액·전국 순위·동 순위와 지역 코드를 저장합니다. 다음 비교 때 새 기록으로 바꾸며 사이트 데이터를 지우면 삭제됩니다. 이 비교를 위해 관심목록이나 방문 시점을 서버로 보내지 않습니다.</dd>}
        <dd>브라우저에 관심 단지의 번호·이름·지역과 최근 순위, 내 아파트 지정, 최근 지역, 테마와 기사 보기 방식을 저장합니다. 설정을 바꾸거나 저장 정보를 지울 때까지 남을 수 있습니다. 내 아파트 지정을 해제한 뒤에도 관심목록에서 따로 제거할 수 있습니다.</dd>
        <dt>검색 복귀와 지도</dt>
        <dd>탭 저장소에는 최근 16건까지의 검색어·지역·검색 방식·선택 결과·스크롤 위치, {current ? "화면 복원 정보 등이 남을 수 있습니다. 지도에는 미리 준비한 지역 대표 좌표를 사용합니다. 좌표가 없는 지역은 카카오에 지역명을 보내 위치를 찾고 그 결과를 현재 탭에 임시로 저장할 수 있습니다." : "화면 복원 정보와 지도에 표시할 지역의 좌표 등이 남을 수 있습니다."} 탭을 닫으면 보통 지워지지만 세션 복원 시 다시 열릴 수 있습니다.</dd>
        <dt>직접 삭제하거나 차단하려면</dt>
        <dd>브라우저 설정에서 KOAPTIX의 사이트 데이터를 삭제하세요. 방문 기록은 별도로 지울 수 있습니다. 사이트 데이터나 쿠키 저장을 차단하면 관심목록 저장과 검색 화면 복귀 등이 제한될 수 있습니다.</dd>
      </dl>
    </section>
    <section aria-labelledby="providers">
      <h2 id="providers" tabIndex={-1}>{sections.providers}</h2>
      <ProviderTables current={current} />
    </section>
    <section aria-labelledby="retention">
      <h2 id="retention" tabIndex={-1}>{sections.retention}</h2>
      <p>사이트와의 통신은 HTTPS로 암호화합니다. 문의 메일은 담당 업무에 필요한 범위에서만 열람합니다. 보관 기간이 끝나거나 처리할 필요가 없어진 자료는 지체 없이 삭제합니다. 법령에 따라 보존해야 하는 자료는 따로 분리해 해당 기간 동안만 보관합니다.</p>
    </section>
    <section aria-labelledby="contact">
      <h2 id="contact" tabIndex={-1}>{sections.contact}</h2>
      <p><strong>개인정보 보호 및 고충 처리 부서 · KOAPTIX 개인정보 담당</strong></p>
      <Mail />
      <p>본인이나 법정대리인, 위임을 받은 대리인은 열람·정정·삭제·처리정지와 동의 철회를 요청할 수 있습니다. 대상 자료와 요청 내용을 알려 주세요. 필요한 범위에서 본인 또는 대리 권한을 확인한 뒤 관련 법령의 기한 내에 답변합니다.</p>
      <p>요청이 제한되면 사유와 이의 제기 방법을 안내합니다. 처리 결과에 대한 이의도 같은 이메일로 접수합니다. 외부 상담과 분쟁 조정은 <a href="https://privacy.kisa.or.kr/">개인정보침해신고센터</a>와 <a href="https://www.privacy.go.kr/front/reqDis/reqDisStep1.do">개인정보분쟁조정위원회</a>에서 신청할 수 있습니다.</p>
    </section>
    <section aria-labelledby="history">
      <h2 id="history" tabIndex={-1}>{sections.history}</h2>
      {current && summary && <p>관심 단지 변경 요약에 쓰는 기기 저장 내용을 추가했습니다. <a href="/privacy/visits">이전 방침 보기(방문 통계 도입 당시)</a></p>}
      {current && !summary && <p>이번 변경으로 지도 좌표를 찾고 저장하는 방법을 구체화하고 방문 통계 항목과 거부 방법을 추가했습니다. <a href="/privacy/2026-12-18">이전 방침 보기(2026년 12월 18일 시행)</a></p>}
      <p>이 방침은 상단 시행일부터 적용합니다. 방침이 바뀌면 변경 내용, 적용일과 이전 방침을 이곳에 안내합니다.</p>
    </section>
  </Guide>;
}
