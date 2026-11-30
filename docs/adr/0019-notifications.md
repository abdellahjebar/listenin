# ADR 0019 : notifications dans l'application

- Statut : acceptée
- Date : 2026-11-30
- Confiance : élevée pour le modèle et les règles, moyenne pour les destinations des clics (pas encore de page par piste ou par publication)
- Réversibilité : modérée (une collection et son module ; les autres modules ne font qu'émettre des événements)

## Contexte et problème

Un membre ne sait pas qu'on a aimé ou commenté son morceau, ni qu'une demande de message l'attend, sauf en allant voir. L'ADR 0015 a prévu le canal d'événements (SSE) aussi pour les notifications. Il faut décider ce qui est notifié, comment c'est stocké et regroupé, comment le badge se vide, combien de temps on garde, et où mène un clic.

Sources consultées le 30 novembre 2026 : Smashing Magazine (notifications, 2025), Nielsen Norman Group (indicateurs et notifications), Apple Human Interface Guidelines (notifications), design systems de Visa (badges, panneau de notifications) et SAP Fiori, Braze (cécité au point rouge), articles sur le regroupement (DEV, SuprSend, HackerNoon), GitHub (conservation des notifications, avril 2026), OneUptime et MongoDB (modèle, index TTL), aide LinkedIn, guides d'accessibilité (Atlassian, Customer.io, eBay). Rien d'officiel n'a été trouvé sur Instagram, LinkedIn ou YouTube pour le regroupement et le badge ; le passage de Smashing sur le regroupement n'a pas pu être lu.

## Ce que la recherche apprend

- **La fatigue des notifications** est la plainte la plus fréquente des tests d'utilisabilité : peu de notifications, pertinentes, regroupées.
- **Un badge ne compte que les non-lus** et se vide quand on ouvre les notifications (Apple) ; un point permanent n'est plus vu (Braze).
- **Regrouper** : « X et N autres ont aimé… », par une clé de regroupement ; un like retiré décrémente le groupe.
- **Conservation** : GitHub garde 3 mois (avril 2026). MongoDB supprime avec un index TTL sur une date.

## 1. Le stockage

| Critère | Poids | A. Un document par action, regroupé à la lecture | **B. Un document par groupe, mis à jour à l'écriture** |
|---|---|---|---|
| Regroupement « X et N autres » | 30 | 3 | 5 |
| Pagination simple | 25 | 2 | 5 |
| Like retiré, contenu supprimé | 20 | 4 | 4 |
| Simplicité d'écriture | 15 | 5 | 3 |
| Volume | 10 | 2 | 5 |
| **Total** | | **63 %** | **91 %** |

**Décision B.** Une collection `notifications` :

- `recipientId`, `type` (`like`, `comment`, `message_request`, `request_accepted`), `target` `{ type, id }` (piste, publication ou conversation), `groupKey` (unique par destinataire) ;
- `actors` : les derniers membres (5 au plus, le plus récent d'abord), `actorCount` ;
- `excerpt` : l'extrait d'un commentaire ou d'une demande (140 caractères) ;
- `updatedAt`, `seenAt`, `readAt`, `expiresAt`.

Les **likes** d'un même contenu forment un seul groupe (`like:track:<id>`) : un nouveau like y ajoute le membre, incrémente le nombre, le remet « non vu » et « non lu ». Un like retiré l'enlève ; un groupe vide est supprimé. Un **commentaire**, une **demande de message** ou une **demande acceptée** forment chacun leur document.

## 2. Les déclencheurs

- Un **like** sur mon morceau ou ma publication (regroupés).
- Un **commentaire** sur mon morceau ou ma publication.
- Une **demande de message** reçue ; ma **demande acceptée**.
- **Jamais** : pour mes propres actions ; de la part d'un membre que j'ai bloqué ; pour chaque message d'une conversation acceptée (le badge de Messages le fait déjà).

## 3. Le badge et l'état « lu »

| Critère | Poids | A. Non lues jusqu'au clic, badge compris | **B. « Vue » à l'ouverture, « lue » au clic** |
|---|---|---|---|
| Badge qui ne lasse pas | 35 | 2 | 5 |
| Trace de ce qui n'a pas été traité | 30 | 5 | 5 |
| Simplicité | 20 | 5 | 3 |
| Cohérence avec Messages | 15 | 4 | 4 |
| **Total** | | **77 %** | **87 %** |

**Décision B.** Le badge compte les notifications **non vues** ; **ouvrir le panneau** les marque vues (badge à zéro). Chacune garde son **point** jusqu'au clic ou « Tout marquer comme lu » ; l'onglet « Non lues » les liste.

## 4. Conservation, livraison, suppression

- **90 jours** : `expiresAt`, index TTL ; le délai repart quand un groupe de likes est mis à jour.
- **En direct** : événement SSE `notification` (le nombre de non vues), sur le flux existant. Pas d'e-mail ni de notification push, pas de fenêtre de regroupement dans le temps.
- **Supprimer une piste ou une publication** supprime ses notifications (événements `TrackDeleted`, `PostDeleted`). Une piste redevenue privée garde les siennes : son propriétaire la voit toujours.
- **Bloquer un membre** n'efface pas l'historique, mais ses actions ne notifient plus.

## 5. Où mène un clic

Il n'existe pas encore de page par piste ou par publication :

| Notification | Destination |
|---|---|
| Like ou commentaire sur une piste | Mes pistes, la piste mise en évidence |
| Like ou commentaire sur une publication | Mon profil, onglet Publications, la publication mise en évidence |
| Demande de message, demande acceptée | La conversation |

Le clic marque la notification comme lue.

## Architecture

Un module **Notifications**, qui possède la collection. Les **Interactions** et la **Messagerie** émettent des événements internes (`LikeAdded`, `LikeRemoved`, `CommentAdded`, `MessageRequested`, `ConversationAccepted`) ; le module Notifications s'y abonne, applique les règles (soi-même, blocage) et pousse l'événement en direct. Aucun module ne dépend de lui.

## Conséquences

* Bon : peu de notifications, regroupées, un badge qui se vide : on évite la fatigue.
* Bon : aucun module existant ne dépend des notifications ; elles s'abonnent.
* Mauvais : un document de groupe à maintenir (ajout, retrait) au lieu d'une simple insertion.
* Mauvais : des destinations provisoires, faute de pages par contenu.

## Déclencheurs de révision

- **Pages par piste et par publication** : y diriger les clics.
- **Plus de types** (abonnements, mentions) : nouvelles clés de groupe, peut-être un onglet.
- **Réglages** : couper un type de notification, mettre en sourdine.
- **E-mail ou notification push** : un résumé périodique, avec une fenêtre de regroupement dans le temps.
- **Le signalement (#108)** : une notification à l'auteur d'un signalement traité (DSA, article 16).
