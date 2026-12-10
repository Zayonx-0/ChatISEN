#!/usr/bin/env python3
"""Modèle de TCO de ChatISEN : tarifs publics Google Cloud (europe-west4, relevés le 2026-12-03),
inventaire réel de la production et hypothèses explicites.

Usage : python3 analysis/tco/tco.py [--ecrire]     (--ecrire régénère docs/report/tco.md et les figures)
Aucune dépendance hors bibliothèque standard, sauf matplotlib pour les figures (optionnelle).
Chaque tarif est lu dans tarifs-gcp-2026-12-03.json par son intitulé exact : un tarif absent fait échouer le calcul.
"""
import json, sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
RACINE = ICI.parents[1]
TARIFS = {r["poste"]: r for r in json.loads((ICI / "tarifs-gcp-2026-12-03.json").read_text(encoding="utf-8"))}


def p(poste):
    """Tarif (USD) d'un poste du relevé, par intitulé exact."""
    ligne = TARIFS[poste]
    if ligne["prix"] is None:
        raise ValueError("tarif non relevé : " + poste)
    return ligne["prix"]


H = p("Compute Engine - convention heures/mois")          # 730 h par mois (convention Google)
EURUSD = p("Taux de change BCE EUR/USD (reference indicative)")
MOIS_PAR_AN = 12


def eur(usd):
    return usd / EURUSD


# ---------------------------------------------------------------- inventaire de la production (relevé du 3 décembre 2026)
VM = {"e2-small": 3, "e2-medium": 1, "e2-highcpu-2": 2}             # app A et B + coturn ; supervision ; 2 SFU
NOM_VM = {"e2-small": "Compute Engine e2-small (2 vCPU partages, 2 Gio) - a la demande",
          "e2-medium": "Compute Engine e2-medium (2 vCPU partages, 4 Gio) - a la demande",
          "e2-highcpu-2": "Compute Engine e2-highcpu-2 (2 vCPU, 2 Gio) - a la demande"}
CUD_FLEX = {"e2-small": ("Compute Engine e2-small - CUD flexible 1 an", "Compute Engine e2-small - CUD flexible 3 ans"),
            "e2-medium": ("Compute Engine e2-medium - CUD flexible 1 an", "Compute Engine e2-medium - CUD flexible 3 ans"),
            "e2-highcpu-2": ("Compute Engine e2-highcpu-2 - CUD flexible 1 an", "Compute Engine e2-highcpu-2 - CUD flexible 3 ans")}
DISQUES_GO = 15 * 5 + 20          # 5 disques de 15 Go (app A, app B, coturn, SFU 1, SFU 2) et 20 Go pour la supervision
SQL_VCPU, SQL_GO_RAM, SQL_DISQUE_GO = 1, 3.75, 10                  # db-custom-1-3840, disque SSD 10 Go (extension automatique)
REDIS_GO = 1
IP_PUBLIQUES_FACTUREES = 3       # SFU 1, SFU 2, coturn ; l'adresse de la passerelle NAT est comptée à part dans cout_reseau() (les adresses des règles du load balancer sont gratuites)
VM_VIA_NAT = 3                   # app A, app B, supervision
REGLES_LB = 4                    # chatisen-http/https et chatisen-public-http/https (les 5 premières : forfait unique)
SECRETS = 15

# ---------------------------------------------------------------- usage mesuré (Cloud Monitoring, 7 jours) et hypothèses
USAGE = {
    "requetes_lb_7j": 146_822,
    "journaux_octets_7j": 417_133_624,
    "gcs_octets": 43_336_676 + 12_593_380,
    "sql_octets_utilises": 245_338_217,
    "ar_mo": 432,
    "vm_emis_go_7j": 54.0,
}
HYP = {
    "trafic_web_go_mois": 10.0,          # hypothèse : octets du load balancer non relevés ; 147 000 requêtes par semaine
    "part_inter_zones": 0.5,             # hypothèse : la moitié du trafic émis par les VM traverse deux zones
    "sauvegardes_go": 7 * 0.25,          # 7 sauvegardes quotidiennes d'environ 0,25 Go
    "ops_h_par_mois": 8.0,               # exploitation, voir le détail dans HEURES_EXPLOITATION
    "taux_horaire_eur": 40.0,            # coût complet d'un ingénieur junior : hypothèse, sensibilité fournie
}
HEURES_EXPLOITATION = [
    ("Livraisons approuvées et vérifiées (4 par mois × 0,5 h)", 2.0),
    ("Surveillance, alertes, relecture des tableaux de bord", 2.0),
    ("Mises à jour des images, des dépendances et du système", 2.0),
    ("Renouvellement manuel du certificat web (1 h par trimestre)", 1 / 3),
    ("Essai de restauration (1 h par trimestre)", 1 / 3),
    ("Incidents et imprévus", 1 + 1 / 3),
]
assert abs(sum(h for _, h in HEURES_EXPLOITATION) - HYP["ops_h_par_mois"]) < 1e-9


def cout_vm(vms, engagement=None):
    total = 0.0
    for type_, n in vms.items():
        if engagement is None:
            prix = p(NOM_VM[type_])
        else:
            prix = p(CUD_FLEX[type_][0 if engagement == 1 else 1])
        total += n * prix * H
    return total


def cout_sql(ha=True, engagement=None, disque_go=SQL_DISQUE_GO):
    if engagement is None:
        v = p("Cloud SQL PostgreSQL Enterprise - vCPU " + ("regionale (HA)" if ha else "zonale (non HA)"))
        r = p("Cloud SQL PostgreSQL Enterprise - memoire " + ("regionale (HA)" if ha else "zonale (non HA)"))
    else:
        cle = "Cloud SQL Enterprise - CUD %d an%s: vCPU / Gio memoire (%s)" % (
            engagement, "" if engagement == 1 else "s", "HA" if ha else "zonale")
        v, r = TARIFS[cle]["prix"]["vCPU"], TARIFS[cle]["prix"]["Gio"]
    calcul = (SQL_VCPU * v + SQL_GO_RAM * r) * H
    stockage = disque_go * p("Cloud SQL Enterprise - stockage SSD " + ("regional (HA)" if ha else "zonal (non HA)"))
    sauvegardes = HYP["sauvegardes_go"] * p("Cloud SQL - sauvegardes automatiques (stockage 'Backups used')")
    return calcul + stockage + sauvegardes


def cout_redis(standard=True):
    return REDIS_GO * p("Memorystore Redis niveau %s M1, 1 Go" % ("Standard (HA)" if standard else "Basic")) * H


def cout_reseau(nb_ip, vm_nat, regles=REGLES_LB):
    ip = nb_ip * p("Adresse IPv4 externe statique ou ephemere en service (VM standard)") * H
    lb = p("Load balancer externe regional - 5 premieres regles de transfert") * H if regles <= 5 else None
    lb_donnees = HYP["trafic_web_go_mois"] * (p("Load balancer externe regional - donnees traitees (entrant)") +
                                              p("Load balancer externe regional - donnees traitees (sortant)"))
    nat = (vm_nat * p("Cloud NAT public - passerelle (par VM, jusqu'a 32 VM)") * H
           + p("Cloud NAT - IP externe utilisee par la passerelle") * H)
    zones = USAGE["vm_emis_go_7j"] * (30.4 / 7) * HYP["part_inter_zones"] * p("Trafic entre zones d'une meme region (meme VPC)")
    return {"Adresses IPv4 externes": ip, "Load balancer (règles et données)": lb + lb_donnees,
            "Cloud NAT": nat, "Trafic inter-zones": zones}


def cout_divers():
    secrets = max(0, SECRETS - 6) * p("Secret Manager - version active")
    return {"Secret Manager": secrets, "Stockage objets, registre d'images, journaux": 0.0}


def scenario_cible(engagement=None):
    c = {"Machines virtuelles": cout_vm(VM, engagement),
         "Disques": DISQUES_GO * p("Disque persistant pd-balanced (provisionne)"),
         "Cloud SQL HA": cout_sql(True, engagement), "Redis Standard HA": cout_redis(True)}
    c.update(cout_reseau(IP_PUBLIQUES_FACTUREES, VM_VIA_NAT))
    c.update(cout_divers())
    return c


def scenario_repli():
    """Repli du dossier : 1 VM applicative, SQL zonal, ni SFU ni Redis (conférences de groupe indisponibles)."""
    vms = {"e2-small": 2, "e2-medium": 1}                   # 1 VM applicative + coturn ; supervision
    c = {"Machines virtuelles": cout_vm(vms),
         "Disques": (15 + 15 + 20) * p("Disque persistant pd-balanced (provisionne)"),
         "Cloud SQL HA": cout_sql(False), "Redis Standard HA": 0.0}
    c.update(cout_reseau(1, 2))
    c.update(cout_divers())
    return c


def scenario_paas():
    """Alternative : API et client sur Cloud Run (2 instances toujours actives), SFU remplacé par LiveKit Cloud (offre Ship).
    coturn et supervision conservés pour comparer à périmètre égal."""
    cr_h = H * 3600
    run = 2 * (1 * p("Cloud Run (services, facturation par instance) - vCPU")
               + 1 * p("Cloud Run (services, facturation par instance) - memoire")) * cr_h
    vms = {"e2-small": 1, "e2-medium": 1}
    c = {"Machines virtuelles": cout_vm(vms),
         "Disques": (15 + 20) * p("Disque persistant pd-balanced (provisionne)"),
         "Cloud SQL HA": cout_sql(True), "Redis Standard HA": 0.0,
         "Cloud Run (2 instances actives)": run, "LiveKit Cloud (offre Ship)": p("LiveKit Cloud - offre Ship")}
    c.update(cout_reseau(1, 1))
    c.update(cout_divers())
    return c


def heritage():
    snapshots_go = (71_297_152 + 193_014_912 + 1_214_840_064 + 210_530_688 + 329_877_376 + 138_587_968 + 131_951_040
                    + 131_426_240 + 153_071_232 + 496_963_968 + 140_374_848 + 134_144_448) / 1e9
    return {"Disque de la VM de démonstration (arrêtée)": 10 * p("Disque persistant pd-balanced (provisionne)"),
            "12 instantanés de la démonstration": snapshots_go * p("Instantane standard (snapshot) stockage"),
            "Adresse réservée inutilisée (us-central1)": 0.01 * H}


def total(c):
    return sum(c.values())


SCENARIOS = {
    "Cible actuelle": scenario_cible(),
    "Cible, engagement 1 an": scenario_cible(1),
    "Cible, engagement 3 ans": scenario_cible(3),
    "Repli du dossier": scenario_repli(),
    "Alternative PaaS": scenario_paas(),
}
CATEGORIES = [("Machines virtuelles", ["Machines virtuelles"]), ("Disques", ["Disques"]),
              ("Base de données", ["Cloud SQL HA"]), ("Redis", ["Redis Standard HA"]),
              ("Réseau et LB", ["Adresses IPv4 externes", "Load balancer (règles et données)", "Cloud NAT", "Trafic inter-zones"]),
              ("Services gérés (Cloud Run, LiveKit)", ["Cloud Run (2 instances actives)", "LiveKit Cloud (offre Ship)"]),
              ("Divers", ["Secret Manager", "Stockage objets, registre d'images, journaux"])]


def par_categorie(c):
    return {nom: sum(c.get(k, 0.0) for k in cles) for nom, cles in CATEGORIES}


def leviers():
    base = total(SCENARIOS["Cible actuelle"])
    sql_zonal = base - total({**SCENARIOS["Cible actuelle"], "Cloud SQL HA": cout_sql(False), })
    return [
        ("Supprimer les restes de la démonstration", sum(heritage().values()), "aucun effet sur le service ; décision à prendre"),
        ("Redis Basic au lieu de Standard HA", cout_redis(True) - cout_redis(False), "perd la haute disponibilité de la coordination des SFU"),
        ("Cloud SQL zonal au lieu de régional", sql_zonal, "perd la bascule automatique ; reprise par restauration"),
        ("Supervision en e2-small au lieu d'e2-medium", (p(NOM_VM["e2-medium"]) - p(NOM_VM["e2-small"])) * H, "à valider sur la mémoire de Prometheus"),
        ("SFU en e2-medium au lieu d'e2-highcpu-2 (par SFU)", (p(NOM_VM["e2-highcpu-2"]) - p(NOM_VM["e2-medium"])) * H, "dépend de la capacité mesurée au stress test"),
        ("Éteindre les 2 SFU hors périodes d'usage", 2 * p(NOM_VM["e2-highcpu-2"]) * H, "conférences de groupe indisponibles pendant l'arrêt"),
    ]


def cumul(mensuel_eur, mois, ops_mensuel_eur):
    return [(mensuel_eur + ops_mensuel_eur) * m for m in range(0, mois + 1)]


def fmt(x, d=0):
    return f"{x:,.{d}f}".replace(",", " ").replace(".", ",")


def rapport():
    out = []
    ops_eur = HYP["ops_h_par_mois"] * HYP["taux_horaire_eur"]
    cible = SCENARIOS["Cible actuelle"]
    t_cible = total(cible)
    out.append("## Coûts et TCO\n")
    out.append(f"Tarifs publics Google Cloud, région europe-west4, tarif à la demande, relevés le 3 décembre 2026 "
               f"([relevé et sources](../../analysis/tco/tarifs-gcp-2026-12-03.json)) ; 1 € = {fmt(EURUSD, 4)} $ (BCE) ; "
               f"{H:.0f} h par mois (convention de Google). Calcul reproductible : "
               f"[analysis/tco/tco.py](../../analysis/tco/tco.py).\n")
    out.append("**À retenir**\n")
    out.append(f"- La production complète coûte **{fmt(eur(t_cible))} € par mois** en infrastructure, soit **{fmt(eur(t_cible)*12)} € par an**.")
    out.append("- Le coût est **fixe** : l'usage mesuré (245 Mo de base, 56 Mo de fichiers, 147 000 requêtes par semaine) reste dans les quotas gratuits.")
    pc = par_categorie(cible)
    for nom in ("Machines virtuelles", "Base de données", "Redis"):
        out.append(f"- {nom} : {fmt(eur(pc[nom]))} € par mois ({fmt(pc[nom]/t_cible*100)} %).")
    out.append(f"- L'exploitation humaine estimée ({HYP['ops_h_par_mois']:.0f} h par mois) pèse autant que l'infrastructure : "
               f"{fmt(ops_eur)} € par mois à {HYP['taux_horaire_eur']:.0f} € de l'heure (hypothèse).\n")
    out.append("### Répartition mensuelle de la production\n")
    out.append("| Poste | Détail | € par mois | Part |\n|---|---|---|---|")
    detail = {"Machines virtuelles": "3 e2-small, 1 e2-medium, 2 e2-highcpu-2", "Disques": f"{DISQUES_GO} Go pd-balanced",
              "Cloud SQL HA": "db-custom-1-3840 régional, 10 Go SSD, sauvegardes", "Redis Standard HA": "1 Go",
              "Adresses IPv4 externes": "2 SFU et coturn",
              "Load balancer (règles et données)": "4 règles (forfait des 5 premières), 10 Go traités",
              "Cloud NAT": "3 VM et l'adresse de la passerelle", "Trafic inter-zones": "estimation sur 54 Go relevés par semaine",
              "Secret Manager": "15 secrets", "Stockage objets, registre d'images, journaux": "dans les quotas gratuits"}
    for k, v in sorted(cible.items(), key=lambda kv: -kv[1]):
        out.append(f"| {k} | {detail.get(k, '')} | {fmt(eur(v), 2)} | {fmt(v/t_cible*100, 1)} % |")
    out.append(f"| **Total infrastructure** | | **{fmt(eur(t_cible), 2)}** | 100 % |\n")
    out.append("![Coût mensuel par scénario](figures/fig13-tco-mensuel.png)\n")
    out.append("*Figure 13 — Coût mensuel d'infrastructure par scénario et par poste (€).*\n")
    out.append("### Scénarios comparés\n")
    out.append("| Scénario | € par mois | € sur 12 mois | € sur 36 mois | Remarque |\n|---|---|---|---|---|")
    rem = {"Cible actuelle": "production, tarif à la demande",
           "Cible, engagement 1 an": "remise d'engagement flexible, Redis exclu ; sans objet pour un projet qui s'achève le 11 décembre",
           "Cible, engagement 3 ans": "idem, pour une exploitation durable",
           "Repli du dossier": "1 VM applicative, SQL zonal, ni SFU ni Redis : plus de conférence de groupe",
           "Alternative PaaS": "Cloud Run (2 instances actives) et LiveKit Cloud Ship, à périmètre égal ; hypothèses en note"}
    for nom, c in SCENARIOS.items():
        m = eur(total(c))
        out.append(f"| {nom} | {fmt(m)} | {fmt(m*12)} | {fmt(m*36)} | {rem[nom]} |")
    out.append("")
    out.append("### TCO sur 36 mois, exploitation humaine comprise\n")
    out.append("| Scénario | Infrastructure | Exploitation | **TCO 36 mois** |\n|---|---|---|---|")
    for nom, c in SCENARIOS.items():
        ops = ops_eur * 36 * (0.7 if nom == "Alternative PaaS" else 1.0)
        m = eur(total(c)) * 36
        out.append(f"| {nom} | {fmt(m)} € | {fmt(ops)} € | **{fmt(m+ops)} €** |")
    out.append("")
    out.append("*L'exploitation de l'alternative PaaS est comptée 30 % plus basse (plus de VM applicatives à tenir) : hypothèse non mesurée.*\n")
    out.append("**Exploitation humaine : détail de l'hypothèse** (heures par mois)\n")
    out.append("| Tâche | h par mois |\n|---|---|")
    for nom, h in HEURES_EXPLOITATION:
        out.append(f"| {nom} | {h:.2f} |".replace(".", ","))
    out.append(f"| **Total** | **{fmt(HYP['ops_h_par_mois'], 1)}** |")
    out.append("\n| Taux horaire complet | 0 € | 20 € | **40 €** | 80 € |\n|---|---|---|---|---|")
    ligne = [f"| Exploitation par mois ({HYP['ops_h_par_mois']:.0f} h) |"]
    for taux in (0, 20, 40, 80):
        ligne.append(f" {fmt(HYP['ops_h_par_mois']*taux)} € |")
    out.append("".join(ligne))
    out.append("\n![Cumul sur 36 mois](figures/fig14-tco-cumul.png)\n")
    out.append("*Figure 14 — Cumul infrastructure et exploitation sur 36 mois, par scénario (€).*\n")
    out.append("### Leviers d'économie\n")
    out.append("| Levier | Économie (€ par mois) | Contrepartie |\n|---|---|---|")
    for nom, usd, rem_ in leviers():
        out.append(f"| {nom} | {fmt(eur(usd), 1)} | {rem_} |")
    out.append("")
    out.append("### Coût de la période projet\n")
    jours = 15.4
    h = heritage()
    projet = t_cible * jours / 30.4 + 3 * 24 * p(NOM_VM["e2-small"]) + sum(h.values()) * 18 / 30.4
    out.append(f"Infrastructure créée le 26 novembre 2026 (trafic basculé le 27 novembre), fin du projet le 11 décembre : environ {fmt(jours, 1)} jours, "
               f"soit **≈ {fmt(eur(projet))} €** (production proratisée, VM de démonstration du 23 au 26 novembre, restes de la démonstration). "
               "C'est une estimation par les tarifs, non une facture : le compte de facturation n'est pas lisible depuis l'accès limité du projet.\n")
    out.append("### Coût par utilisateur et par capacité\n")
    out.append("Non calculé : la capacité maximale n'a pas été mesurée (campagne de charge à réaliser). "
               "Formule retenue une fois la mesure faite : coût mensuel de la production ÷ nombre d'utilisateurs simultanés tenus au dernier palier "
               "satisfaisant les seuils. Coûts marginaux disponibles dès maintenant :\n")
    marg = [("+1 VM applicative e2-small (avec disque de 15 Go)", p(NOM_VM['e2-small'])*H + 15*p('Disque persistant pd-balanced (provisionne)')),
            ("+1 SFU e2-highcpu-2 (avec disque et adresse publique)", p(NOM_VM['e2-highcpu-2'])*H + 15*p('Disque persistant pd-balanced (provisionne)') + p('Adresse IPv4 externe statique ou ephemere en service (VM standard)')*H),
            ("+1 vCPU et 3,75 Go de RAM pour Cloud SQL HA", (p('Cloud SQL PostgreSQL Enterprise - vCPU regionale (HA)') + 3.75*p('Cloud SQL PostgreSQL Enterprise - memoire regionale (HA)'))*H)]
    out.append("| Ajout | € par mois |\n|---|---|")
    for nom, usd in marg:
        out.append(f"| {nom} | {fmt(eur(usd), 1)} |")
    out.append("")
    out.append("### Hypothèses et limites\n")
    out.append("- **Tarifs :** tarif à la demande de la région europe-west4, relevé le 3 décembre 2026 sur les pages officielles de Google, en dollars, converti au taux indicatif de la BCE du jour ; taxes non comprises.")
    out.append("- **Usage :** mesuré par Cloud Monitoring sur 7 jours (requêtes du load balancer, volume de journaux, taille de la base et du stockage). Les octets traités par le load balancer ne sont pas disponibles : 10 Go par mois est une hypothèse, sans effet sensible sur le total (0,18 $ par mois).")
    out.append("- **Hypothèses :** moitié du trafic des VM entre deux zones ; 7 sauvegardes d'environ 0,25 Go ; métriques de l'Ops Agent sous la franchise de 150 Mio (volume estimé à 0,12 Gio par mois) ; journaux sous la franchise de 50 Gio ; un seul niveau de secret actif par secret.")
    out.append("- **Non pris en compte :** temps de construction du projet (non suivi), coût des outils d'assistance de développement, taxes, support Google payant (offre gratuite retenue), GitHub (offre étudiante gratuite, dépôt public), domaine fourni par l'enseignant, certificat Let's Encrypt gratuit, Terraform, Prometheus et Grafana libres.")
    out.append("- **Alternative PaaS :** Cloud Run en facturation par instance, 2 instances de 1 vCPU et 1 Gio toujours actives (les WebSocket maintiennent l'activité), Cloud SQL HA conservé, offre LiveKit Cloud Ship sans dépassement ; la comparaison des capacités n'est pas faite.")
    out.append("- **Engagements :** un engagement de 1 ou 3 ans est incompatible avec un projet qui s'achève le 11 décembre 2026 ; les lignes correspondantes illustrent une exploitation réelle.")
    out.append("")
    return "\n".join(out)


def figures():
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import matplotlib.ticker
    couleurs = ["#1f56c9", "#7b8fd6", "#146c43", "#a82f63", "#0b7a83", "#6d31a3", "#9aa7b8"]
    noms = list(SCENARIOS)
    fig, ax = plt.subplots(figsize=(11, 5.2), dpi=200)
    bas = [0.0] * len(noms)
    for (cat, _), col in zip(CATEGORIES, couleurs):
        vals = [eur(par_categorie(SCENARIOS[n])[cat]) for n in noms]
        ax.bar(noms, vals, bottom=bas, label=cat, color=col, width=0.62)
        bas = [b + v for b, v in zip(bas, vals)]
    for i, b in enumerate(bas):
        ax.text(i, b + 6, f"{b:,.0f} €".replace(",", " "), ha="center", fontsize=11, fontweight="bold")
    ax.set_ylabel("€ par mois")
    ax.set_title("Coût mensuel d'infrastructure par scénario", fontsize=14, fontweight="bold")
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(fontsize=9, frameon=False, loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=4)
    plt.xticks(fontsize=10)
    fig.tight_layout()
    chemin = RACINE / "docs/report/figures"
    chemin.mkdir(parents=True, exist_ok=True)
    fig.savefig(chemin / "fig13-tco-mensuel.png", facecolor="white")
    fig.savefig(chemin / "fig13-tco-mensuel.svg", facecolor="white")
    plt.close(fig)

    ops = HYP["ops_h_par_mois"] * HYP["taux_horaire_eur"]
    fig, ax = plt.subplots(figsize=(11, 5.2), dpi=200)
    for nom, col in zip(noms, ["#1f56c9", "#7b8fd6", "#146c43", "#a82f63", "#6d31a3"]):
        ops_n = ops * (0.7 if nom == "Alternative PaaS" else 1.0)
        ax.plot(range(0, 37), cumul(eur(total(SCENARIOS[nom])), 36, ops_n), label=nom, color=col, lw=2.2)
    ax.set_xlabel("Mois")
    ax.set_ylabel("€ cumulés")
    ax.yaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: f"{v:,.0f}".replace(",", " ")))
    ax.set_title("TCO cumulé sur 36 mois (infrastructure et exploitation)", fontsize=14, fontweight="bold")
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(frameon=False, fontsize=10)
    ax.grid(axis="y", alpha=0.25)
    fig.tight_layout()
    fig.savefig(chemin / "fig14-tco-cumul.png", facecolor="white")
    fig.savefig(chemin / "fig14-tco-cumul.svg", facecolor="white")
    plt.close(fig)


if __name__ == "__main__":
    texte = rapport()
    if "--ecrire" in sys.argv:
        (RACINE / "docs/report/tco.md").write_text(texte, encoding="utf-8")
        figures()
        print("docs/report/tco.md et figures 13-14 écrits")
    else:
        for nom, c in SCENARIOS.items():
            print(f"{nom:28s} {total(c):8.2f} $  {eur(total(c)):8.2f} €")
        print(f"{'Restes de la démonstration':28s} {sum(heritage().values()):8.2f} $")
