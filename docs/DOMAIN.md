# Modèle de domaine

Les domaines du palier 1 et des échanges (palier 2, ADR 0014 et 0015), leurs frontières et leur vocabulaire. Tiré de [PRODUCT.md](PRODUCT.md) et de [USER-STORIES.md](USER-STORIES.md) ; les règles d'accès sont dans [AUTHORIZATION.md](AUTHORIZATION.md).

## Les domaines

| Domaine | Responsabilité | Possède | Stories |
|---|---|---|---|
| **Identité** | Comptes, connexion, session, acceptation des conditions d'utilisation | Compte, Acceptation des conditions | 1, 2 |
| **Profil** | Ce qu'un musicien dit de lui | Profil, Contact | 3, 4, 5 |
| **Portfolio** | Les morceaux d'un musicien et qui peut les entendre | Piste, Fichier audio, Crédit, Attestation | 6, 7, 8, 9 |
| **Découverte et recherche** | Trouver des musiciens et des pistes | rien : elle **lit** Profil et Portfolio | 10, 11, 12 |
| **Publications** | Ce qu'un membre publie sans morceau | Publication | 17 |
| **Notifications** | Prévenir un membre de ce qui le concerne | Notification | 18 |
| **Interactions** | Réagir à une piste ou à une publication | Like, Commentaire | 14, 15, 17 |
| **Messagerie** | Conversations entre membres | Conversation, Message, Blocage | 16 |
| **Confiance** | Alerter sur un contenu (piste, commentaire, message) | Signalement | 13 |

Chaque domaine est un **module** du backend (ADR 0001) : ses routes, sa logique et ses données. Un module ne modifie jamais les données d'un autre ; il passe par l'interface que l'autre expose.

## Carte des contextes

```mermaid
flowchart LR
    ID[Identité] -- "identifiant du membre" --> PR[Profil]
    ID -- "identifiant du membre" --> PF[Portfolio]
    ID -- "identifiant du membre" --> CO[Confiance]
    PR -- "profils (lecture)" --> DR[Découverte et recherche]
    PF -- "pistes « membres » (lecture)" --> DR
    PF -- "piste visible ? (lecture)" --> IN[Interactions]
    ID -- "identifiant du membre" --> PB[Publications]
    PB -- "publication visible ? (lecture)" --> IN
    PB -- "publications (lecture)" --> DR
    ID -- "identifiant du membre" --> IN
    ID -- "identifiant du membre" --> MS[Messagerie]
    PF -- "piste signalée (référence)" --> CO
    IN -- "commentaire signalé (référence)" --> CO
    MS -- "message signalé (référence)" --> CO
```

- **Identité** est en amont de tout : les autres domaines ne connaissent d'un membre que son **identifiant**, jamais son mot de passe ni sa session.
- **Découverte et recherche** est en lecture seule et ne voit **que** des pistes de visibilité *membres*. C'est Portfolio qui applique ce filtre, pas l'appelant.
- **Interactions** demande à Portfolio si le membre peut voir la piste ; elle n'applique pas elle-même les règles de visibilité. Le compteur de likes et de commentaires est rangé dans la piste, mais seul Portfolio l'écrit, à la demande d'Interactions (ADR 0014). Même règle pour une publication, avec le module Publications : un like ou un commentaire désigne sa cible par `{ type, id }` (ADR 0016).
- **Confiance** ne fait que référencer une piste, un commentaire ou un message ; elle ne les modifie ni ne les supprime.

## Glossaire

| Terme | Définition |
|---|---|
| **Visiteur** | Personne non connectée. Ne peut que s'inscrire ou se connecter. |
| **Membre** | Utilisateur connecté. |
| **Propriétaire** | Le membre qui a déposé une piste ou à qui appartient un profil. |
| **Exploitant** | Personne qui opère ListenIn (traitement manuel des signalements). Aucun écran pour l'instant. |
| **Compte** | Identité de connexion : adresse e-mail et mot de passe. Un compte a exactement un profil. |
| **Profil** | Ce que le musicien publie sur lui : nom, photo, instruments, genres, ville, présentation, contact. Visible de tous les membres. |
| **Contact** | Lien ou adresse e-mail optionnels, choisis par le musicien, visibles des membres seulement. |
| **Piste** | Un morceau déposé : titre, fichier audio, crédits, légende, visibilité. Appartient à un seul membre. |
| **Fichier audio** | Le contenu sonore d'une piste. N'existe pas sans sa piste. |
| **Crédit** | Ce que le propriétaire a joué sur la piste (rôle ou instrument), plus un texte libre pour les autres musiciens. |
| **Légende** | Ce que le musicien dit en partageant la piste (« enregistré en live, je cherche un batteur »), 280 caractères au plus. Facultative. Une publication de texte est un autre genre d'élément du fil (ADR 0016). |
| **Visibilité** | *Privée* : propriétaire seulement. *Membres* : tous les membres. |
| **Attestation** | Déclaration, faite à chaque dépôt, que le déposant détient les droits ou une autorisation. Enregistrée et conservée. |
| **Publication** | Texte d'un membre, sans morceau (1 000 caractères au plus), visible de tous les membres. Modifiable par son auteur (« modifiée »), supprimable. |
| **Notification** | Ce qui prévient un membre : like (regroupés par contenu), commentaire, demande de message, demande acceptée. « Vue » à l'ouverture du panneau, « lue » au clic ; gardée 90 jours. |
| **Like** | Un membre aime une piste ou une publication qu'il peut voir. Au plus un par membre et par contenu. |
| **Commentaire** | Texte d'un membre sous une piste qu'il peut voir (1 000 caractères au plus). Supprimable par son auteur et par le propriétaire de la piste. |
| **Conversation** | Échange de messages entre deux membres. À l'état *demande* tant que le destinataire ne l'a pas acceptée. |
| **Demande de message** | Conversation ouverte par un membre et pas encore acceptée : son auteur n'y envoie qu'un message, sa destinataire l'accepte avant de répondre. Ignorée, elle reste récupérable. |
| **Message** | Texte envoyé dans une conversation (2 000 caractères au plus). |
| **Blocage** | Décision d'un membre de ne plus recevoir de messages d'un autre. Le membre bloqué n'en est pas averti. |
| **Signalement** | Alerte d'un membre sur un contenu qu'il peut voir (piste *membres*, commentaire, message reçu), avec un motif. |
| **Conditions d'utilisation** | Texte versionné accepté à l'inscription. |

## Invariants

Règles toujours vraies, à vérifier par des tests :

1. Une piste est **privée à sa création**.
2. Une piste appartient à **un et un seul** membre, pour toute sa vie.
3. Supprimer une piste supprime son **fichier audio**.
4. Aucune piste n'existe **sans attestation** enregistrée.
5. Un membre fait **au plus un signalement** par contenu.
6. Le **contact** et les pistes ne sont jamais transmis à un visiteur.
7. Un compte n'est jamais créé **sans acceptation** enregistrée des conditions, avec sa date et sa version.
8. Une piste repassée en *privée* disparaît **aussitôt** de la découverte et de la recherche.
9. Un membre aime une piste **au plus une fois**.
10. Supprimer une piste supprime ses **likes, commentaires** et leurs signalements.
11. Deux membres ont **au plus une conversation** à deux.
12. Tant qu'une demande de message n'est pas acceptée, l'expéditeur n'y a envoyé **qu'un message**.
13. Un membre bloqué ne peut **ni écrire ni ouvrir** de conversation avec celui qui l'a bloqué.
14. Une publication appartient à **un et un seul** membre, pour toute sa vie.
15. Supprimer une publication supprime ses **likes et commentaires**.
16. Un membre n'est **jamais notifié** de ses propres actions, ni de celles d'un membre qu'il a bloqué.
17. Les likes d'un même contenu forment **une seule** notification pour son propriétaire.
18. Un membre a **au plus une** photo de profil ; une nouvelle **remplace** l'ancienne, qui est effacée, et elle ne garde **aucune métadonnée** du fichier reçu.
