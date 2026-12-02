# Infrastructure GCP de ChatISEN

La cible sert `ia-pple.isen.fedyna.fr` depuis le 27 novembre 2026, dans `europe-west4`, aux Pays-Bas. L’entrée publique a repris l’adresse régionale réservée à l’ancienne démo, sans changement du DNS de l’école. La [planche du 25 novembre](svg/25-demo-globale.svg) reste une archive. Le [relevé](../etudes/recette-cible.md) borne les résultats observés en ligne.

## Implantation

| Ressource | Réseau et emplacement | Services |
|---|---|---|
| Load balancer applicatif externe régional | IPv4 Standard réservée, TCP 443 et redirection HTTP 80. Proxys dans `10.40.50.0/24`. | Certificat public Let’s Encrypt posé par l’équipe. HTTPS 8443 vers les deux backends, sondes `/healthz-edge`. |
| APP-A et APP-B | MIG régional `chatisen-app`, zones a et b. Deux `e2-small`, Debian 13, 15 Go pd-balanced, sans IP publique, sous-réseau `app` `10.40.10.0/24`. | Compose lance Nginx, API Fastify :3000 sur le réseau Docker, Cloud SQL Auth Proxy et node-exporter. Nginx sert React, `/sw.js` et `/architecture/`. L’API expose ses métriques sur :9091. |
| coturn | `e2-small`, zone a, 15 Go pd-balanced, IPv4 réservée, sous-réseau `media` `10.40.20.0/24`. | STUN/TURN et métriques :9641, certificat ACME sur le nom `sslip.io`, node-exporter :9100. |
| Deux SFU LiveKit | Deux `e2-highcpu-2`, zones a et b, 15 Go pd-balanced chacun, IPv4 publique chacun dans `media`. | LiveKit, média public et signalisation privée, métriques :6789, node-exporter :9100. |
| Supervision | `e2-medium`, zone a, Debian 13, 20 Go pd-balanced, `10.40.30.2` dans `ops` `10.40.30.0/24`, sans IP publique. | Prometheus :9090, Grafana :3000 par IAP, node-exporter local, relais du défi ACME du site sur :8080. |
| Cloud SQL PostgreSQL 17 | Enterprise `db-custom-1-3840`, HA régionale, SSD 10 Go extensible. IP privée, accès privé aux services `10.40.32.0/20`. | TLS obligatoire. L’API passe par le proxy avec `chatisen_api`. Sauvegardes et PITR en multi-région `eu`. |
| Memorystore Redis 7.2 | Standard HA, 1 Go, même accès privé aux services, TLS et AUTH. | Coordination des deux SFU. Une salle est hébergée sur un seul SFU à la fois. |
| Cloud Storage | Bucket privé régional. | URL signées en HTTPS pour envoi et lecture, maximum 25 Mio. Le cycle de vie arrête les envois multiparties incomplets après un jour. L’API contrôle et nettoie les objets selon le §7 du dossier. |
| Cloud Logging et Cloud Monitoring | Bucket de journaux `chatisen-cible` en `europe-west4`, rétention 30 jours. | Ops Agent sur les six VM. Filtres Terraform de routage des journaux. Contrôle public TLS de `/healthz-edge` toutes les 60 s par Cloud Monitoring. |
| Livraison et configuration | GitHub Actions, Artifact Registry, Secret Manager, Cloud Run Job régional. | Images `api` et `edge` par digest, migration avec rôle distinct, secrets distribués selon IAM. |
| Sorties réseau | Cloud Router, Cloud NAT et accès privé Google sur les trois sous-réseaux de VM. | Sorties des VM sans IP publique, dont Web Push en HTTPS. |

[Terraform réseau et pare-feu](../../infra/gcp/firewall.tf) · [VM et conteneurs](../../infra/gcp/vm/) · [Services de données](../../infra/gcp/data.tf)

Le filtre de journaux du load balancer couvre `chatisen-http`, `chatisen-https`, `chatisen-public-http` et `chatisen-public-https`. [Filtres Terraform](../../infra/gcp/monitoring.tf)

## Flux et règles

- **Entrée T01 à T06, FW1.** Le DNS de l’école désigne l’IPv4 régionale. Le LB redirige le TCP 80, termine HTTPS/WSS sur 443 et rétablit TLS vers Nginx 8443. FW1 autorise le sous-réseau des proxys et les deux plages de sondes GCP. Nginx valide la session avec Fastify, sur Docker, et traite les requêtes REST et WebSocket.
- **Média T10 à T13, FW4 à FW6.** coturn est accessible en UDP 3478, TCP 5349 et UDP 49160–49200 pour le relais. TCP 80 permet la preuve ACME de coturn. Pour LiveKit, UDP 7882 et TCP 7881 portent le média. Les VM app seules peuvent joindre le TCP 7880. Nginx relaie les deux chemins RTC. Memorystore coordonne les nœuds.
- **Exploitation T16 et T17, FW2 et FW3.** Le tunnel IAP autorise SSH 22 avec OS Login et Grafana 3000 sur la VM de supervision. Prometheus collecte les VM app et média toutes les 15 s via TCP 9091, 9100, 9641 et 6789. Le défi ACME du domaine web utilise le TCP 8080 de `app` vers `ops`, via une règle distincte.
- **Console T23 à T26, FW7.** Le rôle global `admin` accède à `/administration`. L’API interroge Prometheus sur TCP 9090 depuis le tag `app` vers `ops`. Elle lit les certificats publics et exploite les API Compute et Cloud SQL Admin avec l’identité de la VM. Un rôle IAM conditionnel limite les redémarrages aux six VM prévues et un second autorise la lecture des sauvegardes de l’instance SQL cible.

[Matrice FW1 à FW7 et flux T01 à T26](dossier-architecture.md#pare-feu-de-la-cible)

## Livraison et reprise

La configuration versionnée de `main` exige une pull request et deux contrôles CI réussis avant la fusion. La revue par un tiers reste facultative, car l’équipe fusionne ses propres pull requests. L’approbation humaine intervient dans l’environnement de livraison `cible`. [Protection de main](../../infra/github/README.md)

1. Une CI verte sur le SHA exact de `main` autorise la publication via `cible-images` et `sa-images`. Le job `cible` attend l’approbation et utilise `sa-deploy`. Les deux identités sont fédérées par OIDC.
2. Le Cloud Run Job applique les migrations en TLS `verify-ca` sur l’IP privée de Cloud SQL, avant tout redémarrage. Le code de deux versions peut cohabiter. Toute migration doit rester additive et rétrocompatible.
3. Le script pose les nouveaux digests du groupe dans `all-instances-config`. Il redémarre APP-A, contrôle son démarrage, ses digests actifs et sa santé dans le MIG et le LB, puis attend 90 s de contrôles stables avec le point public disponible. Il procède de même pour APP-B. Le retour aux digests précédents conserve les migrations. Terraform garde la responsabilité du modèle d’instance.
4. La première livraison approuvée a duré 9 minutes et comporté une coupure d’environ 45 s. Les deux digests et le rôle SQL restreint ont été vérifiés. Après correction de l’attente du LB, la livraison suivante n’a montré aucun échec à la surveillance externe ni aucune réponse 5xx. Le retour arrière, la recherche de journaux dans le bucket régional et les parcours complets de la console restent à vérifier en cible.
5. La restauration PITR isolée a donné 14 contrôles de contenu identiques. RPO, RTO et remplacement de la supervision restent à mesurer. Le renouvellement du certificat du LB est manuel. Quand un membre du MIG change de nom, actualiser le périmètre IAM de la console après vérification de l’inventaire.

[Script de livraison](../../infra/gcp/cd/deploy.sh) · [Procédures GCP de livraison, de reprise et de console](../../infra/gcp/README.md)

## Coût et résidence

Chiffrer séparément les six VM et leurs disques, Cloud SQL HA et les sauvegardes, Redis, le load balancer, les IPv4, Cloud NAT, Cloud Storage, le registre, les entrées et la rétention des journaux, puis les sorties réseau. Ventiler le trafic applicatif, TURN et SFU. Le relevé ne mesure pas de coût ni de capacité. Documenter aussi les traitements du DNS, de GitHub et des fournisseurs Web Push.

## Reproduire sur un environnement isolé

Préparer un projet de test avec les quotas et permissions décrits dans le runbook. Employer des comptes synthétiques. Suivre le plan Terraform, les procédures de livraison et de reprise, et les critères du dossier. Tester une migration et un retour aux images précédentes, le retrait d’un backend et d’un SFU, puis restaurer un clone avant de mesurer la reprise. [Runbook](../../infra/gcp/README.md) · [Travaux d’investigation](dossier-architecture.md#13-travail-dinvestigation)
