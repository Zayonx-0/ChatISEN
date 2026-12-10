import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { pairRoles, rampOptions, readRampConfig } from './rampe-config.mjs';

const BASE_URL = 'https://banc.example.test';
const production = 'https://ia-pple.isen.fedyna.fr';

test('configuration par défaut et normalisation de l’origine HTTPS', () => {
  assert.deepEqual(readRampConfig({ BASE_URL: BASE_URL.toUpperCase() + '/' }), {
    origin: BASE_URL, pairs: 20, msgGapMs: 2000, msgsPerVu: 6,
    abortOnThresholds: true, errorAbort: 0.05, deliveryAbortMs: 5000, restAbortMs: 5000,
    stages: [{ vus: 20, duration: 60 }, { vus: 50, duration: 60 }, { vus: 100, duration: 60 }],
  });
  const limits = readRampConfig({ BASE_URL: BASE_URL + ':8443', PAIRS: '150', MSG_GAP_MS: '250', LOAD_STAGES: '9999:20' });
  assert.equal(limits.origin, BASE_URL + ':8443');
  assert.equal(limits.pairs, 150);
  assert.equal(limits.msgGapMs, 250);
  assert.deepEqual(limits.stages, [{ vus: 9999, duration: 20 }]);
});

test('rejet des paramètres hors plage', () => {
  const invalid = {
    BASE_URL: ['', 'http://banc.example.test', BASE_URL + '/api', BASE_URL + '?x=1', 'https://user@banc.example.test'],
    PAIRS: ['0', '151', '1.5'],
    LOAD_STAGES: ['0:20', '10000:20', '1:19', '1:20,', ''],
    MSG_GAP_MS: ['249', 'NaN'],
    MSGS_PER_VU: ['0', '1.5'],
    ABORT_ON_THRESHOLDS: ['', '-1', '2', '0.5', 'false'],
    ERROR_ABORT: ['-0.01', '1.01', ''],
    DELIVERY_ABORT_MS: ['0', 'Infinity'],
    REST_ABORT_MS: ['-1', 'abc'],
  };
  for (const [name, values] of Object.entries(invalid)) {
    for (const value of values) {
      assert.throws(() => readRampConfig({ BASE_URL, [name]: value }), new RegExp(name), name + '=' + value);
    }
  }
});

test('paliers compatibles avec la synthèse et arrêt réservé aux seuils globaux', () => {
  const config = readRampConfig({ BASE_URL, LOAD_STAGES: '20:20,1234:30', ERROR_ABORT: '0.08', DELIVERY_ABORT_MS: '6000', REST_ABORT_MS: '4000' });
  const { scenarios, thresholds } = rampOptions(config);
  assert.deepEqual(scenarios.palier_2, {
    executor: 'constant-vus', vus: 1234, duration: '30s', startTime: '40s',
    gracefulStop: '20s', tags: { plateau: 'palier_2', vus: '1234', duration_s: '30' },
  });
  const emergency = threshold => [{ threshold, abortOnFail: true, delayAbortEval: '20s' }];
  assert.deepEqual(thresholds.rest_ms, emergency('p(95)<=4000'));
  assert.deepEqual(thresholds.delivery_ms, emergency('p(95)<=6000'));
  for (const metric of ['rest_errors', 'ws_errors', 'delivery_errors']) {
    assert.deepEqual(thresholds[metric], emergency('rate<=0.08'));
    assert.deepEqual(thresholds[metric + '{plateau:palier_2}'], ['rate<0.01']);
  }
  assert.deepEqual(thresholds['rest_ms{plateau:palier_2}'], ['p(95)<500']);
  assert.deepEqual(thresholds['delivery_ms{plateau:palier_2}'], ['p(95)<1000']);

  const withoutAbort = rampOptions(readRampConfig({ BASE_URL, LOAD_STAGES: '20:20,1234:30', ABORT_ON_THRESHOLDS: '0' }));
  assert.deepEqual(withoutAbort.scenarios, scenarios);
  assert.deepEqual(withoutAbort.thresholds, Object.fromEntries(Object.entries(thresholds).filter(([key]) => key.includes('{'))));
});

test('affectation stable des VU aux paires et inversion des rôles', () => {
  assert.deepEqual(pairRoles(1, 0, 20), { pairIndex: 0, senderIndex: 0, receiverIndex: 1 });
  assert.deepEqual(pairRoles(1, 1, 20), { pairIndex: 0, senderIndex: 1, receiverIndex: 0 });
  assert.deepEqual(pairRoles(21, 0, 20), pairRoles(1, 1, 20));
  assert.deepEqual(pairRoles(40, 2, 20), { pairIndex: 19, senderIndex: 1, receiverIndex: 0 });
});

test('simulation bash hors ligne, protections de cible et de sortie', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chatisen-rampe-test-'));
  try {
    for (const name of ['docker', 'curl', 'caffeinate']) {
      writeFileSync(join(dir, name), '#!/bin/sh\nexit 99\n', { mode: 0o700 });
    }
    const dryRun = variables => spawnSync('bash', ['tests/load/rampe-prod.sh', '--dry-run'], {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      encoding: 'utf8', env: { PATH: dir + delimiter + process.env.PATH, ...variables },
    });

    const refusedProd = dryRun({ BASE_URL: production.toUpperCase() + ':443/', CHARGE_AUTORISEE_AUTRE_CIBLE: '1' });
    assert.equal(refusedProd.status, 1);
    assert.match(refusedProd.stderr, /CONFIRMATION=oui-casser-la-prod/);
    const refusedOther = dryRun({ BASE_URL: production + '.example.test', CONFIRMATION: 'oui-casser-la-prod' });
    assert.equal(refusedOther.status, 1);
    assert.match(refusedOther.stderr, /CHARGE_AUTORISEE_AUTRE_CIBLE=1/);
    const invalid = dryRun({ BASE_URL, CHARGE_AUTORISEE_AUTRE_CIBLE: '1', PAIRS: '151' });
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /PAIRS/);
    const refusedDir = dryRun({ BASE_URL, CHARGE_AUTORISEE_AUTRE_CIBLE: '1', RUN_DIR: 'tests/load' });
    assert.equal(refusedDir.status, 1);
    assert.match(refusedDir.stderr, /hors du dépôt/);

    const allowed = dryRun({ BASE_URL, CHARGE_AUTORISEE_AUTRE_CIBLE: '1', PAIRS: '4', ABORT_ON_THRESHOLDS: '0',
      K6_IMAGE: 'grafana/k6:1.0.0', RUN_DIR: dir });
    assert.equal(allowed.status, 0, allowed.stderr);
    assert.match(allowed.stdout, /docker run --rm --name chatisen-rampe --ulimit nofile=1048576:1048576/);
    assert.match(allowed.stdout, /-e PAIRS=4/);
    assert.match(allowed.stdout, /-e ABORT_ON_THRESHOLDS=0/);
    assert.match(allowed.stdout, /grafana\/k6:1\.0\.0 run --out json=\/out\/k6\.jsonl/);
    assert.match(allowed.stdout, /\/scripts\/rampe\.js/);
    const allowedProd = dryRun({ BASE_URL: production, CONFIRMATION: 'oui-casser-la-prod' });
    assert.equal(allowedProd.status, 0, allowedProd.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
