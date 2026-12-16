import { CvStep } from "@/components/onboarding/cv-step";
import { loadJourney } from "../journey";

/** Step 1: the CV, read on the spot and checked in a few lines. */
export default async function CvStepPage() {
  const { tabs, label } = await loadJourney("cv");
  return <CvStep tabs={tabs} label={label} />;
}
