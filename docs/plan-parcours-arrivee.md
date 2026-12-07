# Plan : parcours d'arrivée de Stage Copilot

Objectif : qu'un étudiant qui découvre le site obtienne **sa première candidature prête** (une offre analysée, une lettre et un CV générés) dans sa première session, sans se perdre ni buter sur la clé d'IA.

Ce plan s'exécute par phases, chacune sur sa propre branche partie de `develop` (règles git d'`AGENTS.md`). Chaque phase peut être confiée à une session séparée : elle cite les fichiers à lire et ses critères de fin.

## Décisions prises (2026-12-06)

- **Public** : ouvert. N'importe quel étudiant peut arriver sur le site sans explication.
- **Premier succès** : une candidature prête, c'est-à-dire une offre ajoutée avec son score, une lettre et un CV générés.
- **Registre** : tutoiement partout, y compris connexion, inscription et emails.
- **IA** : chaque utilisateur fournit sa propre clé (BYOK, colonnes `aiProvider`, `aiApiKey`, `aiModel`, `aiBaseUrl` de `Setting`).

## État actuel (constaté sur un compte neuf)

| Étape | Ce qui se passe | Fichiers |
|---|---|---|
| Inscription | Vouvoiement. Demande « Nom » (« Prénom Nom ») en un champ, que le profil redemande ensuite en deux. Aucune promesse concrète. | `src/app/(auth)/inscription/sign-up-form.tsx`, `src/lib/auth/actions.ts` (redirige vers `/profile`, ligne 129) |
| Après inscription | Arrivée sur « Mon profil » : 4 parties, 16 champs, 0/16, sans accueil. « Remplir depuis mon CV » n'est qu'un bouton secondaire. | `src/app/(app)/profile/page.tsx`, `src/components/profile/profile-form.tsx`, `cv-entry-button.tsx` |
| Clé d'IA | Demandée nulle part dans le parcours. On la découvre par un message d'erreur (« Configure une clé IA dans Paramètres > IA »). | `src/components/settings/ai-settings-form.tsx`, `src/lib/actions/ai-settings.ts` |
| Accueil d'un compte neuf | Tout à zéro (objectif 0/5, niveau 1, série 0, deux blocs vides). Trois appels à l'action en concurrence. La liste « Pour bien démarrer » parle du profil, du CV et de la lettre de référence, pas de la candidature. | `src/app/(app)/page.tsx`, `src/lib/data/home.ts` |
| Connexion | Correcte (« Oublié ? », retour vers la page demandée). Vouvoiement. Boucle de redirections si un cookie de session est périmé. | `src/app/(auth)/connexion/sign-in-form.tsx`, `src/proxy.ts`, `src/lib/auth/dal.ts` |
| Reste d'un ancien onboarding | La route `/bienvenue` (« Connecter une clé IA et importer un CV ») redirige vers `/profile`. Trois illustrations orphelines : `ai-key-illustration.tsx`, `cv-illustration.tsx`, `cv-scanning-illustration.tsx`. | `src/app/(onboarding)/` |

Ce qui existe déjà et sera réutilisé :

- import de CV par règles, enrichi par l'IA si une clé existe : `uploadAndParseCv`, `enrichCvWithAI`, `applyCvToProfile` (`src/lib/actions/profile.ts`), panneau `cv-import-panel.tsx` ;
- configuration et **test en direct** de la clé : `saveAiConfig`, `testAiConnection`, `getAiKeyStatus` (`src/lib/actions/ai-settings.ts`), catalogue des fournisseurs avec un conseil pour chacun (`src/lib/ai/catalog.ts`) ;
- import d'offre, qui fonctionne sans IA (score par règles) : `src/lib/actions/job-import.ts`, `src/components/job-import/` ;
- génération : `generateCoverLetterForApplication`, `generateCvForApplication` (`src/lib/actions/ai-actions.ts`) ;
- XP et série : `src/lib/progress/award.ts` (`OFFER_ADDED`, `DOCUMENT_GENERATED`, `APPLIED`...).

## Parcours cible

```
Inscription ──> /bienvenue (4 étapes, barre de progression, toujours reprenable)
                 1. Ton CV            importer, vérifier l'essentiel
                 2. Ton assistant IA  choisir, coller la clé, tester (passable)
                 3. Ta première offre coller le lien, voir le score
                 4. Ta candidature    générer lettre + CV, célébration
             ──> Accueil habituel (checklist tant que le parcours n'est pas fini)
```

### Principes

- **Une seule action principale par écran.** Le reste est secondaire ou masqué.
- **Toujours passable, jamais bloquant** : chaque étape a « Plus tard ». Le parcours reste visible sur l'accueil tant qu'il n'est pas fini.
- **L'état se déduit des données**, pas d'un compteur d'étapes : CV présent (`cvRawText`), clé valide (`getAiKeyStatus`), au moins une offre, au moins une lettre et un CV générés. Seuls deux horodatages sont stockés : fin du parcours et parcours masqué.
- **Le profil complet devient progressif** : plus de formulaire de 16 champs au départ. Les champs manquants sont demandés au moment où ils servent (« Ajoute tes langues : ce score monte de 8 points »).
- **Pas de zéros en vitrine** : niveau, série et objectif de la semaine restent discrets tant que la première candidature n'existe pas.

### Écran par écran

**Inscription** (`/inscription`)
- Titre : « Ta première candidature prête en 10 minutes ». Sous-titre : ce que fait l'outil, en une phrase.
- Champs : Prénom, Email, Mot de passe (8 caractères minimum, bouton Voir). Le prénom remplit `firstName` et `name`.
- Après création : redirection vers `/bienvenue`, plus vers `/profile`.
- Plus tard (phase 9) : « Continuer avec Google » ou lien magique au-dessus du formulaire.

**Étape 1, Ton CV** (`/bienvenue/cv`)
- Grande zone de dépôt (PDF, DOCX), avec l'illustration `cv-illustration.tsx` ; pendant l'analyse, `cv-scanning-illustration.tsx`.
- Après analyse : une relecture courte avec **seulement les champs qui servent au score et aux documents** (titre, formation, compétences, langues, expériences), préremplis et modifiables.
- Sans CV sous la main : « Je n'ai pas mon CV » ouvre une saisie minimale (titre, formation, 3 compétences).
- Fin : « Continuer ».

**Étape 2, Ton assistant IA** (`/bienvenue/ia`), l'étape la plus sensible
- Explication en trois points : pourquoi une clé (« tes lettres et CV sont écrits par une IA que tu choisis »), combien ça coûte (ordre de grandeur pour une candidature, à mesurer et à écrire en clair), et la confidentialité (clé chiffrée, jamais exportée, supprimable à tout moment).
- Fournisseur recommandé en premier : DeepSeek, que le catalogue décrit comme le moins cher pour ces tâches. Les autres sont dans « Autres fournisseurs ».
- Un guide pas à pas : lien direct vers la page de création de clé, ce qu'il faut cliquer, où copier la clé.
- Champ « Colle ta clé », puis test immédiat avec `testAiConnection` : « ✓ Ta clé fonctionne » ou un message clair (clé invalide, crédit épuisé, fournisseur injoignable).
- « Plus tard » : l'étape 3 fonctionne sans clé (score par règles). La clé est redemandée à l'étape 4, au moment où elle devient indispensable.
- Illustration : `ai-key-illustration.tsx`.

**Étape 3, Ta première offre** (`/bienvenue/offre`)
- Reprend le flux d'import existant : coller un lien, ou une description, ou une candidature spontanée.
- Affiche le score (`match-score-card.tsx`) et les 2 ou 3 écarts principaux.

**Étape 4, Ta candidature** (`/bienvenue/candidature`)
- Un bouton : « Générer ma lettre et mon CV ». Sans clé valide, l'étape 2 s'ouvre ici, en panneau, puis la génération reprend.
- Progression visible pendant la génération (deux lignes : lettre, CV).
- Fin : écran de réussite, « Ta candidature est prête », avec un aperçu des deux documents, les XP gagnés, la série qui démarre, et deux suites : « Voir ma candidature » (fiche de l'offre) ou « Ajouter une autre offre ».
- Le parcours est alors marqué fini (`onboardingCompletedAt`).

**Accueil d'un compte qui n'a pas fini le parcours**
- En haut, une seule carte : la checklist des 4 étapes, avec l'étape en cours mise en avant et son bouton.
- Masqués ou réduits : anneau de l'objectif, niveau, série à 0, blocs « Reprendre » et « Tes chiffres » vides.
- La carte « Pour bien démarrer » actuelle est remplacée par cette checklist. La lettre de référence devient une suggestion après la première candidature.

**Connexion**
- Tutoiement (« Content de te revoir »).
- Après connexion : vers `/bienvenue` si le parcours n'est ni fini ni masqué, sinon vers la page demandée ou l'accueil. Remplace la règle actuelle `hasNoProfileContent`, ligne 189 de `src/lib/auth/actions.ts`.

## Modèle de données

Ajout sur `User` (une migration Prisma, commitée avec le schéma) :

```prisma
/** Set when the first application is ready (letter and CV generated). */
onboardingCompletedAt DateTime?
/** Set when the user hides the onboarding checklist without finishing it. */
onboardingDismissedAt DateTime?
```

L'état détaillé se calcule dans un module unique, `src/lib/onboarding.ts` :

```ts
type OnboardingStep = "cv" | "ai" | "offer" | "application";
type OnboardingState = {
  steps: Record<OnboardingStep, { done: boolean; href: string }>;
  current: OnboardingStep | null; // first step not done
  completed: boolean;              // onboardingCompletedAt set
  dismissed: boolean;
};
export async function getOnboardingState(userId: string): Promise<OnboardingState>;
```

Les comptes existants qui ont déjà une candidature avec lettre et CV reçoivent `onboardingCompletedAt` dans la migration (script de rattrapage), pour ne pas leur montrer le parcours.

## Phases

Chaque phase : une branche, ses tests, `npm run lint`, `npx tsc --noEmit`, `npm test`, puis fusion `--no-ff` dans `develop`. Jamais de push sans demande.

### Phase 0 : corrections préalables (rapides, indépendantes)

| Branche | Contenu | Fin |
|---|---|---|
| `fix/session-perimee` | Une session introuvable en base ne fait plus boucler : `requireUser()` passe par une route hors proxy (sous `/api/auth/`) qui efface le cookie puis redirige vers `/connexion`. | Test : un cookie inconnu mène à `/connexion` en une redirection, cookie supprimé. |
| `fix/select-statut-vide` | Les `Select` de Radix (filtre de statut et statut par ligne sur `/opportunities`) affichent leur valeur. | Capture : « Tous les statuts » et les libellés visibles. |
| `chore/tutoiement-auth` | Tutoiement dans `src/components/auth/*`, `src/app/(auth)/**` et les emails (`src/lib/email*`). | `grep` sans « vous »/« votre » dans ces dossiers, hors citations. |

### Phase 1 : maquettes du parcours

- Sur le canevas https://claude.ai/artifact/FxecyPpGExxfS321rz3Pmp, nouvelle rangée « Parcours d'arrivée », en thème clair (conventions de `docs/maquette-brief.md`).
- Plans : Inscription ; Étape 1 (dépôt, analyse en cours, relecture, sans CV) ; Étape 2 (choix du fournisseur, clé valide, clé invalide) ; Étape 3 (offre collée avec score) ; Étape 4 (génération en cours, réussite) ; Accueil avec la checklist ; une version mobile (390 px) de l'étape 2.
- **Validation par l'utilisateur avant la phase 3.**

### Phase 2 : inscription courte

Branche `feature/inscription-courte`.
- Formulaire : Prénom, Email, Mot de passe ; nouveau titre et sous-titre.
- `signUp` remplit `firstName` et `name`, puis redirige vers `/bienvenue`. Tant que la phase 3 n'est pas fusionnée, `/bienvenue` garde sa redirection vers `/profile`.
- Tests : action `signUp` (champs, redirection), validation zod.

### Phase 3 : socle du parcours

Branche `feature/parcours-arrivee-socle`.
- Migration des deux champs `User`, avec rattrapage des comptes existants.
- `src/lib/onboarding.ts` (`getOnboardingState`), testé sur des comptes fictifs à chaque stade.
- Mise en page `src/app/(onboarding)/bienvenue/layout.tsx` : logo, barre des 4 étapes, « Plus tard » ; page d'index qui redirige vers l'étape en cours.
- Action `dismissOnboarding()`, et la règle de redirection après connexion.
- Fin : un compte neuf arrive sur `/bienvenue/cv` ; un compte fini n'y est jamais renvoyé.

### Phase 4 : étape CV

Branche `feature/parcours-etape-cv`.
- Réutilise `cv-import-panel.tsx` et les actions CV ; ajoute la relecture courte (composant dédié, pas le `profile-form` complet).
- Chemin « Je n'ai pas mon CV ».
- Tests : application d'un CV fictif au profil, passage à l'étape suivante.

### Phase 5 : étape assistant IA

Branche `feature/parcours-etape-ia`.
- Écran guidé, avec le fournisseur recommandé, son guide (lien de création de clé, étapes) et le test en direct.
- Le guide de chaque fournisseur vit dans `src/lib/ai/catalog.ts` (champ `setupSteps` et `keyPageUrl`), pour servir aussi dans Paramètres > IA.
- Mesurer le coût réel d'une candidature (extraction, lettre, CV) avec le fournisseur recommandé, et l'écrire à l'écran.
- Tests : enregistrement et test de clé simulés (fournisseur factice), messages d'erreur.

### Phase 6 : étapes offre et candidature

Branche `feature/parcours-premiere-candidature`.
- Étape 3 : flux d'import existant intégré à l'étape, score affiché.
- Étape 4 : génération des deux documents, ouverture de l'étape IA en panneau si la clé manque, écran de réussite, `onboardingCompletedAt`.
- XP : réutiliser `OFFER_ADDED` et `DOCUMENT_GENERATED` ; ajouter éventuellement une récompense « Première candidature prête ».
- Tests : parcours complet avec IA simulée, reprise après « Plus tard ».

### Phase 7 : accueil et profil progressifs

Branche `feature/accueil-compte-neuf`.
- Checklist unique en haut de l'accueil tant que le parcours n'est pas fini ; gamification discrète à zéro.
- Remplacement de « Pour bien démarrer » (`PROFILE_LESSONS` dans `src/app/(app)/page.tsx`).
- Sur le profil : la progression reste, mais l'import de CV devient l'action principale quand le profil est vide.
- Suggestions contextuelles des champs manquants sur la fiche d'une offre (à partir des écarts du score).

### Phase 8 : finitions

- Version mobile de toutes les étapes, vérifiée par captures (Playwright headless, voir la mémoire du VPS).
- Textes relus d'un bout à l'autre (tutoiement, aucun tiret cadratin).
- Suppression de ce qui n'a plus d'usage, en particulier ce que remplace la checklist.

### Phase 9 : plus tard

- Connexion Google ou lien magique (nécessite l'email configuré en production et un client OAuth).
- Bandeau de vérification d'email visible et utile (aujourd'hui confirmé d'office quand aucun email ne peut partir).
- Suivi simple du parcours dans l'écran Administration : combien de comptes à chaque étape, temps médian jusqu'à la candidature prête. Calculé depuis les données, sans outil d'analyse externe.

## Mesurer le succès

Sans outil externe, depuis la base :
- part des comptes créés qui atteignent `onboardingCompletedAt` ;
- temps médian entre `createdAt` et `onboardingCompletedAt` (cible : moins de 15 minutes) ;
- étape où les comptes s'arrêtent le plus (attendu : la clé IA ; si c'est le cas, la phase 9 ou une IA fournie deviennent prioritaires).

## Décisions complémentaires

1. **Offre d'exemple** (décidé le 2026-12-06) : non. L'étape 3 demande une vraie offre.
2. **Coût de l'IA** (décidé le 2026-12-06) : pas de quota offert par le serveur. Le parcours reste en BYOK.
3. **Langue des documents** (décidé le 2026-12-06) : français par défaut, anglais possible. Un réglage « Langue par défaut des documents » dans les paramètres change ce défaut, et la langue se change facilement au moment de créer chaque document (le sélecteur des studios CV et lettre existe déjà). Ni demande à l'étape 4, ni déduction depuis l'offre. À ajouter au modèle : un champ de langue par défaut sur l'utilisateur, lu par les studios et par la génération du parcours.
4. **Comptes existants** (décidé le 2026-12-06) : un compte à qui il manque les informations requises (CV, clé IA, première candidature prête) continue de voir le dossier à compléter sur l'accueil, nouveau compte ou non.

## Pour les sessions qui exécutent ce plan

- Lire d'abord `AGENTS.md`, puis ce fichier, puis seulement les fichiers cités par la phase en cours.
- Une phase par session, dans l'ordre. Les phases 0 sont indépendantes et peuvent passer en premier.
- Sonnet suffit pour les phases 0, 2, 4, 5, 6, 7 et 8. La phase 3 (modèle de données, redirections) mérite un modèle plus fort ou une relecture.
- Vérifier les écrans avec des captures (compte de démo : `scripts/demo-account.mjs` ; navigateurs dans `/opt/pw-browsers`).
- Aucun commit ni push sans demande explicite de l'utilisateur.
