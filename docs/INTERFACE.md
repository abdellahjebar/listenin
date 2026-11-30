# Registre d'interface

Quels composants et blocs Spartan chaque écran utilise, et les règles qui s'appliquent à tous. Base technique : [ADR 0010](adr/0010-base-interface-spartan.md).

Un composant n'est **installé** que dans la pull request de l'écran qui l'utilise (`npx ng g @spartan-ng/cli:ui <composant>`) ; ce registre en garde la décision d'ici là. Il est mis à jour dans chaque pull request qui touche à l'interface.

## Règles

- **Spartan d'abord.** Quand Spartan n'a pas le composant voulu, une autre bibliothèque est admise (Zard UI, ng-primitives…), à quatre conditions : licence libre, compatibilité avec Angular 22, apparence cohérente (mêmes jetons, famille shadcn de préférence) et accessibilité vérifiée. Le choix est noté dans le tableau ci-dessous, avec sa raison.

- Les composants n'utilisent **que les jetons** (`bg-primary`, `text-muted-foreground`…), jamais une couleur en dur. Couleurs : marque sarcelle sur des neutres froids, accent ambre, règles d'usage et contrastes dans l'[ADR 0017](adr/0017-couleurs.md) ; `npm run theme:check` vérifie chaque paire texte et fond. Polices : Inter pour l'interface (jeu `ss02`, chiffres `tabular-nums` pour les durées et compteurs), Bricolage Grotesque (`font-display`) pour les titres de page et la marque, voir l'[ADR 0018](adr/0018-typographie.md).
- **Thème clair** par défaut ; le thème sombre reste prêt derrière la classe `.dark`.
- Un composant React n'est **jamais embarqué** (pas de React dans l'application) : il est **porté**, voir [Sources hors Spartan](#sources-hors-spartan).
- **Écrans sans défilement** quand ils tiennent sur une page (identité, formulaires) : messages d'aide et d'erreur sur la ligne du libellé ; la colonne ne défile qu'en cas de zoom ou de petit écran (WCAG 1.4.10).
- Chaque écran : erreurs reliées à leur champ, focus sur la première erreur, parcours au clavier, analyse axe sans violation.
- Pas de raccourcis clavier propres à ListenIn : ils entrent en conflit avec ceux du navigateur et des lecteurs d'écran.

## Écrans

| Écran | Composants ou bloc | Statut |
|---|---|---|
| Inscription | bloc `signup-two-column` ; Field, Input, Checkbox, Button, Spinner | fait (v0.2.0) |
| Connexion | bloc `login-two-column` ; Field, Input, Button, Spinner | fait (v0.2.0) |
| Coquille de l'application connectée | **barre fixée en haut** (fond flouté) : logo `app-logo` et nom vers Découvrir (« ListenIn, Découvrir »), rubriques Rechercher, Messages (badge de non-lus sur l'icône, nombre annoncé en clair) et Mes pistes, **icône au-dessus du libellé** toujours visible, rubrique active en sarcelle avec un trait (`aria-current`) ; **sur mobile, onglets en bas** (Découvrir, Rechercher, Messages, Mes pistes, marge de la barre système) ; lien « Aller au contenu » ; `scroll-padding` pour que le focus ne passe pas sous les barres (WCAG 2.4.11) ; **Avatar** (initiales) + **Dropdown Menu** : nom et adresse, Mon profil, Modifier mon profil, Se déconnecter ; **Sonner** pour les confirmations | fait (#73, #66) |
| Fiche de profil (#137) | `app-profile-card` dans une **Card** : bandeau `app-profile-banner` (dégradé sarcelle et forme d'onde propre au membre, tirée de son identifiant ; décoratif), **Avatar** à initiales qui chevauche le bandeau, actions projetées par la page (Écrire et ⋯, ou Modifier mon profil), nom en Bricolage Grotesque, deux premiers instruments en sous-titre, présentation, ville, « Membre depuis … », contact ; **Separator** ; chiffres (morceaux, publications, j'aime reçus) ; Instruments et Genres en **Badge**. Sous la fiche, **Tabs** Morceaux et Publications. Organisation inspirée du bloc User Profile 9 de shadcnblocks (non libre : aucun code repris) | fait (#137) |
| Mon profil | fiche (Avatar, **Badge**), **Skeleton** au chargement, état « profil vide » ; section Morceaux : mes pistes *membres* dans le lecteur, telles que les voient les autres (`app-member-tracks`, partagé avec le profil d'un musicien), lien « Gérer mes pistes », **Empty** « Aucun morceau ouvert aux membres » | fait (#66, #90) |
| Modifier mon profil | **Dialog** (mesurée : 532 px de haut dans une fenêtre de 657 px, pas de Sheet) ; Field, Input, **Combobox multiple avec recherche pendant la frappe** pour les instruments et les genres, **Textarea** avec compteur, **Sonner** « Profil enregistré » ; ouverte aussi par `/profil?modifier=1` | fait (#66) |
| Complétez votre profil | `/bienvenue`, page entière après l'inscription, même formulaire, bouton « Plus tard » ; rappel sur Découvrir tant qu'aucun instrument n'est choisi | fait (#66) |
| Profil d'un musicien | `/musiciens/:id` : même fiche que « Mon profil » (`app-profile-card`), sans bouton ; **Skeleton** ; **Empty** « introuvable » (404 ou identifiant mal formé) avec retour à Découvrir ; « Réessayer » en cas de panne ; section Morceaux : ses pistes *membres* dans le lecteur, **Empty** sans bouton s'il n'y en a aucune (rien ne révèle les pistes privées, F1) ; nom du musicien dans l'onglet ; son propre identifiant mène à `/profil` ; sous la fiche, **« Écrire »** (ouvre la conversation existante, sinon une **Dialog** pour le premier message, envoyé comme demande) et un menu **« Bloquer … »** (**Alert Dialog**), remplacés par « Débloquer » si le membre est bloqué | fait (#67, #83, #112) |
| Mes pistes | `/mes-pistes`, dans le menu du compte : mes pistes, privées comprises, dans le lecteur ; par ligne, **Badge** de visibilité (« Privée », « Membres ») et menu d'actions (**Dropdown Menu**, « Actions pour … ») : Modifier (**Dialog**, mêmes champs que le dépôt), Ouvrir aux membres ou Rendre privée, Supprimer (**Alert Dialog**, focus sur Annuler) ; **Sonner** à chaque changement ; **Skeleton**, **Empty** avec « Déposer une piste » | fait (#80, #81) |
| Déposer une piste | **Dialog** (550 px dans une fenêtre de 657 px) ; zone de dépôt : **Empty** en pointillés + **Button** « Choisir un fichier » + directive `appFileDrop` (glisser-déposer du navigateur) ; fichier choisi : **Attachment** (états idle, processing pour l'analyse, uploading, error, done) et aperçu de l'onde ; **Progress** et annulation pendant l'envoi ; titre prérempli, rôle joué (**Combobox** simple avec recherche), légende et crédits (**Textarea**, compteurs), attestation (**Checkbox**) ; **Sonner** « Piste déposée » | fait (#80) |
| Lecteur audio | `app-music-player` : portage du bloc Music Player d'audiocn (MIT) ; onde `app-waveform` (canvas, pics du dépôt, barre simple sans pics, curseur au clavier annoncé en clair), `app-volume-control` (**Slider**, courbe perceptuelle), aléatoire, précédent et suivant, répétition (trois états, boutons `aria-pressed`), liste des morceaux en **Item** (toute la ligne lance la lecture, actions à part), **Tooltip** sur les boutons à icône seule ; une seule piste à la fois (service `Playback`) ; pas de raccourcis lettres | fait (#82) |
| États vides (aucune piste, aucun résultat) | **Empty** : icône, titre, texte, bouton d'action si l'utilisateur peut agir | dès le premier écran concerné |
| Découvrir | fil de publications (story 10) : chaque piste *membres* en carte `app-track-post` (**Avatar**, nom vers le profil avec **Hover Card** : nom, ville, instruments ; rôle, date relative dans `<time>`, **légende**, lecteur compact `app-track-player`, crédits) ; modèle feed du W3C (`role="feed"`, `article`, `aria-posinset`, `aria-busy`) ; bouton « Charger plus de morceaux » par curseur (ADR 0013), focus sur le premier morceau ajouté, pas de défilement infini ; **Skeleton**, **Empty**, erreur et Réessayer ; rappel « Complétez votre profil » | fait (#96) |
| Rechercher | `/recherche`, lien dans la navigation ; **Tabs** Musiciens et Morceaux ; critères et page dans l'adresse (partage, Retour) ; Musiciens : instrument et genre (**Combobox** avec recherche), ville libre, cartes `app-musician-card` (**Item**, **Avatar**, **Badge**) vers le profil, **Empty** qui propose de retirer un critère ; Morceaux : champ de recherche (**Input Group**), résultats en cartes de publication, **Empty** qui rappelle la recherche par mots entiers ; **Pagination** par de vrais liens (`app-page-links`, GOV.UK), page dans le titre ; nombre de résultats annoncé, focus sur les résultats après une recherche | fait (#102) |
| Bouton « J'aime » | `app-like-button` (story 14) : **Button** ghost, cœur lucide rempli quand la piste est aimée, compteur ; `aria-pressed`, nom « J'aime « titre », 12 » ; l'écran change aussitôt et revient en arrière si le serveur refuse (**Sonner**), clic ignoré pendant l'appel. Sous chaque publication (Découvrir, recherche) et dans chaque ligne du lecteur (profils, Mes pistes). Disposition inspirée de la rangée d'actions de « X Post » (shadcn-labs, MIT), sans reprise de code | fait (#109) |
| Commentaires | `app-comment-thread` (story 15) : **Textarea** avec compteur (1 000), Ctrl+Entrée pour publier, **Spinner** pendant l'envoi, message clair en cas de 429 ; commentaires du plus récent au plus ancien (**Avatar**, nom vers le profil, date relative), « Voir plus de commentaires » par curseur ; corbeille seulement si `canDelete`, **Alert Dialog** puis **Sonner** ; publication annoncée (`aria-live`). Sur une publication : bouton « Commentaires » avec compteur (`aria-expanded`), fil déplié dessous, curseur dans le champ. Dans une ligne du lecteur : le même bouton ouvre une **Dialog** (`app-comments-dialog-button`). Idées : commentaires repliables de « Reviews Social Feed » (shadcn.io) et Social Card (Kokonut UI), aucun code repris | fait (#110) |
| Publications | `app-post-composer` en haut de « Découvrir » (**Textarea**, compteur 1 000, message clair en cas de 429) ; `app-post-card` dans le fil mixte (article du modèle feed, comme `app-track-post`) : **Avatar**, auteur vers son profil, date relative et « modifiée », texte, « J'aime » et commentaires (composants rendus génériques, cible piste ou publication) ; pour son auteur, menu (**Dropdown Menu**) Modifier sur place ou Supprimer (**Alert Dialog**), **Sonner** ; section « Publications » sur le profil d'un musicien et « Mes publications » sur « Mon profil » (`app-member-posts`, « Plus de publications » par curseur) | fait (#97) |
| Messages | `/messages` et `/messages/:id`, lien « Messages » dans la navigation avec badge de non-lus (nombre annoncé en clair) ; **liste et détail adaptatifs** (Material « list-detail ») : liste et conversation côte à côte sur grand écran, l'une ou l'autre sur petit écran avec retour ; boîtes Réception, Demandes et « Demandes ignorées » dans l'adresse (`?boite=`), lignes avec **Avatar**, date relative, extrait, gras et point si non lue, **Badge** « En attente » ; conversation dans **Message Scroller** (rôle `log`, zone nommée « Messages avec … », reste en bas, plus anciens chargés au-dessus, bouton « Aller aux derniers messages »), **Message** + **Bubble** (les siens à droite) ; demande reçue : Accepter (avant de pouvoir répondre), Ignorer, Bloquer (**Alert Dialog**) ; demande envoyée : « en attente » ; membre bloqué : Débloquer ; zone d'écriture **Textarea**, Entrée envoie, Maj+Entrée va à la ligne, message clair en cas de 429 ; mise à jour en direct (`LiveEvents`). Inspirations : « FullMessenger » de chatcn et sidebar-09 de shadcn/ui (MIT), sans reprise de code | fait (#112) |
| Notifications | story 18, ADR 0019 ; sur ordinateur, rubrique « Notifications » dans la barre (cloche, badge des non vues, `aria-label` « Notifications, N non vues ») qui ouvre un **Popover** (`aria-haspopup`, `aria-expanded`) ; sur mobile, cloche en haut à droite vers `/notifications` (la liste défile, jamais la page) ; `app-notification-list` partagée : « Tout marquer comme lu », filtre Toutes / Non lues (boutons `aria-pressed`), **Skeleton**, **Empty**, « Notifications plus anciennes » ; `app-notification-item` : **Avatar** à initiales, phrase par type (noms en gras, « X et N autres personnes »), date relative dans `<time>`, extrait encadré, point sarcelle doublé de « non lue » pour les lecteurs d'écran, Accepter et Ignorer pour une demande de message (**Sonner**, action « Écrire ») ; ouvrir la liste marque tout vu, un clic marque lue puis mène à la piste (Mes pistes, ligne entourée d'ambre), à la publication (Mon profil, onglet Publications, carte entourée) ou à la conversation ; mise à jour en direct (événement `notification`). Mise en page inspirée d'un menu de notifications de 21st.dev, sans reprise de code | fait (#143) |
| Photo de profil | story 19, ADR 0020 ; `app-member-avatar` partagé (Avatar de Spartan en directive hôte : photo `hlmAvatarImage` 96 ou 256 px, chargée paresseusement, initiales en repli si pas de photo ou si l'image échoue ; décoratif par défaut, `label` sinon) dans la barre, la fiche de profil, le fil, les publications, les commentaires, les messages, les notifications et la recherche ; sur « Mon profil », bouton rond « Ajouter / Changer ma photo de profil » sur l'avatar, qui ouvre une **Dialog** : `app-photo-editor` avec **ngx-image-cropper** (MIT, chargé avec « Mon profil » seulement) : recadrage carré, aperçu rond, cadre centré par défaut, déplaçable aux flèches du clavier (cadre nommé), zoom par deux boutons et pourcentage annoncé ; refus immédiats (format, 8 Mo, 128 px) puis messages du serveur ; « Retirer la photo » avec confirmation ; **Sonner** « Photo enregistrée » ; la barre change aussitôt | fait (#157) |
| Navigation latérale | **Sidebar**, si le menu grandit | candidate, palier 2 |

Sélecteur d'étiquettes (`app-tag-picker`, instruments et genres) : Combobox multiple de Spartan lié au champ du formulaire. Entrée choisit la première suggestion ; la recherche ignore accents et majuscules. Deux écarts à Spartan : Échap, liste fermée, ne vide plus tous les choix ; chaque croix porte un nom (« Retirer Piano »), ajouté dans `libs/ui/combobox` (entrée `removeLabel`), car axe signalait des boutons sans nom.

Aucune bibliothèque Angular ne propose de lecteur audio : le lecteur de ListenIn est un composant à nous.

## Sources hors Spartan

Recherche du 28 et 29 novembre 2026 : licences, prix et activité vérifiés sur les dépôts et les sites.

### Règle de portage

- On porte un composant React en reprenant son **HTML et ses classes Tailwind** (rendu identique), puis on refait son **comportement en Angular** (signaux, Spartan brain ou ng-primitives). React n'entre jamais dans l'application.
- Seulement sous **licence libre** (MIT, Apache 2.0, BSD) ; la mention de l'auteur et de la licence est gardée en tête du fichier porté.
- On ne porte qu'au moment où un écran en a besoin, dans la pull request de cet écran ; mêmes exigences que le reste (tests, axe, essai réel).
- Une bibliothèque **sans dépendance à un framework** (JavaScript pur, Web Components) s'utilise directement, sans portage.

### Renforts Angular

| Besoin | Choix | Raison |
|---|---|---|
| Dépôt de fichier | composants Spartan (**Empty**, **Attachment**, **Progress**, **Button**) + directive `appFileDrop` | Spartan n'a pas de composant de dépôt ; tout le visuel en vient, la directive ne porte que les événements du navigateur. ng-primitives, encore avant sa version 1.0, n'est pas ajouté pour un seul composant |
| Forme d'onde du lecteur | portage du **Waveform** d'audiocn (MIT) | dessine des pics fournis en entrée, curseur accessible ; remplace wavesurfer.js (ADR 0012, mise à jour du 29 novembre) |
| Recadrage de la photo de profil | **Cropper** de Radix NG (MIT) | plus tard |
| Carrousel | celui de **Zard UI** (MIT) | seulement si Découvrir en a besoin |
| Messagerie | **Message** de Spartan, sinon Chat d'Ignite UI (partie MIT) | palier 2 |

Les portages Angular jeunes ou portés par une seule personne (Ivorie, Sonny UI, gilav21/shadcn-angular, ShadNG) servent d'idées, pas de code : on ne maintiendrait pas leur code seuls. Angular Aria (officiel) est à suivre ; il ne remplace pas Spartan aujourd'hui.

### Sources React à porter, par écran

| Écran | Source | Licence |
|---|---|---|
| Lecteur audio, liste de pistes | **audiocn** (bloc Music Player, Waveform, Track List) | MIT |
| Déposer une piste | idées de mise en page : **Dice UI** File Upload, **Kibo UI** Dropzone (aucun code repris) | MIT |
| Composants absents de Spartan | **ReUI** (partie gratuite), **coss ui** (ex-Origin UI), Kibo UI, Cult UI | MIT |
| Animations légères | **Motion** (version JavaScript pur) ; idées de Magic UI, Motion Primitives | MIT |
| Messagerie | **chatcn** (disposition FullMessenger), **sidebar-09** de shadcn/ui (lignes de la liste) ; prompt-kit écarté : fait pour les discussions avec une IA | MIT |
| Publications : rangée d'actions (likes, commentaires) | idées de **X Post** (shadcn-labs) et **Social Card** (Kokonut UI) ; aucun code repris | MIT (d'après 21st.dev) |
| Profil, plus tard (bandeau, avatar qui le chevauche, onglets) | idée de mise en page de « Cover And Feed Profile » (shadcn.io, Pro) : rien n'est copié, refait avec Avatar et Tabs de Spartan | Pro, idée seulement |

### À ne pas copier

- **Licence non libre ou floue**, idées seulement : Aceternity UI (licence propriétaire, le portage n'est pas prévu), Tailark (licence du gratuit introuvable), Syncfusion, Hover.dev (redistribution interdite).
- **MIT + Commons Clause** (vente interdite, donc pas vraiment libre) : React Bits, Animate UI.
- **Kits payants** : Shadcnblocks, shadcn studio, Untitled UI, Tailwind Plus, parties Pro de Magic UI, ReUI et Skiper UI.
- **Abandonnés** : Vercel AI Elements, shadcn-chat, Vidstack.
- **21st.dev** est un annuaire : chaque composant a la licence de son auteur, à vérifier au cas par cas.
