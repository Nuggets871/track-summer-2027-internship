import { describe, expect, it } from "vitest";
import { inspectCvStyle } from "@/lib/cv-style";
import type { CvContent } from "@/lib/cv-content";

function cvWithBullet(bullet: string): CvContent {
  return {
    headline: "Développeur full-stack",
    summary: "Étudiant en école d'ingénieurs, je cherche un stage de six mois.",
    sections: [
      {
        id: "s0",
        title: "Expérience",
        entries: [{ id: "s0e0", heading: "Stage chez Acme", meta: "2025", bullets: [bullet], tags: ["Python"] }],
      },
    ],
  };
}

describe("inspectCvStyle em dash detection", () => {
  it("does not flag a CV that only uses middle dots and hyphens", () => {
    const warnings = inspectCvStyle(cvWithBullet("Migration de l'API · gain de 30 % - sans coupure"));
    expect(warnings.map((warning) => warning.id)).not.toContain("em-dash");
  });

  it("flags and counts every em dash", () => {
    const warnings = inspectCvStyle(cvWithBullet("Migration de l'API \u2014 gain de 30 % \u2014 sans coupure"));
    const emDashWarning = warnings.find((warning) => warning.id === "em-dash");
    expect(emDashWarning).toBeDefined();
    expect(emDashWarning?.detail).toContain("2 trouvés");
  });

  it("does not flag an en dash as an em dash", () => {
    const warnings = inspectCvStyle(cvWithBullet("Période 2024\u20132025"));
    expect(warnings.map((warning) => warning.id)).not.toContain("em-dash");
  });
});
