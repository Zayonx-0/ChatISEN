# ChatISEN — Rapport technique final

**ISEN A5 · Projet DevOps 2026–2027 · Responsable du sujet Kevin Fedyna**

**État du service au 3 décembre 2026.** Heures en UTC. Service en ligne : https://ia-pple.isen.fedyna.fr

## Table des matières

- [0. Résumé](#0-résumé)
- [1. Contexte et périmètre retenu](#1-contexte-et-périmètre-retenu)
- [2. Spécification et traçabilité](#2-spécification-et-traçabilité)
- [3. Recherche et comparaison de solutions](#3-recherche-et-comparaison-de-solutions)
- [4. Architecture du service](#4-architecture-du-service)
- [5. Implémentation et intégration](#5-implémentation-et-intégration)
- [6. Infrastructure, déploiement et livraison](#6-infrastructure-déploiement-et-livraison)
- [7. Sécurité et vie privée](#7-sécurité-et-vie-privée)
- [8. Tests et validation](#8-tests-et-validation)
- [9. Performance et optimisation](#9-performance-et-optimisation)
- [10. Supervision et exploitation](#10-supervision-et-exploitation)
- [11. Données et intelligence artificielle](#11-données-et-intelligence-artificielle)
- [12. Coûts et TCO](#12-coûts-et-tco)
- [13. Bilan et perspectives](#13-bilan-et-perspectives)
- [14. Démonstration finale](#14-démonstration-finale)
- [Annexe A. Livrables et travaux d’ingénierie](#annexe-a-livrables-et-travaux-dingénierie)
- [Annexe B. Glossaire](#annexe-b-glossaire)
- [Annexe C. Index des preuves](#annexe-c-index-des-preuves)
- [Annexe D. Vues d’architecture officielles](#annexe-d-vues-darchitecture-officielles)

## 0. Résumé

> **À retenir**
> - ChatISEN est en production depuis le 27 novembre 2026 : messagerie privée et de groupe, historique, appels voix et vidéo, conférences, fichiers.
> - Le socle obligatoire est prouvé en ligne ; plusieurs extensions le sont aussi, d’autres restent partielles.
> - Charge, RPO/RTO et évaluation de l’IA ne sont **pas mesurés** : le rapport le dit à chaque fois.

ChatISEN est une plateforme académique, indépendante des services de l’école. La bascule a repris 13 comptes, 10 conversations et 150 messages de la démonstration précédente.

![Vue d’ensemble de la production : navigateurs, load balancer, deux VM applicatives sur deux zones, coturn, deux SFU LiveKit avec Redis, Cloud SQL HA, Cloud Storage, supervision et chaîne GitHub](figures/fig01-vue-ensemble.png)

*Figure 1 — Vue d’ensemble de la production (europe-west4, deux zones)*

| Brique | Rôle |
|---|---|
| React + Nginx | Client web, passerelle TLS, contrôle de session |
| Fastify (monolithe modulaire) | Huit modules métier, REST et WebSocket |
| PostgreSQL 17 (Cloud SQL HA) | Messages, droits, journal d’événements de reprise |
| WebRTC + coturn | Appels à deux, direct ou relayé |
| LiveKit (2 SFU) + Redis | Conférences de groupe |
| Cloud Storage | Pièces jointes, URL signées |

| Résultat clé | Valeur observée |
|---|---|
| Recette du 30/11 | 16 contrôles d’API sur 16 réussis |
| Livraison d’un message | six connexions WebSocket, sans doublon au renvoi |
| Arrêt d’une VM applicative | 4 échecs sur 295 requêtes, VM recréée en 7 min |
| Restauration PITR sur copie | 14 contrôles de contenu concordants sur 14 |
| Audit des 1er–2/12 | plan Terraform sans changement sur 112 ressources |

Le coût d’infrastructure de la production est de 344 € par mois (tarifs publics du 3/12/2026) ; le TCO sur 36 mois atteint 23 893 € avec une exploitation humaine estimée à 8 h par mois (hypothèse).

Dernière livraison applicative attestée : `4973a3a`. Corrections versionnées après audit : `055233d`.

Sources : [Sujet officiel](../../ChatISEN%20-%20Project%20Briefing.pdf) · [Dossier d’architecture](../architecture/dossier-architecture.md) · [Relevé de recette](../etudes/recette-cible.md) — Preuves : [E31], [E32], [E37], [E38]

## 1. Contexte et périmètre retenu

> **À retenir**
> - Le socle se démontre sur un seul domaine HTTPS, avec deux comptes, l’historique et des appels audio et vidéo.
> - Les extensions retenues suivent une priorité : joignabilité des appels, reprise, qualité, puis fichiers et conférences.
> - Trois environnements coexistent ; chaque résultat est daté et rattaché au sien.

### 1.1 Besoin et utilisateurs

- **Utilisateur** : échange en privé ou en groupe, retrouve son historique, appelle.
- **Membre retiré d’un groupe** : perd l’historique, les nouvelles livraisons, les fichiers et l’admission aux appels.
- **Webmaster** : diagnostique les incidents et agit sur les comptes, sans lire les conversations.

L’audit du 23 novembre a refusé le jalon J1 (souscriptions temps réel non contrôlées, écritures en mémoire). Il a imposé des tests avec base réelle, navigateur et tiers extérieur à la conversation.

### 1.2 Périmètre et environnements

| Environnement | Usage | État |
|---|---|---|
| Démo historique Node + fichier JSON | Première démonstration | Application en ligne arrêtée |
| Banc Compose | Essais isolés : PostgreSQL, Fastify, LiveKit, supervision | Utilisé en CI |
| Production GCP | Service public depuis le 27/11 | En service |

![Couverture du sujet : socle prouvé ; extensions prouvées ou partielles ; investigations partielles ou non réalisées](figures/fig12-couverture.png)

*Figure 2 — Couverture du périmètre du sujet (socle, extensions, investigations)*

Investigations exécutées : contrôles d’accès, arrêt de machines, restauration sur copie, incidents de livraison. Reportées : charge, dimensionnement, réseau dégradé, sécurité sur banc, évaluation de l’IA. Leurs scripts existent et les gabarits indiquent « non mesuré ».

Sources : [Spécification](../specification.md) · [Audit du 23 novembre](audit-livraison.md) · [Banc Compose](../../infra/compose/docker-compose.yml) · [Études](../etudes/README.md) — Preuves : [E04], [E17], [E30], [E31]

## 2. Spécification et traçabilité

> **À retenir**
> - Chaque exigence du sujet renvoie à une réalisation et à une preuve datée ou à un test du dépôt.
> - « À vérifier » signale une limite explicite, pas un oubli.

### 2.1 Socle obligatoire

| Exigence | Réalisation | Preuve et limite |
|---|---|---|
| Comptes et authentification | Identité locale, session opaque révocable | Session reconnue sur les deux VM, révocation effective. E32 |
| Messages privés et de groupe | Direct, groupe avec propriétaire et membres | Lecture refusée à un tiers. E32 |
| Temps réel et historique | Transaction, WebSocket, reprise par séquence | Six sockets en ligne ; historique après redémarrage en CI. E32, E17 |
| Voix à deux | WebRTC direct ou relayé | Audio reçu sur les deux chemins, périphériques simulés. E32 |
| Vidéo à deux | Caméra, piste distante | Vidéo reçue en direct et par coturn ; deux réseaux distincts à vérifier. E32, E37 |
| Déploiement et supervision | Images, migration, livraison par zone, sondes | Livraison approuvée le 28/11 ; 11 cibles Prometheus sur 11. E34, E32 |

### 2.2 Extensions

| Exigence | Réalisation | Preuve et limite |
|---|---|---|
| Conférence | Salle LiveKit, admission individuelle, retrait | Trois participants, sortie d’un membre retiré ; quatre à vérifier. E32, E37 |
| Fichiers | Fichier lié au fil, stockage objet | Transfert à l’identique en ligne. E32 |
| Partage d’écran | Remplacement ou publication de piste | Piste synthétique en test navigateur ; écran réel à vérifier |
| Reprise de connexion | Rattrapage d’événements, renégociation ICE | 20 messages retrouvés au banc ; mobilité réseau à vérifier. E17 |
| Indicateur de qualité | Pertes, gigue, RTT, débit, chemin ICE | Affichage et enregistrement le 27/11 ; réseau bridé non mesuré. E32 |
| Droits avancés | Propriétaire, modérateur, membre, admin global | Matrice des routes en CI ; refus en ligne. E35, E37 |
| Disponibilité, capacité | 2 VM, 2 SFU, SQL régional | VM recréée, salle ouverte sur le second SFU ; gain de capacité non mesuré. E31 |

### 2.3 Contraintes non fonctionnelles

| Contrainte | Disposition | Évaluation |
|---|---|---|
| Performance | Chronométrer requêtes et livraisons | Observation isolée ; percentiles sous charge non mesurés |
| Scalabilité | Réplicas sur état partagé, salles réparties | Distribution vérifiée ; saturation non mesurée. E32 |
| Disponibilité | Autoréparation, livraison par zone, PITR | Pannes et restauration essayées. E31, E34, E35 |
| Sécurité | Autorisation par objet, révocation, TLS | Refus observés sur comptes de test. E32, E38 |
| Maintenabilité | Contrats versionnés, frontières en CI | Tests présents ; effort de modification non mesuré |
| Observabilité | Sondes, séries, journaux structurés | Cibles et règles chargées ; alerte reçue à vérifier. E32, E38 |

Sources : [Test des frontières](../../tests/architecture/boundaries.test.mjs) · [Matrice des routes](../../tests/integration/groups/access-matrix.test.ts) · [Parcours navigateur](../../tests/e2e/cible-calls.spec.ts)

## 3. Recherche et comparaison de solutions

> **À retenir**
> - Un monolithe modulaire garde la cohérence transactionnelle ; le découpage reste possible par module.
> - PostgreSQL sert à la fois de stockage, d’ordre commun et de journal de reprise.
> - Le transport média dépend du nombre de participants : pair à pair à deux, SFU en groupe.

| Question | Retenu | Étudié et écarté | Compromis assumé |
|---|---|---|---|
| Découpage | Monolithe modulaire Fastify | Quatre microservices | Gain du distribué non mesuré |
| Client | React + Vite, fichiers statiques | Preact si le poids devient limitant | — |
| Serveur | Node + Fastify (hooks, validation) | Express, NestJS, Java/Spring | Pas de benchmark comparatif |
| Données | PostgreSQL 17, Cloud SQL HA | MongoDB, Redis Pub/Sub seul | Coût de la HA non chiffré |
| Identité | Session opaque en base | JWT, Keycloak | Lecture en base à chaque requête |
| Passerelle | Nginx `auth_request` | Kong, APISIX | Moins de fonctions, un composant de moins |
| Appel à deux | WebRTC + coturn auto-hébergé | STUN tiers seul, TURN managé | Exploitation du relais à notre charge |
| Conférence | LiveKit (SFU) | mediasoup, Jitsi, maillage | Dépendance à la salle qui reçoit |
| Fichiers | Cloud Storage + métadonnées SQL | Fichiers de 5 Mio en base (ADR initial) | États intermédiaires à nettoyer |
| Exploitation | MIG + Compose, GitHub Actions | GKE | GKE réservé à une évolution |

Points de décision :

- **Cohérence** : un retrait de membre concurrent d’un envoi se règle par verrou dans une seule transaction. Extraire un service obligerait à redéfinir cette cohérence.
- **Révocation** : la session opaque permet une déconnexion effective sur les deux VM dès la révocation en base.
- **Média** : un SFU évite à chaque navigateur d’envoyer sa vidéo à tous les autres. Aucun essai ne chiffre l’économie de bande passante.
- **Chiffrement** : la messagerie texte n’est pas chiffrée de bout en bout ; le serveur applique les droits.

Sources : [ADR 001](../adr/001-choix.md) · [Ancienne cible en microservices](../architecture/svg/26-cible-microservices.svg) · [Passerelle](../../infra/gcp/edge/nginx.conf.template) · [Serveurs ICE](../../apps/api/src/modules/calls/adapters/out/ice.ts) — Preuves : [E01], [E32]

## 4. Architecture du service

> **À retenir**
> - Une requête traverse le load balancer, Nginx puis Fastify ; l’API joint PostgreSQL par le proxy Cloud SQL.
> - Chaque module possède son schéma SQL ; le noyau possède le journal d’événements.
> - API et base sont sur deux zones ; coturn et la supervision restent des points uniques.

### 4.1 Trajet d’une requête

1. Le load balancer régional reçoit HTTPS/WSS sur 443 et rétablit TLS vers Nginx (8443).
2. Nginx sert React, le service worker et le lecteur d’architecture ; il vérifie la session sur les routes protégées.
3. Nginx transmet à Fastify (3000) en HTTP, sur le réseau Docker de la même VM.
4. L’API joint PostgreSQL par le proxy Cloud SQL, avec un rôle limité.

Le lecteur d’architecture regroupe 34 vues ; le 30 novembre, les 36 fichiers servis étaient identiques au dépôt (E36). Les deux vues complètes sont en annexe D.

### 4.2 Données et cohérence

![Extrait du MCD : utilisateur, session, conversation, événement, message, fichier, appel, mesure de qualité et leurs associations](figures/fig09-donnees.png)

*Figure 3 — Extrait du modèle conceptuel de données (cardinalités Merise)*

- Une conversation porte des membres et une suite d’événements numérotés.
- Un message identifie sa conversation, son auteur et la clé de commande du client.
- Les références entre domaines passent par identifiants, interfaces et événements ; l’application assure l’intégrité transverse.

### 4.3 Domaines de panne

| Composant | Implantation | Effet d’une panne |
|---|---|---|
| VM applicatives | 2 VM, zones a et b, MIG | L’autre zone sert ; la VM est recréée |
| Cloud SQL | HA régionale, primaire et secours | Bascule gérée par le service (non essayée sous trafic) |
| SFU LiveKit | 2 VM, zones a et b, Redis | Nouvelle salle sur l’autre SFU ; salle active à vérifier |
| coturn | 1 VM, zone a | Appels qui ont besoin du relais affectés |
| Supervision | 1 VM, zone a | Tableaux locaux indisponibles |
| Région | europe-west4 | Hors tolérance de la topologie |

Sources : [Inventaire GCP](../architecture/infrastructure-gcp.md) · [MCD complet](../architecture/svg/32-mcd.svg) · [Schémas par module](../../db/migrations/004_module_schemas.sql) — Preuves : [E31], [E34], [E36]

## 5. Implémentation et intégration

> **À retenir**
> - Huit modules à façade publique ; la CI refuse les cycles et les accès SQL au schéma d’un autre module.
> - Un message s’écrit en une transaction et se livre par WebSocket ; la reprise relit le journal.
> - Les droits sont revérifiés à chaque usage : socket, fichier, admission, Push.

### 5.1 Modules et contrats

![Modules du monolithe Fastify et dépendances entre façades](figures/fig02-modules.png)

*Figure 4 — Modules du monolithe et dépendances (extrait de la vue 7)*

| Module | Responsabilité |
|---|---|
| `identity` | Comptes, sessions, rôle global, audit |
| `groups` | Conversations, appartenances, rôles |
| `messaging` | Messages, ordre, historique |
| `files` | Pièces jointes et URL signées |
| `calls` | Signalisation et admission |
| `quality` | Mesures de qualité des appels |
| `notifications` | Web Push |
| `operations` | Console du webmaster |

- **OpenAPI 3.1** décrit les ressources HTTP sous `/api/v1` ; **AsyncAPI 3.0** décrit les trames WebSocket.
- La CI rapproche les opérations décrites des routes exposées et valide des exemples.
- Le test des frontières injecte aussi des violations pour vérifier qu’il les détecte.

### 5.2 Messagerie temps réel

![Séquence : envoi par HTTP, transaction PostgreSQL, NOTIFY, lecture du journal et livraison WebSocket, puis reprise avec afterSeq](figures/fig03-message-temps-reel.png)

*Figure 5 — Séquence d’un message temps réel et reprise après coupure*

- **Idempotence** : la même clé client renvoie le message déjà enregistré ; une clé réutilisée avec un autre contenu est refusée.
- **NOTIFY ne fait que réveiller** : chaque réplica relit le journal durable ; une écoute SQL coupée ne perd pas d’événement.
- **Reprise** : le client se réabonne avec `afterSeq` ; si son retard est trop grand, il reçoit `resync_required` et relit par HTTP.
- **Heartbeat** : cadence de 30 s annoncée dans la trame `ready`, échanges `ping` / `pong`.

SSE a été étudié ; la WebSocket traite sur un seul canal abonnements, acquittements et événements personnels.

### 5.3 Appels et conférences

![Appel à deux en WebRTC direct ou relayé par coturn ; conférence par SFU LiveKit avec admission signée par l’API](figures/fig04-appels.png)

*Figure 6 — Appel direct WebRTC et conférence par SFU*

| | Appel à deux | Conférence de groupe |
|---|---|---|
| Transport | WebRTC pair à pair, relais coturn si besoin | SFU LiveKit, une salle par appel |
| Rôle de l’API | Relais des offres, réponses, candidats ICE | Admission signée valable 60 s |
| Chiffrement | DTLS-SRTP de bout en bout, y compris via TURN | DTLS-SRTP terminé au SFU |
| Partage d’écran | Remplacement de la piste vidéo | Piste d’écran publiée à part |
| Retrait d’un membre | — | Éviction, puis seconde éviction après expiration de l’admission |

Seule la session participante peut signaler pour un appel actif. La recette a observé le retrait en conférence, sans borne mesurée du délai de révocation.

### 5.4 Fichiers, notifications et console

| Fonction | Fonctionnement | Limite |
|---|---|---|
| Pièce jointe | Déclaration nom, taille, type, SHA-256 ; dépôt ≤ 25 Mio (PNG, JPEG, PDF, texte) ; URL d’envoi 10 min ; vérification à la confirmation ; lecture par URL de 2 min | Nettoyage complet et expirations à vérifier en cible |
| Web Push | Outbox partagée entre réplicas ; appartenance et session revérifiées avant envoi ; abonnement invalide retiré | Remise Firefox à vérifier |
| Console `/administration` | Agrégats, alertes, état des VM, versions, dernière sauvegarde, certificats ; redémarrage confirmé, pair sain exigé, verrou en base | Parcours admin complet et redémarrage réel à vérifier |

Les comptes importés passent de scrypt à Argon2id à la première connexion. L’import exclut sessions, historique d’appels et abonnements Push.

Sources : [Assemblage](../../apps/api/src/app.ts) · [OpenAPI](../architecture/api/openapi.yaml) · [AsyncAPI](../architecture/api/asyncapi.yaml) · [Client temps réel](../../apps/web/src/realtime.ts) · [Client d’appel](../../apps/web/src/calls.ts) · [Fichiers](../../apps/api/src/modules/files/application.ts) · [Opérations](../../apps/api/src/modules/operations/application.ts) — Preuves : [E10], [E14], [E32], [E35], [E37]

## 6. Infrastructure, déploiement et livraison

> **À retenir**
> - Terraform décrit l’infrastructure ; l’exploitant relit le plan et l’applique à la main.
> - Toute livraison part d’une CI verte, passe une approbation humaine et se fait zone par zone.
> - Le retour arrière est prévu et testé en CI, pas encore provoqué en production.

### 6.1 Construire un environnement

- Terraform couvre réseau, VM, load balancer, données, supervision, secrets et job de migration ; état dans un bucket privé versionné.
- La région europe-west4 (Pays-Bas) a été choisie pour le RGPD, car les données restent dans l’Union européenne, et pour son prix, parmi les plus bas d’Europe.
- Le DNS de l’école a imposé de réutiliser une adresse régionale réservée, d’où le load balancer régional et un certificat posé par l’équipe.
- Localement : `make dev` lance la démo historique, `make up` le banc Compose.
- Plan sans changement début décembre ; reconstruction chronométrée depuis un projet vierge **non consignée**.

### 6.2 Chaîne de livraison

![Chaîne de livraison : pull request, deux contrôles CI, fusion sur main, images publiées, approbation, migrations, canari APP-A puis APP-B, vérification](figures/fig05-livraison.png)

*Figure 7 — Chaîne de livraison, de la pull request au canari par zone*

| Étape | Garde-fou |
|---|---|
| Fusion sur `main` | Pull request et deux contrôles CI, y compris pour les administrateurs ; revue par un tiers facultative |
| Publication | Dernière CI *push* verte sur le SHA exact ; identité fédérée OIDC ; image analysée puis publiée par digest |
| Approbation | Environnement GitHub `cible`, identité distincte ; livraisons sérialisées ; version dépassée écartée |
| Migrations | Job Cloud Run en TLS `verify-ca` ; rôle SQL distinct ; chaque migration dans une transaction |
| Canari | APP-A seule : démarrage, digests actifs, santé MIG et load balancer, 90 s stables, puis APP-B |

Les migrations restent additives : ancienne et nouvelle version cohabitent sur la même base pendant la transition.

Le dépôt GitHub est public ; son passage en privé est différé jusqu’à l’activation de GitHub Pro par l’offre étudiante, car en offre gratuite la protection de `main` et l’approbation ne s’appliquent pas à un dépôt privé.

### 6.3 Retour arrière

- Échec en zone A : APP-A reprend les digests précédents.
- Échec en zone B : APP-B d’abord, puis APP-A.
- Les tests de livraison simulent ces échecs et un backend lent à redevenir sain.
- Retour arrière en production : **à vérifier**. Revenir à la démo historique exigerait de réconcilier les écritures.

Sources : [Procédure GCP](../../infra/gcp/README.md) · [CI](../../.github/workflows/r01.yml) · [Livraison](../../.github/workflows/images.yml) · [Script de déploiement](../../infra/gcp/cd/deploy.sh) · [Scénarios](../../tests/ops/cd-cible.test.mjs) · [Protection de main](../../infra/github/README.md) — Preuves : [E31], [E34], [E35], [E38], [E39]

## 7. Sécurité et vie privée

> **À retenir**
> - Six couches de contrôle, du pare-feu au rôle SQL.
> - Les refus attendus sont observés en ligne sur comptes de test.
> - Pas de campagne ZAP ni de bilan des scans par gravité : **non réalisé**.

![Couches de sécurité : réseau, transport, passerelle Nginx, session, contrôle d’accès, données](figures/fig06-securite.png)

*Figure 8 — Couches de sécurité, de la requête à la donnée*

### 7.1 Menaces et contrôles

| Menace | Contrôle |
|---|---|
| Vol ou maintien de session | Session opaque 24 h, empreinte seule en base, révocation |
| Requête d’une origine tierce | Contrôle d’origine et jeton CSRF lié à la session |
| Lecture d’un fil privé | Appartenance vérifiée par ressource et pour chaque abonnement ouvert |
| Accès média indu | Admission de 60 s, éviction au retrait |
| Fichier au contenu inattendu | Taille, type et empreinte vérifiés ; stockage privé |
| Fuite de diagnostic | Journaux filtrés, champs bornés |
| Dépendance vulnérable | Audit des dépendances et Trivy en CI |

### 7.2 Contrôles négatifs observés

| Essai | Résultat | Preuve |
|---|---|---|
| Session révoquée | Reconnue sur 12 requêtes réparties sur les deux VM, puis refusée sur les deux | E32 |
| Mutation sans CSRF, identité forgée par en-tête | Refusées | E32 |
| Lecture par un tiers ; membre retiré en conférence | Refusée ; sortie de salle observée | E32, E37 |
| Fichier : tiers, signature altérée, contenu mensonger, taille, lien réutilisé | Refusés | E32 |
| Six routes d’administration | 401 à l’anonyme, 403 au compte ordinaire, auto-attribution refusée | E35, E37 |
| 120 tentatives de connexion | 57 refus (27/11), 77 refus (30/11), plusieurs adresses de sortie | E32, E37 |
| SQL en clair | Refusé ; TLS 1.3 accepté | E38 |

### 7.3 Chaîne logicielle et limites

- Le 27/11, une option d’audit masquait des échecs : retirée, avec un test de garde. Trivy analyse désormais les images dès la pull request.
- Les résultats valent pour les rôles, routes, fichiers et moments essayés.
- Vérifier type et taille ne prouve pas l’innocuité d’un document.
- Le protocole ZAP prévu est passif et sans session ; il n’a pas été exécuté.

Sources : [Modèle de menaces](../security/threat-model.md) · [Étude de sécurité](../etudes/securite.md) · [Sécurité de session](../../apps/api/src/platform/security.ts) · [Test de garde](../../tests/ops/ci-gardes.test.mjs) — Preuves : [E07], [E14], [E32], [E33], [E35], [E37], [E38]

## 8. Tests et validation

> **À retenir**
> - Cinq niveaux de tests, des contrats à la recette en ligne.
> - Les tests d’intégration tournent sur un vrai PostgreSQL 17 ; les parcours navigateur sur Chromium.
> - Stockage objet et Push sont simulés au banc et vérifiés à part en ligne.

![Pyramide des tests : contrats et unités, intégration SQL, passerelle et images, navigateur, recette en ligne](figures/fig08-tests.png)

*Figure 9 — Pyramide des tests et lieu d’exécution*

| Date et terrain | Situation | Observation |
|---|---|---|
| 23/11, PostgreSQL 17 en CI | Compose et deux passages du runner de migration | 11 tests réussis ; recette globale encore en échec explicite. E06 |
| 23/11, HTTP et WebSocket | Relecture et rattrapage | 125 événements en deux pages ; 20 rattrapés en ordre. E13, E14 |
| 23/11, Chromium + PostgreSQL | Participant hors ligne ≥ 15 s, 20 envois, redémarrage de l’API | Historique retrouvé. E17 |
| 25/11, Chromium sur runner | Appel avec périphériques simulés | Délai de 60 s dépassé, puis 17 tests et 3 parcours réussis après correction. E23, E24 |
| 30/11, site public | API, média, fichiers, Push | 16 contrôles réussis. E37 |

Limites : les scripts et sorties brutes des recettes en ligne ne sont pas versionnés ; le SHA exact des essais du 27/11 n’est pas identifié. `make verify` reste en échec aux niveaux `core` et `full` pour les critères R01 incomplets.

Sources : [Suite exécutée](../../scripts/test.mjs) · [Intégration](../../tests/integration/) · [Parcours](../../tests/e2e/) · [Extrait CI](preuves/45202274116/extrait.txt) · [Script de réception](../../scripts/verify.mjs) — Preuves : [E06], [E13], [E14], [E17], [E23], [E24], [E37]

## 9. Performance et optimisation

> **À retenir**
> - Quelques mesures isolées existent ; aucune campagne de charge n’a été exécutée.
> - Le scénario k6 et ses seuils sont prêts ; ce sont des conditions d’essai, pas des résultats.
> - Aucun goulot d’étranglement ni changement de taille de VM n’est justifié par une mesure.

| Mesure du 27/11 | Valeur | Portée |
|---|---|---|
| Livraison à six sockets | 316 ms | Un seul envoi, sans répétition |
| Appel direct (badge) | 506 kbit/s | Conditions de l’essai |
| Appel relayé (badge) | 496 kbit/s | Ne chiffre pas un surcoût de TURN |
| Conférence à trois | 885 à 1 415 kbit/s, deux flux reçus chacun | Conditions de l’essai |

**Non mesuré** : p95 REST et livraison sous charge, débit soutenu, nombre maximal de sockets ou de salles, ressource limitante, coût par unité de capacité, gain des images allégées.

| Protocole prévu | Contenu |
|---|---|
| k6 sur banc isolé | 1, 2 puis 3 utilisateurs virtuels, 45 s par palier |
| Seuils configurables | p95 REST < 500 ms, p95 livraison < 1 000 ms, erreurs < 1 % |
| SFU | Un éditeur vidéo et trois abonnés : pistes, erreurs, ressources |
| Optimisation | Un paramètre modifié, même palier rejoué |

Le chronomètre k6 part du POST ; le percentile de livraison ne porte que sur les événements reçus, le taux d’erreur montre les absents.

Sources : [Scénario k6](../../tests/load/chatisen.js) · [Synthèse](../../tests/load/synthese.mjs) · [Gabarit de charge](../etudes/charge-ressources.md) · [Protocoles](../etudes/README.md) — Preuves : [E32], [E33]

## 10. Supervision et exploitation

> **À retenir**
> - Trois niveaux : sonde externe, séries Prometheus, journaux Cloud Logging.
> - Une restauration PITR a été exercée ; RPO et RTO restent **non mesurés**.
> - La réception réelle d’une alerte par un destinataire externe reste à vérifier.

![Supervision : exporteurs des VM vers Prometheus, Grafana par IAP, console, Cloud Logging, Cloud Monitoring et notification](figures/fig07-supervision.png)

*Figure 10 — Supervision, journaux et alertes*

### 10.1 Lire un incident

| Niveau | Outil | Observé |
|---|---|---|
| Disponibilité publique | Cloud Monitoring, `/healthz-edge` toutes les 60 s | Sondes pendant les livraisons |
| Séries applicatives | Prometheus (15 s), Grafana par IAP | 11 cibles sur 11, 4 règles, aucune alerte active le 27/11 |
| Journaux | Ops Agent → bucket europe-west4, 30 jours | `requestId` corrélé localement le 28/11 |

- Séries suivies : erreurs et latence HTTP, sockets, délai jusqu’à l’acquittement, âge de l’outbox, échecs Push, première route ICE.
- Exemple : frontal joignable et âge de l’outbox croissant → traitement différé des événements.
- Règles : API indisponible, aucune API disponible, coturn, SFU.
- Recherche de bout en bout dans le bucket régional : **à réaliser**.

### 10.2 Sauvegarder et remettre en service

![PITR : sauvegardes, instant choisi, clone isolé, comparaison 14 sur 14 ; état des domaines de panne](figures/fig10-reprise.png)

*Figure 11 — Sauvegarde, restauration et haute disponibilité*

- Le RPO se mesure sur les dernières écritures visibles, ce qui suppose du trafic dans la fenêtre.
- Le RTO prévu va de la demande de clone aux lectures vérifiées.
- La restauration SQL ne couvre pas les objets du stockage de fichiers.
- Le runbook couvre aussi le certificat, les versions actives et la reprise de la supervision.

Sources : [Métriques](../../apps/api/src/platform/metrics.ts) · [Règles](../../ops/monitoring/alerts.yml) · [Supervision GCP](../../infra/gcp/monitoring.tf) · [Script PITR](../../infra/gcp/ops/pitr.sh) · [Runbook](../../infra/gcp/README.md) — Preuves : [E31], [E32], [E34], [E38]

## 11. Données et intelligence artificielle

> **À retenir**
> - La collecte de qualité fonctionne en ligne ; l’étude sur appels étiquetés n’a pas été menée.
> - Le détecteur est un prototype hors ligne testé sur données synthétiques.
> - **Le gain du classifieur sur données réelles n’est pas mesuré.**

### 11.1 Collecte et jeu de données

1. Le navigateur lit `getStats()` environ toutes les 5 s : paquets, octets, gigue, RTT, type de candidat.
2. Il met à jour le badge et envoie les mesures par lots de six.
3. Le module `quality` vérifie participation, structure, bornes et doublons.
4. L’export d’étude ne garde que les appels de banc désignés, en temps relatifs et pseudonymes HMAC ; ni messages, ni médias, ni adresses.

Le protocole compare direct et relais en référence puis sous délai, perte ou débit imposé ; la phase de transition reste sans étiquette.

### 11.2 Analyse et détection

| Élément | Choix |
|---|---|
| Statistique descriptive | Agrégation par appel et par chemin, Pearson, intervalle par rééchantillonnage des appels |
| Référence | Perte > 8 %, RTT > 400 ms ou fenêtre sans paquet |
| Modèle | Régression logistique : pertes, gigue, RTT, log du débit, absence de paquets |
| Évaluation prévue | 30 % des appels en test, fenêtres d’un appel groupées ; précision, rappel, F1, matrice de confusion |

Limites : gigue ou RTT manquants transmis à zéro ; un appel en échec avant la première fenêtre disparaît s’il n’est pas consigné. Le modèle classe la fenêtre observée ; la prédiction à horizon futur demandée au départ n’a pas été réalisée. Le badge garde son calcul déterministe.

Sources : [Collecte](../../apps/web/src/quality.ts) · [Ingestion](../../apps/api/src/modules/quality/application.ts) · [Export](../../analysis/export_quality.py) · [Détecteur](../../analysis/anomaly.py) · [Dictionnaire et limites](../etudes/qualite-donnees-ia.md) — Preuves : [E32], [E33]

## 12. Coûts et TCO

> **À retenir**
> - La production complète coûte **344 € par mois** en infrastructure, soit **4 124 € par an**.
> - Le coût est **fixe** : l'usage mesuré (245 Mo de base, 56 Mo de fichiers, 147 000 requêtes par semaine) reste dans les quotas gratuits.
> - Machines virtuelles : 136 € par mois (39 %) ; base de données : 104 € par mois (30 %) ; Redis : 58 € par mois (17 %).
> - L'exploitation humaine estimée (8 h par mois) pèse autant que l'infrastructure : 320 € par mois à 40 € de l'heure (hypothèse).

Tarifs publics Google Cloud, région europe-west4, tarif à la demande, relevés le 3 décembre 2026 ([relevé et sources](../../analysis/tco/tarifs-gcp-2026-12-03.json)) ; 1 € = 1,0827 $ (BCE) ; 730 h par mois (convention de Google). Calcul reproductible : [analysis/tco/tco.py](../../analysis/tco/tco.py).

### 12.1 Répartition mensuelle de la production

| Poste | Détail | € par mois | Part |
|---|---|---|---|
| Machines virtuelles | 3 e2-small, 1 e2-medium, 2 e2-highcpu-2 | 135,62 | 39,5 % |
| Cloud SQL HA | db-custom-1-3840 régional, 10 Go SSD, sauvegardes | 103,82 | 30,2 % |
| Redis Standard HA | 1 Go | 57,98 | 16,9 % |
| Load balancer (règles et données) | 4 règles (forfait des 5 premières), 10 Go traités | 18,71 | 5,4 % |
| Adresses IPv4 externes | 2 SFU et coturn | 10,11 | 2,9 % |
| Disques | 95 Go pd-balanced | 9,65 | 2,8 % |
| Cloud NAT | 3 VM et l'adresse de la passerelle | 6,20 | 1,8 % |
| Trafic inter-zones | estimation sur 54 Go relevés par semaine | 1,08 | 0,3 % |
| Secret Manager | 15 secrets | 0,50 | 0,1 % |
| Stockage objets, registre d'images, journaux | dans les quotas gratuits | 0,00 | 0,0 % |
| **Total infrastructure** | | **343,68** | 100 % |

![Coût mensuel par scénario](figures/fig13-tco-mensuel.png)

*Figure 12 — Coût mensuel d'infrastructure par scénario et par poste (€).*

### 12.2 Scénarios comparés

| Scénario | € par mois | € sur 12 mois | € sur 36 mois | Remarque |
|---|---|---|---|---|
| Cible actuelle | 344 | 4 124 | 12 373 | production, tarif à la demande |
| Cible, engagement 1 an | 281 | 3 368 | 10 104 | remise d'engagement flexible, Redis exclu ; sans objet pour un projet qui s'achève le 11 décembre |
| Cible, engagement 3 ans | 229 | 2 750 | 8 251 | idem, pour une exploitation durable |
| Repli du dossier | 136 | 1 628 | 4 885 | 1 VM applicative, SQL zonal, ni SFU ni Redis : plus de conférence de groupe |
| Alternative PaaS | 316 | 3 791 | 11 374 | Cloud Run (2 instances actives) et LiveKit Cloud Ship, à périmètre égal ; hypothèses en note |

### 12.3 TCO sur 36 mois, exploitation humaine comprise

| Scénario | Infrastructure | Exploitation | **TCO 36 mois** |
|---|---|---|---|
| Cible actuelle | 12 373 € | 11 520 € | **23 893 €** |
| Cible, engagement 1 an | 10 104 € | 11 520 € | **21 624 €** |
| Cible, engagement 3 ans | 8 251 € | 11 520 € | **19 771 €** |
| Repli du dossier | 4 885 € | 11 520 € | **16 405 €** |
| Alternative PaaS | 11 374 € | 8 064 € | **19 438 €** |

*L'exploitation de l'alternative PaaS est comptée 30 % plus basse (plus de VM applicatives à tenir) : hypothèse non mesurée.*

**Exploitation humaine : détail de l'hypothèse** (heures par mois)

| Tâche | h par mois |
|---|---|
| Livraisons approuvées et vérifiées (4 par mois × 0,5 h) | 2,00 |
| Surveillance, alertes, relecture des tableaux de bord | 2,00 |
| Mises à jour des images, des dépendances et du système | 2,00 |
| Renouvellement manuel du certificat web (1 h par trimestre) | 0,33 |
| Essai de restauration (1 h par trimestre) | 0,33 |
| Incidents et imprévus | 1,33 |
| **Total** | **8,0** |

| Taux horaire complet | 0 € | 20 € | **40 €** | 80 € |
|---|---|---|---|---|
| Exploitation par mois (8 h) | 0 € | 160 € | 320 € | 640 € |

![Cumul sur 36 mois](figures/fig14-tco-cumul.png)

*Figure 13 — Cumul infrastructure et exploitation sur 36 mois, par scénario (€).*

### 12.4 Leviers d'économie

| Levier | Économie (€ par mois) | Contrepartie |
|---|---|---|
| Supprimer les restes de la démonstration | 7,9 | aucun effet sur le service ; décision à prendre |
| Redis Basic au lieu de Standard HA | 23,6 | perd la haute disponibilité de la coordination des SFU |
| Cloud SQL zonal au lieu de régional | 51,9 | perd la bascule automatique ; reprise par restauration |
| Supervision en e2-small au lieu d'e2-medium | 12,4 | à valider sur la mémoire de Prometheus |
| SFU en e2-medium au lieu d'e2-highcpu-2 (par SFU) | 11,9 | dépend de la capacité mesurée au stress test |
| Éteindre les 2 SFU hors périodes d'usage | 73,4 | conférences de groupe indisponibles pendant l'arrêt |

### 12.5 Coût de la période projet

Infrastructure créée le 26 novembre 2026 (trafic basculé le 27 novembre), fin du projet le 11 décembre : environ 15,4 jours, soit **≈ 180 €** (production proratisée, VM de démonstration du 23 au 26 novembre, restes de la démonstration). C'est une estimation par les tarifs, non une facture : le compte de facturation n'est pas lisible depuis l'accès limité du projet.

### 12.6 Coût par utilisateur et par capacité

Non calculé : la capacité maximale n'a pas été mesurée (campagne de charge à réaliser). Formule retenue une fois la mesure faite : coût mensuel de la production ÷ nombre d'utilisateurs simultanés tenus au dernier palier satisfaisant les seuils. Coûts marginaux disponibles dès maintenant :

| Ajout | € par mois |
|---|---|
| +1 VM applicative e2-small (avec disque de 15 Go) | 14,0 |
| +1 SFU e2-highcpu-2 (avec disque et adresse publique) | 41,6 |
| +1 vCPU et 3,75 Go de RAM pour Cloud SQL HA | 100,2 |

### 12.7 Hypothèses et limites

- **Tarifs :** tarif à la demande de la région europe-west4, relevé le 3 décembre 2026 sur les pages officielles de Google, en dollars, converti au taux indicatif de la BCE du jour ; taxes non comprises.
- **Usage :** mesuré par Cloud Monitoring sur 7 jours (requêtes du load balancer, volume de journaux, taille de la base et du stockage). Les octets traités par le load balancer ne sont pas disponibles : 10 Go par mois est une hypothèse, sans effet sensible sur le total (0,18 $ par mois).
- **Hypothèses :** moitié du trafic des VM entre deux zones ; 7 sauvegardes d'environ 0,25 Go ; métriques de l'Ops Agent sous la franchise de 150 Mio (volume estimé à 0,12 Gio par mois) ; journaux sous la franchise de 50 Gio ; un seul niveau de secret actif par secret.
- **Non pris en compte :** temps de construction du projet (non suivi), coût des outils d'assistance de développement, taxes, support Google payant (offre gratuite retenue), GitHub (offre étudiante gratuite, dépôt public), domaine fourni par l'enseignant, certificat Let's Encrypt gratuit, Terraform, Prometheus et Grafana libres.
- **Alternative PaaS :** Cloud Run en facturation par instance, 2 instances de 1 vCPU et 1 Gio toujours actives (les WebSocket maintiennent l'activité), Cloud SQL HA conservé, offre LiveKit Cloud Ship sans dépassement ; la comparaison des capacités n'est pas faite.
- **Engagements :** un engagement de 1 ou 3 ans est incompatible avec un projet qui s'achève le 11 décembre 2026 ; les lignes correspondantes illustrent une exploitation réelle.

## 13. Bilan et perspectives

> **À retenir**
> - Du dépôt initial (23/11) à la production sur deux zones (27/11), chaque étape est datée dans le journal des preuves.
> - Chaque incident de livraison a produit un contrôle automatique supplémentaire.
> - Les prochaines validations visent la reprise, le retour arrière, l’alerte et la restauration chronométrée.

![Chronologie du projet du 23 novembre au 3 décembre 2026](figures/fig11-chronologie.png)

*Figure 14 — Chronologie du projet (dates UTC)*

| Constat | Ce qui s’est passé | Correction |
|---|---|---|
| Bascule par adresse, DNS inchangé | Coupure d’environ 1 min 30 le 27/11 à 00 h 20 | Historique importé utilisable |
| VM saine mais hors du chemin | 1re livraison : 14 réponses 503 sur 166 sondes, environ 45 s | Santé vue par le load balancer + 90 s stables ; puis 498 contrôles sans échec, 219 mesures sans échec le 30/11 |
| Échec avant tout changement | Le retrait d’un droit d’écriture au registre a aussi supprimé une lecture utile au déploiement | Lecture rétablie ; arrêt survenu avant toute modification des VM et de la base |
| Scan d’image bloquant à la publication | Image non analysée en pull request | Trivy avancé dans la CI de pull request |
| Approbation impossible depuis le navigateur | 30/11 | Autorisation explicite enregistrée en ligne de commande pour cette seule livraison |
| Audit des 1er–2/12 | Quatre auditeurs, aucune correspondance à 100 % | Protection de `main` et filtre de journaux corrigés |

La fréquence des sondes et le faible trafic laissent possibles des coupures brèves entre deux observations.

Prochaines validations : reprise d’appel et de messagerie entre deux réseaux, retour arrière avec contrôle des écritures, alerte reçue, restauration chronométrée, mesures de saturation, corpus d’appels étiquetés.

Sources : [Relevé et réserves](../etudes/recette-cible.md) · [Études](../etudes/README.md) — Preuves : [E31], [E33], [E34], [E35], [E37], [E38]

## 14. Démonstration finale

> **À retenir**
> - Dix minutes, trois profils de navigateur indépendants, comptes et contenus de démonstration uniquement.
> - Chaque étape s’appuie sur une observation déjà acquise ; un échec en séance est consigné tel quel.

| Temps | Ce qu’on montre | Ce que ça prouve |
|---|---|---|
| 0–1 min | Domaine HTTPS, deux zones sur la Figure 1, connexion du premier compte | Entrée publique et session (E31, E32) |
| 1–3 min | Message privé, réponse, rechargement ; création d’un groupe, invitation | Temps réel, historique, direct et groupe (E17, E32) |
| 3–5 min | Appel voix puis vidéo, badge de qualité | Pistes distantes, chemin et débit (E32, E37) |
| 5–7 min | Conférence à trois, fichier joint dans le groupe | Diffusion multiparticipant, partage (E37) |
| 7–8 min | Téléchargement par le second compte ; retrait du troisième | Restitution au membre, refus au retiré (E32) |
| 8–9 min | Séries sockets, messages et livraison, sans contenu dans les journaux | État opérationnel visible (E32, E34) |
| 9–10 min | Comparaisons PITR, gabarit de charge, fiche IA | Restauration exercée ; deux évaluations à produire (E31, E33) |

En cas de piste manquante, montrer le relevé du 30 novembre. Le dépôt ne consigne pas encore de démonstration devant le jury.

Sources : [Conducteur](../demo/conducteur.md) · [Recette en ligne](../etudes/recette-cible.md) — Preuves : [E17], [E37]

## Annexe A. Livrables et travaux d’ingénierie

Les treize travaux d’ingénierie du sujet :

| N° | Travail | Où dans ce rapport |
|---|---|---|
| 1 | Analyse des besoins et spécification | Chapitres 1 et 2 |
| 2 | Contraintes fonctionnelles et non fonctionnelles | 2.1 à 2.3 |
| 3 | Recherche technique et architecturale | Chapitre 3 |
| 4 | Comparaison de solutions | Tableau du chapitre 3 |
| 5 | Conception et documentation de l’architecture | Chapitre 4, annexe D |
| 6 | Choix technologiques justifiés | Chapitre 3 |
| 7 | Implémentation et intégration | Chapitre 5 |
| 8 | Tests automatisés et validation | Chapitre 8 |
| 9 | Infrastructure et déploiement | Chapitre 6 |
| 10 | Évaluation de sécurité | Chapitre 7 |
| 11 | Performance et optimisation | Chapitre 9 (non mesuré) |
| 12 | Supervision et évaluation opérationnelle | Chapitre 10 |
| 13 | Documentation technique et démonstration | Ce rapport, chapitre 14 |

Les dix livrables attendus :

| Livrable | Fichiers | État |
|---|---|---|
| Spécification | [Spécification](../specification.md), [dossier d’architecture](../architecture/dossier-architecture.md) | Livré |
| Justification | [ADR](../adr/001-choix.md), [essais initiaux](../technical-spikes.md), [vues](../architecture/README.md) | Livré |
| Application | [API](../../apps/api/src/app.ts), [client](../../apps/web/src/main.tsx), [migrations](../../db/migrations/), [livraison GCP](../../infra/gcp/README.md) | En production |
| Tests | [Suites](../../tests/), [extraits](preuves/), [recette en ligne](../etudes/recette-cible.md) | Livré |
| Sécurité | [Menaces](../security/threat-model.md), [tests d’accès](../../tests/integration/groups/access-matrix.test.ts), [étude de banc](../etudes/securite.md) | Partiel |
| Performance | [Scénario](../../tests/load/chatisen.js), [rapport de campagne](../etudes/charge-ressources.md) | Non mesuré |
| Exploitation | [Supervision](../../ops/monitoring/), [reprise](../../infra/gcp/README.md), coûts et TCO (chapitre 12) | Livré |
| Données et IA | [Traitements](../../analysis/), [fiche](../etudes/qualite-donnees-ia.md) | Évaluation à réaliser |
| Rapport | Présent document, dont coûts et TCO (chapitre 12, [calcul](../../analysis/tco/tco.py)) | Livré |
| Démonstration | Chapitre 14, [conducteur](../demo/conducteur.md) | À présenter |

## Annexe B. Glossaire

- **ICE, STUN, TURN** — recherche d’un chemin réseau, découverte de l’adresse publique, relais si le direct échoue.
- **SFU** — serveur qui reçoit et redistribue les pistes d’une conférence.
- **MIG** — groupe d’instances géré par Google Cloud, qui remplace et met à jour les VM.
- **PITR, RPO, RTO** — restauration à un instant donné, perte de données admissible, délai de rétablissement.
- **OIDC, WIF** — identité fédérée permettant à un job GitHub d’agir sur Google Cloud sans clé stockée.
- **CSRF** — requête émise depuis un autre site avec la session du navigateur.
- **Outbox** — table d’attente des travaux à faire après la transaction.
- **RTT, p95** — temps d’aller-retour, 95e percentile.

## Annexe C. Index des preuves

Chaque identifiant ouvre l’entrée datée du [journal des preuves](journal-des-preuves.md) : protocole, observation, limite, sources.

| Date UTC (2026) | Entrées |
|---|---|
| 23 novembre, choix et audit | [E01] identité et architecture · [E04] J1 refusé · [E06] migration, recette incomplète · [E07] révocation et continuité |
| 23 novembre, persistance et reprise | [E10] concurrence · [E13] pagination · [E14] journal et socket · [E17] navigateur hors ligne puis redémarrage |
| 25 novembre, profil historique | [E23] échec média · [E24] correction du banc · [E30] groupe créé depuis le site |
| 26–27 novembre, production | [E31] bascule, pannes, PITR · [E32] recette de mise en service · [E33] fiabilité, scans, études reportées |
| 27–30 novembre, livraisons | [E34] premier canari · [E35] console, attente corrigée · [E36] vues publiées · [E37] recette après livraison |
| 1er–2 décembre, audit | [E38] conformité et corrections · [E39] visibilité du dépôt |

## Annexe D. Vues d’architecture officielles

![Vue officielle 05 : architecture globale en production, avec personas, clients, Google Cloud, services tiers, CI/CD et couverture du sujet](figures/annexe-05-architecture-globale.png)

*Figure 15 — Vue 05, architecture globale en production ([source SVG](../architecture/svg/05-architecture-globale.svg))*

![Vue officielle 30 : infrastructure et déploiement sur Google Cloud, avec pare-feu et chaîne TLS](figures/annexe-30-infrastructure.png)

*Figure 16 — Vue 30, infrastructure et déploiement GCP ([source SVG](../architecture/svg/30-infrastructure.svg))*

[E01]: journal-des-preuves.md#e01--choix-de-départ--identité-locale-et-architecture
[E04]: journal-des-preuves.md#e04--audit-de-la-v10--j1-refusé
[E06]: journal-des-preuves.md#e06--ci-45160291783--configuration-compose-et-migration-postgresql-17
[E07]: journal-des-preuves.md#e07--ci-45160656434--nouveau-contrôle-de-r01
[E10]: journal-des-preuves.md#e10--test-postgresql-exécuté-et-concurrence-corrigée
[E13]: journal-des-preuves.md#e13--rattrapage-des-événements-et-test-de-migration-renforcé
[E14]: journal-des-preuves.md#e14--websocket-v1-sur-journal-postgresql
[E17]: journal-des-preuves.md#e17--parcours-navigateur-réel-sur-postgresql
[E23]: journal-des-preuves.md#e23--échec-du-banc-média-github-et-correction-tentée
[E24]: journal-des-preuves.md#e24--correction-du-banc-média-github
[E30]: journal-des-preuves.md#e30--recette-de-groupe-sur-le-site-déployé
[E31]: journal-des-preuves.md#e31--mise-en-place-et-bascule-de-la-cible
[E32]: journal-des-preuves.md#e32--premiers-parcours-sur-la-cible
[E33]: journal-des-preuves.md#e33--contrats-fiabilité-et-contrôles-ci
[E34]: journal-des-preuves.md#e34--première-livraison-approuvée
[E35]: journal-des-preuves.md#e35--mise-en-service-de-la-console
[E36]: journal-des-preuves.md#e36--dossier-et-vues-de-la-cible
[E37]: journal-des-preuves.md#e37--livraison-du-30-novembre-et-essais-en-ligne
[E38]: journal-des-preuves.md#e38--audit-de-conformité-et-corrections
[E39]: journal-des-preuves.md#e39--essai-de-passage-en-dépôt-privé
