# Démarrer avec ListenIn

*Tutoriel : du clone du dépôt à un premier morceau écouté, en vingt minutes environ.*

À la fin, ListenIn tourne sur votre machine avec des musiciens de démonstration ; vous aurez déposé un morceau, écouté celui d'un autre membre et reçu une notification.

## 1. Ce qu'il faut

- **Node.js 24** et npm : `node --version` doit afficher `v24` ou plus.
- **Docker**, pour la base MongoDB.
- Le dépôt cloné : `git clone` puis `cd listenin`.

## 2. Lancer la base de données

```bash
docker run -d --name listenin-mongo -p 27017:27017 mongo:8
```

Les fois suivantes : `docker start listenin-mongo`.

## 3. Lancer l'API

```bash
cd backend
cp .env.example .env
npm ci
npm run dev
```

Vérifiez : <http://localhost:3000/api/health> répond `{"status":"ok"}`. Si l'API refuse de démarrer, c'est presque toujours que la base n'est pas lancée.

## 4. Remplir la base avec la démonstration

Dans un autre terminal :

```bash
cd backend
npm run seed:demo
```

La commande crée vingt musiciens fictifs, leurs morceaux, des publications et des conversations. Elle **vide la base** avant de la remplir, et refuse toute base qui n'est pas locale.

## 5. Lancer l'application

Dans un troisième terminal :

```bash
cd frontend
npm ci
npm start
```

Ouvrez <http://localhost:4200> : c'est la page d'accueil des visiteurs.

## 6. Faire le tour

1. **Connectez-vous** avec `test@listenin.dev` et le mot de passe `listenin-test-2026`. Vous arrivez sur **Découvrir** : le fil des morceaux et des publications.
2. **Écoutez** un morceau : le bouton lecture, puis la forme d'onde pour avancer.
3. **Cherchez** : « Rechercher », instrument « Batterie », ville « Antibes ».
4. **Déposez un morceau** : « Mes pistes », « Déposer une piste », un MP3 de votre choix. Il est **privé** : ouvrez-le aux membres depuis son menu d'actions.
5. **Regardez la cloche** : des membres ont aimé et commenté vos morceaux. Ouvrez le panneau, cliquez sur une notification.
6. **Messages** : une demande attend dans « Demandes ». Acceptez-la et répondez.
7. **Votre profil** : « Mon profil », le bouton sur l'avatar pour ajouter une photo.

## Et ensuite

- Ajouter de vrais sons et des photos à la démonstration : [données de démonstration](donnees-de-demo.md).
- Comprendre comment c'est construit : [architecture](../ARCHITECTURE.md).
- Contribuer : [CONTRIBUTING.md](../../CONTRIBUTING.md).
