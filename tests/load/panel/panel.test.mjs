import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { rampOptions, readRampConfig, readVerdictThresholds } from '../rampe-config.mjs';
import {
  createAggregate, createJsonlReader, createLineReader, defaultAbortSettings, mostLoadedResource, percentile, stageVerdict, summarizeStages,
} from './aggregate.mjs';
import { production, startPanel, validateIngest, validateStart } from './server.mjs';

const validStart = { pairs: 5, stages: '25:20,50:30', msgGapMs: 2000, msgsPerVu: 6, confirmation: 'oui-casser-la-prod' };
const gib = 1024 ** 3;
const capacity = { cores: 4, totalMemoryBytes: 8.5 * gib, availableMemoryBytes: 0, loadAverage: [4, 4, 4] };
const customSettings = {
  cpus: 0.5, memoryGb: 1, image: 'grafana/k6:1.6.0',
  errorAbortPct: 7.5, deliveryAbortMs: 3456.7, restAbortMs: 2345.6,
  warmupSeconds: 0, abortWindowSeconds: 5, abortMinSamples: 10,
  verdictRestMs: 30, verdictDeliveryMs: 80, verdictErrorPct: 2.5,
  healthFailures: 4, healthIntervalSeconds: 1,
};
const gcpSample = {
  vms: { 'app-a': { cpu: 0.9 }, SFU: { cpu: 0.15 } },
  sql: { cpu: 0.75, memory: 0.95, connections: 24 },
};
const immediateVerdict = { ...defaultAbortSettings, warmupSeconds: 0, abortMinSamples: 1 };

test('percentiles interpolés et seuils stricts', () => {
  assert.equal(percentile([], 0.95), null);
  assert.equal(percentile([100, 0, 50], 0.5), 50);
  assert.equal(percentile([100, 0, 50], 0.95), 95);
  const initial = { restP95: 499, deliveryP95: 999, restErrors: 0.009, wsErrors: 0.009, deliveryErrors: 0 };
  assert.deepEqual(stageVerdict(initial), { verdict: 'tenu', causes: [] });
  assert.equal(stageVerdict({ ...initial, wsErrors: null }).verdict, 'non mesuré');
  assert.deepEqual(stageVerdict({ restP95: 500, deliveryP95: 1000, restErrors: 0.01, wsErrors: 0.01, deliveryErrors: 0.01 }), {
    verdict: 'franchi',
    causes: ['REST p95 ≥ 500 ms', 'Livraison p95 ≥ 1\u202f000 ms', 'Erreurs REST ≥ 1 %', 'Erreurs WSS ≥ 1 %', 'Erreurs de livraison ≥ 1 %'],
  });
});

test('seaux d’une seconde, fenêtre de cinq secondes, VU et retard de lecture', () => {
  const aggregate = createAggregate([{ vus: 25, duration: 20 }], 1000);
  const add = (at, metric, value) => aggregate.add({ at, metric, value });
  add(1199, 'vus', 10);
  add(1299, 'vus', 25);
  add(1249, 'vus', 20);
  add(1800, 'http_reqs', 2);
  add(1859, 'http_reqs', 5);
  add(1999, 'rate_limited_total', 3);
  add(1700, 'rest_ms', 100);
  add(2100, 'rest_ms', 200);
  add(2500, 'delivery_ms', 400);
  add(2700, 'delivery_errors', 1);
  add(2800, 'delivery_errors', 0);
  const rows = aggregate.chartDelta(6000);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0], {
    at: 1000, vus: 25, requests: 7, delivered: 0, restP50: 100, restP95: 100,
    deliveryP50: null, deliveryP95: null, restErrors: null, wsErrors: null, deliveryErrors: null, limited: 3,
  });
  assert.equal(rows[1].delivered, 1);
  assert.equal(rows[1].deliveryErrors, 0.5);
  assert.equal(rows[4].restP50, 150);
  assert.equal(rows[4].restP95, 195);
  assert.equal(rows[5].restP95, 200);
  assert.equal(rows[5].deliveryP95, 400);
  add(5500, 'rest_ms', 500);
  assert.equal(aggregate.chartDelta(7000)[0].at, 5000);
  assert.equal(aggregate.chartRows(7000).at(-1).restP95, 500);
  const recent = aggregate.chartRows(700_000);
  assert.equal(recent.length, 600);
  assert.equal(recent[0].restP95, null);
  assert.equal(recent.at(-1).vus, 25);
});

test('verdict par palier et pic de ressource dans la synthèse', () => {
  const aggregate = createAggregate([{ vus: 25, duration: 20 }, { vus: 50, duration: 30 }], 1000, undefined, immediateVerdict);
  for (const [at, stage, vus, duration, rest, delivery, error] of [
    [2000, 1, 25, 20, 350, 800, 0], [42_000, 2, 50, 30, 600, 1000, 1],
  ]) {
    for (const [metric, value] of Object.entries({
      rest_ms: rest, delivery_ms: delivery, ws_ms: 10, rest_errors: 0, ws_errors: 0, delivery_errors: error, rate_limited_total: 4,
    })) {
      aggregate.add({ at, metric, value, stage, vus, duration });
    }
  }
  const live = aggregate.stageRows(42_000);
  assert.equal(live[0].provisional, false);
  assert.equal(live[1].provisional, true);
  assert.equal(live[1].wsP95, 10);
  assert.equal(live[1].limited, 4);
  const rows = aggregate.stageRows(50_000, true);
  assert.deepEqual(rows.map(row => row.verdict), ['tenu', 'franchi']);
  const resource = mostLoadedResource([{ at: 2000, ...gcpSample }]);
  assert.deepEqual(resource, { name: 'Cloud SQL', metric: 'Mémoire', value: 0.95, at: 2000 });
  assert.deepEqual(summarizeStages(live, resource), { lastHeld: 1, firstCrossed: null, resource });
  assert.deepEqual(summarizeStages(rows, resource), { lastHeld: 1, firstCrossed: 2, resource });
});

test('seuils personnalisés cohérents entre l’agrégat et k6', () => {
  const thresholds = { restMs: 700, deliveryMs: 1200, errorPct: 25 };
  const stages = [{ vus: 25, duration: 20 }];
  const aggregate = createAggregate(stages, 1000, thresholds, immediateVerdict);
  const add = (metric, value) => aggregate.add({ at: 2000, metric, value, stage: 1, ...stages[0] });
  add('rest_ms', 600);
  add('delivery_ms', 1100);
  for (const metric of ['rest_errors', 'ws_errors', 'delivery_errors']) {
    for (let i = 0; i < 3; i++) add(metric, 0);
  }
  assert.equal(aggregate.stageRows(2000, true)[0].verdict, 'tenu');
  add('ws_errors', 1);
  const [row] = aggregate.stageRows(2000, true);
  assert.equal(row.verdict, 'franchi');
  assert.deepEqual(row.causes, ['Erreurs WSS ≥ 25 %']);

  const config = readRampConfig({ BASE_URL: production, LOAD_STAGES: '25:20', ERROR_ABORT: '0.075' });
  const verdict = readVerdictThresholds({ VERDICT_REST_MS: '700', VERDICT_DELIVERY_MS: '1200', VERDICT_ERROR_PCT: '25' });
  const options = rampOptions(config, verdict);
  assert.deepEqual(options.thresholds['rest_ms{plateau:palier_1}'], ['p(95)<700']);
  assert.deepEqual(options.thresholds['delivery_ms{plateau:palier_1}'], ['p(95)<1200']);
  assert.deepEqual(options.thresholds['ws_errors{plateau:palier_1}'], ['rate<0.25']);
  assert.equal(options.thresholds.ws_errors[0].threshold, 'rate<=0.075');
});

const stageStart = 201_375;
const abortStages = [{ vus: 100, duration: 60 }, { vus: 200, duration: 60 }];

function addSamples(aggregate, offset, metrics, count, stage = 1) {
  const stageStartedAt = stageStart + (stage - 1) * 80_000;
  for (const [metric, value] of Object.entries(metrics)) {
    for (let i = 0; i < count; i++) {
      aggregate.add({ at: stageStartedAt + offset, metric, value, stage, stageStartedAt, ...abortStages[stage - 1] });
    }
  }
}

test('pic d’échauffement conservé dans les courbes et exclu de l’arrêt et du verdict', () => {
  const aggregate = createAggregate(abortStages, 1000);
  const healthy = { rest_ms: 100, delivery_ms: 200, rest_errors: 0, ws_errors: 0, delivery_errors: 0 };
  addSamples(aggregate, 8000, { rest_ms: 6200, delivery_ms: 6200, rest_errors: 1, ws_errors: 1, delivery_errors: 1 }, 240);
  addSamples(aggregate, 10_000, healthy, 100);
  assert.equal(aggregate.abortReason(stageStart + 25_000), null);
  const cold = aggregate.chartRows(stageStart + 8000).at(-1);
  assert.equal(cold.deliveryP95, 6200);
  assert.equal(cold.deliveryErrors, 1);
  const [row] = aggregate.stageRows(stageStart + 25_000, true);
  assert.equal(row.from, stageStart);
  assert.equal(row.warmupSeconds, 10);
  assert.equal(row.deliveryP95, 200);
  assert.equal(row.restP95, 100);
  assert.equal(row.deliveryErrors, 0);
  assert.equal(row.verdict, 'tenu');
});

test('arrêt après une fenêtre complète dans le palier courant et expiration des anciens points', () => {
  const aggregate = createAggregate(abortStages, 1000);
  for (let second = 10; second < 25; second++) addSamples(aggregate, second * 1000, { delivery_ms: 6200 }, 16);
  assert.equal(aggregate.abortReason(stageStart + 24_999), null);
  assert.equal(aggregate.abortReason(stageStart + 25_000), 'p95 livraison 6\u202f200 ms > 5\u202f000 ms sur 15 s (240 échantillons)');
  assert.equal(aggregate.abortReason(stageStart + 40_000), null);

  addSamples(aggregate, 12_000, { rest_ms: 5500 }, 100, 2);
  addSamples(aggregate, 59_000, { rest_ms: 6900 }, 100);
  assert.equal(aggregate.abortReason(stageStart + 104_000), null);
  assert.match(aggregate.abortReason(stageStart + 105_000), /^p95 REST 5\u202f500 ms/);
});

test('effectif propre à chaque métrique et seuil d’arrêt strict', () => {
  const settings = { warmupSeconds: 0, abortWindowSeconds: 5, abortMinSamples: 10, errorAbortPct: 10 };
  for (const [metric, label] of [['rest_errors', 'REST'], ['ws_errors', 'WSS'], ['delivery_errors', 'de livraison']]) {
    const aggregate = createAggregate(abortStages, 1000, undefined, settings);
    addSamples(aggregate, 1000, { delivery_ms: 5000 }, 100);
    addSamples(aggregate, 1000, { [metric]: 1, rest_ms: 6100 }, 1);
    addSamples(aggregate, 2000, { [metric]: 0 }, 8);
    assert.equal(aggregate.abortReason(stageStart + 5000), null);
    addSamples(aggregate, 3000, { [metric]: 0 }, 1);
    assert.equal(aggregate.abortReason(stageStart + 5000), null);
    addSamples(aggregate, 4000, { [metric]: 1 }, 1);
    assert.ok(aggregate.abortReason(stageStart + 5000).startsWith('taux d’erreurs ' + label + ' '));
  }
});

test('p95 de la fenêtre calculé avec interpolation au voisinage du seuil', () => {
  const aggregate = createAggregate(abortStages, 1000, undefined,
    { warmupSeconds: 0, abortWindowSeconds: 5, abortMinSamples: 10, deliveryAbortMs: 111 });
  addSamples(aggregate, 1000, { delivery_ms: 100 }, 18);
  addSamples(aggregate, 1000, { delivery_ms: 140 }, 1);
  assert.equal(aggregate.abortReason(stageStart + 5000), null);
  addSamples(aggregate, 2000, { delivery_ms: 110 }, 1);
  assert.match(aggregate.abortReason(stageStart + 5000), /^p95 livraison 111,5 ms > /);
});

test('verdict indéterminé lorsque les échantillons hors échauffement sont insuffisants', () => {
  const aggregate = createAggregate(abortStages, 1000);
  const degraded = { rest_ms: 600, delivery_ms: 1200, rest_errors: 1, ws_errors: 0, delivery_errors: 0 };
  addSamples(aggregate, 9999, degraded, 240);
  addSamples(aggregate, 10_000, degraded, 99);
  addSamples(aggregate, 11_000, { rest_ms: 100, delivery_ms: 200, rest_errors: 0, delivery_errors: 0 }, 1);
  const rows = aggregate.stageRows(stageStart + 12_000, true);
  assert.equal(rows[0].verdict, 'indéterminé');
  assert.equal(summarizeStages(rows).firstCrossed, null);
  addSamples(aggregate, 12_000, { ws_errors: 0 }, 1);
  assert.equal(summarizeStages(aggregate.stageRows(stageStart + 12_000, true)).firstCrossed, 1);
});

test('JSONL incrémental, UTF-8 partagé, type Metric et dernière ligne sans séparateur', () => {
  const points = [];
  const reader = createJsonlReader(point => points.push(point));
  const at = Date.parse('2026-12-03T10:00:00.123Z');
  const data = { value: 12, time: '2026-12-03T10:00:00.123456789Z',
    tags: { plateau: 'palier_1', vus: '25', duration_s: '20', plateau_start_ms: String(at - 123), operation: 'réponse' } };
  const output = Buffer.from([
    JSON.stringify({ type: 'Metric', metric: 'rest_ms' }),
    '{',
    JSON.stringify({ type: 'Point', metric: 'rest_ms', data }),
    JSON.stringify({ type: 'Point', metric: 'rest_errors', data }),
    JSON.stringify({ type: 'Point', metric: 'delivery_ms', data }),
  ].join('\r\n'));
  for (let index = 0; index < output.length; index += 3) reader.push(output.subarray(index, index + 3));
  assert.equal(points.length, 1);
  reader.end();
  assert.deepEqual(points, ['rest_ms', 'delivery_ms'].map(metric =>
    ({ at, metric, value: 12, stage: 1, vus: 25, duration: 20, stageStartedAt: at - 123 })));

  const lines = [];
  const log = createLineReader(line => lines.push(line));
  const bytes = Buffer.from('préparation\n');
  log.push(bytes.subarray(0, 3));
  log.push(bytes.subarray(3));
  log.push(Buffer.alloc(20_000, 'x'));
  log.push(Buffer.from('fin\njuste\n'));
  log.end();
  assert.deepEqual(lines, ['préparation', 'juste']);
});

test('validation du lancement avec readRampConfig et confirmation obligatoire', () => {
  const validate = body => validateStart(body, production, readRampConfig, capacity);
  assert.deepEqual(validate(validStart).stages, [{ vus: 25, duration: 20 }, { vus: 50, duration: 30 }]);
  assert.throws(() => validate({ ...validStart, confirmation: undefined }), { status: 400 });
  const { confirmation, ...withoutConfirmation } = validStart;
  assert.throws(() => validate(withoutConfirmation), /oui-casser-la-prod/);
  assert.throws(() => validate({ ...validStart, pairs: 4 }), /PAIRS/);
  assert.throws(() => validate({ ...validStart, pairs: 151 }), /PAIRS/);
  assert.throws(() => validate({ ...validStart, stages: '25:19' }), /LOAD_STAGES/);
  assert.throws(() => validate({ ...validStart, msgGapMs: 249 }), /MSG_GAP_MS/);
  assert.throws(() => validate({ ...validStart, msgsPerVu: 0 }), /MSGS_PER_VU/);
  assert.throws(() => validate({ ...validStart, pairs: '5' }), { status: 400 });
  assert.throws(() => validateStart(withoutConfirmation, 'https://exemple.invalid', readRampConfig, capacity), /oui-casser-la-prod/);
  assert.equal(validateStart({ ...withoutConfirmation, confirmation }, 'https://exemple.invalid', readRampConfig, capacity).pairs, 5);
  assert.throws(() => validate({ ...validStart, stages: Array(65).fill('1:20').join(',') }), /64 paliers/);
  assert.throws(() => validate({ ...validStart, watchdog: false }), /Paramètre de rampe inconnu/);
});

test('validation des ressources, des seuils et du coupe-circuit', () => {
  const validate = overrides => validateStart({ ...validStart, ...customSettings, ...overrides }, production, readRampConfig, capacity);
  const config = validate();
  assert.equal(config.abortOnThresholds, false);
  assert.equal(config.cpus, 0.5);
  assert.equal(config.memoryGb, 1);
  assert.equal(config.image, customSettings.image);
  assert.equal(config.errorAbort, 0.075);
  assert.equal(config.errorAbortPct, 7.5);
  assert.equal(config.deliveryAbortMs, 3456.7);
  assert.equal(config.restAbortMs, 2345.6);
  assert.equal(config.warmupSeconds, 0);
  assert.equal(config.abortWindowSeconds, 5);
  assert.equal(config.abortMinSamples, 10);
  assert.deepEqual(config.verdictThresholds, { restMs: 30, deliveryMs: 80, errorPct: 2.5 });
  assert.equal(config.healthFailures, 4);
  assert.equal(config.healthIntervalSeconds, 1);
  // La capacité estimée est épuisée. Les plafonds physiques restent autorisés.
  const atLimits = validate({ cpus: 4, memoryGb: 8, healthFailures: 30, healthIntervalSeconds: 30, errorAbortPct: 0,
    verdictErrorPct: 100, warmupSeconds: 120, abortWindowSeconds: 120, abortMinSamples: 10_000 });
  assert.equal(atLimits.cpus, 4);
  assert.equal(atLimits.memoryGb, 8);
  assert.equal(atLimits.healthFailures, 30);
  assert.equal(atLimits.healthIntervalSeconds, 30);
  assert.equal(atLimits.errorAbort, 0);
  assert.equal(atLimits.verdictThresholds.errorPct, 100);
  assert.equal(atLimits.warmupSeconds, 120);
  assert.equal(atLimits.abortWindowSeconds, 120);
  assert.equal(atLimits.abortMinSamples, 10_000);
  assert.throws(() => validate({ cpus: 4.5 }), { status: 400, message: /4 cœurs/ });
  assert.throws(() => validate({ memoryGb: 9 }), { status: 400, message: /plafond.*8 Go/ });
  for (const [field, values, message] of [
    ['cpus', [0, 0.25, 1.6, '0.5', null, Infinity], /pas de 0,5/],
    ['memoryGb', [0, 1.5, '2', null], /entier d’au moins 1 Go/],
    ['errorAbortPct', [-1, 100.1, '5', null], /ERROR_ABORT/],
    ['deliveryAbortMs', [0, -1, Infinity, '5000', null], /DELIVERY_ABORT_MS/],
    ['restAbortMs', [0, -1, 9_223_372_035_855, '5000', null], /REST_ABORT_MS/],
    ['warmupSeconds', [-1, 121, 0.5, '10', null], /échauffement/],
    ['abortWindowSeconds', [4, 121, 5.5, '15', null], /fenêtre d’arrêt/],
    ['abortMinSamples', [9, 10_001, 10.5, '100', null], /minimum d’échantillons/],
    ['verdictRestMs', [0, -1, Infinity, '500', null], /verdict REST/],
    ['verdictDeliveryMs', [0, -1, Infinity, '1000', null], /verdict livraison/],
    ['verdictErrorPct', [-1, 101, '1', null], /verdict d’erreurs/],
    ['healthFailures', [0, 31, 1.5, '3', null], /échecs consécutifs/],
    ['healthIntervalSeconds', [0, 31, 1.5, '2', null], /intervalle de sonde/],
  ]) {
    for (const value of values) assert.throws(() => validate({ [field]: value }), { status: 400, message });
  }
});

test('image k6 officielle avec étiquette ou condensat SHA-256 facultatif', () => {
  const validate = image => validateStart({ ...validStart, image }, production, readRampConfig, capacity);
  for (const image of ['grafana/k6', 'grafana/k6:Tag_1.2-rc', 'grafana/k6:' + 'b'.repeat(64), 'grafana/k6@sha256:' + 'ab'.repeat(32)]) {
    assert.equal(validate(image).image, image);
  }
  for (const image of ['', null, 123, '-grafana/k6', 'ghcr.io/grafana/k6', 'grafana/k6:', 'grafana/k6:latest\n',
    'grafana/k6:tag;echo', 'grafana/k6:' + 'b'.repeat(65), 'grafana/k6@sha256:' + 'a'.repeat(63), 'grafana/k6@sha256:' + 'A'.repeat(64)]) {
    assert.throws(() => validate(image), { status: 400, message: /L’image k6/ });
  }
});

test('ingestion GCP avec types stricts et horodatage borné', () => {
  const now = Date.parse('2026-12-03T10:01:00Z');
  const at = now - 60_000;
  assert.deepEqual(validateIngest({ at: '2026-12-03T10:00:00Z', ...gcpSample }, now), { at, ...gcpSample });
  assert.throws(() => validateIngest({ at: at - 3_600_000, ...gcpSample }, now), { status: 400 });
  assert.throws(() => validateIngest({ at, ...gcpSample, sql: { ...gcpSample.sql, memory: '0.95' } }, now), { status: 400 });
  assert.throws(() => validateIngest({ at, ...gcpSample, sql: { ...gcpSample.sql, connections: 1.5 } }, now), { status: 400 });
  assert.throws(() => validateIngest({ at, ...gcpSample, vms: { 'app-a': { cpu: 1.1 } } }, now), { status: 400 });
});

async function* events(stream) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    for (let end = buffer.indexOf('\n\n'); end !== -1; end = buffer.indexOf('\n\n')) {
      const [event, data] = buffer.slice(0, end).split('\n');
      buffer = buffer.slice(end + 2);
      yield { name: event.slice(7), data: JSON.parse(data.slice(6)) };
    }
  }
}

async function until(stream, name, predicate = () => true) {
  while (true) {
    const { done, value } = await stream.next();
    assert.equal(done, false, 'Le flux SSE s’est fermé avant ' + name);
    if (value.name === name && predicate(value.data)) return value.data;
  }
}

test('DEMO en boucle locale, SSE, contrôles POST, ingestion et historique', { timeout: 20_000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'chatisen-panel-test-'));
  let panel;
  t.after(async () => {
    await panel?.close();
    await rm(dir, { recursive: true, force: true });
  });
  const tokenFile = join(dir, 'token');
  const token = 'jeton-local-pour-les-tests';
  await writeFile(tokenFile, token, { mode: 0o600 });
  const dataDir = join(dir, 'runs');
  panel = await startPanel({
    DEMO: '1', PANEL_HOST: '127.0.0.1', PANEL_PORT: '0', DATA_DIR: dataDir, INGEST_TOKEN_FILE: tokenFile,
    K6_CPUS: '1.5', K6_MEMORY: '2048m', K6_IMAGE: 'grafana/k6:par-defaut',
  });
  const origin = 'http://127.0.0.1:' + panel.server.address().port;
  const get = path => fetch(origin + path);
  const post = (path, body, extra = {}) => fetch(origin + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Panel': '1', Origin: origin, ...extra },
    body: JSON.stringify(body),
  });

  const page = await get('/');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(await page.text(), /<canvas/);
  assert.equal((await get('/server.mjs')).status, 404);

  const state = await (await get('/api/state')).json();
  assert.equal(state.demo, true);
  assert.equal(state.run, null);
  assert.equal(state.latest.health.code, 200);
  assert.equal(state.host.cores, cpus().length);
  assert.equal(state.host.totalMemoryBytes, totalmem());
  assert.ok(state.host.availableMemoryBytes >= 0 && state.host.availableMemoryBytes <= state.host.totalMemoryBytes);
  assert.equal(state.host.loadAverage.length, 3);
  assert.ok(state.host.loadAverage.every(value => Number.isFinite(value) && value >= 0));
  assert.equal(state.defaults.cpus, 1.5);
  assert.equal(state.defaults.memoryGb, 2);
  assert.equal(state.defaults.image, 'grafana/k6:par-defaut');
  assert.equal(state.defaults.errorAbortPct, 5);
  for (const [key, value] of Object.entries(defaultAbortSettings)) assert.equal(state.defaults[key], value);
  assert.equal(state.defaults.verdictErrorPct, 1);
  assert.equal(state.defaults.healthFailures, 3);
  assert.equal(state.defaults.healthIntervalSeconds, 2);
  assert.equal((await post('/api/start', validStart, { 'X-Panel': '' })).status, 403);
  const missingHeader = await fetch(origin + '/api/start', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(validStart),
  });
  assert.equal(missingHeader.status, 403);
  assert.equal((await post('/api/start', validStart, { Origin: 'http://127.0.0.1:12345' })).status, 403);
  assert.equal((await post('/api/start', validStart, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post('/api/start', { ...validStart, stages: 'x'.repeat(8192) })).status, 413);
  assert.equal((await post('/api/start', { ...validStart, confirmation: '' })).status, 400);
  assert.equal((await post('/api/start', { ...validStart, pairs: 151 })).status, 400);
  const excess = await post('/api/start', { ...validStart, cpus: state.host.cores + 0.5 });
  assert.equal(excess.status, 400);
  assert.match((await excess.json()).error, /cœurs de l’hôte/);

  const sample = { at: Date.now(), ...gcpSample };
  assert.equal((await post('/api/ingest', sample)).status, 401);
  assert.equal((await post('/api/ingest', sample, { Authorization: 'Bearer différent' })).status, 401);
  assert.equal((await post('/api/ingest', { extra: 'x'.repeat(16_384) }, { Authorization: 'Bearer ' + token })).status, 413);
  assert.equal((await post('/api/ingest', sample, { Authorization: 'Bearer ' + token })).status, 202);

  const feed = await fetch(origin + '/api/stream', { signal: AbortSignal.timeout(16_000) });
  assert.match(feed.headers.get('content-type'), /text\/event-stream/);
  const stream = events(feed.body);
  try {
    assert.equal((await until(stream, 'state')).latest.resources.sql.memory, 0.95);
    const started = await post('/api/start', { ...validStart, ...customSettings });
    assert.equal(started.status, 201);
    const { id, parameters } = await started.json();
    assert.match(id, /^\d{4}-\d{2}-\d{2}T/);
    const preparing = await until(stream, 'status', value => value?.id === id);
    assert.equal(preparing.phase, 'preparing');
    assert.equal(preparing.totalAccounts, 10);
    assert.deepEqual(preparing.parameters, parameters);
    assert.equal((await post('/api/start', { ...validStart, ...customSettings })).status, 409);
    const tick = await until(stream, 'tick', value => value.id === id);
    assert.ok(tick.metrics.length >= 1);
    const log = await until(stream, 'log', value => value.id === id);
    assert.match(log.text, /^Comptes e2e_/);
    const measured = await until(stream, 'tick', value => value.id === id && value.stages[0]?.deliveryP95 != null);
    assert.equal(measured.stages[0].verdict, 'franchi');
    assert.deepEqual(measured.stages[0].causes, ['REST p95 ≥ 30 ms', 'Livraison p95 ≥ 80 ms']);
    const active = await (await get('/api/state')).json();
    assert.deepEqual(active.run.parameters, parameters);
    assert.ok(active.health.filter(sample => sample.at >= active.run.startedAt).length >= 5);
    assert.equal((await post('/api/stop', {})).status, 202);
    await until(stream, 'status', value => value?.phase === 'finished');

    const runs = await (await get('/api/runs')).json();
    assert.deepEqual(runs.map(run => run.id), [id]);
    assert.deepEqual(runs[0].parameters, parameters);
    const summary = await (await get('/api/runs/' + id + '/summary')).json();
    assert.equal(summary.cause, 'manuel');
    assert.equal(summary.parameters.pairs, 5);
    assert.deepEqual(summary.parameters, parameters);
    assert.deepEqual(summary.parameters.verdictThresholds, { restMs: 30, deliveryMs: 80, errorPct: 2.5 });
    assert.equal(summary.stages[0].verdict, 'franchi');
    assert.ok(summary.stopAt >= summary.startedAt && summary.stopAt <= summary.endedAt);
    assert.equal((await get('/api/runs/%2e%2e%2fpanel/summary')).status, 404);
    assert.equal((await stat(join(dataDir, id))).mode & 0o777, 0o700);
    assert.match(await readFile(join(dataDir, id, 'fenetre.txt'), 'utf8'), /arret_utc=/);
    assert.match(gunzipSync(await readFile(join(dataDir, id, 'k6.jsonl.gz'))).toString('utf8'), /"plateau":"palier_1"/);
    await assert.rejects(stat(join(dataDir, id, 'k6.jsonl')), { code: 'ENOENT' });
  } finally {
    await stream.return();
  }
});
