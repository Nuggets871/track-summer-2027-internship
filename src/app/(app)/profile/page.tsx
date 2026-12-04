import { getProfile } from "@/lib/data/profile";
import { profileDraft } from "@/lib/profile-draft";
import { ProfileForm } from "@/components/profile/profile-form";
import { ReferenceLetterPanel } from "@/components/profile/reference-letter-panel";
import { hasCv } from "@/lib/profile-onboarding";
import { sectionToReviewAfterCv } from "@/lib/profile-form";
import { CvEntryButton } from "@/components/profile/cv-entry-button";

export const metadata = { title: "Profil" };

/**
 * The profile page groups editable information like a candidate profile:
 * contact and introduction, background, skills, then what the person is
 * looking for.
 *
 * It is a single screen tall as the window, not a long page: the form frame
 * fills what is left under the title, and only the open part scrolls inside
 * it. Switching part therefore never moves the rest of the interface. The CV
 * import and the reference letter are secondary tools, opened from the bar
 * above the form rather than stacked before it.
 */
export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ fromCv?: string }>;
}) {
  const [profile, params] = await Promise.all([getProfile(), searchParams]);
  const draft = profileDraft(profile);

  // Set only by the import flow, not inferred from the CV date: coming back to
  // the profile later should not keep showing an import banner.
  const justImported = params.fromCv === "1";

  return (
    // h-full with a minimum: the frame takes the height left under the topbar
    // on a desktop, and on a short screen it keeps a workable height rather
    // than squeezing the form to nothing.
    <div className="flex h-full min-h-[calc(100dvh-8.5rem)] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold tracking-tight">Mon profil</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
            Ces informations servent au Match Score, aux lettres de motivation et au CV sur mesure. Rien n&apos;est publié.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CvEntryButton hasCv={hasCv(profile)} parsedAt={profile.cvParsedAt} />
          <ReferenceLetterPanel hasLetter={Boolean(profile.coverLetterReference)} />
        </div>
      </header>

      {/* Keyed on the last CV import and on updatedAt: applying a CV (or
          saving) changes the profile server-side, and the form must remount
          with the new values rather than keep its own old state. After an
          import it opens on the first part that needs a human check. */}
      <div id="profil-form" className="min-h-0 flex-1">
        <ProfileForm
          key={`${profile.cvParsedAt?.getTime() ?? 0}-${profile.updatedAt.getTime()}`}
          initial={draft}
          email={profile.email ?? ""}
          initialSection={justImported ? sectionToReviewAfterCv(draft) : "profil"}
          fromCv={justImported}
          hasCv={hasCv(profile)}
          parsedAt={profile.cvParsedAt}
        />
      </div>
    </div>
  );
}
