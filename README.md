<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/listenin-symbol-sombre.svg">
  <img src="frontend/public/brand/listenin-symbol.svg" alt="Logo de ListenIn : les lettres L et i, et une note ambre" width="72">
</picture>

# ListenIn

**Le réseau professionnel des musiciens : écoutez leurs morceaux, puis écrivez-leur.**

<!-- x-release-please-start-version -->
[![CI](https://github.com/abdellahjebar/listenin/actions/workflows/ci.yml/badge.svg)](https://github.com/abdellahjebar/listenin/actions/workflows/ci.yml)
![Version 0.13.1](https://img.shields.io/badge/version-0.13.1-007176)
![Node.js 24](https://img.shields.io/badge/Node.js-24-007176)
![Angular 22](https://img.shields.io/badge/Angular-22-007176)
![Contrat OpenAPI 3.1](https://img.shields.io/badge/API-OpenAPI%203.1-007176)
<!-- x-release-please-end -->

</div>

Un musicien y présente ce qu'il joue : ses morceaux, ses crédits, son instrument, sa ville. Les autres membres l'écoutent avant de lui écrire, pour monter un groupe, trouver une voix ou enregistrer ensemble.

> [!NOTE]
> Projet du cours Technologies Web (M1 MIAGE, Université Côte d'Azur), mené comme un logiciel d'entreprise : contrat d'API, décisions documentées, tests, intégration continue, versions publiées. Il n'est volontairement **pas déployé** : il se lance en local, en une commande.

## Démonstration

<!--
  Vidéo hébergée sur Google Drive (partage « Tous les utilisateurs disposant du lien »).
  Un README GitHub ne lit pas une vidéo Drive : la vignette ouvre la vidéo.
  Pour la remplacer, voir docs/guides/video-de-demonstration.md.
-->
[![Démonstration de ListenIn, vidéo de 3 min 39 : cliquer pour la regarder](docs/images/video-vignette.png)](https://drive.google.com/file/d/1SDzAvTlKrGJVTna0SeLGddcWS2rEOLeE/view)

La vidéo montre l'inscription, le profil musicien et sa photo, le lecteur audio, la page Découvrir, la recherche, les notifications et la messagerie, sur la base de démonstration (`npm run seed:demo`).

| Accueil des visiteurs | Découvrir |
|---|---|
| ![Page d'accueil : l'accroche « Écoutez d'abord. Jouez ensemble. » et des cartes de musiciens](docs/images/accueil.png) | ![Fil Découvrir : des annonces et un morceau avec sa forme d'onde](docs/images/decouvrir.png) |

<details>
<summary>Plus de captures : messagerie et profil</summary>

| Messages | Profil |
|---|---|
| ![Une conversation entre deux musiciens, bulles alignées de chaque côté](docs/images/messages.png) | ![Fiche de profil : bandeau en forme d'onde, instruments, genres, chiffres](docs/images/profil.png) |

</details>

<sub>Captures faites sur le jeu de démonstration : des musiciens fictifs, avec leurs initiales.</sub>

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Démarrage rapide](#démarrage-rapide)
- [Architecture](#architecture)
- [Qualité et sécurité](#qualité-et-sécurité)
- [Documentation](#documentation)
- [Feuille de route](#feuille-de-route)
- [Contribuer](#contribuer)
- [Sécurité](#sécurité)
- [Mainteneur](#mainteneur)
- [Remerciements](#remerciements)
- [Licence](#licence)

## Fonctionnalités

État de la **version 0.13.0**. Chaque fonction a ses critères d'acceptation dans les [user stories](docs/USER-STORIES.md).

| Domaine | Ce qu'un membre peut faire |
|---|---|
| **Compte** | S'inscrire (conditions d'utilisation acceptées et datées), se connecter, se déconnecter |
| **Profil** | Instruments, genres, ville, présentation, contact ; photo de profil recadrée, sans aucune métadonnée conservée |
| **Portfolio audio** | Déposer un MP3 ou un AAC avec ses crédits, le garder privé ou l'ouvrir aux membres, l'écouter avec sa forme d'onde |
| **Découvrir** | Un fil des morceaux et des annonces des autres membres, du plus récent au plus ancien |
| **Recherche** | Trouver des musiciens par instrument, genre et ville, et des morceaux par mots |
| **Publications** | Publier une annonce (« cherche batteur à Antibes »), la modifier, la supprimer |
| **Réactions** | Aimer et commenter les morceaux et les annonces |
| **Messagerie** | Écrire à un membre ; le premier message d'un inconnu arrive en demande, à accepter, ignorer ou bloquer ; en temps réel |
| **Notifications** | Likes regroupés, commentaires, demandes de message : une cloche avec son badge, en temps réel |

Un visiteur sans compte ne voit que la page d'accueil : aucun profil, aucun morceau ([matrice d'autorisation](docs/AUTHORIZATION.md)).

## Démarrage rapide

**Prérequis** : Node.js 24 et npm, Docker. Les tests n'ont pas besoin de Docker : ils démarrent leur propre base en mémoire.

```bash
docker compose up --build
```

Ouvrir <http://localhost:8080> (avec `localhost`, pas `127.0.0.1`). MongoDB, l'API et l'application démarrent dans cet ordre ; les données restent dans un volume Docker (`docker compose down --volumes` les efface).

<details>
<summary>Développer avec rechargement automatique</summary>

```bash
# La base, une seule fois (ensuite : docker start listenin-mongo)
docker run -d --name listenin-mongo -p 27017:27017 mongo:8

# L'API, sur http://localhost:3000
cd backend && cp .env.example .env && npm ci && npm run dev

# L'application, sur http://localhost:4200 (dans un autre terminal)
cd frontend && npm ci && npm start
```

Le serveur de développement renvoie `/api` vers l'API : l'application et l'API partagent la même origine, comme en production.

</details>

<details>
<summary>Remplir avec le jeu de démonstration</summary>

```bash
cd backend
npm run seed:demo            # tout, sur une base neuve
npm run seed:demo-activity   # ajoute ce qui manque, sans rien effacer
```

Vingt musiciens fictifs de la Côte d'Azur, leurs morceaux, des annonces, des likes, des commentaires et des conversations, créés par les services de l'application : compteurs et notifications sont réels.

| Compte | Adresse | Mot de passe |
|---|---|---|
| Test | `test@listenin.dev` | `listenin-test-2026` |
| Démonstration | `prenom.nom@example.com`, par exemple `nina.simone@example.com` | `une phrase de passe assez longue` |

Vrais sons, photos, toutes les commandes : [guide des données de démonstration](docs/guides/donnees-de-demo.md).

</details>

> [!WARNING]
> `npm run seed:demo` **vide la base** avant de la remplir. Il refuse toute base qui n'est pas locale ; pour garder vos données, utilisez `npm run seed:demo-activity`.

Pas à pas complet, du clone au premier morceau écouté : [tutoriel de démarrage](docs/guides/demarrer.md).

## Architecture

```mermaid
flowchart LR
    U["Navigateur"]
    W["Application web<br/>Angular 22, servie par nginx"]
    A["API<br/>Express 5, TypeScript<br/>neuf modules de domaine"]
    D[("MongoDB 8<br/>données et fichiers audio (GridFS)")]

    U -- "pages" --> W
    U -- "JSON sous /api, audio, photos" --> A
    A -. "événements en direct (SSE)" .-> U
    A -- "lit et écrit" --> D
```

- **Monolithe modulaire** : une seule API, un module par domaine (identité, profil, portfolio, découverte, publications, interactions, messagerie, notifications), des événements internes entre modules.
- **Contrat d'abord** : toute route est décrite dans [`backend/openapi.yaml`](backend/openapi.yaml) avant d'être codée ; l'API valide requêtes et réponses contre lui, et les types TypeScript en sont générés des deux côtés.
- **Frontend** : composants standalone, Signals, sans zone.js ; composants [Spartan](https://www.spartan.ng/), Tailwind v4, identité visuelle propre.
- **Temps réel** : Server-Sent Events pour les messages et les notifications.

Schémas C4, vue d'exécution et principes : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Chaque choix est justifié dans un [ADR](docs/adr/) (vingt à ce jour).

## Qualité et sécurité

Chaque pull request passe par la CI GitHub Actions :

| Contrôle | Backend | Frontend |
|---|:---:|:---:|
| Formatage (Prettier), lint (ESLint), types | ✓ | ✓ |
| Tests (Vitest), réponses de l'API validées par le contrat | ✓ | ✓ |
| Accessibilité (axe sur chaque écran), contrastes WCAG 2.2 | | ✓ |
| Contrat OpenAPI (Redocly) et types générés à jour | ✓ | ✓ |
| Audit des dépendances de production | ✓ | ✓ |
| Images Docker construites et lancées de bout en bout | ✓ | ✓ |
| Analyse de sécurité du code (CodeQL) | ✓ | ✓ |

La documentation est vérifiée elle aussi : syntaxe Markdown et liens. Plus de 540 tests automatisés ; exigences chiffrées (sécurité, performance, accessibilité, fiabilité) dans [docs/QUALITY.md](docs/QUALITY.md).

## Documentation

Rangée selon ce que l'on cherche à faire ([Diátaxis](https://diataxis.fr/)). Index complet : [docs/README.md](docs/README.md).

| Apprendre | Faire | Consulter | Comprendre |
|---|---|---|---|
| [Démarrer avec ListenIn](docs/guides/demarrer.md) | [Données de démonstration](docs/guides/donnees-de-demo.md) | [User stories](docs/USER-STORIES.md) | [Produit](docs/PRODUCT.md) |
| | [Ajouter une route d'API](docs/guides/ajouter-une-route.md) | [Contrat de l'API](backend/openapi.yaml) | [Architecture](docs/ARCHITECTURE.md) |
| | [Publier une version](docs/guides/publier-une-version.md) | [Matrice d'autorisation](docs/AUTHORIZATION.md) | [Décisions (ADR)](docs/adr/) |
| | [Vidéo de démonstration](docs/guides/video-de-demonstration.md) | [Domaine et invariants](docs/DOMAIN.md) | [Méthodologie](docs/METHODOLOGIE.md) |
| | | [Exigences de qualité](docs/QUALITY.md) | [Rapport d'avancement](REPORT.md) |

## Feuille de route

| Étape | État |
|---|---|
| Socle : dépôt, CI, images Docker, contrat d'API | fait |
| Palier 1 : compte, profil, portfolio audio, Découvrir, recherche | fait |
| Échanges : likes, commentaires, messagerie, annonces, notifications | fait |
| Identité visuelle : couleurs, typographie, logo, photo de profil, page d'accueil | fait |
| Signalement des contenus, obligatoire avant toute ouverture au public (DSA, article 16) | à faire |
| Connexion avec Google | écran en préparation |
| Performance du chargement initial | à faire |
| Mot de passe oublié, RGPD, déploiement | à faire |

Historique des versions : [CHANGELOG.md](CHANGELOG.md).

## Contribuer

Une issue par travail, une branche courte, une pull request vérifiée par la CI, des commits conventionnels en français, des versions publiées par release-please. Tout est dans [CONTRIBUTING.md](CONTRIBUTING.md).

## Sécurité

Une faille se signale **en privé**, jamais par un ticket public : voir [SECURITY.md](SECURITY.md).

## Mainteneur

Abdellah Jebar, M1 MIAGE, Université Côte d'Azur.

## Remerciements

ListenIn s'appuie sur des projets libres et s'en est inspiré :

- [Spartan](https://www.spartan.ng/) et [shadcn/ui](https://ui.shadcn.com/) pour les composants d'interface ;
- [audiocn](https://audiocn.dev/) pour le modèle du lecteur audio ;
- [Diátaxis](https://diataxis.fr/), [arc42](https://arc42.org/) et le [modèle C4](https://c4model.com/) pour la documentation ;
- [standard-readme](https://github.com/RichardLitt/standard-readme) pour la structure de ce fichier.

## Licence

Code propriétaire, tous droits réservés. Aucune licence d'utilisation n'est accordée.
