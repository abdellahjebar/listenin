# Matrice d'autorisation

Qui peut faire quoi au palier 1 et pour les échanges (likes, commentaires, messagerie : ADR 0014 et 0015). Chaque ligne devient au moins un **test d'API**, refus compris. Vocabulaire : [DOMAIN.md](DOMAIN.md).

## Politique de réponse

| Situation | Réponse |
|---|---|
| Action réservée, demandée sans être connecté | **401**, sans autre détail |
| Ressource qui n'existe pas | **404** |
| Ressource d'un autre membre que l'on n'a pas le droit de voir (piste privée) | **404** : refus **sans révéler** qu'elle existe |
| Modification ou suppression de la piste d'un autre, même visible | **404**, pour une règle unique sur les pistes des autres |
| Commentaire d'un autre, sur la piste d'un autre ; conversation dont on n'est pas participant ; membre qui nous a bloqués | **404**, même règle |
| Données invalides | **400**, avec le champ en erreur |
| Action que l'état interdit (deuxième message d'une demande non acceptée) | **409** |
| Trop de tentatives (connexion, inscription, dépôts, commentaires, messages) | **429**, message neutre (ADR 0006, 0012, 0014, 0015) |
| Requête qui modifie des données sans l'en-tête `Origin` de ListenIn (requête forgée, SEC-10) | **403** |

Une seule règle à retenir : **ce qu'on n'a pas le droit de toucher n'existe pas pour nous.** Le code 403 ne sert donc **jamais** à refuser l'accès à une ressource ; il est réservé aux requêtes d'une origine étrangère, refusées avant tout examen des droits.

## Matrice

V = visiteur, M = membre (pas propriétaire), P = propriétaire. Pour un commentaire, P est son auteur **ou** le propriétaire de la piste ; pour une conversation, P est un participant. ✅ autorisé, ❌ refusé (code entre parenthèses).

| N° | Action | V | M | P | Story |
|---|---|---|---|---|---|
| A1 | S'inscrire | ✅ | – | – | 1 |
| A2 | Se connecter | ✅ | – | – | 2 |
| A3 | Se déconnecter | – | ✅ | ✅ | 2 |
| A4 | Modifier un profil (le sien uniquement : il n'existe pas de route vers celui d'un autre) | ❌ (401) | – | ✅ | 3 |
| A5 | Modifier ou retirer son contact | ❌ (401) | – | ✅ | 4 |
| A6 | Consulter un profil | ❌ (401) | ✅ | ✅ | 5 |
| A7 | Voir le contact d'un profil | ❌ (401) | ✅ | ✅ | 4, 5 |
| A8 | Déposer une piste | ❌ (401) | – | ✅ | 6 |
| A9 | Lister ses pistes, privées comprises | ❌ (401) | – | ✅ | 7 |
| A10 | Modifier titre et crédits d'une piste | ❌ (401) | ❌ (404) | ✅ | 7 |
| A11 | Supprimer une piste | ❌ (401) | ❌ (404) | ✅ | 7 |
| A12 | Changer la visibilité d'une piste | ❌ (401) | ❌ (404) | ✅ | 8 |
| A13 | Voir ou écouter une piste *membres* | ❌ (401) | ✅ | ✅ | 9 |
| A14 | Voir ou écouter une piste *privée* | ❌ (401) | ❌ (404) | ✅ | 9 |
| A15 | Parcourir « Découvrir » (pistes *membres* seulement) | ❌ (401) | ✅ | ✅ | 10 |
| A16 | Chercher des musiciens | ❌ (401) | ✅ | ✅ | 11 |
| A17 | Chercher des pistes (pistes *membres* seulement, même pour le propriétaire) | ❌ (401) | ✅ | ✅ | 12 |
| A18 | Signaler un contenu que l'on peut voir : piste *membres*, commentaire, message reçu (une fois) | ❌ (401) | ✅ | ❌ (400, son propre contenu) | 13 |
| A19 | Signaler une piste *privée*, ou un contenu que l'on ne peut pas voir | ❌ (401) | ❌ (404) | ❌ (400) | 13 |
| A20 | Savoir qu'un contenu est signalé, ou par qui | ❌ | ❌ | ❌ | 13 |
| A21 | Aimer une piste *membres*, retirer son like (sans effet s'il est déjà fait) | ❌ (401) | ✅ | ✅ | 14 |
| A22 | Aimer une piste *privée* | ❌ (401) | ❌ (404) | ✅ | 14 |
| A23 | Lire les commentaires d'une piste *membres* | ❌ (401) | ✅ | ✅ | 15 |
| A24 | Commenter une piste *membres* | ❌ (401) | ✅ | ✅ | 15 |
| A25 | Lire ou écrire les commentaires d'une piste *privée* | ❌ (401) | ❌ (404) | ✅ | 15 |
| A26 | Supprimer un commentaire | ❌ (401) | ❌ (404) | ✅ | 15 |
| A27 | Écrire à un membre : ouvre une demande, ou écrit dans la conversation existante | ❌ (401) | ✅ | – | 16 |
| A28 | S'écrire à soi-même | – | – | ❌ (400) | 16 |
| A29 | Écrire dans une demande pas encore acceptée : son auteur après le premier message, sa destinataire avant de l'accepter | ❌ (401) | – | ❌ (409) | 16 |
| A30 | Lire une conversation, y répondre | ❌ (401) | ❌ (404) | ✅ | 16 |
| A31 | Accepter ou ignorer une demande (son destinataire seulement ; une demande ignorée reste récupérable) | ❌ (401) | ❌ (404) | ✅ | 16 |
| A32 | Bloquer ou débloquer un membre | ❌ (401) | ✅ | – | 16 |
| A33 | Écrire à un membre qui nous a bloqués | ❌ (401) | ❌ (404) | – | 16 |
| A34 | Recevoir le flux d'événements (ses propres conversations seulement) | ❌ (401) | ✅ | ✅ | 16 |
| A35 | Publier un texte | ❌ (401) | – | ✅ | 17 |
| A36 | Lire les publications (fil, profil d'un membre) | ❌ (401) | ✅ | ✅ | 17 |
| A37 | Modifier ou supprimer une publication (P : son auteur) | ❌ (401) | ❌ (404) | ✅ | 17 |
| A38 | Aimer et commenter une publication ; en supprimer un commentaire (P : l'auteur du commentaire ou de la publication) | ❌ (401) | ✅ (supprimer : ❌ 404) | ✅ | 17 |
| A39 | Lire ses notifications, leur nombre non vu | ❌ (401) | – | ✅ | 18 |
| A40 | Marquer ses notifications vues, une notification lue, ou toutes lues | ❌ (401) | – | ✅ | 18 |
| A41 | Lire ou marquer la notification d'un autre membre | ❌ (401) | ❌ (404) | – | 18 |
| A42 | Changer ou retirer sa photo de profil (la sienne uniquement : il n'existe pas de route vers celle d'un autre) ; voir celle d'un membre suit A6 | ❌ (401) | – | ✅ | 19 |

## Règles de filtrage

Au-delà des droits sur une action, ce que **contiennent** les réponses :

- **F1.** Un profil consulté par un autre membre n'indique ni ses pistes privées ni leur **nombre**.
- **F2.** Les listes de « Découvrir » et de recherche ne contiennent **jamais** de piste privée, y compris pour leur propriétaire.
- **F3.** Aucune réponse à un membre autre que le propriétaire ne contient l'attestation ni les signalements d'une piste.
- **F4.** Un message de connexion refusée est **identique** pour une adresse inconnue et pour un mauvais mot de passe.
- **F5.** Les likes et les commentaires d'une piste *privée*, compteurs compris, ne figurent dans aucune réponse à un autre membre.
- **F6.** `likedByMe` ne concerne que le membre qui demande ; aucune réponse ne dit qui a aimé une piste.
- **F7.** Le flux d'événements d'un membre ne contient que les conversations dont il est participant.
- **F8.** L'expéditeur d'une demande ignorée, ou un membre bloqué, ne voit **aucune différence** dans les réponses qu'il reçoit.
- **F9.** Les notifications d'un membre, et l'événement `notification` du flux, ne concernent que lui.

## Tests à écrire

Pour chaque ligne A1 à A41 : un test par cas ✅ et un test par cas ❌, plus un test par règle F1 à F9. Les lignes A21 à A41 s'écrivent avec leur tranche. Les tests nomment la ligne qu'ils couvrent (par exemple `A14 : un membre ne peut pas écouter la piste privée d'un autre (404)`), pour que la matrice reste la table de couverture.

## Points tranchés ailleurs

- **Inscription avec une adresse déjà utilisée** : message clair, risque accepté (ADR 0006).

## Points à confirmer

- **A18, se signaler soi-même** : refusé (400) parce que ça n'a pas de sens. À confirmer.
