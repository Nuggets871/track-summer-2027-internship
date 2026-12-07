import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getDocumentLanguage } from "@/lib/data/settings";
import { ApplicationStep } from "@/components/onboarding/application-step";
import { loadJourney } from "../journey";

/**
 * Step 4: the letter and the CV, written for the offer of step 3. The offer
 * comes from the address when step 3 just saved it, otherwise it is the one
 * the journey state points at.
 */
export default async function ApplicationStepPage({ searchParams }: { searchParams: Promise<{ offre?: string }> }) {
  const [{ userId, tabs, label, state }, { offre }, language] = await Promise.all([loadJourney("application"), searchParams, getDocumentLanguage()]);
  const applicationId = offre || state.applicationId;
  const application = applicationId
    ? await prisma.application.findFirst({
        where: { id: applicationId, userId, deletedAt: null },
        select: { id: true, title: true, company: { select: { name: true } }, coverLetter: { select: { id: true } }, generatedCv: { select: { id: true } } },
      })
    : null;
  if (!application) redirect("/bienvenue/offre");

  return (
    <ApplicationStep
      tabs={tabs}
      label={label}
      applicationId={application.id}
      company={application.company.name}
      title={application.title}
      aiReady={state.steps.ai.done}
      alreadyReady={Boolean(application.coverLetter && application.generatedCv)}
      language={language}
    />
  );
}
