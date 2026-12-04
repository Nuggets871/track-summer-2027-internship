import { RESPONSE_STAGE_KEYS, SENT_OR_LATER_STAGE_KEYS, TERMINAL_STAGE_KEYS } from "@/lib/constants";

/**
 * How a search is going, as numbers worth acting on.
 *
 * Every figure here answers "where should I put the next hour?" rather than
 * decorating a screen: how many applications leave, how many come back, how
 * fast, and which channel and which company actually answer. Nothing is
 * estimated: a rate is drawn only when there is a denominator, and the screen
 * says so when there is not.
 */

export type StatApplication = {
  id: string;
  company: string;
  source: string | null;
  stageKey: string;
  createdAt: Date;
  appliedAt: Date | null;
  /** Set by the first status change into a response stage (see
   * src/lib/data/stats.ts); null when no answer ever came. */
  respondedAt: Date | null;
};

export type SourceStat = {
  source: string;
  sent: number;
  responses: number;
  /** Round percent, or null when nothing was sent through it. */
  responseRate: number | null;
};

export type CompanyStat = {
  company: string;
  sent: number;
  responses: number;
};

export type StatsSummary = {
  totals: { all: number; sent: number; responses: number; offers: number; rejected: number };
  /** Response rate over the applications that actually went out. */
  responseRate: number | null;
  /** Mean days between sending and the first answer, over answered ones. */
  averageResponseDays: number | null;
  /** Share of sent applications answered within 14 days, over the ones old
   * enough to judge. */
  answeredWithinTwoWeeks: { answered: number; judged: number } | null;
  bySource: SourceStat[];
  topCompanies: CompanyStat[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const TWO_WEEKS = 14 * DAY_MS;

function percent(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

/** The date an application went out: what the candidate recorded, otherwise
 * the moment it moved past "saved". The app sets `appliedAt` when the status
 * reaches "Envoyée", so the two rarely disagree. */
function sentDate(application: StatApplication): Date | null {
  return application.appliedAt ?? (SENT_OR_LATER_STAGE_KEYS.includes(application.stageKey) ? application.createdAt : null);
}

export function computeStats(applications: StatApplication[], now = new Date()): StatsSummary {
  const sent = applications.filter((a) => SENT_OR_LATER_STAGE_KEYS.includes(a.stageKey));
  const responded = applications.filter((a) => a.respondedAt !== null || RESPONSE_STAGE_KEYS.includes(a.stageKey));
  const offers = applications.filter((a) => a.stageKey === "OFFER");
  const rejected = applications.filter((a) => a.stageKey === "REJECTED");

  // Mean delay, over the applications answered.
  const delays = applications
    .filter((a) => a.respondedAt !== null)
    .map((a) => {
      const start = sentDate(a);
      return start ? Math.max(0, (a.respondedAt!.getTime() - start.getTime()) / DAY_MS) : null;
    })
    .filter((d): d is number => d !== null);
  const averageResponseDays = delays.length > 0 ? Math.round((delays.reduce((sum, d) => sum + d, 0) / delays.length) * 10) / 10 : null;

  // "Answered within two weeks", judged only on what has had two weeks to be
  // answered: a three-day-old application without an answer is not a failure.
  const judged = sent.filter((a) => {
    const start = sentDate(a);
    return start !== null && now.getTime() - start.getTime() >= TWO_WEEKS;
  });
  const answeredFast = judged.filter((a) => {
    const start = sentDate(a);
    if (!start || !a.respondedAt) return false;
    return a.respondedAt.getTime() - start.getTime() <= TWO_WEEKS;
  });

  // By channel. An application without a recorded source is grouped as such:
  // it is a fact worth seeing, not something to hide.
  const sourceMap = new Map<string, SourceStat>();
  for (const application of sent) {
    const source = application.source?.trim() || "Non renseignée";
    const row = sourceMap.get(source) ?? { source, sent: 0, responses: 0, responseRate: null };
    row.sent += 1;
    if (application.respondedAt || RESPONSE_STAGE_KEYS.includes(application.stageKey)) row.responses += 1;
    sourceMap.set(source, row);
  }
  const bySource = [...sourceMap.values()]
    .map((row) => ({ ...row, responseRate: percent(row.responses, row.sent) }))
    .sort((a, b) => b.sent - a.sent || b.responses - a.responses);

  const companyMap = new Map<string, CompanyStat>();
  for (const application of sent) {
    const name = application.company || "—";
    const row = companyMap.get(name) ?? { company: name, sent: 0, responses: 0 };
    row.sent += 1;
    if (application.respondedAt || RESPONSE_STAGE_KEYS.includes(application.stageKey)) row.responses += 1;
    companyMap.set(name, row);
  }
  const topCompanies = [...companyMap.values()]
    .filter((row) => row.responses > 0)
    .sort((a, b) => b.responses - a.responses || b.sent - a.sent)
    .slice(0, 5);

  return {
    totals: {
      all: applications.length,
      sent: sent.length,
      responses: responded.length,
      offers: offers.length,
      rejected: rejected.length,
    },
    responseRate: percent(responded.length, sent.length),
    averageResponseDays,
    answeredWithinTwoWeeks: judged.length > 0 ? { answered: answeredFast.length, judged: judged.length } : null,
    bySource,
    topCompanies,
  };
}

/** Open applications, for the reminder line under the numbers. */
export function countOpen(applications: StatApplication[]): number {
  return applications.filter((a) => !TERMINAL_STAGE_KEYS.includes(a.stageKey)).length;
}
