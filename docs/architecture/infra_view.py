"""Deployment view only: network, machines, containers, managed services and TLS chain."""

from svgkit import arrow, card, flow, icon, logo, markers, rect, stylesheet, text

WIDTH, HEIGHT = 2200, 1488


def outside():
    return [
        card(30, 170, 300, 100, "Résolution DNS publique",
             ["nom web → IP du load balancer", "nom TURN en sslip.io → coturn"], symbol="dns", step=19, style="micro"),
        card(30, 376, 300, 214, "Navigateurs A et B", [
            "SPA React + service worker /sw.js",
            "REST et WSS vers le load balancer",
            "WebRTC : à deux, en direct",
            "entre A et B (DTLS-SRTP)",
            "ICE : STUN puis TURN maison",
            "si le direct est impossible",
        ], brand="react", step=20, style="micro"),
        card(30, 636, 300, 188, "Services tiers Web Push", [
            "Google FCM (Chrome)",
            "Mozilla Push (Firefox)",
            "Apple Push (Safari)",
            "Windows WNS (Edge)",
            "appelés par l’API via Cloud NAT",
        ], symbol="bell", kind="push", step=21, style="micro"),
        card(30, 936, 300, 204, "GitHub (hors GCP)", [
            "dépôt, pull requests, main protégé",
            "Actions CI : types, build, tests,",
            "analyse de sécurité, images",
            "cible-images : publie par OIDC",
            "cible : approbation et migration",
            "APP-A → LB sain 90 s → APP-B",
        ], brand="github", step=21, style="micro"),
    ]


def edge():
    return [
        card(400, 386, 250, 170, "Load balancer HTTPS", [
            "régional · IP web réservée",
            "certificat public posé par l’équipe",
            "443 ; 80 redirigé",
            "backends en HTTPS 8443",
            "sondes /healthz-edge (FW1)",
        ], symbol="balancer", step=19, style="micro"),
        card(400, 596, 250, 112, "IAP + OS Login", [
            "SSH et Grafana par",
            "tunnel authentifié IAM",
            "aucun accès public",
        ], symbol="shield", kind="ops", step=19, style="micro"),
    ]


def app_vm(x, letter, zone):
    out = [rect(x, 262, 478, 408, "#ffffff", "#6f78b8", 10, width=1.5),
           logo("debian", x + 12, 270, 22),
           text(x + 42, 287, f"VM APP-{letter} · zone {zone} · Debian 13", "section"),
           text(x + 14, 308, "Docker Compose · aucune IP publique", "micro"),
           card(x + 14, 318, 450, 108, "conteneur nginx · :8443", [
               "TLS interne · React, /sw.js et /architecture/",
               "auth_request, limite de débit, en-têtes",
               "relaie /api/v1 et la WebSocket vers api:3000",
           ], brand="nginx", step=19, style="micro"),
           card(x + 14, 434, 450, 108, "conteneur api · Fastify :3000", [
               "monolithe modulaire (vue 7), 1 seule image",
               "HTTP privé : port 3000 non publié",
               "/metrics sur :9091 pour Prometheus",
           ], brand="fastify", step=19, style="micro"),
           card(x + 14, 550, 450, 52, "Cloud SQL Auth Proxy · rôle SQL limité", symbol="shield", kind="data"),
           card(x + 14, 610, 450, 52, "node-exporter :9100 · Ops Agent (journaux)", symbol="chart", kind="ops")]
    return out


def ops_vm(x, y):
    """The monitoring VM, drawn like the app VMs: what it is, what runs on it, who looks at it."""
    def part(top, kind_icon, title, first, second):
        return [rect(x + 10, top, 287, 72, "#ffffff", "#c3d0e0", 8),
                icon(kind_icon, x + 18, top + 7, "#a8470c", 22),
                text(x + 48, top + 24, title, "card"),
                text(x + 18, top + 45, first, "micro"),
                text(x + 18, top + 61, second, "micro")]
    return [rect(x, y, 307, 226, "#ffffff", "#c9936b", 10, width=1.5),
            logo("debian", x + 10, y + 7, 22),
            text(x + 40, y + 24, "VM supervision · chatisen-ops", "card"),
            text(x + 12, y + 45, "zone a · Debian 13 · sans IP publique", "micro"),
            text(x + 12, y + 61, "Rôle : surveiller les autres VM, prévenir les Ops", "micro"),
            *part(y + 70, "chart", "Prometheus · :9090 privé",
                  "relève les 6 VM toutes les 15 s (T17)", "API, coturn, LiveKit, VM · règles d’alerte"),
            *part(y + 148, "terminal", "Grafana · :3000 via IAP seul",
                  "tableaux de bord pour les Ops (T16)", "aucun accès public · mot de passe en secret")]


def vpc():
    out = [rect(690, 170, 1030, 975, "#e4e9fb", "#7b8fd6", 16, width=1.8),
           text(708, 198, "VPC chatisen-cible · europe-west4 · entrée refusée par défaut", "zone"),
           rect(705, 212, 1000, 473, "#f1effd", "#8d79c9", 12),
           text(720, 236, "SOUS-RÉSEAU APP 10.40.10.0/24 · groupe d’instances (MIG) : 2 VM, autoréparation",
                "section")]
    out += app_vm(720, "A", "a") + app_vm(1212, "B", "b")
    out += [rect(705, 700, 650, 282, "#e6f4f5", "#4f9ea5", 12),
            text(720, 724, "SOUS-RÉSEAU MÉDIA 10.40.20.0/24 · IPv4 publiques", "section"),
            card(720, 740, 300, 226, "VM coturn · zone a", [
                "STUN et TURN auto-hébergés",
                "UDP 3478 · TLS 5349",
                "relais UDP 49160–49200",
                "certificat public (ACME TCP 80)",
                "identifiants courts, quotas",
                "relais vers IP privées interdit",
                "exporteur de métriques :9641",
            ], symbol="relay", kind="media", step=21, style="micro")]
    for x, letter, zone in ((1032, "A", "a"), (1190, "B", "b")):
        out.append(card(x, 740, 150, 226, f"SFU {letter} · V2", [
            f"VM · zone {zone}", "LiveKit", "conférences", "UDP 7882", "TCP 7881", "API 7880", "métr. 6789",
        ], symbol="sfu", kind="media", step=21, style="micro"))
    out += [rect(1370, 700, 335, 282, "#fbefe6", "#c9936b", 12),
            text(1384, 724, "SOUS-RÉSEAU OPS 10.40.30.0/24", "section"),
            *ops_vm(1384, 740),
            card(720, 1010, 300, 108, "Cloud NAT", [
                "sortie Internet des VM sans IP", "publique : Web Push, mises à jour",
            ], symbol="nat", kind="ops", step=21, style="micro"),
            card(1032, 1010, 323, 108, "Private Service Access", [
                "plage réservée 10.40.32.0/20", "Cloud SQL et Redis en IP privée",
            ], symbol="key", kind="data", step=21, style="micro"),
            card(1384, 1010, 307, 108, "Proxys régionaux", [
                "10.40.50.0/24 · proxy-only", "LB vers HTTPS 8443 (FW1)",
            ], symbol="balancer", step=21, style="micro")]
    return out


def managed():
    x, w = 1760, 390
    return [
        text(x, 198, "SERVICES MANAGÉS GCP", "zone"),
        card(x, 212, w, 146, "Cloud SQL · PostgreSQL 17 HA", [
            "primaire + secours dans 2 zones", "IP privée seulement",
            "1 schéma par module (vue 4)", "chiffrement au repos et en transit",
        ], brand="postgresql", step=20, style="micro"),
        card(x, 368, w, 62, "Sauvegardes + PITR · région eu", ["restauration essayée · RPO et RTO à mesurer"],
             symbol="disk", kind="data", step=18, style="micro"),
        card(x, 440, w, 80, "Memorystore Redis · V2", ["coordination des 2 SFU LiveKit",
                                                       "1 Go · Standard HA, IP privée, TLS et AUTH"],
             brand="redis", step=19, style="micro"),
        card(x, 530, w, 100, "Cloud Storage · V2", [
            "bucket privé europe-west4 (Object Storage)", "URL signées : envoi direct du navigateur",
            "plafond 25 Mio · nettoyage applicatif",
        ], symbol="disk", kind="data", step=19, style="micro"),
        card(x, 640, w, 66, "Secret Manager", ["VAPID, CSRF, secret TURN, clés LiveKit"],
             symbol="key", kind="ops", step=18, style="micro"),
        card(x, 716, w, 80, "Cloud Logging", ["bucket chatisen-cible · europe-west4",
                                             "rétention 30 jours · Ops Agent sur les VM"],
             symbol="chart", kind="ops", step=19, style="micro"),
        card(x, 806, w, 84, "Artifact Registry", ["images Docker, désignées par digest",
                                                 "lecture seule pour les VM"],
             brand="gcp", step=19, style="micro"),
        card(x, 900, w, 84, "Cloud Run Job · migration", ["SQL versionné, rôle dédié",
                                                         "échec = déploiement arrêté"],
             brand="gcp", step=19, style="micro"),
        card(x, 994, w, 84, "IAM", ["MFA, moindre privilège,",
                                   "identités séparées CI, CD et VM"],
             symbol="key", kind="admin", step=19, style="micro"),
    ]


def connections():
    return [
        arrow("M180 376V270", "web", dashed=True),
        arrow("M330 470H400", "web", both=True),
        arrow("M650 420H678V372H734", "web"),
        arrow("M650 400H664V252H1525V318", "web"),
        arrow("M330 560H358V855H720", "media", both=True),
        arrow("M650 652H705", "ops"),
        arrow("M1676 576H1732V290H1760", "data", both=True),
        arrow("M1170 576H1204V678H1732V576", "data", head=False),
        arrow("M1660 740V692H960V670", "ops", dashed=True),
        arrow("M1669 670V740", "ops"),
        arrow("M1600 692V670", "ops", dashed=True),
        arrow("M1384 852H1340", "ops", dashed=True),
        arrow("M330 1106H352V1156H1744V848H1760", "ops"),
        arrow("M1744 942H1760", "ops"),
        arrow("M1760 826H1738V636H1676", "ops", dashed=True),
        flow(365, 470, ["443"], "web", 34),
        flow(365, 800, ["STUN", "TURN"], "media", 44),
        flow(1060, 252, ["HTTPS 8443"], "web", 82),
        flow(1732, 420, ["SQL"], "data", 34),
        flow(1180, 692, ["collecte des métriques"], "ops", 160),
        flow(1674, 710, ["FW7"], "ops", 44),
        flow(900, 1156, ["images (CI) · migration et mise à jour du MIG (CD)"], "ops", 340),
        flow(1738, 720, ["pull"], "ops", 34),
    ]


def firewall():
    rows = [
        ("FW1", "10.40.50.0/24 + sondes 35.191.0.0/16, 130.211.0.0/22 → app", "TCP 8443"),
        ("FW2", "IAP 35.235.240.0/20 → toutes les VM ; → supervision pour Grafana", "TCP 22 · 3000"),
        ("FW3", "VM supervision → VM app et média", "TCP 9091, 9100, 9641, 6789"),
        ("FW4", "Internet → coturn : STUN, TURN et défi ACME", "UDP 3478 · TCP 5349, 80"),
        ("FW5", "Internet → coturn : relais vers les navigateurs", "UDP 49160–49200"),
        ("FW6", "Internet → SFU (média) ; tag app → SFU (API 7880)", "UDP 7882 · TCP 7881, 7880"),
        ("FW7", "VM app → Prometheus de la supervision, réseau privé", "TCP 9090"),
        ("ACME", "tag app → tag ops : défi du certificat web", "TCP 8080"),
        ("refus", "tout autre entrant : SSH public, 5432, API 3000 et Prometheus public interdits", "bloqué"),
    ]
    out = [rect(30, 1190, 1060, 284, "#ffffff", "#b42318", 12, width=1.6),
           text(48, 1218, "PARE-FEU DU VPC", "zone")]
    for i, (rule, source, ports) in enumerate(rows):
        y = 1244 + i * 26
        out += [text(48, y, rule, "mono"), text(140, y, source, "small"), text(852, y, ports, "small")]
    return out


def tls():
    rows = [
        ("Navigateur → LB", "certificat X.509 Let’s Encrypt posé par l’équipe"),
        ("LB → Nginx", "TLS rétabli, certificat interne auto-signé (non vérifié par le LB)"),
        ("Nginx → API", "HTTP vers le port 3000 sur le réseau Docker de la même VM"),
        ("API → Cloud SQL", "mTLS établi par cloud-sql-proxy"),
        ("Navigateur → coturn", "TURN/TLS : certificat public obtenu par ACME (CSR PKCS#10)"),
        ("Média WebRTC", "DTLS-SRTP, de bout en bout à deux ; le relais TURN ne déchiffre pas"),
        ("Cloud Run → SQL", "IP privée, TLS verify-ca et AC propre à l’instance"),
    ]
    out = [rect(1110, 1190, 1060, 250, "#ffffff", "#146c43", 12, width=1.6),
           text(1128, 1218, "CHAÎNE TLS ET PKI", "zone")]
    for i, (link, value) in enumerate(rows):
        y = 1244 + i * 26
        out += [text(1128, y, link, "mono"), text(1310, y, value, "small")]
    return out


def render_infra_view():
    page = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" '
        f'viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-labelledby="title">',
        '<title id="title">ChatISEN · Infrastructure et déploiement</title>',
        f"<defs>{markers()}</defs>", stylesheet(),
        rect(0, 0, WIDTH, HEIGHT, "#f6f8fc", radius=0),
        text(30, 56, "Infrastructure et déploiement · cible GCP", "title"),
        text(32, 86, "Production en europe-west4 · machines, conteneurs, réseau, services managés et chaîne TLS.", "subtitle"),
        rect(374, 120, 1798, 1050, "#f1ecfb", "#9a7fd1", 18, width=1.8),
        logo("gcp", 392, 130, 28),
        text(428, 151, "GOOGLE CLOUD · PROJET CHATISEN", "zone"),
    ]
    for part in (outside, edge, vpc, managed, connections, firewall, tls):
        page.extend(part())
    page.append("</svg>")
    return "\n".join(page) + "\n"
