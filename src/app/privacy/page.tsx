import { guideMetadata } from "../../components/ServiceGuide";
import { enabled } from "../../lib/visits/model";
import { PrivacyPolicy } from "./PrivacyPolicy";

export const metadata = guideMetadata("privacy");

export default function PrivacyPage() {
  return <PrivacyPolicy current={enabled} summary />;
}
