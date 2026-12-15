import { describe, expect, it } from "vitest";
import type { ParsedCvData } from "@/lib/cv-parsed-data";
import { profileFromCv } from "@/lib/profile-from-cv";

const emptyRead = (): ParsedCvData => ({
  firstName: null,
  lastName: null,
  email: null,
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
  yearsOfExperience: null,
  skills: [],
  languages: [],
  experiences: [],
  educationHistory: [],
  projects: [],
});

describe("profileFromCv", () => {
  it("leaves empty every field the CV does not fill", () => {
    const profile = profileFromCv({ ...emptyRead(), firstName: "Camille" });
    expect(profile).toMatchObject({ firstName: "Camille", headline: null, linkedinUrl: null, skills: [], experiences: [], yearsOfExperience: 0 });
  });

  it("marks the degree of the highest level and reads the matching fields from it", () => {
    const profile = profileFromCv({
      ...emptyRead(),
      educationHistory: [
        { degree: "Licence Informatique", institution: "Lyon", startDate: "2021", endDate: "2024", highlights: [], level: null },
        { degree: "Master Data Science", institution: "Lyon", startDate: "2024", endDate: "2026", highlights: [], level: null },
      ],
    });
    expect(profile.educationHistory.map((entry) => [entry.level, entry.highest])).toEqual([
      ["BACHELOR", false],
      ["MASTER", true],
    ]);
    expect(profile).toMatchObject({ educationLevel: "MASTER", fieldOfStudy: "Master Data Science", graduationYear: 2026 });
  });

  it("marks no degree when none has a known level", () => {
    const profile = profileFromCv({
      ...emptyRead(),
      educationHistory: [{ degree: "Formation en ligne", institution: "OpenClassrooms", startDate: null, endDate: null, highlights: [], level: null }],
    });
    expect(profile.educationHistory[0].highest).toBe(false);
    expect(profile.educationLevel).toBeNull();
  });

  it("counts the years of work from the dated jobs", () => {
    const profile = profileFromCv({
      ...emptyRead(),
      yearsOfExperience: 5,
      experiences: [{ title: "Dev", company: "Acme", startDate: "2020-01", endDate: "2021-12", missions: [] }],
    });
    expect(profile.yearsOfExperience).toBe(2);
  });
});
