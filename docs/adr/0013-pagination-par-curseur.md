# ADR 0013 : pagination par curseur pour les fils

- Statut : acceptée
- Date : 2026-11-29
- Confiance : élevée
- Réversibilité : facile (une route, son contrat et l'écran qui la lit)

## Contexte et problème

« Découvrir » (story 10) montre les pistes *membres* de tous les musiciens, de la plus récente à la plus ancienne, et charge la suite à la demande (PERF-1 : jamais plus de 50 éléments par réponse). Pendant qu'un membre parcourt ce fil, d'autres déposent des pistes, en ouvrent aux membres ou en rendent privées.

Les listes actuelles (« Mes pistes », pistes d'un profil) sont paginées par numéro de page (`page`, `pageSize`, avec `skip`). Faut-il faire de même pour un fil qui change sans cesse ?

## Options envisagées

* **A. Numéros de page** (`?page=2&pageSize=20`), comme les autres listes
* **B. Curseur** (`?before=<curseur>&limit=20`) : « les 20 pistes publiées avant celle-ci », le curseur étant la date et l'identifiant de la dernière piste reçue
* **C. Tout charger** puis paginer dans le navigateur

## Étude comparative

Notes sur 5.

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Fil exact : ni doublon ni piste sautée quand le fil change pendant la lecture | 35 | 1 | 5 | 4 |
| Performance quand le fil grandit (PERF-2, PERF-4) | 25 | 2 | 5 | 1 |
| Simplicité de réalisation et de test | 15 | 5 | 4 | 4 |
| Accès direct à une page donnée (« page 7 ») | 10 | 5 | 1 | 5 |
| Cohérence avec les autres listes de l'API | 15 | 5 | 3 | 1 |
| **Total** | | **57 %** | **83 %** | **58 %** |

A : une piste publiée entre deux chargements décale tout ; la dernière piste de la page 1 réapparaît en tête de la page 2, et une piste rendue privée en fait sauter une. Le coût de `skip` grandit avec le numéro de page. C contredit PERF-1 et télécharge tout le fil pour en montrer 20. L'accès direct à une page n'a pas de sens dans un fil : on le parcourt avec « Charger plus ».

## Décision

Option retenue : **B, curseur**, pour les **fils** (« Découvrir », plus tard l'activité et les publications). Les **listes** dont le contenu change peu et où l'on peut viser une page (« Mes pistes », pistes d'un profil, résultats de recherche) gardent les numéros de page.

- **Ordre stable** : date de création décroissante, puis identifiant décroissant pour départager deux pistes de la même milliseconde.
- **Curseur opaque** : la date et l'identifiant de la dernière piste reçue, encodés en base64url. Le client le renvoie tel quel et n'en dépend pas : le format peut changer sans casser l'application. Un curseur illisible reçoit 400.
- **Réponse** : `{ items, nextCursor }`, `nextCursor` étant `null` à la fin du fil. Pas de total : le compter coûterait un parcours, et il change sans cesse.
- **Index** : `{ visibility: 1, createdAt: -1, _id: -1 }`, qui sert le filtre et l'ordre sans parcours complet (PERF-2).
- **Taille** : 20 par défaut, 50 au plus (PERF-1).

### Conséquences

* Bon : un fil exact, quoi qu'il arrive pendant la lecture.
* Bon : un coût constant, quelle que soit la profondeur de lecture.
* Mauvais : deux styles de pagination dans l'API, à documenter dans le contrat.
* Mauvais : pas de « page 7 », sans usage dans un fil.

### Déclencheurs de révision

- Un fil trié autrement que par date (popularité, proximité) : le curseur devra porter la clé de tri.
- Un besoin de « nouvelles pistes depuis » : un curseur `after` dans le même format.
