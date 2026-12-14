import type { AppProfile } from "@/lib/data/profile";
import type { CvContent, CvEntry, CvSection } from "@/lib/cv-content";
import { LANGUAGE_LEVELS, labelFor } from "@/lib/constants";
import { emptyCvContent } from "@/lib/cv-content";
import { languageCertificationsText } from "@/lib/language-certifications";

// Deterministic fallback used when no AI key is configured: it turns the
// structured profile into a plain, correct CV - never a blank page. It is also
// the safety net if the AI call fails (see generateCvForApplication).

function dateRange(startDate: string | null, endDate: string | null, isCurrentLabel: string): string | null {
  const start = startDate?.trim() || null;
  const end = endDate?.trim() || null;
  if (!start && !end) return null;
  return `${start ?? ""}${start && end ? " → " : ""}${end ?? (start ? isCurrentLabel : "")}`.trim();
}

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
      meta: dateRange(experience.startDate, experience.endDate, en ? "Present" : "Aujourd'hui"),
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
      meta: dateRange(education.startDate, education.endDate, en ? "Present" : "Aujourd'hui"),
      bullets: education.highlights,
      tags: [],
    }));
    sections.push({ id: `s${sectionIndex}`, title: en ? "Education" : "Formation", entries });
  }

  if (profile.projects.length > 0) {
    const sectionIndex = sections.length;
    const entries: CvEntry[] = profile.projects.map((project, index) => ({
      id: `s${sectionIndex}e${index}`,
      heading: [project.name, project.organization].filter(Boolean).join(" - "),
      meta: dateRange(project.startDate, project.endDate, en ? "Present" : "Aujourd'hui") ?? project.url ?? project.repositoryUrl ?? null,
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
            return `${language.language} · ${labelFor(LANGUAGE_LEVELS, language.level)}${certifications ? ` (${certifications})` : ""}`;
          }),
          tags: [],
        },
      ],
    });
  }

  content.sections = sections;
  return content;
}
