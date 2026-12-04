# Documentation de ListenIn

La documentation suit le cadre [Diátaxis](https://diataxis.fr/) : quatre types de documents, chacun pour un besoin. On ne les mélange pas : un tutoriel n'explique pas les choix, une référence ne raconte pas d'histoire.

| | Pour qui, quand | Documents |
|---|---|---|
| **Tutoriel** (apprendre) | Première prise en main, en suivant pas à pas | [Démarrer avec ListenIn](guides/demarrer.md) |
| **Guides pratiques** (faire) | On sait ce qu'on veut faire, on veut les étapes | [Données de démonstration](guides/donnees-de-demo.md) · [Ajouter une route d'API](guides/ajouter-une-route.md) · [Publier une version](guides/publier-une-version.md) · [Vidéo de démonstration](guides/video-de-demonstration.md) |
| **Référence** (consulter) | On cherche un fait précis | [User stories](USER-STORIES.md) · [Contrat de l'API](../backend/openapi.yaml) · [Matrice d'autorisation](AUTHORIZATION.md) · [Domaine et invariants](DOMAIN.md) · [Exigences de qualité](QUALITY.md) · [Registre d'interface](INTERFACE.md) · [Déploiement](DEPLOYMENT.md) |
| **Explication** (comprendre) | On veut savoir pourquoi | [Produit](PRODUCT.md) · [Architecture](ARCHITECTURE.md) · [Décisions d'architecture (ADR)](adr/) · [Méthodologie](METHODOLOGIE.md) · [Rapport d'avancement](../REPORT.md) |

Hors de ce dossier : [CONTRIBUTING.md](../CONTRIBUTING.md) (méthode de travail), [SECURITY.md](../SECURITY.md) (signaler une faille), [CHANGELOG.md](../CHANGELOG.md) (versions).

## Règles de la documentation

- **Elle vit avec le code** : une pull request qui change un comportement met à jour la documentation concernée (contrat, autorisation, invariants, interface) dans le même temps.
- **Elle est vérifiée par la CI** : syntaxe Markdown (markdownlint) et liens relatifs (lychee) à chaque pull request.
- **Une décision importante a son ADR** : contexte, options, critères pondérés, décision, conséquences ([modèle](adr/README.md)).
- **En français**, phrases courtes ; les termes techniques restent en anglais quand c'est l'usage (pull request, commit).
- **Aucune donnée personnelle réelle** dans les exemples et les captures : on utilise le jeu de démonstration.
