# Publier une version

*Guide pratique : publier une nouvelle version de ListenIn (ADR 0009).*

Les versions suivent [SemVer](https://semver.org/lang/fr/) et sont publiées par **release-please**, à partir des commits conventionnels.

## Comment ça marche

1. Chaque pull request fusionnée sur `main` contient des commits `feat:`, `fix:`, `docs:`…
2. release-please tient à jour une **pull request de version**, `chore(main): release X.Y.Z`. Elle contient le `CHANGELOG.md` et les numéros de version (`version.txt`, `backend/package.json`, `frontend/package.json`, le badge du README).
3. **Fusionner cette pull request** crée le tag `vX.Y.Z` et la GitHub Release.

Avant la version 1.0, un `feat` fait monter la version mineure (0.12.0 vers 0.13.0) et un `fix` la version corrective.

## Étapes

1. Vérifiez que la CI de `main` est verte.
2. Ouvrez la pull request de version et relisez le CHANGELOG : chaque ligne doit être un vrai changement, sans doublon.
3. Fusionnez-la **par merge commit**, avec un corps neutre (`Version X.Y.Z`).
4. Vérifiez la release : `gh release view vX.Y.Z`.

## Pièges connus

- **Corps de fusion** : un corps de merge commit qui ressemble à un commit conventionnel (`feat: …`) est lu par release-please et crée un doublon dans le CHANGELOG. Toujours un corps neutre (« Likes, côté API »).
- **Version dans le README** : le badge est entouré des marqueurs `x-release-please-start-version` et `x-release-please-end`, qui remplacent tous les numéros du bloc. Le marqueur d'une seule ligne (`x-release-please-version`) ne remplace que le premier numéro de la ligne.
- **Types `chore`, `ci`, `test`, `refactor`, `build`** : ils ne figurent pas dans le CHANGELOG (sections masquées), mais ils sont bien dans la version.
