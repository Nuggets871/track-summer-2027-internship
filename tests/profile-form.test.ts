import { describe, expect, it } from "vitest";
import {
  displayEntryDate,
  emptyPathEntry,
  entryDuration,
  experienceYears,
  formatEntryDate,
  highestEducationFields,
  inferEducationLevel,
  markDeclaredHighest,
  pickerMonth,
  toggleHighest,
  sortByRecency,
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
    expect(keptExperiences([emptyPathEntry()])).toEqual([]);
  });

  it("keeps a real entry and trims it", () => {
    const [entry] = keptExperiences([
      { ...emptyPathEntry(), title: " Stagiaire ", place: " Atos ", start: "06/2025", end: "2025-8" },
    ]);
    expect(entry).toEqual({
      title: "Stagiaire",
      company: "Atos",
      startDate: "2025-06",
      endDate: "2025-08",
      missions: [],
    });
  });

  it("keeps an entry that has only its company", () => {
    expect(keptExperiences([{ ...emptyPathEntry(), place: "Atos" }])).toHaveLength(1);
  });
});

describe("missions", () => {
  it("cleans the missions on the way out: blanks, bullet marks and repeats go", () => {
    const [entry] = keptExperiences([
      { ...emptyPathEntry(), title: "Stagiaire", items: ["- Automatiser le reporting", "", "  ", "automatiser le reporting", "Former l'équipe"] },
    ]);
    expect(entry.missions).toEqual(["Automatiser le reporting", "Former l'équipe"]);
  });
});

describe("displayEntryDate", () => {
  it("shows a stored month the way it is typed, and leaves the rest alone", () => {
    expect(displayEntryDate("2024-09")).toBe("09/2024");
    expect(normalizeEntryDate(displayEntryDate("2024-09"))).toBe("2024-09");
    expect(displayEntryDate("2024")).toBe("2024");
    expect(displayEntryDate(null)).toBe("");
  });
});

describe("entryDuration", () => {
  const today = new Date(2026, 11, 8);

  it("counts both ends, the way a CV says it", () => {
    expect(entryDuration("2025-03", "2025-08", today)).toBe("6 mois");
    expect(entryDuration("09/2023", "11/2024", today)).toBe("1 an et 3 mois");
    expect(entryDuration("2024-01", "2025-12", today)).toBe("2 ans");
  });

  it("runs until today when the end is empty", () => {
    expect(entryDuration("2026-09", "", today)).toBe("4 mois");
  });

  it("says nothing when a month is missing", () => {
    expect(entryDuration("2024", "2025", today)).toBeNull();
    expect(entryDuration("", "2025-06", today)).toBeNull();
  });
});

describe("sortByRecency", () => {
  const entry = (title: string, start: string, end: string) => ({ ...emptyPathEntry(), title, start, end });

  it("puts what is going on first, then the latest end", () => {
    const sorted = sortByRecency([
      entry("ancien", "2022-06", "2022-08"),
      entry("sans date", "", ""),
      entry("en cours", "2026-09", ""),
      entry("récent", "2025-03", "2025-08"),
    ]);
    expect(sorted.map((item) => item.title)).toEqual(["en cours", "récent", "ancien", "sans date"]);
  });
});

describe("keptEducations and keptProjects", () => {
  it("maps a study to the institution first, as the profile stores it", () => {
    const [study] = keptEducations([{ ...emptyPathEntry(), title: "Master informatique", place: "INSA Lyon" }]);
    expect(study.institution).toBe("INSA Lyon");
    expect(study.degree).toBe("Master informatique");
  });

  it("splits the stack on commas and drops the blank ones", () => {
    const [project] = keptProjects([
      { ...emptyPathEntry(), title: "Carte", technologies: " Next.js ,, PostGIS ", repositoryUrl: "github.com/x" },
    ]);
    expect(project.technologies).toEqual(["Next.js", "PostGIS"]);
    expect(project.url).toBeNull();
    expect(project.repositoryUrl).toBe("github.com/x");
  });

  it("drops a project with no name", () => {
    expect(keptProjects([{ ...emptyPathEntry(), title: " ", items: ["x"] }])).toEqual([]);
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
      experiences: [{ title: "Stagiaire", company: "Atos", startDate: null, endDate: null, missions: [] }],
    });
    // The list itself, plus the degree level the draft already declares.
    expect(progress.parcours.done).toBe(2);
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
        educationHistory: [{ institution: "INSA", degree: "Master", startDate: null, endDate: null, highlights: [] }],
      }),
    ).toBe("parcours");
  });

  it("points at the search when a start date is missing", () => {
    expect(
      sectionToReviewAfterCv({
        ...draft,
        experiences: [{ title: "Stagiaire", company: "Atos", startDate: null, endDate: null, missions: [] }],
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

describe("inferEducationLevel", () => {
  it("reads the level from the diploma's name", () => {
    expect(inferEducationLevel("Master Marketing digital")).toBe("MASTER");
    expect(inferEducationLevel("Diplôme d'ingénieur")).toBe("MASTER");
    expect(inferEducationLevel("BTS SIO")).toBe("ASSOCIATE");
    expect(inferEducationLevel("Licence d'économie")).toBe("BACHELOR");
    expect(inferEducationLevel("Baccalauréat général")).toBe("HIGH_SCHOOL");
    expect(inferEducationLevel("Doctorat en biologie")).toBe("PHD");
    expect(inferEducationLevel("Formation Excel")).toBe("");
  });
});

describe("highest degree", () => {
  const study = (title: string, end: string, extra: Partial<ReturnType<typeof emptyPathEntry>> = {}) => ({
    ...emptyPathEntry(),
    title,
    place: "École",
    end,
    ...extra,
  });

  it("gives the summary fields of the study marked as highest", () => {
    const entries = [study("Licence Info", "06/2025"), study("Master Info", "09/2027", { highest: true })];
    expect(highestEducationFields(entries)).toEqual({ educationLevel: "MASTER", fieldOfStudy: "Master Info", graduationYear: 2027 });
  });

  it("prefers the level picked by hand over the one read from the name", () => {
    expect(highestEducationFields([study("Grande école", "2026", { highest: true, level: "BACHELOR" })])?.educationLevel).toBe("BACHELOR");
  });

  it("is null when no study is marked", () => {
    expect(highestEducationFields([study("Master Info", "2027")])).toBeNull();
  });

  it("keeps one mark at a time, and a second click removes it", () => {
    const entries = [study("Licence", ""), study("Master", "")];
    const marked = toggleHighest(entries, entries[1].key);
    expect(marked.map((entry) => entry.highest)).toEqual([false, true]);
    expect(toggleHighest(marked, entries[0].key).map((entry) => entry.highest)).toEqual([true, false]);
    expect(toggleHighest(marked, entries[1].key).every((entry) => !entry.highest)).toBe(true);
  });

  it("marks the study matching an older profile's declared level", () => {
    const entries = [study("Licence Info", ""), study("Master Info", "")];
    expect(markDeclaredHighest(entries, "MASTER").map((entry) => entry.highest)).toEqual([false, true]);
    expect(markDeclaredHighest(entries, "PHD").some((entry) => entry.highest)).toBe(false);
  });

  it("saves the level and the mark with the study", () => {
    const [saved] = keptEducations([study("Master Info", "09/2027", { highest: true })]);
    expect(saved).toMatchObject({ level: "MASTER", highest: true, endDate: "2027-09" });
  });
});

describe("experienceYears", () => {
  const job = (start: string, end: string) => ({ ...emptyPathEntry(), title: "Job", start, end });
  const today = new Date(2026, 11, 14);

  it("counts overlapping periods once", () => {
    expect(experienceYears([job("01/2022", "12/2023"), job("06/2023", "12/2024")], today)).toBe(3);
  });

  it("counts an ongoing job until today", () => {
    expect(experienceYears([job("12/2024", "")], today)).toBe(2);
  });

  it("is null when no job is dated to the month", () => {
    expect(experienceYears([job("2022", "2023")], today)).toBeNull();
  });
});

describe("pickerMonth", () => {
  it("reads the form's notations and leaves free text alone", () => {
    expect(pickerMonth("09/2024")).toEqual({ year: 2024, month: 9 });
    expect(pickerMonth("2024")).toEqual({ year: 2024, month: null });
    expect(pickerMonth("été 2024")).toBeNull();
  });
});

describe("inferEducationLevel with a stated level", () => {
  it("takes the level the title states over the diploma's words", () => {
    expect(inferEducationLevel("École d'ingénieur, Biomatériaux (Niveau Licence)")).toBe("BACHELOR");
    expect(inferEducationLevel("École d'ingénieur, Biomatériaux")).toBe("MASTER");
  });
});
