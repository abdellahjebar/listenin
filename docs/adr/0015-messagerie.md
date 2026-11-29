# ADR 0015 : messagerie entre membres

- Statut : acceptée
- Date : 2026-11-29
- Confiance : élevée pour le temps réel, moyenne pour les règles de prise de contact (à revoir après un essai avec des musiciens)
- Réversibilité : modérée (le canal SSE est isolé derrière un service ; les conversations gardent une liste de participants)

## Contexte et problème

PRODUCT.md excluait la messagerie : on contactait un musicien par le lien de son profil. Les membres veulent maintenant **s'écrire dans ListenIn**. C'est un nouveau domaine, **Messagerie**, avec trois questions :

1. Comment les messages arrivent-ils **sans recharger la page** ?
2. **Qui peut écrire à qui**, sans ouvrir la porte au spam et au harcèlement ?
3. Conversations **à deux**, ou aussi **en groupe** ?

Sources consultées le 29 novembre 2026 : MDN (Server-Sent Events, WebSocket), aide-mémoire OWASP sur la sécurité des WebSocket, documentation nginx (WebSocket, module proxy), documentation MongoDB (change streams), mongodb-memory-server, Socket.IO (adaptateurs), aide LinkedIn (demandes de message, InMail, discussions de groupe, invitations). Les pages d'aide d'Instagram, Discord, SoundCloud et BandLab n'ont pas pu être lues (accès refusé) : seul le modèle de LinkedIn est vérifié.

## 1. Le temps réel

### Options

* **A. Interrogation régulière** : le navigateur redemande les nouveaux messages toutes les quelques secondes
* **B. Server-Sent Events (SSE)** pour recevoir, une route REST pour envoyer
* **C. WebSocket** dans les deux sens

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Rapidité perçue | 25 | 2 | 5 | 5 |
| Réutilisation de la sécurité existante | 25 | 5 | 5 | 2 |
| Simplicité d'infrastructure | 20 | 5 | 4 | 3 |
| Montée en charge sur plusieurs instances | 15 | 3 | 3 | 3 |
| Testabilité | 15 | 5 | 4 | 3 |
| **Total** | | **79 %** | **87 %** | **65 %** |

- **B garde toute la sécurité actuelle** : la connexion SSE est une requête GET ordinaire, qui porte le cookie de session ; l'envoi passe par une route REST soumise au contrat, au contrôle d'origine (SEC-10) et au limiteur. `EventSource` se **reconnecte seul**.
- **C demande une sécurité à part** : OWASP décrit le détournement de WebSocket entre sites (CSWSH). Il faudrait vérifier l'origine à la main à l'ouverture, revalider la session pendant la connexion et valider chaque message hors du contrat OpenAPI.
- **A** est simple mais lente, et coûteuse si beaucoup de membres sont connectés.

### Décision

**B : SSE pour recevoir, REST pour envoyer.**

- **Un seul flux par onglet** : `GET /api/events`, partagé par la messagerie et, plus tard, les notifications. En HTTP/1.1, un navigateur n'ouvre que **6 connexions par site** : plusieurs flux par onglet bloqueraient l'application. Au déploiement, **HTTP/2** lève cette limite.
- **Événements** : `message` (nouveau message), `conversation` (demande reçue, acceptée). Ils ne portent que de quoi mettre l'écran à jour ; le détail se lit par les routes REST, qui appliquent les droits.
- **Reconnexion** : à chaque reconnexion, l'application relit la liste des conversations. Pas de rejeu des événements manqués, ce qui évite de les conserver.
- **Signal de vie** : un commentaire SSE toutes les **25 secondes**. nginx coupe une connexion muette après 60 secondes (`proxy_read_timeout`).
- **Session** : vérifiée à l'ouverture, puis à chaque signal de vie ; une session expirée ou une déconnexion ferme le flux. **5 flux au plus par membre**.
- **nginx** : en-tête `X-Accel-Buffering: no` sur cette route, sinon nginx garde les événements en mémoire tampon. La compression de l'API ne doit pas s'appliquer à ce flux.
- **Contrat** : la route est décrite dans `openapi.yaml` (`text/event-stream`, schéma de chaque événement) et ignorée par le validateur de réponses, comme le dépôt de fichier.
- **Une seule instance de l'API** : les événements passent par un émetteur en mémoire. Avec plusieurs instances, il faudra les **change streams** de MongoDB, qui exigent un **replica set** (voir les déclencheurs).

## 2. Qui peut écrire à qui

### Options

* **A. Tout membre** écrit à tout membre
* **B. Seulement après une demande de contact acceptée**
* **C. Des demandes de message** : le premier message d'un inconnu attend que le destinataire l'accepte

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Protection contre le spam et le harcèlement | 35 | 1 | 5 | 4 |
| Facilité de prise de contact | 35 | 5 | 2 | 5 |
| Coût | 20 | 5 | 3 | 3 |
| Cohérence avec les demandes de contact prévues | 10 | 2 | 5 | 4 |
| **Total** | | **66 %** | **71 %** | **83 %** |

B oblige à se connecter avant de pouvoir dire pourquoi, ce qui freine le cas central de ListenIn : la bassiste qui écrit au guitariste qu'elle vient d'écouter. C est le modèle des demandes de message de LinkedIn.

### Décision

**C : des demandes de message.**

- Le **premier message** d'un membre à un autre ouvre une conversation à l'état **demande**. Elle arrive dans l'onglet « Demandes » du destinataire.
- Tant que la demande n'est pas acceptée, l'expéditeur ne peut envoyer **qu'un seul message**.
- Le destinataire peut :
  - **accepter** : la conversation devient normale ;
  - **ignorer** : la demande disparaît de sa liste, **sans que l'expéditeur le sache** ;
  - **bloquer** : le membre bloqué ne peut plus lui écrire, ni ouvrir de conversation. Il n'en est pas averti : ses envois répondent 404, comme pour un membre introuvable (AUTHORIZATION.md).
- **Signaler** une conversation est possible dès le départ : le signalement (story 13) gagne la cible `message`.
- **Limites** : **20 nouvelles conversations par jour** et par membre, 30 messages par minute (429 au-delà).
- **Message** : texte seul, 1 à 2 000 caractères, affiché comme du texte.

## 3. À deux ou en groupe

### Options

* **A. À deux** pour commencer
* **B. À deux et en groupe**

### Étude comparative (notes sur 5)

| Critère | Poids | A | B |
|---|---|---|---|
| Utilité pour des musiciens | 35 | 3 | 5 |
| Coût | 35 | 5 | 2 |
| Simplicité des règles | 30 | 5 | 2 |
| **Total** | | **86 %** | **61 %** |

Un groupe pose des questions que les conversations à deux n'ont pas : qui ajoute qui, qui retire, que devient une demande à plusieurs. LinkedIn réserve les discussions de groupe aux relations déjà acceptées.

### Décision

**A : à deux pour commencer.** Le modèle garde une **liste de participants**, pour que les groupes s'ajoutent sans tout refaire, réservés aux contacts acceptés.

## Précision du 29 novembre 2026 : accepter avant de répondre

Avant de réaliser la messagerie (#112), une question restait ouverte : répondre à une demande vaut-il acceptation ? Vérifié le 29 novembre 2026 : LinkedIn, Instagram et X demandent d'accepter explicitement (la documentation de l'API X précise que répondre n'accepte pas) ; Messenger accepte à la première réponse.

| Critère | Poids | Répondre accepte | **Accepter d'abord** |
|---|---|---|---|
| Contrôle du destinataire | 30 | 3 | 5 |
| Cohérence avec les grandes plateformes | 25 | 2 | 5 |
| Simplicité pour l'utilisateur | 25 | 5 | 3 |
| Simplicité technique | 20 | 5 | 4 |
| **Total** | | 73 % | **86 %** |

Décision : **le destinataire accepte avant de répondre** (sinon 409). Comme sur LinkedIn, une demande ignorée reste récupérable (boîte « ignorées »). Aucun accusé de lecture n'est montré à l'autre membre.

## Le modèle

- **Conversation** : `{ participants: [id, id], pairKey, status: 'request' | 'accepted', initiatorId, lastMessageAt, readAt: { [memberId]: date } }`. `pairKey` (les deux identifiants triés) porte un index unique : **une seule conversation** par paire de membres.
- **Message** : `{ conversationId, authorId, body, createdAt }`, index `{ conversationId, createdAt, _id }`, paginé par curseur (ADR 0013).
- **Blocage** : `{ blockerId, blockedId }`, index unique.
- **Non lus** : déduits de `readAt` et de `lastMessageAt`.
- Les messages sont conservés **en clair** dans la base : pas de chiffrement de bout en bout. Les conditions d'utilisation le diront ; l'exploitant ne les lit que pour traiter un signalement.

## Conséquences

* Bon : temps réel sans nouvelle surface de sécurité ; l'envoi passe par le contrat et les contrôles existants.
* Bon : un inconnu peut écrire, le destinataire garde la main.
* Bon : un canal d'événements prêt pour les notifications.
* Mauvais : une connexion ouverte par onglet, à prévoir dans l'hébergement (HTTP/2, délais du proxy).
* Mauvais : une seule instance de l'API tant qu'il n'y a pas de replica set.
* Mauvais : pas de groupes au départ.

## Déclencheurs de révision

- **Plusieurs instances de l'API** : change streams de MongoDB, donc replica set (qui permet aussi les transactions de l'ADR 0014).
- **Groupes** : après les demandes de contact (palier 2), réservés aux contacts acceptés.
- **Abus malgré les limites** : réserver les demandes aux membres au profil complet, ou revoir l'option B.
- **Pièces jointes** (un extrait audio dans un message) : nouvel ADR, avec les règles de l'ADR 0012.
- **Suppression de compte** (bloquant avant ouverture) : décider du sort des messages envoyés.
