from kit import *


def rot(x, y, s, kind, size=F):
    return (f'<text x="{x}" y="{y}" transform="rotate(-90 {x} {y})" text-anchor="middle" '
            f'style="font-size:{size}px;fill:{COL[kind]};font-weight:700">{escape(s)}</text>')


def fig01():
    W, H = 1000, 1120
    b = []
    b.append(box(20, 15, 610, 100, "Navigateurs", ["React · WebSocket · WebRTC"], "web"))
    b.append(box(650, 15, 330, 100, "GitHub", ["dépôt, CI, livraison"], "grey"))
    # cadre GCP
    b.append(R(55, 150, 935, 955, FILL["gcp"], "#9a7fd1", 2, 18))
    b.append(T(75, 190, "Google Cloud · europe-west4", 26, True, COL["admin"]))
    b.append(box(280, 205, 480, 100, "Load balancer HTTPS", ["régional · 443 → 8443"], "web", center=True))
    # zones
    for zx, zl in ((75, "Zone a"), (520, "Zone b")):
        b.append(R(zx, 340, 430, 460, "#ffffff", "#9db0c4", 1.6, 14, dash="8 6"))
        b.append(T(zx + 15, 372, zl, 25, True, MUTED))
    b.append(box(90, 385, 400, 130, "VM APP-A (MIG)", ["Nginx :8443 → API :3000", "proxy Cloud SQL"], "web"))
    b.append(box(535, 385, 400, 130, "VM APP-B (MIG)", ["Nginx :8443 → API :3000", "proxy Cloud SQL"], "web"))
    b.append(box(90, 535, 195, 120, "SFU A", ["LiveKit"], "media"))
    b.append(box(295, 535, 195, 120, "coturn", ["STUN / TURN"], "media"))
    b.append(box(535, 535, 195, 120, "SFU B", ["LiveKit"], "media"))
    b.append(box(90, 675, 400, 110, "VM supervision", ["Prometheus · Grafana (IAP)"], "ops"))
    b.append(box(745, 535, 190, 250, None, ["Points uniques : coturn et supervision (zone a)"], "grey",
                 fill=FILL["grey"], dash="6 5", sw=1.2))
    # services régionaux
    b.append(T(75, 838, "Services managés régionaux", 25, True, MUTED))
    row1 = [("Cloud Storage", ["fichiers privés,", "URL signées"], "data"),
            ("Cloud SQL", ["PostgreSQL 17 HA,", "sauvegardes, PITR"], "data"),
            ("Memorystore Redis", ["coordonne les deux SFU"], "media")]
    row2 = [("Cloud Logging", ["journaux 30 j,", "sonde publique 60 s"], "ops"),
            ("Artifact Registry", ["images par digest"], "ops"),
            ("Cloud Run Job", ["migrations SQL"], "ops")]
    for r, row in enumerate((row1, row2)):
        for i, (t, ls, k) in enumerate(row):
            b.append(box(75 + i * 297.5, 860 + r * 125, 280, 110, t, ls, k))
    # flux
    b.append(A("M560 115V205", "web", both=True))
    b.append(tag(560, 160, "HTTPS / WSS", "web"))
    b.append(A("M420 305V385", "web"))
    b.append(A("M740 305V385", "web"))
    b.append(A("M490 450H512M535 450H512M512 450V860", "data"))
    b.append(tag(512, 830, "SQL (TLS)", "data"))
    b.append(A("M710 655V860", "media", dashed=True, both=True))
    b.append(A("M32 115V595H90", "media", both=True))
    b.append(rot(22, 360, "média WebRTC (UDP)", "media"))
    b.append(A("M970 115V1040H950", "ops"))
    b.append(tag(890, 160, "livraison", "ops"))
    return W, H, b, "Vue d'ensemble de la production ChatISEN"


def fig02():
    W, H = 1000, 1045
    b = []
    b.append(box(20, 10, 960, 110, "Entrées", ["Nginx → REST /api/v1 · WebSocket /api/v1/ws · consommateurs d’outbox"],
                 "grey", fill=FILL["grey"]))
    cw, xs = 300, (20, 350, 680)
    mods = [
        (0, 0, "messaging", ["messages, ordre, reprise"]),
        (1, 0, "quality", ["mesures getStats()"]),
        (2, 0, "notifications", ["Web Push, outbox"]),
        (0, 1, "files", ["métadonnées, URL signées"]),
        (1, 1, "calls", ["signalisation, admission"]),
        (2, 1, "operations", ["console du webmaster"]),
    ]
    ys = (170, 360)
    for c, r, t, ls in mods:
        b.append(box(xs[c], ys[r], 270 if c == 2 else cw, 130, t, ls, "web"))
    b.append(box(20, 560, 630, 110, "groups · contrôle d’accès", ["conversations, membres, rôles"], "web"))
    b.append(box(20, 730, 630, 110, "identity", ["comptes, sessions, rôle global, audit"], "web"))
    b.append(box(20, 910, 960, 120, "platform/ · noyau partagé, sans règle métier",
                 ["journal d’événements numérotés, outbox, écoute PostgreSQL, WebSocket, pool SQL, "
                  "journaux, métriques"], "data", fill=FILL["data"]))
    # dépendances (A importe la façade publique de B)
    b.append(A("M170 300V360"))                 # messaging -> files
    b.append(A("M320 235H335V560"))             # messaging -> groups
    b.append(A("M500 300V360"))                 # quality -> calls
    b.append(A("M170 490V560"))                 # files -> groups
    b.append(A("M500 490V560"))                 # calls -> groups
    b.append(A("M740 300V325H665V615H650"))     # notifications -> groups
    b.append(A("M900 300V325H972V785H650"))     # notifications -> identity
    b.append(A("M815 490V760H650"))             # operations -> identity
    b.append(A("M335 670V730"))                 # groups -> identity
    b.append(T(20, 885, "A → B : A importe la façade publique de B. Graphe sans cycle, vérifié en CI.", 25, False, MUTED))
    return W, H, b, "Modules du monolithe Fastify et leurs dépendances"


def fig03():
    W, H = 1000, 1010
    b = []
    xs = [95, 300, 500, 700, 905]
    names = ["Navigateur A", "API · VM A", "PostgreSQL", "API · VM B", "Navigateur B"]
    kinds = ["web", "web", "data", "web", "web"]
    for x, n, k in zip(xs, names, kinds):
        b.append(box(x - 92, 10, 184, 56, None, [], k, fill=FILL[k]))
        b.append(T(x, 47, n, 24.5, True, COL[k], "middle"))
        b.append(f'<path d="M{x} 66V{H - 10}" stroke="#9db0c4" stroke-width="2" stroke-dasharray="6 6"/>')

    def msg(y, a, c, s, kind="web", dashed=False, left=False):
        x1, x2 = xs[a], xs[c]
        out = [A(f"M{x1} {y}H{x2}", kind, dashed=dashed)]
        if left:
            out.append(T(min(x1, x2) - 14, y + 8, s, 24.5, False, INK, "end"))
        else:
            out.append(T(min(x1, x2) + 12, y - 10, s, 24.5, False, INK))
        return "".join(out)

    b.append(msg(130, 0, 1, "1  POST message + clé"))
    b.append(box(395, 150, 210, 205, None, ["2  transaction :", "verrou membre,", "séquence n,", "message,",
                                            "événement, outbox"], "data", fill=FILL["data"], size=24.5))
    b.append(msg(390, 2, 1, "3  commit", "data", True))
    b.append(msg(440, 1, 0, "4  201 · seq n", "web", True))
    b.append(msg(500, 2, 3, "5  NOTIFY (réveil)", "data", True))
    b.append(msg(560, 3, 2, "6  lit événements > curseur", "data"))
    b.append(msg(620, 3, 4, "7  event seq n", "web"))
    b.append(msg(680, 4, 3, "8  ack seq n", "web", True))
    # coupure
    b.append(R(15, 715, 970, 280, "none", COL["ops"], 1.6, 10, dash="8 6"))
    b.append(T(30, 748, "Après une coupure réseau", 25, True, COL["ops"]))
    b.append(msg(800, 4, 3, "9  subscribe afterSeq = n", "web", left=True))
    b.append(msg(870, 3, 4, "10  événements manquants, en ordre", "web", True, left=True))
    b.append(T(30, 930, "Retard trop grand : resync_required, puis relecture HTTP paginée", 24.5, False, INK))
    b.append(T(30, 965, "Même clé client renvoyée : message déjà enregistré, sans doublon", 24.5, False, INK))
    return W, H, b, "Séquence d'un message temps réel et reprise après coupure"


def fig04():
    W, H = 1000, 1010
    b = []
    # panneau 1
    b.append(R(10, 10, 980, 450, "#ffffff", "#9db0c4", 1.6, 14))
    b.append(T(30, 48, "Appel à deux : WebRTC pair à pair", 26, True, INK))
    b.append(box(30, 140, 200, 100, "Navigateur A", [], "web", center=True, valign="middle"))
    b.append(box(770, 140, 200, 100, "Navigateur B", [], "web", center=True, valign="middle"))
    b.append(box(330, 70, 340, 90, "API · signalisation", [], "web", center=True, valign="middle"))
    b.append(box(350, 330, 300, 110, "coturn", ["relais TURN"], "media", center=True))
    b.append(A("M230 165L330 125", "web", dashed=True, both=True))
    b.append(A("M770 165L670 125", "web", dashed=True, both=True))
    b.append(T(500, 200, "offre, réponse, candidats ICE", 24.5, False, COL["web"], "middle"))
    b.append(A("M230 255H770", "media", both=True, w=4))
    b.append(T(500, 290, "média direct, chiffré DTLS-SRTP", 24.5, True, COL["media"], "middle"))
    b.append(A("M130 240V385H350", "media", both=True, dashed=True))
    b.append(A("M870 240V385H650", "media", both=True, dashed=True))
    b.append(T(20, 430, "si direct impossible", 24.5, False, COL["media"]))
    # panneau 2
    b.append(R(10, 480, 980, 520, "#ffffff", "#9db0c4", 1.6, 14))
    b.append(T(30, 518, "Conférence de groupe : SFU LiveKit", 26, True, INK))
    b.append(box(30, 545, 320, 120, "API · admission", ["jeton signé, 60 s"], "web"))
    b.append(box(400, 700, 260, 120, "SFU A", ["une salle"], "media", center=True))
    b.append(box(730, 545, 240, 120, "Redis", ["place la salle"], "media"))
    b.append(box(730, 700, 240, 120, "SFU B", ["autres salles"], "media", dash="7 5"))
    for i, x in enumerate((60, 210, 360)):
        b.append(box(x - 10 + i * 0, 880, 140, 90, None, [], "web", center=True))
        b.append(T(x + 60, 935, f"Membre {i + 1}", 24.5, True, COL["web"], "middle"))
    b.append(A("M160 880L440 820", "media", both=True))
    b.append(A("M270 880L490 820", "media", both=True))
    b.append(A("M420 880L540 820", "media", both=True))
    b.append(T(560, 905, "chacun publie ses pistes", 24.5, False, COL["media"]))
    b.append(T(560, 937, "et reçoit celles des autres", 24.5, False, COL["media"]))
    b.append(A("M95 665V880", "web", dashed=True))
    b.append(T(105, 775, "jeton", 24.5, False, COL["web"]))
    b.append(A("M350 625H460V700", "web"))
    b.append(T(372, 612, "retrait", 24.5, False, COL["web"]))
    b.append(A("M850 665V700", "media", dashed=True, both=True))
    b.append(A("M730 600H530V700", "media", dashed=True, head=False))
    return W, H, b, "Appel direct WebRTC et conférence par SFU"
