# Rapport d'avancement

> Mini-projet du cours Technologies Web (M1 MIAGE). Ce document est mis à jour à chaque étape importante : travail effectué, choix techniques, fonctionnalités, résultats des tests. Dernière mise à jour : version 0.13.0, 30 novembre 2026.

## 1. Contexte

ListenIn est un réseau professionnel pour musiciens : portfolio audio, crédits, contacts. Le sujet du cours propose de partir d'un prototype (gestion d'utilisateurs, fichiers, formulaires) et laisse libre l'orientation du projet. Ce projet est conçu comme un vrai logiciel, dont le cours est le cadre : contrat d'API, décisions documentées, tests automatisés, intégration continue, versions publiées.

## 2. Travail effectué

| Étape | Versions | Contenu |
|---|---|---|
| Socle | 0.1 | Dépôt, conventions, Angular 22, Express 5 en TypeScript strict, images Docker, CI |
| Palier 1 | 0.2 à 0.7 | Inscription et connexion, profil musicien, dépôt et écoute de pistes (privées ou membres), Découvrir, recherche de musiciens et de morceaux |
| Échanges | 0.8 à 0.12 | Likes et commentaires, messagerie en temps réel (SSE), publications de texte et fil mixte, notifications regroupées |
| Identité et profil | 0.10 à 0.13 | Couleurs, typographie, logo, nouvelle navigation, fiche de profil, photo de profil, page d'accueil |

Le détail de chaque version est dans le [CHANGELOG](CHANGELOG.md).

## 3. Choix techniques

Vingt décisions d'architecture documentées ([docs/adr/](docs/adr/)), chacune avec ses options, ses critères pondérés et ses conséquences. Les principales :

- **Monolithe modulaire** : une seule API, un module par domaine, des événements internes entre modules (ADR 0001).
- **Contrat d'abord** : OpenAPI 3.1 écrit avant le code, requêtes et réponses validées contre lui, types générés des deux côtés (ADR 0003, 0007).
- **MongoDB et GridFS** pour les données et les fichiers audio (ADR 0005, 0012), **sessions** par cookie `__Host-` (ADR 0006).
- **Pagination par curseur** (ADR 0013), **temps réel par SSE** (ADR 0015).
- **Interface** : composants Spartan, Tailwind v4, identité visuelle propre (ADR 0010, 0017, 0018).
- **Photos** : ré-encodage systématique, aucune métadonnée conservée (ADR 0020).

Vue d'ensemble : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 4. Fonctionnalités implémentées

Dix-neuf user stories ([docs/USER-STORIES.md](docs/USER-STORIES.md)) : compte, profil et photo, portfolio audio, Découvrir, recherche, publications, likes, commentaires, messagerie avec demandes et blocage, notifications. Reste avant une ouverture au public : le signalement des contenus, le mot de passe oublié et le déploiement.

## 5. Résultats des tests

| Zone | Résultat |
|---|---|
| Backend | environ 260 tests réussis : routes, autorisation ligne par ligne, réponses validées par le contrat, sécurité des fichiers |
| Frontend | environ 280 tests réussis, accessibilité (axe) vérifiée sur chaque écran |
| Lint, formatage, types, build, audit, contrastes WCAG 2.2 | réussis à chaque pull request |
| Images Docker | construites et lancées de bout en bout par la CI (compose) |
| CodeQL | analyse de sécurité du code à chaque pull request |

## 6. Utilisation d'un assistant IA

Le projet est mené avec un assistant IA selon la méthode « plan d'abord, validation avant modification, une étape par commit ». Chaque décision est proposée avec ses options et ses critères, puis validée avant d'être appliquée ; chaque changement passe par une pull request et la CI.
