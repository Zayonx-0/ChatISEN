#!/usr/bin/env bash
set -euo pipefail
umask 077

here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
root=$HOME/chatisen-stress
unit=chatisen-stress-panel.service
units=${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user
port=${PANEL_PORT:-9377}
ip=$(tailscale ip -4)
node_path=$(node -p 'process.execPath')
generated_unit=$(mktemp)
trap 'rm -f -- "$generated_unit"' EXIT

# Les chemins de l'unité prennent en charge une installation de Node dans le dossier utilisateur.
node --input-type=module - "$node_path" "$ip" "$port" "$here/$unit" > "$generated_unit" <<'NODE'
import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';

const [node, ip, port, template] = process.argv.slice(2);
if (!isIPv4(ip) || !/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
  throw new Error('Adresse IPv4 Tailscale ou PANEL_PORT invalide.');
}
if (/[\r\n]/.test(node)) throw new Error('Chemin Node invalide.');
const executable = node.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('%', '%%');
const unit = readFileSync(template, 'utf8')
  .replace('PANEL_HOST=127.0.0.1', () => 'PANEL_HOST=' + ip)
  .replace('PANEL_PORT=9377', () => 'PANEL_PORT=' + port)
  .replace('ExecStart=/usr/bin/env node ', () => 'ExecStart="' + executable + '" ');
process.stdout.write(unit);
NODE

install -d -m 700 "$root" "$root/panel" "$root/panel/public" "$root/scripts" "$root/runs"
mkdir -p -- "$units"
changed=0

copier() {
  local source=$1 destination=$2
  if ! cmp -s -- "$source" "$destination"; then
    install -m 600 -- "$source" "$destination"
    changed=1
  fi
}

for file in server.mjs aggregate.mjs README.md; do
  copier "$here/$file" "$root/panel/$file"
done
for file in index.html app.js style.css; do
  copier "$here/public/$file" "$root/panel/public/$file"
done
for file in rampe.js rampe-config.mjs; do
  copier "$here/../$file" "$root/scripts/$file"
done
copier "$generated_unit" "$units/$unit"

node --input-type=module - "$root/ingest-token" <<'NODE'
import { randomBytes } from 'node:crypto';
import { chmodSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
try {
  writeFileSync(file, randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  chmodSync(file, 0o600);
}
NODE

systemctl --user daemon-reload
if (( changed )) && systemctl --user is-active --quiet "$unit"; then
  systemctl --user restart "$unit"
fi
systemctl --user enable --now "$unit"
printf 'Panneau ChatISEN : http://%s:%s/\n' "$ip" "$port"
