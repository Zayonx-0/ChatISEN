# ChatISEN — Rapport technique final

**ISEN A5 · Projet DevOps 2026–2027 · Responsable du sujet Kevin Fedyna**

**État du service au 3 décembre 2026.** Les heures de livraison et d’essai sont exprimées en UTC.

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
- [12. Bilan et perspectives](#12-bilan-et-perspectives)
- [13. Démonstration finale](#13-démonstration-finale)
- [Annexe A. Livrables et travaux d’ingénierie](#annexe-a-livrables-et-travaux-dingénierie)
- [Annexe B. Glossaire](#annexe-b-glossaire)
- [Annexe C. Index des preuves](#annexe-c-index-des-preuves)

## 0. Résumé

ChatISEN est une plateforme académique indépendante des services de l’école. Elle est en production sur **https://ia-pple.isen.fedyna.fr** depuis le 27 novembre 2026. Depuis un navigateur, les utilisateurs échangent en privé ou en groupe, retrouvent leur historique et passent des appels voix ou vidéo. La bascule a repris 13 comptes, 10 conversations et 150 messages de la démonstration précédente. [Sujet officiel](../../ChatISEN%20-%20Project%20Briefing.pdf) · [E31] · [E32]

Deux VM réparties sur deux zones servent React et Fastify. PostgreSQL 17 conserve les messages, les droits et le journal de reprise. WebRTC transporte les appels privés, coturn fournit le relais et LiveKit distribue les pistes des conférences. Les pièces jointes transitent entre le navigateur et un stockage objet privé. [Vue d’ensemble](../architecture/svg/05-architecture-globale.svg) · [Dossier d’architecture](../architecture/dossier-architecture.md)

La recette en ligne du 27 novembre constate la livraison d’un message à six connexions WebSocket, son renvoi sans doublon et le refus de lecture par un tiers. Celle du 30 novembre confirme les appels directs et relayés, une conférence à trois avec retrait d’un participant, un aller-retour de fichier et une notification Web Push réelle. Les 16 contrôles d’API de cette dernière recette réussissent. La dernière livraison applicative attestée porte sur `4973a3a`. Les contrôles des 1er et 2 décembre établissent la concordance des images actives avec la version contrôlée, l’application des migrations 001 à 007 et un plan Terraform sans changement sur 112 ressources suivies. La révision `055233d` identifie les corrections versionnées à l’issue de l’audit. [Recette datée](../etudes/recette-cible.md) · [E37] · [E38]

Deux essais délimitent la portée de la disponibilité annoncée. L’arrêt d’une machine applicative a donné quatre échecs sur 295 requêtes et sa recréation a pris sept minutes. Les 14 contrôles de contenu effectués sur une copie SQL restaurée concordent. Le temps de reprise métier et la perte maximale de données restent non mesurés. Il manque aussi une campagne de charge, un essai d’écran réel, des appels entre deux réseaux distincts et une évaluation du détecteur d’anomalies sur des appels étiquetés. Le rapport donne les protocoles disponibles et les limites de chaque observation. [E31] · [E33] · [Études](../etudes/README.md)

## 1. Contexte et périmètre retenu

### 1.1 Besoin et utilisateurs

Le sujet réunit trois usages qui doivent partager la même politique d’accès. Un message privé reste accessible au retour du destinataire. Une invitation doit atteindre le bon compte. Un retrait de groupe doit prendre effet sur l’historique, les nouvelles livraisons, les fichiers et l’admission aux appels. Le webmaster a besoin de diagnostiquer les incidents et d’agir sur les comptes. Le projet distingue donc le rôle global, le rôle de groupe et la participation à un appel. [Sujet officiel](../../ChatISEN%20-%20Project%20Briefing.pdf) · [Spécification initiale](../specification.md) · [Rôles et fonctions de la cible](../architecture/dossier-architecture.md)

Le socle doit pouvoir se démontrer sur un même domaine HTTPS. Deux comptes échangent, relisent leur historique, puis appellent en audio et en vidéo. La réception distante des pistes et la persistance après redémarrage font partie des critères. L’audit initial a refusé J1 et motivé des tests avec base réelle, navigateur et tiers extérieur à la conversation. [Audit du 23 novembre](audit-livraison.md) · [E04] · [E17]

### 1.2 Extensions et investigations

La priorité retenue après le socle est la joignabilité des appels, suivie de la reprise, du partage d’écran et des indicateurs de qualité. Les mêmes statistiques alimentent l’affichage et l’étude hors ligne, sans enregistrement du contenu. Viennent ensuite les fichiers et les conférences. Les rôles de groupe, les notifications Push et la console complètent ces parcours. Le sujet autorise cette sélection d’extensions. [Priorités et critères](../architecture/dossier-architecture.md) · [Relevé de recette](../etudes/recette-cible.md)

Le serveur historique Node sur fichier JSON a servi la première démonstration. Son application en ligne est arrêtée. Le banc Compose assemble PostgreSQL, Fastify, LiveKit et la supervision pour les essais isolés. Depuis le 27 novembre, la production utilise des services GCP et plusieurs VM. Les résultats des trois profils sont rattachés à leur environnement et à leur date. [Guide des profils](../../README.md) · [Banc Compose](../../infra/compose/docker-compose.yml) · [E30] · [E31]

Les investigations exécutées portent sur les accès, l’arrêt de machines, la restauration sur copie et les incidents de livraison. Les campagnes de charge, de dimensionnement, de réseau dégradé et de sécurité sur banc, ainsi que l’évaluation de l’IA, ont été reportées. Les scripts fixent le protocole et les gabarits indiquent « non mesuré ». [E31] · [E32] · [E33] · [Protocoles et gabarits](../etudes/README.md)

## 2. Spécification et traçabilité

### 2.1 Socle obligatoire

La matrice associe chaque exigence au comportement attendu, puis à une observation datée ou à un test du dépôt. Les entrées du journal sont indexées en annexe C. [Sujet officiel](../../ChatISEN%20-%20Project%20Briefing.pdf) · [Spécification](../specification.md)

| Exigence | Réalisation | Preuve et portée |
|---|---|---|
| Inscription, authentification, comptes et profils | Identité locale, recherche de contact, session opaque persistante et révocable | Session utilisable sur les deux VM et révocation effective le 27/11. Profil et droits couverts par le [test d’identité](../../tests/integration/identity/identity.test.ts). [E32] |
| Messages privés et de groupe | Direct entre deux comptes, groupe avec propriétaire et membres, expéditeur et fil associés au message | Création des deux types de conversation, refus de lecture par un tiers le 27/11. [E32] |
| Livraison en temps réel et historique | Écriture transactionnelle, WebSocket, lecture paginée et reprise par numéro de séquence | Six sockets atteintes en ligne. En CI, historique retrouvé après redémarrage du processus. [E32] · [E17] |
| Voix à deux | Invitation, réponse, accès au micro, transport WebRTC direct ou relayé | Audio distant reçu sur les deux chemins le 27/11, avec périphériques simulés. [E32] |
| Vidéo à deux | Contrôle caméra, piste vidéo distante et signalisation privée | Vidéo reçue en direct et par coturn, essai répété le 30/11. Deux réseaux indépendants à vérifier. [E32] · [E37] |
| Déploiement et supervision de base | Images versionnées, migration, livraison par zone, sondes et collecte | Livraison approuvée le 28/11. Onze cibles Prometheus joignables sur onze le 27/11. [E34] · [E32] |

### 2.2 Extensions de collaboration

| Exigence | Réalisation | Preuve et portée |
|---|---|---|
| Conférence avec entrées et sorties | Salle LiveKit, admission individuelle, retrait | Trois participants et sortie d’un membre retiré. Quatre participants à vérifier. [E32] · [E37] |
| Partage de fichiers et d’écran | Fichier associé au fil, écran par remplacement ou publication de piste | Transfert à l’identique en ligne. Piste synthétique en [test navigateur](../../tests/e2e/cible-calls.spec.ts). Écran réel et transfert pendant un appel continu à vérifier. [E32] |
| Reprise de connexion | Rattrapage des événements et renégociation ICE | Vingt messages retrouvés au banc après coupure. Mobilité entre réseaux en ligne à vérifier. [E17] · [Client d’appel](../../apps/web/src/calls.ts) |
| Indicateur de qualité | Pertes, gigue, aller-retour, débit reçu et chemin ICE | Affichage et enregistrement observés le 27/11. Réaction sur réseau bridé non mesurée. [Recette](../etudes/recette-cible.md) · [E32] |
| Droits avancés | Propriétaire, modérateur, membre et administrateur global | [Matrice des routes](../../tests/integration/groups/access-matrix.test.ts), retrait en conférence et refus d’administration en ligne. [E35] · [E37] |
| Disponibilité et capacité accrues | Deux VM applicatives, deux SFU, stockage SQL régional | Une VM recréée, nouvelle salle ouverte après arrêt d’un SFU. Gain de capacité non mesuré. [E31] |

### 2.3 Contraintes non fonctionnelles

| Exigence | Disposition retenue | Évaluation disponible |
|---|---|---|
| Performance | Chronométrer les requêtes et les livraisons jusqu’au destinataire | Observation isolée le 27/11. Percentiles sous charge non mesurés. [Recette](../etudes/recette-cible.md) · [Gabarit de charge](../etudes/charge-ressources.md) |
| Scalabilité | Réplicas avec état durable partagé, répartition des salles entre SFU | Distribution vérifiée sur plusieurs sockets. Comparaison à ressources égales et saturation non mesurées. [E32] · [Mandat initial](../../ARCHITECTURE-ChatISEN.md) |
| Disponibilité | Autoréparation, livraison par zone et récupération SQL | Essais d’arrêt, de livraison et de restauration avec interruptions comptabilisées. [E31] · [E34] · [E35] |
| Sécurité et vie privée | Autorisation sur l’objet, révocation, TLS et export limité aux mesures réseau | Refus observés sur comptes de test et vérification SQL ciblée. [E32] · [E38] |
| Maintenabilité | Contrats versionnés, façades et contrôle des dépendances en CI | [Test des frontières](../../tests/architecture/boundaries.test.mjs) et [conformité API](../../tests/integration/conformance.test.ts). Effort de modification non mesuré. |
| Observabilité | Sondes externes, séries applicatives, journalisation structurée | Cibles et règles chargées, corrélation locale des journaux, remise d’une alerte externe à vérifier. [E32] · [E34] · [E38] |

## 3. Recherche et comparaison de solutions

### 3.1 Découper le métier sans distribuer les transactions

La proposition à quatre microservices imposait quatre déploiements et des pannes partielles à gérer en trois semaines. Un retrait de membre concurrent d’un envoi illustre le compromis. Dans le monolithe Fastify, les verrous restent acquis jusqu’à la fin de la transaction d’écriture. Chaque module conserve son schéma et ses interfaces. Extraire un service demanderait de redéfinir cette cohérence. Le gain du découpage distribué reste non mesuré. [ADR 001](../adr/001-choix.md) · [Ancienne cible en microservices](../architecture/svg/26-cible-microservices.svg) · [Dossier de conception](../architecture/dossier-architecture.md)

Le client TypeScript existant utilise React et Vite pour produire des fichiers statiques. Le dossier envisage Preact si le poids du client devient limitant. Côté serveur, Node partage le langage des interfaces. Fastify fournit hooks et validation des échanges. Express, NestJS et Java/Spring figurent dans la comparaison de conception, sans benchmark comparatif. [Choix techniques](../architecture/dossier-architecture.md) · [Construction du client](../../apps/web/package.json) · [Assemblage Fastify](../../apps/api/src/app.ts)

### 3.2 Conserver l’ordre, révoquer une session

Le fichier JSON rendait la démo autonome. Deux processus qui traitent simultanément un message et un retrait de membre ont besoin de transactions, de verrous et d’un ordre commun. PostgreSQL apporte aussi pagination et notifications de commit. MongoDB et Redis Pub/Sub ont été étudiés. Un broker additionnel ne fournirait pas à lui seul l’historique de reprise. Cloud SQL conserve PostgreSQL avec haute disponibilité régionale, sauvegardes et PITR. Le repli sur une base zonale réintroduirait un point de panne. Son coût comparé reste non mesuré. Redis coordonne les conférences. [ADR 001](../adr/001-choix.md) · [Configuration des données](../../infra/gcp/data.tf) · [E31]

La session opaque permet une déconnexion effective sur les deux VM dès que la révocation en base est consultée. Elle impose des lectures lors du traitement des requêtes. Les alternatives étudiées comprennent les JWT et un fournisseur d’identité comme Keycloak. Une intégration au SSO de l’école changerait l’intérêt de cette dernière option. Pour une seule application à comptes locaux, Nginx sait déjà interroger l’API avant de transmettre une requête protégée. Kong ou APISIX ajouteraient un composant à maintenir. Le serveur applique les droits sur les messages conservés en base. La messagerie texte ne fournit pas de chiffrement de bout en bout. [E01] · [Passerelle](../../infra/gcp/edge/nginx.conf.template) · [Choix d’identité et d’autorisation](../architecture/dossier-architecture.md)

### 3.3 Choisir le transport selon le nombre de correspondants

À deux, WebRTC peut établir un chemin direct. Les VM d’application échangent les invitations, les descriptions de session et les candidats réseau. Elles n’ont pas à transporter les pistes. STUN aide à découvrir une adresse joignable, mais certains couples de réseaux exigent un relais. L’ancienne démo utilisait seulement un STUN tiers. La cible confie STUN et TURN à coturn, pour maîtriser sa région et sa configuration. Le projet assume alors l’exploitation du relais et le trafic qui le traverse. Une panne de cette VM affecte les nouveaux appels qui en ont besoin. La comparaison avec un TURN managé demeure qualitative. [Décisions média](../architecture/dossier-architecture.md) · [Configuration des serveurs ICE](../../apps/api/src/modules/calls/adapters/out/ice.ts) · [E32]

Dans un groupe, un maillage obligerait chaque navigateur à envoyer sa vidéo à chacun des autres participants. Un SFU reçoit les pistes publiées et sélectionne celles à transmettre aux abonnés. Le serveur prend en charge la redistribution et chaque participant dépend de la salle qui le reçoit. LiveKit a été retenu face à mediasoup et Jitsi pour son SDK web, l’hébergement maîtrisé et les admissions limitées à une salle. Mettre aussi les appels privés sur SFU aurait systématiquement mobilisé un serveur média. La recette distingue donc le direct à deux, le recours à TURN et la conférence à trois. Aucun essai comparatif ne chiffre l’économie de bande passante du choix retenu. [Dossier média](../architecture/dossier-architecture.md) · [E32] · [E37]

### 3.4 Fichiers et exploitation

L’ADR initial prévoyait des fichiers de 5 Mio en base. La cible accepte 25 Mio, garde les métadonnées en SQL et transfère directement les octets entre navigateur et Cloud Storage. Le destinataire peut télécharger le fichier après le départ de l’émetteur. Un envoi inachevé ou un objet confirmé sans message crée un état intermédiaire que le module doit valider ou nettoyer. [ADR initial](../adr/001-choix.md) · [Règles de fichier](../../apps/api/src/modules/files/domain.ts) · [Service de fichiers](../../apps/api/src/modules/files/application.ts)

Le groupe d’instances géré remplace les VM défaillantes et Compose reprend l’outillage du banc. Le dossier réserve GKE à une évolution vers des services déployés indépendamment. GitHub Actions relie chaque livraison au dépôt. Prometheus et Grafana reprennent les séries et tableaux versionnés, tandis que Cloud Monitoring observe l’entrée publique. [Inventaire](../architecture/infrastructure-gcp.md) · [E31] · [E34] · [E35]

## 4. Architecture du service

### 4.1 Lire les vues à partir d’une requête

Pour suivre un message, la vue d’infrastructure situe l’entrée HTTPS, la vue des modules désigne le responsable du contrôle et le modèle conceptuel relie le fil à ses membres. Pour suivre un appel, il faut distinguer signalisation et transport des pistes. Le lecteur regroupe 34 vues. Le 30 novembre, les 36 fichiers de la page d’architecture comparés au dépôt étaient identiques. [Contexte](../architecture/svg/01-contexte.svg) · [Infrastructure](../architecture/svg/30-infrastructure.svg) · [Modules](../architecture/svg/31-modules.svg) · [Modèle conceptuel](../architecture/svg/32-mcd.svg) · [E36]

Le répartiteur régional reçoit le trafic du domaine et rétablit TLS jusqu’à Nginx. Celui-ci sert React, le service worker et le lecteur d’architecture. Il transmet à Fastify les requêtes API et les ouvertures de socket, avec vérification de session sur les routes protégées. Ce dernier trajet utilise HTTP sur le réseau Docker de la même VM. L’API joint PostgreSQL par le proxy Cloud SQL. [Inventaire et liaisons](../architecture/infrastructure-gcp.md) · [Démarrage des VM applicatives](../../infra/gcp/vm/app.sh) · [E34]

### 4.2 Données et cohérence

Une conversation associe des membres et une suite d’événements numérotés. Chaque message identifie la conversation, l’auteur et la commande du client. L’appartenance autorise une demande d’admission à un appel. La participation indique quelle session l’a rejoint. Le MCD exprime ces associations. Au niveau physique, les modules possèdent leurs schémas et le noyau possède le schéma de temps réel. Les références entre domaines passent par identifiants, interfaces et événements. L’application assure l’intégrité transverse. [MCD](../architecture/svg/32-mcd.svg) · [Migration des schémas](../../db/migrations/004_module_schemas.sql) · [Appels et participations](../../apps/api/src/modules/calls/application.ts)

Quand un membre envoie un texte, le service verrouille l’appartenance dans la transaction, recherche la commande antérieure, attribue la séquence, écrit l’événement et le message, puis inscrit le travail de notification dans une table d’attente, l’*outbox*. Si la réponse HTTP se perd après le commit, le client peut présenter la même clé. Pour une commande identique, le service retourne le message déjà enregistré. Une réutilisation de la clé avec un autre contenu est refusée. La cohérence repose ici sur une transaction commune. Une notification PostgreSQL réveille le lecteur qui consulte le journal durable après validation. Une interruption de l’écoute SQL ne supprime donc pas les événements à relire. [Écriture métier](../../apps/api/src/modules/messaging/application.ts) · [Écoute PostgreSQL](../../apps/api/src/platform/listener.ts) · [E10] · [E14]

### 4.3 Domaines de panne

La région de service est `europe-west4`. Les deux VM applicatives sont réparties sur deux zones du groupe géré. Deux autres VM hébergent LiveKit, une par zone. Memorystore coordonne le placement des salles, chacune résidant sur un seul SFU à la fois. Une VM assure le relais coturn, une autre la supervision. L’arrêt du relais affecte les connexions qui en dépendent et celui de la supervision rend les tableaux locaux indisponibles. Une panne de région dépasse la tolérance de cette topologie. La création d’une salle après arrêt du premier SFU a été observée sur le second. La continuité d’une conférence déjà établie sur le premier reste à vérifier. [Inventaire GCP](../architecture/infrastructure-gcp.md) · [Disponibilité par composant](../architecture/dossier-architecture.md) · [E31]

## 5. Implémentation et intégration

### 5.1 Modules et contrats

L’API assemble huit modules. `identity` gère les comptes et les sessions, `groups` les conversations et appartenances, `messaging` les messages et `files` les pièces jointes. `calls` porte la signalisation et l’admission, `quality` reçoit les mesures, `notifications` remet les Push et `operations` compose la console. Chacun possède une façade, des cas d’usage, des interfaces et des adaptateurs pour HTTP, SQL ou les services externes. Le code partagé gère notamment connexions SQL, journal, écoute, WebSocket et erreurs. Le contrôle de frontières recherche les cycles, les imports qui contournent les façades et les accès SQL au schéma d’un autre module. Le test introduit aussi des violations pour vérifier que le contrôle les détecte. [Assemblage des modules](../../apps/api/src/app.ts) · [Règles de dépendance](../../scripts/check-boundaries.mjs) · [Test des frontières](../../tests/architecture/boundaries.test.mjs)

OpenAPI 3.1 décrit les ressources HTTP sous le préfixe `/api/v1`, avec verbes, paramètres, statuts et corps d’erreur. AsyncAPI 3.0 décrit les trames de la WebSocket, leur sens et les sujets de conversation ou d’utilisateur. L’écriture d’un message passe par HTTP, sa livraison asynchrone par la socket. Un client doit pouvoir rapprocher ces deux représentations et signaler une erreur avec un identifiant de requête. La CI rapproche les opérations décrites des routes exposées et valide des exemples de réponses et de trames. Les schémas historiques de `packages/contracts` restent utiles pour relire les essais R01. Les deux contrats du dossier d’architecture décrivent l’interface de la cible. [OpenAPI](../architecture/api/openapi.yaml) · [AsyncAPI](../architecture/api/asyncapi.yaml) · [Contrats historiques](../../packages/contracts/schemas/openapi.json) · [Test de conformité](../../tests/integration/conformance.test.ts)

### 5.2 Comptes, groupes et reprise de la messagerie

L’inscription crée un compte local. L’utilisateur peut se connecter, modifier son profil et rechercher un contact par identifiant public. Pour un compte importé, le serveur vérifie l’ancienne empreinte scrypt et la remplace par Argon2id après authentification. L’import exclut les sessions, l’historique des appels et les abonnements Push. Dans un groupe, le propriétaire peut notamment ajouter un membre, nommer un modérateur ou transférer la propriété. Un modérateur peut retirer un membre simple. Le rôle d’administration globale permet d’agir sur un compte, sans accorder de droit de lecture des conversations privées. [Identité](../../apps/api/src/modules/identity/application.ts) · [Import des données](../../db/import-demo.mjs) · [Règles de groupe](../../apps/api/src/modules/groups/domain.ts) · [Matrice de droits](../../tests/integration/groups/access-matrix.test.ts)

SSE a été étudié pour la diffusion, mais la WebSocket existante traite sur le même canal abonnements, désabonnements et acquittements. Une socket par onglet reçoit les événements personnels et ceux du fil auquel l’utilisateur s’abonne. Le client conserve la dernière séquence appliquée, acquitte les événements et se réabonne avec `afterSeq`. Il utilise la cadence annoncée dans la trame d’accueil pour les échanges `ping` et `pong`. Lorsqu’il reçoit `resync_required`, il relit les pages du journal par HTTP avant de reprendre l’abonnement. Cela couvre notamment le cas d’un onglet dont le retard est plus important que le lot que peut renvoyer la socket. Les tests exercent aussi les événements personnels lors d’une reconnexion et d’une interruption de la connexion SQL d’écoute. [Client temps réel](../../apps/web/src/realtime.ts) · [Test d’intégration WebSocket](../../tests/integration/messaging/websocket.test.ts) · [Vue de reprise](../architecture/svg/06-reconnexion.svg)

### 5.3 Appels et conférences

Dans un direct, l’initiateur choisit audio ou vidéo et l’autre compte reçoit une invitation. L’acceptation lie la participation à une session. Seule la session qui participe peut transmettre au correspondant une offre, une réponse ou un candidat ICE pour cet appel actif. Les pistes WebRTC sont chiffrées en DTLS-SRTP entre navigateurs, y compris via TURN. En conférence, le SFU termine ce chiffrement. Le client sait couper le micro, gérer la caméra et demander une nouvelle offre ICE en cas de difficulté. Pour partager un écran à deux, il demande une capture au navigateur et remplace la piste vidéo envoyée. L’arrêt du partage restaure la piste de caméra si elle existe. Le test automatisé produit les images à partir d’un canevas. La sélection d’une fenêtre physique demeure à exercer. [Service d’appel](../../apps/api/src/modules/calls/application.ts) · [Client d’appel](../../apps/web/src/calls.ts) · [Parcours navigateur](../../tests/e2e/cible-calls.spec.ts)

Un appel ouvert dans une conversation de groupe utilise LiveKit. L’API contrôle l’appartenance, l’état de l’appel et la session qui a rejoint, puis délivre une admission signée pour cette salle, valable 60 secondes. Le client charge le SDK à la première conférence, publie micro et caméra et affiche les pistes des participants. Une piste d’écran peut être publiée séparément. Lors du retrait d’un membre, le serveur enregistre les opérations à transmettre au SFU, dont une seconde éviction après expiration de la dernière fenêtre d’admission. L’appel au service d’administration média peut essayer l’autre nœud. La recette en ligne a effectivement observé le retrait en conférence. Elle ne donne pas une borne mesurée de délai de révocation. [Règles d’appel](../../apps/api/src/modules/calls/domain.ts) · [Adaptateur LiveKit](../../apps/api/src/modules/calls/adapters/out/livekit.ts) · [Client de conférence](../../apps/web/src/conference.ts) · [E32] · [E37]

### 5.4 Pièces jointes et notifications

Pour joindre un fichier, le client déclare nom, taille, type et empreinte SHA-256. L’API autorise un membre à déposer dans Cloud Storage un objet d’au plus 25 Mio, parmi PNG, JPEG, PDF et texte. L’URL d’envoi valable dix minutes autorise la création. À la confirmation, le serveur relit l’objet, vérifie taille, type et empreinte puis le rend disponible. Le message peut alors le référencer. Un membre qui demande la lecture reçoit une URL de téléchargement valable deux minutes. Le nettoyage traite également les dépôts abandonnés et les fichiers confirmés restés sans message. Son exécution complète et les expirations restent à vérifier en cible. [Service et vérification](../../apps/api/src/modules/files/application.ts) · [Signatures Cloud Storage](../../apps/api/src/modules/files/adapters/out/gcs.ts) · [Cycle de vie](../../infra/gcp/README.md) · [E32]

Web Push complète la socket lorsque l’onglet est fermé. Le navigateur inscrit un abonnement rattaché à une session. Les réplicas se partagent le travail de l’outbox pour les événements de message et d’invitation. Avant l’envoi, le service revérifie l’appartenance et la validité de la session. Une invitation déjà terminée ou expirée perd son utilité. Les erreurs temporaires peuvent donner lieu à une nouvelle tentative, un abonnement devenu invalide est retiré. Le service worker traite la notification côté navigateur. La recette du 27 novembre utilise un abonnement réel du service Push de Chrome. La remise avec Firefox reste à vérifier. [Traitement des notifications](../../apps/api/src/modules/notifications/application.ts) · [Service worker](../../apps/web/sw/sw.js) · [Test multi-réplicas](../../tests/integration/notifications/push.test.ts) · [E32]

### 5.5 Console du webmaster

La page `/administration` présente des agrégats d’activité, les alertes, l’état des machines, les versions servies, la dernière sauvegarde SQL réussie et les échéances des certificats. Le client peut afficher qu’une source de données est indisponible. Les commandes sur les comptes et le journal d’audit sont distincts du contenu des conversations. Un redémarrage demande la confirmation du nom de la VM et du mot de passe. Pour une VM applicative ou un SFU, le pair doit être sain. Un verrou en base coordonne les demandes entre réplicas, conserve une issue incertaine et permet de rapprocher la demande du démarrage finalement observé. En ligne, les essais attestent les refus d’accès. Le parcours privilégié complet et le redémarrage réel depuis la console restent à vérifier. [Interface](../../apps/web/src/AdminPanel.tsx) · [Opérations](../../apps/api/src/modules/operations/application.ts) · [Migration du verrou](../../db/migrations/007_operations.sql) · [E35]

## 6. Infrastructure, déploiement et livraison

### 6.1 Construire et retrouver un environnement

Terraform décrit le réseau, les groupes et modèles de VM, le répartiteur, les services de données, la supervision, les secrets et la tâche de migration. La configuration d’amorçage installe les conteneurs propres à chaque rôle. L’état Terraform réside dans un bucket privé et versionné. L’exploitant prépare les identités et accès nécessaires, examine le plan puis l’applique manuellement. Il gère aussi le certificat du domaine et son renouvellement. Le DNS de l’école a imposé la réutilisation d’une adresse régionale réservée. Cette contrainte explique le choix du répartiteur régional et la pose du certificat par l’équipe. Le relais utilise un nom distinct pour lequel la validation du certificat est possible. [Procédure GCP](../../infra/gcp/README.md) · [Configuration du domaine](../../infra/gcp/domaine.tf) · [Scripts d’amorçage](../../infra/gcp/vm/) · [E31]

Le profil local et le banc répondent à deux besoins de reproduction différents. La commande `make dev` lance l’application historique sur stockage JSON. La commande `make up` lance la composition locale avec ses prérequis Docker. Le fichier Compose associe une tâche de migration, la base, l’API, le client, le média et la supervision. Les fichiers OpenTofu et Ansible du mandat initial donnent une amorce d’installation sur VM, sans constituer la procédure complète de construction de la production. Le plan sans changement observé début décembre atteste la concordance sur le périmètre Terraform suivi. Une reconstruction intégrale chronométrée depuis un projet cloud vierge n’est pas consignée. [Commandes du projet](../../Makefile) · [Banc Compose](../../infra/compose/docker-compose.yml) · [Référence OpenTofu](../../infra/tofu/main.tf) · [Playbook](../../infra/ansible/site.yml) · [E38]

### 6.2 Vérifier la révision, produire les images, approuver

Avant la fusion sur `main`, une pull request et deux contrôles CI réussis sont obligatoires, y compris pour les administrateurs. Le premier vérifie notamment les dépendances, les contrats, les frontières du code, les builds et les tests. Le second construit les images, exerce la migration et le démarrage de l’API puis analyse les images API et Nginx. Une revue de code par un tiers reste facultative. Le dépôt GitHub est public et son passage en privé est différé jusqu’à l’activation de GitHub Pro via l’offre étudiante, car l’essai sur GitHub Free a désactivé en privé la protection de `main` et l’approbation de livraison. [CI](../../.github/workflows/r01.yml) · [Protection de branche](../../infra/github/README.md) · [E38] · [E39]

Le workflow de livraison vérifie la réussite de la dernière tentative de CI de type *push* pour le SHA exact de `main`, y compris lors d’une relance manuelle. Le job de publication obtient une identité fédérée via OIDC et Workload Identity Federation. Il utilise une empreinte des sources pour retrouver une image déjà construite, ou la construit si elle manque. Il analyse l’image retenue avant publication puis transmet au job suivant son digest dans Artifact Registry. Un digest identifie le contenu effectif de l’image, alors que le SHA Git identifie les sources du dépôt. Les deux informations permettent à l’exploitant de remonter du conteneur actif au candidat vérifié. [Workflow de livraison](../../.github/workflows/images.yml) · [Publication](../../infra/gcp/cd/publish.sh) · [Tests de publication](../../tests/ops/cd-publication.test.mjs)

Le job qui agit sur la cible attend une approbation humaine dans l’environnement GitHub `cible`, puis utilise une identité distincte de celle de publication. Les livraisons sont sérialisées. Une version dépassée pendant l’attente de l’approbation est écartée. Si les deux VM attestent déjà les digests demandés, le script évite une migration et un redémarrage. Pour une version différente, il fait appliquer les migrations par un job Cloud Run sur connexion privée en TLS avec vérification de l’autorité de certification. Les secrets sont dans Secret Manager. Le rôle SQL de migration est distinct du rôle d’accès aux données de l’API. Le runner mémorise les fichiers appliqués et exécute chaque nouvelle migration dans une transaction. [Workflow](../../.github/workflows/images.yml) · [Script de déploiement](../../infra/gcp/cd/deploy.sh) · [Runner SQL](../../db/migrate.mjs) · [E34]

### 6.3 Canari par zone et retour arrière

Pendant la transition, une ancienne et une nouvelle version peuvent traiter des requêtes sur la même base. Les migrations précédant une livraison doivent rester compatibles avec les deux versions. Terraform conserve la propriété du modèle d’instance. Le CD place les digests dans les paramètres communs du groupe et déclenche la mise à jour d’APP-A seule. Le canari est donc une VM dans une zone. Le script contrôle le nouveau démarrage, les empreintes des conteneurs actifs, la santé du groupe, celle du backend vu par le répartiteur et le point de santé public. Il exige 90 secondes de santé stable avant d’engager APP-B. Une évolution du modèle lui-même relève d’un plan Terraform suivi d’un amorçage ordonné. [Script](../../infra/gcp/cd/deploy.sh) · [Répartition des responsabilités](../../infra/gcp/README.md) · [E34] · [E35]

Si la première zone échoue, le script prévoit de remettre APP-A aux digests précédents. Si la seconde échoue, il commence par APP-B, en vérifie la santé puis revient sur APP-A. La base conserve les migrations compatibles. Les tests de livraison simulent ces échecs et un backend tardant à redevenir sain. Un retour arrière effectivement provoqué en production reste à vérifier. Un retour vers la démo historique demanderait en outre de réconcilier les écritures effectuées depuis la bascule. [Scénarios de déploiement](../../tests/ops/cd-cible.test.mjs) · [Runbook GCP](../../infra/gcp/README.md) · [E31] · [E37]

## 7. Sécurité et vie privée

### 7.1 Des menaces aux contrôles

Le modèle de menaces retient le vol de session, les requêtes provenant d’une origine tierce, la lecture d’un fil privé, le maintien indu d’un accès média, les fichiers de contenu inattendu, la fuite d’informations de diagnostic et les dépendances vulnérables. Les biens à protéger sont les comptes et leurs sessions, les conversations, les fichiers, les communications en transit et les données conservées. Les contrôles s’appliquent aux échanges du navigateur avec la passerelle ou le stockage objet et aux échanges de l’API avec la base ou la salle média. L’appartenance doit être vérifiée pour chaque ressource et de nouveau lorsqu’un abonnement ouvert continue à livrer des événements. [Modèle de menaces](../security/threat-model.md) · [Étude de sécurité](../etudes/securite.md) · [Dossier d’architecture](../architecture/dossier-architecture.md)

Les nouveaux mots de passe utilisent Argon2id. L’API émet pour 24 heures une session opaque et n’en conserve que l’empreinte en base. Le navigateur reçoit un cookie HttpOnly, Secure et SameSite=Lax. Les mutations authentifiées exigent un contrôle d’origine et un jeton CSRF lié à la session. Nginx vérifie la session avant les routes protégées et remplace l’identité transmise dans les en-têtes. Fastify revérifie les droits sur la ressource. Le 27 novembre, l’équipe a reconnu la session sur douze requêtes réparties entre les deux VM puis observé son refus sur les deux après révocation. Une mutation sans CSRF et une identité forgée par en-tête ont également été refusées. [Sécurité de session](../../apps/api/src/platform/security.ts) · [Hachage](../../apps/api/src/modules/identity/adapters/out/passwords.ts) · [Recette du 27 novembre](../etudes/recette-cible.md) · [E32]

### 7.2 Contrôles négatifs et résultats

| Risque exercé | Contrôle en place | Résultat et domaine de validité |
|---|---|---|
| Lecture indue ou droits périmés | Contrôle de session et d’appartenance pour historique, socket, fichier et appel | Lecture refusée au tiers, sortie du membre retiré de la conférence dans la recette. [E32] · [E37] |
| Modification d’un fichier ou du droit de transfert | Stockage privé, signature courte, création unique, empreinte et contrôle du contenu | Refus observés pour accès tiers, signature altérée, contenu mensonger, dépassement de taille et nouvel usage du lien de dépôt. [Recette](../etudes/recette-cible.md) · [E32] |
| Administration indue | Rôle global contrôlé au serveur et opérations privilégiées auditées | Sur six routes, 401 à l’anonyme et 403 au compte ordinaire, y compris tentative d’auto-attribution du rôle. [E35] · [E37] |
| Tentatives de connexion répétées | Limitation par adresse à la passerelle de chaque VM | Sur 120 tentatives, 57 refus le 27/11 et 77 le 30/11. L’essai utilise plusieurs adresses de sortie. [Recette](../etudes/recette-cible.md) |
| Communication SQL en clair | Connexion chiffrée exigée | Les 1er et 2/12, tentative en clair refusée, TLS 1.3 accepté. L’alerte initiale sur ce point a été écartée par vérification. [E38] |

Le 23 novembre, l’audit de la V1.0 a établi que les souscriptions temps réel étaient insuffisamment contrôlées. La correction doit couper les livraisons à la personne retirée et les maintenir pour les membres restants. La suite actuelle exerce ces droits avec PostgreSQL. L’exemple du guide d’étude inclut aussi un ancien test Fastify en mémoire qui référence des modules retirés et ne figure plus dans la suite CI. [Audit historique](audit-livraison.md) · [E07] · [E14] · [Test actuel du temps réel](../../tests/integration/messaging/websocket.test.ts) · [Guide du banc](../etudes/README.md) · [Suite CI](../../scripts/test.mjs)

### 7.3 Validation de la chaîne logicielle et limites

L’audit de dépendances et Trivy sont exécutés dans la CI. Le 27 novembre, le journal relève qu’une option d’audit masquait des échecs et qu’une image non analysée en pull request a ensuite bloqué la publication. Le workflow corrigé analyse le dépôt et les images, et un test de garde vérifie que le contrôle peut réellement échouer. Le gabarit d’étude prévoit de rapprocher chaque constat de la révision, de la version des outils, du code de sortie et de son examen. Le nombre de constats validés par gravité pour la campagne sur banc reste **non mesuré**. [E33] · [Workflow CI](../../.github/workflows/r01.yml) · [Test de garde](../../tests/ops/ci-gardes.test.mjs) · [Gabarit de sécurité](../etudes/securite.md)

Les résultats d’accès concernent les rôles, routes, fichiers et moments essayés. Une empreinte permet de contrôler l’intégrité du transfert. La vérification du type et de la taille ne donne pas un verdict général sur l’innocuité d’un document. De même, un refus d’administration ne valide pas le parcours autorisé de bout en bout. Le protocole ZAP prévu sur banc est passif et sans session. Les contrôles authentifiés demandent des tests distincts. La campagne ZAP n’a pas été réalisée. Les rapports détaillés restent privés et les écarts d’exploitation connus sont suivis dans un registre interne. [Modèle de menaces](../security/threat-model.md) · [Protocole du banc](../etudes/README.md) · [E33] · [E35]

## 8. Tests et validation

### 8.1 Du contrat à l’utilisateur

Les tests de contrat contrôlent schémas, exemples valides et erreurs. Les tests de domaine, de structure et d’outillage isolent les régressions. En intégration, la CI fournit PostgreSQL 17 pour exercer concurrence, pagination, droits des groupes, sessions, import et rôle SQL applicatif. Le test de passerelle lance Nginx dans un conteneur avec des services amont de test. La CI valide la configuration Compose, puis un job distinct éprouve migration et démarrage de l’image API. [Suite exécutée](../../scripts/test.mjs) · [Intégration](../../tests/integration/) · [Test Nginx](../../tests/ops/edge-contract.test.mjs) · [CI](../../.github/workflows/r01.yml)

Playwright exécute Chromium avec des contextes séparés, un seul worker et des sources média simulées. Les parcours couvrent notamment direct, groupe, tiers, vue mobile, redémarrage, partage de piste, rattrapage paginé, absence de réponse au heartbeat et écrans d’administration. Le stockage objet et certaines opérations cloud sont simulés sur le banc. La remise Push par un fournisseur et l’ouverture d’une salle après arrêt d’un SFU disposent de recettes complémentaires en ligne. [Configuration Playwright](../../playwright.config.ts) · [Adaptateurs de banc](../../tests/e2e/support/api-local.ts) · [Parcours](../../tests/e2e/) · [E31] · [E32]

### 8.2 Résultats datés et interprétation

| Date et terrain | Situation exercée | Observation |
|---|---|---|
| 23/11, runner PostgreSQL 17 | Configuration Compose et deux passages du runner de migration | Onze tests réussis, aucun ignoré, puis échec explicite de la recette globale encore incomplète. [E06] |
| 23/11, injection HTTP et temps réel | Relecture du journal puis rattrapage d’un abonnement | 125 événements en deux pages par HTTP. Dans l’essai WebSocket, 20 événements rattrapés en ordre. [E13] · [E14] |
| 23/11, Chromium avec PostgreSQL | Un participant hors ligne au moins 15 s, 20 envois, reconnexion puis redémarrage de l’API | Parcours réussi et historique retrouvé. Le redémarrage concerne le processus de banc. [E17] · [Extrait CI](preuves/45202274116/extrait.txt) |
| 25/11, Chromium sur runner | Appel avec périphériques simulés | Délai de 60 s dépassé. Après correction de l’autorisation des périphériques de test, 17 tests et trois parcours navigateur réussis. [E23] · [E24] |
| 30/11, site public | Contrôles d’API puis parcours média, fichiers et Push | 16 contrôles d’API réussis et parcours attendus observés après livraison. [E37] |

L’arrêt d’une VM applicative a provoqué quatre échecs sur 295 requêtes, avec recréation de la VM en sept minutes. Une mise à jour progressive antérieure au canari actuel avait donné 775 réponses de santé sans échec. Après arrêt d’un SFU, une nouvelle salle a pu s’ouvrir sur son pair. La durée d’interruption d’un appel actif, la bascule SQL sous trafic et la reconnexion en production après changement de réseau restent à vérifier. [Relevé des 26 et 27 novembre](../etudes/recette-cible.md) · [E31]

Les scripts et sorties brutes des recettes en ligne ne sont pas versionnés. Le relevé date les observations, sans identifier le SHA exact de la bascule ni des essais du 27 novembre. Les effectifs historiques concernent les suites de leur révision. La commande de réception `make verify` conserve une sortie non nulle aux niveaux `core` et `full` pour les critères R01 incomplets. [Journal](journal-des-preuves.md) · [Script de réception](../../scripts/verify.mjs) · [Relevé en ligne](../etudes/recette-cible.md)

## 9. Performance et optimisation

### 9.1 Mesures disponibles

Le 27 novembre, la livraison d’un message à six sockets derrière le répartiteur a pris **316 ms** selon le relevé. Il s’agit d’un envoi, sans série de répétitions ni montée en charge. Pendant des appels à deux, le badge indiquait **506 kbit/s en direct** et **496 kbit/s via le relais**. En conférence à trois, chaque participant a reçu deux flux vidéo et les débits affichés allaient de **885 à 1 415 kbit/s**. Ces observations attestent un transfert et l’existence d’une mesure côté client dans les conditions essayées. L’écart entre les deux valeurs d’appel ne permet pas de quantifier un surcoût systématique de TURN. [Recette du 27 novembre](../etudes/recette-cible.md) · [E32]

Le statut **non mesuré** s’applique aux p95 REST et livraison sous charge, au débit soutenu, au nombre maximal de sockets ou de salles, à la ressource limitante et au coût par unité de capacité. Les rafales de connexion exercent la limitation des accès. Les sondes de livraison suivent la disponibilité du frontal. [Gabarit de charge et dimensionnement](../etudes/charge-ressources.md) · [E33] · [E37]

### 9.2 Comment interpréter le banc prévu

Le scénario k6 prépare deux comptes et un direct sur un banc isolé. Un utilisateur virtuel lit l’historique, ouvre et abonne une socket, envoie un message avec une clé unique et attend l’événement correspondant. Les paliers par défaut sont de un, deux puis trois utilisateurs virtuels pendant 45 secondes chacun. Les seuils configurables par défaut sont un p95 REST inférieur à 500 ms, un p95 de livraison inférieur à 1 000 ms et moins de 1 % d’erreurs par catégorie. Ce sont des conditions d’essai. Le mandat de départ prévoyait aussi des paliers plus élevés, des répétitions et la comparaison d’une puis de deux API à ressources totales constantes. Ces campagnes n’ont pas été exécutées. [Scénario k6](../../tests/load/chatisen.js) · [Protocole](../etudes/README.md) · [Objectifs P01 à P04](../../ARCHITECTURE-ChatISEN.md)

La synthèse sépare erreurs REST, échecs WebSocket et parcours sans événement attendu. Le percentile de livraison ne porte que sur les événements reçus. Le taux d’erreur rend visibles les livraisons absentes. Le chronomètre part du POST et inclut le traitement côté générateur, qui lit l’événement après le retour du POST synchrone. Le délai jusqu’à l’acquittement instrumenté par l’API et le délai jusqu’à l’affichage effectif dans un navigateur ont encore d’autres bornes. Ces trois mesures répondent à des questions distinctes. [Synthèse des paliers](../../tests/load/synthese.mjs) · [Protocole de mesure](../etudes/README.md) · [Métriques API](../../apps/api/src/platform/metrics.ts)

Pour le média, le protocole prévoit d’exercer le SFU avec un éditeur vidéo et trois abonnés, puis de relever pistes, erreurs et ressources. Pour le dimensionnement, il prévoit de rapprocher sur les mêmes intervalles UTC CPU, mémoire, connexions SQL et trafic TURN. L’optimisation consisterait à modifier un seul paramètre puis à rejouer le même palier avec le même média. Les images d’exécution ont été allégées le 27 novembre, mais aucun rapport avant/après ne chiffre ici un gain de délai ou de capacité pour l’utilisateur. Le dossier ne permet donc pas de désigner un goulot d’étranglement ni de justifier un changement de taille de VM par une mesure. [Protocole SFU](../etudes/README.md) · [Tableau avant/après](../etudes/charge-ressources.md) · [E33]

## 10. Supervision et exploitation

### 10.1 Lire un incident à plusieurs niveaux

Une sonde externe Cloud Monitoring interroge le point de santé du frontal toutes les 60 secondes. Sur le réseau d’exploitation, Prometheus collecte des séries de l’API, des hôtes et de la couche média. Grafana est provisionné depuis le dépôt et accessible par tunnel IAP. Le tableau de bord permet de rapprocher erreurs et latence HTTP, nombre de sockets, délai entre création du message et acquittement, âge du travail non traité dans l’outbox et échecs Push. Le compteur d’appels à deux classe la première route ICE observée. Il ne représente donc pas chaque changement de chemin ultérieur. Les labels de route et de statut permettent l’agrégation sans publier les identifiants des conversations. [Métriques](../../apps/api/src/platform/metrics.ts) · [Tableau Grafana](../../ops/monitoring/grafana/provisioning/dashboards/chatisen.json) · [Supervision GCP](../../infra/gcp/monitoring.tf)

Le 27 novembre, 11 cibles Prometheus sur 11 répondaient, quatre règles étaient chargées et aucune alerte n’était active. Les règles versionnées couvrent une API indisponible, l’absence de toute API disponible, coturn et les SFU. Une collecte en échec se diagnostique d’abord en confrontant la sonde externe, la disponibilité des cibles et les séries métier. Par exemple, un frontal joignable et un âge croissant de l’outbox orientent vers le traitement différé des événements. Le déclenchement suivi de la réception d’une alerte réelle par un destinataire externe reste à vérifier. [Règles Prometheus](../../ops/monitoring/alerts.yml) · [Procédures GCP](../../infra/gcp/README.md) · [E32] · [E38]

Les six VM envoient leurs journaux à Cloud Logging. Le diagnostic filtre les informations sensibles et conserve des champs bornés pour l’erreur et sa cause. Le routage cible un bucket régional avec une rétention configurée de 30 jours. Pour suivre une requête qui atteint l’API, un même `requestId` peut être recherché dans les lignes du proxy et du serveur. Cette corrélation a été observée localement le 28 novembre. Le filtre des journaux du répartiteur a été étendu aux règles du domaine et appliqué le 2 décembre. La recherche d’une entrée de bout en bout dans le bucket régional et la vérification de la rétention effective restent à réaliser. [Journalisation API](../../apps/api/src/platform/logging.ts) · [Agent de collecte](../../infra/gcp/vm/ops-agent.yaml) · [Routage](../../infra/gcp/monitoring.tf) · [E34] · [E38]

### 10.2 Sauvegarder et remettre en service

Cloud SQL est configuré pour les sauvegardes et la restauration à un instant donné. Les 26 et 27 novembre, l’équipe a restauré une copie isolée et obtenu **14 contrôles de contenu concordants sur 14**. Le runbook de reprise prévoit un clone distinct, une connexion en lecture seule et la comparaison d’empreintes sur les écritures antérieures au point choisi. Le RPO se mesure sur les dernières écritures effectivement visibles, ce qui suppose du trafic dans la fenêtre. Le chronométrage prévu pour le RTO va de la demande de clone aux lectures vérifiées. Ni ce temps ni le délai complet de remise à disposition du service n’ont été publiés. La vérification SQL ne couvre pas à elle seule la restauration des objets associés aux fichiers. [Script PITR](../../infra/gcp/ops/pitr.sh) · [Runbook](../../infra/gcp/README.md) · [E31]

Pour la supervision, le runbook prévoit le remplacement de la VM par Terraform, le reprovisionnement de Grafana et de Prometheus, puis la vérification des cibles. L’historique conservé sur le disque local et les modifications de tableaux hors provisioning demandent une attention distincte. Le temps de reprise de la supervision reste non mesuré. Le runbook GCP couvre également l’échéance du certificat du site, le contrôle des versions actives et les opérations sur les VM. Le guide de sauvegarde par dump chiffré et le runbook Compose concernent le profil local. [Reprise de la cible](../../infra/gcp/README.md) · [Sauvegarde du profil PostgreSQL local](../../ops/backup/README.md) · [Installation du banc](../runbooks-install.md)

## 11. Données et intelligence artificielle

### 11.1 De l’appel à un jeu de données exploitable

Le navigateur lit les statistiques WebRTC environ toutes les cinq secondes. Il calcule les variations de paquets et d’octets reçus entre deux lectures, relève gigue, RTT et type de candidat, met à jour le badge et envoie les mesures par lots de six, puis le reliquat en fin d’appel. Le module `quality` vérifie la participation à l’appel, la structure, les bornes et les doublons. La recette du 27 novembre atteste un affichage et des mesures enregistrées. Elle ne contient pas de corpus d’appels indépendants étiquetés. Les agrégats d’activité de la console et les séries d’exploitation peuvent situer le contexte d’un essai. L’export d’étude sélectionne exclusivement les fenêtres de qualité des appels de banc désignés. [Collecte client](../../apps/web/src/quality.ts) · [Ingestion](../../apps/api/src/modules/quality/application.ts) · [Export](../../analysis/export_quality.py) · [E32]

Le protocole compare des appels directs et relayés en conditions de référence, puis sous délai, perte ou débit imposé sur un banc Linux. L’opérateur consigne les intervalles UTC et le scénario indépendamment de la mesure. L’export conserve des temps relatifs et des pseudonymes HMAC, propres à la campagne et, pour le participant, à l’appel. Il exclut messages, médias, adresses réseau et dates absolues. La phase de transition entre deux états doit être écartée ou laissée sans étiquette. Le validateur refuse notamment les doublons d’une même fenêtre et le mélange des sources mesurées et synthétiques. [Protocole de qualification](../etudes/README.md) · [Profils réseau de banc](../../tests/load/netem.sh) · [Format et validation](../../analysis/quality_csv.py)

### 11.2 Statistique descriptive et détection

L’analyse descriptive agrège d’abord par appel et par chemin, de sorte qu’un appel long n’ait pas davantage de poids dans la moyenne du groupe. Elle calcule distributions, écarts entre direct et relais et corrélations de Pearson, avec un intervalle par rééchantillonnage des appels. Des paquets reçus et perdus tous deux nuls rendent le taux de perte indéfini. Le client remplace une gigue ou un RTT manquant par zéro à la transmission. Un appel qui échoue avant la première fenêtre disparaît des statistiques si l’opérateur ne le consigne pas séparément. Présenter les effectifs et les trous de collecte est donc indispensable pour interpréter une distribution. [Analyse descriptive](../../analysis/study.py) · [Dictionnaire et limites](../etudes/qualite-donnees-ia.md)

Le prototype hors ligne compare une règle à seuils et une régression logistique. La référence signale une perte supérieure à 8 %, un RTT supérieur à 400 ms ou une fenêtre sans paquet reçu. Le modèle utilise pertes, gigue, RTT, logarithme du débit et absence de paquets. Environ 30 % des appels étiquetés sont réservés au test. Les fenêtres d’un appel restent ensemble. Chaque lot doit contenir les deux classes. La normalisation utilise les seules données d’apprentissage. Les sorties prévues sont la précision, le rappel, le F1 et les quatre cases de la matrice de confusion. [Détecteur et évaluation](../../analysis/anomaly.py) · [Tests de l’étude](../../analysis/test_quality.py)

**Sur données réelles, le gain du classifieur reste non mesuré.** Il manque une comparaison qualifiée direct/relais ainsi que les scores des deux méthodes. Le générateur synthétique sert à vérifier le fonctionnement du traitement hors ligne. Le mandat initial demandait si les quinze dernières secondes pouvaient anticiper une dégradation dans les dix secondes suivantes. Le modèle disponible classe la fenêtre observée avec l’étiquette de son intervalle. Une prédiction à horizon futur exigerait un décalage entre observations et cible ainsi qu’une évaluation temporelle. Elle n’a pas été réalisée. Le badge utilisé en appel conserve son calcul déterministe. [Question initiale](../../ARCHITECTURE-ChatISEN.md) · [Générateur synthétique](../../analysis/generate_synthetic.py) · [Résultats à renseigner](../etudes/qualite-donnees-ia.md) · [E33]

## 12. Bilan et perspectives

**La bascule a porté sur l’adresse, avec DNS inchangé.** Le 27 novembre à 00 h 20, l’équipe a réaffecté au répartiteur l’adresse régionale déjà connue de l’école. La coupure a duré environ 1 min 30. L’import des comptes et des conversations a préservé un historique utilisable après bascule. Conserver le nom public a simplifié la transition côté navigateur, mais le retour vers la démo aurait demandé de traiter les nouvelles écritures. [E31] · [Procédure de migration](../architecture/dossier-architecture.md)

**Une VM saine peut encore être absente du chemin utilisateur.** La première livraison approuvée a terminé en neuf minutes, avec 14 réponses 503 sur 166 sondes, soit environ 45 secondes de coupure. APP-B avait redémarré avant que le répartiteur ne serve de nouveau APP-A. Après ajout du contrôle de santé du backend et de l’attente stable, la livraison suivante a donné 498 contrôles depuis six régions sans échec, et aucun 5xx compté au répartiteur. Le 30 novembre, les 219 mesures pendant la livraison n’ont relevé aucun échec. La fréquence des sondes et le faible trafic laissent possibles des interruptions brèves entre deux observations. [E34] · [E35] · [E37]

**Une livraison peut échouer avant le premier changement applicatif.** La suppression d’un droit d’écriture au registre avait aussi privé le déploiement d’une lecture nécessaire à la mise à jour du job de migration. L’arrêt est intervenu avant toute modification des VM ou de la base. La correction conserve la lecture requise. De même, le blocage d’une publication par un scan d’image a conduit à avancer ce contrôle dès la pull request. Enfin, lorsque l’approbation par navigateur a échoué le 30 novembre, l’autorisation explicite donnée pour cette seule livraison a été enregistrée en ligne de commande. [E33] · [E35] · [E37]

Les quatre auditeurs des 1er et 2 décembre ont distingué les observations de production des dispositions présentes dans le code. L’équipe a corrigé la protection de branche et le filtre des journaux du répartiteur. Les prochaines validations qui changeraient le bilan sont une reprise d’appel et de messagerie sur deux réseaux, un retour arrière avec contrôle des écritures, une alerte reçue et une restauration chronométrée. Pour décider d’une évolution d’infrastructure ou d’un usage de l’IA, il manque respectivement des mesures de saturation et un corpus qualifié d’appels indépendants. [E38] · [Relevé et réserves](../etudes/recette-cible.md) · [Études](../etudes/README.md)

## 13. Démonstration finale

**Scénario proposé pour dix minutes.** Préparer trois profils de navigateur indépendants, deux correspondants avec micro et caméra, une pièce jointe de test, la vue d’architecture et le tableau de bord accessible à l’exploitant. Utiliser exclusivement des comptes et du contenu de démonstration. Les actions ci-dessous sont à réaliser devant le jury. Les références donnent les observations déjà acquises. [Conducteur initial](../demo/conducteur.md) · [Recette en ligne](../etudes/recette-cible.md)

| Temps | Action montrée | Observation attendue |
|---|---|---|
| 0–1 min | Ouvrir le domaine, situer les deux zones sur la vue globale, inscrire ou connecter le premier compte. | Entrée HTTPS et profil associé à la session. [E31] · [E32] |
| 1–3 min | Rechercher le second compte, envoyer un message privé, répondre puis recharger le fil. Créer un groupe et inviter le troisième compte. | Réception immédiate, historique conservé et distinction entre direct et groupe. [E17] · [E32] |
| 3–5 min | Depuis le direct, appeler en voix, vérifier le son distant, raccrocher puis appeler en vidéo. Montrer la caméra distante et le badge de qualité. | Réception observable des pistes, lecture du chemin et du débit quand ils sont disponibles. [E32] · [E37] |
| 5–7 min | Ouvrir la conférence à trois, vérifier les pistes reçues et joindre le fichier de test dans le groupe. | Diffusion multiparticipant. Relever si les pistes continuent pendant le transfert. [E37] |
| 7–8 min | Télécharger le fichier depuis le second compte. Retirer le troisième participant, constater sa sortie de salle et tenter une nouvelle demande de lecture avec sa session. | Restitution du fichier au membre et refus d’un nouvel accès au tiers. [E32] |
| 8–9 min | Afficher les séries de sockets, de messages et de livraison. Rapprocher le signal observé du message de démonstration sans afficher son contenu dans les journaux. | État opérationnel visible, avec lecture d’agrégats sur la fenêtre courante. [E32] · [E34] |
| 9–10 min | Présenter les 14 comparaisons PITR puis le tableau de charge et la fiche IA. | Une restauration déjà exercée, et deux évaluations dont les résultats expérimentaux restent à produire. [E31] · [E33] |

Si une piste manque pendant la démonstration, consigner le résultat, puis montrer le relevé daté du 30 novembre. L’extrait CI documente la reprise après vingt envois hors ligne. Le dépôt ne consigne pas de démonstration finale devant jury. [E17] · [E37] · [Conducteur](../demo/conducteur.md)

## Annexe A. Livrables et travaux d’ingénierie

Les numéros reprennent les treize travaux du sujet. [Briefing officiel](../../ChatISEN%20-%20Project%20Briefing.pdf)

| Livrable | Travaux d’ingénierie | Fichiers et état |
|---|---|---|
| Spécification | 1. Besoins · 2. Contraintes | [Spécification](../specification.md), matrice du chapitre 2 et [critères actuels](../architecture/dossier-architecture.md). |
| Justification | 3. Recherche · 4. Comparaison · 5. Conception · 6. Choix technologiques | [ADR](../adr/001-choix.md), [essais initiaux](../technical-spikes.md) et [vues versionnées](../architecture/README.md). |
| Application | 7. Implémentation et intégration · 9. Infrastructure et déploiement | [API](../../apps/api/src/app.ts), [client](../../apps/web/src/main.tsx), [migrations](../../db/migrations/) et [livraison GCP](../../infra/gcp/README.md). |
| Tests | 8. Automatisation et validation | [Suites](../../tests/), [extraits](preuves/), [recette en ligne](../etudes/recette-cible.md). |
| Sécurité | 10. Évaluation de sécurité | [Menaces](../security/threat-model.md), [tests d’accès](../../tests/integration/groups/access-matrix.test.ts), [étude de banc à compléter](../etudes/securite.md). |
| Performance | 11. Évaluation et optimisation | [Scénario](../../tests/load/chatisen.js) et [rapport de campagne non renseigné](../etudes/charge-ressources.md). |
| Exploitation | 12. Supervision et évaluation opérationnelle | [Supervision](../../ops/monitoring/) et [procédures de reprise](../../infra/gcp/README.md). |
| Données et IA | Investigation transversale | [Traitements](../../analysis/) et [évaluation sur données réelles à réaliser](../etudes/qualite-donnees-ia.md). |
| Rapport et démonstration | 13. Documentation technique et démonstration finale | Présent rapport, chapitre 13 et [conducteur du dépôt](../demo/conducteur.md). |

## Annexe B. Glossaire

- **ICE, STUN, TURN** — recherche d’un chemin réseau, découverte de l’adresse vue de l’extérieur et relais lorsque le chemin direct est inutilisable.
- **SFU** — serveur qui reçoit et redistribue les pistes média d’une conférence.
- **MIG** — groupe d’instances géré par Google Cloud, utilisé pour remplacer et mettre à jour les VM applicatives.
- **PITR, RPO, RTO** — restauration à un instant choisi, objectif de perte de données admissible et objectif de délai de rétablissement.
- **OIDC, WIF** — protocole d’identité et fédération permettant à un job GitHub d’obtenir une identité temporaire sur Google Cloud.
- **CSRF** — requête indésirable émise depuis un autre site en utilisant la session du navigateur.
- **RTT, p95** — temps d’aller-retour et 95e percentile d’une série de mesures.

## Annexe C. Index des preuves

Chaque référence ouvre l’entrée datée, avec le protocole, l’observation, les limites et les sources. [Journal complet](journal-des-preuves.md)

| Date UTC (2026) | Entrées utilisées |
|---|---|
| 23 novembre, choix et audit | [E01] identité et architecture · [E04] refus de J1 · [E06] migration et recette incomplète · [E07] révocation et continuité. |
| 23 novembre, persistance et reprise | [E10] concurrence · [E13] pagination · [E14] journal et socket · [E17] navigateur hors ligne puis redémarrage. |
| 25 novembre, profil historique | [E23] échec média · [E24] correction du banc · [E30] groupe créé depuis le site. |
| 26–27 novembre, production | [E31] bascule, pannes et PITR · [E32] recette de mise en service · [E33] fiabilité, scans et études reportées. |
| 27–30 novembre, livraisons | [E34] premier canari · [E35] console et attente corrigée · [E36] vues publiées · [E37] recette après livraison. |
| 1er–2 décembre, audit | [E38] conformité et corrections · [E39] visibilité du dépôt et protections GitHub. |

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
