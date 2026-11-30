# Données de démonstration

*Guide pratique : remplir une base locale pour essayer ou présenter ListenIn.*

Toutes les commandes se lancent dans `backend/`. Elles refusent une base qui n'est pas locale (`MONGODB_URI` vers `localhost` ou `127.0.0.1`).

| Commande | Effet | Efface la base ? |
|---|---|---|
| `npm run seed:demo` | Tout : vingt musiciens, leurs morceaux, sons, photos, publications, likes, commentaires, conversations | **Oui** |
| `npm run seed:demo-activity` | Ajoute ce qui manque : musiciens, publications, likes, commentaires, conversations. Relancée, n'ajoute rien | Non |
| `npm run seed:demo-audio` | Remplace le son des morceaux de démonstration par ceux de `sounds/` | Non |
| `npm run seed:demo-photos` | Pose les photos de `demo-photos/` sur les comptes de démonstration | Non |
| `npm run counts:recount` | Recompte les likes et les commentaires si une panne les a faussés | Non |

## Comptes

- Compte de test : `test@listenin.dev`, mot de passe `listenin-test-2026`. Il ne fait rien lui-même dans la démonstration : il **reçoit** des likes, des commentaires et des demandes de message.
- Comptes de démonstration : `prenom.nom@example.com` (par exemple `nina.simone@example.com`), mot de passe `une phrase de passe assez longue`.

## Ajouter de vrais sons

1. Posez des MP3 dans `sounds/`, à la racine du dépôt. Ce dossier n'est jamais versionné et n'entre pas dans les images Docker.
2. Lancez `npm run seed:demo` (base neuve) ou `npm run seed:demo-audio` (base existante).

Chaque morceau reçoit un son en rotation, avec sa vraie durée et sa vraie forme d'onde (décodage par `mpg123-decoder`). Les doublons sont écartés. Un autre dossier : variable `DEMO_SOUNDS_DIR`.

## Ajouter des photos

1. Posez des photos JPEG, PNG ou WebP dans `demo-photos/`, à la racine du dépôt (jamais versionné), nommées par le début de l'adresse du compte : `ines.moreau.jpg`.
2. Lancez `npm run seed:demo` ou `npm run seed:demo-photos`.

Les photos passent par le même traitement qu'une vraie photo (vérification, ré-encodage, aucune métadonnée gardée, ADR 0020). Seuls les comptes `@example.com` sont concernés. Un autre dossier : variable `DEMO_PHOTOS_DIR`.

## Droits

N'utilisez que des sons et des photos que vous avez le droit d'utiliser. Les photos de personnes réelles ne doivent jamais apparaître dans une démonstration publique, une capture versionnée ou une vidéo diffusée.
