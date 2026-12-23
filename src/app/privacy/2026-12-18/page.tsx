import { PrivacyPolicy } from "../PrivacyPolicy";
export const metadata = {
  title: "개인정보 처리방침 (2026.12.18) | KOAPTIX",
  robots: { index: false, follow: false },
};

export default function PreviousPrivacyPage() {
  return <PrivacyPolicy current={false} />;
}
