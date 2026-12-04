<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Règles d'interface

- **Main au survol** : tout élément cliquable (bouton, lien, onglet, case à cocher, interrupteur, `<summary>`, `<select>`) affiche le curseur `pointer`. C'est garanti une seule fois, par la règle globale `cursor` de `src/app/globals.css` : ne pas ajouter de `cursor-pointer` au cas par cas, et ne pas retirer cette règle. Un contrôle désactivé affiche `not-allowed`.
- **Pas de tiret cadratin** dans les textes de l'interface ni dans les commentaires.

## Règles git

- **Branches** : `main` est la production, `develop` le développement. Chaque chantier vit sur sa propre branche partie de `develop` : `feature/<sujet>` pour une fonctionnalité, `fix/<sujet>` pour une correction, `chore/<sujet>` pour l'outillage ou l'infrastructure. Une branche terminée revient dans `develop` par un merge (`--no-ff`), et `develop` part en production par un merge dans `main`. Les commits de merge sont voulus : ne pas rebaser une branche déjà fusionnée pour les éviter.
- **Une branche, un sujet** : ne pas mélanger des changements sans rapport. Un correctif repéré en chemin va sur sa propre branche `fix/`.
- **Commits** : un commit est un changement logique complet. Message en anglais, à l'impératif, une première ligne d'environ 72 caractères au plus, qui décrit l'effet visible ; le corps explique pourquoi. Pas de commit `WIP` dans l'historique d'une branche fusionnée.
- **Migrations** : une migration Prisma est commitée avec le changement de `prisma/schema.prisma` qui la produit.
- **Jamais dans le dépôt** : captures d'écran (`.openchamber/`), scripts jetables (`scripts/.tmp-*`), `.env`, bases locales, CV et documents personnels.
- **Pas de garde-fou automatique** pour l'instant : pas de CI ni de hook git. Lancer à la main `npm run lint`, `npx tsc --noEmit` et `npm test` avant de fusionner une branche.
