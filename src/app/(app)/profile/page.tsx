import { getProfile } from "@/lib/data/profile";
import { ProfileForm } from "@/components/profile/profile-form";
import { CvImportPanel } from "@/components/profile/cv-import-panel";
import { ReferenceLetterPanel } from "@/components/profile/reference-letter-panel";

export const metadata = { title: "Profil" };

export default async function ProfilePage() {
  const profile = await getProfile();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-16">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{profile.name}</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Ces informations nourrissent les scores de correspondance et les documents générés.
        </p>
      </div>
      <CvImportPanel profile={profile} />
      <ReferenceLetterPanel profile={profile} />
      {/* Keyed on updatedAt so applying a CV import (which changes the profile
          server-side via a server action) remounts the form with fresh
          initial state instead of keeping stale useState values around. */}
      <ProfileForm key={profile.updatedAt.getTime()} profile={profile} />
    </div>
  );
}
