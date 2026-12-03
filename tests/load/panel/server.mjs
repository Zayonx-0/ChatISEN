import { createServer } from 'node:http';
import { createReadStream, createWriteStream } from 'node:fs';
import { appendFile, mkdir, open, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { execFile, spawn } from 'node:child_process';
import { createHash, timingSafeEqual } from 'node:crypto';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { cpus, freemem, loadavg, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  createAggregate, createJsonlReader, createLineReader, defaultAbortSettings, defaultVerdictThresholds,
  mostLoadedResource, seriesSeconds, summarizeStages,
} from './aggregate.mjs';

export const production = 'https://ia-pple.isen.fedyna.fr';
const confirmation = 'oui-casser-la-prod';
const container = 'chatisen-rampe';
const idPattern = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z$/;
const publicFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);
const headers = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:",
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};
const hour = 3_600_000;
const healthWindow = seriesSeconds * 1000;
const chunkSize = 256 * 1024;
const gib = 1024 ** 3;
const demoPrepSeconds = 8;
const sustainedPrefix = 'seuil soutenu : ';
const imagePattern = /^grafana\/k6(:[A-Za-z0-9_.-]{1,64}|@sha256:[a-f0-9]{64})?$/;
const hash = value => createHash('sha256').update(value).digest();
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasKeys = (value, keys) => isObject(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const iso = value => new Date(value).toISOString();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isProduction(target) {
  return new URL(target).hostname.replace(/\.$/, '') === new URL(production).hostname;
}

function hostCapacity() {
  return { cores: cpus().length, totalMemoryBytes: totalmem() };
}

async function sampleHost(capacity) {
  let availableMemoryBytes;
  try {
    const info = await readFile('/proc/meminfo', 'utf8');
    const available = /^MemAvailable:[ \t]+(\d+)[ \t]+kB[ \t]*$/m.exec(info);
    if (available) availableMemoryBytes = Number(available[1]) * 1024;
  } catch { /* /proc/meminfo n’est pas disponible sur tous les hôtes. */ }
  return {
    ...capacity,
    availableMemoryBytes: Math.min(capacity.totalMemoryBytes, availableMemoryBytes ?? freemem()),
    loadAverage: loadavg(),
  };
}

function validCpu(value) {
  return value >= 0.5 && Number.isSafeInteger(value * 2);
}

function validImage(value) {
  return typeof value === 'string' && !/\s/.test(value) && imagePattern.test(value);
}

function defaultSettings(env, capacity, ramp) {
  const cpu = env.K6_CPUS ?? String(Math.min(16, capacity.cores));
  const memory = env.K6_MEMORY ?? Math.min(16, Math.floor(capacity.totalMemoryBytes / gib)) + 'g';
  const size = /^([1-9]\d*)([bkmgt]?)$/i.exec(memory);
  const memoryGb = size ? Number(size[1]) * 1024 ** ('bkmgt'.indexOf(size[2].toLowerCase() || 'b') - 3) : NaN;
  const image = env.K6_IMAGE ?? 'grafana/k6:latest';
  if (!/^\d+(?:\.\d+)?$/.test(cpu) || !validCpu(Number(cpu))) {
    throw new Error('K6_CPUS doit être un nombre décimal d’au moins 0,5, par pas de 0,5.');
  }
  if (!Number.isSafeInteger(memoryGb) || memoryGb < 1) throw new Error('K6_MEMORY doit représenter un nombre entier de Go, par exemple 8g.');
  if (!validImage(image)) throw new Error('K6_IMAGE doit désigner grafana/k6 avec une étiquette ou un condensat SHA-256 valide.');
  return {
    pairs: ramp.pairs, stages: '25:60,50:60,100:60,200:60,400:60,600:60,800:60,1000:60,1500:60',
    msgGapMs: ramp.msgGapMs, msgsPerVu: ramp.msgsPerVu,
    cpus: Number(cpu), memoryGb, image,
    errorAbortPct: ramp.errorAbort * 100, deliveryAbortMs: ramp.deliveryAbortMs, restAbortMs: ramp.restAbortMs,
    ...defaultAbortSettings,
    verdictRestMs: defaultVerdictThresholds.restMs, verdictDeliveryMs: defaultVerdictThresholds.deliveryMs,
    verdictErrorPct: defaultVerdictThresholds.errorPct, healthFailures: 3, healthIntervalSeconds: 2,
  };
}

export function validateStart(body, target, readRampConfig, capacity = hostCapacity(),
  defaults = defaultSettings({}, capacity, readRampConfig({ BASE_URL: target }))) {
  if (!isObject(body)) throw new HttpError(400, 'Les paramètres de rampe doivent former un objet JSON.');
  const unknown = Object.keys(body).find(key => key !== 'confirmation' && !Object.hasOwn(defaults, key));
  if (unknown !== undefined) throw new HttpError(400, 'Paramètre de rampe inconnu « ' + unknown + ' ».');
  if (body.confirmation !== confirmation) throw new HttpError(400, 'Le lancement exige la confirmation « oui-casser-la-prod ».');

  const settings = { ...defaults, ...body };
  const numeric = (key, valid, message) => {
    const value = settings[key];
    if (!Number.isFinite(value) || !valid(value)) throw new HttpError(400, message);
    return value;
  };
  const integer = (value, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
  const percentage = value => value >= 0 && value <= 100;
  const latency = value => value > 0 && value <= Number.MAX_SAFE_INTEGER;

  const pairs = numeric('pairs', value => Object.hasOwn(body, 'pairs') && integer(value, 5, 150),
    'PAIRS doit être un entier de 5 à 150.');
  if (typeof body.stages !== 'string') throw new HttpError(400, 'LOAD_STAGES doit être une chaîne de couples VU:secondes.');
  if (body.stages.split(',').length > 64) throw new HttpError(400, 'La rampe est limitée à 64 paliers.');
  const msgGapMs = numeric('msgGapMs', value => Object.hasOwn(body, 'msgGapMs') && integer(value, 250),
    'MSG_GAP_MS doit être un entier d’au moins 250 ms.');
  const msgsPerVu = numeric('msgsPerVu', value => Object.hasOwn(body, 'msgsPerVu') && integer(value, 1),
    'MSGS_PER_VU doit être un entier d’au moins 1.');

  const cpu = numeric('cpus', validCpu, 'Les vCPU alloués à k6 doivent être d’au moins 0,5, par pas de 0,5.');
  if (cpu > capacity.cores) throw new HttpError(400, 'Les vCPU alloués à k6 dépassent les ' + capacity.cores + ' cœurs de l’hôte.');
  const memoryGb = numeric('memoryGb', value => integer(value, 1), 'La RAM allouée à k6 doit être un entier d’au moins 1 Go.');
  if (memoryGb * gib > capacity.totalMemoryBytes) {
    throw new HttpError(400, 'La RAM allouée à k6 dépasse le plafond de l’hôte (' + Math.floor(capacity.totalMemoryBytes / gib) + ' Go).');
  }
  if (!validImage(settings.image)) {
    throw new HttpError(400, 'L’image k6 doit être grafana/k6, avec éventuellement une étiquette de 1 à 64 caractères ou un SHA-256 valide.');
  }
  const errorAbortPct = numeric('errorAbortPct', percentage, 'ERROR_ABORT doit être un pourcentage compris entre 0 et 100.');
  const deliveryAbortMs = numeric('deliveryAbortMs', latency, 'DELIVERY_ABORT_MS doit être un nombre positif de millisecondes.');
  const restAbortMs = numeric('restAbortMs', latency, 'REST_ABORT_MS doit être un nombre positif de millisecondes.');
  const warmupSeconds = numeric('warmupSeconds', value => integer(value, 0, 120),
    'L’échauffement doit être un entier de 0 à 120 secondes.');
  const abortWindowSeconds = numeric('abortWindowSeconds', value => integer(value, 5, 120),
    'La fenêtre d’arrêt doit être un entier de 5 à 120 secondes.');
  const abortMinSamples = numeric('abortMinSamples', value => integer(value, 10, 10_000),
    'Le minimum d’échantillons doit être un entier de 10 à 10 000.');
  const verdictThresholds = {
    restMs: numeric('verdictRestMs', latency, 'Le seuil de verdict REST doit être un nombre positif de millisecondes.'),
    deliveryMs: numeric('verdictDeliveryMs', latency, 'Le seuil de verdict livraison doit être un nombre positif de millisecondes.'),
    errorPct: numeric('verdictErrorPct', percentage, 'Le seuil de verdict d’erreurs doit être un pourcentage compris entre 0 et 100.'),
  };
  const healthFailures = numeric('healthFailures', value => integer(value, 1, 30),
    'Le nombre d’échecs consécutifs de /healthz doit être un entier de 1 à 30.');
  const healthIntervalSeconds = numeric('healthIntervalSeconds', value => integer(value, 1, 30),
    'L’intervalle de sonde /healthz doit être un entier de 1 à 30 secondes.');

  try {
    const ramp = readRampConfig({
      BASE_URL: target, PAIRS: pairs, LOAD_STAGES: body.stages, MSG_GAP_MS: msgGapMs, MSGS_PER_VU: msgsPerVu,
      ABORT_ON_THRESHOLDS: '0', ERROR_ABORT: errorAbortPct / 100, DELIVERY_ABORT_MS: deliveryAbortMs, REST_ABORT_MS: restAbortMs,
    });
    return { ...ramp, cpus: cpu, memoryGb, image: settings.image, errorAbortPct, warmupSeconds, abortWindowSeconds,
      abortMinSamples, verdictThresholds, healthFailures, healthIntervalSeconds };
  } catch (error) {
    throw new HttpError(400, error.message);
  }
}

export function validateIngest(body, now) {
  const invalid = () => new HttpError(400, 'Mesures GCP invalides.');
  if (!hasKeys(body, ['at', 'vms', 'sql']) || !isObject(body.vms) ||
      !hasKeys(body.sql, ['cpu', 'memory', 'connections'])) throw invalid();
  const { sql } = body;
  const ratio = value => Number.isFinite(value) && value >= 0 && value <= 1;
  const vms = Object.entries(body.vms);
  if (!ratio(sql.cpu) || !ratio(sql.memory) || !Number.isSafeInteger(sql.connections) ||
      sql.connections < 0 || vms.length > 16 || vms.some(([name, value]) =>
        !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,47}$/.test(name) || !hasKeys(value, ['cpu']) || !ratio(value.cpu))) {
    throw invalid();
  }
  let at = body.at;
  if (typeof at === 'string') {
    const timestamp = Date.parse(at);
    if (!Number.isFinite(timestamp) || (iso(timestamp) !== at && iso(timestamp).replace('.000Z', 'Z') !== at)) {
      throw invalid();
    }
    at = timestamp;
  }
  if (!Number.isSafeInteger(at) || at < now - hour || at > now) throw invalid();
  return { at, vms: body.vms, sql };
}

function checkPost(req) {
  let origin;
  try { origin = new URL('http://' + req.headers.host).origin; } catch { /* Hôte invalide. */ }
  if (!req.headers.host || req.headers['x-panel'] !== '1' || !origin || req.headers.origin !== origin) {
    throw new HttpError(403, 'Origine ou en-tête X-Panel refusé.');
  }
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new HttpError(415, 'Content-Type application/json requis.');
  }
}

function readBody(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'Corps JSON trop volumineux.');
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('error', reject);
    req.on('data', function collect(chunk) {
      size += chunk.length;
      if (size > limit) {
        req.off('data', collect);
        chunks.length = 0;
        reject(new HttpError(413, 'Corps JSON trop volumineux.'));
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => {
      if (size > limit) return;
      try { resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new HttpError(400, 'Corps JSON invalide.')); }
    });
  });
}

function sendJson(res, status, value) {
  res.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

function telemetry(retention) {
  const samples = new Map();
  const dirty = new Set();
  return {
    add(sample) {
      const second = Math.floor(sample.at / 1000);
      if ((samples.get(second)?.at ?? -Infinity) > sample.at) return;
      samples.set(second, sample);
      dirty.add(second);
    },
    prune(now) {
      for (const [second, sample] of samples) {
        if (sample.at >= now - retention) continue;
        samples.delete(second);
        dirty.delete(second);
      }
    },
    all() {
      return [...samples.values()].sort((a, b) => a.at - b.at);
    },
    delta() {
      const values = [...dirty].map(second => samples.get(second));
      dirty.clear();
      return values;
    },
  };
}

function redact(line) {
  return line
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b\][^\x07]*(?:\x07|$)/g, '')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
    .replace(/\b(authorization|(?:set-)?cookie|password|mot de passe|csrf[\w-]*|[\w-]*token)\s*["']?\s*[:=].*/gi, '$1=[masqué]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [masqué]')
    .replace(/\bhttps?:\/\/[^\s/@]+@/gi, 'https://[masqué]@')
    .replace(/\b[\da-f]{48,}\b/gi, '[masqué]')
    .slice(0, 2000);
}

const mount = (source, destination, readonly = false) =>
  `type=bind,"src=${source.replaceAll('"', '""')}",dst=${destination}${readonly ? ',readonly' : ''}`;

function docker(args, timeout = 5000) {
  return new Promise((resolveCommand, reject) => {
    execFile('docker', args, { timeout, maxBuffer: 64 * 1024 }, (error, stdout) => {
      if (error) reject(error);
      else resolveCommand(stdout);
    });
  });
}

async function findContainer() {
  const result = await docker(['ps', '-a', '--filter', 'name=^/' + container + '$', '--format', '{{.State}}']);
  return result.trim() || null;
}

async function readMetrics(run, untilEnd = false) {
  let file;
  try { file = await open(run.trace, 'r'); }
  catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  try {
    const { size } = await file.stat();
    const end = untilEnd ? size : Math.min(size, run.offset + 32 * 1024 * 1024);
    if (run.offset >= end) return;
    const buffer = Buffer.allocUnsafe(chunkSize);
    while (run.offset < end) {
      const { bytesRead } = await file.read(buffer, 0, Math.min(chunkSize, end - run.offset), run.offset);
      if (!bytesRead) break;
      run.reader.push(buffer.subarray(0, bytesRead));
      run.offset += bytesRead;
    }
  } finally {
    await file.close();
  }
}

async function atomicWrite(file, content) {
  await writeFile(file + '.tmp', content, { mode: 0o600 });
  await rename(file + '.tmp', file);
}

async function compress(file) {
  const temp = file + '.gz.tmp';
  try {
    await pipeline(createReadStream(file), createGzip({ level: 1 }), createWriteStream(temp, { mode: 0o600 }));
    await rename(temp, file + '.gz');
    await rm(file);
  } catch (error) {
    await rm(temp, { force: true });
    if (error.code !== 'ENOENT') throw error;
  }
}

function demoLines(run, at, stageIndex, stageStartedAt) {
  const i = stageIndex + 1;
  const stage = run.config.stages[stageIndex];
  const degraded = Math.max(0, i - 5);
  const second = Math.floor(at / 1000);
  const swing = 0.8 + (Math.sin(second * 1.7) + 1) * 0.2;
  const requests = Math.round(stage.vus * 1.9 * swing);
  const deliveries = Math.max(1, Math.min(1800, Math.round(stage.vus * Math.max(0.35, 1.25 - degraded * 0.12) * swing)));
  const elapsed = (at - stageStartedAt) / 1000;
  const { warmupSeconds, deliveryAbortMs } = run.config;
  const highDelivery = (stageIndex === 0 && elapsed >= warmupSeconds + 2) || elapsed < Math.min(3, warmupSeconds);
  const tags = { plateau: 'palier_' + i, vus: String(stage.vus), duration_s: String(stage.duration),
    plateau_start_ms: String(stageStartedAt) };
  const time = iso(at);
  const lines = [];
  function point(metric, value, pointTags = tags) {
    lines.push(JSON.stringify({ type: 'Point', metric, data: { time, value, tags: pointTags } }));
  }
  point('vus', stage.vus, {});
  point('http_reqs', requests);
  point('rate_limited_total', Math.round(requests * degraded * 0.012));
  const samples = Math.max(120, deliveries);
  for (let n = 0; n < samples; n++) {
    // Répartit les livraisons dans la seconde tout en conservant le débit affiché.
    const spread = 0.7 + (n % 23) / 55;
    point('rest_ms', (48 + i * 18 + degraded * 345) * swing * spread);
    point('ws_ms', (30 + i * 6 + degraded * 40) * swing * spread);
    if (Math.floor((n + 1) * deliveries / samples) > Math.floor(n * deliveries / samples)) {
      point('delivery_ms', highDelivery ? deliveryAbortMs * 1.24 : (90 + i * 34 + degraded * 680) * swing * spread);
    }
    point('rest_errors', Number(degraded > 0 && n % 120 < degraded * 3));
    point('ws_errors', Number(degraded > 0 && n % 120 < degraded * 2));
    point('delivery_errors', Number(degraded > 0 && n % 120 < degraded * 5));
  }
  return Buffer.from(lines.join('\n') + '\n');
}

export async function startPanel(env = process.env) {
  const bindHost = env.PANEL_HOST ?? '127.0.0.1';
  const port = Number(env.PANEL_PORT ?? '9377');
  if (!bindHost.trim()) throw new Error('PANEL_HOST invalide.');
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PANEL_PORT invalide.');
  const demo = env.DEMO === '1';
  const scriptsDir = await realpath(resolve(env.SCRIPTS_DIR ?? join(import.meta.dirname, '..')));
  const { readRampConfig } = await import(pathToFileURL(join(scriptsDir, 'rampe-config.mjs')).href);
  const rampDefaults = readRampConfig({ BASE_URL: env.TARGET ?? production });
  const target = new URL(rampDefaults.origin).origin;
  if (target !== production && env.ALLOW_OTHER_TARGET !== '1') throw new Error('Cible refusée.');
  const capacity = hostCapacity();
  const defaults = defaultSettings(env, capacity, rampDefaults);

  let tokenDigest = null;
  if (env.INGEST_TOKEN_FILE) {
    try {
      const token = (await readFile(env.INGEST_TOKEN_FILE, 'utf8')).trim();
      if (!/^[\x21-\x7e]{1,256}$/.test(token)) throw new Error('Jeton d’ingestion invalide.');
      tokenDigest = hash(token);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const cwd = resolve(env.DATA_DIR ?? './runs');
  await mkdir(cwd, { recursive: true, mode: 0o700 });
  const dataDir = await realpath(cwd);

  const health = telemetry(healthWindow);
  const generator = telemetry(healthWindow);
  const resources = telemetry(hour);
  const clients = new Set();
  const shutdown = new AbortController();
  const intervals = [];
  const probes = [];
  let healthTimer;
  let host = await sampleHost(capacity);
  let latestHealth = null;
  let latestResource = null;
  let latestGenerator = null;
  let run = null;
  let starting = false;
  let tickTask = null;
  let checking = false;
  let collectingStats = false;
  let lastStatus = '';

  function runStatus() {
    if (!run) return null;
    const { id, startedAt, endedAt, phase, cause, stopAt, accounts, totalAccounts, config, orphan, active } = run;
    return {
      id, startedAt, endedAt, phase, cause, stopAt, accounts, totalAccounts, orphan: Boolean(orphan), active,
      stage: run.aggregate?.stage ?? 0, totalStages: config?.stages.length ?? 0, parameters: config ?? null,
    };
  }

  function sendEvent(res, name, data) {
    if (res.writableLength > 8 * 1024 * 1024) res.destroy();
    else if (!res.destroyed) res.write('event: ' + name + '\ndata: ' + data + '\n\n');
  }

  function broadcast(name, value) {
    const data = JSON.stringify(value);
    for (const client of clients) sendEvent(client, name, data);
  }

  function status() {
    const view = runStatus();
    const serialized = JSON.stringify(view);
    if (lastStatus === serialized) return;
    lastStatus = serialized;
    broadcast('status', view);
  }

  function log(activeRun, line) {
    const text = redact(line).trim();
    if (!text) return;
    const accounts = /Comptes e2e_ inscrits : (\d+)\/(\d+)/.exec(text);
    if (activeRun.phase === 'preparing' && accounts && Number(accounts[2]) === activeRun.totalAccounts) {
      activeRun.accounts = Math.min(activeRun.totalAccounts, Math.max(activeRun.accounts, Number(accounts[1])));
      status();
    }
    const entry = { at: Date.now(), text };
    activeRun.logs.push(entry);
    if (activeRun.logs.length > 300) activeRun.logs.shift();
    broadcast('log', { id: activeRun.id, ...entry });
  }

  function metricsView(now, delta) {
    const aggregate = run?.aggregate;
    const end = run?.endedAt ?? now;
    const stages = aggregate?.stageRows(end, Boolean(run.endedAt)) ?? [];
    let metrics = [];
    if (aggregate && !delta) metrics = aggregate.chartRows(end);
    if (aggregate && delta && (run.active || run.finalMetricsPending)) {
      metrics = aggregate.chartDelta(end);
      run.finalMetricsPending = false;
    }
    return { id: run?.id ?? null, metrics, stages, verdict: summarizeStages(stages, run?.resource) };
  }

  function snapshot() {
    const now = Date.now();
    return {
      now, target, production: isProduction(target), demo, host, defaults, run: runStatus(), logs: run?.logs ?? [],
      health: health.all(), generator: generator.all(), resources: resources.all(),
      latest: { health: latestHealth, generator: latestGenerator, resources: latestResource },
      ...metricsView(now, false),
    };
  }

  function detectOrphan(state) {
    if (!state || run?.active) return;
    run = { id: null, orphan: true, startedAt: Date.now(), phase: 'orphan', active: true, failures: 0, logs: [] };
    status();
  }

  function requestStop(activeRun, reason, at = Date.now()) {
    if (!activeRun?.active || activeRun.finishing || activeRun.stopAt) return;
    activeRun.stopAt = at;
    activeRun.cause = reason;
    activeRun.phase = 'stopping';
    log(activeRun, reason === 'circuit'
      ? 'Coupe-circuit déclenché. Échecs consécutifs de /healthz : ' + activeRun.failures + '.'
      : reason.startsWith(sustainedPrefix) ? 'Arrêt : ' + reason.slice(sustainedPrefix.length) : 'Arrêt demandé.');
    status();
    stopContainer(activeRun);
  }

  function stopContainer(activeRun) {
    if (demo || !activeRun?.stopAt || activeRun.stopCommand || activeRun.stopSucceeded || activeRun.finishing) return;
    if ((activeRun.nextStopAttempt ?? 0) > Date.now()) return;
    activeRun.stopCommand = docker(['stop', '--time', '90', container], 100_000)
      .then(() => { activeRun.stopSucceeded = true; })
      .catch(error => {
        activeRun.nextStopAttempt = Date.now() + 2000;
        if (!/No such container/i.test(error.stderr ?? '') && !activeRun.stopErrorLogged) {
          activeRun.stopErrorLogged = true;
          log(activeRun, 'Arrêt Docker en attente, nouvelle tentative automatique.');
        }
      })
      .finally(() => {
        activeRun.stopCommand = null;
        scanContainer();
      });
  }

  async function finish(activeRun, cause, code, endedAt = Date.now()) {
    if (activeRun.finishing || !activeRun.active) return;
    activeRun.finishing = true;
    activeRun.phase = 'stopping';
    activeRun.cause ??= cause;
    activeRun.endedAt = endedAt;
    status();

    if (activeRun.aggregate) {
      const warnings = [];
      try {
        await activeRun.reading;
        await readMetrics(activeRun, true);
        activeRun.reader.end();
      } catch {
        warnings.push('Lecture finale de la trace incomplète.');
      }
      try { await compress(activeRun.trace); }
      catch { warnings.push('Compression impossible. Trace brute conservée.'); }

      const stages = activeRun.aggregate.stageRows(endedAt, true);
      const summary = {
        id: activeRun.id, demo, target, parameters: activeRun.config,
        startedAt: iso(activeRun.startedAt), endedAt: iso(endedAt),
        stopAt: activeRun.stopAt ? iso(activeRun.stopAt) : null,
        cause: activeRun.cause, code, stages, verdict: summarizeStages(stages, activeRun.resource), warnings,
      };
      try {
        const window = ['debut_utc=' + summary.startedAt, 'fin_utc=' + summary.endedAt];
        if (summary.stopAt) window.push('arret_utc=' + summary.stopAt);
        if (code !== null) window.push('code_k6=' + code);
        await atomicWrite(join(activeRun.dir, 'fenetre.txt'), window.join('\n') + '\n');
      } catch { warnings.push('Écriture de fenetre.txt impossible.'); }
      try { await atomicWrite(join(activeRun.dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n'); }
      catch { warnings.push('Écriture de summary.json impossible.'); }
      for (const warning of warnings) log(activeRun, warning);
      activeRun.finalMetricsPending = true;
    }
    activeRun.active = false;
    scheduleHealth(defaults.healthIntervalSeconds);
    activeRun.phase = activeRun.cause === 'circuit' ? 'circuit' :
      ['docker', 'k6'].includes(activeRun.cause) ? 'failed' : 'finished';
    status();
  }

  function scanContainer(allowIdle = false) {
    if (demo || checking || shutdown.signal.aborted) return;
    const activeRun = run;
    if (activeRun?.active) {
      if (activeRun.finishing || activeRun.stopCommand || (!activeRun.orphan && !activeRun.exit)) return;
    } else if (!allowIdle) {
      return;
    }
    checking = true;
    findContainer().then(state => {
      if (run !== activeRun || starting || shutdown.signal.aborted || activeRun?.stopCommand) return;
      if (!activeRun?.active) return detectOrphan(state);
      if (activeRun.orphan && !state) return finish(activeRun, 'orphelin', null);
      if (activeRun.orphan && activeRun.stopSucceeded && state === 'exited' && activeRun.phase !== 'orphan') {
        activeRun.phase = 'orphan';
        log(activeRun, 'Conteneur arrêté. Son retrait dans Docker libérera le lancement.');
        status();
      } else if (activeRun.exit && (!state || ['exited', 'dead'].includes(state))) {
        const { code, at } = activeRun.exit;
        const cause = code === 0 || code === 99 ? 'terminé' : 'k6';
        return finish(activeRun, cause, code, at);
      }
    }).catch(() => { /* Le prochain contrôle réessaiera si Docker est indisponible. */ })
      .finally(() => { checking = false; });
  }

  async function startRun(body) {
    const config = validateStart(body, target, readRampConfig, capacity, defaults);
    if (starting || run?.active) throw new HttpError(409, 'Un run est déjà actif.');
    if (latestHealth?.code !== 200) throw new HttpError(409, 'La sonde /healthz doit répondre en HTTP 200.');
    starting = true;
    try {
      if (!demo) {
        let state;
        try { state = await findContainer(); }
        catch (error) {
          throw new HttpError(503, error.code === 'ENOENT' ? 'Docker est absent.' : 'Docker est indisponible.');
        }
        if (state) {
          detectOrphan(state);
          throw new HttpError(409, 'Un conteneur chatisen-rampe existe déjà.');
        }
      }
      const startedAt = Date.now();
      const id = iso(startedAt).replaceAll(':', '-');
      const dir = join(dataDir, id);
      await mkdir(dir, { mode: 0o700 });
      const trace = join(dir, 'k6.jsonl');
      if (demo) await writeFile(trace, '', { mode: 0o600, flag: 'wx' });
      if (latestHealth?.code !== 200 || shutdown.signal.aborted) {
        await rm(dir, { recursive: true });
        throw new HttpError(409, 'Lancement annulé. Vérifier l’état du panneau et de /healthz.');
      }
      const aggregate = createAggregate(config.stages, startedAt, config.verdictThresholds, config);
      const activeRun = {
        id, dir, trace, config, startedAt, phase: 'preparing', accounts: 0, totalAccounts: config.pairs * 2,
        active: true, failures: 0, logs: [], offset: 0, aggregate, reader: createJsonlReader(aggregate.add),
        nextDemoSecond: 0, resource: null,
      };
      if (demo) {
        let cumulative = demoPrepSeconds;
        activeRun.demoBoundaries = config.stages.map(({ duration }) => cumulative += duration);
      }
      run = activeRun;
      scheduleHealth(config.healthIntervalSeconds);
      status();
      if (!demo) {
        const stages = config.stages.map(stage => stage.vus + ':' + stage.duration).join(',');
        const { verdictThresholds } = config;
        const child = spawn('docker', [
          'run', '--rm', '--name', container, '--cpus', String(config.cpus), '--memory', config.memoryGb + 'g',
          '--ulimit', 'nofile=1048576:1048576', '--user', process.getuid() + ':' + process.getgid(),
          '--sig-proxy=false',
          '--mount', mount(scriptsDir, '/scripts', true), '--mount', mount(dir, '/out'),
          '-e', 'BASE_URL=' + config.origin, '-e', 'PAIRS=' + config.pairs, '-e', 'LOAD_STAGES=' + stages,
          '-e', 'MSG_GAP_MS=' + config.msgGapMs, '-e', 'MSGS_PER_VU=' + config.msgsPerVu,
          '-e', 'ABORT_ON_THRESHOLDS=0',
          '-e', 'ERROR_ABORT=' + config.errorAbort, '-e', 'DELIVERY_ABORT_MS=' + config.deliveryAbortMs,
          '-e', 'REST_ABORT_MS=' + config.restAbortMs, '-e', 'VERDICT_REST_MS=' + verdictThresholds.restMs,
          '-e', 'VERDICT_DELIVERY_MS=' + verdictThresholds.deliveryMs, '-e', 'VERDICT_ERROR_PCT=' + verdictThresholds.errorPct,
          '--', config.image, 'run', '--out', 'json=/out/k6.jsonl', '/scripts/rampe.js',
        ], { stdio: ['ignore', 'pipe', 'pipe'] });
        activeRun.cli = child;
        for (const stream of [child.stdout, child.stderr]) {
          const reader = createLineReader(line => log(activeRun, line));
          stream.on('data', reader.push);
          stream.on('end', () => reader.end());
        }
        let spawnFailed = false;
        child.on('error', () => {
          spawnFailed = true;
          log(activeRun, 'Démarrage du client Docker impossible.');
        });
        child.once('close', code => {
          activeRun.cli = null;
          if (shutdown.signal.aborted) return;
          if (spawnFailed) void finish(activeRun, 'docker', code);
          else {
            activeRun.exit = { code, at: Date.now() };
            scanContainer();
          }
        });
      }
      return runStatus();
    } finally {
      starting = false;
    }
  }

  function ingest(sample) {
    resources.add(sample);
    if (!latestResource || sample.at >= latestResource.at) latestResource = sample;
    if (run?.aggregate && run.active && !run.finishing && sample.at >= run.startedAt) {
      run.resource = mostLoadedResource([sample], run.resource);
    }
  }

  async function sampleHealth() {
    const probe = { run, at: Date.now() };
    probes.push(probe);
    const started = performance.now();
    let code = null;
    let latency;
    if (demo) {
      code = 200;
      latency = Math.round(42 + 17 * Math.sin(started / 2200) + Math.max(0, (run?.aggregate?.stage ?? 0) - 5) * 155);
    } else {
      try {
        const signal = AbortSignal.any([shutdown.signal, AbortSignal.timeout(5000)]);
        const response = await fetch(target + '/healthz', { signal, redirect: 'manual' });
        code = response.status;
        response.body?.cancel().catch(() => {});
      } catch { /* Un timeout ou une erreur de connexion n'a pas de code HTTP. */ }
      latency = Math.round(performance.now() - started);
    }
    probe.sample = { at: probe.at, code, latency };
    // Compte les échecs dans l'ordre des départs, même si les réponses se chevauchent.
    while (probes[0]?.sample && !shutdown.signal.aborted) {
      const { sample, run: checked } = probes.shift();
      latestHealth = sample;
      health.add(sample);
      if (checked && checked === run && checked.active && !checked.finishing) {
        checked.failures = sample.code === 200 ? 0 : checked.failures + 1;
        if (checked.failures >= (checked.config?.healthFailures ?? defaults.healthFailures)) requestStop(checked, 'circuit');
      }
    }
  }

  function scheduleHealth(seconds) {
    clearInterval(healthTimer);
    if (!shutdown.signal.aborted) healthTimer = setInterval(sampleHealth, seconds * 1000);
  }

  async function sampleGenerator() {
    if (collectingStats) return;
    collectingStats = true;
    const sample = { at: Date.now(), load: loadavg(), cpu: null, memory: null, memoryPercent: null };
    try {
      if (demo && run?.active) {
        const stage = run.aggregate.stage;
        const memoryUsed = 280 + stage * 31;
        const memoryLimit = run.config.memoryGb;
        sample.cpu = 65 + stage * 22;
        sample.memory = memoryUsed + ' MiB / ' + memoryLimit + ' GiB';
        sample.memoryPercent = memoryUsed / (memoryLimit * 1024) * 100;
      } else if (run?.active) {
        const result = await docker(['stats', '--no-stream', '--format', '{{json .}}', container]);
        const values = JSON.parse(result.trim());
        const number = value => typeof value === 'string' && /^\d+(\.\d+)?%$/.test(value) ? parseFloat(value) : null;
        sample.cpu = number(values.CPUPerc);
        sample.memoryPercent = number(values.MemPerc);
        sample.memory = typeof values.MemUsage === 'string' ? values.MemUsage.slice(0, 100) : null;
      }
    } catch { /* Docker peut ne pas avoir créé le conteneur ou l'avoir déjà retiré. */ }
    latestGenerator = sample;
    generator.add(sample);
    collectingStats = false;
  }

  async function stepDemo(activeRun, now) {
    if (activeRun.stopAt) return finish(activeRun, activeRun.cause, null);
    const end = Math.floor((now - activeRun.startedAt) / 1000);
    const lastSecond = activeRun.demoBoundaries.at(-1);
    while (activeRun.nextDemoSecond <= Math.min(end, lastSecond - 1)) {
      const second = activeRun.nextDemoSecond++;
      if (second < demoPrepSeconds) {
        if (second % 2 === 1) {
          const count = Math.ceil(activeRun.totalAccounts * (second + 1) / demoPrepSeconds);
          log(activeRun, 'Comptes e2e_ inscrits : ' + count + '/' + activeRun.totalAccounts + '.');
        }
        continue;
      }
      const stage = activeRun.demoBoundaries.findIndex(boundary => second < boundary);
      const at = activeRun.startedAt + second * 1000;
      const stageStartedAt = activeRun.startedAt + (activeRun.demoBoundaries[stage - 1] ?? demoPrepSeconds) * 1000;
      if (at === stageStartedAt) log(activeRun, 'Début du palier ' + (stage + 1) + '.');
      const bytes = demoLines(activeRun, at, stage, stageStartedAt);
      await appendFile(activeRun.trace, bytes);
      if (second % 5 === 0) {
        const cpu = Math.min(0.98, 0.14 + stage * 0.105);
        ingest({ at, vms: { 'app-a': { cpu }, 'app-b': { cpu: cpu * 0.87 }, SFU: { cpu: 0.12 },
          coturn: { cpu: 0.06 }, ops: { cpu: 0.08 } },
        sql: { cpu: Math.min(0.99, cpu * 1.12), memory: 0.34 + cpu * 0.28, connections: 8 + stage * 11 } });
      }
    }
    if (end >= lastSecond) await finish(activeRun, 'terminé', 0);
  }

  function tail() {
    const activeRun = run;
    if (!activeRun?.aggregate || !activeRun.active || activeRun.finishing) return;
    return activeRun.reading ??= readMetrics(activeRun)
      .catch(() => {
        if (!activeRun.readWarning) log(activeRun, 'Lecture de la trace en attente.');
        activeRun.readWarning = true;
      })
      .finally(() => { activeRun.reading = null; });
  }

  async function tick() {
    try {
      host = await sampleHost(capacity);
      const now = Date.now();
      health.prune(now);
      generator.prune(now);
      resources.prune(now);
      if (latestResource?.at < now - hour) latestResource = null;
      if (demo && run?.active && !run.finishing) {
        await stepDemo(run, now);
        await tail();
      }
      if (run?.aggregate && run.active && run.aggregate.stage && ['preparing', 'stage'].includes(run.phase)) {
        const last = run.aggregate.stageRows(now).at(-1);
        run.phase = !last.provisional && last.number === run.config.stages.length ? 'stopping' : 'stage';
      }
      if (run?.aggregate && run.active && !run.finishing && !run.stopAt && !run.exit) {
        const reason = run.aggregate.abortReason(now);
        if (reason) requestStop(run, sustainedPrefix + reason);
      }
      status();
      scanContainer();
      stopContainer(run);
      broadcast('tick', {
        now, host, ...metricsView(now, true), health: health.delta(), generator: generator.delta(), resources: resources.delta(),
      });
    } catch {
      if (run?.active) log(run, 'Mise à jour des métriques impossible.');
    }
  }

  function scheduleTick() {
    if (!tickTask) tickTask = tick().finally(() => { tickTask = null; });
  }

  async function history() {
    const entries = await readdir(dataDir, { withFileTypes: true });
    const ids = entries.filter(entry => entry.isDirectory() && idPattern.test(entry.name)).map(entry => entry.name).sort().reverse();
    const rows = [];
    for (const id of ids) {
      try {
        const summary = JSON.parse(await readFile(join(dataDir, id, 'summary.json'), 'utf8'));
        const { startedAt, endedAt, cause, demo: simulated, verdict, parameters } = summary;
        rows.push({ id, startedAt, endedAt, cause, demo: simulated, verdict, parameters });
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    return rows;
  }

  async function route(req, res) {
    const path = req.url.split('?', 1)[0];
    if (req.method === 'POST' && ['/api/start', '/api/stop', '/api/ingest'].includes(path)) {
      checkPost(req);
      if (path === '/api/ingest') {
        if (!tokenDigest) throw new HttpError(404, 'Ingestion désactivée.');
        const match = /^Bearer ([!-~]{1,256})$/.exec(req.headers.authorization ?? '');
        if (!match || !timingSafeEqual(hash(match[1]), tokenDigest)) throw new HttpError(401, 'Jeton d’ingestion requis.');
        ingest(validateIngest(await readBody(req, 16 * 1024), Date.now()));
        return sendJson(res, 202, { received: true });
      }
      const body = await readBody(req, 8 * 1024);
      if (path === '/api/start') return sendJson(res, 201, await startRun(body));
      if (!hasKeys(body, [])) throw new HttpError(400, 'Un objet JSON vide est attendu.');
      if (!run?.active || run.finishing) throw new HttpError(409, 'Aucun run à arrêter.');
      requestStop(run, 'manuel');
      return sendJson(res, 202, runStatus());
    }

    if (req.method === 'GET') {
      if (path === '/api/state') return sendJson(res, 200, snapshot());
      if (path === '/api/stream') {
        res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' });
        sendEvent(res, 'state', JSON.stringify(snapshot()));
        clients.add(res);
        res.on('close', () => clients.delete(res));
        return;
      }
      if (path === '/api/runs') return sendJson(res, 200, await history());
      const match = /^\/api\/runs\/([^/]+)\/summary$/.exec(path);
      if (match && idPattern.test(match[1])) {
        try {
          const data = await readFile(join(dataDir, match[1], 'summary.json'));
          res.writeHead(200, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
          return res.end(data);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
      const asset = publicFiles.get(path);
      if (asset) {
        const data = await readFile(join(import.meta.dirname, 'public', asset[0]));
        res.writeHead(200, { ...headers, 'Content-Type': asset[1] });
        return res.end(data);
      }
    }
    throw new HttpError(404, 'Ressource introuvable.');
  }

  const server = createServer({ requestTimeout: 15_000 }, (req, res) => {
    route(req, res).catch(error => {
      req.resume();
      if (error.status === 413) res.setHeader('Connection', 'close');
      if (!res.headersSent && !res.destroyed) sendJson(res, error.status ?? 500, { error: error.status ? error.message : 'Erreur interne du panneau.' });
      else res.destroy();
    });
  });
  if (!demo) {
    try { detectOrphan(await findContainer()); }
    catch { /* Un panneau sans Docker reste consultable. */ }
  }
  await new Promise((resolveServer, reject) => {
    server.once('error', reject);
    server.listen(port, bindHost, () => {
      server.off('error', reject);
      resolveServer();
    });
  });
  void sampleHealth();
  scheduleHealth(defaults.healthIntervalSeconds);
  void sampleGenerator();
  intervals.push(setInterval(sampleGenerator, 5000),
    setInterval(tail, 500), setInterval(scheduleTick, 1000));
  if (!demo) intervals.push(setInterval(() => scanContainer(true), 5000));
  return {
    server,
    async close() {
      shutdown.abort();
      clearInterval(healthTimer);
      intervals.forEach(clearInterval);
      for (const client of clients) client.end();
      const closed = new Promise((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
      server.closeAllConnections();
      // Le signal du client Docker n'est pas relayé au conteneur.
      run?.cli?.kill('SIGTERM');
      await closed;
      await tickTask;
      if (demo && run?.active) await finish(run, 'fermeture du panneau', null);
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const panel = await startPanel();
    const { address, family, port } = panel.server.address();
    console.log('Panneau ChatISEN sur http://' + (family === 'IPv6' ? '[' + address + ']' : address) + ':' + port);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
      panel.close().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
      });
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
