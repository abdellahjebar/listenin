# ADR 0020 : photo de profil

- Statut : acceptée
- Date : 2026-11-30
- Confiance : élevée pour le traitement et l'accès, moyenne pour le recadrage (accessibilité de la bibliothèque à vérifier) et pour les photos d'iPhone (HEIC)
- Réversibilité : modérée (une collection et deux routes ; l'avatar commun cache le reste de l'application)

## Contexte et problème

Les membres n'ont aujourd'hui que des initiales. Une photo rend le réseau plus humain et aide à reconnaître un musicien croisé en répétition. C'est le **premier contenu image** de ListenIn : l'ADR 0016 l'a écarté des publications parce qu'il demande de décider du stockage, de la vérification et de la modération. Il faut aussi décider du recadrage, de qui voit la photo, et de la façon de l'afficher partout où l'on montre aujourd'hui des initiales.

Sources consultées le 30 novembre 2026 : OWASP (File Upload Cheat Sheet, Unrestricted File Upload), Google (web.dev et blog sécurité, « Securely hosting user data in modern web applications », 2023), documentation de sharp (constructeur : `limitInputPixels`, `failOn` ; sortie : métadonnées, `rotate`), tickets de sharp sur HEIC, documentation de l'API Slack (`users.setPhoto`), ancienne aide de GitHub Enterprise (photo de profil), guides tiers sur les photos de profil LinkedIn, articles sur GridFS et le stockage d'objets (OneUptime 2026, AWS), ngx-image-cropper (npm, README 9.x), avis de sécurité ImageMagick. Les tailles de LinkedIn et de Slack viennent de guides tiers et se contredisent parfois ; l'aide actuelle de GitHub sur l'avatar n'a pas été trouvée ; le comportement de Safari sur iPhone (conversion des photos HEIC en JPEG à l'envoi) n'a pas été vérifié.

## Ce que la recherche apprend

- **Ne jamais servir le fichier reçu** (OWASP) : le décoder puis le **ré-encoder** dans un format admis, ce qui retire les métadonnées. OWASP précise que cela ne garantit pas tout : le décodeur lit quand même un fichier hostile, il faut donc le borner.
- **Les métadonnées trahissent** : les photos de téléphone portent souvent la **position GPS**. sharp les **retire par défaut** ; `rotate()` sans argument applique d'abord l'orientation EXIF aux pixels, pour que la photo reste à l'endroit.
- **Bombes de décompression** : un petit fichier peut annoncer une image immense. sharp limite par défaut à 16 383 × 16 383 pixels (`limitInputPixels`) ; on peut abaisser ce plafond et refuser un fichier tronqué (`failOn`).
- **HEIC** (iPhone) : les binaires fournis avec sharp ne le lisent pas et ne le liront pas tant que HEVC est sous brevets.
- **Servir une image** sans domaine séparé est sûr pour un contenu inactif (Google, 2023) : `X-Content-Type-Options: nosniff`, une CSP `default-src 'none'; sandbox`, et jamais de SVG (actif).
- **Les usages** : un carré, affiché dans un cercle (Slack recadre toujours en carré) ; LinkedIn recommande 400 × 400 px et accepte 8 Mo ; GitHub demandait autrefois moins de 1 Mo.
- **Stockage** : pour de petites images, un champ binaire dans un document est le plus simple ; GridFS sert surtout au-delà de 16 Mo ; un stockage d'objets avec CDN devient intéressant à grande échelle.

## 1. Le stockage

| Critère | Poids | A. GridFS, comme l'audio | **B. Un document par membre, images en binaire** | C. Stockage d'objets (S3) |
|---|---|---|---|---|
| Simplicité | 25 | 4 | 5 | 2 |
| Sauvegarde unique, rien à déployer | 20 | 4 | 5 | 3 |
| Rapidité de service | 20 | 3 | 4 | 5 |
| Coût et exploitation | 20 | 5 | 5 | 2 |
| Passage à un CDN plus tard | 15 | 3 | 3 | 5 |
| **Total** | | **77 %** | **90 %** | **65 %** |

**Décision B.** Après traitement, les trois tailles d'une photo pèsent quelques dizaines de Ko, loin des 16 Mo d'un document : GridFS ajouterait des morceaux et un flux pour rien. Une collection **`profilePhotos`** : `memberId` (unique), `version` (aléatoire, change à chaque photo), `variants` (96, 256 et 512 px, WebP en binaire), `updatedAt`. Le profil ne garde que `photoVersion`.

## 2. Le traitement

| Critère | Poids | **A. Le serveur vérifie et ré-encode (sharp)** | B. Le navigateur recadre, le serveur garde le fichier | C. Le serveur vérifie sans ré-encoder |
|---|---|---|---|---|
| Sécurité (fichiers piégés, polyglottes) | 35 | 5 | 1 | 3 |
| Vie privée (GPS, EXIF) | 25 | 5 | 2 | 1 |
| Poids servi, tailles uniformes | 20 | 5 | 2 | 1 |
| Coût (dépendance native) | 20 | 3 | 5 | 4 |
| **Total** | | **92 %** | **46 %** | **53 %** |

**Décision A**, avec `sharp` (Apache 2.0, libvips) :

- **Formats admis** : JPEG, PNG, WebP, reconnus par leur **contenu** (comme SEC-6 pour l'audio), jamais par l'extension ou le type annoncé. SVG, GIF animés, HEIC refusés (415).
- **Bornes** : **8 Mo** au plus (413) ; au plus **40 mégapixels** (`limitInputPixels`) et au moins **128 × 128** (422) ; fichier tronqué ou corrompu refusé (`failOn: 'error'`, 422) ; au plus **20 changements par jour** et par membre (429).
- **Ré-encodage** : `rotate()` (orientation), recadrage carré centré (`cover`, filet de sécurité si le navigateur n'a pas recadré), puis **96, 256 et 512 px en WebP** (qualité 82), sans aucune métadonnée. Le fichier reçu n'est jamais gardé.
- **Photos d'iPhone** : Safari envoie souvent du JPEG quand le champ ne demande que JPEG, PNG et WebP ; à vérifier sur un vrai iPhone. Sinon, un message clair (« Format HEIC non pris en charge : exportez la photo en JPEG »).

## 3. Le recadrage

| Critère | Poids | **A. ngx-image-cropper** | B. Un composant à nous (canvas) | C. Aucun recadrage (centré par le serveur) |
|---|---|---|---|---|
| Expérience (cadrer son visage) | 40 | 5 | 4 | 2 |
| Accessibilité (clavier, lecteur d'écran) | 20 | 3 | 4 | 5 |
| Coût | 20 | 5 | 2 | 5 |
| Dépendance (maintenance, taille) | 20 | 3 | 5 | 5 |
| **Total** | | **84 %** | **76 %** | **76 %** |

**Décision A** : ngx-image-cropper (MIT, version 9, Angular 17.3 et plus, composant autonome), dans une **Dialog** de Spartan, recadrage carré avec aperçu rond. Chargé seulement à l'ouverture de la Dialog (pas dans le bundle initial, #103). **Sans action, le cadre est centré** : on peut enregistrer sans jamais manipuler le cadre, ce qui garde l'envoi possible au clavier et au lecteur d'écran. Son accessibilité est vérifiée à l'intégration ; si elle ne suffit pas, des boutons de zoom et de déplacement au clavier sont ajoutés autour.

## 4. Accès et service

- **Qui voit** : comme un profil (A6) : les membres, jamais un visiteur (401). Changer ou retirer sa photo : seulement la sienne (comme A4).
- **Routes** : `PUT /api/profiles/me/photo` (multipart), `DELETE /api/profiles/me/photo`, `GET /api/profiles/{memberId}/photo/{version}?size=96|256|512`.
- **Cache** : l'adresse contient la `version`, qui change à chaque photo : `Cache-Control: private, max-age=31536000, immutable`. Une version périmée répond 404.
- **En-têtes** : `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`.
- **Contrat** : `photoVersion` (chaîne ou null) dans `Profile`, `Musician` et `MemberSummary` : chaque écran construit l'adresse sans requête de plus. Contrat **0.14.0** (version mineure).

## 5. Vie privée, suppression, modération

- **Donnée personnelle** (RGPD) : le membre la **retire** quand il veut ; une nouvelle photo **remplace** l'ancienne, qui est effacée. La future suppression de compte devra l'effacer aussi.
- **Aucune métadonnée** n'est servie ; un test le vérifie avec une photo qui porte une position GPS.
- **Modération** : pas de filtrage automatique (le DSA, article 8, n'impose pas de surveillance générale). Le **signalement (#108)** devra couvrir les photos de profil avant toute ouverture publique ; un modérateur pourra la retirer.

## 6. L'affichage

- Un composant commun **`app-member-avatar`** (Avatar de Spartan : `hlmAvatarImage`, et les initiales en repli si pas de photo ou si l'image échoue), utilisé partout où l'on montre des initiales : barre, fiche de profil, publications, commentaires, messages, notifications, recherche, fil.
- **Taille** : 96 px pour les petits avatars (deux fois 40 px sur un écran haute densité), 256 px pour la fiche de profil ; 512 px gardé pour une future vue agrandie.
- **Texte alternatif** : vide quand le nom est écrit à côté (cas courant), sinon le nom du membre. `loading="lazy"` hors de l'écran.
- **Écran** : sur « Mon profil », un bouton sur l'avatar ouvre la Dialog (choisir, recadrer, enregistrer) ; « Retirer la photo », avec confirmation.

## Architecture

Le module **Profils** possède la collection `profilePhotos` et le traitement (un service `photo-processing` qui seul appelle sharp). Les autres modules ne lisent que `photoVersion`, à côté du nom, quand ils composent un `MemberSummary`.

## Conséquences

- Bon : un fichier reçu n'est jamais servi ; position GPS et autres métadonnées disparaissent.
- Bon : aucune infrastructure nouvelle ; la photo suit la sauvegarde de la base.
- Bon : un seul composant d'avatar ; les membres sans photo gardent leurs initiales.
- Mauvais : une dépendance native de plus côté serveur (sharp), à suivre pour ses failles (libvips).
- Mauvais : les images passent par l'API et la base ; à grande échelle, un CDN serait plus efficace.
- Mauvais : pas de HEIC, sauf si Safari convertit.

## Déclencheurs de révision

- **Beaucoup de membres ou d'images** (publications avec images) : stockage d'objets et CDN.
- **Photos dans les publications** : nouvel ADR, en reprenant ce traitement.
- **Une faille de libvips ou de sharp** : mise à jour immédiate ; au besoin, traitement dans un processus isolé.
- **Le signalement (#108)** : retrait d'une photo par un modérateur.
- **Une photo de couverture** : même traitement, autre format (bannière).

## Mise à jour du 30 novembre 2026 : chargement du recadrage

Le recadrage n'est pas chargé « à l'ouverture de la Dialog », mais avec la page « Mon profil », elle-même chargée à la demande. Mesures sur le bundle initial : un `@defer` (le premier de l'application) y ajoutait environ 19 Ko pour son mécanisme, et un import dynamique avec `createComponent` environ 9 Ko ; l'import dans « Mon profil » n'en ajoute que 7,7 Ko (environ 2 Ko transférés), du code d'Angular que la bibliothèque utilise (`NgIf`) et que le bundle initial contient déjà. Le recadrage (52 Ko, 12 Ko transférés) ne se télécharge que sur « Mon profil ».
