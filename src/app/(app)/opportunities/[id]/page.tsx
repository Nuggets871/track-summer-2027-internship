import { notFound } from "next/navigation";
import { getApplicationDetail } from "@/lib/data/applications";
import { getProfile } from "@/lib/data/profile";
import { ensureApplicationPipelineStages } from "@/lib/data/pipeline-stages";
import { getApplicationTimeline } from "@/lib/data/activity";
import { isAiConfigured } from "@/lib/ai/provider";
import { safeJsonParse } from "@/lib/utils";
import { OpportunityHeader } from "@/components/opportunities/opportunity-header";
import { OpportunityOverview } from "@/components/opportunities/opportunity-overview";
import { OpportunityFit } from "@/components/opportunities/opportunity-fit";
import { OpportunityApplication } from "@/components/opportunities/opportunity-application";
import { OpportunityAiActions } from "@/components/opportunities/opportunity-ai-actions";
import { OpportunityStatusShortcut } from "@/components/opportunities/opportunity-status-shortcut";
import { OpportunityChat } from "@/components/opportunities/opportunity-chat";
import { OpportunityTimeline } from "@/components/opportunities/opportunity-timeline";
import { OpportunityDocuments } from "@/components/opportunities/opportunity-documents";
import { InterviewChecklist } from "@/components/opportunities/interview-checklist";

export default async function OpportunityDetailPage({ params }: PageProps<"/opportunities/[id]">) {
  const { id } = await params;
  const [application, profile, stages, aiConfigured, timeline] = await Promise.all([
    getApplicationDetail(id),
    getProfile(),
    ensureApplicationPipelineStages(),
    isAiConfigured(),
    getApplicationTimeline(id),
  ]);

  if (!application) notFound();

  const jobAnalysis = application.jobAnalysis
    ? {
        ...application.jobAnalysis,
        requiredSkillsList: safeJsonParse<string[]>(application.jobAnalysis.requiredSkills, []),
        requiredLanguagesList: safeJsonParse<string[]>(application.jobAnalysis.requiredLanguages, []),
        matchBreakdownList: safeJsonParse<{ key: string; label: string; value: number; weight: number; contribution: number }[]>(
          application.jobAnalysis.matchBreakdown,
          [],
        ),
        strengthsList: safeJsonParse<string[]>(application.jobAnalysis.strengths, []),
        watchoutsList: safeJsonParse<string[]>(application.jobAnalysis.watchouts, []),
        missingSkillsList: safeJsonParse<string[]>(application.jobAnalysis.missingSkills, []),
        eligibilityNotesList: safeJsonParse<string[]>(application.jobAnalysis.eligibilityNotes, []),
      }
    : null;

  const profileStale = jobAnalysis?.profileUpdatedAtSnapshot
    ? profile.updatedAt.getTime() > jobAnalysis.profileUpdatedAtSnapshot.getTime()
    : false;

  // The page answers "where does this application stand, and what is next?".
  // The work on it (tracking, fit, documents, interview) takes the wide
  // column; what accompanies it (its history, the coach, the AI tools) the
  // side one, from a wide laptop on. The next status change, when there is
  // one, is the action of the head.
  return (
    <div className="flex w-full flex-col gap-7 pb-16">
      <OpportunityHeader
        application={application}
        stages={stages}
        action={<OpportunityStatusShortcut applicationId={application.id} statusKey={application.status.key} />}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <div className="flex min-w-0 flex-col gap-6">
          <OpportunityOverview application={application} />
          <OpportunityApplication application={application} profile={profile} />
          {application.applicationType === "ADVERTISED" && (
            <OpportunityFit application={application} jobAnalysis={jobAnalysis} profileStale={profileStale} />
          )}
          <OpportunityDocuments
            applicationId={application.id}
            documents={application.documents.map((document) => ({
              id: document.id,
              name: document.name,
              category: document.category,
              fileSize: document.fileSize,
            }))}
          />
          <InterviewChecklist applicationId={application.id} initialItems={safeJsonParse(application.interviewChecklist, [])} />
        </div>
        <aside className="flex min-w-0 flex-col gap-6" aria-label="Autour de la candidature">
          <OpportunityTimeline activities={timeline} />
          <OpportunityChat applicationId={application.id} initialHistory={application.aiChatHistory} aiConfigured={aiConfigured} />
          <OpportunityAiActions
            applicationId={application.id}
            aiConfigured={aiConfigured}
            interviewPrepNotes={application.interviewPrepNotes}
            hasCv={!!profile.cvRawText}
            statusKey={application.status.key}
          />
        </aside>
      </div>
    </div>
  );
}
