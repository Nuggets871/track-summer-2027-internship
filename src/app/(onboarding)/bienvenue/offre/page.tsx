import { OfferStep } from "@/components/onboarding/offer-step";
import { loadJourney } from "../journey";

/** Step 3: a real offer, read and scored against the profile. */
export default async function OfferStepPage() {
  const { tabs, label } = await loadJourney("offer");
  return <OfferStep tabs={tabs} label={label} />;
}
