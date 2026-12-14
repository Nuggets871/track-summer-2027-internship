import { describe, expect, it } from "vitest";
import { certificationText, certificationsFor, languageCertificationsText } from "@/lib/language-certifications";

describe("language certifications", () => {
  it("writes a numeric score against its scale", () => {
    expect(certificationText({ name: "TOEIC", score: "945" })).toBe("TOEIC 945/990");
    expect(certificationText({ name: "DELE", score: "B2" })).toBe("DELE B2");
    expect(certificationText({ name: "Voltaire", score: "" })).toBe("Voltaire");
  });

  it("offers the certificates of the language first", () => {
    const { suggested, others } = certificationsFor("anglais");
    expect(suggested[0].name).toBe("TOEIC");
    expect(others.some((kind) => kind.name === "DELE")).toBe(true);
  });

  it("joins a language's certificates for a CV line", () => {
    expect(
      languageCertificationsText({
        certifications: [
          { name: "TOEIC", score: "945" },
          { name: "", score: "12" },
        ],
      }),
    ).toBe("TOEIC 945/990");
  });
});
