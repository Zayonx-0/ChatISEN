workspace "ChatISEN" "Cible en production sur ia-pple.isen.fedyna.fr depuis le 27 novembre 2026" {
    !impliedRelationships false
    model {
        student = person "Utilisateur" "Utilise la messagerie, les fichiers et les appels dans son navigateur."
        webmaster = person "Webmaster ChatISEN" "Rôle applicatif admin. Consulte les agrégats et peut redémarrer une VM autorisée."
        operator = person "Exploitant" "Approuve les livraisons, accède aux VM et à Grafana par IAP, suit les journaux et teste la reprise."
        admin = person "Administrateur GCP" "Gère IAM, le VPC et les ressources du projet."
        targetDns = softwareSystem "DNS public" "Nom web de l’école et nom TURN en sslip.io (T01)."
        targetPush = softwareSystem "Services Web Push" "FCM, Mozilla, Apple et Windows, selon l’abonnement du navigateur."
        targetGh = softwareSystem "GitHub Actions" "CI sur le SHA exact, cible-images pour publier, cible sous approbation pour déployer."
        targetRegistry = softwareSystem "Artifact Registry" "Les images API et edge sont publiées en europe-west4 et récupérées par digest."
        targetCloud = softwareSystem "API GCP et IAP" "IAM, Compute Engine, Cloud SQL Admin, Cloud Monitoring et IAP."
        targetLogs = softwareSystem "Cloud Logging" "Ops Agent et routage vers le bucket chatisen-cible en europe-west4, rétention 30 jours."
        target = softwareSystem "ChatISEN" "Monolithe modulaire sur deux zones d’europe-west4, production." {
            targetClient = container "Navigateur" "Client React, /sw.js, une WebSocket par onglet et WebRTC." "React / Vite" {
                shell = component "Session et interface" "Compte local, cookie et CSRF. Ouvre le client ou charge /administration pour le rôle admin." "main.tsx"
                thread = component "Conversations et messages" "Pagine l’historique, applique les événements et déduplique par ID." "main.tsx"
                socket = component "Client temps réel" "Abonnements multiplexés et reprise afterSeq." "realtime.ts"
                httpClient = component "Client REST" "Requêtes JSON à /api/v1, cookie et CSRF." "api.ts"
                mediaClient = component "Client média" "Appel direct ou relayé, salle LiveKit, partage d’écran et mesures." "calls.ts / conference.ts"
                sw = component "Service worker" "Notification si le client est masqué ou fermé, clic vers le fil." "sw.js"
            }
            targetLb = container "Load balancer HTTPS régional" "IP réservée reprise de la démo. Certificat public posé par l’équipe. 443 HTTPS/WSS, 80 redirigé." "Google Cloud · europe-west4"
            group "Deux VM applicatives · Debian 13 · Compose" {
                targetEdge = container "Nginx" "Sert React, /sw.js, /architecture/. TLS, auth_request, limite de débit et routage." "HTTPS 8443"
                targetApi = container "API ChatISEN" "Une image, un processus Fastify par VM, huit modules isolés." "Node.js 24 / Fastify 5 · HTTP 3000 privé" {
                    gatewayRest = component "Adaptateurs REST" "Contrat OpenAPI, validation, origine et CSRF." "modules/*/adapters/in"
                    gatewayWs = component "WebSocket" "AsyncAPI, topics conversation et user, reprise afterSeq." "platform/websocket.ts"
                    modIdentity = component "identity" "Comptes, Argon2id, sessions, rôle global et audit." "Module"
                    modGroups = component "groups" "Conversations, membres, rôles et contrôle d’accès." "Module"
                    modMessaging = component "messaging" "Messages, ordre, historique et déduplication." "Module"
                    modCalls = component "calls" "Cycle d’appel, signaux, identifiants TURN et jetons SFU de 60 s." "Module"
                    modNotifications = component "notifications" "Abonnements et envoi Web Push depuis l’outbox." "Module"
                    modFiles = component "files" "Métadonnées, intégrité et URL signées." "Module"
                    modQuality = component "quality" "Mesures getStats() et synthèse par appel." "Module"
                    modOperations = component "operations" "Console, métriques privées, échéances TLS et redémarrages bornés." "Module"
                    kernel = component "Noyau" "Transactions, WebSocket, journal realtime, outbox, pool SQL, logs et métriques." "platform/"
                }
                proxy = container "Cloud SQL Auth Proxy" "Tunnel authentifié vers l’IP privée. L’API utilise chatisen_api." "PostgreSQL / TLS"
            }
            targetSql = container "Cloud SQL PostgreSQL 17 HA" "IP privée, huit schémas métier, realtime, sauvegardes et PITR." "PostgreSQL" {
                tags "Database"
            }
            targetTurn = container "coturn" "IPv4 publique réservée et certificat ACME. Relais UDP 49160–49200." "UDP 3478, TLS 5349"
            targetMonitoring = container "Supervision" "Prometheus sur 9090 privé, Grafana sur 3000 via IAP." "Prometheus / Grafana"
            targetStorage = container "Cloud Storage privé" "Objets dans europe-west4, URL signées, maximum 25 Mio." "Cloud Storage" {
                tags "Database"
            }
            targetSfu = container "Deux SFU LiveKit" "Une VM publique par zone. Signalisation privée sur 7880." "UDP 7882, TCP 7881"
            targetRedis = container "Memorystore Redis" "Standard HA, 1 Go, IP privée, TLS et AUTH. Coordonne les SFU." "Redis 7.2" {
                tags "Database"
            }
            migration = container "Cloud Run Job de migration" "Exécute le SQL versionné avec le rôle propriétaire et verify-ca." "Node.js / PostgreSQL"
        }
        archive = softwareSystem "Archive · démo du 25 novembre" "Ancienne démo Node/JSON, arrêtée. Le même profil est disponible localement." {
            localBrowser = container "Client standalone" "HTML et JavaScript, WebSocket et WebRTC." "Navigateur"
            local = container "Serveur standalone" "apps/standalone/server.mjs, lancé localement par pnpm dev." "Node.js" {
                localAuth = component "Identité locale" "Comptes et sessions, mot de passe dérivé avec scrypt." "Node.js"
                localChat = component "Messagerie" "Directs, groupes, messages et journal." "Node.js"
                localChannels = component "Abonnements" "WebSocket et SSE." "Node.js"
                localCalls = component "Signalisation" "Invitations, SDP et ICE vers le pair." "Node.js"
            }
            localFile = container "Document JSON" "Données sur disque de la démo archivée." "JSON" {
                tags "Database"
            }
        }

        student -> target "T02 · Utilise le chat" "HTTPS et WSS 443"
        webmaster -> target "T23 · Ouvre la console" "HTTPS 443"
        student -> targetDns "T01 · Résout le domaine" "DNS"
        operator -> targetGh "T19 · Approuve la livraison"
        operator -> targetCloud "T16 · Accède aux VM et à Grafana par IAP"
        admin -> targetCloud "T16 · Administre le projet"
        targetGh -> targetRegistry "T18 · Publie les digests" "HTTPS / OIDC"
        targetGh -> targetCloud "T19 · Migration puis canari APP-A, LB sain 90 s, puis APP-B" "API GCP / OIDC"
        targetCloud -> target "T19 · Applique les digests et contrôle chaque zone"
        target -> targetPush "T14 · Envoie une notification chiffrée"
        target -> targetLogs "T17 · Expédie les journaux"
        targetClient -> targetLb "T02 · Chat et appels, T23 · console" "HTTPS et WSS 443"
        targetLb -> targetEdge "T03 · Distribue vers les VM saines (FW1)" "HTTPS 8443"
        targetEdge -> targetClient "T04 · Sert le build, sw.js et le lecteur"
        targetEdge -> targetApi "T05, T06 et T23 · Vérifie la session et transmet REST et WebSocket" "Docker / HTTP 3000"
        targetApi -> proxy "T07 et T09 · Lit et écrit avec le rôle API" "PostgreSQL"
        proxy -> targetSql "T09 · Tunnel authentifié sur IP privée"
        targetApi -> targetMonitoring "T24 · Requêtes Prometheus prédéfinies (FW7)" "TCP 9090 privé"
        targetApi -> targetCloud "T25 · Date de sauvegarde et redémarrage borné" "HTTPS / IAM"
        targetApi -> targetLb "T26 · Échéance du certificat web" "TLS 443"
        targetApi -> targetTurn "T26 · Échéance du certificat TURN" "TLS 5349"
        targetApi -> targetPush "T14 · Envoie par Cloud NAT" "HTTPS / VAPID"
        targetPush -> targetClient "T15 · Réveille le service worker"
        targetClient -> targetClient "T11 · Média direct entre navigateurs" "WebRTC / DTLS-SRTP"
        targetClient -> targetTurn "T12 · Candidats et relais (FW4, FW5)" "STUN / TURN"
        targetClient -> targetSfu "T13 · Média de conférence (FW6)" "UDP 7882 / TCP 7881"
        targetEdge -> targetSfu "T13 · Relais /livekit/rtc et /livekit/rtc/validate (FW6)" "TCP 7880 privé"
        targetApi -> targetSfu "T13 · Gestion de salle (FW6)" "TCP 7880 privé"
        targetSfu -> targetRedis "T13 · Coordonne les SFU" "Redis TLS et AUTH"
        targetClient -> targetStorage "T22 · PUT et GET par URL signée" "HTTPS"
        targetMonitoring -> targetApi "T17 · Collecte les métriques (FW3)" "TCP 9091"
        targetMonitoring -> targetTurn "T17 · Collecte coturn (FW3)" "TCP 9641"
        targetMonitoring -> targetSfu "T17 · Collecte LiveKit (FW3)" "TCP 6789"
        targetApi -> targetRegistry "T20 · La VM récupère les images par digest"
        targetGh -> migration "T19 · Exécute le Job après approbation"
        migration -> targetSql "T19 · Applique les migrations" "TLS sur IP privée"

        targetEdge -> gatewayRest "T05 · Transmet les requêtes"
        targetEdge -> gatewayWs "T08 · Transmet l’upgrade"
        targetEdge -> modIdentity "T06 · auth_request"
        gatewayRest -> modIdentity "Comptes et sessions"
        gatewayRest -> modGroups "Conversations et groupes"
        gatewayRest -> modMessaging "Messages et historique"
        gatewayRest -> modCalls "Appels et signaux"
        gatewayRest -> modNotifications "Abonnements Push"
        gatewayRest -> modFiles "Fichiers"
        gatewayRest -> modQuality "Mesures et synthèse"
        gatewayRest -> modOperations "T23 · Console"
        modGroups -> modIdentity "Annuaire et audit"
        modMessaging -> modGroups "Vérifie le droit"
        modMessaging -> modFiles "Vérifie et rattache le fichier"
        modFiles -> modGroups "Vérifie le droit"
        modCalls -> modGroups "Vérifie le droit"
        modQuality -> modCalls "Vérifie la participation"
        modNotifications -> modGroups "Membres actifs"
        modNotifications -> modIdentity "Sessions actives et annuaire"
        modOperations -> modIdentity "Rôle, mot de passe et audit"
        modMessaging -> kernel "T07 · Journal et outbox"
        modGroups -> kernel "Événements de groupe"
        modCalls -> kernel "T10 · Signaux et invitations"
        modNotifications -> kernel "Lit l’outbox"
        gatewayWs -> kernel "T08 · Relit le journal"
        gatewayWs -> modIdentity "Vérifie le cookie"
        gatewayWs -> modGroups "Revérifie le membre"
        kernel -> targetSql "T09 · SQL par le proxy"
        gatewayWs -> targetClient "T08 · Trames"
        targetClient -> modMessaging "T07 · Envoie via Nginx"
        targetClient -> gatewayWs "T08 · Connexion et abonnement via Nginx"
        targetClient -> modIdentity "T06 · Ouvre une session via Nginx"
        modIdentity -> targetClient "T06 · Retourne la session"
        modIdentity -> kernel "Écrit utilisateurs, sessions et audit"
        modMessaging -> targetClient "T07 · Retourne le résultat REST"
        targetSql -> gatewayWs "LISTEN/NOTIFY, puis lecture du journal"
        gatewayWs -> targetSql "Lit le journal par le noyau"
        targetClient -> modCalls "T13 · Demande un jeton via Nginx"
        modCalls -> targetClient "T13 · Répond avec l’admission"
        modCalls -> targetSfu "T13 · Applique la révocation par 7880"
        shell -> thread "Charge la conversation"
        shell -> httpClient "Charge le profil"
        thread -> httpClient "Pagine et envoie"
        thread -> socket "Abonne le fil"
        mediaClient -> httpClient "Appels, choix ICE et admissions"
        socket -> gatewayWs "T08 · WSS"
        sw -> httpClient "Renouvelle l’abonnement Push"

        localBrowser -> local "Profil local" "HTTP/WS"
        local -> localFile "Persiste"
        localBrowser -> localAuth "Ouvre la session"
        localBrowser -> localChat "Écrit dans le fil"
        localBrowser -> localChannels "S’abonne"
        localBrowser -> localCalls "Relaye les signaux"
        localChat -> localFile "Écrit l’historique"
        localCalls -> localChannels "Transmet au pair"

        deploymentEnvironment "Production europe-west4" {
            cloud = deploymentNode "Google Cloud · europe-west4" {
                lbInstance = containerInstance targetLb
                deploymentNode "VPC chatisen-cible" {
                    proxySubnet = infrastructureNode "Proxys régionaux" "10.40.50.0/24, FW1."
                    nat = infrastructureNode "Cloud NAT" "Sortie des VM sans IP publique."
                    deploymentNode "App · 10.40.10.0/24 · MIG" {
                        deploymentNode "APP-A · zone a" {
                            edgeA = containerInstance targetEdge
                            apiA = containerInstance targetApi
                            proxyA = containerInstance proxy
                        }
                        deploymentNode "APP-B · zone b" {
                            edgeB = containerInstance targetEdge
                            apiB = containerInstance targetApi
                            proxyB = containerInstance proxy
                        }
                    }
                    deploymentNode "Média · 10.40.20.0/24" {
                        deploymentNode "coturn · zone a" {
                            containerInstance targetTurn
                        }
                        deploymentNode "SFU 1 · zone a" {
                            containerInstance targetSfu
                        }
                        deploymentNode "SFU 2 · zone b" {
                            containerInstance targetSfu
                        }
                    }
                    deploymentNode "Ops · 10.40.30.0/24" {
                        containerInstance targetMonitoring
                    }
                }
                deploymentNode "Services managés" {
                    containerInstance targetSql
                    containerInstance targetRedis
                    containerInstance targetStorage
                    containerInstance migration
                }
            }
            lbInstance -> proxySubnet "T03 · Proxys régionaux"
            proxySubnet -> edgeA "FW1 · HTTPS 8443"
            proxySubnet -> edgeB "FW1 · HTTPS 8443"
        }
    }

    views {
        systemContext target "01-contexte" {
            title "01 · Contexte en production"
            include student webmaster operator admin target targetDns targetGh targetRegistry targetCloud targetPush targetLogs
            autoLayout lr
        }
        container target "02-conteneurs" {
            title "02 · Conteneurs en production"
            include targetClient targetLb targetEdge targetApi proxy targetSql targetTurn targetMonitoring targetStorage targetSfu targetRedis migration targetPush
            exclude "relationship==targetEdge->targetClient"
            autoLayout tb
        }
        component targetApi "03-composants-api" {
            title "03 · Composants du monolithe déployé"
            include targetEdge gatewayRest gatewayWs modIdentity modGroups modMessaging modCalls modNotifications modFiles modQuality modOperations kernel
            autoLayout tb
        }
        styles {
            element "Element" {
                background #E8F1FA
                color #10283F
                stroke #38678E
                strokeWidth 2
                fontSize 23
            }
            element "Person" {
                shape Person
                background #173955
                color #FFFFFF
            }
            element "Database" {
                shape Cylinder
            }
            relationship "Relationship" {
                color #37516E
                fontSize 20
            }
        }
    }
}
