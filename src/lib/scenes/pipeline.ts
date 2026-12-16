/**
 * What every home scene shows, whatever it draws: the applications in the
 * order of the journey, one figure each, grouped by status.
 *
 * A seed becomes a flower in the garden, a mushroom on the log, a butterfly
 * in the morning; the model is the same. A scene has room for a handful of
 * figures, so a long list is thinned out: every status keeps at least one,
 * the rest is shared in proportion, and the labels always carry the real
 * counts.
 */

export const SCENE_STAGES = ["SAVED", "PREPARING", "REJECTED", "APPLIED", "INTERVIEW", "OFFER"] as const;
export type SceneStage = (typeof SCENE_STAGES)[number];

/** Statuses of an application that was sent: the bracket over them. */
const SENT_STAGES: SceneStage[] = ["REJECTED", "APPLIED", "INTERVIEW", "OFFER"];

const SINGULAR: Record<SceneStage, string> = {
  SAVED: "Sauvegardée",
  PREPARING: "En préparation",
  REJECTED: "Refusée",
  APPLIED: "Envoyée",
  INTERVIEW: "Entretien",
  OFFER: "Offre",
};

const PLURAL: Record<SceneStage, string> = {
  SAVED: "sauvegardées",
  PREPARING: "en préparation",
  REJECTED: "refusées",
  APPLIED: "envoyées",
  INTERVIEW: "entretiens",
  OFFER: "offres",
};

export type SceneSlot = { stage: SceneStage; applicationId: string; focus: boolean };
export type SceneGroup = { stage: SceneStage; first: number; last: number; count: number; label: string };

export type SceneModel = {
  slots: SceneSlot[];
  groups: SceneGroup[];
  /** The first and last slot under the "sent" bracket, or null. */
  sentSpan: { first: number; last: number } | null;
  sentTotal: number;
  interviewTotal: number;
  offerTotal: number;
};

export function isSceneStage(key: string): key is SceneStage {
  return (SCENE_STAGES as readonly string[]).includes(key);
}

export function groupLabel(stage: SceneStage, count: number): string {
  return count > 1 ? `${count} ${PLURAL[stage]}` : SINGULAR[stage];
}

/** How many figures each status gets: at least one each, then in proportion
 * (largest remainder), never more than it has. */
export function shareSlots(counts: number[], capacity: number): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total <= capacity) return [...counts];
  const present = counts.filter((count) => count > 0).length;
  const shares: number[] = counts.map((count) => (count > 0 ? 1 : 0));
  const spare = Math.max(0, capacity - present);
  const ideal = counts.map((count) => (count > 0 ? (count / total) * spare : 0));
  ideal.forEach((value, index) => {
    shares[index] += Math.min(Math.floor(value), counts[index] - shares[index]);
  });
  let left = capacity - shares.reduce((sum, share) => sum + share, 0);
  const order = ideal
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((first, second) => second.remainder - first.remainder);
  while (left > 0) {
    const before = left;
    for (const { index } of order) {
      if (left === 0) break;
      if (shares[index] < counts[index]) {
        shares[index] += 1;
        left -= 1;
      }
    }
    if (left === before) break;
  }
  return shares;
}

export function buildSceneModel({
  applications,
  sentTotal,
  focusApplicationId = null,
  capacity = 8,
}: {
  applications: { id: string; stage: string }[];
  sentTotal: number;
  focusApplicationId?: string | null;
  capacity?: number;
}): SceneModel {
  const byStage = SCENE_STAGES.map((stage) => applications.filter((application) => application.stage === stage));
  const shares = shareSlots(
    byStage.map((list) => list.length),
    capacity,
  );

  const slots: SceneSlot[] = [];
  const groups: SceneGroup[] = [];
  SCENE_STAGES.forEach((stage, stageIndex) => {
    const list = byStage[stageIndex];
    if (list.length === 0) return;
    // The application the hero talks about is always drawn, first of its group.
    const ordered = [...list].sort((first, second) => Number(second.id === focusApplicationId) - Number(first.id === focusApplicationId));
    const first = slots.length;
    for (const application of ordered.slice(0, shares[stageIndex])) {
      slots.push({ stage, applicationId: application.id, focus: application.id === focusApplicationId });
    }
    groups.push({ stage, first, last: slots.length - 1, count: list.length, label: groupLabel(stage, list.length) });
  });

  const sentGroups = groups.filter((group) => SENT_STAGES.includes(group.stage));

  return {
    slots,
    groups,
    sentSpan: sentTotal > 0 && sentGroups.length > 0 ? { first: sentGroups[0].first, last: sentGroups[sentGroups.length - 1].last } : null,
    sentTotal,
    interviewTotal: byStage[SCENE_STAGES.indexOf("INTERVIEW")].length,
    offerTotal: byStage[SCENE_STAGES.indexOf("OFFER")].length,
  };
}

/** "6 envoyées", "1 envoyée". */
export function sentPhrase(count: number): string {
  return `${count} envoyée${count > 1 ? "s" : ""}`;
}

/** A plain-language summary for the scene's accessible name. */
export function describeScene(model: SceneModel, figure: string): string {
  if (model.slots.length === 0) return `${figure} : aucune candidature pour l'instant.`;
  const parts = model.groups.map((group) => `${group.count} ${group.count > 1 ? PLURAL[group.stage] : SINGULAR[group.stage].toLowerCase()}`);
  const sent = model.sentSpan ? ` ${sentPhrase(model.sentTotal)} en tout.` : "";
  return `${figure} : ${parts.join(", ")}.${sent}`;
}
