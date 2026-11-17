"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Profile } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveProfileId, setActiveProfileId, EMPTY_PROFILE_COLLECTIONS } from "@/lib/data/active-profile";

/**
 * Profile management. A profile is a fully isolated workspace: its own
 * identity, CV, skills, opportunities, documents, leads and search memory.
 * Deleting one cascades to everything it owns, so the UI always asks for an
 * explicit confirmation and the last remaining profile can never be removed.
 */

const profileNameSchema = z.string().trim().min(1, "Donne un nom à ce profil").max(60, "60 caractères maximum");

const createProfileSchema = z.object({
  name: profileNameSchema,
  duplicateCurrent: z.boolean().default(false),
});

export type CreateProfileInput = z.infer<typeof createProfileSchema>;

export async function createProfile(raw: CreateProfileInput) {
  const data = createProfileSchema.parse(raw);

  let template: Profile | null = null;
  if (data.duplicateCurrent) {
    const activeId = await getActiveProfileId();
    template = await prisma.profile.findUnique({ where: { id: activeId } });
  }

  const created = await prisma.profile.create({
    data: {
      name: data.name,
      ...EMPTY_PROFILE_COLLECTIONS,
      ...(template
        ? {
            firstName: template.firstName,
            lastName: template.lastName,
            email: template.email,
            phone: template.phone,
            location: template.location,
            headline: template.headline,
            summary: template.summary,
            linkedinUrl: template.linkedinUrl,
            githubUrl: template.githubUrl,
            portfolioUrl: template.portfolioUrl,
            educationLevel: template.educationLevel,
            fieldOfStudy: template.fieldOfStudy,
            graduationYear: template.graduationYear,
            yearsOfExperience: template.yearsOfExperience,
            experiences: template.experiences,
            educationHistory: template.educationHistory,
            projects: template.projects,
            skills: template.skills,
            languages: template.languages,
            workAuthorization: template.workAuthorization,
            availabilityNote: template.availabilityNote,
            availabilityStart: template.availabilityStart,
            availabilityEnd: template.availabilityEnd,
            minDurationWeeks: template.minDurationWeeks,
            maxDurationWeeks: template.maxDurationWeeks,
            // The raw text is enough for every AI workflow; the underlying
            // Document row stays owned by the source profile.
            cvRawText: template.cvRawText,
            cvParsedAt: template.cvParsedAt,
            coverLetterReference: template.coverLetterReference,
          }
        : {}),
    },
  });

  await setActiveProfileId(created.id);
  revalidatePath("/", "layout");
  return { id: created.id, name: created.name };
}

export async function switchProfile(profileId: string) {
  const id = z.string().min(1).parse(profileId);
  const profile = await prisma.profile.findUnique({ where: { id }, select: { id: true } });
  if (!profile) throw new Error("Ce profil n'existe plus.");

  await setActiveProfileId(id);
  revalidatePath("/", "layout");
  return { id };
}

export async function renameProfile(profileId: string, rawName: string) {
  const id = z.string().min(1).parse(profileId);
  const name = profileNameSchema.parse(rawName);
  await prisma.profile.update({ where: { id }, data: { name } });
  revalidatePath("/", "layout");
  revalidatePath("/profiles");
  return { id, name };
}

/**
 * Deletes a profile and everything it owns (cascade). Refuses to remove the
 * last profile so the app always has a workspace, and moves the active
 * selection to another profile when the deleted one was active.
 */
export async function deleteProfile(profileId: string) {
  const id = z.string().min(1).parse(profileId);

  const [target, total] = await Promise.all([
    prisma.profile.findUnique({ where: { id }, select: { id: true } }),
    prisma.profile.count(),
  ]);
  if (!target) throw new Error("Ce profil n'existe plus.");
  if (total <= 1) throw new Error("Impossible de supprimer le dernier profil.");

  const activeId = await getActiveProfileId();
  await prisma.profile.delete({ where: { id } });

  if (activeId === id) {
    const next = await prisma.profile.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
    if (next) await setActiveProfileId(next.id);
  }

  revalidatePath("/", "layout");
  return { id };
}
