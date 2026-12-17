import Link from "next/link";
import { Guide, Mail, MailPolicy, guideMetadata } from "../../components/ServiceGuide";

export const metadata = guideMetadata("contact");

export default function ContactPage() {
  return <Guide page="contact" intro="단지 정보가 다르거나 이용 중 불편을 겪으셨다면 이메일로 알려 주세요.">
    <section>
      <h2>이메일 보내기</h2>
      <Mail />
      <p>이메일을 누르면 기기의 메일 앱이 열립니다. 앱에서 보내기를 눌러야 접수됩니다. 메일 앱이 열리지 않으면 위 이메일을 복사해 이용하세요.</p>
    </section>
    <section>
      <h2>자료 정정과 이용 불편</h2>
      <p>단지 이름과 시·군·구, 화면의 기준일, 어떤 항목이 어떻게 다른지 알려 주세요. 거래 내역을 비교할 때는 계약일과 해제 여부가 도움이 됩니다.</p>
      <p>화면 오류라면 사용한 기기와 오류가 생긴 순서를 적어 주세요. ‘불편한 점 전달하기’에서 복사한 문구는 필요한 부분만 메일에 붙여 넣으세요.</p>
    </section>
    <section>
      <h2>개인정보 관련 요청</h2>
      <p>KOAPTIX 개인정보 담당이 같은 메일로 열람·정정·삭제·처리정지 요청과 고충을 접수합니다. 제목에 ‘개인정보’를 적어 주시면 분류에 도움이 됩니다.</p>
      <p>동·호수나 신분증은 보내지 마세요. 화면을 첨부할 때는 본인과 다른 사람의 개인정보를 가려 주세요.</p>
      <MailPolicy />
      <p><Link href="/privacy#contact" prefetch={false}>권리 행사와 이의 제기 방법</Link></p>
    </section>
  </Guide>;
}

