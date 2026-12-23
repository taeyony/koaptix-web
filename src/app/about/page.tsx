import Link from "next/link";
import { Guide, guideMetadata } from "../../components/ServiceGuide";

export const metadata = guideMetadata("about");

export default function AboutPage() {
  return <Guide page="about" intro="전국 아파트 단지의 규모와 거래 가격을 함께 살펴볼 수 있도록 공개 자료를 정리합니다.">
    <section>
      <h2>한 단지의 가치를 어떻게 계산하나요?</h2>
      <p>국토교통부의 아파트 매매 실거래 자료와 면적별 세대 자료를 대조합니다. 면적별로 추정한 한 채의 가격에 해당 세대수를 곱하고 합산한 값이 단지의 추정 시가총액입니다.</p>
      <p>계약일과 신고일에는 차이가 있습니다. 같은 단지의 숫자도 신고 정정이나 계약 해제에 따라 달라질 수 있으니 화면에 표시된 기준일을 함께 확인하세요.</p>
    </section>
    <section>
      <h2>어떤 단지가 공식 순위에 드나요?</h2>
      <p style={{ fontFamily: "system-ui, sans-serif" }}>임대 세대를 제외한 분양 세대의 95% 이상에서 면적별 대표가격을 확인하고, 거래와 세대 구성 검사도 통과한 단지가 공식 순위에 듭니다. 별도 추정과 조사 추정은 공식 순위와 합계에서 제외합니다.</p>
      <p>동·지구에서 가격을 계산하지 못한 단지나 경계가 불분명한 단지가 선두를 바꿀 수 있으면 1위 판정을 보류합니다. <Link href="/methodology" prefetch={false}>산정 방법 살펴보기</Link></p>
    </section>
    <section>
      <h2>시범 지수는 어떻게 읽나요?</h2>
      <p>비교할 수 있는 단지의 가격 변화를 이어서 계산합니다. 과거 구간에 현재의 단지 자료를 적용하므로 당시 모든 아파트의 가격 변화를 대표하지 않습니다.</p>
    </section>
    <section>
      <h2>자료가 다르게 보일 때</h2>
      <p>KOAPTIX 운영팀이 단지와 기준일을 바탕으로 원자료를 대조합니다. <Link prefetch={false} href="/contact">정정 문의 방법</Link>을 확인하세요.</p>
    </section>
  </Guide>;
}

