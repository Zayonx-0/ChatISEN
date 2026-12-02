# Protection de la branche `main`

Une fois appliquée, cette protection exige une pull request et les deux contrôles « Contrats, sécurité, builds et tests » et « Images — construction, analyse et démarrage » avant la fusion. Elle interdit le force-push et la suppression de `main`. Ces règles s’appliquent aussi aux administrateurs.

La revue par un tiers reste facultative, car l’équipe fusionne ses propres pull requests. L’approbation humaine intervient dans l’environnement `cible` de la livraison.

Depuis la racine du dépôt, avec `gh` authentifié, appliquer la configuration puis la vérifier en lecture seule. La vérification utilise `jq`.

```bash
infra/github/proteger-main.sh proprietaire/depot
infra/github/proteger-main.sh proprietaire/depot --verifier
```
