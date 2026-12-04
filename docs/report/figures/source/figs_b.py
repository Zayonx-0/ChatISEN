from kit import *


def fig05():
    W, H = 1000, 850
    b = []
    xs = (20, 355, 690)
    lanes = [
        ("Dépôt GitHub", "grey", [("Pull request", ["pas de fusion directe"]),
                                  ("2 contrôles CI", ["tests, scans, builds, images"]),
                                  ("Fusion sur main", ["branche protégée"])]),
        ("Workflow de livraison", "ops", [("CI verte du SHA", ["dernière tentative exigée"]),
                                          ("Images publiées", ["OIDC, Trivy, digest"]),
                                          ("Approbation", ["humaine, environnement cible"])]),
        ("Cible Google Cloud", "web", [("Migrations", ["Cloud Run Job, TLS"]),
                                       ("Canari APP-A", ["digests, santé MIG et LB, 90 s stables"]),
                                       ("APP-B", ["mêmes contrôles"])]),
    ]
    for i, (lab, k, items) in enumerate(lanes):
        y = 50 + i * 205
        b.append(T(980, y - 14, lab, 25, True, COL[k], "end"))
        for j, (t, ls) in enumerate(items):
            b.append(box(xs[j], y, 290, 130, t, ls, k, fill=FILL[k]))
            if j:
                b.append(A(f"M{xs[j] - 45} {y + 65}H{xs[j]}", k))
        if i < 2:
            b.append(A(f"M835 {y + 130}V{y + 160}H165V{y + 205}", k))
    b.append(A("M835 590V615H165V650", "web"))
    b.append(box(20, 650, 290, 185, "Vérification", ["point de santé public, digests actifs"], "data", fill=FILL["data"]))
    b.append(box(355, 650, 625, 185, "Retour arrière prévu, testé en CI",
                 ["Échec en zone A : APP-A reprend les digests précédents.",
                  "Échec en zone B : APP-B, puis APP-A. Migrations conservées."], "red", fill=FILL["red"],
                 dash="7 5"))
    b.append(A("M500 590V650", "red", dashed=True))
    return W, H, b, "Chaîne de livraison de la pull request au canari par zone"


def fig06():
    W, H = 1000, 710
    b = []
    bands = [
        ("Réseau", "ops", ["Pare-feu VPC : refus par défaut, FW1 à FW7.", "VM app et supervision sans IP publique ; IAP."]),
        ("Transport", "media", ["HTTPS / WSS 443, puis TLS jusqu’à Nginx 8443.", "TLS exigé vers Cloud SQL ; média DTLS-SRTP."]),
        ("Passerelle Nginx", "web", ["Limite de débit sur l’authentification (429).", "Session vérifiée ; identité transmise réécrite."]),
        ("Session", "admin", ["Session opaque 24 h, empreinte en base ; Argon2id.", "Cookie HttpOnly, Secure, SameSite=Lax ; CSRF."]),
        ("Contrôle d’accès", "push", ["Appartenance vérifiée pour chaque ressource.", "Rôles owner, moderator, member ; admin global."]),
        ("Données", "data", ["Rôle SQL de l’API distinct de celui de migration.", "Fichiers privés, URL signées ; Secret Manager."]),
    ]
    for i, (lab, k, ls) in enumerate(bands):
        y = 15 + i * 115
        b.append(R(70, y, 910, 103, FILL[k], COL[k], 1.6, 10))
        b.append(T(90, y + 61, lab, 26, True, COL[k]))
        b.append(box(330, y + 10, 635, 83, None, ls, k, fill="#ffffff", sw=1.2, size=24.5, pad=10, valign="middle"))
    b.append(A("M35 20V690", "grey", w=4))
    b.append(f'<text x="22" y="355" transform="rotate(-90 22 355)" text-anchor="middle" '
             f'style="font-size:25px;fill:{COL["grey"]};font-weight:700">de la requête vers la donnée</text>')
    return W, H, b, "Couches de sécurité de la requête à la donnée"


def fig07():
    W, H = 1000, 650
    b = []
    b.append(box(20, 20, 300, 140, "APP-A et APP-B", ["API :9091", "node-exporter :9100"], "web"))
    b.append(box(20, 180, 300, 110, "SFU A et SFU B", ["LiveKit :6789"], "media"))
    b.append(box(20, 310, 300, 110, "coturn", ["métriques :9641"], "media"))
    b.append(R(370, 20, 330, 400, FILL["ops"], COL["ops"], 1.8, 12))
    b.append(T(388, 55, "VM supervision", 26, True, COL["ops"]))
    b.append(box(385, 75, 300, 165, "Prometheus :9090", ["collecte toutes les 15 s", "4 règles d’alerte"], "ops"))
    b.append(box(385, 260, 300, 140, "Grafana :3000", ["tableaux versionnés"], "ops"))
    b.append(box(750, 20, 230, 140, "Exploitant", ["tunnel IAP"], "grey"))
    b.append(box(750, 230, 230, 190, "Console", ["/administration", "lit Prometheus"], "admin"))
    b.append(A("M320 90H385", "ops"))
    b.append(A("M320 235H350V160H385", "ops"))
    b.append(A("M320 365H350V200H385", "ops"))
    b.append(A("M750 120H720V330H685", "grey", dashed=True))
    b.append(A("M750 300H710V160H685", "admin"))
    b.append(T(20, 475, "Hors des VM", 25, True, MUTED))
    b.append(box(20, 490, 300, 150, "Cloud Logging", ["Ops Agent, six VM", "europe-west4, 30 j"], "ops"))
    b.append(box(370, 490, 330, 150, "Cloud Monitoring", ["sonde /healthz-edge 60 s,", "alerte : 2 régions, 2 min"], "ops"))
    b.append(box(750, 490, 230, 150, "Notification", ["réception réelle à vérifier"], "red", dash="7 5"))
    b.append(A("M700 565H750", "red"))
    return W, H, b, "Supervision, journaux et alertes"


def trap(cx, y, wtop, wbot, h, fill, stroke):
    return (f'<path d="M{cx - wtop / 2} {y}H{cx + wtop / 2}L{cx + wbot / 2} {y + h}H{cx - wbot / 2}Z" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="1.8"/>')


def fig08():
    W, H = 1000, 700
    b = []
    levels = [  # du haut vers le bas
        ("En ligne", "data", "Recette manuelle datée : 16 contrôles d’API, appels, fichiers, Push."),
        ("Navigateur", "web", "Playwright, Chromium : direct, groupe, tiers, mobile, rattrapage."),
        ("Passerelle, images", "web", "Nginx en conteneur, migration et démarrage de l’image API, Trivy."),
        ("Intégration SQL", "web", "PostgreSQL 17 en CI : concurrence, droits, sessions, WebSocket."),
        ("Contrats, unités", "web", "Schémas et exemples, règles métier, frontières, outillage."),
    ]
    cx, top, h = 230, 20, 112
    for i, (lab, k, desc) in enumerate(levels):
        y = top + i * (h + 8)
        wt, wb = 100 + i * 70, 170 + i * 70
        b.append(trap(cx, y, wt, wb, h, FILL[k], COL[k]))
        b.append(T(cx, y + h / 2 + 9, lab, 25, True, COL[k], "middle"))
        b.append(box(470, y + 6, 510, h - 12, None, [desc], k, sw=1.2, size=24.5, pad=12))
    b.append(T(20, 650, "Quatre niveaux du bas : CI à chaque pull request (navigateur sur banc).", 24.5, False, MUTED))
    b.append(T(20, 685, "Sommet : recette après mise en service et livraison, 27 et 30 novembre.", 24.5, False, MUTED))
    return W, H, b, "Pyramide des tests"


def fig09():
    W, H = 1020, 760
    b = []
    S = 25.5
    xs = (10, 405, 790)
    ys = (80, 330, 590)
    ent = {
        "SESSION": (0, 0, "web", ["id_session", "expire_le"]),
        "ÉVÉNEMENT": (1, 0, "grey", ["numéro_seq", "type"]),
        "MESSAGE": (2, 0, "data", ["id_message", "clé_client"]),
        "UTILISATEUR": (0, 1, "web", ["id_utilisateur", "rôle_global"]),
        "CONVERSATION": (1, 1, "admin", ["id_conversation", "type"]),
        "FICHIER": (2, 1, "ops", ["id_fichier", "empreinte"]),
        "APPEL": (1, 2, "media", ["id_appel", "mode, topologie"]),
        "MESURE QUALITÉ": (2, 2, "push", ["id_mesure", "gigue, RTT"]),
    }
    w, h = 225, 132

    def lnk(d):
        return f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="2"/>'

    def lab(x, y, s, anchor="middle"):
        t = T(x, y, s, S, True, "#7a5a00", anchor)
        if s in ("ÊTRE MEMBRE", "MATÉRIALISER"):
            t = (f'<g transform="translate({x} {y}) scale(0.8 1)">'
                 + T(0, 0, s, S, True, "#7a5a00", "middle") + "</g>")
        return t

    def card(x, y, s, anchor="start"):
        return T(x, y, s, S, False, INK, anchor)

    # liens d'abord
    b.append(lnk("M122 212V330")); b.append(lab(135, 280, "OUVRIR", "start"))
    b.append(card(112, 240, "1,1", "end")); b.append(card(112, 320, "0,n", "end"))
    b.append(lnk("M517 212V330")); b.append(lab(530, 282, "JOURNALISER", "start"))
    b.append(card(507, 240, "(1,1) R", "end")); b.append(card(507, 320, "0,n", "end"))
    b.append(lnk("M630 120H790")); b.append(lab(710, 110, "MATÉRIALISER"))
    b.append(card(638, 150, "0,1")); b.append(card(782, 150, "1,1", "end"))
    b.append(lnk("M902 212V330")); b.append(lab(890, 300, "JOINDRE", "end"))
    b.append(card(912, 240, "0,1")); b.append(card(912, 320, "0,1"))
    b.append(lnk("M235 400H405")); b.append(lab(320, 390, "ÊTRE MEMBRE"))
    b.append(card(243, 430, "0,n")); b.append(card(397, 430, "1,n", "end"))
    b.append(lnk("M630 430H790")); b.append(lab(710, 420, "PARTAGER"))
    b.append(card(638, 460, "0,n")); b.append(card(782, 460, "1,1", "end"))
    b.append(lnk("M630 360H700V165H790")); b.append(lab(710, 236, "CONTENIR", "start"))
    b.append(card(638, 352, "0,n")); b.append(card(782, 198, "1,1", "end"))
    b.append(lnk("M517 462V590")); b.append(lab(530, 535, "CONCERNER", "start"))
    b.append(card(507, 492, "0,n", "end")); b.append(card(507, 580, "1,1", "end"))
    b.append(lnk("M630 650H790")); b.append(lab(710, 640, "PRODUIRE"))
    b.append(card(638, 680, "0,n")); b.append(card(782, 680, "1,1", "end"))
    b.append(lnk("M122 462V650H405")); b.append(lab(265, 640, "PARTICIPER"))
    b.append(card(132, 492, "0,n")); b.append(card(397, 680, "1,n", "end"))
    b.append(lnk("M235 360H320V35H902V80")); b.append(lab(610, 25, "ENVOYER"))
    b.append(card(243, 352, "0,n")); b.append(card(912, 68, "1,1"))
    for name, (c, r, k, attrs) in ent.items():
        x, y = xs[c], ys[r]
        b.append(R(x, y, w, h, "#ffffff", COL[k], 1.8, 8))
        b.append(f'<path d="M{x} {y + 44}H{x + w}" stroke="{COL[k]}" stroke-width="1.4"/>')
        b.append(f'<rect x="{x + 1}" y="{y + 1}" width="{w - 2}" height="42" rx="7" fill="{FILL[k]}"/>')
        b.append(T(x + w / 2, y + 31, name, 24.5 if len(name) > 12 else S, True, COL[k], "middle"))
        for i, a in enumerate(attrs):
            b.append(T(x + 12, y + 78 + i * 32, a, S, False, INK))
        if tw(name, 24.5, True) > w - 10:
            WARN.append("entité large " + name)
    return W, H, b, "Extrait du modèle conceptuel de données"


def fig10():
    W, H = 1000, 990
    b = []
    b.append(T(20, 38, "Restauration à un instant donné : essai des 26 et 27 novembre", 25, True, COL["data"]))
    steps = [("Sauvegardes", ["multi-région eu"]), ("Instant choisi", ["PITR"]),
             ("Clone isolé", ["lecture seule"]), ("Comparaison", ["14 / 14 concordants"])]
    for i, (t, ls) in enumerate(steps):
        x = 20 + i * 250
        b.append(box(x, 60, 220, 120, t, ls, "data", fill=FILL["data"] if i == 3 else None))
        if i:
            b.append(A(f"M{x - 30} 120H{x}", "data"))
    b.append(T(20, 235, "Domaines de panne", 25, True, MUTED))
    rows = [
        ("VM applicatives", "MIG sur deux zones, autoréparation", ("Observé", "data"), "7 min ; 4 échecs / 295"),
        ("Cloud SQL", "HA régionale : primaire et secours", ("Non mesuré", "ops"), "bascule sous trafic"),
        ("SFU LiveKit", "deux nœuds, salles placées par Redis", ("Observé", "data"), "nouvelle salle sur SFU B"),
        ("Supervision", "VM recréée par Terraform", ("Non mesuré", "ops"), "durée de reprise"),
        ("Fichiers", "Cloud Storage privé", ("Hors essai", "grey"), "non couverts par le PITR SQL"),
        ("RPO et RTO", "clone chronométré prévu", ("Non mesuré", "ops"), "aucune valeur publiée"),
    ]
    for i, (c, m, (st, k), det) in enumerate(rows):
        y = 255 + i * 120
        b.append(R(15, y, 970, 110, "#ffffff" if i % 2 else FILL["grey"], "#d5dde7", 1, 8))
        b.append(box(20, y + 5, 210, 100, c, [], "grey", fill="none", stroke="none", tcolor=INK, valign="middle"))
        b.append(box(235, y + 5, 380, 100, None, [m], "grey", fill="none", stroke="none", valign="middle"))
        ch, cw = chip(630, y + 12, st, k, 24.5)
        b.append(ch)
        b.append(T(630, y + 90, det, 24.5, False, INK))
        if tw(det, 24.5) > 350:
            WARN.append("détail long " + det)
    return W, H, b, "Sauvegarde, restauration et haute disponibilité"


def fig11():
    W, H = 1000, 1060
    b = []
    ev = [
        ("23/11", "Dépôt initial et V1.0", "Audit : J1 refusé. Reprise R01 sur PostgreSQL, parcours navigateur. E00–E17", "grey"),
        ("25/11", "Profil historique en ligne", "Messagerie, appels directs, Push et groupes sur le site déployé. E20–E30", "grey"),
        ("26/11", "Cible Google Cloud préparée", "Terraform : 112 ressources suivies, dont six VM. E31", "web"),
        ("27/11", "Bascule à 00 h 20 UTC", "Coupure d’environ 1 min 30 ; 13 comptes, 10 conversations, 150 messages. E31", "web"),
        ("27/11", "Recette de mise en service", "16 contrôles d’API, appels direct et relayé, conférence à trois. E32, E33", "data"),
        ("28/11", "Première livraison approuvée", "Canari APP-A puis APP-B ; console du webmaster ; vues publiées. E34–E36", "ops"),
        ("30/11", "Livraison de la PR 34", "14 h 28–14 h 40 UTC, 219 mesures sans échec ; essais en ligne. E37", "ops"),
        ("1–2/12", "Audit de conformité", "Plan Terraform sans changement ; corrections de la PR 35. E38", "admin"),
        ("2/12", "Essai de dépôt privé", "Retour en public en attendant GitHub Pro. E39", "admin"),
        ("3/12", "État décrit par ce rapport", "", "data"),
    ]
    b.append(f'<path d="M180 20V{H - 20}" stroke="#9db0c4" stroke-width="4"/>')
    y = 30
    for d, t, det, k in ev:
        b.append(f'<circle cx="180" cy="{y + 12}" r="11" fill="{COL[k]}" stroke="#fff" stroke-width="3"/>')
        b.append(T(155, y + 21, d, 25, True, COL[k], "end"))
        b.append(T(210, y + 21, t, 26, True, INK))
        yy = y + 21
        for l in wrap(det, 24.5, 770):
            yy += 31
            b.append(T(210, yy, l, 24.5, False, MUTED))
        y = yy + 34
    if y > H:
        WARN.append(f"hauteur {y}")
    return W, H, b, "Chronologie du projet"


def fig12():
    W, H = 1000, 760
    b = []
    cols = [
        ("Socle obligatoire", [
            ("Authentification et comptes", "P", "en ligne"),
            ("Messagerie privée et de groupe", "P", "en ligne"),
            ("Temps réel et historique", "P", "en ligne"),
            ("Appel audio à deux", "P", "direct, relais"),
            ("Appel vidéo à deux", "P", "direct, relais"),
            ("Déploiement et supervision", "P", "livraisons"),
        ]),
        ("Extensions", [
            ("Conférence multiparticipant", "P", "à trois"),
            ("Partage de fichiers", "P", "en ligne"),
            ("Partage d’écran", "D", "piste simulée"),
            ("Reprise de connexion", "D", "banc, CI"),
            ("Indicateurs de qualité", "P", "affichage"),
            ("Contrôle d’accès avancé", "P", "refus"),
            ("Scalabilité et disponibilité", "D", "pannes"),
        ]),
        ("Investigations", [
            ("Charge et performance", "N", "k6 prêt"),
            ("Analyse de la qualité des appels", "D", "collecte"),
            ("Optimisation des ressources", "N", ""),
            ("Tests de sécurité", "D", "accès"),
            ("Analyse de données", "D", "outils"),
            ("Preuve de concept IA", "D", "non évaluée"),
        ]),
    ]
    st = {"P": ("Prouvé", "data"), "D": ("Partiel", "web"), "N": ("Non réalisé", "ops")}
    for c, (title, items) in enumerate(cols):
        x = 15 + c * 330
        b.append(R(x, 10, 315, 50, FILL["grey"], "#9db0c4", 1.2, 8))
        b.append(T(x + 157, 44, title, 25, True, INK, "middle"))
        y = 80
        for it, s, q in items:
            for l in wrap(it, 24.5, 305):
                b.append(T(x + 5, y + 22, l, 24.5, False, INK))
                y += 30
            lab, k = st[s]
            ch, cw = chip(x + 5, y + 2, lab, k, 24.5)
            b.append(ch)
            if q:
                b.append(T(x + 5 + cw + 10, y + 28, q, 24.5, False, COL[k]))
                if cw + 10 + tw(q, 24.5) > 310:
                    WARN.append("qualif " + q)
            y += 56
        if y > H - 60:
            WARN.append(f"col {c} y={y}")
    b.append(T(15, H - 20, "Prouvé : observé en ligne ou en CI · Partiel : banc, simulation ou sans évaluation", 24.5, False, MUTED))
    return W, H, b, "Couverture du périmètre du sujet"
