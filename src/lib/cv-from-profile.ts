import type { AppProfile } from "@/lib/data/profile";
import type { CvContent, CvEntry, CvSection } from "@/lib/cv-content";
import { LANGUAGE_LEVELS, labelFor } from "@/lib/constants";
import { emptyCvContent } from "@/lib/cv-content";
import { languageCertificationsText } from "@/lib/language-certifications";
import { languageNameIn } from "@/lib/language-names";
import { formatPeriod } from "@/lib/entry-dates";

// Deterministic fallback used when no AI key is configured: it turns the
// structured profile into a plain, correct CV - never a blank page. It is also
// the safety net if the AI call fails (see generateCvForApplication).
//
// The entries keep the order the person gave them on the profile: that order
// is theirs to choose ("Trier par date" puts it back to most recent first).

const LANGUAGE_LEVELS_EN: Record<string, string> = {
  BASIC: "Basic",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  FLUENT: "Fluent",
  NATIVE: "Native",
};

const joinMeta = (...parts: (string | null | undefined)[]) => parts.filter((part) => part?.trim()).join(" · ") || null;

export function buildCvFromProfile(profile: AppProfile, language: "FR" | "EN"): CvContent {
  const content = emptyCvContent();
  content.headline = profile.headline ?? profile.fieldOfStudy ?? null;
  content.summary = profile.summary ?? null;

  const sections: CvSection[] = [];
  const en = language === "EN";

  if (profile.experiences.length > 0) {
    const entries: CvEntry[] = profile.experiences.map((experience, index) => ({
      id: `s${sections.length}e${index}`,
      heading: [experience.title, experience.company].filter(Boolean).join(" - "),
      meta: formatPeriod(experience.startDate, experience.endDate, language),
      bullets: experience.missions,
      tags: [],
    }));
    sections.push({ id: `s${sections.length}`, title: en ? "Professional experience" : "Expérience professionnelle", entries });
  }

  if (profile.educationHistory.length > 0) {
    const sectionIndex = sections.length;
    const entries: CvEntry[] = profile.educationHistory.map((education, index) => ({
      id: `s${sectionIndex}e${index}`,
      heading: [education.degree, education.institution].filter(Boolean).join(" - "),
      meta: formatPeriod(education.startDate, education.endDate, language),
      bullets: education.highlights,
      tags: [],
    }));
    sections.push({ id: `s${sectionIndex}`, title: en ? "Education" : "Formation", entries });
  }

  if (profile.projects.length > 0) {
    const sectionIndex = sections.length;
    const entries: CvEntry[] = profile.projects.map((project, index) => ({
      id: `s${sectionIndex}e${index}`,
      // The organization is the setting picked on the profile (Association,
      // Sport...): it qualifies the entry, next to its dates.
      heading: project.name,
      meta: joinMeta(project.organization, formatPeriod(project.startDate, project.endDate, language)) ?? project.url ?? project.repositoryUrl ?? null,
      bullets: project.highlights,
      tags: project.technologies,
    }));
    sections.push({ id: `s${sectionIndex}`, title: en ? "Projects and activities" : "Projets et engagements", entries });
  }

  if (profile.skills.length > 0) {
    const sectionIndex = sections.length;
    sections.push({
      id: `s${sectionIndex}`,
      title: en ? "Skills" : "Compétences",
      entries: [{ id: `s${sectionIndex}e0`, heading: "", meta: null, bullets: [], tags: profile.skills }],
    });
  }

  if (profile.languages.length > 0) {
    const sectionIndex = sections.length;
    sections.push({
      id: `s${sectionIndex}`,
      title: en ? "Languages" : "Langues",
      entries: [
        {
          id: `s${sectionIndex}e0`,
          heading: "",
          meta: null,
          bullets: profile.languages.map((language) => {
            const certifications = languageCertificationsText(language);
            const level = en ? (LANGUAGE_LEVELS_EN[language.level] ?? language.level) : labelFor(LANGUAGE_LEVELS, language.level);
            return `${languageNameIn(language.language, en ? "EN" : "FR")} · ${level}${certifications ? ` (${certifications})` : ""}`;
          }),
          tags: [],
        },
      ],
    });
  }

  content.sections = sections;
  return content;
}
