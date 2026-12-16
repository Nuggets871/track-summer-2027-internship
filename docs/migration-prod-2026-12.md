# Migration de la production : décembre 2026

Ce document fait passer le serveur de production de la révision `26896f5` (dernier déploiement, 14 octobre 2026) à la version actuelle de `main`. Il est écrit pour être suivi dans l'ordre, sur le serveur, depuis le dossier du dépôt (celui qui contient `deploy.sh` et `docker-compose.yml`).

Toute la procédure a été répétée le 16 décembre 2026 sur une copie : un fichier SQLite au schéma de la prod, l'image de production construite par ce Dockerfile, l'import, les corrections SQL, la reprise du compte et l'accès à l'administration.

## Ce qui change

| Sujet | Avant (`26896f5`) | Après |
|---|---|---|
| Base de données | Un fichier SQLite dans le volume `track-internship-data` (`/app/data/track-internship.db`) | PostgreSQL 17 dans un nouveau service `db`, volume `track-internship-pgdata` |
| Accès | Un mot de passe partagé, en Basic Auth Traefik (`BASIC_AUTH_USERS`) | De vrais comptes : inscription, connexion, mot de passe oublié, confirmation d'adresse |
| Données | Un seul espace partagé | Un espace isolé par compte. L'espace existant devient le compte du propriétaire |
| Emails | Aucun | Envoi par SMTP (Mailjet) |
| IA | Une clé DeepSeek pour l'instance | Chaque compte règle son fournisseur et sa clé. La clé d'instance devient un secours facultatif |
| MCP | Un jeton global | Chaque compte crée ses propres connexions dans les réglages. Le jeton global reste accepté |
| Gamification | Points, niveaux, séries, badges | Supprimés (leurs tables ne sont pas reprises) |
| Interface | | Refonte complète, ambiances illustrées (dont la nouvelle « sommet »), réglage d'ambiance par compte |

Côté code : 111 commits depuis `26896f5`, dont la refonte de l'interface. Migrations à appliquer : les 9 dernières migrations SQLite sur une copie du fichier, puis les 7 migrations PostgreSQL de `prisma/migrations/`.

## 0. Le code publié

Déjà fait le 16 décembre 2026 : tout est commité, fusionné dans `main` et poussé. Pour mémoire, cette version contient deux correctifs indispensables à la migration :
- `Dockerfile` : le build ne lance plus `prisma migrate deploy`. Sinon `docker compose up --build` échoue, puisqu'aucune base n'est joignable pendant la construction de l'image (erreur `P1001`). Les migrations s'appliquent au démarrage du conteneur, comme avant ;
- `scripts/sqlite-to-postgres.mjs` : laisse de côté les tables de gamification supprimées, et ne lit que les colonnes présentes dans le fichier SQLite. Sinon l'import s'arrête sur « Tables SQLite sans équivalent Prisma : XpEvent, BadgeAward, DailyActivity ».

`deploy.sh` déploie désormais `main` (avant : `refactor/simplify-product`, restée au commit `26896f5` et abandonnée). Pour une prochaine version : fusionner `develop` dans `main`, pousser, puis lancer `./deploy.sh` sur le serveur.

## 1. Sauvegarder

Prévoir une courte coupure. Arrêter l'application pour figer le fichier SQLite, puis copier les données hors des volumes. `docker cp` fonctionne aussi sur un conteneur arrêté.

```sh
mkdir -p backup-2026-12
docker compose stop app
docker cp track-internship:/app/data    backup-2026-12/data
docker cp track-internship:/app/uploads backup-2026-12/uploads
cp .env backup-2026-12/env.before
git rev-parse HEAD > backup-2026-12/revision.before
ls -la backup-2026-12/data
```

`backup-2026-12/data/track-internship.db` doit être là. Si un fichier `-wal` ou `-journal` l'accompagne, le garder avec lui.

Ne pas supprimer le volume `track-internship-data` : la nouvelle configuration ne le monte plus, mais il reste sur la machine et sert au retour arrière.

## 2. Récupérer le code

Le serveur est encore sur l'ancienne branche `refactor/simplify-product`. Le passer sur `main` (qui contient tout l'historique de l'ancienne branche) :

```sh
git status --short          # doit être vide : aucune modification locale sur le serveur
git fetch origin main
git checkout -B main FETCH_HEAD
```

Ne pas encore lancer `deploy.sh` : il démarrerait l'application sur une base vide, avant l'import.

## 3. Mettre à jour `.env`

Partir de `.env.example` pour la liste complète. Les changements :

**À ajouter**

| Variable | Valeur | Note |
|---|---|---|
| `POSTGRES_PASSWORD` | un mot de passe long et aléatoire (`openssl rand -hex 32`) | Obligatoire : `docker compose` refuse de démarrer sans lui |
| `POSTGRES_USER`, `POSTGRES_DB` | facultatives, `track` par défaut | Ne plus les changer une fois la base créée |
| `APP_URL` | `https://track-internship.christopher-bondier.com` | Sert aux liens des emails |
| `SMTP_HOST` | `in-v3.mailjet.com` | |
| `SMTP_PORT` | `587` | |
| `SMTP_USER`, `SMTP_PASS` | clés API Mailjet | |
| `SMTP_FROM` | une adresse d'expéditeur validée dans Mailjet | |
| `MCP_USER_EMAIL` | l'adresse du compte propriétaire, en minuscules | Le jeton MCP global agit sur ce compte. Obligatoire dès qu'il y a plus d'un compte |

**À retirer** : `BASIC_AUTH_USERS`, et les anciennes clés JSearch, Adzuna et Serper.

**À ne pas mettre en production** : `EMAIL_DEV_RECIPIENT` (il détourne tous les emails vers une seule adresse) et `EMAIL_DRIVER=console` (rien ne part).

**Inutiles en production** : `DATABASE_URL` et `TEST_DATABASE_URL`. `docker-compose.yml` construit lui-même l'adresse de la base à partir des variables `POSTGRES_*`, et sa valeur l'emporte.

**À garder** : `DEEPSEEK_API_KEY` (secours facultatif pour les comptes sans clé), `MCP_AUTH_TOKEN` et `MCP_URL_TOKEN` si un connecteur ChatGPT existant les utilise.

## 4. Construire l'image et démarrer PostgreSQL

```sh
docker compose build app
docker compose up -d --wait db
```

Le conteneur `track-internship-db` doit être `healthy` (`docker compose ps`). Il n'est pas exposé à Traefik.

## 5. Importer les données

L'import tourne dans un conteneur jetable de la nouvelle image, sur le réseau de la base. Ce conteneur :
1. travaille sur une copie du fichier, jamais sur la sauvegarde ;
2. applique au fichier les migrations SQLite que la prod n'a pas encore. Il les repère grâce à la table `_prisma_migrations` du fichier : les 9 migrations de `20261029104958_multiple_profiles` à `20261123200000_account_admin`, dont la bascule vers les comptes (`multi_account`). Chaque profil existant devient un compte qui garde son identifiant, et les réglages vont au premier compte ;
3. crée le schéma PostgreSQL (`prisma migrate deploy`) ;
4. copie toutes les lignes dans une seule transaction. Au moindre problème, rien n'est écrit.

```sh
cat > backup-2026-12/import.sh <<'EOF'
set -eu
apk add --no-cache sqlite >/dev/null
cp /import/data/track-internship.db /tmp/work.db
for dir in /app/prisma/migrations-sqlite/migrations/*/; do
  name=$(basename "$dir")
  applied=$(sqlite3 /tmp/work.db "SELECT count(*) FROM _prisma_migrations WHERE migration_name='$name' AND finished_at IS NOT NULL")
  if [ "$applied" = "0" ]; then
    echo "SQLite : application de $name"
    sqlite3 /tmp/work.db < "$dir/migration.sql"
  fi
done
npx prisma migrate deploy
node scripts/sqlite-to-postgres.mjs /tmp/work.db
EOF

docker compose run --rm --no-deps --user root \
  -v "$PWD/backup-2026-12:/import:ro" \
  app sh /import/import.sh
```

Résultat attendu, d'après la répétition :

```
SQLite : application de 20261029104958_multiple_profiles
... (9 lignes au total)
All migrations have been successfully applied.
Tables retirées du schéma, laissées de côté : XpEvent, BadgeAward, DailyActivity.
  Company      ...
  User         ...
  Setting      ...
  Application  ...
N ligne(s) importées. La base PostgreSQL compte 1 compte(s).
```

Si l'import refuse parce que « La base PostgreSQL contient déjà N compte(s) », c'est que l'application a démarré et qu'un compte a été créé entre-temps. Ne pas forcer avec `--force`, mais repartir d'une base vide : `docker compose down`, `docker volume rm <projet>_track-internship-pgdata` (nom exact dans `docker volume ls`), puis reprendre à l'étape 4.

## 6. Corriger le compte repris

Trois retouches que la migration ne peut pas faire seule. Remplacer l'adresse par celle du propriétaire, en minuscules.

```sh
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v owner_email="$0"' 'adresse-du-proprietaire@exemple.fr' <<'EOF'
BEGIN;
-- La connexion et la reprise cherchent l'adresse en minuscules : une majuscule
-- héritée du profil rendrait le compte introuvable.
UPDATE "User" SET email = lower(trim(email)) WHERE email <> lower(trim(email));
-- Le compte du propriétaire administre l'instance et n'a pas à reconfirmer son adresse.
UPDATE "User" SET "isAdmin" = true, "emailVerifiedAt" = COALESCE("emailVerifiedAt", CURRENT_TIMESTAMP)
WHERE email = :'owner_email';
-- Le parcours d'accueil est marqué fait pour un compte qui a déjà une candidature
-- complète (même règle que la migration onboarding_journey, passée avant l'import).
UPDATE "User" AS account SET "onboardingCompletedAt" = CURRENT_TIMESTAMP
WHERE "onboardingCompletedAt" IS NULL AND EXISTS (
  SELECT 1 FROM "Application" AS application
  JOIN "CoverLetter" AS letter ON letter."applicationId" = application."id"
  JOIN "GeneratedCv" AS cv ON cv."applicationId" = application."id"
  WHERE application."userId" = account."id" AND application."deletedAt" IS NULL);
SELECT email, "isAdmin", "passwordHash" = '!legacy-account' AS a_reprendre FROM "User";
COMMIT;
EOF
```

La dernière requête doit montrer le compte du propriétaire avec `isAdmin = t` et `a_reprendre = t`.

Si l'ancien profil n'avait pas d'adresse, le compte s'appelle `<identifiant>@legacy.local`. Lui donner la vraie adresse avant de continuer :

```sql
UPDATE "User" SET email = 'adresse-du-proprietaire@exemple.fr' WHERE email LIKE '%@legacy.local';
```

## 7. Démarrer l'application

```sh
FORCE_DEPLOY=1 ./deploy.sh
```

Le code est déjà à jour (et `deploy.sh` suit maintenant `main`), donc il ne fait que reconstruire et démarrer `app`, attendre qu'elle soit en bonne santé, puis noter la révision dans `.deployed-revision`. Au démarrage, le conteneur relance `prisma migrate deploy`, qui n'a plus rien à faire.

À partir des déploiements suivants, `./deploy.sh` suffit de nouveau.

## 8. Vérifier

1. Ouvrir le site : la fenêtre Basic Auth a disparu, la page de connexion s'affiche.
2. Aller sur **Reprendre mon compte** (`/reprendre-compte`) et saisir l'adresse du propriétaire. Un lien part à cette adresse : il ouvre la page où choisir le mot de passe. Connaître l'adresse ne suffit donc pas pour prendre un compte repris. Ce passage ne sert qu'une fois par compte repris.
3. Contrôler les candidatures, les fiches, les lettres et les CV générés, les documents et fichiers joints (servis depuis le volume `track-internship-uploads`, inchangé), et les réglages repris.
4. Ouvrir `/admin` : la page d'administration s'affiche.
5. Tester l'email : se déconnecter, puis **Mot de passe oublié** avec l'adresse du propriétaire. Le message doit arriver, avec un lien vers `APP_URL`. Sinon, voir `docker compose logs app` et les identifiants SMTP.
6. IA : dans les réglages, vérifier le fournisseur et la clé du compte, puis lancer une action IA sur une candidature.
7. MCP : un connecteur existant qui utilise le jeton global doit continuer de répondre (il agit sur `MCP_USER_EMAIL`). Pour les nouveaux assistants, créer une connexion personnelle dans les réglages du compte.
8. `docker compose ps` : `track-internship` et `track-internship-db` sont tous deux `healthy`.

## Ce qui change pour les utilisateurs

- **L'inscription est ouverte** à toute personne qui connaît l'adresse du site, puisque la Basic Auth disparaît. Chaque compte est isolé et ne voit que ses données. Les comptes se gèrent depuis `/admin` (suspension, suppression).
- Les points, niveaux, séries et badges ont disparu, et leur historique n'est pas repris.
- Chaque compte règle son thème, son ambiance et sa langue de documents (français par défaut).

## Retour arrière

Tant que le volume `track-internship-data` et le dossier `backup-2026-12` existent, revenir à l'ancienne version prend quelques minutes :

```sh
docker compose stop app db
git checkout "$(cat backup-2026-12/revision.before)"
cp backup-2026-12/env.before .env
docker compose up -d --build --wait app
printf '%s\n' "$(cat backup-2026-12/revision.before)" > .deployed-revision
```

L'ancienne configuration remonte le volume SQLite, qui n'a pas été modifié : l'import a travaillé sur une copie. Le volume PostgreSQL reste en place et pourra resservir pour une nouvelle tentative. Seules les données saisies dans la nouvelle version entre-temps seraient perdues.

Pour revenir ensuite sur la branche de déploiement : `git checkout main`.

## Après quelques jours sans problème

- Garder `backup-2026-12` hors du serveur (il contient toutes les données et l'ancien `.env`), puis le supprimer du serveur.
- Supprimer l'ancien volume SQLite : `docker volume rm <projet>_track-internship-data`.
- Mettre en place une sauvegarde régulière de PostgreSQL, par exemple `docker compose exec -T db pg_dump -U track track | gzip > sauvegarde-$(date +%F).sql.gz`.
