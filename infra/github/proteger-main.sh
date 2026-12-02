#!/usr/bin/env bash
set -euo pipefail

depot=${1-}
option=${2-}
if [[ $# -lt 1 || $# -gt 2 || ( $# -eq 2 && $option != --verifier ) ||
      ! $depot =~ ^[A-Za-z0-9-]+/[A-Za-z0-9_.-]+$ || $depot == */. || $depot == */.. ]]; then
  printf 'Usage : proteger-main.sh <propriétaire/dépôt> [--verifier]\n' >&2
  exit 2
fi

endpoint="repos/$depot/branches/main/protection"
attendue=$(cat <<'JSON'
{
  "required_status_checks": {
    "strict": false,
    "contexts": ["Contrats, sécurité, builds et tests", "Images — construction, analyse et démarrage"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "required_approving_review_count": 0,
    "dismiss_stale_reviews": false,
    "require_code_owner_reviews": false
  },
  "restrictions": null,
  "required_linear_history": false,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": false
}
JSON
)

if [[ $option != --verifier ]]; then
  gh api -X PUT "$endpoint" --input - <<<"$attendue"
  exit
fi

if ! command -v jq >/dev/null; then
  printf 'La vérification de la protection de main nécessite jq.\n' >&2
  exit 1
fi
if ! protection=$(gh api -X GET "$endpoint"); then
  printf 'Impossible de lire la protection de main pour %s.\n' "$depot" >&2
  exit 1
fi

if ! jq -e --argjson attendue "$attendue" '
  {
    required_status_checks: (.required_status_checks | {strict, contexts: ((.contexts // []) | sort)}),
    enforce_admins: .enforce_admins.enabled,
    required_pull_request_reviews: (.required_pull_request_reviews |
      {required_approving_review_count, dismiss_stale_reviews, require_code_owner_reviews}),
    restrictions,
    required_linear_history: .required_linear_history.enabled,
    allow_force_pushes: .allow_force_pushes.enabled,
    allow_deletions: .allow_deletions.enabled,
    required_conversation_resolution: .required_conversation_resolution.enabled
  } == ($attendue | .required_status_checks.contexts |= sort)
' <<<"$protection" >/dev/null 2>&1; then
  printf 'La protection de main diffère de la configuration attendue pour %s.\n' "$depot" >&2
  exit 1
fi
printf 'Protection de main conforme pour %s.\n' "$depot"
