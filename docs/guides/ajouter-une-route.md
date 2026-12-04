# Ajouter une route d'API

*Guide pratique : ajouter ou modifier une route, en commençant par le contrat (ADR 0003, 0007).*

## 1. Décrire la route dans le contrat

Dans [`backend/openapi.yaml`](../../backend/openapi.yaml) : le chemin, la méthode, les paramètres, le corps, **toutes** les réponses (y compris 400, 401, 403, 404, 429, 500), et les schémas. Une description entre guillemets si elle contient « : ».

Changer le contrat change sa version (`info.version`) : version mineure pour un ajout, majeure pour une suppression.

```bash
cd backend
npm run api:lint      # règles strictes (Redocly)
npm run api:types     # régénère src/api/schema.d.ts
cd ../frontend
npm run api:types     # régénère src/app/core/api/schema.d.ts
```

## 2. Écrire les règles d'autorisation

Ajouter la ligne dans [AUTHORIZATION.md](../AUTHORIZATION.md) : qui peut, qui reçoit 401, 403 ou 404. Un invariant nouveau va dans [DOMAIN.md](../DOMAIN.md).

## 3. Coder dans le bon module

Chaque domaine est un module de `backend/src/modules/` : ses routes (`http.ts`), sa logique (`*.service.ts`), ses données (`*.model.ts`). Les autres modules n'importent que son `index.ts`.

- Les entrées sont déjà validées par le contrat avant d'atteindre la route.
- Un opérateur MongoDB écrit par le serveur passe par `mongoose.trusted(...)` (ADR 0008).
- Un événement interne (`publish`) prévient les autres modules sans dépendance directe.

## 4. Tester

Les tests d'API (`backend/test/`) passent par l'application réelle, avec une base en mémoire, et **valident chaque réponse contre le contrat**. Couvrez chaque ligne de la matrice d'autorisation et chaque refus.

```bash
npm test
```

## 5. Côté écran

Un service dans `frontend/src/app/core/api/` utilise les types générés. L'écran suit [INTERFACE.md](../INTERFACE.md) : composants Spartan, accessibilité vérifiée par axe dans les tests.

## 6. Pull request

Contrat, types générés, code, tests et documentation dans la même pull request ([CONTRIBUTING.md](../../CONTRIBUTING.md)).
