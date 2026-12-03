# Études ChatISEN

Exécuter depuis la racine du dépôt. Conserver les sorties brutes et les manifestes dans un répertoire privé hors du dépôt. Les gabarits [charge et ressources](charge-ressources.md), [sécurité](securite.md) et [qualité, données et IA](qualite-donnees-ia.md) sont à renseigner après les essais. Les zones à mesurer portent la mention « non mesuré ».

| Investigation | Ancrage dans le dossier d’architecture |
|---|---|
| Charge REST et WSS | §4, §5, §8, §13 · T02, T03, T05–T09 · FW1 |
| Charge SFU et dimensionnement | §8, §11, §13 · T09, T12, T13, T16, T17 · FW2–FW6 |
| Audit des dépendances, des configurations et de l’entrée web | §4, §8, §12, §13 · T02, T03, T05, T06 · FW1 pour le parcours ZAP. Les audits du dépôt n’exercent aucun flux de l’application. |
| Qualité en direct et sous TURN | §6, §8, §13 · T10–T12 · FW1 pour la signalisation, FW4 et FW5 pour le relais |
| Export, analyse et preuve de concept IA | §3, §7, §13 · T09 pour le stockage des fenêtres de qualité. Analyse et IA hors ligne. |

La section 13 réserve les essais de charge et de sécurité au banc isolé. Utiliser le monolithe Fastify, son client React et la passerelle de la cible avec les contrats v1. Les chemins historiques de la démo sont répertoriés dans les contrats. [Dossier d’architecture](../architecture/dossier-architecture.md#13-travail-dinvestigation) · [OpenAPI](../architecture/api/openapi.yaml) · [AsyncAPI](../architecture/api/asyncapi.yaml)

## Charge REST et WebSocket

Prérequis du banc. L’origine HTTPS est accessible depuis Docker avec un certificat de confiance. L’application accepte cet en-tête `Origin`. Choisir un répertoire de travail privé hors dépôt.

```sh
umask 077
RUN_DIR=$(mktemp -d)
export BASE_URL=https://banc.example.test
docker run --rm --user "$(id -u):$(id -g)" \
  -e BASE_URL -e LOAD_STAGES -e REST_P95_MS -e DELIVERY_P95_MS -e ERROR_RATE \
  --mount "type=bind,src=$PWD/tests/load,dst=/scripts,readonly" \
  --mount "type=bind,src=$RUN_DIR,dst=/out" \
  grafana/k6 run --out json=/out/k6.jsonl /scripts/chatisen.js
node tests/load/synthese.mjs "$RUN_DIR/k6.jsonl" > "$RUN_DIR/charge.md"
```

- `LOAD_STAGES` se règle en couples `VU:secondes`. Les valeurs par défaut sont `1:45,2:45,3:45`, avec 20 s entre paliers pour finir les itérations en cours. Seuils par palier par défaut, strictement moins de 500 ms de p95 REST, de 1 000 ms de p95 de livraison et de 1 % d’erreurs par catégorie. Conserver le code de sortie k6. Un seuil franchi fait échouer la commande même si le JSON a été écrit.
- La préparation inscrit deux comptes `e2e_` et ouvre leur conversation privée. Les inscriptions ouvrent déjà leurs sessions. Il n’y a aucune authentification répétée pendant les paliers et aucune relance sur 429. Si la passerelle limite la préparation, attendre une minute avant une nouvelle exécution. Chaque exécution révoque les sessions à la fin dans la mesure où le serveur répond. Les comptes, la conversation et ses messages de banc restent dans la base du banc.
- Un VU lit le dernier message, ouvre une socket du destinataire, s’abonne, écrit un message REST avec un UUID unique et attend son événement `message.created`. La socket reste ouverte 12 s. La latence de livraison part du début du POST et se termine quand k6 traite l’événement. Le client du test traite les événements après le retour de son POST synchrone. La mesure inclut donc cette attente si le serveur livre avant la réponse REST.
- Le p95 REST regroupe historique et envoi ayant reçu une réponse HTTP. Le taux REST couvre toutes les tentatives REST pendant les paliers. Le taux WSS compte les ouvertures tentées avec échec d’admission, d’abonnement ou fermeture prématurée. Tout parcours sans événement attendu compte comme échec de livraison, y compris si une étape antérieure l’a bloqué. Le p95 de livraison porte sur les événements effectivement reçus. Les horodatages des points servent à recouper les compteurs infra. Vérifier la complétude des étapes après un arrêt ou un incident.

### SFU LiveKit

Utiliser les identifiants LiveKit du banc fournis à l’exécution et l’URL WSS de signalisation derrière Nginx. Fixer une salle dédiée à chaque essai. La commande génère un éditeur vidéo et trois abonnés pour charger le SFU à quatre participants. La recette d’admission de ChatISEN passe, elle, par les jetons du module `calls`.

```sh
SFU_URL=wss://banc.example.test/livekit/
lk load-test --url "$SFU_URL" --api-key "$LIVEKIT_API_KEY" \
  --api-secret "$LIVEKIT_API_SECRET" --room "e2e_sfu_$(date -u +%Y%m%dT%H%M%SZ)" \
  --video-publishers 1 --subscribers 3 --duration 45s
```

Relever la version de `lk`, la durée, les pistes reçues et les erreurs. Vérifier les chemins média UDP 7882 et secours TCP 7881 selon FW6.

## Rampe jusqu'à la rupture (production)

La rampe augmente les écritures REST et les abonnements WSS pour mesurer où les VM applicatives ou PostgreSQL commencent à saturer. Elle répartit les envois entre `2 × PAIRS` comptes synthétiques `e2e_`, avec une conversation privée par paire et inversion des rôles à chaque itération. Les SFU sont hors périmètre.

Cet essai déroge au §13 qui réserve les essais de charge au banc isolé. Convenir d’une fenêtre, effectuer une sauvegarde SQL préalable, suivre le service pendant l’essai et masquer ensuite les comptes `e2e_` créés. Le script tente de révoquer leurs sessions en fin de test et en cas d’échec de la préparation. Les conversations et messages restent en base. [Dossier d’architecture](../architecture/dossier-architecture.md#13-travail-dinvestigation)

Depuis la racine, avec Docker, Node.js, `curl` et un certificat HTTPS de confiance, lancer pendant la fenêtre convenue.

```sh
BASE_URL=https://ia-pple.isen.fedyna.fr CONFIRMATION=oui-casser-la-prod \
  bash tests/load/rampe-prod.sh
```

- `--dry-run` affiche la commande après les contrôles locaux. Le lancement réel exige HTTP 200 sur `/healthz`. `CHARGE_AUTORISEE_AUTRE_CIBLE=1` autorise une autre origine HTTPS. Sous macOS, `caffeinate` accompagne Docker. `K6_IMAGE` vaut `grafana/k6:latest` par défaut. Fixer un tag ou un digest pour reproduire une campagne.
- `PAIRS=20` par défaut (maximum 150), `LOAD_STAGES=20:60,50:60,100:60` en couples VU:secondes (minimum 20 s), `MSGS_PER_VU=6` et `MSG_GAP_MS=2000` (minimum 250 ms). Après les dix premières inscriptions, le débit est limité à 18/minute. Sur 429, la reprise attend 65 s, dans la limite de trois tentatives par compte. À 150 paires, les pauses d’inscription seules prennent environ 16 minutes.
- En ligne de commande, `ABORT_ON_THRESHOLDS=1` par défaut. Après le délai d’évaluation k6 de 20 s depuis le lancement, k6 arrête l’essai si le taux d’erreurs REST, WSS ou de livraison dépasse `ERROR_ABORT=0.05`, si le p95 livraison dépasse `DELIVERY_ABORT_MS=5000` ou si le p95 REST dépasse `REST_ABORT_MS=5000`. Ces seuils natifs s’évaluent sur le cumul du test. `ABORT_ON_THRESHOLDS=0` les désactive. Les seuils de bilan k6 par palier sont strictement inférieurs à 500 ms REST, 1 000 ms de livraison et 1 % d’erreurs par catégorie. Ils influent sur le code de sortie sans interrompre l’essai.
- Le panneau lance k6 avec `ABORT_ON_THRESHOLDS=0`. Il écarte les `warmupSeconds` premières secondes de chaque palier (10 s par défaut) du verdict et de l’arrêt d’urgence. Chaque seconde, il compare les p95 REST et livraison et les trois taux d’erreurs à leurs seuils sur une fenêtre complète de `abortWindowSeconds` secondes (15 s par défaut). Une métrique peut déclencher l’arrêt dès qu’elle dépasse son seuil sur une fenêtre et atteint `abortMinSamples` échantillons (100 par défaut). Pour le verdict, une métrique sous ce minimum après l’échauffement rend le palier « indéterminé ». Les courbes conservent les mesures d’échauffement. Le résumé archive les réglages et le motif d’arrêt. Le coupe-circuit `/healthz` fonctionne indépendamment. [Réglages du panneau](../../tests/load/panel/README.md#réglages-dun-run)
- Les sorties sont privées hors dépôt. `RUN_DIR` permet de choisir le répertoire. S’il existe, il doit être privé (`700`) et dépourvu de sorties précédentes. `fenetre.txt` donne les heures UTC du lancement et de la fin de k6 avec son code de sortie. `charge.md` donne les mesures par palier à recouper avec les métriques applicatives et SQL. La trace `k6.jsonl.gz` est compressée par k6. Sans `gzip` local pour la lecture, le script conserve un JSON brut plus volumineux. Lire `rate_limited_total` dans la sortie k6 ou dans la trace, par palier. Il compte les 429 à l’envoi, qui restent inclus dans les erreurs REST. [Sortie JSON de k6](https://grafana.com/docs/k6/latest/results-output/real-time/json/)
- Le p95 de livraison porte sur les événements reçus. Il inclut l’attente du POST synchrone avant le traitement de l’événement. Les envois sans événement et les itérations bloquées avant la fin de leurs envois alimentent le taux d’échec. Après un arrêt, vérifier la complétude du dernier palier. Un générateur unique sur une ligne internet domestique peut plafonner avant le serveur. Les comptes synthétiques, la conversation unique par paire et les compteurs d’envoi par réplica limitent la représentativité de la mesure. L’arrêt automatique peut intervenir après une dégradation visible par les vrais utilisateurs.

## Sécurité

```sh
ZAP_BENCH_URL=https://banc.example.test bash tests/security/bench/run.sh "$RUN_DIR/securite"
```

`RUN_DIR` doit exister et la sous-sortie `securite` doit être nouvelle. Le script lance `pnpm audit`, Trivy avec `aquasec/trivy` et ZAP baseline avec `ghcr.io/zaproxy/zaproxy:stable`. Les deux audits locaux lisent l’arbre suivi de `HEAD`. Associer la révision du banc à celle des audits et consigner la date, les versions ou digests d’image et la date de la base Trivy. `TRIVY_IMAGE` et `ZAP_IMAGE` permettent de reprendre les mêmes images. ZAP parcourt le banc sans session et effectue des vérifications passives. Les rapports JSON, HTML et journaux restent privés. Lire `statuts.tsv` puis les sorties par outil pour distinguer constat, avertissement et erreur d’exécution.

Pour les contrôles d’accès authentifiés, utiliser la suite existante avec dépendances installées et `DATABASE_URL` de la base de tests. [Tests d’intégration et de sécurité](../../tests/)

```sh
node --import tsx --test --test-concurrency=1 \
  tests/integration/groups/access-matrix.test.ts \
  tests/integration/messaging/websocket.test.ts \
  tests/security/fastify-realtime.test.ts
```

## Qualité et qualification des fenêtres

1. Sur un banc Linux dédié, préparer un espace réseau nommé avec une interface dont le trafic du navigateur emprunte effectivement la sortie, et avec DNS et routage vers le banc. Lancer le navigateur dans cet espace avec un profil dédié et le compte de test. Faire appeler deux comptes de banc sur la cible. Prévoir deux réseaux pour la recette, en gardant les sources audio et vidéo et la durée d’appel comparables.
2. Pour chaque scénario, observer un appel en direct puis un autre en ouvrant la page avec `?relay=1` chez les deux participants avant de composer. Contrôler le candidat ICE effectivement choisi dans les statistiques de connexion ou l’export. Le chemin direct peut être `host`, `srflx` ou `prflx`, et le chemin relais porte `relay`.
3. Faire une référence sans qdisc ajouté. Répéter avec les profils `latence`, `perte`, `debit` et `mixte`, un seul changement à la fois. Consigner côté opérateur l’état netem, l’UUID d’appel et les heures UTC des phases. Le script touche uniquement la file de sortie de l’interface désignée. Pour un effet dans les deux sens, appliquer le profil à la sortie de chaque extrémité du chemin de banc. Les valeurs des profils sont des consignes de configuration.
4. Comparer à scénarios identiques, en utilisant le candidat observé et des appels indépendants. Vérifier réception audio et vidéo et évolution de l’indicateur. Consigner également les appels qui échouent avant d’émettre des fenêtres, ainsi que les minutes sans télémétrie. Un export vide reste « non mesuré ».

```sh
# NETNS et IFACE désignent l’espace et l’interface du banc Linux.
sudo ip netns exec "$NETNS" bash tests/load/netem.sh "$IFACE" add latence
sudo ip netns exec "$NETNS" bash tests/load/netem.sh "$IFACE" status
# Après chaque essai, y compris en cas d’arrêt anticipé.
sudo ip netns exec "$NETNS" bash tests/load/netem.sh "$IFACE" clear
sudo ip netns exec "$NETNS" bash tests/load/netem.sh "$IFACE" status
```

`add` prend un handle propre et échoue s’il ne peut l’ajouter sans remplacement. Tout usage sur une VM de production est interdit.

## Export et analyses Python

Créer le manifeste privé `appels.csv` avec l’en-tête ci-dessous. Utiliser les UUID des appels de banc sélectionnés, une ligne par intervalle UTC semi-ouvert `[début, fin[`, et des scénarios stables sans identifiant humain, par exemple `video_reference` et `video_latence`. Les intervalles d’un même appel peuvent se suivre. Attribuer `label=0` à une fenêtre de contrôle et `label=1` à une dégradation provoquée, à partir du journal des interventions, indépendamment des métriques et du modèle. Laisser vide les fenêtres d’état inconnu ou exclure les transitions du manifeste. Les compteurs couvrent environ les cinq secondes précédant `captured_at`. Garder une marge autour des changements pour éviter de labelliser une fenêtre à cheval sur deux états.

```csv
call_id,scenario,start_utc,end_utc,label
```

Configurer la connexion libpq du banc avec un rôle de lecture ayant `USAGE` sur `quality` et `SELECT` sur `quality.samples`. Utiliser un proxy privé existant si nécessaire. Le script exige un sel secret aléatoire de 32 octets en hexadécimal, fourni à l’exécution. Un même sel relie les fenêtres d’un même appel dans une campagne.

```sh
QUALITY_HMAC_SALT="$(openssl rand -hex 32)" \
  python3 -B analysis/export_quality.py "$RUN_DIR/appels.csv" > "$RUN_DIR/qualite.csv"
python3 -B analysis/study.py "$RUN_DIR/qualite.csv" --svg "$RUN_DIR/qualite.svg" > "$RUN_DIR/etude.json"
python3 -B analysis/anomaly.py "$RUN_DIR/qualite.csv" > "$RUN_DIR/ia.json"
```

Le format et les limites d’interprétation figurent dans le [gabarit de rapport données](qualite-donnees-ia.md). Pour un essai du pipeline hors ligne avec des données explicitement synthétiques, utiliser les commandes suivantes dans un répertoire de travail privé.

```sh
python3 -B analysis/generate_synthetic.py > "$RUN_DIR/synthetique.csv"
python3 -B analysis/study.py "$RUN_DIR/synthetique.csv" --svg "$RUN_DIR/synthetique.svg" > "$RUN_DIR/etude-synthetique.json"
python3 -B analysis/anomaly.py "$RUN_DIR/synthetique.csv" > "$RUN_DIR/ia-synthetique.json"
```

## Vérifications hors ligne

```sh
node --test tests/load/*.test.mjs
python3 -B -m unittest discover -s analysis -v
bash -n tests/load/netem.sh
bash -n tests/load/rampe-prod.sh
bash -n tests/security/bench/run.sh
node scripts/check-boundaries.mjs
COREPACK_ENABLE_NETWORK=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm typecheck
```

Le typecheck suppose la présence des dépendances du projet et de `pnpm` dans le PATH. Les tests unitaires des études utilisent la bibliothèque standard.
