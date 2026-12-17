# Migration de la production : accès complet des assistants MCP (17 décembre 2026)

Ce document fait passer la production de `main` à `ec58689` (déploiement du 16 décembre 2026) à la version de `develop` qui ajoute l'accès complet des connexions MCP. Il se suit dans l'ordre, sur le serveur, depuis le dossier du dépôt (celui qui contient `deploy.sh` et `docker-compose.yml`).

La migration est courte : une seule migration de base, qui ajoute deux colonnes avec une valeur par défaut. Aucune variable d'environnement ne change, aucune donnée n'est réécrite.

## Ce qui change

| Sujet | Avant | Après |
|---|---|---|
| Connexions MCP | Un seul niveau : chercher des offres, lire, changer un statut, ajouter une note, générer CV et lettre avec l'IA de l'app | Deux niveaux par connexion : **standard** (l'ancien comportement, par défaut) et **complet**, choisi par le propriétaire |
| Accès complet | | 14 outils de plus : profil, préférences de recherche, candidatures (modification, corbeille, restauration), CV et lettre écrits par l'IA de l'assistant, compatibilité estimée par l'assistant, documents (liste, dépôt, suppression) |
| Agent IA > Connexions | Un clic sur un assistant crée la connexion | Le choix de l'accès vient avant la création. Chaque connexion a un badge et un bouton « Accès » pour le changer (confirmation pour passer en complet) |
| Carte Compatibilité | Toujours calculée par l'app | Indique « Estimés par ton assistant connecté » quand le score vient de l'assistant |
| Première connexion | La fenêtre qui montre la clé se fermait d'elle-même (l'onglet basculait sur « Pistes ») | Corrigé |

**Ce qui ne change pas pour les connexions existantes** : elles restent en accès standard et voient exactement les mêmes outils qu'avant. Le jeton MCP global (`MCP_AUTH_TOKEN`, `MCP_URL_TOKEN`) ne peut jamais avoir l'accès complet.

**Jamais accessible, quel que soit l'accès** : l'email de connexion, le mot de passe, la clé IA, la suppression du compte, la suppression définitive d'une candidature, et les connexions elles-mêmes (un assistant ne peut pas s'accorder plus de droits).

Migration à appliquer : `prisma/migrations/20261217100000_mcp_connection_access` :

```sql
ALTER TABLE "McpConnection" ADD COLUMN "access" TEXT NOT NULL DEFAULT 'STANDARD',
ADD COLUMN "accessChangedAt" TIMESTAMP(3);
```

Elle est appliquée automatiquement au démarrage du conteneur (`prisma migrate deploy`), comme les précédentes.

## 0. Publier le code

Le code est poussé sur `develop`. Pour le mettre en production, fusionner `develop` dans `main` et pousser (depuis le poste de développement) :

```sh
git checkout main
git pull --ff-only origin main
git merge --no-ff develop -m "Merge develop into main: full access for MCP connections"
git push origin main
git checkout develop
```

Avant la fusion, vérifier que `npm run lint`, `npx tsc --noEmit` et `npm test` passent (480 tests le 17 décembre 2026).

## 1. Sauvegarder

La base PostgreSQL suffit : aucun fichier ni volume n'est modifié.

```sh
mkdir -p backup-2026-12-17
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > backup-2026-12-17/track.sql.gz
cat .deployed-revision > backup-2026-12-17/revision.before
ls -la backup-2026-12-17
```

`track.sql.gz` ne doit pas être vide.

## 2. Déployer

```sh
git status --short   # doit être vide : aucune modification locale sur le serveur
./deploy.sh
```

`deploy.sh` récupère `main`, reconstruit l'image et redémarre `app`. Au démarrage, le conteneur applique la migration. Pas de coupure notable : la migration ne fait qu'ajouter deux colonnes.

Contrôler que la migration est passée :

```sh
docker compose logs app | grep -i "migration" | tail -5
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT name, access FROM \"McpConnection\";"'
```

Toutes les connexions existantes doivent apparaître en `STANDARD`.

## 3. Vérifier

1. `docker compose ps` : `track-internship` et `track-internship-db` sont `healthy`.
2. **Connexion existante** : un assistant déjà branché répond toujours, avec les mêmes outils qu'avant (il ne doit pas voir `updateCandidateProfile`, `saveCv`, etc.).
3. **Création** : Agent IA > Connexions, « Ajouter un assistant ». La fenêtre « Que peut faire ... ? » s'affiche, « Accès standard » est coché par défaut. Créer en standard : la fenêtre avec l'adresse et la clé reste ouverte.
4. **Passage en accès complet** : sur la connexion, bouton « Accès », choisir « Accès complet », « Enregistrer ». Une confirmation « Donner l'accès complet » s'affiche. Après validation, le badge passe à « Accès complet ».
5. **Côté assistant** : dans une nouvelle conversation, l'assistant voit les nouveaux outils (le changement vaut dès son prochain appel, sans nouvelle clé). Lui demander par exemple « Estime ma compatibilité avec ma candidature la plus récente » : la carte Compatibilité de la candidature affiche son score et « Estimés par ton assistant connecté ».
6. **Retour en standard** : bouton « Accès », « Accès standard ». Au prochain appel, l'assistant ne voit plus les outils d'édition.
7. L'historique de la candidature montre chaque modification faite par l'assistant, avec son nom.

## 4. Revue de sécurité

Faite le 17 décembre 2026, avant ce déploiement. Rien de bloquant. Ce qui a été vérifié :

- **Pas d'élévation par l'assistant** : le niveau d'accès ne change que par l'action `setMcpConnectionAccess`, appelée depuis l'app par le propriétaire connecté (session et contrôle d'origine des Server Actions). Aucun outil MCP n'y touche. Le jeton global n'a jamais l'accès complet.
- **Double contrôle** : les outils d'édition ne sont listés qu'à une connexion en accès complet, et chacun revérifie l'accès avant d'agir. Testé dans `tests/mcp-full-access.test.ts`, y compris l'appel direct d'un outil par une connexion standard.
- **Isolation des comptes** : chaque outil vérifie que la candidature ou le document appartient au compte de la clé. Une connexion en accès complet ne peut ni lire ni écrire les données d'un autre compte (testé).
- **Rien d'irréversible sur les candidatures** : la suppression les met à la corbeille, restaurable 30 jours. La purge définitive n'est pas exposée.
- **Dépôt de fichiers** : mêmes contrôles que le bouton de l'interface (extensions autorisées, nom de fichier sur disque aléatoire, donc pas de traversée de dossier), plus une limite de 5 Mo.
- **Contenus affichés** : les noms d'entreprise et textes écrits par l'assistant sont échappés partout, y compris dans les scènes SVG de l'accueil (`escapeXml`). Une URL d'offre modifiée par l'assistant reste soumise au filtre anti-SSRF (`assertPublicHttpUrl`) quand l'app la récupère.
- **Aucun secret renvoyé** : les outils ne renvoient ni clé IA, ni mot de passe, ni jeton.

Risques restants, à connaître :

- **Une clé en accès complet qui fuit donne beaucoup plus de pouvoir** : modifier le profil, mettre des candidatures à la corbeille, supprimer des documents (cette suppression-là est définitive). Pour ChatGPT et Claude, la clé voyage dans l'adresse (`?key=`) et peut donc finir dans des journaux d'accès. En cas de doute : « Nouvelle clé » (l'ancienne cesse de marcher tout de suite) ou retour en accès standard.
- **Injection de consignes** : une page d'offre lue par l'assistant peut contenir des instructions malveillantes. Les consignes données à l'assistant lui demandent l'accord de l'utilisateur avant de modifier le profil ou de supprimer, mais c'est l'assistant qui les applique : le serveur ne bloque pas une action en attendant une validation.
- Un document supprimé disparaît de la base mais son fichier reste dans `uploads/` (comportement existant, aussi depuis l'interface).

## Retour arrière

La migration est additive : l'ancienne version ignore les deux nouvelles colonnes. Revenir au code précédent suffit :

```sh
git checkout "$(cat backup-2026-12-17/revision.before)"
docker compose up -d --build --wait app
printf '%s\n' "$(cat backup-2026-12-17/revision.before)" > .deployed-revision
```

Pour couper l'accès complet sans revenir en arrière dans le code :

```sh
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE \"McpConnection\" SET access = '"'"'STANDARD'"'"', \"accessChangedAt\" = now();"'
```

Ne restaurer `backup-2026-12-17/track.sql.gz` qu'en dernier recours : les données saisies depuis le déploiement seraient perdues.
