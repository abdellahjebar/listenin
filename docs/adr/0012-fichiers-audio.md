# ADR 0012 : fichiers audio, formats, limites et forme d'onde

- Statut : acceptée
- Date : 2026-11-29
- Confiance : élevée pour les formats et les limites, moyenne pour la forme d'onde
- Réversibilité : facile (ajouter un format, relever une limite), modérée (calculer les pics côté serveur)

## Contexte et problème

Le stockage est choisi : GridFS, derrière une interface, avec lecture partielle par HTTP `Range` (ADR 0005, PERF-3, POR-3). Avant l'API du Portfolio (stories 6 à 9), trois questions restent ouvertes :

1. quels **formats** accepter, sachant qu'un fichier est vérifié par son contenu (SEC-6) et qu'aucune conversion n'est prévue ;
2. quelles **taille et durée** maximales ;
3. qui calcule la **forme d'onde** du lecteur, sans obliger à télécharger tout le fichier pour l'écouter (PERF-3).

Sources vérifiées le 29 novembre 2026 : guides MDN des codecs et des conteneurs, documentation de wavesurfer.js (pics, chargement, performance), MDN `decodeAudioData`, rapports de bogues WebKit sur la mémoire, conditions de dépôt de SoundCloud et Bandcamp, dépôts de music-metadata, file-type, audiowaveform et wasm-audio-decoders, définitions du pilote MongoDB 7.9.1.

## 1. Formats acceptés

### Options

- **A. MP3 seul**
- **B. MP3 et AAC** (fichier `.m4a`)
- **C. MP3, AAC, WAV, FLAC et Ogg**
- **D. Tout format, converti par le serveur**

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C | D |
|---|---|---|---|---|---|
| Lecture dans tous les navigateurs sans conversion | 30 | 5 | 5 | 3 | 5 |
| Liberté des musiciens | 20 | 3 | 4 | 5 | 5 |
| Coût de stockage et de bande passante | 20 | 4 | 4 | 1 | 2 |
| Vérification du contenu simple et sûre (SEC-6) | 15 | 5 | 4 | 3 | 2 |
| Évolution | 15 | 3 | 4 | 4 | 5 |
| **Total** | | **82 %** | **86 %** | **63 %** | **79 %** |

MP3 et AAC dans un conteneur MP4 sont lus par tous les navigateurs (MDN). Le Ogg n'est lu par Safari que depuis la version 18.4 (2025) : les iPhone plus anciens ne le liraient pas. Le WAV pèse environ 10 Mo par minute, contre 2,4 Mo pour un MP3 à 320 kbit/s. La conversion (D) demande ffmpeg, une file de tâches, et fait décoder au serveur des fichiers non fiables.

### Décision

**B : MP3 et AAC.** Un `.m4a` peut contenir de l'ALAC (sans perte) : le codec est vérifié, pas seulement le conteneur.

## 2. Taille et durée maximales

### Options

- **A. 20 Mo et 10 minutes**
- **B. 50 Mo et 15 minutes**
- **C. 100 Mo et 20 minutes**

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Couvre les morceaux réels (démos, titres longs) | 35 | 3 | 5 | 5 |
| Temps d'envoi sur une connexion moyenne | 25 | 5 | 4 | 2 |
| Coût de stockage | 20 | 5 | 4 | 3 |
| Protection contre les abus | 20 | 5 | 4 | 3 |
| **Total** | | **86 %** | **87 %** | **69 %** |

A est incohérente : 10 minutes à 320 kbit/s font 24 Mo, au-dessus de 20 Mo. Avec B, 15 minutes à 320 kbit/s font 36 Mo, avec une marge pour la pochette intégrée au fichier ; l'envoi prend environ 40 secondes à 10 Mbit/s. SoundCloud (4 Go) et Bandcamp (291 Mo) acceptent plus, mais convertissent les fichiers.

### Décision

**B : 50 Mo et 15 minutes.** En plus, **20 dépôts par jour et par membre** (au-delà, 429), avec le limiteur déjà utilisé pour la connexion (ADR 0006).

## 3. Forme d'onde

### Options

- **A. Calculée par le navigateur à chaque écoute** : tout le fichier est téléchargé et décodé
- **B. Calculée par le navigateur au dépôt** : les pics sont envoyés avec la piste, l'écoute reste en flux
- **C. Calculée par le serveur au dépôt** (ffmpeg, audiowaveform ou décodeurs WASM)
- **D. Aucune forme d'onde** : une barre de progression

### Étude comparative (notes sur 5)

| Critère | Poids | A | B | C | D |
|---|---|---|---|---|---|
| Lecture sans tout télécharger (PERF-3) | 25 | 1 | 5 | 5 | 5 |
| Coût serveur et exploitation | 15 | 5 | 5 | 2 | 5 |
| Qualité de l'expérience | 25 | 3 | 4 | 5 | 1 |
| Fiabilité des pics | 15 | 5 | 3 | 5 | 5 |
| Sécurité | 15 | 5 | 4 | 3 | 5 |
| Simplicité de réalisation | 5 | 5 | 4 | 2 | 5 |
| **Total** | | **70 %** | **85 %** | **82 %** | **80 %** |

A est éliminée : elle contredit PERF-3. Avec les poids de départ (expérience 15, coût 20, simplicité 10), D l'emportait de peu (88 % contre 86 % pour B) ; l'expérience a été relevée à 25, parce que la forme d'onde fait partie de ce qu'un réseau de musiciens doit offrir. B garde D en secours.

C a été écartée pour le palier 1 : audiowaveform (BBC) est sous GPL 3, natif, et ne lit pas l'AAC ; les décodeurs WASM (MIT) le lisent, mais il faudrait extraire l'AAC du conteneur MP4, et le serveur décoderait des fichiers non fiables.

### Décision

**B : pics calculés par le navigateur au dépôt.**

- Le navigateur décode le fichier **une fois**, à 8 kHz (`decodeAudioData` rééchantillonne au taux du contexte) : environ 60 Mo de mémoire pour 15 minutes au lieu de plus de 300 Mo, ce qui évite les fermetures d'onglet connues sur iOS.
- Il envoie **1 000 pics**, des nombres entre 0 et 1 arrondis au centième (environ 6 Ko), avec la piste. La documentation de wavesurfer.js juge 1 000 à 2 000 points suffisants.
- À l'écoute, une balise `<audio>` lit le son en flux, et l'onde est dessinée à partir des pics, sans décoder (voir la mise à jour du 29 novembre ci-dessous).
- Pics absents (décodage impossible sur l'appareil) : la piste est acceptée, le lecteur montre une barre de progression.
- Le serveur ne vérifie que la **forme** des pics. Au pire, un propriétaire fausse l'onde de son propre morceau.

## Conséquences pour l'API

- **Dépôt en flux** : le fichier part vers GridFS avec un compteur d'octets, coupé au-delà de 50 Mo (413). Puis **file-type** (MIT) reconnaît un MP3 ou un MP4 audio à ses premiers octets, et **music-metadata** (MIT) lit le codec et la durée sans décoder : MPEG Layer III ou AAC, au plus 900 secondes. Tout échec supprime le fichier (FIA-1).
- La **durée** est celle que lit le serveur, jamais celle qu'annonce le navigateur.
- **Écoute** : réservée aux droits de la piste (A13, A14), réponses partielles 206 avec les options `start` et `end` (exclusive) de `GridFSBucket.openDownloadStream`. Aucune adresse publique devinable (SEC-6). `Content-Type` : `audio/mpeg` ou `audio/mp4`.

### Bon

- Lecture immédiate partout, sans conversion ni outil natif sur le serveur.
- Vérification par le contenu avec deux bibliothèques MIT en JavaScript pur.
- Forme d'onde sans coût serveur, avec un repli simple.

### Mauvais

- Pas de format sans perte : un musicien qui n'a qu'un WAV doit le convertir avant de déposer.
- Les pics dépendent de l'appareil qui dépose ; un appareil faible peut ne pas les produire.
- Un morceau de plus de 15 minutes est refusé.

## Mise à jour du 29 novembre 2026 : dessin de l'onde

wavesurfer.js était prévu pour dessiner l'onde. Le lecteur (#82) porte à la place le composant Waveform d'audiocn (MIT) : il dessine sur un canvas à partir d'une liste de pics fournie en entrée, avec un curseur accessible au clavier, ce qui correspond exactement aux pics de cette décision. Une dépendance de moins, des couleurs tirées des jetons du thème. Le bloc Music Player d'audiocn décode le fichier pour obtenir ses pics : cette partie n'est pas reprise. La décision elle-même (pics calculés au dépôt par le navigateur, barre simple en secours) ne change pas.

## Déclencheurs de révision

- Des demandes répétées de formats sans perte : option D (conversion), avec une file de tâches (ARCHITECTURE.md).
- Des pics souvent absents ou un besoin de pics fiables (recherche par l'audio, modération) : option C.
- Un hébergement où un stockage objet sert les fichiers plus simplement que GridFS : réviser l'ADR 0005 ; ces règles restent valables.
