import { describe, expect, it } from "vitest";
import { nextPath } from "@/lib/safe-return-path";

describe("nextPath", () => {
  it("keeps a same-origin path and its query", () => {
    expect(nextPath("/opportunites/42?tab=cv")).toBe("/opportunites/42?tab=cv");
  });

  it("falls back home when the destination is missing", () => {
    expect(nextPath(undefined)).toBe("/");
    expect(nextPath(null)).toBe("/");
    expect(nextPath("")).toBe("/");
  });

  it("refuses a destination that would leave the site", () => {
    expect(nextPath("https://example.com")).toBe("/");
    expect(nextPath("//example.com")).toBe("/");
    expect(nextPath("javascript:alert(1)")).toBe("/");
  });

  it("takes only the first value when the query repeats the key", () => {
    expect(nextPath(["/stats", "/profile"])).toBe("/stats");
  });
});
