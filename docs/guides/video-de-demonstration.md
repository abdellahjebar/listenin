# Vidéo de démonstration

*Guide pratique : tourner la vidéo de démonstration de ListenIn et la placer dans le README.*

## Préparer

1. Une base neuve avec le jeu de démonstration : `npm run seed:demo` (dans `backend/`), avec de vrais sons dans `sounds/`.
2. **Pas de photo de personne réelle** dans une vidéo diffusée : laissez `demo-photos/` vide, ou n'y mettez que des photos libres de droits.
3. Navigateur en plein écran, 1920 × 1080, zoom 100 %, thème clair, notifications du système coupées.
4. Deux fenêtres : le compte de test et un compte de démonstration (`nina.simone@example.com`), pour montrer le temps réel.

## Scénario (2 min 30 environ)

| Temps | Écran | Ce qu'on montre | À dire |
|---|---|---|---|
| 0:00 | Accueil | La promesse, les deux actions | « ListenIn met les musiciens en relation par ce qu'ils jouent. » |
| 0:15 | Inscription | Formulaire, conditions acceptées | « Un compte en trente secondes. » |
| 0:30 | Mon profil | Instruments, ville, photo recadrée | « La photo est nettoyée : aucune position GPS n'est gardée. » |
| 0:50 | Mes pistes | Dépôt d'un MP3, forme d'onde, privé puis membres | « Un morceau reste privé tant qu'on ne l'ouvre pas. » |
| 1:10 | Découvrir | Le fil, lecture d'un morceau | « On écoute avant d'écrire. » |
| 1:25 | Rechercher | Batterie, Antibes | « On trouve par instrument, genre et ville. » |
| 1:40 | Deux fenêtres | Nina aime le morceau : la cloche s'allume sans recharger | « Les notifications arrivent en direct. » |
| 1:55 | Messages | Une demande, acceptée, réponse en direct | « Le premier message d'un inconnu est une demande : on garde la main. » |
| 2:15 | README, CI | La CI verte, le contrat d'API, les ADR | « Contrat d'abord, plus de 540 tests, chaque choix documenté. » |

## Exporter

- **MP4 (H.264)**, 1080p, 30 images par seconde. Pour tenir sous **10 Mo** (limite annoncée par GitHub pour une vidéo jointe sur un compte gratuit, à vérifier au moment de l'envoi) : environ 500 kbit/s pour 2 min 30, ou une vidéo plus courte.
- Sous-titres conseillés : la vidéo doit se comprendre sans le son.

## La vidéo actuelle

La vidéo de 3 min 39 est hébergée sur **Google Drive**. Un README GitHub ne lit pas une vidéo Drive : le README montre une **vignette cliquable** (`docs/images/video-vignette.png`, une image de la vidéo avec un bouton lecture) qui l'ouvre.

- Le partage Drive doit être réglé sur **« Tous les utilisateurs disposant du lien »**, sinon le lecteur tombe sur une page de connexion.
- Pour changer de vidéo : remplacer l'adresse du lien dans la section « Démonstration » du README, et refaire la vignette à partir d'une image de la nouvelle vidéo.

## Placer la vidéo dans le README

**Option A : vidéo jointe par GitHub** (lecteur intégré)

1. Sur github.com, ouvrez `README.md`, crayon « Modifier ».
2. Dans la section « Démonstration », glissez le MP4 : GitHub l'envoie et insère son adresse (`https://github.com/user-attachments/assets/…`).
3. Supprimez la ligne de la vignette, et adaptez le commentaire.
4. Proposez la modification sur une branche, puis une pull request `docs: vidéo de démonstration`.

**Option B : vidéo hébergée ailleurs** (Google Drive, comme aujourd'hui, ou YouTube non répertoriée)

Remplacez l'image par une vignette qui renvoie vers la vidéo :

```markdown
[![Démonstration de ListenIn, cliquer pour la regarder](docs/images/video-vignette.png)](https://drive.google.com/file/d/…/view)
```

Une balise `<video>` qui pointe vers un fichier du dépôt ne s'affiche pas dans un README GitHub.
