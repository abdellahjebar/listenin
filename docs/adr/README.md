# Décisions d'architecture (ADR)

Une décision notable, une page. Les ADR forment un **journal en ajout seulement** : une décision acceptée ne se modifie pas, on la **remplace** par un nouvel ADR lié à l'ancien, et on met à jour le statut de l'ancien. La méthode est décrite dans l'[ADR 0002](0002-methodologie-documentaire.md).

| N° | Titre | Statut |
|---|---|---|
| [0001](0001-stack-et-style-darchitecture.md) | Stack et style d'architecture | Acceptée (format initial) |
| [0002](0002-methodologie-documentaire.md) | Méthodologie documentaire | Acceptée |
| [0003](0003-contrat-api-openapi.md) | Contrat d'API avec OpenAPI | Acceptée |
| [0004](0004-gestion-du-travail.md) | Gestion du travail : issues, projet, pull requests | Acceptée |
| [0005](0005-base-de-donnees-mongodb.md) | MongoDB seul pour les données et les fichiers audio | Acceptée |
| [0006](0006-authentification-et-session.md) | Authentification par session côté serveur | Acceptée |
| [0007](0007-outillage-openapi.md) | Outillage du contrat OpenAPI (complète 0003) | Acceptée |
| [0008](0008-acces-mongodb-mongoose.md) | Accès à MongoDB avec Mongoose (complète 0005) | Acceptée |
| [0009](0009-versionnage-et-publication.md) | Versionnage et publication (remplace le point 5 de 0004) | Acceptée |
| [0010](0010-base-interface-spartan.md) | Base d'interface avec Spartan et Tailwind v4 | Acceptée |
| [0011](0011-instruments-et-genres.md) | Instruments et genres en listes fermées | Acceptée |
| [0012](0012-fichiers-audio.md) | Fichiers audio : formats, limites et forme d'onde | Acceptée |
| [0013](0013-pagination-par-curseur.md) | Pagination par curseur pour les fils | Acceptée |
| [0014](0014-reactions-et-commentaires.md) | Likes et commentaires sur les pistes | Acceptée |
| [0015](0015-messagerie.md) | Messagerie entre membres | Acceptée |
| [0016](0016-publications.md) | Publications de texte dans le fil | Acceptée |
| [0017](0017-couleurs.md) | Couleurs de ListenIn (complète 0010) | Acceptée |
| [0018](0018-typographie.md) | Typographie de ListenIn (complète 0010) | Acceptée |
| [0019](0019-notifications.md) | Notifications dans l'application | Acceptée |
| [0020](0020-photo-de-profil.md) | Photo de profil | Acceptée |

## Modèle (MADR « minimal »)

Le fichier se nomme `NNNN-titre-en-minuscules.md`. Un choix à plusieurs options commence par une **étude comparative** (critères, options, comparaison) ; l'ADR en garde la conclusion.

```markdown
# Titre court : le problème et la solution

- Statut : proposée | acceptée | remplacée par NNNN
- Date : AAAA-MM-JJ
- Confiance : faible | moyenne | élevée
- Réversibilité : facile | modérée | coûteuse

## Contexte et problème
Pourquoi cette décision est nécessaire.

## Options envisagées
* Option A
* Option B

## Décision
Option retenue : « … », parce que …

### Conséquences
* Bon : …
* Mauvais : …
```
