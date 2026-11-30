# ADR 0017 : couleurs de ListenIn

- Statut : acceptée
- Date : 2026-11-30
- Confiance : élevée pour la méthode et l'accessibilité, moyenne pour la teinte (à confirmer avec le logo)
- Réversibilité : facile (les composants n'utilisent que des jetons ; changer la teinte change quelques lignes)

## Contexte et problème

L'ADR 0010 a posé Spartan avec sa base de couleurs « neutral », noire et grise, en attendant le choix des couleurs de ListenIn. Avant de créer le logo, il faut fixer la couleur de marque et les règles d'usage, au niveau d'un produit d'entreprise : lisibles, accessibles, cohérentes en thème clair et sombre.

Sources consultées le 29 novembre 2026 : Microsoft Fluent 2 (couleur, jetons), Apple Human Interface Guidelines (couleur, marque, thème sombre), Material 3 (couleur, Material Color Utilities), Radix Colors (échelles), documentation OKLCH (Evil Martians, Harmony), thèmes shadcn/ui, kit média de SoundCloud, pages de marque de Spotify, guides d'accessibilité aux daltoniens (gouvernement de Nouvelle-Galles du Sud, data.europa.eu). Seule la couleur de SoundCloud vient d'une source officielle ; celles de Spotify et Deezer viennent de sites tiers. La psychologie des couleurs repose surtout sur des articles de marketing : elle pèse peu.

## Ce que font les grands systèmes

- **Trois familles** (Fluent 2) : neutres pour les surfaces et le texte, marque, états. Des **jetons à deux niveaux** : valeurs brutes, puis rôles ; on ne modifie jamais une couleur dans un composant.
- **La marque avec retenue** (Apple) : trop de couleur de marque écrase l'interface. Toute couleur a une variante claire et une sombre.
- **Le contraste se prévoit par la clarté** (Material 3, OKLCH) : en OKLCH, deux teintes de même clarté paraissent aussi claires.
- **Accessibilité** : WCAG 2.2 AA est la référence (4,5:1 pour le texte, 3:1 pour les contours des éléments d'interface, critère 1.4.11). APCA, plus juste en thème sombre, est encore un brouillon. Jamais de rouge et de vert seuls pour distinguer : une icône et un texte.

## Les places prises

Spotify vert, SoundCloud orange (`#FF5500`), Deezer violet, Apple Music, YouTube Music et BandLab rouge ou rose, Tidal noir. **LinkedIn est bleu** : avec un nom qui le rappelle déjà, le bleu serait une source de confusion.

## Options

Neutres froids communs (teinte 250, chroma faible), seule la marque change. Contrastes calculés (WCAG 2.2) et couleurs vérifiées dans l'espace sRGB.

* **A. Sarcelle** : `#007176` en clair (texte blanc dessus : 5,76:1), `#42cbcb` en sombre (9,81:1 sur le fond)
* **B. Indigo** : `#484dd2` (6,43:1), `#94a4f9` (8,24:1)
* **C. Ambre** : `#aa5910` (5,07:1), `#f5ae39` (10,17:1)

## Étude comparative (notes sur 5)

| Critère | Poids | A | B | C |
|---|---|---|---|---|
| Se distinguer des concurrents | 25 | 5 | 3 | 3 |
| Lisibilité et accessibilité | 25 | 5 | 5 | 4 |
| Cohérence avec le produit (musiciens, réseau professionnel) | 20 | 4 | 3 | 5 |
| Clair, sombre et couleurs d'état | 15 | 4 | 5 | 3 |
| Pas de confusion avec une marque | 15 | 5 | 3 | 4 |
| **Total** | | **93 %** | **76 %** | **76 %** |

B ressemble aux outils SaaS et se rapproche du bleu de LinkedIn et du violet de Deezer. C frôle l'orange de SoundCloud et se confondrait avec l'ambre des avertissements.

## Décision

**A : sarcelle**, sur des neutres froids, avec un accent ambre.

| Rôle | Clair | Sombre |
|---|---|---|
| Marque (`primary`, `ring`) | `oklch(0.5 0.085 200)` `#007176` | `oklch(0.77 0.115 195)` `#42cbcb` |
| Fond de survol (`accent`) | `oklch(0.96 0.02 200)` | `oklch(0.3 0.04 200)` |
| Fond | `oklch(1 0 0)` | `oklch(0.16 0.008 250)` |
| Texte | `oklch(0.16 0.01 250)` | `oklch(0.967 0.004 250)` |
| Texte discret | `oklch(0.5 0.012 250)` | `oklch(0.74 0.01 250)` |
| Contour des champs | `oklch(0.63 0.01 250)` (3,5:1) | `oklch(0.55 0.01 250)` (4:1) |
| Accent ambre (`highlight`) | `oklch(0.8 0.15 75)` `#f5ae39` | idem |
| Erreur, succès, avertissement, information | `oklch(0.55 0.2 25)`, `oklch(0.52 0.13 160)`, `oklch(0.55 0.13 70)`, `oklch(0.52 0.14 250)` | `oklch(0.74 0.18 25)`, `oklch(0.74 0.11 160)`, `oklch(0.77 0.11 70)`, `oklch(0.74 0.12 250)` |

### Règles d'usage

- **La marque est rare** : bouton principal d'un écran, liens, « J'aime » actif, progression du lecteur, focus. Le reste est neutre.
- **L'ambre ne porte jamais de texte** (1,9:1 sur blanc) : badges, points de nouveauté, avec un texte foncé dessus.
- **Un état n'est jamais signalé par la seule couleur** : icône et texte. Le succès (vert) et la marque (sarcelle) sont voisins ; l'icône fait la différence.
- **Les contours des champs** atteignent 3:1 (WCAG 1.4.11), plus foncés que la base Spartan (1,3:1).
- **Jetons seulement** : `styles.css` définit les valeurs ; les composants utilisent les rôles (`bg-primary`, `text-muted-foreground`, `bg-success`…).
- **Vérifié par la CI** : `npm run theme:check` calcule chaque paire texte et fond, en clair et en sombre, et échoue sous le seuil.

## Conséquences

* Bon : une identité qu'aucune grande plateforme musicale n'occupe, sans confusion avec LinkedIn.
* Bon : tous les textes au-dessus de 4,5:1, contrôlés automatiquement.
* Mauvais : des contours de champ plus marqués que la base Spartan.
* Mauvais : un vert de succès proche de la marque, à toujours accompagner d'une icône.

## Déclencheurs de révision

- **Le logo** : s'il impose une autre teinte, ajuster la marque ; les jetons rendent le changement local.
- **APCA devient une norme** : vérifier les contrastes avec lui, surtout en thème sombre.
- **Un sélecteur de thème** : relire le thème sombre sur les écrans réels.

## Mise à jour du 30 novembre 2026 : couleur du logo

Le logo (symbole « Li », généré avec Recraft d'après le prompt « question-réponse », puis nettoyé) est dessiné dans un **sarcelle profond**, plus foncé que la marque. Il est gardé tel quel, **réservé au logo** : jeton `--logo`, `oklch(0.318 0.052 207)` (`#053a40`, au plus près du `#073840` d'origine), 12,7:1 sur blanc ; en thème sombre, le sarcelle clair de la marque (`#42cbcb`). La note du i reste l'ambre `--highlight`. Les boutons, liens et états gardent le sarcelle `#007176`.

## Mise à jour du 30 novembre 2026 : le logo prend la couleur de marque

Le sarcelle profond réservé au logo est abandonné : le symbole prend la **couleur de marque** `#007176` (5,76:1 sur blanc), comme les boutons et les liens, pour une seule couleur d'identité. Le jeton `--logo` est gardé et vaut `var(--primary)` en clair comme en sombre (en sombre, le sarcelle clair `#42cbcb`, inchangé) : les composants n'ont pas à changer si le logo reprend un jour une teinte à lui. Les fichiers d'icône (`favicon.svg`, `favicon.ico`, `brand/listenin-symbol.svg`, icônes PNG du manifeste et d'Apple) sont régénérés dans cette couleur ; la note du i reste l'ambre `--highlight`.

Le favicon garde aussi `#007176` dans un onglet sombre (plus de variante claire) : la marque reste la même partout, et le symbole, épais, reste lisible sur un onglet foncé.
