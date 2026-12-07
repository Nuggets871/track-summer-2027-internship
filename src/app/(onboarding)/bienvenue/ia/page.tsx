import { AiStep } from "@/components/onboarding/ai-step";
import { getAiKeyStatus } from "@/lib/actions/ai-settings";
import { loadJourney } from "../journey";

/** Step 2: wake Plume up with the student's own key, tested before it is saved. */
export default async function AiStepPage() {
  const [{ tabs, label, firstName }, status] = await Promise.all([loadJourney("ai"), getAiKeyStatus()]);
  return <AiStep tabs={tabs} label={label} firstName={firstName} configured={status.configured} savedProvider={status.provider} />;
}
