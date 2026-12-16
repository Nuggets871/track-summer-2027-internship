# Harnais de comparaison du parseur de CV

## Lancer la comparaison

Depuis la racine du projet :

```bash
npx tsx scripts/cv-tuning/compare.ts
```

Pour comparer seulement certains cas, passe leurs noms en arguments :

```bash
npx tsx scripts/cv-tuning/compare.ts europass-fr-1 classic-en-1
```

Le programme retourne le code 1 si un cas n'atteint pas 100 %, et le code 2 si un nom de cas est inconnu.

Deux options changent ce qui est comparé :

- `--reference <dossier>` prend comme référence `<dossier>/<cas>.json` au lieu du `expected.json` du cas, par exemple une lecture faite par l'IA puis corrigée à la main ;
- `--actual <dossier>` note la lecture enregistrée dans `<dossier>/<cas>.json` au lieu de celle des règles, pour juger l'IA sur la même grille.

```bash
CV_FIXTURES=scripts/cv-tuning/fixtures-private npx tsx scripts/cv-tuning/compare.ts --reference /chemin/references --actual /chemin/lectures-ia
```

Les deux lectures passent au format du profil avant d'être comparées : une ancienne `description` devient sa liste de points, « Aujourd'hui » une fin vide, une langue son nom français, une compétence son nom canonique. Le téléphone se compare chiffre à chiffre, un lien sans son `https://`, un lieu sans son numéro de département. Le nombre d'années d'expérience n'est pas noté : l'import le recalcule à partir des postes datés.

## Ajouter un cas

1. Créer un dossier dans `scripts/cv-tuning/fixtures/`, avec un nom court et stable.
2. Y ajouter `cv.txt`, le texte extrait du CV, puis `expected.json`, les données de référence au format `ParsedCvData`.
3. Relancer le comparateur, avec ou sans le nom du nouveau cas.

Les dossiers de cas sont découverts automatiquement. Les tableaux de chaînes sont comparés sans tenir compte de l'ordre et des différences de casse, d'espaces ou d'accents.

## Lire les résultats

- Chaque ligne du tableau correspond à un champ, ou à un sous-champ d'une expérience, formation, langue ou projet. `OK` signifie égal. `LENIENT` signifie qu'un champ de titre, domaine d'études ou résumé ne diffère que par la casse ou les accents. `MANQUANT` désigne une valeur attendue absente ou une entrée attendue sans correspondance. `FAUX` signale une différence ou une entrée en trop.
- Pour `skills` et `technologies`, la précision est le nombre d'éléments attendus retrouvés divisé par le nombre d'éléments produits. Le rappel est le nombre d'éléments attendus retrouvés divisé par le nombre d'éléments attendus. L'ordre ne compte pas.
- Les expériences, formations, projets et langues sont appariés par leur nom, avec une préférence pour des dates égales et des positions proches. Les missions et points se comparent un par un, avec une précision et un rappel comme les compétences : un point est retrouvé si ses huit premiers mots significatifs (sur 80 caractères) sont présents, ou si le coefficient de Dice entre les ensembles de mots atteint 0,8.
- Le score d'un cas est le pourcentage de lignes de champs correctes. `LENIENT` compte comme correct. Les lignes de nombre d'entrées font partie du score. Le score global agrège toutes les lignes de tous les cas exécutés.

Le test de régression `tests/cv-fixtures.test.ts` réutilise ces fixtures : il vérifie que chaque nom, date, diplôme, langue et projet du CV reste lu, sans figer les descriptions. `npx tsx scripts/cv-tuning/show.ts [cas...]` imprime la lecture complète d'un cas pour la comparer à son `expected.json`.

## Le CV téléversé, pas seulement son texte

Les cas synthétiques (`europass-fr-1`, `deux-colonnes-fr-1`, `classic-en-1`, etc.) portent aussi leur `cv.pdf` : pour vérifier le chemin complet (extraction du PDF puis règles), lance

```bash
npx tsx scripts/cv-tuning/upload.ts europass-fr-1
```

qui passe le PDF par l'extracteur réel puis par le parseur, ou compare simplement le texte extrait à `cv.txt`. Les CV réels vivent dans `scripts/cv-tuning/fixtures-private/`, ignoré par git : ce sont des données personnelles, jamais commitées. Les outils les lisent quand `CV_FIXTURES` pointe dessus :

```bash
CV_FIXTURES=scripts/cv-tuning/fixtures-private npx tsx scripts/cv-tuning/compare.ts
```
