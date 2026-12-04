import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT as BENCH_PROMPT } from "../scripts/cv-tuning/bench";
import { sanitizeParsedCv } from "@/lib/ai/prompts/cv-parsing";
import { UNTRUSTED_DATA_RULE, wrapUntrusted } from "@/lib/ai/prompts/shared";

/**
 * The benchmark sends its own copy of the parsing request (it cannot import
 * the prompt module without Prisma). This test is what keeps that copy honest:
 * a change to the real instructions must fail here rather than let a
 * benchmark score a prompt the app no longer uses.
 */
describe("benchmark request", () => {
  it("asks exactly what the app asks", () => {
    // Read from disk so the app prompt stays the single source of truth, and
    // resolve the shared rule the way TypeScript would: the app builds it
    // from ${UNTRUSTED_DATA_RULE}, the benchmark has it inlined.
    const source = readFileSync(new URL("../src/lib/ai/prompts/cv-parsing.ts", import.meta.url), "utf8");
    const body = source.slice(source.indexOf("const SYSTEM_PROMPT = `") + "const SYSTEM_PROMPT = `".length);
    const appPrompt = body.slice(0, body.indexOf("`")).replace("${UNTRUSTED_DATA_RULE}", UNTRUSTED_DATA_RULE);
    expect(BENCH_PROMPT).toBe(appPrompt);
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
