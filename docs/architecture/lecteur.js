const architecture = {
  "views": [
    {
      "id": "01-contexte",
      "title": "Contexte",
      "build": "ChatISEN est en production depuis le 27 novembre. Quatre rôles distinguent les utilisateurs, le webmaster, l’exploitation et l’administration GCP.",
      "check": "Les essais en ligne et leurs limites figurent dans le relevé.",
      "links": [
        [
          "Modèle C4",
          "c4.dsl"
        ],
        [
          "Dossier",
          "dossier-architecture.md"
        ],
        [
          "Recette en ligne",
          "../etudes/recette-cible.md"
        ]
      ],
      "details": [
        {
          "id": "07-profils",
          "title": "Archive · profil standalone",
          "build": "Le profil Node/JSON de la démo reste reproductible en local. La cible publique utilise React, Fastify et PostgreSQL.",
          "check": "Utiliser le profil standalone uniquement pour reproduire la démo.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "Serveur du profil local",
              "../../apps/standalone/server.mjs"
            ]
          ],
          "archive": true
        },
        {
          "id": "22-recette",
          "title": "Recette de production",
          "build": "Le relevé résume les observations des 26 au 28 novembre.",
          "check": "Suivre les contrôles encore à vérifier, notamment lors de la prochaine livraison.",
          "links": [
            [
              "Source PlantUML",
              "details/22-recette.puml"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        }
      ],
      "tables": [
        "Couverture du sujet attendu",
        "Flux de la cible"
      ]
    },
    {
      "id": "02-conteneurs",
      "title": "Conteneurs",
      "build": "Load balancer régional, deux VM Nginx/Fastify, Cloud SQL privé, coturn, deux SFU LiveKit et Memorystore. La supervision et les fichiers sont séparés.",
      "check": "Vérifier les backends, les digests actifs et les flux de la matrice de pare-feu.",
      "links": [
        [
          "Modèle C4",
          "c4.dsl"
        ],
        [
          "Infrastructure GCP",
          "infrastructure-gcp.md"
        ],
        [
          "Règles Terraform",
          "../../infra/gcp/firewall.tf"
        ]
      ],
      "details": [
        {
          "id": "04-deploiement-gcp",
          "title": "Déploiement GCP",
          "build": "Deux zones, VPC à routage régional, sous-réseaux app, média, ops et proxys régionaux.",
          "check": "Vérifier FW1 à FW7 et le chemin ACME de renouvellement.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "Infrastructure GCP",
              "infrastructure-gcp.md"
            ],
            [
              "Règles Terraform",
              "../../infra/gcp/firewall.tf"
            ]
          ]
        },
        {
          "id": "08-compose",
          "title": "Banc Compose local",
          "build": "Banc distinct avec les services React, Fastify, PostgreSQL, LiveKit, Prometheus et Grafana.",
          "check": "Utiliser une base de test et des comptes synthétiques.",
          "links": [
            [
              "Source PlantUML",
              "details/08-compose.puml"
            ],
            [
              "Compose",
              "../../infra/compose/docker-compose.yml"
            ],
            [
              "CI de contrôle",
              "../../.github/workflows/r01.yml"
            ]
          ]
        },
        {
          "id": "19-exploitation",
          "title": "Livraison et exploitation",
          "build": "Approbation, migration puis canari APP-A. Le CD vérifie le backend du LB et le point public pendant 90 s avant APP-B.",
          "check": "Attente du LB, retour arrière et recherche de journaux dans le bucket régional à vérifier en cible.",
          "links": [
            [
              "Source PlantUML",
              "details/19-exploitation.puml"
            ],
            [
              "Livraison par zone",
              "../../infra/gcp/cd/deploy.sh"
            ],
            [
              "Procédures GCP",
              "../../infra/gcp/README.md"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        }
      ],
      "tables": [
        "Composants et placement",
        "Pare-feu de la cible"
      ]
    },
    {
      "id": "03-composants-api",
      "title": "Composants du monolithe",
      "build": "Huit modules Fastify. Chaque module passe par les façades publiques et possède son schéma SQL. operations est assemblé dans app.ts.",
      "check": "Exécuter node scripts/check-boundaries.mjs et les tests de contrat.",
      "links": [
        [
          "Modèle C4",
          "c4.dsl"
        ],
        [
          "Composition Fastify",
          "../../apps/api/src/app.ts"
        ],
        [
          "OpenAPI",
          "api/openapi.yaml"
        ],
        [
          "AsyncAPI",
          "api/asyncapi.yaml"
        ],
        [
          "CI de contrôle",
          "../../.github/workflows/r01.yml"
        ]
      ],
      "details": [
        {
          "id": "16-standalone",
          "title": "Archive · serveur Node et fichier JSON",
          "build": "Chemin interne du profil historique, qui reste disponible avec pnpm dev.",
          "check": "La démo du 25 novembre est arrêtée.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "Serveur du profil local",
              "../../apps/standalone/server.mjs"
            ]
          ],
          "archive": true
        },
        {
          "id": "17-appel-direct",
          "title": "Appel à deux et relais TURN",
          "build": "REST vers calls, signal ciblé par WebSocket puis média WebRTC direct ou relayé par coturn.",
          "check": "Direct et relais observés avec des pistes simulées sur un poste. Deux réseaux distincts à vérifier.",
          "links": [
            [
              "Source PlantUML",
              "details/17-appel-direct.puml"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        },
        {
          "id": "23-composants-fastify",
          "title": "Adaptateurs Fastify",
          "build": "Racine de composition, adaptateurs par module, WebSocket et journal du noyau.",
          "check": "Contrôler les imports, le montage des routes et les schémas utilisés.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "Composition Fastify",
              "../../apps/api/src/app.ts"
            ],
            [
              "CI de contrôle",
              "../../.github/workflows/r01.yml"
            ]
          ]
        },
        {
          "id": "09-interface-react",
          "title": "Client React",
          "build": "Le client charge son profil, s’abonne au fil et charge les interfaces de média et d’administration à la demande selon le parcours.",
          "check": "Exercer le parcours ordinateur et téléphone sur un banc.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "Client React",
              "../../apps/web/src/main.tsx"
            ]
          ]
        },
        {
          "id": "21-ecrans",
          "title": "Écrans et console du webmaster",
          "build": "Authentification, conversation, pièces jointes, appels et /administration pour le rôle global admin.",
          "check": "Vérifier la matrice du §15 et les parcours mobile et ordinateur.",
          "links": [
            [
              "Source PlantUML",
              "details/21-ecrans.puml"
            ],
            [
              "Client React",
              "../../apps/web/src/main.tsx"
            ],
            [
              "Console du webmaster",
              "../../apps/api/src/modules/operations/application.ts"
            ],
            [
              "Dossier",
              "dossier-architecture.md"
            ]
          ]
        },
        {
          "id": "10-identite",
          "title": "Session et révocation",
          "build": "Cookie opaque, empreinte SHA-256, Argon2id, vérification Nginx et CSRF sur les écritures authentifiées.",
          "check": "Session et révocation observées sur les deux VM.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        },
        {
          "id": "11-groupes",
          "title": "Propriété et membres",
          "build": "owner, moderator et member. Retrait journalisé et éviction d’une conférence par calls.",
          "check": "Vérifier la matrice des droits et les signaux de changement.",
          "links": [
            [
              "Source PlantUML",
              "details/11-groupes.puml"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "AsyncAPI",
              "api/asyncapi.yaml"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        },
        {
          "id": "18-admission-livekit",
          "title": "Admission LiveKit",
          "build": "Jeton limité à 60 s, signalisation via Nginx, média vers un des deux SFU.",
          "check": "Trois participants et retrait observés. Quatre participants et reprise d’une salle active à vérifier.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        }
      ],
      "tables": [
        "Modules et propriété des données"
      ]
    },
    {
      "id": "04-code",
      "title": "Modèle logique SQL",
      "build": "PostgreSQL 17. Huit schémas de modules, realtime pour le noyau et public pour les migrations.",
      "check": "Les UUID traversent les schémas sans clé étrangère. Le SQL affiché est celui des migrations versionnées.",
      "links": [
        [
          "Source PlantUML",
          "details/04-code.puml"
        ],
        [
          "Générateur des vues physiques",
          "schema.py"
        ],
        [
          "Migrations",
          "../../db/migrations/007_operations.sql"
        ]
      ],
      "details": [
        {
          "id": "24-code-postgres",
          "title": "Transaction PostgreSQL",
          "build": "Séquence, message, journal et outbox dans une seule transaction.",
          "check": "Renvoi sans doublon observé. Concurrence en cible à vérifier.",
          "links": [
            [
              "Source PlantUML",
              "details/24-code-postgres.puml"
            ],
            [
              "Composition Fastify",
              "../../apps/api/src/app.ts"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        },
        {
          "id": "05-message-prive",
          "title": "Envoi d’un message privé",
          "build": "Un client écrit en REST. L’autre reçoit message.created sur le topic de la conversation.",
          "check": "Six connexions ont reçu un message derrière le load balancer lors d’un essai.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "AsyncAPI",
              "api/asyncapi.yaml"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ]
        },
        {
          "id": "06-reconnexion",
          "title": "Reprise après coupure",
          "build": "WebSocket à la même origine, reprise après afterSeq et acquittement du dernier événement appliqué.",
          "check": "Coupure et reprise sans trou à vérifier en ligne.",
          "links": [
            [
              "Sources Structurizr",
              "details/vues.dsl"
            ],
            [
              "WebSocket",
              "../../apps/api/src/platform/websocket.ts"
            ],
            [
              "AsyncAPI",
              "api/asyncapi.yaml"
            ]
          ]
        },
        {
          "id": "14-http-identite-groupes",
          "title": "HTTP · Comptes et groupes",
          "build": "Inscription et connexion publiques limitées. Conversations et groupes sous session et CSRF selon le verbe.",
          "check": "Vérifier les réponses 401 et 429, puis la matrice des droits.",
          "links": [
            [
              "Source PlantUML",
              "details/14-http-identite-groupes.puml"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "CI de contrôle",
              "../../.github/workflows/r01.yml"
            ]
          ]
        },
        {
          "id": "15-http-flux-appels",
          "title": "HTTP · Messages et appels",
          "build": "REST pour les commandes, WebSocket pour les événements, WebRTC pour le média.",
          "check": "Comparer les opérations et trames aux contrats.",
          "links": [
            [
              "Source PlantUML",
              "details/15-http-flux-appels.puml"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "AsyncAPI",
              "api/asyncapi.yaml"
            ]
          ]
        },
        {
          "id": "12-donnees-chat",
          "title": "MLD · Identité, messagerie et exploitation",
          "build": "Colonnes et clés des schémas identity, groups, messaging, realtime, operations et public.",
          "check": "Comparer avec les migrations, dont la 007 pour le verrou de redémarrage.",
          "links": [
            [
              "Générateur",
              "schema.py"
            ],
            [
              "Migrations",
              "../../db/migrations/007_operations.sql"
            ]
          ],
          "sql": true
        },
        {
          "id": "13-donnees-media",
          "title": "MLD · Appels, fichiers, qualité et notifications",
          "build": "Colonnes et clés des schémas calls, files, quality et notifications.",
          "check": "Les octets des fichiers sont stockés dans Cloud Storage et liés à un message par leur fiche.",
          "links": [
            [
              "Générateur",
              "schema.py"
            ],
            [
              "Fichiers",
              "../../apps/api/src/modules/files/application.ts"
            ]
          ],
          "sql": true
        },
        {
          "id": "20-api-locales",
          "title": "Production, banc et profil local",
          "build": "L’entrée publique sert /api/v1. Le banc Compose et le profil Node/JSON sont deux façons de travailler en local.",
          "check": "Choisir le banc correspondant à la recette.",
          "links": [
            [
              "Source PlantUML",
              "details/20-api-locales.puml"
            ],
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "Serveur du profil local",
              "../../apps/standalone/server.mjs"
            ]
          ]
        }
      ],
      "tables": [
        "Modules et propriété des données"
      ],
      "sql": true
    },
    {
      "id": "05-architecture-globale",
      "title": "Architecture en production",
      "build": "Cible en ligne depuis le 27 novembre. Deux zones, SQL à droits limités, relais coturn, conférences et console du webmaster.",
      "check": "Le relevé fait foi pour les résultats en ligne. La correction d’attente du LB reste à constater après redémarrage en livraison.",
      "links": [
        [
          "Dossier",
          "dossier-architecture.md"
        ],
        [
          "Infrastructure GCP",
          "infrastructure-gcp.md"
        ],
        [
          "Recette en ligne",
          "../etudes/recette-cible.md"
        ]
      ],
      "details": [
        {
          "id": "26-cible-microservices",
          "title": "Archive · cible microservices V1",
          "build": "Planche figée de la conception à quatre microservices.",
          "check": "La proposition est conservée dans le tag archi-microservices-v1.",
          "links": [
            [
              "Tag",
              "https://github.com/Zayonx-0/ChatISEN/tree/archi-microservices-v1"
            ]
          ],
          "archive": true
        },
        {
          "id": "25-demo-globale",
          "title": "Archive · démo du 25 novembre 2026",
          "build": "Planche de l’ancienne démo, alors sur une VM unique, avec Caddy, Node et JSON. La démo est arrêtée.",
          "check": "La production actuelle est décrite dans la vue 5 et l’inventaire GCP.",
          "links": [
            [
              "Code de la planche",
              "global_view_demo.py"
            ],
            [
              "Infrastructure GCP",
              "infrastructure-gcp.md"
            ],
            [
              "Recette en ligne",
              "../etudes/recette-cible.md"
            ]
          ],
          "archive": true
        }
      ],
      "tables": [
        "Couverture du sujet attendu",
        "Flux de la cible",
        "Composants et placement",
        "Pare-feu de la cible",
        "Points de défaillance uniques",
        "Retours de la deuxième revue",
        "Réponses aux retours de présentation",
        "15. Lot D · Console du webmaster"
      ]
    },
    {
      "id": "30-infrastructure",
      "title": "Infrastructure et livraison",
      "build": "Réseau, services managés, zones, pare-feu et chaîne TLS de production.",
      "check": "Vérifier le routage des journaux, le renouvellement TLS et la prochaine livraison avec redémarrage.",
      "links": [
        [
          "Planche Python",
          "infra_view.py"
        ],
        [
          "Infrastructure GCP",
          "infrastructure-gcp.md"
        ],
        [
          "Règles Terraform",
          "../../infra/gcp/firewall.tf"
        ],
        [
          "Livraison par zone",
          "../../infra/gcp/cd/deploy.sh"
        ]
      ],
      "tables": [
        "Composants et placement",
        "Pare-feu de la cible",
        "Points de défaillance uniques"
      ],
      "details": []
    },
    {
      "id": "31-modules",
      "title": "Modules et dépendances",
      "build": "Découpage hexagonal de huit modules et services fournis via façades. La console assemble les agrégats dans app.ts.",
      "check": "Contrôler les frontières des modules avec le script du dépôt.",
      "links": [
        [
          "Planche Python",
          "modules_view.py"
        ],
        [
          "Composition Fastify",
          "../../apps/api/src/app.ts"
        ],
        [
          "Dossier",
          "dossier-architecture.md"
        ]
      ],
      "tables": [
        "Modules et propriété des données",
        "Choix techniques justifiés"
      ],
      "details": []
    },
    {
      "id": "32-mcd",
      "title": "Modèle conceptuel Merise",
      "build": "Entités métier, cardinalités et associations, avec le journal dans le noyau realtime.",
      "check": "Comparer au MLD pour les tables techniques, le journal d’audit et le verrou de la console.",
      "links": [
        [
          "Planche Python",
          "mcd_view.py"
        ],
        [
          "Migrations",
          "../../db/migrations/007_operations.sql"
        ],
        [
          "Dossier",
          "dossier-architecture.md"
        ]
      ],
      "tables": [
        "Modules et propriété des données"
      ],
      "details": []
    },
    {
      "id": "33-contrats-api",
      "title": "Contrats REST et WebSocket",
      "build": "Contrats OpenAPI 3.1 et AsyncAPI 3.0. Les tableaux sont générés depuis les contrats du dépôt.",
      "check": "Comparer à Fastify, à la passerelle et aux trames WebSocket.",
      "links": [
        [
          "OpenAPI",
          "api/openapi.yaml"
        ],
        [
          "AsyncAPI",
          "api/asyncapi.yaml"
        ],
        [
          "CI de contrôle",
          "../../.github/workflows/r01.yml"
        ]
      ],
      "details": [
        {
          "id": "34-schemas-json",
          "title": "Schémas JSON OpenAPI",
          "build": "Schémas de corps de requêtes et réponses issus de components.schemas.",
          "check": "Contrôler les références, les champs requis et les erreurs.",
          "links": [
            [
              "OpenAPI",
              "api/openapi.yaml"
            ],
            [
              "Générateur",
              "contracts.py"
            ]
          ]
        },
        {
          "id": "35-temps-reel",
          "title": "Temps réel sur une WebSocket",
          "build": "Topics conversation et user, signaux et reconnexion afterSeq.",
          "check": "Vérifier le contrat AsyncAPI et les parcours de reprise.",
          "links": [
            [
              "Source PlantUML",
              "details/35-temps-reel.puml"
            ],
            [
              "AsyncAPI",
              "api/asyncapi.yaml"
            ],
            [
              "WebSocket",
              "../../apps/api/src/platform/websocket.ts"
            ]
          ]
        }
      ],
      "tables": [
        "Routes REST",
        "Topics WebSocket"
      ]
    }
  ],
  "migrations": {
    "001_initial.sql": "-- ChatISEN schema v1.  This migration is safe to run twice: the runner\n-- records it in _chatisen_migrations and every object is guarded as well.\nCREATE EXTENSION IF NOT EXISTS pgcrypto;\n\nDO $$ BEGIN\n  CREATE TYPE conversation_type AS ENUM ('direct', 'group');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\nDO $$ BEGIN\n  CREATE TYPE member_role AS ENUM ('owner', 'member');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\nDO $$ BEGIN\n  CREATE TYPE message_kind AS ENUM ('text', 'file');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\nDO $$ BEGIN\n  CREATE TYPE call_mode AS ENUM ('audio', 'video');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\nDO $$ BEGIN\n  CREATE TYPE call_state AS ENUM ('ringing', 'active', 'ended');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\nDO $$ BEGIN\n  CREATE TYPE participant_state AS ENUM ('invited', 'joined', 'declined', 'left', 'removed');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\nDO $$ BEGIN\n  CREATE TYPE media_job_kind AS ENUM ('remove_participant', 'close_room', 'reconcile');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\nDO $$ BEGIN\n  CREATE TYPE media_job_state AS ENUM ('pending', 'running', 'done', 'failed');\nEXCEPTION WHEN duplicate_object THEN NULL; END $$;\n\nCREATE TABLE IF NOT EXISTS users (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  handle varchar(32) NOT NULL UNIQUE,\n  display_name varchar(80) NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 80),\n  password_hash text NOT NULL,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  CONSTRAINT users_handle_format CHECK (handle = lower(handle) AND handle ~ '^[a-z0-9_]{3,32}$')\n);\n\nCREATE TABLE IF NOT EXISTS sessions (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  token_hash bytea NOT NULL UNIQUE,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  last_seen_at timestamptz NOT NULL DEFAULT now(),\n  expires_at timestamptz NOT NULL,\n  absolute_expires_at timestamptz NOT NULL,\n  revoked_at timestamptz,\n  CHECK (expires_at <= absolute_expires_at),\n  CHECK (octet_length(token_hash) = 32)\n);\nCREATE INDEX IF NOT EXISTS sessions_token_expiry_idx ON sessions (token_hash, expires_at) WHERE revoked_at IS NULL;\nCREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id, expires_at);\n\nCREATE TABLE IF NOT EXISTS conversations (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  type conversation_type NOT NULL,\n  title varchar(120),\n  direct_user_low uuid REFERENCES users(id) ON DELETE RESTRICT,\n  direct_user_high uuid REFERENCES users(id) ON DELETE RESTRICT,\n  last_seq bigint NOT NULL DEFAULT 0 CHECK (last_seq >= 0),\n  created_at timestamptz NOT NULL DEFAULT now(),\n  updated_at timestamptz NOT NULL DEFAULT now(),\n  closed_at timestamptz,\n  CONSTRAINT conversations_direct_pair_order CHECK (direct_user_low IS NULL OR direct_user_high IS NULL OR direct_user_low < direct_user_high),\n  CONSTRAINT conversations_type_shape CHECK (\n    (type = 'direct' AND direct_user_low IS NOT NULL AND direct_user_high IS NOT NULL AND title IS NULL)\n    OR (type = 'group' AND direct_user_low IS NULL AND direct_user_high IS NULL AND title IS NOT NULL AND char_length(title) BETWEEN 1 AND 120)\n  )\n);\nCREATE UNIQUE INDEX IF NOT EXISTS conversations_direct_pair_idx ON conversations (direct_user_low, direct_user_high) WHERE type = 'direct' AND closed_at IS NULL;\n\nCREATE TABLE IF NOT EXISTS conversation_members (\n  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,\n  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,\n  role member_role NOT NULL DEFAULT 'member',\n  joined_at timestamptz NOT NULL DEFAULT now(),\n  left_at timestamptz,\n  PRIMARY KEY (conversation_id, user_id)\n);\nCREATE INDEX IF NOT EXISTS conversation_members_user_active_idx ON conversation_members (user_id, conversation_id) WHERE left_at IS NULL;\nCREATE UNIQUE INDEX IF NOT EXISTS conversation_members_one_owner_idx ON conversation_members (conversation_id) WHERE role = 'owner' AND left_at IS NULL;\n\nCREATE TABLE IF NOT EXISTS conversation_events (\n  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,\n  seq bigint NOT NULL CHECK (seq > 0),\n  event_type varchar(64) NOT NULL CHECK (event_type ~ '^[a-z][a-z0-9_.-]{2,63}$'),\n  entity_id uuid,\n  payload jsonb NOT NULL,\n  occurred_at timestamptz NOT NULL DEFAULT now(),\n  PRIMARY KEY (conversation_id, seq),\n  CONSTRAINT conversation_events_payload_bound CHECK (octet_length(payload::text) <= 65536)\n);\nCREATE INDEX IF NOT EXISTS conversation_events_time_idx ON conversation_events (conversation_id, occurred_at);\n\nCREATE TABLE IF NOT EXISTS messages (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  conversation_id uuid NOT NULL,\n  seq bigint NOT NULL,\n  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,\n  client_id uuid NOT NULL,\n  kind message_kind NOT NULL DEFAULT 'text',\n  text text,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  CONSTRAINT messages_event_fk FOREIGN KEY (conversation_id, seq) REFERENCES conversation_events(conversation_id, seq) ON DELETE CASCADE,\n  CONSTRAINT messages_text_bound CHECK (text IS NULL OR char_length(text) BETWEEN 1 AND 4000),\n  CONSTRAINT messages_kind_shape CHECK ((kind = 'text' AND text IS NOT NULL AND char_length(btrim(text)) > 0) OR (kind = 'file' AND text IS NULL)),\n  UNIQUE (conversation_id, seq),\n  UNIQUE (conversation_id, sender_id, client_id)\n);\nCREATE INDEX IF NOT EXISTS messages_conversation_order_idx ON messages (conversation_id, seq);\n\nCREATE TABLE IF NOT EXISTS attachments (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  message_id uuid NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,\n  file_name varchar(255) NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 255),\n  media_type varchar(64) NOT NULL CHECK (media_type IN ('image/png', 'image/jpeg', 'application/pdf', 'text/plain')),\n  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),\n  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),\n  data bytea NOT NULL,\n  created_at timestamptz NOT NULL DEFAULT now()\n);\n\nCREATE TABLE IF NOT EXISTS calls (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,\n  initiator_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,\n  client_id uuid NOT NULL,\n  mode call_mode NOT NULL,\n  state call_state NOT NULL DEFAULT 'ringing',\n  room_name varchar(80) NOT NULL UNIQUE,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  active_at timestamptz,\n  ended_at timestamptz,\n  end_reason varchar(80),\n  UNIQUE (conversation_id, initiator_id, client_id),\n  CHECK ((state = 'ended' AND ended_at IS NOT NULL) OR (state <> 'ended' AND ended_at IS NULL))\n);\nCREATE UNIQUE INDEX IF NOT EXISTS calls_one_open_per_conversation_idx ON calls (conversation_id) WHERE state <> 'ended';\nCREATE INDEX IF NOT EXISTS calls_conversation_idx ON calls (conversation_id, created_at DESC);\n\nCREATE TABLE IF NOT EXISTS call_participants (\n  call_id uuid NOT NULL REFERENCES calls(id) ON DELETE CASCADE,\n  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,\n  session_id uuid REFERENCES sessions(id) ON DELETE SET NULL,\n  state participant_state NOT NULL DEFAULT 'invited',\n  livekit_identity varchar(128),\n  admission_expires_at timestamptz,\n  joined_at timestamptz,\n  left_at timestamptz,\n  PRIMARY KEY (call_id, user_id),\n  UNIQUE (call_id, livekit_identity)\n);\nCREATE INDEX IF NOT EXISTS call_participants_session_idx ON call_participants (session_id) WHERE session_id IS NOT NULL;\n\nCREATE TABLE IF NOT EXISTS media_jobs (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  kind media_job_kind NOT NULL,\n  call_id uuid REFERENCES calls(id) ON DELETE CASCADE,\n  participant_user_id uuid REFERENCES users(id) ON DELETE CASCADE,\n  state media_job_state NOT NULL DEFAULT 'pending',\n  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),\n  run_after timestamptz NOT NULL DEFAULT now(),\n  last_error text,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  completed_at timestamptz,\n  UNIQUE (kind, call_id, participant_user_id, state)\n);\nCREATE INDEX IF NOT EXISTS media_jobs_ready_idx ON media_jobs (run_after, id) WHERE state IN ('pending', 'failed');\n\nCREATE TABLE IF NOT EXISTS webhook_receipts (\n  provider varchar(32) NOT NULL,\n  provider_event_id varchar(255) NOT NULL,\n  received_at timestamptz NOT NULL DEFAULT now(),\n  payload_hash bytea NOT NULL CHECK (octet_length(payload_hash) = 32),\n  PRIMARY KEY (provider, provider_event_id)\n);\n\nCREATE TABLE IF NOT EXISTS quality_samples (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  call_id uuid NOT NULL REFERENCES calls(id) ON DELETE CASCADE,\n  participant_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  study_session varchar(64) NOT NULL CHECK (study_session ~ '^[a-zA-Z0-9_-]{8,64}$'),\n  window_start timestamptz NOT NULL,\n  schema_version smallint NOT NULL DEFAULT 1 CHECK (schema_version = 1),\n  packets_received integer NOT NULL CHECK (packets_received >= 0),\n  packets_lost integer NOT NULL CHECK (packets_lost >= 0),\n  jitter_ms numeric(12,3) NOT NULL CHECK (jitter_ms >= 0),\n  rtt_ms numeric(12,3) NOT NULL CHECK (rtt_ms >= 0),\n  bitrate_kbps numeric(14,3) NOT NULL CHECK (bitrate_kbps >= 0),\n  track_present boolean NOT NULL,\n  scenario varchar(32),\n  created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE INDEX IF NOT EXISTS quality_samples_time_idx ON quality_samples (study_session, window_start);\n\nCREATE OR REPLACE FUNCTION chatisen_notify_conversation_event() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  PERFORM pg_notify('chatisen_conversation_events', json_build_object('conversationId', NEW.conversation_id::text, 'seq', NEW.seq::text)::text);\n  RETURN NEW;\nEND;\n$$;\nDROP TRIGGER IF EXISTS conversation_events_notify ON conversation_events;\nCREATE TRIGGER conversation_events_notify AFTER INSERT ON conversation_events FOR EACH ROW EXECUTE FUNCTION chatisen_notify_conversation_event();\n\nCREATE TABLE IF NOT EXISTS _chatisen_migrations (\n  id varchar(255) PRIMARY KEY,\n  applied_at timestamptz NOT NULL DEFAULT now()\n);\n\n",
    "002_group_commands.sql": "-- Persist idempotency keys for group creation independently of message retries.\nCREATE TABLE group_creation_commands (\n  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  client_id uuid NOT NULL,\n  command_hash bytea NOT NULL CHECK (octet_length(command_hash) = 32),\n  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  PRIMARY KEY (user_id, client_id)\n);\n",
    "003_calls_p2p_push.sql": "-- Appels à deux en pair-à-pair, topic personnel et notifications Web Push.\nALTER TABLE calls ADD COLUMN IF NOT EXISTS topology varchar(3) NOT NULL DEFAULT 'p2p';\nALTER TABLE calls DROP CONSTRAINT IF EXISTS calls_topology_check;\nALTER TABLE calls ADD CONSTRAINT calls_topology_check CHECK (topology IN ('p2p', 'sfu'));\n\n-- Événements du topic user:{userId}. PostgreSQL les conserve brièvement : une offre vidéo\n-- dépasse la taille d'une notification NOTIFY, qui ne transporte donc que l'identifiant.\nCREATE TABLE IF NOT EXISTS user_events (\n  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  session_id uuid,\n  frame jsonb NOT NULL,\n  created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE INDEX IF NOT EXISTS user_events_created_idx ON user_events (created_at);\n\nCREATE TABLE IF NOT EXISTS push_subscriptions (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,\n  endpoint text NOT NULL UNIQUE,\n  p256dh text NOT NULL,\n  auth text NOT NULL,\n  created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions (user_id);\n\n-- File d'envoi écrite dans la transaction de l'événement (message ou appel).\nCREATE TABLE IF NOT EXISTS push_outbox (\n  event_id uuid PRIMARY KEY,\n  kind varchar(16) NOT NULL CHECK (kind IN ('message', 'call')),\n  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,\n  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,\n  created_at timestamptz NOT NULL DEFAULT now(),\n  expanded_at timestamptz\n);\nCREATE INDEX IF NOT EXISTS push_outbox_pending_idx ON push_outbox (created_at) WHERE expanded_at IS NULL;\n\nCREATE TABLE IF NOT EXISTS push_deliveries (\n  event_id uuid NOT NULL REFERENCES push_outbox(event_id) ON DELETE CASCADE,\n  subscription_id uuid NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,\n  state varchar(16) NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'failed', 'expired')),\n  attempts integer NOT NULL DEFAULT 0,\n  available_at timestamptz NOT NULL DEFAULT now(),\n  lease_until timestamptz,\n  PRIMARY KEY (event_id, subscription_id)\n);\nCREATE INDEX IF NOT EXISTS push_deliveries_pending_idx ON push_deliveries (available_at) WHERE state = 'pending';\n",
    "004_module_schemas.sql": "-- Un schéma SQL par module du monolithe, plus « realtime » pour le noyau (journal et outbox).\n-- Migration non rétrocompatible : l'ancienne API ne retrouve plus ses tables après son passage.\n-- Elle précède la mise en service de la cible ; les suivantes devront rester compatibles.\n\n-- Les tables retirées plus bas n'ont jamais été écrites par la version PostgreSQL : on le vérifie.\nDO $$ BEGIN\n  IF EXISTS (SELECT 1 FROM public.attachments) OR EXISTS (SELECT 1 FROM public.quality_samples) THEN\n    RAISE EXCEPTION 'attachments ou quality_samples contient des données : migration à revoir';\n  END IF;\nEND $$;\n\nCREATE SCHEMA identity;\nCREATE SCHEMA groups;\nCREATE SCHEMA messaging;\nCREATE SCHEMA files;\nCREATE SCHEMA calls;\nCREATE SCHEMA quality;\nCREATE SCHEMA notifications;\nCREATE SCHEMA realtime;\n\n-- identity ------------------------------------------------------------------\nALTER TABLE public.users SET SCHEMA identity;\nALTER TABLE public.sessions SET SCHEMA identity;\nALTER TABLE identity.users\n  ADD COLUMN global_role varchar(8) NOT NULL DEFAULT 'user' CHECK (global_role IN ('user', 'admin')),\n  ADD COLUMN disabled_at timestamptz;\nCREATE TABLE identity.audit_log (\n  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  actor_id uuid NOT NULL,\n  action varchar(64) NOT NULL CHECK (action ~ '^[a-z][a-z0-9_.-]{2,63}$'),\n  target_type varchar(32) NOT NULL,\n  target_id uuid NOT NULL,\n  detail jsonb NOT NULL DEFAULT '{}',\n  occurred_at timestamptz NOT NULL DEFAULT now()\n);\n\n-- groups --------------------------------------------------------------------\nALTER TYPE public.conversation_type SET SCHEMA groups;\nALTER TYPE public.member_role SET SCHEMA groups;\n-- La valeur n'est pas utilisée dans cette transaction, ce que PostgreSQL exige.\nALTER TYPE groups.member_role ADD VALUE IF NOT EXISTS 'moderator' BEFORE 'member';\nALTER TABLE public.conversations SET SCHEMA groups;\nALTER TABLE public.conversation_members SET SCHEMA groups;\nALTER TABLE groups.conversation_members RENAME TO members;\nALTER TABLE public.group_creation_commands SET SCHEMA groups;\nALTER TABLE groups.group_creation_commands RENAME TO creation_commands;\n\n-- realtime : le numéro de séquence et le journal appartiennent au noyau -------\nCREATE TABLE realtime.streams (\n  id uuid PRIMARY KEY,\n  last_seq bigint NOT NULL DEFAULT 0 CHECK (last_seq >= 0),\n  updated_at timestamptz NOT NULL DEFAULT now()\n);\nINSERT INTO realtime.streams (id, last_seq, updated_at) SELECT id, last_seq, updated_at FROM groups.conversations;\nALTER TABLE groups.conversations DROP COLUMN last_seq, DROP COLUMN updated_at;\n\nDROP TRIGGER IF EXISTS conversation_events_notify ON public.conversation_events;\nDROP FUNCTION IF EXISTS public.chatisen_notify_conversation_event();\nALTER TABLE public.conversation_events SET SCHEMA realtime;\nALTER TABLE realtime.conversation_events RENAME TO events;\nALTER TABLE realtime.events RENAME COLUMN conversation_id TO stream_id;\n-- Le contrat nomme « id » l'identifiant du message dans l'événement.\nUPDATE realtime.events SET payload = (payload - 'messageId') || jsonb_build_object('id', payload -> 'messageId') WHERE payload ? 'messageId';\n\nCREATE FUNCTION realtime.notify_event() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  PERFORM pg_notify('chatisen_conversation_events', json_build_object('conversationId', NEW.stream_id::text, 'seq', NEW.seq::text)::text);\n  RETURN NEW;\nEND;\n$$;\nCREATE TRIGGER events_notify AFTER INSERT ON realtime.events FOR EACH ROW EXECUTE FUNCTION realtime.notify_event();\n\nALTER TABLE public.user_events SET SCHEMA realtime;\n\n-- Événements destinés aux modules situés plus haut dans le graphe de dépendances.\nCREATE TABLE realtime.outbox (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  event_type varchar(64) NOT NULL CHECK (event_type ~ '^[a-z][a-z0-9_.-]{2,63}$'),\n  conversation_id uuid NOT NULL,\n  actor_id uuid NOT NULL,\n  entity_id uuid NOT NULL,\n  payload jsonb NOT NULL DEFAULT '{}',\n  created_at timestamptz NOT NULL DEFAULT now(),\n  processed_at timestamptz\n);\nCREATE INDEX outbox_pending_idx ON realtime.outbox (event_type, created_at) WHERE processed_at IS NULL;\n\n-- messaging -----------------------------------------------------------------\nALTER TYPE public.message_kind SET SCHEMA messaging;\nALTER TABLE public.messages SET SCHEMA messaging;\nALTER TABLE messaging.messages ADD COLUMN file_id uuid;\nALTER TABLE messaging.messages DROP CONSTRAINT messages_kind_shape;\nALTER TABLE messaging.messages ADD CONSTRAINT messages_kind_shape CHECK (\n  (kind = 'text' AND file_id IS NULL AND text IS NOT NULL AND char_length(btrim(text)) > 0)\n  OR (kind = 'file' AND file_id IS NOT NULL AND (text IS NULL OR char_length(btrim(text)) > 0)));\nCREATE UNIQUE INDEX messages_file_idx ON messaging.messages (file_id) WHERE file_id IS NOT NULL;\n\n-- files : les octets vont dans Cloud Storage, la base ne garde que la fiche ----\nDROP TABLE public.attachments;\nCREATE TABLE files.files (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  conversation_id uuid NOT NULL,\n  owner_id uuid NOT NULL,\n  file_name varchar(255) NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 255),\n  media_type varchar(64) NOT NULL CHECK (media_type IN ('image/png', 'image/jpeg', 'application/pdf', 'text/plain')),\n  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 26214400),\n  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),\n  object_key varchar(200) NOT NULL UNIQUE,\n  state varchar(10) NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'available', 'rejected')),\n  created_at timestamptz NOT NULL DEFAULT now(),\n  completed_at timestamptz\n);\nCREATE INDEX files_pending_idx ON files.files (created_at) WHERE state = 'pending';\n\n-- calls ---------------------------------------------------------------------\nALTER TYPE public.call_mode SET SCHEMA calls;\nALTER TYPE public.call_state SET SCHEMA calls;\nALTER TYPE public.participant_state SET SCHEMA calls;\nALTER TYPE public.media_job_kind SET SCHEMA calls;\nALTER TYPE public.media_job_state SET SCHEMA calls;\nALTER TABLE public.calls SET SCHEMA calls;\nALTER TABLE public.call_participants SET SCHEMA calls;\nALTER TABLE calls.call_participants RENAME TO participants;\nALTER TABLE public.media_jobs SET SCHEMA calls;\nALTER TABLE public.webhook_receipts SET SCHEMA calls;\n-- Deux évictions du même participant peuvent attendre : une immédiate, une après l'expiration du jeton.\nALTER TABLE calls.media_jobs DROP CONSTRAINT media_jobs_kind_call_id_participant_user_id_state_key;\n\n-- quality -------------------------------------------------------------------\nDROP TABLE public.quality_samples;\nCREATE TABLE quality.samples (\n  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  call_id uuid NOT NULL,\n  participant_user_id uuid NOT NULL,\n  captured_at timestamptz NOT NULL,\n  packets_received bigint NOT NULL CHECK (packets_received >= 0),\n  packets_lost bigint NOT NULL CHECK (packets_lost >= 0),\n  jitter_ms numeric(12,3) NOT NULL CHECK (jitter_ms >= 0),\n  rtt_ms numeric(12,3) NOT NULL CHECK (rtt_ms >= 0),\n  bitrate_kbps numeric(14,3) NOT NULL CHECK (bitrate_kbps >= 0),\n  candidate_type varchar(5) NOT NULL CHECK (candidate_type IN ('host', 'srflx', 'prflx', 'relay')),\n  created_at timestamptz NOT NULL DEFAULT now(),\n  UNIQUE (call_id, participant_user_id, captured_at)\n);\n\n-- notifications ---------------------------------------------------------------\n-- Les envois en attente durent 120 secondes au plus : ils ne sont pas repris.\nDROP TABLE public.push_deliveries;\nDROP TABLE public.push_outbox;\nALTER TABLE public.push_subscriptions SET SCHEMA notifications;\nCREATE TABLE notifications.push_deliveries (\n  event_id uuid NOT NULL,\n  subscription_id uuid NOT NULL REFERENCES notifications.push_subscriptions(id) ON DELETE CASCADE,\n  kind varchar(16) NOT NULL CHECK (kind IN ('message', 'call')),\n  conversation_id uuid NOT NULL,\n  sender_id uuid NOT NULL,\n  entity_id uuid NOT NULL,\n  call_mode varchar(5),\n  event_at timestamptz NOT NULL,\n  state varchar(16) NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'failed', 'expired')),\n  attempts integer NOT NULL DEFAULT 0,\n  available_at timestamptz NOT NULL DEFAULT now(),\n  lease_until timestamptz,\n  PRIMARY KEY (event_id, subscription_id)\n);\nCREATE INDEX push_deliveries_pending_idx ON notifications.push_deliveries (available_at) WHERE state = 'pending';\n\n-- Aucune clé étrangère entre schémas : les références restent des UUID, et le module\n-- propriétaire garantit leur cohérence par ses ports et ses événements.\nDO $$\nDECLARE link record;\nBEGIN\n  FOR link IN\n    SELECT c.conrelid::regclass AS source, c.conname\n    FROM pg_constraint c\n    JOIN pg_class s ON s.oid = c.conrelid\n    JOIN pg_class t ON t.oid = c.confrelid\n    JOIN pg_namespace n ON n.oid = s.relnamespace\n    WHERE c.contype = 'f' AND s.relnamespace <> t.relnamespace\n      AND n.nspname IN ('identity', 'groups', 'messaging', 'files', 'calls', 'quality', 'notifications', 'realtime')\n  LOOP\n    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', link.source, link.conname);\n  END LOOP;\nEND $$;\n\nALTER TABLE realtime.events ADD CONSTRAINT events_stream_fk FOREIGN KEY (stream_id) REFERENCES realtime.streams(id) ON DELETE CASCADE;\n",
    "005_call_transport.sql": "ALTER TABLE calls.calls ADD COLUMN first_media_route text CHECK (first_media_route IN ('direct', 'relay'));\n",
    "006_file_attachment.sql": "SET LOCAL lock_timeout = '3s';\nALTER TABLE files.files ADD COLUMN attached_at timestamptz;\n",
    "007_operations.sql": "CREATE SCHEMA operations;\nCREATE TABLE operations.restart_gate (\n  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),\n  retry_at timestamptz,\n  operation_id uuid,\n  actor_id uuid,\n  target text CHECK (target IN ('app-a','app-b','sfu-1','sfu-2','coturn','supervision')),\n  vm_name text,\n  boot_before double precision,\n  started_at timestamptz,\n  uncertainty_audited boolean NOT NULL DEFAULT false,\n  CHECK (num_nonnulls(operation_id,actor_id,target,vm_name,boot_before,started_at) IN (0,6))\n);\nINSERT INTO operations.restart_gate DEFAULT VALUES;\n\nDO $$ BEGIN\n  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='chatisen_api') THEN\n    GRANT USAGE ON SCHEMA operations TO chatisen_api;\n    GRANT SELECT, UPDATE ON operations.restart_gate TO chatisen_api;\n  END IF;\nEND $$;\n"
  },
  "inventory": {
    "Retours de la deuxième revue": [
      [
        "Remarque du professeur",
        "Décision",
        "Où la voir"
      ],
      [
        "Le schéma unique mélange déploiement, composants, données et flux",
        "La planche globale reste. Des vues dédiées traitent chaque sujet : infrastructure, modules, MCD, contrats.",
        "Vues 5 à 9"
      ],
      [
        "Faire un bon monolithe modulaire, les microservices plus tard",
        "Une application Fastify, une image, des modules isolés sans cycle. Les microservices deviennent une trajectoire V3.",
        "Vue 7, section 3"
      ],
      [
        "Ajouter la gestion de groupes",
        "Module `groups` : conversations, membres, rôles et contrôle d'accès.",
        "Vue 7"
      ],
      [
        "Montrer le découpage : packages, couches ou hexagonal",
        "Graphe de dépendances et anatomie hexagonale d'un module.",
        "Vue 7"
      ],
      [
        "Isoler les données par module (*database per service*)",
        "Un schéma SQL par module, aucune FK entre schémas, accès par ports et événements.",
        "Vues 4 et 8"
      ],
      [
        "Fournir un MCD Merise séparé",
        "MCD avec entités, associations et cardinalités.",
        "Vue 8"
      ],
      [
        "Écrire l'API avant le code, en OpenAPI, orientée ressources",
        "`openapi.yaml` 3.1 : ressources au pluriel, verbes HTTP, schémas dans `components`. Vue UML générée.",
        "Vue 9"
      ],
      [
        "Décrire les topics et les messages de la WebSocket",
        "`asyncapi.yaml` 3.0 : topics, sens, schéma de chaque message.",
        "Vue 9"
      ],
      [
        "WebSocket ou SSE",
        "WebSocket conservée, SSE étudié et écarté avec ses raisons.",
        "Section 5"
      ],
      [
        "Authentification au niveau de Nginx",
        "Session vérifiée à la passerelle par `auth_request`. Les droits restent dans le module `groups`.",
        "Section 4"
      ],
      [
        "Ne pas laisser passer en clair entre proxy et application",
        "TLS rétabli du load balancer à Nginx. Nginx et l'API partagent le réseau Docker d'une même VM.",
        "Vue 6, section 9"
      ],
      [
        "TLS, certificats X.509, CSR, autorité de certification",
        "Chaîne TLS et PKI documentées, avec les commandes.",
        "Section 9"
      ],
      [
        "Identifier les SPOF et la haute disponibilité (Kubernetes)",
        "Tableau des points de défaillance. MIG autoréparant maintenant, GKE en évolution.",
        "Section 10"
      ],
      [
        "Prévoir le stockage des fichiers (Object Storage)",
        "Cloud Storage en V2, envoi direct par URL signée.",
        "Vues 5 et 6, section 7"
      ],
      [
        "Faire apparaître Grafana, Prometheus et les journaux",
        "VM de supervision et Cloud Logging pour la centralisation.",
        "Vue 6, section 11"
      ],
      [
        "Conteneurs et déploiement automatisé",
        "Docker Compose sur chaque VM, images par digest, CD GitHub Actions.",
        "Vue 6, section 12"
      ],
      [
        "Placer les fonctions futures dès maintenant, en les marquant",
        "Les vues indiquent le statut des extensions et des évolutions.",
        "Toutes les vues"
      ],
      [
        "Justifier chaque choix",
        "Tableau des choix, alternatives et limites.",
        "Choix techniques justifiés"
      ]
    ],
    "Réponses aux retours de présentation": [
      [
        "Retour (première revue)",
        "Décision visible",
        "Preuve attendue"
      ],
      [
        "VPC, zone et VM",
        "Projet GCP → VPC → sous-réseaux app, média et ops → VM zonales. Services managés hors sous-réseaux.",
        "Inventaire IaC des sous-réseaux, tags et zones."
      ],
      [
        "Client statique",
        "React/Vite produit HTML, CSS, JS et sw.js, servis par Nginx sur les deux VM.",
        "Digests des deux zones et sessions vérifiés. Comparaison du build servi par chaque VM à vérifier."
      ],
      [
        "Sens du CD",
        "GitHub Actions pousse les images puis déclenche migration et déploiement. La VM lit son image.",
        "Exécution CD avec SHA, digest et migration."
      ],
      [
        "STUN auto-hébergé",
        "coturn en europe-west4, plus de STUN Google dans la cible.",
        "Relais forcé essayé. Candidat srflx avec coturn seul à vérifier."
      ],
      [
        "Stockage relationnel",
        "PostgreSQL à la place du fichier JSON.",
        "Écritures concurrentes puis restauration."
      ],
      [
        "Web Push et service workers",
        "Fournisseurs nommés, un même /sw.js installé dans chaque navigateur.",
        "Remise onglet fermé et abonnement révoqué."
      ]
    ],
    "Couverture du sujet attendu": [
      [
        "Attendu",
        "Niveau",
        "Conception retenue",
        "État documenté",
        "Critère de recette"
      ],
      [
        "Authentication and user management",
        "Socle",
        "Module identity : comptes, Argon2id, sessions opaques, profils. Rôle admin en V2.",
        "En ligne : Argon2id, sessions révocables, auth_request, rôle admin. Accès vérifiés le 27/11 ([relevé](../etudes/recette-cible.md)). L’ancienne démo utilisait scrypt.",
        "Inscription, connexion, déconnexion, session révoquée refusée."
      ],
      [
        "Private and group messaging",
        "Socle",
        "Modules groups et messaging.",
        "En ligne : conversations privées et groupes ; un tiers ne lit rien ([relevé](../etudes/recette-cible.md)).",
        "Un tiers ne lit aucun message."
      ],
      [
        "Real-time delivery and history",
        "Socle",
        "WebSocket, journal numéroté, historique paginé.",
        "En ligne : livraison à 6 WebSocket derrière le load balancer ([relevé](../etudes/recette-cible.md)). Reprise `afterSeq` couverte par des tests de CI, coupure contrôlée en ligne à vérifier.",
        "Après coupure, aucun message perdu ni doublé."
      ],
      [
        "One-to-one voice call",
        "Socle",
        "WebRTC pair-à-pair, signalisation par le serveur, ICE avec coturn.",
        "En ligne : son reçu en direct et par coturn ([relevé](../etudes/recette-cible.md)). Reste : deux réseaux distincts.",
        "Son reçu entre deux réseaux, y compris en relais forcé."
      ],
      [
        "One-to-one video call",
        "Socle",
        "Même chemin que la voix, piste vidéo en plus.",
        "En ligne : images décodées en direct et par coturn ([relevé](../etudes/recette-cible.md)). Reste : deux réseaux distincts.",
        "Images décodées des deux côtés."
      ],
      [
        "Basic deployment and monitoring",
        "Socle",
        "Docker Compose, CD, Prometheus, Grafana, Cloud Logging.",
        "Livraison approuvée et digests vérifiés le 28/11. Onze cibles Prometheus et quatre règles chargées le 27/11. Réception de l’alerte externe et recherche dans le bucket régional à vérifier.",
        "Déploiement reproductible, alerte visible sur panne."
      ],
      [
        "Multi-participant video conferences",
        "Extension V2",
        "SFU LiveKit auto-hébergé, jeton de salle court.",
        "En ligne : conférence à trois, y compris par le relais, avec retrait d’un membre ([relevé](../etudes/recette-cible.md)). Reste : à quatre.",
        "Conférence à quatre, pistes reçues."
      ],
      [
        "File sharing",
        "Extension V2",
        "Cloud Storage, URL signées, métadonnées en SQL.",
        "En ligne : envoi vérifié par le serveur, téléchargement à l’identique, refus attendus ([relevé](../etudes/recette-cible.md)).",
        "Envoi et lecture réservés aux membres."
      ],
      [
        "Screen sharing",
        "Extension V2",
        "getDisplayMedia, remplacement de piste (à deux) ou piste publiée (SFU).",
        "Implémenté. Écran réel et conférence à vérifier.",
        "L'écran partagé est reçu, l'arrêt rend la caméra."
      ],
      [
        "Connection recovery",
        "Extension",
        "Reprise WebSocket par afterSeq. ICE restart pour les appels.",
        "Reprise WebSocket et ICE restart implémentés. Changement de réseau à vérifier.",
        "Changer de réseau pendant un appel et un échange."
      ],
      [
        "Communication quality indicators",
        "Extension V2",
        "getStats() toutes les 5 s, indicateur dans l'appel, envoi par lot.",
        "En ligne : indicateur affiché, mesures enregistrées ([relevé](../etudes/recette-cible.md)). Reste : essai sur réseau bridé.",
        "L'indicateur se dégrade sur réseau bridé."
      ],
      [
        "More advanced access control",
        "Extension",
        "Rôles de groupe, rôle moderator et admin global, journal d'audit.",
        "Rôles en ligne, matrice couverte par des tests de CI. Contrôle complet en cible à vérifier.",
        "Matrice des droits testée route par route."
      ],
      [
        "Improved scalability and availability",
        "Extension",
        "2 VM sur 2 zones, API sans état durable, SQL HA, MIG autoréparant.",
        "Arrêt d’une VM applicative et d’un SFU essayés ([relevé](../etudes/recette-cible.md)). Première livraison ordonnée observée avec une coupure. Attente corrigée du load balancer à vérifier.",
        "Arrêt d'une VM : le service continue."
      ],
      [
        "Performance and load testing",
        "Investigation",
        "k6 pour REST et WebSocket, lk load-test pour le SFU.",
        "À faire.",
        "Rapport avec p95, erreurs et ressources par palier."
      ],
      [
        "Communication quality analysis",
        "Investigation",
        "Mesures getStats() comparées entre direct et relais, réseau bridé.",
        "À faire.",
        "Graphiques perte, gigue et RTT par scénario."
      ],
      [
        "Infrastructure and resource optimisation",
        "Investigation",
        "Mesure CPU, mémoire, trafic TURN, puis dimensionnement et coût.",
        "À faire.",
        "Tableau coût et capacité avant et après."
      ],
      [
        "Security testing",
        "Investigation",
        "Tests d'accès, pnpm audit, Trivy, OWASP ZAP sur banc.",
        "Tests d’accès, de passerelle et de contrat, audit de dépendances et Trivy en CI. ZAP sur banc à faire.",
        "Constats classés, corrigés ou assumés."
      ],
      [
        "Data analysis",
        "Investigation",
        "Mesures anonymisées de qualité et d'usage, sans contenu.",
        "Script d'amorce analysis/study.py, sans données.",
        "Jeu de données décrit et analyse rejouable."
      ],
      [
        "AI-based feature or proof of concept",
        "Investigation",
        "Détection d'anomalies de qualité d'appel (proposition).",
        "Proposé.",
        "Comparaison avec de simples seuils sur des pannes provoquées."
      ]
    ],
    "Modules et propriété des données": [
      [
        "Module",
        "Responsabilité",
        "Importe",
        "Schéma et tables",
        "Port public",
        "Périmètre"
      ],
      [
        "identity",
        "Comptes, profils, mots de passe, sessions, rôle global, audit.",
        "Aucun",
        "identity : users, sessions, audit_log",
        "SessionVerifier, UserDirectory, AuditTrail",
        "MVP et lot D"
      ],
      [
        "groups",
        "Conversations privées et de groupe, membres, rôles, contrôle d'accès.",
        "identity",
        "groups : conversations, members, creation_commands",
        "AccessPolicy",
        "MVP"
      ],
      [
        "files",
        "Métadonnées, droits, URL signées.",
        "groups",
        "files : files",
        "FileCatalog",
        "V2"
      ],
      [
        "messaging",
        "Messages, ordre, historique, rattrapage.",
        "groups, files",
        "messaging : messages",
        "MessageTimeline",
        "MVP"
      ],
      [
        "calls",
        "Cycle d'appel, signaux, identifiants ICE, jeton de salle.",
        "groups",
        "calls : calls, participants, media_jobs, webhook_receipts",
        "CallRegistry",
        "MVP, conférence V2"
      ],
      [
        "quality",
        "Mesures getStats() et synthèse par appel. Export anonymisé à réaliser pour l’étude.",
        "calls",
        "quality : samples",
        "QualityReport",
        "V2 et investigation"
      ],
      [
        "notifications",
        "Abonnements Web Push, envoi, retries.",
        "groups, identity",
        "notifications : push_subscriptions, push_deliveries",
        "PushSubscriptions",
        "MVP+"
      ],
      [
        "operations",
        "Vue d’ensemble du webmaster et redémarrages bornés.",
        "identity",
        "operations : restart_gate",
        "OperationsService",
        "Lot D"
      ]
    ],
    "Composants et placement": [
      [
        "Composant",
        "Implantation",
        "Rôle et critère de sortie"
      ],
      [
        "Load balancer",
        "Load balancer applicatif externe régional, adresse réservée, certificat public posé par l’équipe (§14).",
        "HTTPS et WSS 443, redirection 80, backends en HTTPS 8443. Retrait d'un backend défaillant."
      ],
      [
        "Réseau",
        "VPC chatisen-cible : app 10.40.10.0/24, média 10.40.20.0/24, ops 10.40.30.0/24. Proxys régionaux 10.40.50.0/24, accès privé aux services gérés 10.40.32.0/20.",
        "VM app sans IP publique, sortie par Cloud NAT."
      ],
      [
        "VM applicatives",
        "MIG régional de 2 VM Debian 13, zones a et b. Docker Compose : nginx, api, cloud-sql-proxy, node-exporter.",
        "Digests vérifiés le 28/11. Autoréparation du groupe."
      ],
      [
        "API",
        "Monolithe modulaire Fastify, port 3000 non publié, /metrics sur 9091.",
        "Aucun état durable local : reprise sur l'autre VM par session SQL et curseur."
      ],
      [
        "PostgreSQL",
        "Cloud SQL PostgreSQL 17 régional HA, IP privée.",
        "Sauvegardes en multi-région `eu` et PITR. 14 contrôles de contenu identiques dans une restauration isolée."
      ],
      [
        "coturn",
        "VM dédiée, IPv4 réservée, certificat public.",
        "STUN et TURN UDP 3478, TLS 5349. Relais essayé. Candidat srflx à vérifier."
      ],
      [
        "Supervision",
        "VM ops : Prometheus, node-exporter local et Grafana par Compose.",
        "Collecte et alertes, Grafana par IAP (FW2), lecture Prometheus par la console (FW7)."
      ],
      [
        "Journaux",
        "Ops Agent vers le bucket Cloud Logging de la cible en `europe-west4`, rétention 30 jours.",
        "Corrélation locale par requestId et envoi à Cloud Logging observés. Recherche régionale à vérifier."
      ],
      [
        "SFU (V2)",
        "2 VM LiveKit, une par zone.",
        "Une salle sur un nœud à la fois. Ouverture d’une salle sur le SFU restant essayée, reprise d’une salle active à vérifier."
      ],
      [
        "Redis (V2)",
        "Memorystore Redis 7.2 Standard HA, 1 Go, IP privée, TLS et AUTH.",
        "Coordination des deux SFU."
      ],
      [
        "Fichiers (V2)",
        "Bucket Cloud Storage privé europe-west4.",
        "URL signées courtes, droits revérifiés."
      ],
      [
        "Livraison",
        "GitHub Actions (`cible-images`, `cible`), identité fédérée OIDC, Artifact Registry et Cloud Run Job.",
        "Approbation avant migration et canari APP-A."
      ]
    ],
    "Pare-feu de la cible": [
      [
        "Règle",
        "Sources et cible",
        "Ports et contrôle",
        "Recette"
      ],
      [
        "Frontal hors VPC",
        "Internet → load balancer régional.",
        "TCP 443, TCP 80 redirigé en 308.",
        "HTTPS et WebSocket observés, redirection à vérifier."
      ],
      [
        "FW1",
        "Proxys 10.40.50.0/24 et sondes GCP 35.191.0.0/16, 130.211.0.0/22 → tag `app`.",
        "TCP 8443.",
        "Arrêt d’une VM essayé. Refus d’accès direct et attente stable du LB à vérifier."
      ],
      [
        "FW2",
        "IAP 35.235.240.0/20 → tags `app`, `ops`, `turn`, `sfu`.",
        "TCP 22, et TCP 3000 vers `ops` pour Grafana.",
        "IAP et refus hors IAM à vérifier."
      ],
      [
        "FW3",
        "Tag `ops` → tags `app`, `turn`, `sfu`.",
        "TCP 9091, 9100, 9641 (coturn), 6789 (LiveKit).",
        "11 cibles sur 11 observées le 27/11."
      ],
      [
        "FW4",
        "Internet → tag `turn`.",
        "UDP 3478, TCP 5349 et TCP 80 pour ACME. Allocations TURN authentifiées.",
        "Relais essayé. Expiration et renouvellement à vérifier."
      ],
      [
        "FW5",
        "Internet → tag `turn`.",
        "UDP 49160–49200, pairs privés filtrés par coturn.",
        "Relais forcé essayé. Refus des pairs privés à vérifier sur banc."
      ],
      [
        "FW6",
        "Internet → tag `sfu` pour le média. Tag `app` → tag `sfu` pour l’API.",
        "UDP 7882 et TCP 7881 publics, TCP 7880 réservé aux VM app.",
        "Conférence essayée. Refus d’accès direct à l’API à vérifier."
      ],
      [
        "FW7",
        "Tag `app` → tag `ops`.",
        "TCP 9090 privé pour la console.",
        "Accès depuis les VM app et refus depuis Internet et les VM média à vérifier."
      ],
      [
        "ACME du site",
        "Tag `app` → tag `ops`.",
        "TCP 8080, distinct de FW7.",
        "Chemin du défi à vérifier au renouvellement."
      ],
      [
        "Autres entrées",
        "Toute source → VM.",
        "Refus implicite du VPC.",
        "Exposition TCP/UDP à vérifier sur banc."
      ]
    ],
    "Flux de la cible": [
      [
        "Flux",
        "Origine → destination",
        "Protocole, données et responsabilité",
        "Vérification"
      ],
      [
        "T01 · DNS",
        "Navigateurs → résolveur public",
        "DNS de l’école pour le web, `sslip.io` pour coturn. IP web réaffectée au LB.",
        "Bascule sans changement DNS observée. Deux réseaux à vérifier."
      ],
      [
        "T02 · Entrée",
        "Navigateurs → LB régional",
        "HTTPS/WSS TCP 443, HTTP 80 redirigé, certificat public posé par l’équipe.",
        "Sessions et WSS observées. Redirection et échéance à vérifier."
      ],
      [
        "T03 · Distribution",
        "LB → Nginx a et b",
        "HTTPS 8443. Sondes LB `/healthz-edge` relayées à `/readyz`. Le MIG a sa propre sonde.",
        "Arrêt d’une VM essayé. Attente stable à vérifier en livraison."
      ],
      [
        "T04 · Statique",
        "Nginx → navigateurs",
        "Build React, `/sw.js` et `/architecture/` depuis l’image edge.",
        "Lecteur comparé à la bascule, digests vérifiés le 28/11."
      ],
      [
        "T05 · Routage",
        "Nginx → API",
        "HTTP dans Docker sur la VM, port 3000. REST `/api/v1` et WebSocket `/api/v1/ws`.",
        "Métriques et contrôle interne absents du frontal lors de l’essai. Exposition du port API à vérifier sur banc."
      ],
      [
        "T06 · Authentification",
        "Navigateur → identity, Nginx → identity",
        "Argon2id, session opaque, cookie, CSRF, `auth_request`.",
        "Session reconnue puis révoquée sur les deux VM, limite de débit observée."
      ],
      [
        "T07 · Écriture",
        "messaging → PostgreSQL",
        "Clé client, droit, numéro, message, événement et outbox en une transaction.",
        "Renvoi sans doublon observé, concurrence à vérifier."
      ],
      [
        "T08 · Temps réel",
        "API a et b → navigateurs",
        "LISTEN/NOTIFY, journal, WSS par topics, reprise `afterSeq`.",
        "Six WebSocket derrière le LB. Reconnexion sans perte à vérifier en cible."
      ],
      [
        "T09 · Données",
        "API → Cloud SQL Auth Proxy → Cloud SQL",
        "Tunnel authentifié et chiffré sur IP privée. Rôle `chatisen_api` limité aux données.",
        "Rôle en service et ancien accès retiré. DDL couvert sur base jetable. Absence d’accès SQL public à vérifier."
      ],
      [
        "T10 · Signalisation",
        "Navigateur → calls → correspondant",
        "Offre, réponse et candidats via REST à l’aller, topic `user:{id}` au retour.",
        "Appels observés, isolation des signaux à vérifier en cible."
      ],
      [
        "T11 · Média direct",
        "Navigateur A ↔ navigateur B",
        "WebRTC, ICE, DTLS-SRTP, hors des VM app.",
        "Son et image simulés reçus sur un poste. Deux réseaux à vérifier."
      ],
      [
        "T12 · STUN et TURN",
        "Navigateurs ↔ coturn",
        "STUN et TURN UDP 3478, TURN/TLS TCP 5349, relais UDP 49160–49200. Identifiants bornés par la session et une heure.",
        "Relais observé. `srflx`, expiration et deux réseaux à vérifier."
      ],
      [
        "T13 · Conférence",
        "Navigateurs ↔ SFU, Nginx et API → SFU, SFU ↔ Redis",
        "Jeton de salle 60 s. TCP 7880 privé, média UDP 7882 ou TCP 7881 et coordination Redis avec TLS/AUTH.",
        "Trois participants en direct et par relais, retrait d’un membre et ouverture après arrêt du SFU 1. Quatre participants et reprise d’une salle active à vérifier."
      ],
      [
        "T14 · Envoi Push",
        "notifications → fournisseur",
        "HTTPS 443 via Cloud NAT, VAPID, contenu chiffré, 120 s (message), 45 s (appel).",
        "Remise Chrome observée. Expiration, droits et reprises à vérifier en cible."
      ],
      [
        "T15 · Remise Push",
        "Fournisseur → service worker",
        "Réveil de `/sw.js`, notification et clic vers le fil.",
        "Chrome observé. Autres navigateurs et révocation complète à vérifier."
      ],
      [
        "T16 · Exploitation",
        "Exploitant → Google Cloud",
        "IAP et OS Login pour SSH, tunnel IAP vers Grafana. Console/API GCP via IAM, MFA attendu.",
        "Accès et refus hors IAM à vérifier."
      ],
      [
        "T17 · Observabilité",
        "Prometheus → VM, Ops Agent → Cloud Logging",
        "Collecte toutes les 15 s, journaux structurés, bucket régional, alerte externe Cloud Monitoring.",
        "11 cibles et 4 règles chargées. Corrélation locale et envoi observés. Recherche régionale et déclenchement d’une alerte sur panne à vérifier."
      ],
      [
        "T18 · Images",
        "GitHub Actions `cible-images` → Artifact Registry",
        "CI verte sur le SHA exact de `main`, audit, analyse des images et publication par digest avec `sa-images` fédéré.",
        "Digests vérifiés le 28/11. Traçabilité du SHA à l’image à vérifier lors de la prochaine livraison."
      ],
      [
        "T19 · Déploiement",
        "GitHub Actions `cible` → Google Cloud",
        "Approbation, `sa-deploy`, Cloud Run Job, canari APP-A puis APP-B après 90 s de contrôles stables (digests, LB et sonde publique).",
        "Première livraison en 9 minutes avec coupure d’environ 45 s. Correction et retour arrière à vérifier en cible."
      ],
      [
        "T20 · Lecture d’image",
        "VM → Artifact Registry",
        "Récupération par digest avec le compte lecteur. Digests actifs publiés dans les attributs de VM et les métriques.",
        "Digests vérifiés le 28/11."
      ],
      [
        "T21 · Reprise",
        "Cloud SQL → sauvegardes et clone isolé",
        "Sauvegardes en `eu`, PITR.",
        "14 contrôles de contenu identiques sur 14. Perte de données (RPO) et délai de reprise (RTO) à mesurer."
      ],
      [
        "T22 · Fichiers",
        "Navigateur ↔ Cloud Storage",
        "PUT/GET HTTPS signés, fiche SQL, contrôle d’intégrité, plafond 25 Mio et nettoyage.",
        "Intégrité et refus observés. Expiration et nettoyage à vérifier."
      ],
      [
        "T23 · Console",
        "Navigateur admin → Nginx → API",
        "`/administration`, REST, session et CSRF. Agrégats par façades, audit et coordination SQL via T09.",
        "Matrice du §15 et parcours mobile/ordinateur à vérifier en cible."
      ],
      [
        "T24 · Métriques",
        "API → Prometheus",
        "HTTP privé TCP 9090 (FW7), requêtes prédéfinies. T17/FW3 collecte les digests et la disponibilité, avec une collecte locale sur la supervision.",
        "Indisponibilité de chaque source et absence d’adresse interne dans les réponses à vérifier."
      ],
      [
        "T25 · Exploitation bornée",
        "API → métadonnées GCE, Compute et Cloud SQL Admin",
        "Jeton du compte VM, API GCP HTTPS 443. Date de la dernière sauvegarde réussie et redémarrage d’une seule VM autorisée.",
        "Cibles IAM et refus hors périmètre à vérifier."
      ],
      [
        "T26 · Échéances TLS",
        "API → LB et coturn publics",
        "Certificat servi avec le nom public, TLS TCP 443 et 5349. Seuil d’alerte de 30 jours.",
        "Comparaison aux certificats servis à vérifier."
      ]
    ],
    "Points de défaillance uniques": [
      [
        "Élément",
        "Démo archivée",
        "Cible",
        "Effet d'une panne dans la cible",
        "Parade ou évolution"
      ],
      [
        "Serveur applicatif",
        "SPOF : une VM, un processus",
        "2 VM sur 2 zones",
        "Les sockets de la VM se reconnectent sur l'autre.",
        "MIG autoréparant, autoscaling possible."
      ],
      [
        "Base de données",
        "SPOF : fichier JSON sur un disque",
        "Cloud SQL HA",
        "Bascule automatique, courte interruption.",
        "PITR contre l'erreur humaine. Panne de région non couverte."
      ],
      [
        "STUN et TURN",
        "STUN Google, aucun TURN",
        "Une VM coturn : **SPOF restant**",
        "Les nouveaux appels qui ont besoin de STUN ou du relais échouent.",
        "Deuxième coturn en zone b, les deux dans iceServers."
      ],
      [
        "Entrée web",
        "IP de la VM",
        "Load balancer géré",
        "Service géré réparti.",
        "Aucune action propre au projet."
      ],
      [
        "DNS de l'ISEN",
        "SPOF externe",
        "SPOF externe",
        "Nom introuvable.",
        "Assumé et documenté."
      ],
      [
        "SFU (V2)",
        "Absent",
        "2 nœuds",
        "Une salle active sur le nœud perdu est interrompue.",
        "Ouverture sur le SFU restant observée. Reprise d’une salle active à vérifier."
      ],
      [
        "Redis (V2)",
        "Absent",
        "Memorystore Standard",
        "Courte coupure de coordination.",
        "Réplica géré."
      ],
      [
        "Supervision",
        "Sans objet",
        "Une VM : SPOF sans effet métier",
        "Plus de tableaux, le service continue.",
        "Sonde Cloud Monitoring sur /healthz-edge."
      ],
      [
        "GitHub",
        "Sans objet",
        "SPOF de livraison seulement",
        "Aucun déploiement possible.",
        "Images précédentes conservées dans le registre."
      ]
    ],
    "Choix techniques justifiés": [
      [
        "Choix",
        "Alternatives étudiées",
        "Raison",
        "Limite ou moment de revoir"
      ],
      [
        "Monolithe modulaire",
        "Microservices, Kubernetes",
        "Un déploiement, des transactions simples, adapté à trois semaines.",
        "Équipes ou charges différentes par module."
      ],
      [
        "React et Vite",
        "Preact, JavaScript sans framework",
        "Écosystème large, client TypeScript déjà écrit (apps/web/src). Build statique.",
        "Preact si le poids du bundle devient mesurable. La démo archivée utilisait un client sans framework."
      ],
      [
        "TypeScript et Node.js",
        "Java et Spring",
        "Même langage au front et au back, types partageables, E/S asynchrones adaptées à de nombreuses sockets.",
        "Calcul intensif : à sortir de la boucle d'événements."
      ],
      [
        "Fastify",
        "Express, NestJS",
        "Validation par schémas, plugins pour isoler les modules, déjà en place.",
        "NestJS imposerait plus de structure."
      ],
      [
        "PostgreSQL",
        "MongoDB, fichier JSON",
        "Relations, transactions, contraintes, LISTEN/NOTIFY.",
        "Partitionnement ou cache si l'historique grossit beaucoup."
      ],
      [
        "Object Storage pour les fichiers",
        "bytea en base, base documentaire, pair-à-pair",
        "Adapté aux gros objets, envoi direct, base légère. Remplace le choix bytea de l'ADR 001, limité à 5 Mio.",
        "Ajoute une cohérence base et objet à nettoyer."
      ],
      [
        "WebSocket multiplexée",
        "SSE, polling",
        "Bidirectionnelle, reprise codée et testée.",
        "SSE si le client n'envoie plus rien sur le canal."
      ],
      [
        "REST et OpenAPI",
        "gRPC, SOAP",
        "Orienté ressources, natif pour le navigateur, outillage.",
        "gRPC entre services en V3 si utile."
      ],
      [
        "AsyncAPI",
        "Documentation libre",
        "Décrit topics et messages dans un format outillé.",
        "Validation des trames en CI."
      ],
      [
        "Sessions opaques en base",
        "JWT",
        "Révocation immédiate, rien d'exploitable stocké en clair.",
        "Une lecture par requête, à mettre en cache si mesuré."
      ],
      [
        "Nginx avec auth_request",
        "Auth dans chaque module, Kong, APISIX, Keycloak",
        "Fonction transverse en un point sans nouvelle brique.",
        "Passerelle dédiée avec plusieurs services, Keycloak avec un SSO."
      ],
      [
        "Pair-à-pair à deux, SFU à plusieurs",
        "Tout par SFU, maillage, MCU",
        "Aucun média sur les VM à deux ; débit maîtrisé en conférence.",
        "Qualité côté serveur et enregistrement demanderaient le SFU."
      ],
      [
        "LiveKit",
        "mediasoup, Jitsi",
        "SFU prêt à héberger, SDK web, jetons par salle.",
        "Dépendance à son protocole."
      ],
      [
        "coturn auto-hébergé",
        "STUN Google, TURN managé",
        "Région et données maîtrisées, STUN et TURN ensemble.",
        "Exploitation à notre charge, SPOF tant qu'unique."
      ],
      [
        "MIG et Docker Compose",
        "GKE, Cloud Run",
        "Simple à comprendre, autoréparation, proche du banc local.",
        "GKE avec les microservices."
      ],
      [
        "Prometheus, Grafana et Cloud Logging",
        "Cloud Monitoring seul, serveur Syslog",
        "Déjà configurés dans le dépôt ; journaux centralisés gérés.",
        "Une VM à maintenir."
      ],
      [
        "GitHub Actions",
        "Jenkins, Cloud Build",
        "Au plus près du dépôt, OIDC vers GCP.",
        "Dépendance à GitHub."
      ]
    ],
    "15. Lot D · Console du webmaster": [
      [
        "Capacité",
        "Rôle `user` (quel que soit le rôle de groupe)",
        "Rôle global `admin`"
      ],
      [
        "Console, état, alertes et agrégats sans contenu",
        "Non",
        "Lecture"
      ],
      [
        "Comptes et audit paginés et filtrés",
        "Non",
        "Lecture des comptes et du journal"
      ],
      [
        "Désactiver, réactiver, révoquer les sessions, nommer ou retirer un administrateur",
        "Non",
        "Écriture avec CSRF. Le dernier admin actif est conservé. Un admin ne peut pas se désactiver."
      ],
      [
        "Lire les conversations, les messages ou les noms de fichiers par la console",
        "Non",
        "Non"
      ],
      [
        "Redémarrer une VM app ou un SFU",
        "Non",
        "Une cible connue, avec son pair sain"
      ],
      [
        "Redémarrer coturn ou la supervision",
        "Non",
        "Une cible connue, avec avertissement sur la coupure des relais ou des métriques"
      ],
      [
        "Arrêter, supprimer, créer, redimensionner, modifier un gabarit, déployer, exécuter une commande, accéder à SQL ou aux secrets",
        "Non",
        "Non"
      ]
    ],
    "Routes REST": [
      [
        "Méthode et ressource",
        "Rôle",
        "Module",
        "Périmètre",
        "Implémentation"
      ],
      [
        "GET /api/v1/users",
        "Chercher des utilisateurs par identifiant ou nom",
        "identity",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "POST /api/v1/users",
        "Créer un compte",
        "identity",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "GET /api/v1/users/me",
        "Lire son profil et obtenir le jeton CSRF",
        "identity",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "PATCH /api/v1/users/me",
        "Modifier son nom affiché",
        "identity",
        "MVP",
        "apps/api"
      ],
      [
        "PATCH /api/v1/users/{userId}",
        "Changer le rôle ou l’état d’un compte, ou révoquer ses sessions (administrateur)",
        "identity",
        "V2",
        "apps/api"
      ],
      [
        "GET /api/v1/audit-events",
        "Lire le journal d'audit (administrateur)",
        "identity",
        "V2",
        "apps/api"
      ],
      [
        "GET /api/v1/admin/users",
        "Rechercher et lister les comptes, y compris désactivés (administrateur)",
        "identity",
        "V2",
        "apps/api"
      ],
      [
        "GET /api/v1/admin/overview",
        "Lire la vue agrégée et l’état des redémarrages (administrateur)",
        "operations",
        "V2",
        "apps/api"
      ],
      [
        "POST /api/v1/admin/restarts",
        "Demander le redémarrage d’une VM autorisée (administrateur)",
        "operations",
        "V2",
        "apps/api"
      ],
      [
        "POST /api/v1/sessions",
        "Se connecter",
        "identity",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "DELETE /api/v1/sessions/current",
        "Se déconnecter (révocation en base)",
        "identity",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "GET /api/v1/conversations",
        "Lister ses conversations privées et de groupe",
        "groups",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "POST /api/v1/conversations",
        "Ouvrir (ou retrouver) une conversation privée",
        "groups",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "GET /api/v1/conversations/{conversationId}",
        "Lire une conversation et ses membres",
        "groups",
        "MVP",
        "apps/api"
      ],
      [
        "POST /api/v1/groups",
        "Créer un groupe (idempotent grâce à clientId)",
        "groups",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "PATCH /api/v1/groups/{groupId}",
        "Renommer un groupe (propriétaire)",
        "groups",
        "MVP",
        "apps/api"
      ],
      [
        "PUT /api/v1/groups/{groupId}/members/{userId}",
        "Ajouter un membre ou changer son rôle (dont transfert de propriété)",
        "groups",
        "MVP",
        "apps/api"
      ],
      [
        "DELETE /api/v1/groups/{groupId}/members/{userId}",
        "Retirer un membre, ou quitter le groupe si userId est le sien",
        "groups",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "GET /api/v1/conversations/{conversationId}/messages",
        "Lire l'historique, du plus récent au plus ancien",
        "messaging",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "POST /api/v1/conversations/{conversationId}/messages",
        "Envoyer un message (idempotent grâce à clientId)",
        "messaging",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "GET /api/v1/conversations/{conversationId}/events",
        "Rattraper le journal après une coupure",
        "messaging",
        "MVP",
        "apps/api"
      ],
      [
        "POST /api/v1/conversations/{conversationId}/calls",
        "Lancer un appel audio ou vidéo",
        "calls",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "GET /api/v1/calls",
        "Retrouver les appels qui sonnent (reprise après rechargement)",
        "calls",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "PATCH /api/v1/calls/{callId}",
        "Terminer un appel",
        "calls",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "PUT /api/v1/calls/{callId}/participants/me",
        "Accepter, refuser ou quitter un appel",
        "calls",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "POST /api/v1/calls/{callId}/signals",
        "Envoyer une offre, une réponse ou un candidat ICE au correspondant",
        "calls",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "GET /api/v1/ice-servers",
        "Obtenir les serveurs STUN/TURN ChatISEN et des identifiants courts",
        "calls",
        "MVP",
        "apps/api + démo archivée"
      ],
      [
        "POST /api/v1/calls/{callId}/media-tokens",
        "Obtenir un jeton de salle SFU pour une conférence",
        "calls",
        "V2",
        "apps/api"
      ],
      [
        "GET /api/v1/push-configuration",
        "Lire la clé publique VAPID",
        "notifications",
        "MVP+",
        "apps/api + démo archivée"
      ],
      [
        "POST /api/v1/push-subscriptions",
        "Enregistrer l'abonnement du navigateur courant",
        "notifications",
        "MVP+",
        "apps/api + démo archivée"
      ],
      [
        "DELETE /api/v1/push-subscriptions/{subscriptionId}",
        "Désactiver les notifications de ce navigateur",
        "notifications",
        "MVP+",
        "apps/api + démo archivée"
      ],
      [
        "POST /api/v1/conversations/{conversationId}/files",
        "Préparer un envoi direct vers l'Object Storage",
        "files",
        "V2",
        "apps/api"
      ],
      [
        "GET /api/v1/files/{fileId}",
        "Obtenir les métadonnées et une URL de téléchargement signée",
        "files",
        "V2",
        "apps/api"
      ],
      [
        "PATCH /api/v1/files/{fileId}",
        "Confirmer la fin de l'envoi (le serveur vérifie l'objet)",
        "files",
        "V2",
        "apps/api"
      ],
      [
        "POST /api/v1/calls/{callId}/quality-samples",
        "Envoyer des mesures getStats() par lot",
        "quality",
        "V2",
        "apps/api"
      ]
    ],
    "Topics WebSocket": [
      [
        "Topic",
        "Message",
        "Sens",
        "Rôle",
        "Implémentation"
      ],
      [
        "connection",
        "ready",
        "serveur → client",
        "Connexion prête, période du heartbeat",
        "apps/api + démo archivée"
      ],
      [
        "connection",
        "ping",
        "client → serveur",
        "Battement du client",
        "apps/api"
      ],
      [
        "connection",
        "pong",
        "serveur → client",
        "Réponse au battement",
        "apps/api"
      ],
      [
        "connection",
        "error",
        "serveur → client",
        "Erreur avec code stable",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "subscribe",
        "client → serveur",
        "S'abonner à un fil à partir d'un numéro",
        "apps/api + démo archivée"
      ],
      [
        "conversation:{conversationId}",
        "unsubscribe",
        "client → serveur",
        "Quitter un fil",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "ack",
        "client → serveur",
        "Dernier numéro traité par le client",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "subscribed",
        "serveur → client",
        "Abonnement accepté, dernier numéro connu",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "resync_required",
        "serveur → client",
        "Relire les événements par REST depuis fromSeq, puis se réabonner après le dernier événement appliqué",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "conversation.created",
        "serveur → client",
        "Groupe créé",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "message.created",
        "serveur → client",
        "Nouveau message enregistré",
        "apps/api + démo archivée"
      ],
      [
        "conversation:{conversationId}",
        "conversation.renamed",
        "serveur → client",
        "Groupe renommé",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "conversation.member_added",
        "serveur → client",
        "Membre ajouté",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "conversation.member_role_changed",
        "serveur → client",
        "Rôle moderator donné ou retiré",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "conversation.member_removed",
        "serveur → client",
        "Membre retiré, son abonnement est coupé",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "conversation.member_left",
        "serveur → client",
        "Membre parti de lui-même",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "conversation.owner_transferred",
        "serveur → client",
        "Propriété du groupe transférée",
        "apps/api"
      ],
      [
        "conversation:{conversationId}",
        "conversation.closed",
        "serveur → client",
        "Groupe fermé par son dernier membre",
        "apps/api"
      ],
      [
        "user:{userId}",
        "conversation_list_changed",
        "serveur → client",
        "Recharger la liste des conversations ; reason vaut message ou conversation",
        "apps/api"
      ],
      [
        "user:{userId}",
        "call.invitation",
        "serveur → client",
        "Un appel entrant sonne",
        "apps/api + démo archivée"
      ],
      [
        "user:{userId}",
        "call.updated",
        "serveur → client",
        "Appel accepté, refusé, terminé ou expiré",
        "apps/api + démo archivée"
      ],
      [
        "user:{userId}",
        "call.signal",
        "serveur → client",
        "Offre, réponse ou candidat ICE du correspondant",
        "apps/api + démo archivée"
      ]
    ]
  },
  "pending": [
    "01-contexte",
    "02-conteneurs",
    "03-composants-api",
    "04-code",
    "04-deploiement-gcp",
    "05-message-prive",
    "06-reconnexion",
    "07-profils",
    "08-compose",
    "09-interface-react",
    "10-identite",
    "11-groupes",
    "12-donnees-chat",
    "13-donnees-media",
    "14-http-identite-groupes",
    "15-http-flux-appels",
    "16-standalone",
    "17-appel-direct",
    "18-admission-livekit",
    "19-exploitation",
    "20-api-locales",
    "21-ecrans",
    "22-recette",
    "23-composants-fastify",
    "24-code-postgres",
    "33-contrats-api",
    "34-schemas-json",
    "35-temps-reel"
  ]
};
