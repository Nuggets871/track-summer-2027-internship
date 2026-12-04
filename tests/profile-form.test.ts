import { describe, expect, it } from "vitest";
import {
  emptyExperience,
  formatEntryDate,
  keptEducations,
  keptExperiences,
  keptProjects,
  monthsToWeeks,
  normalizeEntryDate,
  sectionProgress,
  sectionToReviewAfterCv,
  weeksToMonths,
} from "@/lib/profile-form";
import { profileDraft, type ProfileDraft } from "@/lib/profile-draft";
import type { AppProfile } from "@/lib/data/profile";

const draft: ProfileDraft = {
  firstName: "Camille",
  lastName: "Moreau",
  phone: "",
  location: "Lyon",
  headline: "",
  summary: "",
  linkedinUrl: "",
  githubUrl: "",
  portfolioUrl: "",
  educationLevel: "MASTER",
  fieldOfStudy: "Informatique",
  graduationYear: 2027,
  yearsOfExperience: 1,
  experiences: [],
  educationHistory: [],
  projects: [],
  skills: [],
  languages: [],
  workAuthorization: "",
  availabilityNote: "",
  availabilityStart: null,
  availabilityEnd: null,
  minDurationWeeks: null,
  maxDurationWeeks: null,
};

describe("normalizeEntryDate", () => {
  it("keeps a year when a year is all that was typed", () => {
    expect(normalizeEntryDate("2024")).toBe("2024");
  });

  it("reads our own YYYY-MM and pads the month", () => {
    expect(normalizeEntryDate("2024-9")).toBe("2024-09");
    expect(normalizeEntryDate("2024-09")).toBe("2024-09");
  });

  it("drops a day: a CV date is a month at most", () => {
    expect(normalizeEntryDate("2024-09-14")).toBe("2024-09");
  });

  it("reads the French way round", () => {
    expect(normalizeEntryDate("09/2024")).toBe("2024-09");
    expect(normalizeEntryDate("9.2024")).toBe("2024-09");
  });

  it("keeps what it cannot parse rather than losing it", () => {
    expect(normalizeEntryDate("été 2024")).toBe("été 2024");
    expect(normalizeEntryDate("  ")).toBe("");
  });
});

describe("formatEntryDate", () => {
  it("prints a month the way a CV does", () => {
    expect(formatEntryDate("2024-09")).toBe("sept. 2024");
    expect(formatEntryDate("2024-01")).toBe("janv. 2024");
  });

  it("leaves a bare year and free text alone", () => {
    expect(formatEntryDate("2024")).toBe("2024");
    expect(formatEntryDate("été 2024")).toBe("été 2024");
    expect(formatEntryDate(null)).toBeNull();
  });
});

describe("keptExperiences", () => {
  it("drops an entry added and left blank", () => {
    expect(keptExperiences([emptyExperience()])).toEqual([]);
  });

  it("keeps a real entry and trims it", () => {
    const [entry] = keptExperiences([
      { ...emptyExperience(), title: " Stagiaire ", place: " Atos ", start: "06/2025", end: "2025-8" },
    ]);
    expect(entry).toEqual({
      title: "Stagiaire",
      company: "Atos",
      startDate: "2025-06",
      endDate: "2025-08",
      description: null,
    });
  });

  it("keeps an entry that has only its company", () => {
    expect(keptExperiences([{ ...emptyExperience(), place: "Atos" }])).toHaveLength(1);
  });
});

describe("keptEducations and keptProjects", () => {
  it("maps a study to the institution first, as the profile stores it", () => {
    const [study] = keptEducations([{ ...emptyExperience(), title: "Master informatique", place: "INSA Lyon" }]);
    expect(study.institution).toBe("INSA Lyon");
    expect(study.degree).toBe("Master informatique");
  });

  it("splits the stack on commas and drops the blank ones", () => {
    const [project] = keptProjects([
      { name: "Carte", description: "", technologies: " Next.js ,, PostGIS ", url: "", repositoryUrl: "github.com/x" },
    ]);
    expect(project.technologies).toEqual(["Next.js", "PostGIS"]);
    expect(project.url).toBeNull();
    expect(project.repositoryUrl).toBe("github.com/x");
  });

  it("drops a project with no name", () => {
    expect(keptProjects([{ name: " ", description: "x", technologies: "", url: "", repositoryUrl: "" }])).toEqual([]);
  });
});

describe("weeks and months", () => {
  it("shows a placement in months and stores it in weeks", () => {
    expect(weeksToMonths(26)).toBe(6);
    expect(monthsToWeeks(6)).toBe(26);
    expect(weeksToMonths(null)).toBeNull();
    expect(monthsToWeeks(null)).toBeNull();
  });
});

describe("sectionProgress", () => {
  it("counts the fields each part asks for", () => {
    const progress = sectionProgress(draft);
    expect(progress.profil).toEqual({ done: 3, total: 6 });
    expect(progress.competences).toEqual({ done: 0, total: 2 });
  });

  it("treats a list with one entry as filled", () => {
    const progress = sectionProgress({
      ...draft,
      experiences: [{ title: "Stagiaire", company: "Atos", startDate: null, endDate: null, description: null }],
    });
    expect(progress.parcours.done).toBe(3);
  });
});

describe("sectionToReviewAfterCv", () => {
  it("starts on the identity when a name is missing", () => {
    expect(sectionToReviewAfterCv({ ...draft, firstName: "" })).toBe("profil");
  });

  it("points at the studies when a graduation year is missing", () => {
    expect(
      sectionToReviewAfterCv({
        ...draft,
        graduationYear: null,
        educationHistory: [{ institution: "INSA", degree: "Master", startDate: null, endDate: null, description: null }],
      }),
    ).toBe("parcours");
  });

  it("points at the search when a start date is missing", () => {
    expect(
      sectionToReviewAfterCv({
        ...draft,
        experiences: [{ title: "Stagiaire", company: "Atos", startDate: null, endDate: null, description: null }],
      }),
    ).toBe("recherche");
  });
});

describe("profileDraft", () => {
  it("turns the row into the form's own shape", () => {
    const profile = {
      firstName: null,
      lastName: "Moreau",
      phone: null,
      location: null,
      headline: null,
      summary: null,
      linkedinUrl: null,
      githubUrl: null,
      portfolioUrl: null,
      educationLevel: null,
      fieldOfStudy: null,
      graduationYear: null,
      yearsOfExperience: 0,
      experiences: [],
      educationHistory: [],
      projects: [],
      skills: [],
      languages: [],
      workAuthorization: null,
      availabilityNote: null,
      availabilityStart: new Date("2027-03-01T00:00:00.000Z"),
      availabilityEnd: null,
      minDurationWeeks: 26,
      maxDurationWeeks: null,
    } as unknown as AppProfile;

    const form = profileDraft(profile);
    expect(form.firstName).toBe("");
    expect(form.lastName).toBe("Moreau");
    expect(form.availabilityStart).toBe("2027-03-01");
    expect(form.availabilityEnd).toBeNull();
    expect(form.minDurationWeeks).toBe(26);
  });
});
