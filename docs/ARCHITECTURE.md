# Architecture

Vue d'ensemble du système, selon le modèle C4 : le **contexte** (niveau 1), les **conteneurs** (niveau 2), puis une **vue d'exécution** (le chemin d'une notification), à la manière d'arc42. Les domaines sont décrits dans [DOMAIN.md](DOMAIN.md), les exigences de qualité dans [QUALITY.md](QUALITY.md), les choix dans [adr/](adr/).

## État actuel (version 0.13.0)

```text
frontend/  Angular 22 : accueil, inscription, connexion, profil et photo, Mes pistes et lecteur,
           Découvrir, recherche, messagerie, notifications ; composants Spartan, Tailwind v4
backend/   Express 5 + TypeScript : contrat OpenAPI 0.14.0, neuf modules de domaine,
           sessions, GridFS pour l'audio, SSE pour le temps réel, sharp pour les photos
```

Les données (comptes, profils, pistes, publications, likes, commentaires, conversations, notifications, photos) sont dans MongoDB, les fichiers audio dans GridFS (ADR 0005, 0012). Le temps réel passe par un flux SSE par onglet (ADR 0015).

## Niveau 1 : contexte

Qui utilise ListenIn, et avec quoi il communique.

```mermaid
flowchart TB
    V["Visiteur<br/>(non connecté)"]
    M["Membre<br/>(musicien connecté)"]
    E["Exploitant<br/>(opère ListenIn)"]
    L["<b>ListenIn</b><br/>profils, portfolio audio, découverte,<br/>publications, messagerie, notifications"]

    V -- "s'inscrit, se connecte" --> L
    M -- "gère son profil et ses pistes, découvre,<br/>écoute, publie, réagit, écrit" --> L
    E -. "traite les signalements à la main<br/>(aucun écran au palier 1)" .-> L
```

ListenIn ne dépend encore d'**aucun système externe**. Les premiers viendront avec le « mot de passe oublié » (un service d'envoi d'e-mails, point bloquant avant ouverture) et la connexion avec Google (OpenID Connect, écran en préparation).

## Niveau 2 : conteneurs

Les unités qui se déploient ou stockent des données. La base de données et le stockage audio sont deux rôles d'une **même instance MongoDB** (ADR 0005).

```mermaid
flowchart TB
    U["Navigateur<br/>du membre"]

    subgraph LI["ListenIn"]
        W["<b>Application web</b><br/>Angular 22, servie par nginx<br/>écrans, appels à l'API"]
        A["<b>API</b><br/>Express 5, Node 24, TypeScript<br/>règles métier, autorisation,<br/>validation des entrées"]
        D[("<b>MongoDB</b><br/>comptes, sessions, profils, photos, pistes,<br/>publications, réactions, conversations,<br/>notifications")]
        S[("<b>MongoDB GridFS</b><br/>fichiers des pistes")]
    end

    U -- "HTTPS : pages et fichiers statiques" --> W
    U -- "HTTPS, JSON sous /api,<br/>flux audio (requêtes partielles)" --> A
    A -. "événements en direct (SSE) :<br/>messages, notifications" .-> U
    A -- "lit et écrit" --> D
    A -- "dépose, lit, supprime" --> S
```

| Conteneur | Rôle | Ne fait pas |
|---|---|---|
| **Application web** | Affiche les écrans, appelle l'API, gère l'état d'affichage avec les Signals | Ne protège aucune donnée : un contrôle côté frontend n'est qu'une aide à l'ergonomie |
| **API** | Seul point d'entrée vers les données ; applique la matrice d'autorisation ; sert le son d'une piste et les photos après avoir vérifié les droits ; pousse les événements en direct | Ne sert pas les pages |
| **Base de données** (MongoDB) | Données des cinq domaines | N'est jamais exposée au navigateur |
| **Stockage audio** (GridFS, dans la même instance MongoDB) | Contenu des fichiers | N'est jamais exposé directement au navigateur (SEC-6) |

**Même origine.** En production, le navigateur voit l'application et l'API sous **une seule adresse** (`/` et `/api`), derrière un proxy inverse. Cela évite d'ouvrir l'API à d'autres origines (CORS) et simplifie la session. En développement, le serveur Angular joue ce rôle de proxy.

## À l'intérieur de l'API : un monolithe modulaire

L'API est **un seul** déployable, découpé en modules qui suivent les domaines de [DOMAIN.md](DOMAIN.md) : Identité, Profil, Portfolio, Découverte et recherche, Publications, Interactions, Messagerie, Notifications, Confiance. Chaque module possède ses routes, sa logique et ses données, et n'expose aux autres qu'une interface (MAI-3). Le découpage se fait **au fil des tranches**, sans refonte préalable.

Les modules se parlent de deux façons : un appel à l'interface publique (`index.ts`) quand l'un a besoin d'une réponse, un **événement interne** (`publish`, `subscribe`) quand il prévient sans attendre. Les Notifications, par exemple, ne sont appelées par personne : elles s'abonnent aux événements des Interactions et de la Messagerie.

Un schéma de niveau 3 (composants) ne sera dessiné que pour un module devenu complexe.

## Vue d'exécution : le chemin d'une notification

Nina aime le morceau de Max ; la cloche de Max s'allume, sans qu'il recharge la page (ADR 0014, 0015, 0019).

```mermaid
sequenceDiagram
    autonumber
    participant N as Navigateur de Nina
    participant I as API, module Interactions
    participant B as Événements internes
    participant P as Module Notifications
    participant D as MongoDB
    participant L as Flux SSE de Max
    participant M as Navigateur de Max

    N->>I: PUT /api/tracks/{id}/like
    I->>D: like enregistré, compteur de la piste
    I->>B: publish(LikeAdded)
    I-->>N: 204
    B->>P: LikeAdded
    P->>D: groupe « like:track:{id} » : Nina en tête, non vu
    P->>L: notification { unseen: 3 }
    L-->>M: événement « notification »
    M->>M: badge de la cloche à 3
```

Les règles sont appliquées au passage : pas de notification pour ses propres actions ni de la part d'un membre bloqué, les likes d'un même contenu regroupés en un seul document, conservation 90 jours.

## Principes

- **Autorisation dans l'API**, testée ligne par ligne ([AUTHORIZATION.md](AUTHORIZATION.md)).
- **Entrées non fiables** : validation à la frontière HTTP.
- **Configuration par environnement**, validée au démarrage ; aucun secret dans le dépôt.
- **Observabilité** : journaux JSON, identifiant de requête, point de santé.
- **Contrat d'abord** : toute route est décrite dans `backend/openapi.yaml` avant d'être codée ; l'API valide requêtes et réponses par rapport à lui (ADR 0003, ADR 0007).

## « Pas maintenant »

Chaque complexité n'entre que si son déclencheur apparaît.

| Pas maintenant | On l'ajoute quand |
|---|---|
| File de tâches | un traitement audio en arrière-plan est nécessaire (transcodage, forme d'onde) |
| Moteur de recherche dédié | les index de la base ne suffisent plus (PERF-2, PERF-4) |
| Cache partagé | une mesure montre qu'une lecture répétée coûte trop cher |
| Microservices | un module doit se déployer ou passer à l'échelle seul |
| Replica set MongoDB, change streams | l'API tourne sur plusieurs instances (événements de la messagerie) ou un compteur doit être exact en toute circonstance (ADR 0014, 0015) |
| Infrastructure as code | on dépasse un environnement simple |
| Gestion d'état globale (NgRx) | les Signals ne suffisent plus à partager l'état |

## Décisions prises en chemin

Les décisions d'architecture prises pendant les tranches ont chacune leur ADR : fichiers audio (0012), pagination par curseur (0013), réactions et commentaires (0014), messagerie et temps réel (0015), publications et fil mixte (0016), couleurs (0017), typographie (0018), notifications (0019), photo de profil (0020). Liste complète : [adr/](adr/).

## Décisions à venir

- **Signalement des contenus** (obligatoire avant toute ouverture au public, DSA article 16).
- **Connexion avec Google** : protocole, liaison des comptes, finalisation de l'inscription.
- **Déploiement** : hébergement, sauvegardes, domaine ([DEPLOYMENT.md](DEPLOYMENT.md)).
