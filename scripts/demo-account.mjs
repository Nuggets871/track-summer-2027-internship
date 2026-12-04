/**
 * Seeds a realistic account for looking at the interface: a few
 * applications at different stages, some progress and a streak. Local use
 * only, run with `node scripts/demo-account.mjs`.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password.ts";

const prisma = new PrismaClient();
const email = process.env.DEMO_EMAIL || "demo@example.com";
const password = process.env.DEMO_PASSWORD || "demo1234";

const daysAgo = (n) => {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return date;
};
const daysAhead = (n) => daysAgo(-n);

const user = await prisma.user.upsert({
  where: { email },
  update: {},
  create: {
    email,
    passwordHash: await hashPassword(password),
    emailVerifiedAt: new Date(),
    name: "Camille Durand",
    firstName: "Camille",
    headline: "Étudiante en finance, recherche un stage à l'étranger",
    skills: JSON.stringify(["Excel", "Python", "Financial Modeling"]),
    languages: JSON.stringify([{ language: "Français", level: "NATIVE" }, { language: "Anglais", level: "FLUENT" }]),
    experiences: JSON.stringify([]),
    educationHistory: JSON.stringify([]),
    projects: JSON.stringify([]),
    cvRawText: "CV de démonstration",
    xp: 210,
    currentStreak: 4,
    longestStreak: 6,
    lastActiveDay: new Date().toISOString().slice(0, 10),
    settings: { create: { weeklyGoal: 5 } },
  },
});

const stages = await prisma.pipelineStage.findMany();
const stage = (key) => stages.find((s) => s.key === key);

const existing = await prisma.application.count({ where: { userId: user.id } });
if (existing === 0) {
  const rows = [
    { company: "Meridian Bank", title: "Summer Analyst M&A", stage: "INTERVIEW", applied: 12, next: 0, nextAction: "Préparer l'entretien", score: 82 },
    { company: "Northwind Tech", title: "Stage Data Analyst", stage: "APPLIED", applied: 5, next: -2, nextAction: "Relancer", score: 74 },
    { company: "Atlas Partners", title: "Stage Corporate Finance", stage: "PREPARING", applied: null, deadline: 2, score: 68 },
    { company: "Kestrel Consulting", title: "Business Analyst Intern", stage: "APPLIED", applied: 20, next: null, score: 61 },
    { company: "Lumen Studio", title: "Stage Produit", stage: "REJECTED", applied: 30, next: null, score: 55 },
  ];

  for (const row of rows) {
    const company = await prisma.company.upsert({ where: { id: `demo-${row.company}` }, update: {}, create: { id: `demo-${row.company}`, name: row.company } });
    const application = await prisma.application.create({
      data: {
        userId: user.id,
        title: row.title,
        companyId: company.id,
        statusId: stage(row.stage).id,
        appliedAt: row.applied === null ? null : daysAgo(row.applied),
        deadline: row.deadline ? daysAhead(row.deadline) : null,
        nextAction: row.nextAction ?? null,
        nextActionDate: row.next === null || row.next === undefined ? null : daysAhead(row.next),
        followUpAt: row.applied === null ? null : daysAgo(row.applied - 7),
        discoveredAt: daysAgo((row.applied ?? 3) + 3),
        updatedAt: daysAgo(row.applied ?? 1),
      },
    });
    await prisma.jobAnalysis.create({
      data: {
        applicationId: application.id,
        extractionMethod: "MANUAL_PASTE",
        matchScore: row.score,
      },
    });
  }

  for (let i = 0; i < 4; i += 1) {
    const day = daysAgo(i).toISOString().slice(0, 10);
    await prisma.dailyActivity.upsert({
      where: { userId_day: { userId: user.id, day } },
      create: { userId: user.id, day, xp: 20, actions: 1 },
      update: {},
    });
  }
}

console.log(`Compte de démonstration prêt : ${email} / ${password}`);
await prisma.$disconnect();
