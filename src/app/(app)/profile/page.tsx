import Link from "next/link";
import { ArrowRightLeft } from "lucide-react";
import { getProfile } from "@/lib/data/profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProfileForm } from "@/components/profile/profile-form";
import { CvImportPanel } from "@/components/profile/cv-import-panel";
import { ReferenceLetterPanel } from "@/components/profile/reference-letter-panel";

export const metadata = { title: "Profil" };

export default async function ProfilePage() {
  const profile = await getProfile();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-semibold text-foreground">{profile.name}</h1>
            <Badge variant="outline" className="border-primary/40 text-primary">
              Profil actif
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Utilisé pour calculer le Match Score de chaque offre et pour générer tes lettres de motivation. Ses opportunités,
            documents et pistes sont séparés des autres profils.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/profiles">
            <ArrowRightLeft /> Changer de profil
          </Link>
        </Button>
      </div>
      <CvImportPanel profile={profile} />
      <ReferenceLetterPanel profile={profile} />
      {/* Keyed on updatedAt so applying a CV import (which changes profile
          server-side via a server action) remounts the form with fresh
          initial state instead of keeping stale useState values around. */}
      <ProfileForm key={profile.updatedAt.getTime()} profile={profile} />
    </div>
  );
}
