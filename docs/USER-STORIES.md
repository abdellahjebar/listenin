# User stories du palier 1 et des échanges

Référence des critères d'acceptation. Le cadrage est dans [PRODUCT.md](PRODUCT.md).

**Vocabulaire :** un *membre* est un utilisateur connecté. Une piste est *privée* (visible de son propriétaire seulement) ou *membres* (visible de tous les membres). « Refusé sans révéler » signifie que la réponse ne permet pas de savoir si la ressource existe.

## Identité

### 1. S'inscrire

*En tant que musicien, je veux créer un compte, afin de présenter mon travail.*

- Étant donné un visiteur, quand il fournit un nom, une adresse e-mail et un mot de passe valides et accepte les conditions d'utilisation, alors son compte est créé et il est connecté.
- Étant donné un visiteur, quand il n'accepte pas les conditions d'utilisation, alors l'inscription est refusée.
- Étant donné une adresse e-mail déjà utilisée, quand un visiteur s'inscrit avec elle, alors l'inscription est refusée avec un message clair.
- Étant donné un champ invalide, quand le visiteur envoie le formulaire, alors le champ en erreur est indiqué et aucun compte n'est créé.
- Étant donné un mot de passe de moins de 15 caractères, quand le visiteur s'inscrit, alors l'inscription est refusée avec la règle expliquée.
- Étant donné une inscription réussie, alors l'acceptation des conditions est enregistrée avec sa date et la version du texte.

### 2. Se connecter et se déconnecter

*En tant que musicien inscrit, je veux me connecter et me déconnecter, afin de protéger mon compte.*

- Étant donné un compte existant, quand le musicien fournit ses identifiants corrects, alors il est connecté.
- Étant donné une adresse inconnue ou un mot de passe faux, quand quelqu'un tente de se connecter, alors la connexion est refusée avec **le même message** dans les deux cas.
- Étant donné un membre, quand il se déconnecte, alors les pages réservées ne lui sont plus accessibles.
- Étant donné une session expirée, quand le musicien fait une action réservée, alors il est renvoyé vers la connexion.
- Étant donné trop de tentatives de connexion échouées, quand quelqu'un essaie encore, alors la tentative est refusée pendant un temps, avec un message neutre.

## Profil

### 3. Remplir son profil

*En tant que membre, je veux décrire qui je suis comme musicien, afin d'être trouvé.*

- Étant donné un membre, quand il enregistre son nom, ses instruments, ses genres, sa ville et sa présentation, alors son profil affiche ces informations.
- Étant donné un nom vide ou une présentation trop longue, quand il enregistre, alors la modification est refusée et le champ en erreur est indiqué.
- Étant donné un membre, quand il tente de modifier le profil d'un autre, alors la modification est refusée.
- Étant donné un profil sans photo, alors les initiales du musicien sont affichées.

### 4. Afficher un moyen de contact

*En tant que membre, je veux afficher un lien ou une adresse e-mail, afin qu'on puisse me joindre.*

- Étant donné un membre, quand il enregistre un lien ou une adresse valide, alors ce contact apparaît sur son profil pour les autres membres.
- Étant donné une valeur qui n'est ni un lien ni une adresse valide, quand il enregistre, alors elle est refusée.
- Étant donné un membre, quand il retire son contact, alors il n'apparaît plus nulle part.
- Étant donné un visiteur non connecté, alors aucun contact ne lui est jamais transmis.

### 5. Consulter le profil d'un musicien

*En tant que membre, je veux voir le profil d'un autre musicien, afin de savoir ce qu'il joue.*

- Étant donné un membre, quand il ouvre le profil d'un autre musicien, alors il voit ses informations, son contact s'il existe et ses pistes *membres*.
- Étant donné des pistes privées sur ce profil, alors elles n'apparaissent pas et leur nombre n'est pas révélé.
- Étant donné un profil inexistant, quand un membre l'ouvre, alors un message « introuvable » s'affiche.
- Étant donné un visiteur non connecté, quand il ouvre un profil, alors l'accès est refusé.

## Portfolio

### 6. Déposer une piste

*En tant que membre, je veux déposer un morceau avec mes crédits, afin de montrer ce que j'ai joué.*

- Étant donné un membre, quand il fournit un titre, un fichier audio accepté, son rôle ou instrument et l'attestation de droits, alors la piste est créée, **privée par défaut**.
- Étant donné une attestation non cochée, quand il dépose, alors le dépôt est refusé.
- Étant donné un fichier d'un format refusé ou trop volumineux, quand il dépose, alors le dépôt est refusé avec un message clair et rien n'est conservé.
- Étant donné un dépôt réussi, alors l'attestation est enregistrée : qui, quelle piste, quand.
- Étant donné un envoi en cours, alors sa progression est visible et un second envoi est impossible.

### 7. Gérer ses pistes

*En tant que membre, je veux lister, corriger et supprimer mes pistes, afin de tenir mon portfolio à jour.*

- Étant donné un membre, quand il ouvre « Mes pistes », alors il voit toutes ses pistes, privées comprises, par pages.
- Étant donné une de ses pistes, quand il modifie le titre ou les crédits, alors la modification est visible aussitôt.
- Étant donné une de ses pistes, quand il la supprime après confirmation, alors elle disparaît partout et son fichier est supprimé.
- Étant donné la piste d'un autre, quand il tente de la modifier ou de la supprimer, alors c'est refusé sans révéler.

### 8. Choisir la visibilité

*En tant que membre, je veux décider qui entend chaque piste, afin de garder la main sur mon travail.*

- Étant donné une piste privée, quand son propriétaire la passe en *membres*, alors les autres membres peuvent la voir et l'écouter.
- Étant donné une piste *membres*, quand son propriétaire la repasse en privée, alors elle disparaît aussitôt de « Découvrir », de la recherche et de son profil public.
- Étant donné la piste d'un autre, quand un membre tente d'en changer la visibilité, alors c'est refusé sans révéler.

### 9. Écouter une piste

*En tant que membre, je veux écouter un morceau, afin de juger le jeu d'un musicien.*

- Étant donné un membre, quand il lance une de ses pistes ou une piste *membres* d'un autre, alors elle est lue.
- Étant donné la piste privée d'un autre, quand un membre tente de l'écouter, alors c'est refusé sans révéler.
- Étant donné un visiteur non connecté, quand il tente d'écouter une piste, alors c'est refusé.
- Étant donné une lecture impossible, alors un message compréhensible s'affiche.

## Découvrir

### 10. Parcourir les pistes récentes

*En tant que membre, je veux voir les derniers morceaux partagés, afin de découvrir des musiciens.*

- Étant donné des pistes *membres*, quand un membre ouvre « Découvrir », alors il les voit de la plus récente à la plus ancienne, avec le titre, le musicien, sa légende et les crédits.
- Étant donné plus de pistes qu'une page, alors la suite est demandée au serveur (« Charger plus »), sans doublon ni piste sautée même si le fil change entre-temps (ADR 0013).
- Étant donné des pistes privées, alors aucune n'apparaît.
- Étant donné aucune piste, alors un message d'état vide s'affiche.

## Recherche

### 11. Chercher des musiciens

*En tant que membre, je veux chercher par instrument, genre ou ville, afin de trouver avec qui jouer.*

- Étant donné un membre, quand il cherche avec un ou plusieurs critères, alors il obtient les musiciens qui les remplissent tous, par pages.
- Étant donné une ville saisie avec une casse ou des accents différents, alors les mêmes musiciens sont trouvés.
- Étant donné aucun résultat, alors un message le dit et propose d'élargir la recherche.
- Étant donné un visiteur non connecté, quand il cherche, alors l'accès est refusé.

### 12. Chercher des pistes

*En tant que membre, je veux chercher un morceau par les mots de son titre, afin de le retrouver.*

- Étant donné un membre, quand il saisit un ou plusieurs mots d'un titre, alors il obtient les pistes *membres* dont le titre contient ces mots, sans tenir compte de la casse ni des accents, par pages.
- Étant donné un début de mot seulement (« blu » pour « blues »), alors la piste n'est pas trouvée : la recherche porte sur des mots entiers (ADR 0005).
- Étant donné des pistes privées dont le titre correspond, alors elles n'apparaissent pas, même pour leur propriétaire (il les retrouve dans « Mes pistes »).
- Étant donné aucun résultat, alors un message le dit.

## Confiance

### 13. Signaler un contenu

*En tant que membre, je veux signaler un morceau, un commentaire ou un message, afin d'alerter sur un contenu qui pose problème.*

Obligatoire pour tout hébergeur de contenus (DSA, article 16, ADR 0014). La piste d'abord ; les commentaires avec la story 15, les messages avec la story 16.

- Étant donné une piste *membres*, quand un membre la signale avec un motif et une explication, alors le signalement est enregistré (qui, quel contenu, quand, pourquoi) et une confirmation s'affiche.
- Étant donné un membre qui a déjà signalé ce contenu, quand il le signale à nouveau, alors aucun doublon n'est créé.
- Étant donné un signalement, alors l'auteur du contenu n'en voit ni l'auteur ni l'existence.
- Étant donné son propre contenu, alors le membre ne peut pas le signaler.

## Interactions (échanges, ADR 0014)

### 14. Aimer une piste

*En tant que membre, je veux aimer un morceau, afin de dire au musicien qu'il me plaît.*

- Étant donné une piste que le membre peut voir, quand il l'aime, alors le compteur augmente de un et le bouton indique qu'il l'aime.
- Étant donné une piste déjà aimée, quand il l'aime de nouveau, alors rien ne change ; quand il retire son like, le compteur baisse de un.
- Étant donné le fil « Découvrir », alors chaque piste montre son nombre de likes et si le membre l'aime.
- Étant donné une piste *privée* d'un autre, alors il ne peut pas l'aimer (refusé sans révéler).

### 15. Commenter une piste

*En tant que membre, je veux commenter un morceau, afin d'échanger avec le musicien et les autres membres.*

- Étant donné une piste que le membre peut voir, quand il écrit un commentaire (1 à 1 000 caractères), alors il apparaît en tête des commentaires et le compteur augmente.
- Étant donné un commentaire, alors son auteur et le propriétaire de la piste peuvent le supprimer, et personne d'autre.
- Étant donné un commentaire d'un autre, quand un membre le signale, alors le signalement est enregistré comme pour une piste (story 13).
- Étant donné trop de commentaires en peu de temps, alors l'envoi est refusé pendant un temps, avec un message neutre.
- Étant donné une piste repassée en *privée*, alors ses commentaires disparaissent pour les autres membres.

## Messagerie (échanges, ADR 0015)

### 16. Écrire à un musicien

*En tant que membre, je veux écrire à un musicien depuis son profil, afin de lui proposer de jouer ensemble.*

- Étant donné un membre à qui l'on n'a jamais écrit, quand on lui écrit, alors une demande arrive dans ses « Demandes », et l'on ne peut plus rien envoyer avant sa réponse.
- Étant donné une demande reçue, alors le destinataire peut l'accepter, l'ignorer ou bloquer son auteur ; l'auteur n'est averti ni d'un refus ni d'un blocage.
- Étant donné une demande reçue, alors le destinataire l'accepte avant de pouvoir répondre ; une demande ignorée se retrouve dans « Demandes ignorées », d'où elle peut être acceptée.
- Étant donné une conversation acceptée, quand l'un écrit, alors l'autre voit le message arriver sans recharger la page.
- Étant donné un message reçu qui pose problème, alors le membre peut le signaler (story 13).
- Étant donné un membre bloqué, alors il ne peut plus écrire à celui qui l'a bloqué.
- Étant donné une conversation non lue, alors un indicateur le montre dans la navigation.

## Publications (palier 2, ADR 0016)

### 17. Publier un texte

*En tant que membre, je veux publier un texte sans morceau, afin d'annoncer ce que je cherche ou ce que je prépare.*

- Étant donné un texte de 1 à 1 000 caractères, quand un membre le publie, alors il apparaît en tête de « Découvrir » et sur son profil, visible de tous les membres.
- Étant donné une de ses publications, alors son auteur peut la modifier (elle porte alors la mention « modifiée ») ou la supprimer ; personne d'autre.
- Étant donné une publication, alors les membres peuvent l'aimer et la commenter comme une piste ; son auteur peut supprimer les commentaires.
- Étant donné une publication supprimée, alors ses likes et ses commentaires disparaissent.
- Étant donné plus de 10 publications dans la journée, alors la suivante est refusée avec un message neutre.

## Notifications (palier 2, ADR 0019)

### 18. Être prévenu de ce qui me concerne

*En tant que membre, je veux savoir quand on aime ou commente mes morceaux et mes publications, ou quand on m'écrit, afin de répondre sans avoir à tout surveiller.*

- Étant donné un like, un commentaire, une demande de message ou ma demande acceptée, alors une notification m'arrive sans recharger la page, et le badge de la cloche le compte.
- Étant donné plusieurs likes sur un même contenu, alors une seule notification les regroupe : « Max Roach et 3 autres ont aimé votre morceau ».
- Étant donné le panneau ouvert, alors le badge se vide ; chaque notification garde son point jusqu'à ce que je clique dessus ou que je marque tout comme lu.
- Étant donné une notification, quand je clique dessus, alors j'arrive sur le contenu ou la conversation concernés.
- Étant donné une demande de message dans mes notifications, alors je peux l'accepter ou l'ignorer depuis la liste.
- Étant donné mes propres actions ou celles d'un membre que j'ai bloqué, alors aucune notification.
- Étant donné une notification de plus de 90 jours, alors elle disparaît.

## Photo de profil (palier 2, ADR 0020)

### 19. Mettre une photo sur mon profil

*En tant que membre, je veux mettre une photo sur mon profil, afin que les musiciens me reconnaissent.*

- Étant donné une photo JPEG, PNG ou WebP de 8 Mo au plus, quand je la recadre et l'enregistre, alors elle remplace mes initiales partout où mon nom apparaît.
- Étant donné une photo prise avec un téléphone, alors aucune de ses métadonnées (position, appareil, date) n'est conservée ni montrée.
- Étant donné un fichier qui n'est pas une image admise, trop petit ou trop lourd, alors il est refusé avec un message clair, et ma photo actuelle reste.
- Étant donné ma photo, alors je peux la changer ou la retirer ; retirée, mes initiales reviennent.
- Étant donné un visiteur, alors il ne voit aucune photo de profil.
