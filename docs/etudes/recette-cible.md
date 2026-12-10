# Relevé des vérifications en ligne

Vérifications faites sur la cible avec des comptes de test, masqués ensuite. Les scripts d'essai et leurs sorties brutes ne sont pas versionnés : ce relevé en donne le résultat et les limites. Ce n'est pas une campagne de mesures ; les essais de charge, de sécurité sur banc et de qualité réseau restent à faire (section 13 du dossier).

## 30 novembre 2026, livraison de la PR 34 et essais en direct

La livraison de `4973a3a` s’est déroulée de 14 h 28 à 14 h 40 UTC.

| Domaine | Résultat observé | Limite de l'essai |
|---|---|---|
| Approbation de la livraison | Le propriétaire n’arrivait pas à enregistrer l’approbation depuis son navigateur. Sur sa demande explicite, l’approbation a été donnée en ligne de commande et le commentaire d’approbation le précise. Livraison réussie. | Autorisation donnée pour cette seule livraison. Retour arrière non provoqué. |
| Disponibilité | 219 mesures pendant la livraison, aucun échec. | Fenêtre de la livraison et fréquence des mesures. |
| Page `/architecture/` | 36 fichiers en ligne comparés à l’identique avec `main`. | Comparaison des fichiers servis. |
| Appels à deux | Audio et vidéo reçus en direct et via coturn. | Deux réseaux distincts non essayés. |
| Conférence | Conférence à trois réussie, en direct et via le relais, avec retrait d’un participant. | Conférence à quatre et reprise d’une salle active après panne du SFU non essayées. |
| Fichiers | Envoi et téléchargement par URL signées réussis, avec les refus attendus. | Périmètre des fichiers et des refus essayés. |
| Web Push | Notification réelle reçue. | Observation limitée au navigateur et à l’abonnement essayés. |
| Administration | Les six routes essayées répondent 401 aux appels anonymes et 403 au compte ordinaire. | Parcours administrateur complet et redémarrage depuis la console non essayés. |
| API, accès et messages | 16 contrôles réussis. Sur une rafale de 120 tentatives de connexion, 77 refus. 13 comptes visibles et aucune erreur d’API relevée. | Contrôles ponctuels sur des comptes de test. La rafale ne constitue pas un essai de charge. |

[Journal des preuves, E37](../report/journal-des-preuves.md#e37--livraison-du-30-novembre-et-essais-en-ligne)

## 1er et 2 décembre 2026, audit de conformité et corrections

| Domaine | Résultat observé | Limite de l'essai |
|---|---|---|
| Architecture et production | Quatre auditeurs indépendants ont comparé en lecture seule une copie de `main` et un relevé de production sans secret. Aucun n’a conclu à une correspondance à 100 %. Tous ont distingué les faits prouvés, le code seul, les écarts, les points non prouvables et les travaux annoncés comme non faits. | La revue est bornée aux documents, au code et au relevé fournis. |
| Infrastructure | Plan Terraform sans changement sur 112 ressources suivies. | Contrôle du périmètre géré par Terraform. |
| Images et schéma SQL | Les digests en place correspondent au commit contrôlé. Les migrations 001 à 007 sont appliquées. | Contrôle des versions en place. Retour arrière non provoqué. |
| Accès réseau et SQL | Ports internes essayés inaccessibles depuis Internet. Connexion SQL non chiffrée refusée, TLS 1.3 accepté. L’alerte soulevée pendant l’audit sur le chiffrement SQL était un faux positif. | Contrôles limités aux points d’accès et connexions essayés. |
| Protection de `main` | Écart corrigé. Pull request et deux contrôles CI obligatoires, force-push et suppression interdits, administrateurs soumis aux règles. Aucune revue de tiers exigée. Le script `proteger-main.sh --verifier` contrôle la protection. | Le contrôle porte sur les règles de la branche. L’approbation de livraison relève de l’environnement `cible`. |
| Journaux du load balancer | Filtre étendu aux règles du domaine, puis appliqué le 2 décembre. Le plan Terraform qui suit ne montre aucun écart. | Recherche et lecture des entrées dans le bucket régional encore à vérifier. |
| Visibilité du dépôt | L’essai en dépôt privé avec GitHub Free a montré que l’approbation et la protection de `main` cessaient de s’appliquer. Passage en privé différé jusqu’à GitHub Pro via l’offre étudiante. | Délai annoncé de 72 h. Activation et maintien des règles en privé à vérifier. |

[Dossier d’architecture](../architecture/dossier-architecture.md) · [Journal des preuves, E38 et E39](../report/journal-des-preuves.md#e38--audit-de-conformité-et-corrections)

## 28 novembre 2026, console du webmaster et correction de la coupure

Les heures sont en temps universel ; la livraison est passée vers 22 h 40 UTC.

| Domaine | Résultat observé | Limite de l'essai |
|---|---|---|
| Amorçage des deux VM avec l'attente du load balancer | 452 sondes en 16 minutes, aucune réponse autre que 200. | Une sonde depuis un seul réseau. |
| Premier essai de livraison | Arrêté à la mise à jour de la tâche de migration : le compte de déploiement n'avait plus la lecture du registre. Ni la base ni les VM n'ont été modifiées. Lecture rétablie sur le seul dépôt d'images. | Le script des identités pose désormais cette lecture avant de retirer l'écriture. |
| Livraison approuvée | Migration, APP-A, attente du load balancer, APP-B, digests actifs vérifiés ; environ 12 minutes. | Retour arrière non provoqué sur la cible. |
| Disponibilité pendant la livraison | Surveillance externe de Google : 498 contrôles depuis 6 régions, aucun échec ; aucune réponse 5xx comptée par le load balancer. | Contrôle externe périodique et trafic très faible ; une coupure de quelques secondes pourrait lui échapper. |
| Accès à la console | Anonyme refusé (401) et compte ordinaire refusé (403) sur les six routes essayées, dont la tentative de se nommer administrateur. | La console n'a pas été parcourue en ligne avec le compte administrateur. |
| Droit de redémarrage | Rôle réduit à lire et redémarrer, conditionné au nom exact des six VM de la cible. | Vérifié en lisant le rôle et sa condition ; aucun redémarrage demandé depuis la console. |
| Parcours après livraison | Accès et messages (16 contrôles), appels en direct et par le relais, conférence en direct et par le relais, fichiers et Web Push réussis ; 12 éléments suivis, joignables depuis le site ; aucune erreur dans les journaux de l'API. | Mêmes limites que les essais précédents. |

## 28 novembre 2026, première livraison approuvée, zone par zone

| Domaine | Résultat observé | Limite de l'essai |
|---|---|---|
| Livraison (T18 à T20) | Approbation manuelle sur GitHub, migration, APP-A puis APP-B, digests actifs vérifiés ; 9 minutes pour le job de déploiement. | Retour arrière non provoqué sur la cible. |
| Disponibilité | **Coupure d'environ 45 s** : 14 réponses 503 sur 166 sondes. APP-B a redémarré alors que le load balancer n'avait pas encore repris APP-A. Le script attend désormais que le load balancer serve la VM mise à jour pendant 90 s avant de toucher l'autre. | La correction est testée avec une doublure de Google Cloud ; elle reste à constater sur la prochaine livraison qui redémarre les VM. |
| Rôle SQL de l'API | L'API en ligne se connecte avec le rôle limité aux données. | L'ancien accès au secret du propriétaire est retiré aux VM. |
| Parcours après livraison | Accès et messages (16 contrôles), appels en direct et par le relais, conférence en direct et par le relais, fichiers et Web Push réussis. | Mêmes limites que les essais précédents. |
| Journaux (T17) | Un même `requestId` relie la ligne Nginx et la ligne de l'API sur la VM ; l'agent de journaux des six VM envoie à Cloud Logging. | La recherche dans le stockage régional reste à faire. |

## 27 novembre 2026, après la livraison de 12 h 32 (heure de Paris)

| Domaine | Résultat observé | Limite de l'essai |
|---|---|---|
| Accès et sessions | Cookie HttpOnly, Secure et SameSite=Lax ; session reconnue sur 12 requêtes réparties entre les deux VM ; écriture sans jeton CSRF refusée ; session révoquée refusée sur les deux VM ; identité forgée par en-tête refusée ; métriques et contrôle interne non publiés. | Comptes de test. |
| Frein des connexions répétées | 57 refus sur 120 tentatives envoyées en rafale. | La limite est comptée par adresse et par VM ; le réseau d'essai sort par plusieurs adresses. |
| Messages | Conversation privée et groupe créés ; message livré à 6 WebSocket réparties derrière le load balancer en 316 ms ; renvoi sans doublon ; un tiers ne lit pas la conversation. | Une seule mesure de délai. |
| Appels à deux | Audio et vidéo reçus en connexion directe et par le relais coturn ; indicateur de qualité à 506 kbit/s en direct et 496 kbit/s par le relais. | Deux navigateurs d'un même poste, micro et caméra simulés. Deux réseaux distincts non essayés. |
| Conférence | Trois participants, deux flux vidéo reçus par chacun, en direct et par le relais ; un membre retiré sort de la salle ; débits de 885 à 1 415 kbit/s affichés et mesures enregistrées. | Trois participants au lieu de quatre. |
| Fichiers | Envoi puis téléchargement à l'identique ; tiers, objet sans signature, signature modifiée, contenu mensonger, taille dépassée et réutilisation de l'URL d'envoi refusés. | Types et tailles d'essai. |
| Web Push | Notification reçue par un abonnement réel du service Push de Chrome. | Un seul navigateur ; Firefox non essayé. |
| Supervision | 11 cibles Prometheus sur 11, 4 règles d'alerte chargées, aucune alerte active ; appels directs et relayés, délai de livraison, âge de l'outbox et échecs Push relevés. | La réception d'une alerte externe n'a pas été provoquée. |

## 26 et 27 novembre 2026, avant et autour de la mise en service

| Domaine | Résultat observé | Limite de l'essai |
|---|---|---|
| Arrêt d'une VM applicative | 4 échecs sur 295 requêtes ; VM recréée en 7 minutes. | Un seul essai. |
| Mise à jour du groupe | Aucun échec du point de santé sur 775 requêtes. | Fait avec l'ancienne mise à jour progressive, avant la livraison zone par zone. |
| Arrêt du SFU 1 | La conférence s'établit sur le SFU 2, retrait d'un membre compris. | Salle ouverte après l'arrêt. |
| Restauration Cloud SQL | Copie restaurée à un instant donné : 14 contrôles de contenu identiques sur 14. | RPO et RTO non mesurés. |
| Reprise des données de la démo | 13 comptes, 10 conversations et 150 messages importés ; domaine basculé le 27 à 00 h 20 UTC sans changement DNS. | Les 36 fichiers de la page d'architecture comparés à l'identique. |
