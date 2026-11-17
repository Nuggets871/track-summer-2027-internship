import { getActiveProfileId } from "@/lib/data/active-profile";
import { getProfileSummaries } from "@/lib/data/profile";
import { ProfilesManager } from "@/components/profiles/profiles-manager";

export const metadata = { title: "Profils" };

export default async function ProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string | string[] }>;
}) {
  const [{ new: isNew }, profiles, activeProfileId] = await Promise.all([
    searchParams,
    getProfileSummaries(),
    getActiveProfileId(),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 pb-16">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Profils</h1>
        <p className="text-sm text-muted-foreground">
          Un profil par recherche : chacun a son dossier candidat, ses opportunités, ses documents et ses pistes. Le profil actif
          est celui que toute l&apos;application affiche.
        </p>
      </div>
      <ProfilesManager
        key={isNew === "1" ? "new" : "list"}
        profiles={profiles}
        activeProfileId={activeProfileId}
        initialCreateOpen={isNew === "1"}
      />
    </div>
  );
}
