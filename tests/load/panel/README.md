# Stress test ChatISEN

Panneau de pilotage de la rampe k6 et de suivi de ses mesures. Le serveur et le navigateur utilisent les API natives de Node 22 et du Web.

## Installation sur Ubuntu

Depuis le dépôt, sur le serveur et avec le compte qui exécutera le service.

```bash
bash tests/load/panel/install.sh
```

Le compte doit avoir accès à Docker et à une session systemd utilisateur. Le script affiche l’URL Tailscale, installe les fichiers dans `~/chatisen-stress` et crée le jeton d’ingestion avec le mode `600`. Une nouvelle exécution conserve ce jeton et redémarre le service si les fichiers ont changé. Pour suivre le service, utilisez `journalctl --user -u chatisen-stress-panel -f`.

Le panneau utilise HTTP sur l’adresse Tailscale. Réservez l’accès à ce port aux opérateurs autorisés via les ACL Tailscale. Les commandes du panneau reposent sur cet accès réseau et sur les contrôles d’origine de la page. Pour un lancement réel, Docker utilise l’image k6 choisie pour le run et peut la récupérer si elle est absente.

| Variable | Valeur par défaut hors installation |
| --- | --- |
| `PANEL_HOST` | `127.0.0.1` |
| `PANEL_PORT` | `9377` |
| `SCRIPTS_DIR` | Dossier parent du panneau |
| `DATA_DIR` | `./runs`, relatif au dossier courant |
| `TARGET` | `https://ia-pple.isen.fedyna.fr` |
| `ALLOW_OTHER_TARGET` | `1` autorise une autre origine HTTPS |
| `K6_IMAGE` | `grafana/k6:latest` |
| `K6_CPUS` / `K6_MEMORY` | `16` / `16g`, plafonnés aux ressources physiques si les variables sont absentes |
| `INGEST_TOKEN_FILE` | Ingestion désactivée en l’absence du fichier |
| `DEMO` | `1` simule la rampe, la sonde, le conteneur et les mesures GCP |

## Réglages d’un run

- **Charge**. De 5 à 150 paires de comptes (20 par défaut), au plus 64 paliers au format `VU:secondes` (1 à 9 999 VU et 20 à 9 999 secondes par palier), cadence d’au moins 250 ms (2 000 ms par défaut) et messages par VU et par itération (6 par défaut). Les trois préréglages remplissent uniquement le champ des paliers.
- **Générateur k6**. Au moins 0,5 vCPU par pas de 0,5 et au moins 1 Go de RAM par pas de 1 Go (1 Go = 1 024 Mio). `K6_CPUS` et `K6_MEMORY` fournissent les valeurs initiales. `K6_MEMORY` doit représenter un nombre entier de Go, par exemple `8g` ou `8192m`. Une demande au-delà des cœurs ou de la RAM physique est refusée. L’avertissement orange repose sur le nombre de cœurs moins la charge moyenne à 1 minute et sur la RAM disponible. L’image accepte `grafana/k6`, un tag de 1 à 64 caractères (`A–Z`, `a–z`, `0–9`, `_`, `.`, `-`) ou un condensat `@sha256:` suivi de 64 chiffres hexadécimaux minuscules.
- **Seuils et arrêt d’urgence**. Les seuils de verdict sont de 500 ms pour le p95 REST, 1 000 ms pour le p95 livraison et 1 % pour chaque taux d’erreurs REST, WSS et livraison. Un palier franchit son seuil dès l’égalité. Le verdict exclut l’échauffement de chaque palier (10 s par défaut, de 0 à 120 s). Une métrique qui compte moins de 100 échantillons après l’échauffement (réglable de 10 à 10 000) rend le verdict indéterminé. Les courbes et les seuils par palier de k6 gardent les mesures d’échauffement. Un code de sortie k6 de 99 signale un seuil de bilan natif franchi.
- **Fenêtre d’arrêt**. Le panneau désactive les seuils d’arrêt globaux de k6. Chaque seconde, il contrôle les dernières secondes complètes après l’échauffement, sur une fenêtre de 15 s par défaut (de 5 à 120 s). Une fenêtre suffit si la métrique atteint le minimum d’échantillons et dépasse strictement son seuil. Par défaut, les seuils sont de 5 % pour chaque taux d’erreurs et de 5 000 ms pour chacun des deux p95. Les taux s’expriment de 0 à 100 % et les latences en millisecondes positives. Le bandeau indique la mesure, le seuil, la durée de la fenêtre et l’effectif qui ont motivé l’arrêt.
- **Coupe-circuit**. Il reste actif avec un seuil réglable de 1 à 30 échecs consécutifs (3 par défaut) et un intervalle de 1 à 30 secondes (2 par défaut). Un HTTP 200 remet le compteur à zéro. Le déclenchement demande un arrêt Docker avec un délai de 90 secondes.

Le navigateur conserve les derniers réglages localement et le bouton de réinitialisation recharge les valeurs du serveur. Saisissez `oui-casser-la-prod` pour chaque lancement, y compris en démo. Les réglages appliqués sont consultables en lecture seule pendant le run puis dans son historique. Après le redémarrage du panneau, un conteneur existant est affiché comme orphelin et peut être arrêté. Si Docker conserve un conteneur arrêté créé sans retrait automatique, son retrait libère le prochain lancement.

Pour essayer le panneau en boucle locale, ouvrez `http://127.0.0.1:9377/` après avoir lancé cette commande. Avec le préréglage Standard et les réglages par défaut, un pic de livraison apparaît au début de l’échauffement, puis la livraison se dégrade après deux secondes de mesures normales. Le panneau arrête la démo environ 35 secondes après le lancement.

```bash
DEMO=1 DATA_DIR="$(mktemp -d)" node tests/load/panel/server.mjs
```

## Ingestion GCP

Envoyez un `POST /api/ingest` vers l’origine du panneau avec `Content-Type: application/json`, `X-Panel: 1`, `Origin` réglé sur l’URL du panneau sans barre oblique finale et `Authorization: Bearer <jeton>`. Le corps est limité à 16 Kio.

```json
{
  "at": "2026-12-03T12:15:00.000Z",
  "vms": {
    "app-a": {"cpu": 0.63},
    "app-b": {"cpu": 0.59},
    "SFU": {"cpu": 0.21},
    "coturn": {"cpu": 0.08},
    "ops": {"cpu": 0.11}
  },
  "sql": {"cpu": 0.72, "memory": 0.58, "connections": 42}
}
```

`at` accepte aussi un entier Unix en millisecondes. Les horodatages couvrent l’heure écoulée. Les CPU et la mémoire sont des fractions de 0 à 1. Le nombre de connexions est un entier positif ou nul. Le panneau retient la dernière mesure de chaque seconde sur une heure. Le résumé relève le pic de CPU ou de mémoire reçu pendant le run. Le nombre de connexions est affiché à part, car son plafond dépend de la configuration Cloud SQL.

## Historique et mesures

Les résumés JSON et les fenêtres UTC sont écrits sous `DATA_DIR/<horodatage UTC>/`, avec la trace brute compressée lorsqu’elle existe. Les compteurs et taux utilisent tous les points reçus. Les percentiles des courbes utilisent un réservoir borné à 1 024 points par seconde et par métrique, et ceux du tableau à 8 192 points par métrique et par palier. Le calcul d’arrêt utilise tous les points de sa fenêtre. La fenêtre glissante de cinq secondes s’applique aux latences des courbes. Le tableau affiche la durée prévue et calcule les messages par seconde sur la durée observée, plafonnée à la durée prévue.

L’API expose `/api/state`, le flux `/api/stream` et les résumés sous `/api/runs`. L’objet `host` de l’état contient `cores`, `totalMemoryBytes`, `availableMemoryBytes` (Linux `MemAvailable`, avec repli sur la mémoire libre de Node) et `loadAverage` (1, 5 et 15 min). L’état fournit aussi `defaults` pour le formulaire. Un client SSE reçoit un instantané à la connexion, puis des événements de statut, de journal et un delta par seconde. Les paramètres effectifs du run figurent dans `run.parameters` et dans le champ `parameters` de `summary.json` et de la liste d’historique.

`POST /api/start` accepte les champs `pairs`, `stages`, `msgGapMs`, `msgsPerVu` et `confirmation` ainsi que `cpus`, `memoryGb`, `image`, `errorAbortPct`, `deliveryAbortMs`, `restAbortMs`, `warmupSeconds`, `abortWindowSeconds`, `abortMinSamples`, `verdictRestMs`, `verdictDeliveryMs`, `verdictErrorPct`, `healthFailures` et `healthIntervalSeconds`. Ces derniers prennent les valeurs de `defaults` lorsqu’ils sont omis. Les POST de lancement et d’arrêt acceptent au plus 8 Kio. Pour les tests, le serveur DEMO écoute sur un port éphémère en boucle locale.

```bash
node --test tests/load/panel/panel.test.mjs
```
