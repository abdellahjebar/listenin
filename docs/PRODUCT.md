# Produit

Document de référence du **palier 1**, et des **échanges** du palier 2 (likes, commentaires, messagerie, publications, notifications, photo de profil). Les critères d'acceptation détaillés sont dans [USER-STORIES.md](USER-STORIES.md).

## En une phrase

ListenIn est un réseau pour musiciens : chacun y présente ce qu'il a joué, et on l'**écoute** avant de jouer avec lui.

## Le communiqué (ce que dira la première version)

Un guitariste qui cherche un groupe crée son profil, dépose trois morceaux avec ses crédits et les ouvre aux membres. Une bassiste de la même ville le trouve en cherchant « guitare, blues », écoute ses morceaux, et le contacte par le lien qu'il a laissé sur son profil.

**Questions fréquentes**

- *Qui peut écouter mes morceaux ?* Personne tant qu'ils sont privés. Les membres connectés, si vous les ouvrez aux membres. Jamais un visiteur sans compte.
- *Comment me contacte-t-on ?* Par le lien ou l'adresse que vous choisissez d'afficher, ou par un message dans ListenIn. Le premier message d'un inconnu arrive dans vos « Demandes » : vous l'acceptez, l'ignorez ou bloquez son auteur.
- *Puis-je déposer une reprise ?* Seulement si vous en avez le droit : vous l'attestez à chaque dépôt, et tout morceau peut être signalé.
- *Qui peut commenter mes morceaux ?* Les membres qui peuvent les écouter. Vous supprimez les commentaires de vos morceaux, et tout commentaire peut être signalé.

## Utilisateurs visés

Musiciens **amateurs et semi-professionnels** : groupes locaux, jam sessions, projets. Le profil et les crédits sont conçus pour s'étendre plus tard aux professionnels.

Deux personas fictifs guident les choix :

- **Lina**, guitariste amateur, veut montrer ce qu'elle joue et trouver un groupe près de chez elle.
- **Marc**, batteur d'un groupe, cherche un bassiste et veut l'entendre avant de le rencontrer.

## Décisions de cadrage

| Sujet | Décision |
|---|---|
| Écoute | Réservée aux utilisateurs connectés |
| Visibilité d'une piste | *Privée* (par défaut) ou *membres* ; le niveau « public sur le web » viendra quand le besoin se présentera |
| Contact | Un champ optionnel (lien ou adresse e-mail), visible des membres seulement |
| Crédits | Par piste : le rôle ou l'instrument joué, et un texte libre pour les autres musiciens |
| Légende | Par piste, facultative : quelques mots pour la présenter dans « Découvrir » (280 caractères) ; les publications complètes sont pour le palier 2 |
| Droits d'auteur | Conditions d'utilisation à l'inscription, attestation enregistrée à chaque dépôt, signalement, retrait possible |
| Likes et commentaires | Sur les pistes, en attendant les publications ; suppression par l'auteur et le propriétaire de la piste, signalement (ADR 0014) |
| Messagerie | Conversations à deux, demandes de message pour les inconnus, blocage, temps réel par SSE (ADR 0015) |
| Publications | Texte seul (1 000 caractères), modifiable, dans un fil mixte avec les pistes ; likes et commentaires comme sur une piste (ADR 0016) |
| Notifications | Likes regroupés, commentaires, demandes et demandes acceptées ; un badge qui se vide à l'ouverture, conservation 90 jours (ADR 0019) |
| Photo de profil | JPEG, PNG ou WebP recadré en carré, ré-encodé sans aucune métadonnée ; visible des membres seulement (ADR 0020) |

## Périmètre du palier 1

| Domaine | User stories |
|---|---|
| Identité | 1. S'inscrire · 2. Se connecter et se déconnecter |
| Profil | 3. Remplir son profil · 4. Afficher un moyen de contact · 5. Consulter le profil d'un musicien |
| Portfolio | 6. Déposer une piste · 7. Gérer ses pistes · 8. Choisir la visibilité · 9. Écouter une piste |
| Découvrir | 10. Parcourir les pistes récentes |
| Recherche | 11. Chercher des musiciens · 12. Chercher des pistes (par les mots du titre) |
| Confiance | 13. Signaler un contenu |

## Échanges (palier 2, avancés)

| Domaine | User stories |
|---|---|
| Interactions | 14. Aimer une piste · 15. Commenter une piste |
| Messagerie | 16. Écrire à un musicien |
| Publications | 17. Publier un texte (ADR 0016) |
| Notifications | 18. Être prévenu de ce qui me concerne (ADR 0019) |

Ordre de réalisation : 14, 15, 16, 17, puis 18. Le signalement (**13**) est reporté, mais reste **obligatoire avant toute ouverture** (voir plus bas) : il couvrira alors les pistes, les commentaires et les messages.

## Hors périmètre du palier 1

| Exclu | Prévu pour |
|---|---|
| Demandes de contact, réseau, partage ciblé d'une piste privée | Palier 2 |
| Lien de partage vers l'extérieur, écoute sans compte | Quand le besoin se présentera |
| Flux d'activité, annonces, lecteur enrichi (forme d'onde, égaliseur) | Plus tard |
| Vérification des crédits, tarifs, disponibilités | Extension vers les professionnels |
| Interface d'administration et de modération | Les signalements se traitent à la main |
| Photo de profil (des initiales la remplacent) | Plus tard |
| Conversations de groupe | Après les demandes de contact (ADR 0015) |
| Application mobile, paiement | Non prévus |

## Bloquant avant toute ouverture à d'autres utilisateurs

Ces points ne bloquent pas le développement, seulement la mise en ligne :

- mot de passe oublié ;
- traitement des signalements et retrait d'un contenu par l'exploitant ; le signalement lui-même est **obligatoire** pour tout hébergeur, quelle que soit sa taille (DSA, article 16, ADR 0014) ;
- suppression de son compte et de ses données ;
- vérification du cadre juridique (droits d'auteur, données personnelles, conditions d'utilisation, lecture des articles 16 et 19 du DSA), qui **n'a pas encore été faite** ;
- conditions d'utilisation qui disent que les messages sont conservés en clair et lus par l'exploitant seulement pour traiter un signalement (ADR 0015).

## Le palier 1 est réussi quand

1. **Le scénario de démonstration passe** avec deux comptes de test : s'inscrire, remplir son profil, déposer une piste, l'ouvrir aux membres, être trouvé par l'autre compte, être écouté, afficher le contact.
2. Chaque user story a ses critères d'acceptation **couverts par des tests**.
3. La **matrice d'autorisation** est testée, refus compris.
4. La CI est verte.
5. L'accessibilité est vérifiée sur les écrans principaux.

Un essai avec de vrais musiciens est le critère du palier suivant : il suppose un déploiement restreint et les points bloquants ci-dessus.

## Questions ouvertes

- ~~Instruments et genres : liste fermée ou saisie libre ?~~ Listes fermées, voir l'[ADR 0011](adr/0011-instruments-et-genres.md).
- ~~Formats audio, taille et durée maximales ?~~ MP3 et AAC, 50 Mo, 15 minutes, voir l'[ADR 0012](adr/0012-fichiers-audio.md).
