# Architecture ChatISEN

ChatISEN est en production sur `ia-pple.isen.fedyna.fr` depuis le 27 novembre 2026. React et Nginx, le monolithe Fastify et son proxy Cloud SQL tournent sur deux VM. PostgreSQL est en haute disponibilité. coturn assure le relais et deux SFU LiveKit coordonnés par Memorystore assurent les conférences. La livraison est approuvée et ordonnée par zone. Le Job de migration utilise le rôle propriétaire. Les VM utilisent le rôle limité aux données.

[Lecteur public](https://ia-pple.isen.fedyna.fr/architecture/) · [Lecteur local](index.html) · [Dossier](dossier-architecture.md) · [Inventaire GCP](infrastructure-gcp.md) · [Relevé de recette](../etudes/recette-cible.md)

## Vues

| Vue | Source et portée |
|---|---|
| 1 à 3 · C4 | [Modèle Structurizr](c4.dsl). Contexte, conteneurs et modules en production. |
| 4 · MLD | [Structure SQL](details/04-code.puml) et [génération des colonnes et clés](schema.py) à partir des migrations. |
| 5 · Planche globale | [Production, flux T01 à T26 et couverture du sujet](svg/05-architecture-globale.svg). |
| 6 · Infrastructure | [Implantation et FW1 à FW7](svg/30-infrastructure.svg). |
| 7 · Modules | [Huit modules, façades et imports](svg/31-modules.svg). |
| 8 · MCD | [Entités, associations et cardinalités Merise](svg/32-mcd.svg). |
| 9 · Contrats | [OpenAPI 3.1](api/openapi.yaml) et [AsyncAPI 3.0](api/asyncapi.yaml). |

Le lecteur présente par défaut la planche de production. Les touches `1` à `9` changent de vue, la molette ajuste le zoom et `F` recentre le diagramme. Déplier les détails sous le diagramme pour lire les contrôles et les sources. Les fichiers `index.html`, `lecteur.js` et `svg/` suffisent à la consultation hors ligne. En production, Nginx les sert depuis l’image `edge`. Les liens de sources sont facultatifs pour consulter les vues.

Deux planches historiques restent accessibles avec la vue 5. La [démo du 25 novembre](svg/25-demo-globale.svg), en Node et JSON, est arrêtée. La [proposition microservices V1](svg/26-cible-microservices.svg) est figée, avec les sources dans le tag `archi-microservices-v1`.

## Sources et génération

Les vues Python et les tableaux hors ligne se régénèrent à la racine du dépôt avec Python 3.10+ et PyYAML déjà disponibles.

```sh
PYTHONDONTWRITEBYTECODE=1 python3 docs/architecture/render.py --python-only
```

Le lecteur signale les anciens SVG de Structurizr et PlantUML. Le rendu complet les met à jour et retire cette mention. Il requiert Java, Structurizr CLI et le JAR PlantUML.

```sh
PYTHONDONTWRITEBYTECODE=1 python3 docs/architecture/render.py /chemin/vers/structurizr.sh /chemin/vers/plantuml.jar
```

[workspace.dsl](workspace.dsl) assemble les quatre niveaux principaux. [details/vues.dsl](details/vues.dsl) ajoute les vues de déploiement et les séquences. [details/](details/) contient les détails PlantUML. Le rendu contrôle les identifiants de flux, les routes OpenAPI par rapport à Fastify et l’empreinte de la planche V1. Les tests du MLD et du catalogue se lancent avec `PYTHONDONTWRITEBYTECODE=1 python3 tests/architecture/diagrams_test.py`.

## Banc local

`pnpm dev` lance le profil historique Node/JSON en local. Le [banc Compose](../../infra/compose/docker-compose.yml) exerce React, Fastify, PostgreSQL, LiveKit, Prometheus et Grafana sur une installation distincte. Pour les contrôles statiques, lancer `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm typecheck`, `node scripts/check-boundaries.mjs` et `node --test tests/contract/contract.test.mjs`. Le parcours avec base jetable et le navigateur sont décrits dans la [CI](../../.github/workflows/r01.yml). La reconstruction GCP, les transitions de rôle SQL et les contrôles avant bascule suivent le [runbook](../../infra/gcp/README.md).
