# Serveur MCP (assistants connectés)

Stage Copilot expose un serveur [MCP](https://modelcontextprotocol.io) sur
`/mcp`, ce qui permet à ChatGPT (ou à un agent de codage) de travailler sur la
recherche de stage depuis l'extérieur : ajouter et lister des offres, mais aussi
**lire une candidature en entier**, la faire **avancer dans le pipeline**,
consigner une note, et **déclencher la génération du CV et de la lettre**, sans
jamais exposer la base de données.

Chaque compte connecte **ses propres assistants** depuis **Agent IA,
Connexions** : une connexion par assistant (ChatGPT, Claude, Cursor…), chacune
avec sa clé, révocable seule. Tous les outils travaillent sur le compte de la
clé : les pistes, candidatures et le profil renvoyés sont les siens, jamais
ceux d'un autre. Aucune variable serveur n'est nécessaire.

À la connexion, le serveur présente le candidat à l'assistant (prénom, études,
compétences principales, langues, disponibilité, pays et secteurs visés) pour
qu'il cherche des offres pertinentes sans le redemander. L'email, le téléphone
et les liens n'y figurent jamais : l'assistant les obtient seulement en
appelant `getCandidateProfile`, au moment de remplir un formulaire.

L'implémentation s'appuie sur le SDK officiel
[`@modelcontextprotocol/server`](https://www.npmjs.com/package/@modelcontextprotocol/server)
(v2) et réutilise la logique métier existante (`src/lib/internships.ts`, mêmes
tables `Application` / `Company` / `Country` / `City` que le reste de l'app).

## Outils exposés

| Outil | Rôle |
|---|---|
| `addInternships` | Dépose une ou plusieurs **offres publiées** (URL d'annonce obligatoire) dans la section **Offres** des Pistes de l'Agent IA (pas directement dans les candidatures : tu les tries ensuite). Déduplique par URL normalisée, puis par entreprise + intitulé, contre les pistes **et** les candidatures. Retourne pour chaque offre `created`, `skipped` (déjà présente) ou `rejected` (champs invalides). |
| `addSpontaneousTargets` | Dépose une ou plusieurs **candidatures spontanées** dans la section dédiée de Pistes : entreprise + rôle visé obligatoires, avec pays/ville, canal de contact (`EMAIL`, `LINKEDIN`, `WEBSITE`, `CONTACT`, `OTHER`), contact et notes. Déduplique par entreprise + rôle visé, contre les pistes **et** les candidatures. Mêmes statuts `created` / `skipped` / `rejected`. |
| `listInternships` | Liste ce qui existe déjà : pistes en attente (`location: "inbox"`, avec leur `kind` `ADVERTISED` ou `SPONTANEOUS`) et candidatures suivies (`location: "opportunities"`), avec filtres `query` / `status` / `kind` / `limit`. Sert à vérifier les doublons. |
| `convertLead` | Convertit une piste de **Pistes** en candidature suivie (statut *Sauvegardée*) et renvoie l'`applicationId` créé. |
| `discardLead` | Écarte une piste sans la convertir. |
| `listApplications` | Liste les **candidatures suivies** avec les champs utiles pour choisir sur quoi travailler : `statusKey` stable, entreprise, poste, URL, type, `matchScore`, deadline, prochaine action, et présence d'une lettre / d'un CV généré. Filtres `query` / `status` / `hasCoverLetter` / `hasCv` / `limit`. |
| `getApplicationPack` | Renvoie **tout le nécessaire pour postuler** : la candidature, l'analyse de l'offre, le **bloc candidat** prêt pour un formulaire (nom, email, téléphone, liens, formation, langues, disponibilité, autorisation de travail) et les chemins de téléchargement du CV et de la lettre (`/api/cv/<id>/pdf`, `/api/cover-letter/<id>/pdf`). |
| `listPipelineStages` | Liste les statuts valides (clé + libellé), pour choisir une valeur acceptée par `setApplicationStatus`. |
| `setApplicationStatus` | Déplace une candidature de statut, par **clé** (`SAVED`, `APPLIED`…) ou **libellé** (`Sauvegardée`, `Envoyée`…). Même logique que l'interface (journal d'activité inclus). |
| `markApplicationSent` | Marque comme **Envoyée** : date d'envoi, relance automatique selon `followUpRuleDays`, événement dans la timeline. |
| `appendApplicationNote` | Ajoute une note horodatée et, si fournis, met à jour la prochaine action et sa date. |
| `generateCoverLetter` | Génère / régénère la **lettre de motivation** via l'IA de l'app (`tone`, `language`) et renvoie le contenu + les liens PDF/DOCX. |
| `generateCv` | Génère / régénère le **CV personnalisé** pour l'offre via l'IA de l'app, puis le trie pour tenir sur une page ; renvoie les liens PDF/DOCX. |
| `generateSpontaneousMessage` | Rédige via l'IA de l'app le premier message d'une **candidature spontanée**, dans le ton et la longueur du **mail modèle** de l'utilisateur s'il en a un, et l'enregistre comme brouillon. |
| `adaptCvToTemplate` | Adapte le **CV Word modèle** de l'utilisateur à une offre via l'IA de l'app : la mise en page reste la sienne, seul le texte change. Renvoie le lien `/api/cv/<id>/docx?model=1`. |
| `getDocumentModels` | Dit quels modèles existent (lettre de référence, mail spontané, CV Word). Le texte des deux premiers n'est renvoyé qu'à une connexion en accès complet. |
| `getTodayAgenda` | **Ce qu'il y a à faire aujourd'hui**, le plus urgent d'abord : dates limites proches (candidatures pas encore envoyées), prochaines actions dues, relances dues, lettre et CV prêts mais pas envoyés, candidatures sans réponse, et nombre de pistes à trier. Chaque élément porte son `applicationId`. |
| `getCandidateProfile` | Renvoie le profil candidat tel qu'un formulaire externe en a besoin (identité, contact, liens, formation, expériences, compétences, langues, disponibilité, autorisation de travail). Ne contient jamais la lettre de référence ni le texte brut du CV. |

## Suivi sur le site

Chaque appel d'outil est journalisé dans `McpActivity` (best-effort, jamais
bloquant) avec le nom de la connexion qui l'a fait. La page **Agent IA** affiche
une ligne de statut : l'assistant qui a appelé en dernier et quand, le nombre
d'offres déposées et celles à trier. Chaque piste porte en **source** le nom de
la connexion qui l'a déposée. Agent IA, onglet Connexions, montre pour chaque
connexion sa date de création et son dernier appel.

Chaque **écriture** d'un assistant (outil standard ou d'accès complet) est
aussi gardée dans `McpChange` (`src/lib/mcp/change-log.ts`) : la ligne touchée,
les seules colonnes changées, leur valeur avant et après. Jamais la clé IA, le
mot de passe ni l'email de connexion. **Agent IA, Historique** les regroupe par
session (même connexion, moins de 30 minutes entre deux modifications) et
permet d'**annuler** une modification ou toute une session :

- une valeur modifiée reprend sa valeur d'avant ;
- une ligne créée par l'assistant est retirée (une candidature part à la
  corbeille, restaurable) ;
- un document supprimé par l'assistant revient (son fichier n'est jamais
  effacé du disque).

Si la ligne a changé depuis (par toi ou par une autre modification),
l'annulation s'arrête et demande confirmation avant d'écraser. Seul le
propriétaire annule, depuis le site ; un assistant ne le peut pas. L'historique
garde 90 jours. La cloche signale chaque session d'un assistant, avec un lien
vers l'historique.

Pour un ajout **quotidien** : crée une tâche planifiée dans l'assistant qui
cherche des offres et appelle `addInternships`, et/ou qui identifie des
entreprises à contacter et appelle `addSpontaneousTargets`. Tout arrive dans
**Agent IA, Pistes**, où tu convertis ou écartes.

## 1. Créer une connexion

Dans **Agent IA**, onglet **Connexions**, choisis l'assistant, nomme la connexion puis
**Connecter**. La fenêtre qui suit donne, **une seule fois**, ce qu'il faut
coller :

- **ChatGPT** (Paramètres, Applications et connecteurs, mode développeur) :
  l'adresse `https://<hôte>/mcp?key=<clé>`, authentification `Aucune`. Le
  connecteur web de ChatGPT n'accepte pas d'en-tête statique, d'où la clé dans
  l'adresse.
- **Claude** (connecteur personnalisé) : la même adresse avec `?key=`.
- **Cursor, Claude Code** : l'en-tête `Authorization: Bearer <clé>`, en JSON
  (`mcp.json`) ou en commande :

  ```bash
  claude mcp add --transport http stage-copilot https://<hôte>/mcp \
    --header "Authorization: Bearer <clé>"
  ```

Les clés commencent par `stc_`. La base n'en garde que l'empreinte SHA-256 et
les 4 derniers caractères (pour les reconnaître dans la liste) : une clé perdue
ne se retrouve pas, on révoque la connexion et on en crée une autre. Un compte
a au plus 10 connexions. Un compte suspendu ou supprimé n'est plus servi.

L'adresse affichée vient de `APP_URL` si elle est définie, sinon de l'hôte par
lequel le navigateur a ouvert l'app.

> ChatGPT et Claude.ai ne se connectent qu'à une adresse **HTTPS publique**.
> Pour tester en local, expose le port avec un tunnel.

## 2. Tester sans assistant

```bash
curl -sS "https://<hôte>/mcp" \
  -H "Authorization: Bearer $CLE" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'
```

La réponse contient `instructions`, la présentation du candidat.

## Jeton d'instance (ancien mode)

Les variables `MCP_URL_TOKEN` (clé en URL) et `MCP_AUTH_TOKEN` (en-tête Bearer)
restent acceptées pour une installation déjà branchée. Elles agissent sur le
compte `MCP_USER_EMAIL`, ou sur l'unique compte de la base ; s'il y en a
plusieurs sans `MCP_USER_EMAIL`, l'endpoint refuse de deviner (409). Les pistes
qu'elles déposent ont `ChatGPT` pour source. Une fois l'assistant rebranché sur
une connexion personnelle, retire ces variables.

## Notes de sécurité

- Les champs sont validés (URL `http(s)`, taille des lots limitée) et les
  doublons sont filtrés avant toute écriture.
- L'URL d'une offre n'est **jamais** récupérée par le serveur pendant
  l'ingestion : pas d'appel réseau déclenché par le contenu reçu.
- **Clé en URL** : le trafic est chiffré, le risque réel est une fuite par les
  journaux (proxy, Next) ou par la configuration de l'assistant. Couper la
  journalisation des query strings sur `/mcp` limite ce risque ; préférer
  l'en-tête quand le client le permet.
- Pour couper un assistant : **Révoquer** sa connexion dans Agent IA,
  Connexions. L'effet est immédiat et les autres connexions continuent.
