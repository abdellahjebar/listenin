# Sécurité

## Signaler une faille

Merci de **ne pas ouvrir de ticket public** : il révélerait la faille avant sa correction.

Signalez-la en privé, depuis l'onglet **Security** du dépôt : [Report a vulnerability](https://github.com/abdellahjebar/listenin/security/advisories/new). Indiquez :

- ce qui est touché (API, application web, image Docker) et la version ;
- comment reproduire le problème ;
- l'effet possible (données exposées, compte usurpé…).

## Ce qui se passe ensuite

ListenIn est un projet étudiant, maintenu par une personne : les délais sont des engagements raisonnables, pas un contrat.

| Étape | Délai visé |
|---|---|
| Accusé de réception | 7 jours |
| Premier diagnostic (confirmée ou non, gravité) | 14 jours |
| Correction d'une faille confirmée haute ou critique | au plus vite, dans une version corrective |

La personne qui a signalé la faille est tenue informée, et citée dans l'avis de sécurité si elle le souhaite.

## Versions suivies

Seule la **dernière version mineure** publiée reçoit des corrections de sécurité (voir les [versions](https://github.com/abdellahjebar/listenin/releases)). Le produit n'est pas encore déployé publiquement.

## Périmètre

- Dans le périmètre : le code de ce dépôt (API, application web), son contrat OpenAPI, ses images Docker et sa configuration.
- Hors périmètre : les dépendances elles-mêmes (à signaler à leurs auteurs ; Dependabot nous alerte de leurs failles connues), les attaques par déni de service volumétrique, l'ingénierie sociale.

## Ce qui est déjà en place

- Détection de secrets avec blocage au push, alertes et mises à jour de sécurité Dependabot, analyse CodeQL à chaque pull request.
- `npm audit` en intégration continue ; actions GitHub figées par empreinte ; permissions minimales des workflows.
- Exigences de sécurité de l'application : [docs/QUALITY.md](docs/QUALITY.md) (SEC-1 à SEC-11) et [docs/AUTHORIZATION.md](docs/AUTHORIZATION.md).
