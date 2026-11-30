<div align="center">

<img src="frontend/public/brand/listenin-symbol.svg" alt="" width="72">

# ListenIn

**Le réseau professionnel des musiciens. Écoutez d'abord, jouez ensemble.**

Un musicien y présente ce qu'il joue : ses morceaux, ses crédits, son instrument, sa ville.
On l'écoute, puis on lui écrit.

![Version 0.13.0](https://img.shields.io/badge/version-0.13.0-007176) <!-- x-release-please-version -->
![Angular 22](https://img.shields.io/badge/Angular-22-007176)
![Node.js 24](https://img.shields.io/badge/Node.js-24-007176)
![MongoDB 8](https://img.shields.io/badge/MongoDB-8-007176)
![Contrat OpenAPI 3.1](https://img.shields.io/badge/API-OpenAPI%203.1-007176)

</div>

## Démonstration

<!--
  EMPLACEMENT DE LA VIDÉO DE DÉMONSTRATION
  Pour la mettre en place, voir docs/guides/video-de-demonstration.md :
  - MP4 de 10 Mo au plus : modifier ce fichier sur github.com, glisser la vidéo ici
    (GitHub insère son adresse), puis retirer l'image ci-dessous ;
  - sinon : remplacer l'image par une vignette qui renvoie vers la vidéo (YouTube non répertoriée).
-->
[![Démonstration de ListenIn : vidéo à venir](docs/images/video-a-venir.png)](docs/guides/video-de-demonstration.md)

*La vidéo arrive bientôt. Son déroulé est déjà écrit : [scénario de la démonstration](docs/guides/video-de-demonstration.md).*

| Accueil | Découvrir |
|---|---|
| ![Page d'accueil des visiteurs](docs/images/accueil.png) | ![Fil Découvrir : publications et morceaux](docs/images/decouvrir.png) |
| **Messages** | **Profil** |
| ![Messagerie : une conversation](docs/images/messages.png) | ![Fiche de profil d'un musicien](docs/images/profil.png) |

<sub>Captures faites sur le jeu de démonstration : des musiciens fictifs, avec leurs initiales.</sub>

## Sommaire

1. [Fonctionnalités](#fonctionnalités)
2. [Démarrage rapide](#démarrage-rapide)
3. [Architecture](#architecture)
4. [Qualité et sécurité](#qualité-et-sécurité)
5. [Documentation](#documentation)
6. [Feuille de route](#feuille-de-route)
7. [Contribuer](#contribuer)
8. [Sécurité, licence et auteur](#sécurité-licence-et-auteur)

## Fonctionnalités

État de la **version 0.13.0**. Le détail de chaque fonction et ses critères d'acceptation sont dans les [user stories](docs/USER-STORIES.md).

| Domaine | Ce qu'un membre peut faire |
|---|---|
| **Compte** | S'inscrire (conditions d'utilisation acceptées et datées), se connecter, se déconnecter |
| **Profil** | Instruments, genres, ville, présentation, contact ; **photo de profil** recadrée, sans aucune métadonnée conservée |
| **Portfolio audio** | Déposer un MP3 ou un AAC avec ses crédits, le garder **privé** ou l'ouvrir aux membres, l'écouter avec sa forme d'onde |
| **Découvrir** | Un fil des morceaux et des publications des autres membres, du plus récent au plus ancien |
| **Recherche** | Trouver des musiciens par instrument, genre et ville, et des morceaux par mots |
| **Publications** | Publier une annonce (« cherche batteur à Antibes »), la modifier, la supprimer |
| **Réactions** | Aimer et commenter les morceaux et les publications |
| **Messagerie** | Écrire à un membre ; le premier message d'un inconnu arrive en **demande**, à accepter, ignorer ou bloquer ; en temps réel |
| **Notifications** | Likes regroupés, commentaires, demandes de message : une cloche avec son badge, en temps réel |

Un visiteur sans compte ne voit que la page d'accueil : aucun profil, aucun morceau ([matrice d'autorisation](docs/AUTHORIZATION.md)).

## Démarrage rapide

**Prérequis** : Node.js 24 et npm, Docker (pour MongoDB 8 et les images). Les tests n'ont pas besoin de Docker : ils démarrent leur propre base en mémoire.

### Tout lancer avec Docker

```bash
docker compose up --build
```

Ouvrir <http://localhost:8080> (avec `localhost`, pas `127.0.0.1`). MongoDB, l'API et l'application démarrent dans cet ordre ; les données restent dans un volume Docker (`docker compose down --volumes` les efface).

### Développer, avec rechargement automatique

```bash
docker run -d --name listenin-mongo -p 27017:27017 mongo:8   # une seule fois, ensuite : docker start listenin-mongo

cd backend && cp .env.example .env && npm ci && npm run dev  # API sur http://localhost:3000
cd frontend && npm ci && npm start                           # application sur http://localhost:4200
```

Le serveur de développement renvoie `/api` vers l'API : l'application et l'API partagent la même origine, comme en production.

### Remplir avec le jeu de démonstration

```bash
cd backend
npm run seed:demo   # vide la base locale, puis la remplit
```

Vingt musiciens fictifs de la Côte d'Azur, leurs morceaux, des publications, des likes, des commentaires et des conversations. Compte de test : `test@listenin.dev` / `listenin-test-2026` ; les comptes de démonstration (`nina.simone@example.com`, `max.roach@example.com`…) ont pour mot de passe `une phrase de passe assez longue`. Sons et photos de démonstration, ajout sans effacer : [guide des données de démonstration](docs/guides/donnees-de-demo.md).

Pas à pas complet, du clone au premier morceau écouté : [tutoriel de démarrage](docs/guides/demarrer.md).

## Architecture

```text
Navigateur ──► Application web (Angular 22, nginx) ──► API (Express 5, TypeScript) ──► MongoDB 8
                        ▲                                      │                      (données + GridFS)
                        └──────── événements en direct (SSE) ──┘
```

- **Monolithe modulaire** : une seule API, découpée par domaine (identité, profil, portfolio, découverte, publications, interactions, messagerie, notifications), chaque module derrière son interface.
- **Contrat d'abord** : toute route est décrite dans [`backend/openapi.yaml`](backend/openapi.yaml) avant d'être codée ; l'API valide requêtes et réponses contre lui, et les types TypeScript en sont générés des deux côtés.
- **Frontend** : composants standalone, Signals, zoneless, composants [Spartan](https://www.spartan.ng/) et Tailwind v4, thème aux couleurs de la marque.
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
| Images Docker construites et lancées de bout en bout (compose) | ✓ | ✓ |
| Analyse de sécurité du code (CodeQL) | ✓ | ✓ |
| Documentation : Markdown et liens relatifs | ✓ | ✓ |

Plus de 540 tests automatisés. Exigences de qualité chiffrées (sécurité, performance, accessibilité, fiabilité) : [docs/QUALITY.md](docs/QUALITY.md).

## Documentation

La documentation est rangée selon ce que l'on cherche à faire ([Diátaxis](https://diataxis.fr/)). Index complet : [docs/README.md](docs/README.md).

| Apprendre | Faire | Consulter | Comprendre |
|---|---|---|---|
| [Démarrer avec ListenIn](docs/guides/demarrer.md) | [Données de démonstration](docs/guides/donnees-de-demo.md) | [User stories](docs/USER-STORIES.md) | [Produit](docs/PRODUCT.md) |
| | [Ajouter une route d'API](docs/guides/ajouter-une-route.md) | [Contrat de l'API](backend/openapi.yaml) | [Architecture](docs/ARCHITECTURE.md) |
| | [Publier une version](docs/guides/publier-une-version.md) | [Matrice d'autorisation](docs/AUTHORIZATION.md) | [Décisions (ADR)](docs/adr/) |
| | [Vidéo de démonstration](docs/guides/video-de-demonstration.md) | [Domaine et invariants](docs/DOMAIN.md) | [Méthodologie](docs/METHODOLOGIE.md) |
| | | [Exigences de qualité](docs/QUALITY.md) · [Interface](docs/INTERFACE.md) | [Rapport d'avancement](REPORT.md) |

## Feuille de route

| Étape | État |
|---|---|
| Socle : dépôt, CI, images Docker, contrat d'API | fait |
| Palier 1 : compte, profil, portfolio audio, Découvrir, recherche | fait |
| Échanges : likes, commentaires, messagerie, publications, notifications | fait |
| Identité visuelle : couleurs, typographie, logo, photo de profil, page d'accueil | fait |
| **Signalement des contenus** (obligatoire avant toute ouverture au public, DSA article 16) | à faire |
| Connexion avec Google | écran en préparation |
| Performance (poids du chargement initial) | à faire |
| Durcissement et lancement : RGPD, mot de passe oublié, déploiement | à faire |

Historique des versions : [CHANGELOG.md](CHANGELOG.md).

## Contribuer

Une issue par travail, une branche courte, une pull request relue et vérifiée par la CI, des commits conventionnels en français, des versions publiées par release-please. Tout est détaillé dans [CONTRIBUTING.md](CONTRIBUTING.md).

## Sécurité, licence et auteur

- **Sécurité** : une faille se signale en privé, jamais par un ticket public, voir [SECURITY.md](SECURITY.md).
- **Licence** : code propriétaire, tous droits réservés ; aucune licence d'utilisation n'est accordée.
- **Auteur** : Abdellah Jebar, M1 MIAGE, Université Côte d'Azur (projet du cours Technologies Web, 2026-2027).
