# ADR 0018 : typographie de ListenIn

- Statut : acceptée
- Date : 2026-11-30
- Confiance : élevée pour Inter, moyenne pour Bricolage Grotesque (à confirmer avec le logo)
- Réversibilité : facile (deux jetons, `--font-sans` et `--font-heading`, et la classe `font-display` sur les titres)

## Contexte et problème

L'interface utilisait Geist, la police par défaut de Spartan et shadcn, et donc de beaucoup de produits qui se ressemblent. Avec les couleurs (ADR 0017) et avant le logo, il faut choisir les polices de ListenIn : très lisibles dans l'interface, avec une identité, libres et hébergées par l'application.

Sources consultées le 30 novembre 2026 : typographie Windows et licence de Segoe UI (Microsoft), Roboto Flex (Google), Inter (rsms.me, dépôt, Fontsource), Geist (Vercel), Spotify Mix (Spotify, Dinamo), police de Deezer (NaN), guides d'accessibilité de la typographie (Google Fonts, Apple, data.europa.eu, Section 508, Stanford, web.dev), jugement du tribunal de Munich sur Google Fonts (2022), bonnes pratiques de web.dev, classements de polices (blogs de design). Les classements reposent sur des avis, pas sur des études de lisibilité contrôlées ; la licence web de SF Pro et celle d'Atkinson Hyperlegible Next n'ont pas été lues.

## Ce que la recherche apprend

- **Les polices d'Apple et de Microsoft ne sont pas utilisables sur le web** (Segoe UI : programmes pour les plateformes Microsoft seulement). Leur leçon : **une seule police pour toute l'interface** (Microsoft), variable.
- **Les plateformes musicales ont une police à elles** (Spotify Mix, avec Dinamo ; Deezer depuis 2023). L'équivalent à notre portée : une police de titres qui a du caractère, à côté d'une police d'interface très lisible.
- **Lisibilité** : WCAG n'impose pas de police. Les recommandations demandent une grande hauteur des minuscules et des caractères distincts (Il1, 0O, rn et m), sans police décorative pour le texte.
- **Droit** : charger Google Fonts depuis Google transmet l'adresse IP des visiteurs (tribunal de Munich, 2022, une décision de première instance). Héberger les polices soi-même reste la voie la plus sûre.
- **Performance** : WOFF2, découpage par alphabet, graisses utiles seulement, `font-display: swap`.

## Options

* **A. Inter partout**, titres compris (coupe Display)
* **B. Geist, titres en Bricolage Grotesque**
* **C. Inter, titres en Bricolage Grotesque**
* **D. Atkinson Hyperlegible Next partout**

## Étude comparative (notes sur 5)

| Critère | Poids | A | B | C | D |
|---|---|---|---|---|---|
| Lisibilité à petite taille, caractères distincts | 25 | 5 | 4 | 5 | 5 |
| Identité, se distinguer | 20 | 2 | 4 | 4 | 3 |
| Maturité, français, fonctions (`tnum`, variable) | 20 | 5 | 4 | 5 | 4 |
| Performance (poids à charger) | 15 | 4 | 4 | 3 | 4 |
| Coût du changement | 10 | 4 | 5 | 4 | 3 |
| Licence, hébergement chez nous | 10 | 5 | 5 | 5 | 4 |
| **Total** | | **83 %** | **84 %** | **88 %** | **79 %** |

A ressemble à tout le monde ; B garde l'image « shadcn par défaut » ; D, conçue pour les personnes malvoyantes, prend beaucoup de place et sa licence n'est pas vérifiée.

## Décision

**C : Inter pour toute l'interface, Bricolage Grotesque pour les grands titres et la marque.** Les deux sous licence OFL 1.1, servies par l'application (Fontsource, `@fontsource-variable`).

- **Inter**, variable en graisse : texte, libellés, boutons, formulaires. Jeu **`ss02`** activé partout (I, l et 1 bien distincts) ; chiffres de même largeur (`tabular-nums`) pour les durées, compteurs et dates.
- **Bricolage Grotesque**, variable en graisse et en taille optique : **titres de page** (`h1`), nom « ListenIn » dans la barre et la page de connexion, et le nom dans le logo. Graisse 700, espacement −2 %. **Jamais pour le texte courant.**
- **Jetons** : `--font-sans` (Inter) et `--font-heading` (Bricolage), exposé à Tailwind comme `font-display`.
- **Chargement** : WOFF2 découpés par alphabet (`unicode-range`) ; seuls les fichiers latins sont téléchargés pour du français. `font-display: swap` (Fontsource).

## Conséquences

* Bon : une interface très lisible et des titres reconnaissables, sans police propriétaire.
* Bon : aucun appel à un service tiers.
* Mauvais : **+96 Ko de polices** par rapport à Geist (29 Ko) : Inter 48 Ko et Bricolage 77 Ko (la taille optique pèse 36 Ko de plus que la seule graisse). Bricolage se charge sur chaque page, puisque la barre de navigation l'utilise.
* Mauvais : un court changement de police au chargement (`swap`), faute de métriques ajustées pour la police de secours.

## Déclencheurs de révision

- **Performance (#103)** : mesurer, puis au besoin précharger Inter, ajuster les métriques de la police de secours, ou prendre Bricolage sans taille optique (41 Ko).
- **Le logo** : s'il dessine son propre nom, la barre peut utiliser l'image et ne plus charger Bricolage sur chaque page.
- **Une langue hors du latin** : les fichiers des autres alphabets existent et ne seront chargés que si besoin.
