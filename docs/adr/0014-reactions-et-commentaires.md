# ADR 0014 : likes et commentaires sur les pistes

- Statut : acceptée
- Date : 2026-11-29
- Confiance : élevée pour les likes, moyenne pour la modération (cadre juridique à confirmer)
- Réversibilité : facile (l'objet aimé ou commenté est une référence ; le compteur se recalcule)

## Contexte et problème

« Découvrir » (story 10) présente les pistes comme des publications, avec leur légende. Les membres veulent maintenant **aimer** un morceau et le **commenter**. Les vraies publications (texte seul, plusieurs pistes) restent au palier 2 (#97).

Trois questions :

1. **Sur quoi** porte un like ou un commentaire : la piste, ou une publication à venir ?
2. **Comment compter** les likes sans ralentir le fil ?
3. **Qui modère** un commentaire, et comment ?

Sources consultées le 29 novembre 2026 : documentation MongoDB (modèle « Computed », valeurs calculées, tableaux sans limite), aide YouTube sur la gestion des commentaires, page de la Commission européenne sur le règlement sur les services numériques (DSA) et sa foire aux questions, analyses juridiques du DSA (sota.io, YPOG, sawaryn.com, eudigitalpolicy.eu, université Radboud). Le texte officiel du DSA n'a pas pu être lu sur EUR-Lex ; les analyses concordent.

## Un constat qui change l'ordre des travaux

L'**article 16 du DSA** impose à **tout hébergeur** de contenus d'utilisateurs, **quelle que soit sa taille**, un moyen de signaler un contenu illégal. Les micro et petites entreprises sont dispensées d'autres obligations (article 19 : réclamations internes, signaleurs de confiance), **pas de celle-ci**. Le signalement (story 13) doit donc exister avant toute ouverture au public, et s'étendre aux commentaires dès qu'ils existent.

## 1. Sur quoi

### Options

- **A. Sur les pistes**
- **B. Attendre les publications** (palier 2)
- **C. Une référence générique** (`{ type, id }`) dès maintenant

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Délai avant d'avoir la fonction | 30 | 5 | 1 | 4 |
| Coût du passage aux publications | 25 | 2 | 5 | 5 |
| Clarté des règles d'accès | 25 | 5 | 4 | 4 |
| Simplicité | 20 | 5 | 3 | 3 |
| **Total** | | **85 %** | **63 %** | **81 %** |

A et C sont proches. A l'emporte : on ne construit pas aujourd'hui pour un besoin incertain. Les droits d'une piste (A13, A14) s'appliquent tels quels à ses likes et à ses commentaires.

### Décision

**A : sur les pistes.** Le jour des publications, la référence `trackId` deviendra `{ type, id }` par une migration simple.

## 2. Compter les likes

### Options

- **A. Une liste de likes**, le total compté à chaque lecture
- **B. Une liste de likes et un compteur dans la piste** (modèle « Computed » de MongoDB)

Un tableau de membres dans la piste est écarté d'emblée : MongoDB le classe parmi les anti-modèles (tableau sans limite).

### Étude comparative (notes sur 5)

| Critère | Poids | A | B |
|---|---|---|---|
| Exactitude | 35 | 5 | 4 |
| Rapidité du fil | 30 | 2 | 5 |
| Simplicité | 20 | 5 | 3 |
| Évolution (« qui a aimé », tri par popularité) | 15 | 4 | 5 |
| **Total** | | **79 %** | **85 %** |

Avec A, chaque page du fil recompte les likes de 20 morceaux, et un morceau très aimé coûte cher à chaque lecture.

### Décision

**B : une collection `likes` et un compteur `likeCount` dans la piste.**

- **Unicité** : index unique `{ trackId, memberId }`. Un membre aime une piste **au plus une fois**.
- **Aimer** : on insère le like, puis, **seulement si l'insertion a eu lieu**, `$inc: { likeCount: 1 }` (opération atomique). Un deuxième « j'aime » ne change rien.
- **Retirer** : on supprime le like, puis, **seulement si un like a été supprimé**, `$inc: { likeCount: -1 }`.
- **Panne entre les deux écritures** : le compteur peut s'écarter de la réalité. Un **script de recomptage** le corrige, comme le prévoit le modèle de MongoDB. Les transactions supprimeraient cet écart, mais elles exigent un replica set (voir l'ADR 0015, déclencheurs).
- **Dans les réponses** : chaque piste porte `likeCount` et `likedByMe`. Pour une page du fil, `likedByMe` vient d'**une seule requête** (`trackId` parmi les 20 pistes de la page).
- **Le propriétaire peut aimer sa propre piste**, comme sur la plupart des réseaux. Rien ne justifie une règle de plus.
- Pas de liste « qui a aimé » pour l'instant ; le modèle la permet.

## 3. Modération des commentaires

### Options

- **A. L'auteur seul** supprime son commentaire
- **B. L'auteur et le propriétaire de la piste**
- **C. L'auteur, le propriétaire, et le signalement** (story 13 étendue)

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Protection contre les abus | 40 | 1 | 3 | 5 |
| Coût | 25 | 5 | 4 | 3 |
| Contrôle du musicien sur sa page | 20 | 1 | 5 | 5 |
| Cohérence avec la story 13 | 15 | 2 | 2 | 5 |
| **Total** | | **43 %** | **70 %** | **90 %** |

A et B ne permettent pas de signaler un commentaire illégal, ce que l'article 16 du DSA demande. C correspond à l'usage courant : sur YouTube, le propriétaire d'une vidéo supprime un commentaire, le signale ou masque son auteur.

### Décision

**C : suppression par l'auteur ou par le propriétaire de la piste, et signalement par tout membre.**

- **Collection `comments`** : `{ trackId, authorId, body, createdAt }`, et un compteur `commentCount` dans la piste, tenu comme `likeCount`.
- **Texte seul**, 1 à 1 000 caractères, validé à la frontière (SEC-3) et affiché comme du texte, jamais interprété comme du HTML.
- **Pas de réponses imbriquées** ni de modification : l'auteur supprime et réécrit. Une modification permettrait de changer un commentaire après son signalement.
- **Ordre** : du plus récent au plus ancien, paginé par curseur (ADR 0013).
- **Limite** : 30 commentaires par heure et par membre (429 au-delà), avec le limiteur existant.
- **Supprimer** : l'auteur ou le propriétaire de la piste. Pour tout autre membre, 404 (AUTHORIZATION.md).
- **Signaler** : le signalement porte désormais une **cible** `{ type: 'track' | 'comment', id }`. Mêmes règles que pour une piste : une fois par membre et par cible, l'auteur visé n'en voit ni l'existence ni l'auteur.

## Règles communes

- On n'aime et on ne commente qu'une piste que l'on peut voir : une piste *privée* d'un autre répond 404 (A14).
- Une piste **repassée en privée** garde ses likes et ses commentaires, invisibles des autres membres ; ils reviennent si elle est rouverte.
- **Supprimer une piste** supprime ses likes, ses commentaires et leurs signalements.

## Conséquences

- Bon : la fonction arrive vite, sur les règles d'accès déjà testées des pistes.
- Bon : le fil reste rapide (un compteur lu avec la piste, une requête de plus par page).
- Bon : le signalement couvre tout contenu laissé par un membre, comme le demande le DSA.
- Mauvais : un compteur peut s'écarter de la réalité jusqu'au prochain recomptage.
- Mauvais : une migration de la référence le jour des publications.

## Déclencheurs de révision

- Les publications (#97) : référence `{ type, id }`.
- Un replica set en production : transactions pour le compteur, et le script de recomptage devient un contrôle.
- Des abus répétés : masquer un membre de ses pistes (comme YouTube), file de modération.
- Une ouverture au public : faire confirmer par un juriste la lecture des articles 16 et 19 du DSA.
