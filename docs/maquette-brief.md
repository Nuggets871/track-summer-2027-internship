# Brief : maquette statique de Stage Copilot

À exécuter dans une **nouvelle session**, de préférence avec un modèle économique (`/model sonnet`). Ce brief remplace l'exploration du dépôt : ne lire que les fichiers cités pour l'écran en cours.

## Point de départ (déjà fait)

La maquette est un **canevas de type Design** (façon Figma) : chaque écran et chaque état est un plan de travail posé à côté des autres.

- Canevas : https://claude.ai/artifact/FxecyPpGExxfS321rz3Pmp. Copie des fichiers : `docs/maquette/canevas/project/`.
- **Toujours travailler sur ce canevas**, jamais en créer un autre : passer `url` à chaque publication. Depuis une autre conversation, lire d'abord `project/canvas.json` (`action: "read"`, `path`), puis les plans de travail à modifier ; la réponse de l'outil donne les règles du format `.dc.html`.
- Déjà en place, une rangée par écran :
  - composants partagés : `Sidebar.dc.html` (prop `active` pour l'entrée surlignée), `Topbar.dc.html` ;
  - Accueil : `Main.dc.html` ;
  - Opportunités : `Opportunites.dc.html` (prop `variant` : complet, filtre, vide ; filtres rapides et recherche cliquables), et ses variantes filtrée et vide ;
  - Thèmes : `Themes.dc.html`, **le seul plan en mode sombre** : les 8 palettes, chacune en clair et en sombre.
- Conventions :
  - le système visuel de l'app (tokens de `globals.css`, palette rose) et **pas** le design system proposé par défaut par l'organisation ;
  - les tokens sont des variables CSS dans le `<helmet>` de chaque plan de travail (classe `.t`) ; le reste du style est en ligne ;
  - un écran = un plan de travail ; une variante (vide, filtrée, erreur...) = un petit fichier qui l'importe avec `<dc-import>` et d'autres props ;
  - écran d'app : largeur 1440, `expand: "fill"` ; mobile : 390 de large ;
  - icônes en SVG à trait, tracés lucide ;
  - chaque nouveau fichier : une entrée dans `boards` et `order` de `canvas.json`, sans chevaucher les autres (80 px entre deux plans, 120 entre deux rangées, titre de rangée en note `title1`).
- L'ancien prototype HTML navigable (`docs/maquette/index.html`, https://claude.ai/artifact/Hn3JdfYBbirJxU6a3t9E7C) reste une source de markup et de données fictives (`DATA`), mais on n'y ajoute plus d'écrans.

## Objectif

Une vue d'ensemble de presque tout le site actuel, **tous les écrans et leurs états côte à côte** sur le canevas. Elle sert à revoir le design, pas à fonctionner : aucune donnée réelle, aucun appel réseau, aucune logique métier.

## Règles

- **Fidèle au code actuel** : reproduire la mise en page, les libellés et la hiérarchie visuelle des composants cités, pas une réinterprétation.
- **Un état = un plan de travail** : pour chaque écran, les états utiles (rempli, vide, filtré, dialogue ouvert, mobile). Un peu d'interactivité est permise (onglets, filtres), mais elle ne remplace pas un plan de travail par état.
- **Données fictives et cohérentes** : une étudiante (Claire Dupont), une douzaine de candidatures de stage réparties sur les 7 statuts, quelques entreprises inventées. Aucun vrai nom, aucune vraie adresse.
- **Textes en français**, comme l'app. **Jamais de tiret cadratin** (U+2014) ni demi-cadratin (U+2013).
- **Thème clair uniquement**, palette rose. Pas de plan en mode sombre par écran : le sombre et les autres palettes sont montrés une seule fois, sur le plan Thèmes.
- Avancer **par lots de 3 ou 4 écrans**, en publiant chaque plan de travail dès qu'il est écrit, pour que l'utilisateur valide en cours de route. Recopier ensuite les fichiers dans `docs/maquette/canevas/project/`.

## Système visuel (à poser en premier)

Source : `src/app/globals.css` (lire seulement les blocs `:root`, `[data-theme]` et `.dark`).

- Une palette = 5 variables par `[data-theme]` : `--hue`, `--tone-l`, `--tone-c`, `--tone-hover`, `--tone-shade`. Rose : 350 / 0.63 / 0.21 / 0.58 / 0.5. Violet : 295 / 0.58 / 0.22 / 0.53 / 0.45. Océan : 235 / 0.58 / 0.15 / 0.53 / 0.45.
- `--primary` vaut `oklch(var(--tone-l) var(--tone-c) var(--hue))`, et tous les neutres sont teintés de `--hue` (fond, surfaces, bordures, texte atténué). Reprendre les formules telles quelles.
- Couleurs de sens, jamais décoratives : succès vert, ambre pour la série et ce qui arrive bientôt, rouge argile pour ce qui est en retard.
- Langage « appli d'apprentissage de langue » : grandes cartes arrondies (`rounded-2xl`), bouton principal qui s'enfonce (bord inférieur `--primary-shade` de `--button-edge: 0.25rem`), série de jours, niveau et XP.
- Police Geist (Google Fonts), texte de base 13 à 14px.
- Composants de base à reproduire une fois puis réutiliser : `src/components/ui/button.tsx`, `card.tsx`, `badge.tsx`, `input.tsx`, `dialog.tsx`, `empty-state.tsx`, `page.tsx` (SectionList), `tabs.tsx`.

Statuts (libellé, couleur) depuis `src/lib/constants.ts` : Sauvegardée #94a3b8, En préparation #818cf8, Envoyée #38bdf8, Entretien #4ade80, Offre #22c55e, Refusée #f87171, Archivée #71717a.

## Coque de l'application

Fichiers : `src/app/(app)/layout.tsx`, `src/components/layout/sidebar.tsx`, `topbar.tsx`, `search-trigger.tsx`, `quick-add-menu.tsx`, `notifications-bell.tsx`, `theme-toggle.tsx`, `theme-picker.tsx`, `user-menu-view.tsx`, `mobile-nav.tsx`, `src/lib/nav.ts`.

- Barre latérale repliable : Accueil, Opportunités, Calendrier, Statistiques, Pistes, Profil ; en bas Administration (compte admin seulement), Paramètres, le menu du compte.
- Barre du haut : recherche (⌘K), cloche des alertes, choix du thème (palette + clair/sombre/système), bouton « Ajouter » scindé.
- Contenu en pleine largeur à côté de la barre latérale, avec une simple marge.
- Version mobile (moins de 768px) : menu dans un tiroir, recherche réduite à une icône, « Ajouter » en un seul menu.

## Écrans, par lot

**Lot 1 : la base**
1. Accueil `#accueil` : `src/app/(app)/page.tsx`, `src/components/progress/progress-visuals.tsx`. Salutation, série, anneau de l'objectif de la semaine, niveau, étapes de profil restantes, sections Aujourd'hui, Reprendre, Tes chiffres, Récompenses.
2. Opportunités `#opportunites` : `src/app/(app)/opportunities/page.tsx`, `src/components/opportunities/opportunities-table.tsx`. Tableau filtrable et triable, pastilles de statut.
3. Fiche opportunité `#opportunite` : `src/app/(app)/opportunities/[id]/page.tsx`, `opportunity-header.tsx`, `opportunity-overview.tsx`, `opportunity-fit.tsx`, `opportunity-application.tsx`, `opportunity-documents.tsx`, `opportunity-timeline.tsx`.

**Lot 2 : le suivi**
4. Calendrier `#calendrier` : `src/components/calendar/month-calendar.tsx`, `export-menu.tsx`.
5. Statistiques `#stats` : `src/app/(app)/stats/page.tsx`.
6. Pistes `#pistes` : `src/app/(app)/inbox/page.tsx`, `src/components/inbox/inbox-view.tsx`, `mcp-monitor.tsx`. Offres et candidatures spontanées.

**Lot 3 : les documents et le profil**
7. Studio CV `#studio-cv` : `src/components/opportunities/cv-studio.tsx`, `cv-preview.tsx`.
8. Studio lettre `#studio-lettre` : `src/components/opportunities/cover-letter-studio.tsx`.
9. Profil `#profil` : `src/app/(app)/profile/page.tsx`, `src/components/profile/profile-form.tsx`. Écran à hauteur de fenêtre, 4 parties (Profil, Parcours, Compétences, Recherche) avec leur progression.

**Lot 4 : réglages et comptes**
10. Paramètres `#parametres` : `src/app/(app)/settings/page.tsx`, `src/components/settings/ai-settings-form.tsx`, `theme-settings-card.tsx`, `data-backup-panel.tsx`, `trash-panel.tsx`. Onglets IA, Apparence, Confidentialité et données.
11. Administration `#admin` : `src/app/(app)/admin/page.tsx`, `src/components/admin/*`.
12. Connexion et inscription `#connexion`, `#inscription` : `src/components/auth/auth-frame.tsx`, `src/app/(auth)/connexion/sign-in-form.tsx`, `src/app/(auth)/inscription/sign-up-form.tsx`. Sans coque : une colonne centrée.

**Lot 5 : les dialogues** (ouverts depuis les écrans ci-dessus)
- Ajout d'une offre (lien, description collée, candidature spontanée) : `src/components/layout/quick-add-dialog.tsx`, `src/components/job-import/job-import-flow.tsx`, `match-score-card.tsx`.
- Import de CV : `src/components/profile/cv-import-panel.tsx`.
- Palette de commandes : `src/components/layout/command-palette.tsx`.

Hors périmètre : mot de passe oublié, nouveau mot de passe, reprise de compte, vérification d'email (variantes de la connexion), états d'erreur et de chargement.

## Économie de tokens

- Lire un fichier seulement quand on maquette l'écran qui en dépend ; pour un gros composant, lire d'abord la structure (`grep` des fonctions et des titres), puis les parties utiles.
- Pas de captures d'écran comme référence.
- Écrire le système visuel et la coque une seule fois (déjà fait), puis réutiliser `Sidebar` et `Topbar` par `<dc-import>` et faire les variantes par import plutôt qu'en recopiant l'écran.
