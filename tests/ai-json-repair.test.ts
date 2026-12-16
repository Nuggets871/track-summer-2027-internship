import { describe, expect, it } from "vitest";
import { parseJsonLoose, repairTruncatedJson } from "@/lib/ai/json";

describe("repairTruncatedJson", () => {
  it("keeps what ended on its own when a string is cut", () => {
    expect(repairTruncatedJson('{"skills": ["Excel", "Python", "SQL')).toEqual({ skills: ["Excel", "Python", "SQL"] });
  });
  it("closes an object cut after a complete member", () => {
    expect(repairTruncatedJson('{"a": 1, "b": [1, 2], "c":')).toEqual({ a: 1, b: [1, 2] });
  });
  it("closes nested objects", () => {
    expect(repairTruncatedJson('{"ex": [{"title": "Stage", "company": "X"}, {"title": "Ingé')).toEqual({
      ex: [{ title: "Stage", company: "X" }, { title: "Ingé" }],
    });
  });
  it("falls back to the last complete member when the tail is beyond repair", () => {
    const raw = '{"ex": [{"title": "Stage"}], "note": 12';
    expect(repairTruncatedJson(raw)).toEqual({ ex: [{ title: "Stage" }], note: 12 });
  });
  it("returns null when there is no JSON at all", () => {
    expect(repairTruncatedJson("Je ne peux pas lire ce CV.")).toBeNull();
  });
  it("lets parseJsonLoose read a cut CV extraction", () => {
    const raw = '{"firstName": "Christopher", "skills": ["Excel", "Python"], "experiences": [{"title": "Stag';
    expect(parseJsonLoose(raw)).toMatchObject({ firstName: "Christopher", skills: ["Excel", "Python"] });
  });
});
