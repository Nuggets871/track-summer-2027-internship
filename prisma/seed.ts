/**
 * Demo data seed. Everything created here is flagged `isDemo: true` wherever
 * the schema allows it, and is described in the UI as fictional sample data
 * — never presented as the user's real applications. Use the
 * "Supprimer les données de démo" button in Settings > Données & backup to
 * wipe it once you start tracking your own search.
 */
import { PrismaClient } from "@prisma/client";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { DEFAULT_PIPELINE_STAGES, DEFAULT_CURRENCIES, DEFAULT_MATCH_WEIGHTS } from "../src/lib/constants";
import { computeJobMatch, computeEligibility } from "../src/lib/job-matching";
import { extractTextFromCvFile } from "../src/lib/cv-file-text";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient();

function daysFromNow(n: number) {
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
}

const DEMO_PROFILE = {
  firstName: "Alex",
  lastName: "Martin",
  email: "alex.martin@example.com",
  phone: "+33 6 12 34 56 78",
  educationLevel: "MASTER",
  fieldOfStudy: "Finance",
  graduationYear: 2027,
  yearsOfExperience: 1,
  skills: ["Excel", "PowerPoint", "Financial Modeling", "Valorisation", "Python"],
  languages: [
    { language: "Français", level: "NATIVE" },
    { language: "Anglais", level: "FLUENT" },
    { language: "Espagnol", level: "INTERMEDIATE" },
  ],
  experiences: [
    {
      title: "Stagiaire Corporate Finance",
      company: "Atlas Partners",
      startDate: "2025-06",
      endDate: "2025-08",
      description: "Analyse financière et préparation de mémos d'investissement pour des opérations de M&A.",
    },
  ],
  workAuthorization: "Citoyen UE — droit de travailler sans visa dans l'UE/EEE. À vérifier au cas par cas ailleurs.",
  availabilityNote: "Disponible pour un stage de 3 à 6 mois à partir de l'été 2027.",
};

async function main() {
  console.log("🌱 Seeding database...");

  // 0. Admin account ------------------------------------------------------
  // An empty account flagged as administrator, so anything role-dependent can
  // be tried without touching the demo data. It is created once: an existing
  // account with this address is never overwritten.
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() || "admin@stage-copilot.test";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "admin1234";

  if (!(await prisma.user.findUnique({ where: { email: adminEmail } }))) {
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: await hashPassword(adminPassword),
        emailVerifiedAt: new Date(),
        name: "Claire Dupont",
        firstName: "Claire",
        lastName: "Dupont",
        // A filled headline is what keeps the first-run page away: these
        // accounts exist to compare roles, not to walk the onboarding again.
        headline: "Compte de test administrateur",
        isAdmin: true,
        settings: { create: {} },
      },
    });
    console.log("👑 Compte administrateur créé.");
  }

  // 0b. Member account ----------------------------------------------------
  // The counterpart of the admin: a normal account, with a known password, so
  // every screen can be compared side by side. Empty on purpose; the demo
  // account below is the one carrying sample data.
  const memberEmail = process.env.SEED_MEMBER_EMAIL?.trim().toLowerCase() || "membre@stage-copilot.test";
  const memberPassword = process.env.SEED_MEMBER_PASSWORD || "membre1234";

  if (!(await prisma.user.findUnique({ where: { email: memberEmail } }))) {
    await prisma.user.create({
      data: {
        email: memberEmail,
        passwordHash: await hashPassword(memberPassword),
        emailVerifiedAt: new Date(),
        name: "Marc Petit",
        firstName: "Marc",
        lastName: "Petit",
        headline: "Compte de test membre",
        isAdmin: false,
        settings: { create: {} },
      },
    });
    console.log("🙋 Compte membre créé.");
  }

  // 1. Demo account -------------------------------------------------------
  // A real account, so the demo data can be explored by signing in. The
  // password is printed at the end and is meant for local use only.
  const demoEmail = process.env.SEED_EMAIL?.trim().toLowerCase() || DEMO_PROFILE.email;
  const demoPassword = process.env.SEED_PASSWORD || "demo1234";
  const demoProfileData = {
    name: `${DEMO_PROFILE.firstName} ${DEMO_PROFILE.lastName}`,
    firstName: DEMO_PROFILE.firstName,
    lastName: DEMO_PROFILE.lastName,
    phone: DEMO_PROFILE.phone,
    educationLevel: DEMO_PROFILE.educationLevel,
    fieldOfStudy: DEMO_PROFILE.fieldOfStudy,
    graduationYear: DEMO_PROFILE.graduationYear,
    yearsOfExperience: DEMO_PROFILE.yearsOfExperience,
    skills: JSON.stringify(DEMO_PROFILE.skills),
    languages: JSON.stringify(DEMO_PROFILE.languages),
    experiences: JSON.stringify(DEMO_PROFILE.experiences),
    workAuthorization: DEMO_PROFILE.workAuthorization,
    availabilityNote: DEMO_PROFILE.availabilityNote,
  };

  const existingUser = await prisma.user.findUnique({ where: { email: demoEmail } });
  const profileRow = existingUser
    ? // Never overwrite a real account that happens to use this address.
      existingUser
    : await prisma.user.create({
        data: {
          email: demoEmail,
          passwordHash: await hashPassword(demoPassword),
          emailVerifiedAt: new Date(),
          isAdmin: false,
          ...demoProfileData,
          settings: {
            create: {
              preferredCurrencies: JSON.stringify(DEFAULT_CURRENCIES),
              preferredCountries: JSON.stringify(["Royaume-Uni", "Singapour", "Suisse"]),
              preferredSectors: JSON.stringify(["Finance", "Tech", "Conseil"]),
            },
          },
        },
      });
  const userId = profileRow.id;

  // 2b. Reference cover letter — if a local file was dropped in local-assets/,
  // import its text into the profile. Local-only data: the folder is
  // gitignored, so this step is simply skipped when the file is absent. In
  // Docker, the equivalent step runs at container start (see Dockerfile).
  const referencePath = path.join(process.cwd(), "local-assets", "reference-cover-letter.pdf");
  if (existsSync(referencePath) && !profileRow.coverLetterReference) {
    try {
      const referenceText = await extractTextFromCvFile(readFileSync(referencePath), "reference-cover-letter.pdf", "application/pdf");
      if (referenceText.trim()) {
        const referenceDocument = await prisma.document.create({
          data: {
            userId,
            name: "Lettre de motivation de référence",
            category: "COVER_LETTER",
            version: "v1",
            filePath: "reference-cover-letter.pdf",
            fileSize: readFileSync(referencePath).length,
            mimeType: "application/pdf",
          },
        });
        await prisma.user.update({
          where: { id: userId },
          data: { coverLetterReference: referenceText, coverLetterReferenceDocumentId: referenceDocument.id },
        });
        console.log("✉️  Lettre de motivation de référence importée depuis local-assets/.");
      }
    } catch (error) {
      console.warn("Lettre de référence non importée :", error instanceof Error ? error.message : error);
    }
  }

  // 3. Pipeline stages (7 statuses) ----------------------------------------
  const existingStages = await prisma.pipelineStage.count({ where: { kind: "APPLICATION" } });
  if (existingStages === 0) {
    await prisma.pipelineStage.createMany({
      data: DEFAULT_PIPELINE_STAGES.map((s) => ({ ...s, isSystem: true, kind: "APPLICATION" })),
    });
  }
  const stages = await prisma.pipelineStage.findMany({ where: { kind: "APPLICATION" } });
  const stage = (key: string) => stages.find((s) => s.key === key)!.id;

  // 4. Countries ------------------------------------------------------------
  const countryDefs = [
    { name: "Royaume-Uni" },
    { name: "Singapour" },
    { name: "Suisse" },
    { name: "Allemagne" },
    { name: "Pays-Bas" },
    { name: "États-Unis" },
    { name: "Canada" },
  ];
  const countries: Record<string, string> = {};
  for (const c of countryDefs) {
    const country = await prisma.country.upsert({
      where: { name: c.name },
      create: { name: c.name },
      update: {},
    });
    countries[c.name] = country.id;
  }
  for (const [countryName, cityName] of [
    ["Royaume-Uni", "Londres"],
    ["Suisse", "Zurich"],
    ["Singapour", "Singapour"],
    ["Allemagne", "Berlin"],
    ["Pays-Bas", "Amsterdam"],
    ["États-Unis", "San Francisco"],
    ["Canada", "Toronto"],
  ]) {
    await prisma.city.upsert({
      where: { name_countryId: { name: cityName, countryId: countries[countryName] } },
      create: { name: cityName, countryId: countries[countryName] },
      update: {},
    });
  }
  const cities = await prisma.city.findMany();
  const cityId = (name: string) => cities.find((c) => c.name === name)?.id;

  // 5. Companies --------------------------------------------------------------
  const companyDefs = [
    { name: "Meridian Bank International", country: "Royaume-Uni", sector: "Finance" },
    { name: "Polaris FinTech", country: "Suisse", sector: "Finance" },
    { name: "Vertex Analytics", country: "Singapour", sector: "Tech" },
    { name: "Vantage Point Consulting", country: "Royaume-Uni", sector: "Conseil" },
    { name: "Nimbus Cloud Systems", country: "Pays-Bas", sector: "Tech" },
    { name: "Ironbridge Engineering", country: "Allemagne", sector: "Industrie" },
    { name: "Lumen Digital Ventures", country: "Canada", sector: "Tech" },
    { name: "Kestrel Aerospace", country: "États-Unis", sector: "Aérospatial" },
  ];
  const companies: Record<string, string> = {};
  for (const c of companyDefs) {
    const company = await prisma.company.create({
      data: { name: c.name, countryId: countries[c.country], sector: c.sector, isDemo: true },
    });
    companies[c.name] = company.id;
  }

  // 6. Applications (opportunities), spanning the 7 statuses ------------------
  type AppDef = {
    title: string;
    company: string;
    country: string;
    city?: string;
    sector: string;
    source: string;
    statusKey: string;
    discovered: number;
    applied?: number;
    deadline?: number;
    salary?: number;
    currency?: string;
    nextAction?: string;
    nextActionDays?: number;
    jobUrl?: string;
    withAnalysis?: { requiredSkills: string[]; requiredLanguages: string[]; requiredEducationLevel: string; requiredExperienceYears: number; rawText: string };
  };

  const appDefs: AppDef[] = [
    {
      title: "Summer Analyst — M&A",
      company: "Meridian Bank International",
      country: "Royaume-Uni",
      city: "Londres",
      sector: "Finance",
      source: "Lien d'offre",
      statusKey: "INTERVIEW",
      discovered: -70,
      applied: -55,
      deadline: 5,
      salary: 4500,
      currency: "GBP",
      jobUrl: "https://meridianbankinternational.example.com/careers/intern",
      withAnalysis: {
        requiredSkills: ["Excel", "Financial Modeling", "PowerPoint", "Python", "Bloomberg"],
        requiredLanguages: ["Anglais"],
        requiredEducationLevel: "MASTER",
        requiredExperienceYears: 0,
        rawText:
          "Summer Analyst — M&A at Meridian Bank International, London. Responsibilities: support live M&A transactions, build financial models, prepare client presentations. Qualifications: Master's degree, strong Excel and PowerPoint skills, Python a plus, fluent English required. Graduating between 2027 and 2028.",
      },
    },
    {
      title: "Summer Intern — Payments Product",
      company: "Polaris FinTech",
      country: "Suisse",
      city: "Zurich",
      sector: "Finance",
      source: "Lien d'offre",
      statusKey: "INTERVIEW",
      discovered: -60,
      applied: -45,
      deadline: 12,
      salary: 5200,
      currency: "CHF",
      withAnalysis: {
        requiredSkills: ["Excel", "Python", "SQL"],
        requiredLanguages: ["Anglais"],
        requiredEducationLevel: "MASTER",
        requiredExperienceYears: 0,
        rawText: "Summer intern for our payments product team. Excel, Python and SQL skills expected. Fluent English required.",
      },
    },
    {
      title: "Data Science Intern",
      company: "Vertex Analytics",
      country: "Singapour",
      city: "Singapour",
      sector: "Tech",
      source: "Candidature spontanée",
      statusKey: "APPLIED",
      discovered: -40,
      applied: -20,
      deadline: 8,
      salary: 3800,
      currency: "SGD",
    },
    {
      title: "Strategy Intern",
      company: "Vantage Point Consulting",
      country: "Royaume-Uni",
      city: "Londres",
      sector: "Conseil",
      source: "Événement / salon",
      statusKey: "APPLIED",
      discovered: -35,
      applied: -18,
      deadline: 20,
      salary: 4000,
      currency: "GBP",
    },
    {
      title: "Software Engineering Intern",
      company: "Nimbus Cloud Systems",
      country: "Pays-Bas",
      city: "Amsterdam",
      sector: "Tech",
      source: "Lien d'offre",
      statusKey: "PREPARING",
      discovered: -10,
      nextAction: "Finir la lettre de motivation",
      nextActionDays: 1,
    },
    {
      title: "Automation Engineering Intern",
      company: "Ironbridge Engineering",
      country: "Allemagne",
      city: "Berlin",
      sector: "Industrie",
      source: "Site entreprise",
      statusKey: "SAVED",
      discovered: -3,
    },
    {
      title: "Growth & Ops Intern",
      company: "Lumen Digital Ventures",
      country: "Canada",
      city: "Toronto",
      sector: "Tech",
      source: "Networking",
      statusKey: "OFFER",
      discovered: -90,
      applied: -70,
      salary: 3600,
      currency: "CAD",
    },
    {
      title: "Propulsion Systems Intern",
      company: "Kestrel Aerospace",
      country: "États-Unis",
      city: "San Francisco",
      sector: "Aérospatial",
      source: "Job board",
      statusKey: "REJECTED",
      discovered: -80,
      applied: -60,
    },
  ];

  const applications: Record<string, string> = {};
  for (const a of appDefs) {
    const app = await prisma.application.create({
      data: {
        userId,
        title: a.title,
        companyId: companies[a.company],
        countryId: countries[a.country],
        cityId: a.city ? cityId(a.city) : undefined,
        sector: a.sector,
        jobUrl: a.jobUrl,
        source: a.source,
        discoveredAt: daysFromNow(a.discovered),
        appliedAt: a.applied !== undefined ? daysFromNow(a.applied) : null,
        deadline: a.deadline !== undefined ? daysFromNow(a.deadline) : null,
        salaryAmount: a.salary,
        salaryCurrency: a.currency ?? "EUR",
        statusId: stage(a.statusKey),
        nextAction: a.nextAction,
        nextActionDate: a.nextActionDays !== undefined ? daysFromNow(a.nextActionDays) : null,
        lastInteractionAt: daysFromNow((a.applied ?? a.discovered) + 3),
        isDemo: true,
      },
    });
    applications[a.title] = app.id;

    if (a.withAnalysis) {
      const match = computeJobMatch(
        {
          educationLevel: DEMO_PROFILE.educationLevel,
          graduationYear: DEMO_PROFILE.graduationYear,
          yearsOfExperience: DEMO_PROFILE.yearsOfExperience,
          skills: DEMO_PROFILE.skills,
          languages: DEMO_PROFILE.languages,
          workAuthorization: DEMO_PROFILE.workAuthorization,
          availabilityNote: DEMO_PROFILE.availabilityNote,
        },
        { ...a.withAnalysis, countryName: a.country, remoteType: null, sector: a.sector },
        DEFAULT_MATCH_WEIGHTS,
        { preferredCountries: ["Royaume-Uni", "Singapour", "Suisse"], preferredSectors: ["Finance", "Tech", "Conseil"] },
      );
      const eligibility = computeEligibility(
        {
          educationLevel: DEMO_PROFILE.educationLevel,
          graduationYear: DEMO_PROFILE.graduationYear,
          yearsOfExperience: DEMO_PROFILE.yearsOfExperience,
          skills: DEMO_PROFILE.skills,
          languages: DEMO_PROFILE.languages,
          workAuthorization: DEMO_PROFILE.workAuthorization,
          availabilityNote: DEMO_PROFILE.availabilityNote,
        },
        { ...a.withAnalysis, countryName: a.country, remoteType: null, sector: a.sector },
      );

      await prisma.jobAnalysis.create({
        data: {
          applicationId: app.id,
          sourceUrl: a.jobUrl,
          extractionMethod: "STRUCTURED_DATA",
          rawExtractedText: a.withAnalysis.rawText,
          requiredSkills: JSON.stringify(a.withAnalysis.requiredSkills),
          requiredLanguages: JSON.stringify(a.withAnalysis.requiredLanguages),
          requiredEducationLevel: a.withAnalysis.requiredEducationLevel,
          requiredExperienceYears: a.withAnalysis.requiredExperienceYears,
          contractType: "Stage / Internship",
          matchScore: match.total,
          matchBreakdown: JSON.stringify(match.factors),
          strengths: JSON.stringify(match.strengths),
          watchouts: JSON.stringify(match.watchouts),
          missingSkills: JSON.stringify(match.missingSkills),
          recommendation: match.recommendation,
          eligibilityStatus: eligibility.status,
          eligibilityNotes: JSON.stringify(eligibility.notes),
          profileUpdatedAtSnapshot: new Date(),
        },
      });
    }
  }

  // 6b. Demo activity — the calendar heatmap reads this timeline. Spread the
  // events over the last three months so the graph has real relief.
  const demoActivities: { app: string; type: string; days: number; summary: string }[] = [
    { app: "Propulsion Systems Intern", type: "CREATED", days: -80, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Propulsion Systems Intern", type: "APPLIED", days: -60, summary: "Candidature envoyée — relance planifiée dans 7 jours" },
    { app: "Growth & Ops Intern", type: "CREATED", days: -90, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Growth & Ops Intern", type: "APPLIED", days: -70, summary: "Candidature envoyée — relance planifiée dans 7 jours" },
    { app: "Growth & Ops Intern", type: "STATUS_CHANGE", days: -30, summary: "Statut : Envoyée → Offre" },
    { app: "Summer Analyst — M&A", type: "CREATED", days: -70, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Summer Analyst — M&A", type: "STATUS_CHANGE", days: -66, summary: "Statut : Sauvegardée → En préparation" },
    { app: "Summer Analyst — M&A", type: "COVER_LETTER", days: -64, summary: "Lettre de motivation générée par l'IA" },
    { app: "Summer Analyst — M&A", type: "CV", days: -63, summary: "CV adapté généré par l'IA" },
    { app: "Summer Analyst — M&A", type: "APPLIED", days: -55, summary: "Candidature envoyée — relance planifiée dans 7 jours" },
    { app: "Summer Analyst — M&A", type: "FOLLOW_UP", days: -48, summary: "Relance envoyée à Meridian Bank International" },
    { app: "Summer Analyst — M&A", type: "STATUS_CHANGE", days: -20, summary: "Statut : Envoyée → Entretien" },
    { app: "Summer Analyst — M&A", type: "INTERVIEW_PREP", days: -6, summary: "Préparation d'entretien générée" },
    { app: "Summer Intern — Payments Product", type: "CREATED", days: -60, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Summer Intern — Payments Product", type: "APPLIED", days: -45, summary: "Candidature envoyée — relance planifiée dans 7 jours" },
    { app: "Summer Intern — Payments Product", type: "NOTE", days: -38, summary: "Note ajoutée : relancer le recruteur si pas de réponse" },
    { app: "Summer Intern — Payments Product", type: "STATUS_CHANGE", days: -12, summary: "Statut : Envoyée → Entretien" },
    { app: "Summer Intern — Payments Product", type: "INTERVIEW_PREP", days: -4, summary: "Préparation d'entretien générée" },
    { app: "Data Science Intern", type: "CREATED", days: -40, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Data Science Intern", type: "COVER_LETTER", days: -28, summary: "Lettre de motivation générée par l'IA" },
    { app: "Data Science Intern", type: "APPLIED", days: -20, summary: "Candidature envoyée — relance planifiée dans 7 jours" },
    { app: "Strategy Intern", type: "CREATED", days: -35, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Strategy Intern", type: "APPLIED", days: -18, summary: "Candidature envoyée — relance planifiée dans 7 jours" },
    { app: "Strategy Intern", type: "FOLLOW_UP", days: -9, summary: "Relance envoyée à Vantage Point Consulting" },
    { app: "Software Engineering Intern", type: "CREATED", days: -10, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Software Engineering Intern", type: "NOTE", days: -7, summary: "Note ajoutée : finir la lettre de motivation" },
    { app: "Growth & Ops Intern", type: "NOTE", days: -5, summary: "Note ajoutée : comparer l'offre avec les autres pistes" },
    { app: "Software Engineering Intern", type: "DOCUMENT", days: -3, summary: "Document ajouté : CV_Alex_Martin" },
    { app: "Data Science Intern", type: "NOTE", days: -2, summary: "Note ajoutée : vérifier les prérequis SQL" },
    { app: "Automation Engineering Intern", type: "CREATED", days: -3, summary: "Opportunité ajoutée depuis un lien d'offre" },
    { app: "Software Engineering Intern", type: "STATUS_CHANGE", days: -1, summary: "Statut : Sauvegardée → En préparation" },
    { app: "Summer Analyst — M&A", type: "DOCUMENT", days: 0, summary: "Document ajouté : notes d'entretien" },
    { app: "Summer Intern — Payments Product", type: "NOTE", days: 0, summary: "Note ajoutée : préparer la présentation produit" },
  ];
  for (const activity of demoActivities) {
    const applicationId = applications[activity.app];
    if (!applicationId) continue;
    await prisma.activity.create({
      data: {
        applicationId,
        type: activity.type,
        summary: activity.summary,
        createdAt: daysFromNow(activity.days),
      },
    });
  }

  // 7. A demo CV + cover letter, so Profile/Opportunity pages aren't empty --
  const uploadsDir = path.join(process.cwd(), "uploads");
  mkdirSync(uploadsDir, { recursive: true });
  const cvText = `Alex Martin
alex.martin@example.com — +33 6 12 34 56 78

Formation
Master Finance, 2027 (en cours)

Expérience
Stagiaire Corporate Finance — Atlas Partners (juin-août 2025)
Analyse financière et préparation de mémos d'investissement pour des opérations de M&A.

Compétences : Excel, PowerPoint, Financial Modeling, Valorisation, Python
Langues : Français (natif), Anglais (courant), Espagnol (intermédiaire)`;
  writeFileSync(path.join(uploadsDir, "demo-cv.txt"), cvText, "utf-8");
  const cvDocument = await prisma.document.create({
    data: { userId, name: "CV_Alex_Martin", category: "CV", version: "v1", filePath: "demo-cv.txt", fileSize: Buffer.byteLength(cvText), mimeType: "text/plain" },
  });
  await prisma.user.update({ where: { id: userId }, data: { cvDocumentId: cvDocument.id, cvRawText: cvText, cvParsedAt: new Date() } });

  await prisma.coverLetter.create({
    data: {
      applicationId: applications["Summer Analyst — M&A"],
      companyId: companies["Meridian Bank International"],
      status: "READY",
      version: "v1",
      tone: "PROFESSIONAL",
      language: "FR",
      content:
        "Madame, Monsieur,\n\nJe me permets de vous adresser ma candidature pour le poste de Summer Analyst — M&A au sein de Meridian Bank International.\n\nMon profil correspond particulièrement bien à cette offre, notamment grâce à mes compétences en Excel, Financial Modeling et Python. Ma formation en Finance m'a permis de développer une solide compréhension des mécaniques de valorisation et de modélisation financière.\n\nJe serais ravi d'échanger avec vous pour vous présenter plus en détail ma motivation.\n\nCordialement,",
      personalizedElements: "Excel, Financial Modeling, Python",
    },
  });

  await prisma.generatedCv.create({
    data: {
      applicationId: applications["Summer Analyst — M&A"],
      companyId: companies["Meridian Bank International"],
      status: "READY",
      version: "v1",
      language: "FR",
      personalizedElements: "Excel, Financial Modeling, Python",
      content: JSON.stringify({
        headline: "Élève en Master Finance - objectif Summer Analyst M&A",
        summary:
          "Élève en Master Finance, avec une première expérience en corporate finance. Solide base en modélisation financière et en analyse d'opérations de M&A.",
        sections: [
          {
            title: "Expérience professionnelle",
            entries: [
              {
                heading: "Stagiaire Corporate Finance - Atlas Partners",
                meta: "Juin - Août 2025 · Paris",
                bullets: [
                  "Analysé des sociétés cibles et préparé des mémos d'investissement pour des opérations de M&A.",
                  "Construit des modèles de valorisation (DCF, comparables) sous Excel pour appuyer les recommandations.",
                ],
                tags: ["Excel", "Financial Modeling", "Valorisation"],
              },
            ],
          },
          {
            title: "Formation",
            entries: [{ heading: "Master Finance - CPE Lyon", meta: "2025 - 2027 (en cours)", bullets: [], tags: [] }],
          },
          {
            title: "Compétences",
            entries: [{ heading: "", meta: null, bullets: [], tags: ["Excel", "PowerPoint", "Financial Modeling", "Valorisation", "Python"] }],
          },
          {
            title: "Langues",
            entries: [{ heading: "", meta: null, bullets: ["Français - Natif", "Anglais - Courant", "Espagnol - Intermédiaire"], tags: [] }],
          },
        ],
      }),
    },
  });

  console.log("✅ Seed terminé.");
  console.log("   Comptes de test :");
  console.log(`     admin  (admin)  ${adminEmail} / ${adminPassword}`);
  console.log(`     membre (normal) ${memberEmail} / ${memberPassword}`);
  console.log(`     démo   (données d'exemple, créé par ce seed) ${demoEmail} / ${demoPassword}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
