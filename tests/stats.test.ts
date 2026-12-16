import { describe, expect, it } from "vitest";
import { computeStats, type StatApplication } from "@/lib/stats";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-11-23T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);

function app(overrides: Partial<StatApplication> & Pick<StatApplication, "id">): StatApplication {
  return {
    company: "Acme",
    source: null,
    stageKey: "SAVED",
    createdAt: daysAgo(40),
    appliedAt: daysAgo(35),
    respondedAt: null,
    ...overrides,
  };
}

describe("computeStats", () => {
  it("draws no rate when nothing was sent", () => {
    const stats = computeStats([app({ id: "1", stageKey: "SAVED" })], now);
    expect(stats.totals.sent).toBe(0);
    expect(stats.responseRate).toBeNull();
    expect(stats.averageResponseDays).toBeNull();
    expect(stats.answeredWithinTwoWeeks).toBeNull();
  });

  it("counts a response rate over the applications that went out", () => {
    const stats = computeStats(
      [
        app({ id: "1", stageKey: "APPLIED" }),
        app({ id: "2", stageKey: "INTERVIEW", respondedAt: daysAgo(30) }),
        app({ id: "3", stageKey: "REJECTED", respondedAt: daysAgo(20) }),
        app({ id: "4", stageKey: "OFFER", respondedAt: daysAgo(10) }),
        // Still only saved: never sent, so not in the denominator.
        app({ id: "5", stageKey: "SAVED" }),
      ],
      now,
    );
    expect(stats.totals.sent).toBe(4);
    expect(stats.totals.responses).toBe(3);
    expect(stats.responseRate).toBe(75);
    expect(stats.totals.offers).toBe(1);
    expect(stats.totals.rejected).toBe(1);
  });

  it("averages the delay of the answers it has, not the ones it does not", () => {
    const stats = computeStats(
      [
        app({ id: "1", stageKey: "INTERVIEW", appliedAt: daysAgo(30), respondedAt: daysAgo(20) }), // 10 days
        app({ id: "2", stageKey: "REJECTED", appliedAt: daysAgo(30), respondedAt: daysAgo(10) }), // 20 days
        app({ id: "3", stageKey: "APPLIED" }), // no answer, ignored
      ],
      now,
    );
    expect(stats.averageResponseDays).toBe(15);
  });

  it("judges the two-week answer rate only on applications old enough", () => {
    const stats = computeStats(
      [
        app({ id: "1", stageKey: "INTERVIEW", appliedAt: daysAgo(30), respondedAt: daysAgo(25) }), // answered in 5 days
        app({ id: "2", stageKey: "APPLIED", appliedAt: daysAgo(40) }), // 40 days, still no answer
        app({ id: "3", stageKey: "APPLIED", appliedAt: daysAgo(3) }), // too young to judge
      ],
      now,
    );
    expect(stats.answeredWithinTwoWeeks).toEqual({ answered: 1, judged: 2 });
  });

  it("groups by channel, marks the missing one, and sorts by volume", () => {
    const stats = computeStats(
      [
        app({ id: "1", stageKey: "APPLIED", source: "LinkedIn" }),
        app({ id: "2", stageKey: "APPLIED", source: "LinkedIn" }),
        app({ id: "3", stageKey: "INTERVIEW", source: "LinkedIn", respondedAt: daysAgo(20) }),
        app({ id: "4", stageKey: "APPLIED", source: "Site entreprise" }),
        app({ id: "5", stageKey: "APPLIED", source: null }),
      ],
      now,
    );
    expect(stats.bySource[0]).toEqual({ source: "LinkedIn", sent: 3, responses: 1, responseRate: 33 });
    expect(stats.bySource.map((s) => s.source)).toContain("Non renseignée");
    expect(stats.bySource.find((s) => s.source === "Site entreprise")?.responseRate).toBe(0);
  });

  it("lists only companies that answered", () => {
    const stats = computeStats(
      [
        app({ id: "1", company: "Acme", stageKey: "INTERVIEW", respondedAt: daysAgo(20) }),
        app({ id: "2", company: "Acme", stageKey: "APPLIED" }),
        app({ id: "3", company: "Sobre", stageKey: "APPLIED" }),
      ],
      now,
    );
    expect(stats.topCompanies).toEqual([{ company: "Acme", sent: 2, responses: 1 }]);
  });
});
