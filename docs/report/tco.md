## Coûts et TCO

Tarifs publics Google Cloud, région europe-west4, tarif à la demande, relevés le 3 décembre 2026 ([relevé et sources](../../analysis/tco/tarifs-gcp-2026-12-03.json)) ; 1 € = 1,0827 $ (BCE) ; 730 h par mois (convention de Google). Calcul reproductible : [analysis/tco/tco.py](../../analysis/tco/tco.py).

**À retenir**

- La production complète coûte **344 € par mois** en infrastructure, soit **4 124 € par an**.
- Le coût est **fixe** : l'usage mesuré (245 Mo de base, 56 Mo de fichiers, 147 000 requêtes par semaine) reste dans les quotas gratuits.
- Machines virtuelles : 136 € par mois (39 %).
- Base de données : 104 € par mois (30 %).
- Redis : 58 € par mois (17 %).
- L'exploitation humaine estimée (8 h par mois) pèse autant que l'infrastructure : 320 € par mois à 40 € de l'heure (hypothèse).

### Répartition mensuelle de la production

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

*Figure 13 — Coût mensuel d'infrastructure par scénario et par poste (€).*

### Scénarios comparés

| Scénario | € par mois | € sur 12 mois | € sur 36 mois | Remarque |
|---|---|---|---|---|
| Cible actuelle | 344 | 4 124 | 12 373 | production, tarif à la demande |
| Cible, engagement 1 an | 281 | 3 368 | 10 104 | remise d'engagement flexible, Redis exclu ; sans objet pour un projet qui s'achève le 11 décembre |
| Cible, engagement 3 ans | 229 | 2 750 | 8 251 | idem, pour une exploitation durable |
| Repli du dossier | 136 | 1 628 | 4 885 | 1 VM applicative, SQL zonal, ni SFU ni Redis : plus de conférence de groupe |
| Alternative PaaS | 316 | 3 791 | 11 374 | Cloud Run (2 instances actives) et LiveKit Cloud Ship, à périmètre égal ; hypothèses en note |

### TCO sur 36 mois, exploitation humaine comprise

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

*Figure 14 — Cumul infrastructure et exploitation sur 36 mois, par scénario (€).*

### Leviers d'économie

| Levier | Économie (€ par mois) | Contrepartie |
|---|---|---|
| Supprimer les restes de la démonstration | 7,9 | aucun effet sur le service ; décision à prendre |
| Redis Basic au lieu de Standard HA | 23,6 | perd la haute disponibilité de la coordination des SFU |
| Cloud SQL zonal au lieu de régional | 51,9 | perd la bascule automatique ; reprise par restauration |
| Supervision en e2-small au lieu d'e2-medium | 12,4 | à valider sur la mémoire de Prometheus |
| SFU en e2-medium au lieu d'e2-highcpu-2 (par SFU) | 11,9 | dépend de la capacité mesurée au stress test |
| Éteindre les 2 SFU hors périodes d'usage | 73,4 | conférences de groupe indisponibles pendant l'arrêt |

### Coût de la période projet

Infrastructure créée le 26 novembre 2026 (trafic basculé le 27 novembre), fin du projet le 11 décembre : environ 15,4 jours, soit **≈ 180 €** (production proratisée, VM de démonstration du 23 au 26 novembre, restes de la démonstration). C'est une estimation par les tarifs, non une facture : le compte de facturation n'est pas lisible depuis l'accès limité du projet.

### Coût par utilisateur et par capacité

Non calculé : la capacité maximale n'a pas été mesurée (campagne de charge à réaliser). Formule retenue une fois la mesure faite : coût mensuel de la production ÷ nombre d'utilisateurs simultanés tenus au dernier palier satisfaisant les seuils. Coûts marginaux disponibles dès maintenant :

| Ajout | € par mois |
|---|---|
| +1 VM applicative e2-small (avec disque de 15 Go) | 14,0 |
| +1 SFU e2-highcpu-2 (avec disque et adresse publique) | 41,6 |
| +1 vCPU et 3,75 Go de RAM pour Cloud SQL HA | 100,2 |

### Hypothèses et limites

- **Tarifs :** tarif à la demande de la région europe-west4, relevé le 3 décembre 2026 sur les pages officielles de Google, en dollars, converti au taux indicatif de la BCE du jour ; taxes non comprises.
- **Usage :** mesuré par Cloud Monitoring sur 7 jours (requêtes du load balancer, volume de journaux, taille de la base et du stockage). Les octets traités par le load balancer ne sont pas disponibles : 10 Go par mois est une hypothèse, sans effet sensible sur le total (0,18 $ par mois).
- **Hypothèses :** moitié du trafic des VM entre deux zones ; 7 sauvegardes d'environ 0,25 Go ; métriques de l'Ops Agent sous la franchise de 150 Mio (volume estimé à 0,12 Gio par mois) ; journaux sous la franchise de 50 Gio ; un seul niveau de secret actif par secret.
- **Non pris en compte :** temps de construction du projet (non suivi), coût des outils d'assistance de développement, taxes, support Google payant (offre gratuite retenue), GitHub (offre étudiante gratuite, dépôt public), domaine fourni par l'enseignant, certificat Let's Encrypt gratuit, Terraform, Prometheus et Grafana libres.
- **Alternative PaaS :** Cloud Run en facturation par instance, 2 instances de 1 vCPU et 1 Gio toujours actives (les WebSocket maintiennent l'activité), Cloud SQL HA conservé, offre LiveKit Cloud Ship sans dépassement ; la comparaison des capacités n'est pas faite.
- **Engagements :** un engagement de 1 ou 3 ans est incompatible avec un projet qui s'achève le 11 décembre 2026 ; les lignes correspondantes illustrent une exploitation réelle.
