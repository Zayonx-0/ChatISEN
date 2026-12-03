#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

dry_run=0
case $# in
  0) ;;
  1) [[ $1 == --dry-run ]] || fail 'Usage : bash tests/load/rampe-prod.sh [--dry-run]'
     dry_run=1 ;;
  *) fail 'Usage : bash tests/load/rampe-prod.sh [--dry-run]' ;;
esac

[[ -f tests/load/rampe.js && -f tests/load/rampe-config.mjs && -f tests/load/synthese.mjs ]] ||
  fail 'Lancer depuis la racine du dépôt ChatISEN.'
for tool in docker curl node; do
  command -v "$tool" >/dev/null || fail "$tool est requis."
done

BASE_URL=$(node --input-type=module -e '
  import { readRampConfig } from "./tests/load/rampe-config.mjs";
  try { console.log(readRampConfig(process.env).origin); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
')
authority=${BASE_URL#https://}
host=${authority%%:*}
production=ia-pple.isen.fedyna.fr
if [[ ${host%.} == "$production" && ${CONFIRMATION:-} != oui-casser-la-prod ]]; then
  fail 'La cible de production exige CONFIRMATION=oui-casser-la-prod.'
fi
if [[ ${authority%:443} != "$production" && ${CHARGE_AUTORISEE_AUTRE_CIBLE:-} != 1 ]]; then
  fail "Cible refusée. Utiliser https://$production ou CHARGE_AUTORISEE_AUTRE_CIBLE=1."
fi

runner=(docker)
if [[ $(uname -s) == Darwin ]]; then
  command -v caffeinate >/dev/null || fail 'caffeinate est requis sur macOS.'
  runner=(caffeinate -dimsu docker)
fi

if (( ! dry_run )); then
  health=$(curl --disable --proto '=https' --silent --show-error --connect-timeout 5 --max-time 10 \
    --output /dev/null --write-out '%{http_code}' -- "$BASE_URL/healthz") ||
    fail 'Sonde /healthz impossible. Rampe annulée.'
  [[ $health == 200 ]] || fail "Sonde /healthz en HTTP $health (200 attendu). Rampe annulée."
fi

if [[ -n ${RUN_DIR:-} ]]; then
  run_dir=$(node --input-type=module - "$RUN_DIR" "$dry_run" <<'NODE'
import { lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

try {
  const requested = resolve(process.argv[2]);
  const directory = join(realpathSync(dirname(requested)), basename(requested));
  const repo = realpathSync('.');
  if (directory === repo || directory.startsWith(repo + sep)) {
    throw new Error('RUN_DIR doit se trouver hors du dépôt.');
  }
  const info = lstatSync(directory, { throwIfNoEntry: false });
  if (info) {
    if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o777) !== 0o700) {
      throw new Error('RUN_DIR doit être un répertoire privé (700) appartenant à l’utilisateur courant.');
    }
    for (const name of ['fenetre.txt', 'k6.jsonl', 'k6.jsonl.gz', 'charge.md', 'charge.md.tmp']) {
      if (lstatSync(join(directory, name), { throwIfNoEntry: false })) {
        throw new Error('Une sortie existe déjà dans RUN_DIR (' + name + ').');
      }
    }
  } else if (process.argv[3] === '0') {
    mkdirSync(directory, { mode: 0o700 });
  }
  console.log(directory);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
NODE
  )
else
  temp_root=$(cd /tmp && pwd -P)
  run_dir=$temp_root/chatisen-charge.XXXXXXXX
  if (( ! dry_run )); then run_dir=$(mktemp -d "$run_dir"); fi
fi

metrics=k6.jsonl
if command -v gzip >/dev/null; then
  metrics+=.gz
else
  printf '%s\n' 'gzip absent. Le JSON k6 non compressé peut occuper beaucoup de place.' >&2
fi

scripts=$(cd tests/load && pwd -P)
container=chatisen-rampe
args=("${runner[@]}" run --rm --name "$container" --ulimit nofile=1048576:1048576 --user "$(id -u):$(id -g)"
  --mount "type=bind,\"src=${scripts//\"/\"\"}\",dst=/scripts,readonly"
  --mount "type=bind,\"src=${run_dir//\"/\"\"}\",dst=/out"
  -e "BASE_URL=$BASE_URL")
for var in PAIRS LOAD_STAGES MSG_GAP_MS MSGS_PER_VU ABORT_ON_THRESHOLDS ERROR_ABORT DELIVERY_ABORT_MS REST_ABORT_MS; do
  if [[ ${!var+x} ]]; then args+=(-e "$var=${!var}"); fi
done
args+=(-- "${K6_IMAGE:-grafana/k6:latest}" run --out "json=/out/$metrics" /scripts/rampe.js)

if (( dry_run )); then
  printf '%s\n' 'Simulation locale. La sonde /healthz sera exécutée au lancement réel.'
  if [[ -z ${RUN_DIR:-} ]]; then printf '%s\n' 'XXXXXXXX représente le suffixe généré par mktemp.'; fi
  printf '%q ' "${args[@]}"
  printf '\n'
  exit 0
fi

# Réserve la sortie et évite qu'un autre lancement écrase la même fenêtre.
(set -o noclobber; printf 'debut_utc=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$run_dir/fenetre.txt") ||
  fail 'Impossible de réserver fenetre.txt.'
# Coupe-circuit hors k6 : trois échecs de /healthz consécutifs (toutes les 5 s) arrêtent la rampe.
# k6 reçoit alors SIGTERM, révoque les sessions et écrit ses résultats.
watchdog() {
  local failures=0 code
  while sleep 5; do
    code=$(curl --disable --proto '=https' --silent --connect-timeout 3 --max-time 5 \
      --output /dev/null --write-out '%{http_code}' -- "$BASE_URL/healthz" 2>/dev/null) || code=000
    if [[ $code == 200 ]]; then failures=0; else failures=$((failures + 1)); fi
    if (( failures >= 3 )); then
      printf 'arret_watchdog_utc=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$run_dir/fenetre.txt"
      docker stop --time 90 "$container" >/dev/null 2>&1 || true
      return
    fi
  done
}
k6_status=0
watchdog &
watchdog_pid=$!
# Docker relaie Ctrl-C à k6. Le shell garde la main pour horodater et lire la trace.
trap ':' INT
"${args[@]}" || k6_status=$?
trap - INT
kill "$watchdog_pid" 2>/dev/null || true
wait "$watchdog_pid" 2>/dev/null || true
output_status=0
if ! printf 'fin_utc=%s\ncode_k6=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$k6_status" >> "$run_dir/fenetre.txt"; then
  output_status=1
  printf 'Impossible de compléter fenetre.txt. Code k6 : %s.\n' "$k6_status" >&2
fi

synthese() {
  if [[ $metrics == *.gz ]]; then
    gzip -dc "$run_dir/$metrics" | node tests/load/synthese.mjs /dev/stdin
  else
    node tests/load/synthese.mjs "$run_dir/$metrics"
  fi
}

if ! { synthese > "$run_dir/charge.md.tmp" && mv "$run_dir/charge.md.tmp" "$run_dir/charge.md"; }; then
  output_status=1
  rm -f "$run_dir/charge.md.tmp" || true
  printf '%s\n' 'Synthèse indisponible. Consulter la sortie de k6 et la trace brute.' >&2
fi
printf 'Sorties de la rampe dans %s\n' "$run_dir"
if (( k6_status )); then exit "$k6_status"; fi
exit "$output_status"
