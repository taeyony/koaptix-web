import Link from "next/link";
import { Guide, guideMetadata } from "../../components/ServiceGuide";

export const metadata = guideMetadata("terms");

export default function TermsPage() {
  return <Guide page="terms" intro="KOAPTIX 운영팀이 제공하는 아파트 단지 정보의 이용 조건과 정정 절차를 안내합니다.">
    <section>
      <h2>제1조 서비스와 이용 범위</h2>
      <p>회원가입 없이 단지를 검색하고 시가총액, 순위, 실거래 자료와 기사를 볼 수 있습니다. 관심목록과 보기 설정은 이용 중인 브라우저에 저장됩니다.</p>
    </section>
    <section>
      <h2>제2조 자료의 성격과 한계</h2>
      <p>시가총액과 지수는 공개 자료에 기반한 추정치입니다. 개별 주택의 감정평가나 투자 판단을 대신할 수 없습니다. 가격을 확인하지 못한 세대의 가치가 0원이라는 뜻도 아닙니다.</p>
      <p>계약일·신고일·공표 기준일은 다를 수 있습니다. 거래 해제, 정정 신고와 원천 제공 시점에 따라 수치와 순위가 달라질 수 있습니다.</p>
    </section>
    <section>
      <h2>제3조 자료 이용과 출처</h2>
      <p>자료를 인용할 때는 출처와 기준일을 밝히고 공식 순위와 추정 목록을 구분해 주세요. 원자료와 지도에는 각 제공기관의 이용 조건이 적용됩니다.</p>
      <p>서비스 운영을 방해하거나 다른 사람의 개인정보를 추적하는 용도로 이용해서는 안 됩니다.</p>
    </section>
    <section>
      <h2>제4조 정정과 서비스 변경</h2>
      <p>오류를 발견하면 <Link href="/contact" prefetch={false}>문의하기</Link>를 통해 알려 주세요. 운영팀은 원천과 계산 과정을 대조하고 오류를 확인하면 정정합니다. 점검이나 원자료 공급 변경으로 일부 기능이 중단될 수 있습니다.</p>
    </section>
    <section>
      <h2>제5조 개인정보와 책임</h2>
      <p>개인정보의 처리와 권리 행사는 <Link href="/privacy" prefetch={false}>개인정보 처리방침</Link>에서 확인할 수 있습니다. 이 약관은 관련 법령에 따른 이용자의 권리나 운영자의 책임을 제한하지 않습니다.</p>
    </section>
    <section>
      <h2>제6조 약관 변경</h2>
      <p>약관을 바꾸면 변경 내용과 적용일을 시행 전에 이 페이지에 알리고 이전 약관을 확인할 수 있도록 합니다.</p>
    </section>
  </Guide>;
}

