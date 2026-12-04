# ADR 0016 : publications de texte dans le fil

- Statut : acceptée
- Date : 2026-11-29
- Confiance : moyenne (le modèle du fil est un choix serré ; voir les déclencheurs)
- Réversibilité : modérée (la référence générique des interactions et le fil mixte se retouchent sans tout refaire)

## Contexte et problème

« Découvrir » (story 10) présente les pistes *membres* comme des publications, avec leur légende (280 caractères). Les membres veulent aussi publier un texte sans morceau : « Je cherche un batteur pour un projet jazz à Nice ». C'est le ticket #97, qui pose cinq questions :

1. **L'unité du fil** : des pistes et des publications côte à côte, ou tout devient publication ?
2. **Le contenu** d'une publication : texte seul, piste jointe, images ?
3. **La modification** d'une publication.
4. **Les likes et commentaires** sur une publication (déclencheur prévu par l'ADR 0014).
5. **La visibilité et l'ordre** du fil.

Sources consultées le 29 novembre 2026 : aide LinkedIn (contenu partagé, Share API), aide SoundCloud (confidentialité des pistes, republications, pistes introuvables), analyses de BandLab (Alderbrook, aide « Profile & Feed »), documentation MongoDB (modèle polymorphe) et articles sur les likes polymorphes. Ni LinkedIn ni SoundCloud ne documentent ce que devient un contenu repartagé quand l'original disparaît ou redevient privé ; BandLab ne publie pas la liste de ses types de publication.

## 1. L'unité du fil

### Options

- **A. Fil mixte** : les pistes comme aujourd'hui, plus des publications de texte
- **B. Tout devient publication** : partager une piste crée une publication, la légende devient son texte

### Étude comparative (notes sur 5)

| Critère | Poids | A | B |
|---|---|---|---|
| Coût de migration | 25 | 5 | 2 |
| Risque pour les likes et commentaires existants | 20 | 5 | 2 |
| Cohérence du modèle à long terme | 25 | 3 | 5 |
| Simplicité du fil (requêtes, curseur) | 20 | 3 | 5 |
| Évolution (republier une piste, plusieurs pistes) | 10 | 3 | 5 |
| **Total** | | **78 %** | **73 %** |

B déplacerait les likes et commentaires des pistes vers des publications, et poserait une question sans bonne réponse : une piste citée par deux publications, à laquelle appartiennent ses likes ? BandLab montre lui aussi un fil où se mêlent morceaux et messages.

### Décision

**A : fil mixte.** « Découvrir » lit les pistes *membres* et les publications avec le même curseur (date, puis identifiant, ADR 0013), fusionne les deux listes par date et en garde `limit`. Chaque élément porte son genre : `{ kind: 'track', track, musician }` ou `{ kind: 'post', post, author }`.

## 2. Le contenu d'une publication

### Options

- **A. Texte seul**, 1 à 1 000 caractères
- **B. Texte et une piste jointe**
- **C. Texte et images**

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Coût | 30 | 5 | 3 | 1 |
| Utilité pour des musiciens | 30 | 3 | 4 | 5 |
| Règles simples (droits, visibilité) | 25 | 5 | 3 | 2 |
| Modération | 15 | 5 | 4 | 2 |
| **Total** | | **89 %** | **70 %** | **54 %** |

C demande un ADR à lui seul : stockage, vérification du contenu (comme SEC-6 pour l'audio), redimensionnement, modération. B ramène la question « et si la piste redevient privée ? », que les plateformes ne documentent pas.

### Décision

**A : texte seul**, 1 à 1 000 caractères, affiché comme du texte (jamais interprété comme du HTML), retours à la ligne permis.

## 3. Modifier une publication

| Critère | Poids | A. Jamais | **B. Oui, avec la mention « modifiée »** |
|---|---|---|---|
| Utilité (faute de frappe, annonce mise à jour) | 40 | 1 | 5 |
| Transparence pour les lecteurs | 30 | 5 | 4 |
| Coût | 30 | 5 | 4 |
| **Total** | | **68 %** | **88 %** |

**B.** Une annonce (« groupe complet ») doit pouvoir être mise à jour. La publication garde `editedAt`, affiché « modifiée ». Les commentaires restent non modifiables (ADR 0014).

## 4. Likes et commentaires sur les publications

**Une référence générique `{ type, id }`**, le déclencheur prévu par l'ADR 0014 et le modèle courant pour des likes sur plusieurs types de contenus : un champ qui dit le type, un identifiant, un index composé sur les deux, un compteur dans le contenu.

- **Migration** : `targetType: 'track'` ajouté aux likes et commentaires existants, `trackId` renommé `targetId`, index recréés. Script idempotent, testé, lancé une fois.
- **Routes** : `/api/posts/{postId}/like` et `/api/posts/{postId}/comments`, mêmes règles que pour les pistes (A21 à A26). Supprimer un commentaire : son auteur ou l'auteur de la publication.
- **Compteurs** `likeCount` et `commentCount` dans la publication, tenus par le module Publications à la demande des Interactions, comme pour les pistes ; `likedByMe` en une requête par page.
- **Écrans** : le bouton « J'aime » et le fil de commentaires deviennent génériques (cible piste ou publication).
- **Suppression** : supprimer une publication supprime ses likes et ses commentaires (événement interne `PostDeleted`).

## 5. Visibilité et ordre

- Une publication est **visible de tous les membres**, comme une piste *membres* ; jamais d'un visiteur. Pas de publication privée.
- **Ordre chronologique**, par curseur (ADR 0013).
- **Limite** : 10 publications par jour et par membre (429 au-delà).
- **Contrat** : le fil change de forme (éléments à genre) ; en version 0.x, une version mineure suffit (0.11.0).

## Conséquences

- Bon : la fonction arrive sans toucher aux pistes ni à leurs likes et commentaires.
- Bon : les interactions valent pour tout contenu ; les prochains (publications avec images, événements) s'y brancheront.
- Mauvais : un fil qui lit deux collections ; à revoir si un troisième genre arrive.
- Mauvais : une migration des likes et commentaires existants.

## Déclencheurs de révision

- **Joindre une piste à une publication** : décider du sort d'une piste redevenue privée (proposition : la masquer et afficher « morceau indisponible »).
- **Images** : nouvel ADR (stockage, vérification, modération).
- **Un troisième genre dans le fil**, ou un fil trié autrement que par date : une collection « fil » dénormalisée.
- **Le signalement (#108)** couvrira les publications.
