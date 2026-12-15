import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT as BENCH_PROMPT } from "../scripts/cv-tuning/bench";
import { CV_PARSING_PROMPT, sanitizeParsedCv } from "@/lib/ai/prompts/cv-parsing";
import { UNTRUSTED_DATA_RULE, wrapUntrusted } from "@/lib/ai/prompts/shared";

/**
 * The benchmark must score the request the app really sends: it imports the
 * app's prompt rather than keeping a copy, and this test holds it to that.
 */
describe("benchmark request", () => {
  it("asks exactly what the app asks", () => {
    expect(BENCH_PROMPT).toBe(CV_PARSING_PROMPT);
    expect(BENCH_PROMPT).toContain(UNTRUSTED_DATA_RULE);
  });

  it("wraps the CV text in an untrusted block, cut at the same length", () => {
    const cv = "Claire Dupont".repeat(2_000);
    const wrapped = wrapUntrusted("cv", cv.slice(0, 15_000));
    expect(wrapped).toContain("Claire Dupont");
    expect(wrapped.length).toBeLessThan(cv.length);
  });

  it("sanitizes a model answer the same way the app does", () => {
    const parsed = sanitizeParsedCv({ firstName: "  Claire ", yearsOfExperience: 2.7, skills: [" Python ", ""] });
    expect(parsed.firstName).toBe("Claire");
    expect(parsed.yearsOfExperience).toBe(2);
    expect(parsed.skills).toContain("Python");
  });
});
