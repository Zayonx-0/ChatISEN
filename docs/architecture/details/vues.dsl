workspace extends ../c4.dsl {
    views {
        deployment target "Production europe-west4" "04-deploiement-gcp" {
            title "Déploiement en production · europe-west4"
            include *
            exclude "relationship==edgeA->apiB" "relationship==edgeB->apiA"
            exclude "relationship==apiA->proxyB" "relationship==apiB->proxyA"
            exclude "relationship==lbInstance->edgeA" "relationship==lbInstance->edgeB"
            autoLayout tb
        }
        component targetApi "23-composants-fastify" {
            title "Fastify · adaptateurs et noyau"
            include targetEdge gatewayRest gatewayWs kernel modIdentity modGroups modMessaging modOperations targetSql
            autoLayout tb
        }
        dynamic targetApi "05-message-prive" {
            title "T07 et T08 · Envoi d’un message privé"
            targetClient -> modMessaging "POST /api/v1/conversations/{id}/messages avec clientId et texte."
            modMessaging -> modGroups "Vérifie et verrouille le membre actif."
            modMessaging -> kernel "Alloue la séquence, insère message, événement et outbox en une transaction."
            kernel -> targetSql "COMMIT. Un retry identique réutilise le message et la séquence."
            modMessaging -> targetClient "201 à la création, 200 au retry identique, 409 au conflit."
            targetSql -> gatewayWs "NOTIFY après commit réveille les réplicas."
            gatewayWs -> modGroups "Revérifie le membre."
            gatewayWs -> targetClient "Livre message.created sur le topic conversation."
            autoLayout lr
        }
        dynamic targetApi "06-reconnexion" {
            title "T08 · Reprise après coupure"
            targetClient -> gatewayWs "Rouvre /api/v1/ws via le frontal et renvoie son cookie."
            gatewayWs -> modIdentity "Contrôle la session avec l’origine au handshake."
            gatewayWs -> targetClient "ready annonce le heartbeat de 30 s."
            targetClient -> gatewayWs "subscribe avec conversationId et afterSeq."
            gatewayWs -> modGroups "Vérifie le membre."
            gatewayWs -> targetSql "Lit realtime.streams et les événements après la séquence."
            gatewayWs -> targetClient "subscribed, puis événement numéroté sur le topic conversation. Le client acquitte avec ack."
            gatewayWs -> targetClient "resync_required si le client prend trop de retard."
            autoLayout lr
        }
        container archive "07-profils" {
            title "Archive · profil standalone et données JSON"
            include localBrowser local localFile
            autoLayout lr
        }
        component targetClient "09-interface-react" {
            title "Client React en production"
            include shell thread socket httpClient mediaClient sw gatewayWs
            autoLayout tb
        }
        dynamic targetApi "10-identite" {
            title "T06 · Authentification et révocation"
            targetClient -> modIdentity "POST /api/v1/sessions, identifiant et mot de passe."
            modIdentity -> kernel "Vérifie Argon2id et enregistre l’empreinte du jeton de session."
            modIdentity -> targetClient "Profil et jeton CSRF, cookie __Host-chatisen valable 24 h."
            targetEdge -> modIdentity "Sur route protégée, auth_request appelle /internal/auth/verify."
            targetClient -> modIdentity "DELETE /api/v1/sessions/current, avec cookie et CSRF."
            modIdentity -> kernel "Révoque la session en base."
            modIdentity -> targetClient "204 et effacement du cookie."
            autoLayout lr
        }
        component local "16-standalone" {
            title "Archive · du navigateur au document JSON"
            include localBrowser localAuth localChat localChannels localCalls localFile
            autoLayout tb
        }
        dynamic targetApi "18-admission-livekit" {
            title "T13 · Admission et retrait en conférence"
            targetClient -> modCalls "POST /api/v1/calls/{id}/media-tokens, cookie et CSRF."
            modCalls -> modGroups "Vérifie le membre de la conversation."
            modCalls -> targetClient "Retourne le jeton de salle limité à 60 s et l’URL LiveKit."
            targetEdge -> targetSfu "Relaye la signalisation sur TCP 7880 privé."
            targetClient -> targetSfu "Publie et reçoit les pistes sur UDP 7882 ou TCP 7881."
            modCalls -> targetSfu "Après retrait du membre, éviction puis seconde éviction après expiration du jeton."
            autoLayout lr
        }
    }
}
