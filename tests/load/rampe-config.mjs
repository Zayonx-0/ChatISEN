// Limite de time.Duration dans k6, exprimée en millisecondes entières.
const maxTimerMs = 9_223_372_036_854;

function numberInRange(env, name, fallback, min, max, integer = false) {
  const raw = env[name] ?? fallback;
  const value = Number(raw);
  if (String(raw).trim() === '' || !Number.isFinite(value) || value < min || value > max ||
      (integer && !Number.isSafeInteger(value))) {
    throw new Error(name + ' hors plage.');
  }
  return value;
}

export function readRampConfig(env) {
  const origin = (env.BASE_URL || '').replace(/\/$/, '').toLowerCase();
  if (!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/.test(origin)) {
    throw new Error('BASE_URL doit être une origine HTTPS, sans chemin.');
  }

  const stages = (env.LOAD_STAGES ?? '20:60,50:60,100:60').split(',').map(item => {
    if (!/^[1-9]\d{0,3}:[1-9]\d{1,3}$/.test(item) || Number(item.split(':')[1]) < 20) {
      throw new Error('LOAD_STAGES attend des couples VU:secondes, avec au moins 20 s par palier.');
    }
    const [vus, duration] = item.split(':').map(Number);
    return { vus, duration };
  });

  return {
    origin, stages,
    abortOnThresholds: numberInRange(env, 'ABORT_ON_THRESHOLDS', 1, 0, 1, true) === 1,
    errorAbort: numberInRange(env, 'ERROR_ABORT', 0.05, 0, 1),
    pairs: numberInRange(env, 'PAIRS', 20, 1, 150, true),
    msgGapMs: numberInRange(env, 'MSG_GAP_MS', 2000, 250, maxTimerMs, true),
    msgsPerVu: numberInRange(env, 'MSGS_PER_VU', 6, 1, Number.MAX_SAFE_INTEGER, true),
    deliveryAbortMs: numberInRange(env, 'DELIVERY_ABORT_MS', 5000, Number.MIN_VALUE, Infinity),
    restAbortMs: numberInRange(env, 'REST_ABORT_MS', 5000, Number.MIN_VALUE, maxTimerMs - 1000),
  };
}

export function readVerdictThresholds(env) {
  return {
    restMs: numberInRange(env, 'VERDICT_REST_MS', 500, Number.MIN_VALUE, Number.MAX_SAFE_INTEGER),
    deliveryMs: numberInRange(env, 'VERDICT_DELIVERY_MS', 1000, Number.MIN_VALUE, Number.MAX_SAFE_INTEGER),
    errorPct: numberInRange(env, 'VERDICT_ERROR_PCT', 1, 0, 100),
  };
}

export function rampOptions(config, verdict = readVerdictThresholds({})) {
  const gap = 20;
  let start = 0;
  const scenarios = {};
  const thresholds = {};
  const errorMetrics = ['rest_errors', 'ws_errors', 'delivery_errors'];
  for (const [index, { vus, duration }] of config.stages.entries()) {
    const name = 'palier_' + (index + 1);
    scenarios[name] = {
      executor: 'constant-vus', vus, duration: duration + 's', startTime: start + 's',
      gracefulStop: gap + 's', tags: { plateau: name, vus: String(vus), duration_s: String(duration) },
    };
    start += duration + gap;
    thresholds['rest_ms{plateau:' + name + '}'] = ['p(95)<' + verdict.restMs];
    thresholds['delivery_ms{plateau:' + name + '}'] = ['p(95)<' + verdict.deliveryMs];
    for (const metric of errorMetrics) {
      thresholds[metric + '{plateau:' + name + '}'] = ['rate<' + verdict.errorPct / 100];
    }
  }

  if (config.abortOnThresholds) {
    const emergency = threshold => [{ threshold, abortOnFail: true, delayAbortEval: '20s' }];
    thresholds.rest_ms = emergency('p(95)<=' + config.restAbortMs);
    thresholds.delivery_ms = emergency('p(95)<=' + config.deliveryAbortMs);
    for (const metric of errorMetrics) thresholds[metric] = emergency('rate<=' + config.errorAbort);
  }
  return { scenarios, thresholds };
}

export function pairRoles(vu, iteration, pairs) {
  const position = vu - 1;
  const pairIndex = position % pairs;
  // Décale les rôles initiaux des VU qui partagent la même paire.
  const senderIndex = (Math.floor(position / pairs) + iteration) % 2;
  return { pairIndex, senderIndex, receiverIndex: 1 - senderIndex };
}
