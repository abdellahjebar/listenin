# Contribuer à ListenIn

Les règles de travail du dépôt, décidées dans les ADR [0004](docs/adr/0004-gestion-du-travail.md) (gestion du travail) et [0009](docs/adr/0009-versionnage-et-publication.md) (versions). Elles valent même en travaillant seul.

## Le cycle d'un changement

1. **Une issue** par travail, avec l'un des formulaires : user story, tâche technique, décision. Elle est suivie dans le projet GitHub (À faire, En cours, En revue, Terminé).
2. **Une décision importante** commence par un ADR (`docs/adr/`), accepté avant le code.
3. **Une branche courte** depuis `main` : `type/N-titre-court`, par exemple `feat/143-notifications-ecran`.
4. **Des commits propres**, un par étape, au format ci-dessous.
5. **Une pull request** « Closes #N », qui décrit le changement et ses vérifications. Jamais de push direct sur `main`, jamais de réécriture de `main`.
6. **La CI doit être verte**, puis fusion **par merge commit** (tout l'historique est gardé).

## Les commits

Format [Conventional Commits](https://www.conventionalcommits.org/fr/), **en français** : `type(zone): résumé`.

| Type | Pour | Dans le CHANGELOG |
|---|---|---|
| `feat` | une fonctionnalité | oui |
| `fix` | une correction | oui |
| `perf` | une amélioration de performance | oui |
| `docs` | la documentation | oui |
| `revert` | un retour en arrière | oui |
| `refactor`, `test`, `build`, `ci`, `chore` | le reste | non |

La CI vérifie le titre de la pull request et chaque commit ; en local :

```bash
BASE_SHA=origin/main HEAD_SHA=HEAD scripts/check-conventional-commits.sh
```

**Corps de fusion neutre** : le message du merge commit ne doit jamais ressembler à un commit conventionnel (pas de `feat: …`), sinon release-please l'ajoute une deuxième fois au CHANGELOG. Exemple : « Notifications, côté écran ».

## Ce qu'une pull request contient

- Le **code et ses tests** : chaque ligne de la [matrice d'autorisation](docs/AUTHORIZATION.md) touchée est testée.
- Le **contrat d'API** si une route change, avec les types régénérés des deux côtés ([guide](docs/guides/ajouter-une-route.md)).
- La **documentation** concernée : user stories, invariants, interface, ADR.
- Pour un écran : l'accessibilité vérifiée (axe dans les tests) et des captures.

## Les vérifications à lancer avant de pousser

```bash
# dans backend/ puis dans frontend/
npm run format:check
npm run lint
npm test
npm run build

# backend/ seulement
npm run typecheck
npm run api:lint

# frontend/ seulement
npm run theme:check

# à la racine : la documentation (même version que la CI)
npx markdownlint-cli2@0.24.2 "**/*.md"
```

La CI lance aussi la vérification des liens relatifs de la documentation (lychee), la construction et le démarrage des images Docker, et CodeQL.

## Les versions

Publiées par release-please : voir [publier une version](docs/guides/publier-une-version.md).

## Les secrets et les données

- **Aucun secret dans le dépôt** : les valeurs vont dans `backend/.env`, jamais versionné (`.env.example` donne la forme).
- **Aucune donnée personnelle réelle** dans les tests, les captures ou la documentation : le jeu de démonstration est fait pour ça.
- `sounds/` et `demo-photos/` restent locaux.

## Une faille de sécurité

Jamais dans un ticket public : voir [SECURITY.md](SECURITY.md).
