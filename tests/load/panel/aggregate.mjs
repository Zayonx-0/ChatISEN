const trends = ['rest_ms', 'ws_ms', 'delivery_ms'];
const rates = ['rest_errors', 'ws_errors', 'delivery_errors'];
const metrics = new Set([...trends, ...rates, 'rate_limited_total', 'http_reqs', 'vus']);
export const seriesSeconds = 600;
export const defaultVerdictThresholds = Object.freeze({ restMs: 500, deliveryMs: 1000, errorPct: 1 });
export const defaultAbortSettings = Object.freeze({ warmupSeconds: 10, abortWindowSeconds: 15, abortMinSamples: 100 });
const windowSeconds = 5;
const secondSampleCap = 1024;
const stageSampleCap = 8192;
const maxLine = 16_384;

export function percentile(values, fraction) {
  if (!values.length) return null;
  return quantile([...values].sort((a, b) => a - b), fraction);
}

function quantile(sorted, fraction) {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  return sorted[lower] + (sorted[Math.ceil(position)] - sorted[lower]) * (position - lower);
}

// Décode les octets UTF-8 d'un flux et borne la taille d'une ligne, même sans saut de ligne.
export function createLineReader(onLine) {
  const decoder = new TextDecoder();
  let partial = '';
  let discard = false;

  function append(text) {
    let start = 0;
    for (let end = text.indexOf('\n'); end !== -1; end = text.indexOf('\n', start)) {
      if (!discard && partial.length + end - start <= maxLine) {
        onLine((partial + text.slice(start, end)).replace(/\r$/, ''));
      }
      partial = '';
      discard = false;
      start = end + 1;
    }
    if (!discard && partial.length + text.length - start <= maxLine) {
      partial += text.slice(start);
    } else {
      partial = '';
      discard = true;
    }
  }

  return {
    push: bytes => append(decoder.decode(bytes, { stream: true })),
    end() {
      append(decoder.decode());
      if (partial) onLine(partial.replace(/\r$/, ''));
      partial = '';
      discard = false;
    },
  };
}

export function createJsonlReader(onPoint) {
  return createLineReader(line => {
    let record;
    try { record = JSON.parse(line); } catch { return; }
    if (record?.type !== 'Point' || !metrics.has(record.metric)) return;
    const { value, time, tags } = record.data ?? {};
    const at = typeof time === 'string' ? Date.parse(time) : NaN;
    if (!Number.isFinite(at) || !Number.isFinite(value) || value < 0 ||
        (rates.includes(record.metric) && value !== 0 && value !== 1)) return;
    const stage = /^palier_([1-9]\d{0,3})$/.exec(tags?.plateau);
    const stageStartedAt = Number(tags?.plateau_start_ms);
    onPoint({ at, metric: record.metric, value, stage: stage ? Number(stage[1]) : null,
      vus: Number(tags?.vus), duration: Number(tags?.duration_s),
      ...(Number.isSafeInteger(stageStartedAt) && stageStartedAt > 0 && stageStartedAt <= at ? { stageStartedAt } : {}),
    });
  });
}

function collect(bucket, metric, value, cap) {
  if (trends.includes(metric)) {
    const sample = bucket[metric] ??= { values: [], count: 0 };
    const index = sample.count++;
    if (index < cap) {
      sample.values.push(value);
    } else {
      // Réservoir déterministe : les points tardifs restent représentés après le plafond.
      let hash = Math.imul(index ^ (index >>> 16), 0x45d9f3b);
      hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
      const slot = ((hash ^ (hash >>> 16)) >>> 0) % (index + 1);
      if (slot < cap) sample.values[slot] = value;
    }
  } else if (rates.includes(metric)) {
    const rate = bucket[metric] ??= { failed: 0, count: 0 };
    rate.failed += value;
    rate.count++;
  } else {
    bucket[metric] = (bucket[metric] ?? 0) + value;
  }
}

function rate(bucket, metric) {
  const sample = bucket[metric];
  return sample ? sample.failed / sample.count : null;
}

const formatLimit = new Intl.NumberFormat('fr-FR', { useGrouping: 'always', maximumSignificantDigits: 16 });
const verdictMetrics = ['rest_ms', 'delivery_ms', ...rates];

function createAbortWindow({ abortWindowSeconds, abortMinSamples, deliveryAbortMs = 5000, restAbortMs = 5000, errorAbortPct = 5 }) {
  const checks = new Map([
    ['delivery_ms', { label: 'p95 livraison', limit: deliveryAbortMs, latency: true }],
    ['rest_ms', { label: 'p95 REST', limit: restAbortMs, latency: true }],
    ['rest_errors', { label: 'taux d’erreurs REST', limit: errorAbortPct / 100 }],
    ['ws_errors', { label: 'taux d’erreurs WSS', limit: errorAbortPct / 100 }],
    ['delivery_errors', { label: 'taux d’erreurs de livraison', limit: errorAbortPct / 100 }],
  ]);
  const seconds = new Map();
  let retainedFrom = 0;

  function prune(from) {
    if (from <= retainedFrom) return;
    for (const second of seconds.keys()) {
      if (second < from) seconds.delete(second);
    }
    retainedFrom = from;
  }

  return {
    add(second, metric, value) {
      const check = checks.get(metric);
      if (!check || second < retainedFrom) return;
      prune(second - abortWindowSeconds);
      let bucket = seconds.get(second);
      if (!bucket) seconds.set(second, bucket = {});
      const sample = bucket[metric] ??= { count: 0, total: 0, values: [] };
      sample.count++;
      if (check.latency) {
        sample.values.push(value);
        sample.total += Number(value <= check.limit);
      } else {
        sample.total += value;
      }
    },
    reason(end) {
      const from = end - abortWindowSeconds;
      if (from < 0 || from < retainedFrom) return null;
      prune(from);
      for (const [metric, { label, limit, latency }] of checks) {
        const samples = [];
        let count = 0;
        let total = 0;
        for (let second = from; second < end; second++) {
          const sample = seconds.get(second)?.[metric];
          if (!sample) continue;
          samples.push(sample);
          count += sample.count;
          total += sample.total;
        }
        if (count < abortMinSamples) continue;
        let value = total / count;
        if (latency) {
          // Si les deux rangs du p95 sont sous le seuil, aucun tri n’est nécessaire.
          if (total > Math.ceil((count - 1) * 0.95)) continue;
          const sorted = samples.flatMap(sample => sample.values).sort((a, b) => a - b);
          value = quantile(sorted, 0.95);
        }
        if (value <= limit) continue;
        const format = latency ? number => formatLimit.format(number) + ' ms'
          : number => formatLimit.format(number * 100) + ' %';
        return label + ' ' + format(value) + ' > ' + format(limit) + ' sur ' + abortWindowSeconds +
          ' s (' + formatLimit.format(count) + ' échantillons)';
      }
      return null;
    },
  };
}

export function stageVerdict({ restP95, deliveryP95, restErrors, wsErrors, deliveryErrors },
  { restMs, deliveryMs, errorPct } = defaultVerdictThresholds) {
  const errorRate = errorPct / 100;
  const errorLabel = formatLimit.format(errorPct) + ' %';
  const checks = [
    [restP95, restMs, 'REST p95 ≥ ' + formatLimit.format(restMs) + ' ms'],
    [deliveryP95, deliveryMs, 'Livraison p95 ≥ ' + formatLimit.format(deliveryMs) + ' ms'],
    [restErrors, errorRate, 'Erreurs REST ≥ ' + errorLabel],
    [wsErrors, errorRate, 'Erreurs WSS ≥ ' + errorLabel],
    [deliveryErrors, errorRate, 'Erreurs de livraison ≥ ' + errorLabel],
  ];
  const causes = checks.filter(([value, limit]) => Number.isFinite(value) && value >= limit).map(([, , cause]) => cause);
  if (causes.length) return { verdict: 'franchi', causes };
  if (checks.some(([value]) => !Number.isFinite(value))) return { verdict: 'non mesuré', causes: ['Mesures insuffisantes'] };
  return { verdict: 'tenu', causes };
}

export function mostLoadedResource(samples, peak = null) {
  for (const sample of samples) {
    const resources = [
      ...Object.entries(sample.vms).map(([name, { cpu }]) => ({ name, metric: 'CPU', value: cpu })),
      { name: 'Cloud SQL', metric: 'CPU', value: sample.sql.cpu },
      { name: 'Cloud SQL', metric: 'Mémoire', value: sample.sql.memory },
    ];
    for (const resource of resources) {
      if (!peak || resource.value > peak.value) peak = { ...resource, at: sample.at };
    }
  }
  return peak;
}

export function summarizeStages(rows, resource = null) {
  return {
    lastHeld: rows.findLast(row => row.verdict === 'tenu' && !row.provisional)?.number ?? null,
    firstCrossed: rows.find(row => row.verdict === 'franchi' && !row.provisional)?.number ?? null,
    resource,
  };
}

export function createAggregate(stages, startedAt, thresholds = defaultVerdictThresholds, settings = defaultAbortSettings) {
  const { warmupSeconds, abortMinSamples } = settings;
  const buckets = new Map();
  const windows = new Map();
  const plateaux = stages.map((stage, index) => {
    const { vus, duration } = stage;
    return { number: index + 1, vus, duration, from: null, to: null, warmupEnd: null,
      stats: {}, calculated: null, limited: 0, delivered: 0 };
  });
  const firstSecond = Math.floor(startedAt / 1000);
  let latestStage = 0;
  let latestSecond = firstSecond;
  let retainedFrom = firstSecond - windowSeconds + 1;
  let dirtyFrom = firstSecond;
  let carriedVus = null;
  let abortWindow;

  function prune(second) {
    const from = second - seriesSeconds - windowSeconds + 2;
    if (from <= retainedFrom) return;
    let lastGauge = -Infinity;
    for (const [key, bucket] of buckets) {
      if (key >= from) continue;
      if (bucket.vus !== undefined && key > lastGauge) {
        carriedVus = bucket.vus;
        lastGauge = key;
      }
      buckets.delete(key);
    }
    for (const key of windows.keys()) {
      if (key < from + windowSeconds - 1) windows.delete(key);
    }
    retainedFrom = from;
  }

  function add(point) {
    const { at, metric, value, stage, vus, duration, stageStartedAt } = point;
    const second = Math.floor(at / 1000);
    if (second < firstSecond) return;
    if (second > latestSecond) {
      latestSecond = second;
      prune(second);
    }
    if (second >= retainedFrom) {
      dirtyFrom = Math.min(dirtyFrom, second);
      const bucket = buckets.get(second) ?? {};
      buckets.set(second, bucket);
      if (metric === 'vus') {
        if (at >= (bucket.gaugeAt ?? -Infinity)) {
          bucket.vus = value;
          bucket.gaugeAt = at;
        }
      } else {
        collect(bucket, metric, value, secondSampleCap);
        if (metric === 'rest_ms' || metric === 'delivery_ms') {
          for (let next = second; next < second + windowSeconds; next++) windows.delete(next);
        }
      }
    }

    const plateau = plateaux[stage - 1];
    if (!plateau || vus !== plateau.vus || duration !== plateau.duration) return;
    if (stage > latestStage) {
      latestStage = stage;
      abortWindow = createAbortWindow(settings);
    }
    plateau.from = Math.min(plateau.from ?? at, stageStartedAt ?? at);
    plateau.to = Math.max(plateau.to ?? at, at);
    plateau.warmupEnd ??= (stageStartedAt ?? at) + warmupSeconds * 1000;
    if (metric === 'rate_limited_total') plateau.limited += value;
    if (metric === 'delivery_ms') plateau.delivered++;
    if (at >= plateau.warmupEnd && (trends.includes(metric) || rates.includes(metric))) {
      collect(plateau.stats, metric, value, stageSampleCap);
      plateau.calculated = null;
      if (stage === latestStage) abortWindow.add(Math.floor((at - plateau.warmupEnd) / 1000), metric, value);
    }
  }

  function chartRows(endAt, fromSecond = -Infinity) {
    const end = Math.floor(endAt / 1000);
    prune(Math.max(end, latestSecond));
    const from = Math.max(firstSecond, end - seriesSeconds + 1, fromSecond);
    const rows = [];
    let vus = carriedVus;
    for (let second = retainedFrom; second < from; second++) {
      vus = buckets.get(second)?.vus ?? vus;
    }
    for (let second = from; second <= end; second++) {
      const bucket = buckets.get(second) ?? {};
      vus = bucket.vus ?? vus;
      let rolling = windows.get(second);
      if (!rolling) {
        const [rest, delivery] = [[], []];
        for (let previous = second - windowSeconds + 1; previous <= second; previous++) {
          const sample = buckets.get(previous);
          rest.push(...(sample?.rest_ms?.values ?? []));
          delivery.push(...(sample?.delivery_ms?.values ?? []));
        }
        rest.sort((a, b) => a - b);
        delivery.sort((a, b) => a - b);
        rolling = {
          restP50: quantile(rest, 0.5), restP95: quantile(rest, 0.95),
          deliveryP50: quantile(delivery, 0.5), deliveryP95: quantile(delivery, 0.95),
        };
        windows.set(second, rolling);
      }
      rows.push({
        at: second * 1000, vus,
        requests: bucket.http_reqs ?? 0, delivered: bucket.delivery_ms?.count ?? 0,
        ...rolling,
        restErrors: rate(bucket, 'rest_errors'), wsErrors: rate(bucket, 'ws_errors'),
        deliveryErrors: rate(bucket, 'delivery_errors'), limited: bucket.rate_limited_total ?? 0,
      });
    }
    return rows;
  }

  function stageRows(endAt, final = false) {
    return plateaux.filter(plateau => plateau.from !== null).map(plateau => {
      const { number, vus, duration, from, to, stats, limited, delivered } = plateau;
      if (!plateau.calculated) {
        const values = {
          restP95: percentile(stats.rest_ms?.values ?? [], 0.95),
          wsP95: percentile(stats.ws_ms?.values ?? [], 0.95),
          deliveryP95: percentile(stats.delivery_ms?.values ?? [], 0.95),
          restErrors: rate(stats, 'rest_errors'), wsErrors: rate(stats, 'ws_errors'),
          deliveryErrors: rate(stats, 'delivery_errors'),
        };
        const minSamples = Math.min(...verdictMetrics.map(metric => stats[metric]?.count ?? 0));
        const result = minSamples < abortMinSamples ? {
          verdict: 'indéterminé', causes: [formatLimit.format(abortMinSamples) + ' échantillons requis par métrique'],
        } : stageVerdict(values, thresholds);
        plateau.calculated = { ...values, ...result };
      }
      const stageClosed = number < latestStage || endAt - from >= (duration + 20) * 1000;
      const elapsed = Math.min(duration, (to - from) / 1000 + 1);
      return { number, vus, duration, from, to, warmupSeconds, limited, ...plateau.calculated,
        messagesPerSecond: delivered / elapsed,
        provisional: !final && !stageClosed };
    });
  }

  return {
    add, chartRows, stageRows,
    abortReason(now) {
      const plateau = plateaux[latestStage - 1];
      if (!plateau || now - plateau.from >= (plateau.duration + 20) * 1000) return null;
      return abortWindow.reason(Math.floor((now - plateau.warmupEnd) / 1000));
    },
    get stage() { return latestStage; },
    chartDelta(endAt) {
      const end = Math.floor(endAt / 1000);
      const rows = chartRows(endAt, Math.min(dirtyFrom, end));
      dirtyFrom = end + 1;
      return rows;
    },
  };
}
