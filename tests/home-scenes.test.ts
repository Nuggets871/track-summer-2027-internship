import { describe, expect, it } from "vitest";
import { buildSceneModel, describeScene, groupLabel, shareSlots } from "@/lib/scenes/pipeline";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderHomeScene } from "@/lib/scenes";
import { drawTrunk, trunkFile } from "@/lib/scenes/trunks";
import { AMBIANCES, resolveAmbiance } from "@/lib/ambiance";
import { createRandom, escapeXml, lch } from "@/lib/scenes/svg-kit";

const visit = [
  { id: "ironbridge", stage: "SAVED" },
  { id: "nimbus", stage: "PREPARING" },
  { id: "kestrel", stage: "REJECTED" },
  { id: "vantage", stage: "APPLIED" },
  { id: "vertex", stage: "APPLIED" },
  { id: "meridian", stage: "INTERVIEW" },
  { id: "polaris", stage: "INTERVIEW" },
  { id: "lumen", stage: "OFFER" },
];

describe("home scene model", () => {
  it("draws one figure per application, grouped in the order of the journey", () => {
    const model = buildSceneModel({ applications: [...visit].reverse(), sentTotal: 6, focusApplicationId: "meridian" });
    expect(model.slots.map((slot) => slot.stage)).toEqual(["SAVED", "PREPARING", "REJECTED", "APPLIED", "APPLIED", "INTERVIEW", "INTERVIEW", "OFFER"]);
    expect(model.groups.map((group) => group.label)).toEqual(["Sauvegardée", "En préparation", "Refusée", "2 envoyées", "2 entretiens", "Offre"]);
    expect(model.sentSpan).toEqual({ first: 2, last: 7 });
    expect(model.slots.find((slot) => slot.focus)?.applicationId).toBe("meridian");
  });

  it("thins a long list out but keeps every status and the real counts", () => {
    const many = [
      ...Array.from({ length: 30 }, (_, index) => ({ id: `applied-${index}`, stage: "APPLIED" })),
      { id: "saved", stage: "SAVED" },
      { id: "offer", stage: "OFFER" },
      { id: "archived", stage: "ARCHIVED" },
      { id: "focus", stage: "APPLIED" },
    ];
    const model = buildSceneModel({ applications: many, sentTotal: 32, focusApplicationId: "focus" });
    expect(model.slots).toHaveLength(8);
    expect(model.groups.map((group) => [group.stage, group.count])).toEqual([
      ["SAVED", 1],
      ["APPLIED", 31],
      ["OFFER", 1],
    ]);
    expect(model.groups[1].label).toBe("31 envoyées");
    // The application the hero talks about is always among the figures.
    expect(model.slots.some((slot) => slot.applicationId === "focus" && slot.focus)).toBe(true);
  });

  it("shares the room in proportion, one at least per status", () => {
    expect(shareSlots([1, 0, 20, 5], 8)).toEqual([1, 0, 5, 2]);
    expect(shareSlots([2, 1], 8)).toEqual([2, 1]);
    expect(shareSlots([1, 1, 1, 1, 1, 1], 4)).toHaveLength(6);
  });

  it("says nothing it does not have", () => {
    const empty = buildSceneModel({ applications: [], sentTotal: 0 });
    expect(empty.slots).toEqual([]);
    expect(empty.sentSpan).toBeNull();
    expect(describeScene(empty, "Une jardinière")).toContain("aucune candidature");
    // A focus outside the applications lights nothing.
    expect(buildSceneModel({ applications: visit, sentTotal: 6, focusApplicationId: "elsewhere" }).slots.some((slot) => slot.focus)).toBe(false);
    expect(groupLabel("OFFER", 1)).toBe("Offre");
    expect(groupLabel("INTERVIEW", 3)).toBe("3 entretiens");
  });
});

describe("home scenes", () => {
  it("renders every ambiance, wide and narrow, with unique gradient ids", () => {
    const model = buildSceneModel({ applications: visit, sentTotal: 6, focusApplicationId: "meridian" });
    for (const ambiance of AMBIANCES) {
      const variants = renderHomeScene(ambiance.id, model, { palette: "rose" });
      expect(variants.length).toBe(ambiance.id === "jardin" ? 2 : 1);
      const markup = variants.map((variant) => variant.wide + variant.narrow).join("");
      expect(markup).toContain("6</tspan>");
      expect(markup).not.toContain("Meridian");
      const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("makes every figure of a living scene a plain link, with no tooltip", () => {
    const model = buildSceneModel({ applications: visit, sentTotal: 6, focusApplicationId: "meridian" });
    const details = Object.fromEntries(visit.map(({ id }) => [id, { company: id === "kestrel" ? "Kestrel & <Co>" : id, status: "Envoyée", note: "" }]));
    const living = AMBIANCES.filter((ambiance) => ambiance.liveScene).map((ambiance) => ambiance.id);
    expect(living).toEqual(["souche", "papillons", "cercle", "sommet"]);
    for (const ambiance of living) {
      const [variant] = renderHomeScene(ambiance, model, { palette: "rose", details });
      expect(variant.wide).toContain('role="group"');
      for (const { id } of visit) {
        expect(variant.wide).toContain(`href="/opportunities/${id}" data-app="${id}"`);
      }
      expect(variant.wide).toContain("Kestrel &amp; &lt;Co&gt;");
      expect(variant.wide).not.toContain("data-tip=");
      expect(variant.wide).not.toContain("forest-halo");
      expect(variant.wide).not.toContain("ici, ta prochaine offre");
    }
  });

  it("plants the flag on the summit only for an offer", () => {
    const withOffer = buildSceneModel({ applications: visit, sentTotal: 6 });
    const withoutOffer = buildSceneModel({ applications: visit.filter((application) => application.stage !== "OFFER"), sentTotal: 5 });
    const [climbed] = renderHomeScene("sommet", withOffer, { palette: "rose" });
    const [climbing] = renderHomeScene("sommet", withoutOffer, { palette: "rose" });
    expect(climbed.wide).toContain("alpine-flag");
    expect(climbing.wide).not.toContain("alpine-flag");
    // The signpost at the camp counts what was sent.
    expect(climbing.wide).toContain("<tspan>5</tspan> envoyées");
  });

  it("serves trunk pictures drawn from the current code", () => {
    for (const ambiance of ["souche", "papillons", "cercle"] as const) {
      for (const side of ["left", "right"] as const) {
        const onDisk = readFileSync(join(process.cwd(), "public", "ambiance", trunkFile(ambiance, side)), "utf8");
        // Out of date: run `npx tsx scripts/draw-trunks.ts`.
        expect(onDisk).toBe(drawTrunk(ambiance, side).still);
      }
    }
  });

  it("escapes text placed in the markup", () => {
    expect(escapeXml('<b>"A&B"</b>')).toBe("&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;");
  });

  it("draws the same picture twice", () => {
    const first = createRandom(7);
    const second = createRandom(7);
    expect([first.next(), first.next()]).toEqual([second.next(), second.next()]);
    expect(lch(0.62, 0.11, 150)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("ambiance", () => {
  it("falls back on the garden", () => {
    expect(resolveAmbiance("cercle")).toBe("cercle");
    expect(resolveAmbiance("sommet")).toBe("sommet");
    expect(resolveAmbiance("disco")).toBe("jardin");
    expect(resolveAmbiance(null)).toBe("jardin");
  });
});
