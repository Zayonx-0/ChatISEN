# ChatISEN

ChatISEN est un projet académique de messagerie et d’appels audio et vidéo. La cible est en service sur Google Cloud depuis le 27 novembre 2026. Deux VM applicatives servent React et Fastify avec PostgreSQL 17 en haute disponibilité. Les appels à deux utilisent WebRTC avec coturn en relais. Deux serveurs LiveKit assurent les conférences. La démo à une VM et données JSON est archivée sur `standalone` et son application est arrêtée. [Site du jury](https://ia-pple.isen.fedyna.fr/) · [Inventaire de la cible](docs/architecture/infrastructure-gcp.md)

## Documentation du jury

- Le [rapport technique](docs/report/rapport-technique.md) décrit le service au 2 décembre 2026, son exploitation et les limites des vérifications.
- Le [relevé des vérifications en ligne](docs/etudes/recette-cible.md) donne les résultats par date et la portée de chaque essai. Le [journal des preuves](docs/report/journal-des-preuves.md) conserve les observations sur la cible et l’historique de la démo et de R01.
- Le [dossier d’architecture](docs/architecture/dossier-architecture.md) décrit les choix, les composants et les écarts. Les vues sont accessibles dans le [lecteur public](https://ia-pple.isen.fedyna.fr/architecture/) et le [lecteur local](docs/architecture/index.html#05-architecture-globale).
- Les [études](docs/etudes/README.md) décrivent les protocoles d’investigation et les mesures qui restent à faire.

## Démarrage local

Depuis la racine du dépôt, ces commandes démarrent le profil historique Node et JSON sur `http://localhost:3000`.

```sh
make doctor
PORT=3000 make dev
```

Créer deux comptes de test dans deux fenêtres privées, rechercher l’autre contact et lui envoyer un message. Pour un appel direct, autoriser le microphone et la caméra dans les deux fenêtres. « Activer les notifications » permet de demander l’autorisation du navigateur. Les données restent dans `data/chatisen.json`. Ce profil local utilise WebRTC pair-à-pair sans relais coturn ni conférence LiveKit.

Le banc local Docker Compose réunit React, Fastify, PostgreSQL, LiveKit, Nginx et la supervision. Le [guide d’architecture](docs/architecture/README.md#banc-local) décrit ses prérequis et les contrôles associés. Le [bilan R01](docs/report/r01.md) conserve l’état historique de la réception J1.

```sh
make up
make down
```

## Contrats et données

Les contrats de référence décrivent les ressources [HTTP](docs/architecture/api/openapi.yaml) et les messages [WebSocket](docs/architecture/api/asyncapi.yaml). Le [runner de migrations PostgreSQL](db/migrate.mjs) applique les migrations versionnées. Le [runbook GCP](infra/gcp/README.md) couvre la construction de la cible, la livraison et la reprise.
