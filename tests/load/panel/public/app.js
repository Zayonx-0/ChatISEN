const byId = id => document.getElementById(id);
const form = byId('launch-form');
const settingsInputs = [...byId('settings').querySelectorAll('input')];
const storageKey = 'chatisen-stress-settings';
const gib = 1024 ** 3;
const presets = [...document.querySelectorAll('.presets button')];
const stagesInput = byId('stages');
const confirmationInput = byId('confirmation');
const connection = byId('connection');
const journal = byId('journal');
const history = byId('history');
const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const settingNumber = new Intl.NumberFormat('fr-FR', { maximumSignificantDigits: 16 });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 2 });
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'medium' });
const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
const colors = getComputedStyle(document.documentElement);
const color = name => colors.getPropertyValue('--' + name).trim();
const missing = '—';
const sustainedPrefix = 'seuil soutenu : ';
const state = {
  run: null, stages: [], logs: [], verdict: {}, now: Date.now(), clock: performance.now(),
  metrics: new Map(), health: new Map(), generator: new Map(), resources: new Map(),
  ready: false, connected: false,
};
const reasons = {
  circuit: 'Coupe-circuit', manuel: 'Arrêt manuel', 'seuils k6': 'Seuils k6',
  docker: 'Erreur Docker', k6: 'Erreur k6', 'terminé': 'Terminé',
  'fermeture du panneau': 'Fermeture du panneau', orphelin: 'Fin du run orphelin',
};
let busy = false;

function node(tag, value) {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  return element;
}

function text(element, value, tone = '') {
  if (element.textContent !== value) element.textContent = value;
  if (tone) element.dataset.tone = tone;
  else if (element.dataset.tone) delete element.dataset.tone;
}

const format = (value, suffix = '') => value == null ? missing : number.format(value) + suffix;
const ratio = value => value == null ? missing : percent.format(value);
const tone = (value, limit) => value == null ? '' : value >= limit ? 'bad' : 'good';

function latest(samples, before = Infinity) {
  let result;
  for (const sample of samples.values()) {
    if (sample.at < before && (!result || sample.at > result.at)) result = sample;
  }
  return result;
}

function merge(name, samples = [], now = state.now) {
  const series = state[name];
  for (const sample of samples) series.set(Math.floor(sample.at / 1000), sample);
  const end = name === 'metrics' && state.run?.endedAt ? state.run.endedAt : now;
  const cutoff = end - (name === 'resources' ? 3_600_000 : 600_000);
  for (const [key, sample] of series) {
    if (sample.at < cutoff) series.delete(key);
  }
}

function updateClock(now) {
  state.now = now;
  state.clock = performance.now();
}

function elapsed() {
  const run = state.run;
  const seconds = run ? Math.max(0, Math.floor(((run.endedAt ?? state.now + performance.now() - state.clock) - run.startedAt) / 1000)) : 0;
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60].map(part => String(part).padStart(2, '0'));
  if (seconds >= 3600) parts.unshift(String(Math.floor(seconds / 3600)));
  text(byId('elapsed'), parts.join(':'));
}

function runLabel(run) {
  if (run?.cause?.startsWith(sustainedPrefix)) return 'Arrêt : ' + run.cause.slice(sustainedPrefix.length);
  switch (run?.phase) {
    case 'preparing': return 'Préparation ' + run.accounts + '/' + run.totalAccounts;
    case 'stage': return 'Palier ' + run.stage + '/' + run.totalStages;
    case 'stopping': return run.cause === 'circuit' ? 'Arrêt par le coupe-circuit…' : 'Arrêt en cours';
    case 'finished': return reasons[run.cause] ?? 'Terminé';
    case 'failed': return reasons[run.cause] ?? 'Échec';
    case 'circuit': return 'Arrêté par le coupe-circuit';
    case 'orphan': return 'Run orphelin';
    default: return 'Inactif';
  }
}

function renderControls() {
  const run = state.run;
  const sample = latest(state.health);
  const confirmed = confirmationInput.value === 'oui-casser-la-prod';
  byId('start').disabled = busy || !state.ready || !state.connected || run?.active || !confirmed || sample?.code !== 200;
  byId('stop').disabled = busy || !run?.active;
  byId('settings').hidden = Boolean(run?.active);
  byId('active-settings').hidden = !run?.active;
  byId('confirmation-field').hidden = !state.ready || Boolean(run?.active);
  byId('preparation').hidden = run?.phase !== 'preparing';
  if (run?.phase === 'preparing') {
    byId('progress').max = run.totalAccounts;
    byId('progress').value = run.accounts;
    text(byId('progress-label'), 'Comptes inscrits · ' + run.accounts + '/' + run.totalAccounts);
  }
  const status = byId('status');
  const alert = run?.phase === 'circuit' || run?.phase === 'failed' || run?.cause?.startsWith(sustainedPrefix);
  text(status, runLabel(run), alert ? 'bad' : run?.phase === 'orphan' ? 'warn' : '');
  status.title = run?.stopAt ? 'Arrêt demandé à ' + dateTime.format(run.stopAt) : '';
  renderHost();
  elapsed();
}

function verdictThresholds() {
  const { verdictRestMs, verdictDeliveryMs, verdictErrorPct } = state.defaults ?? {};
  return state.run?.parameters?.verdictThresholds ?? {
    restMs: verdictRestMs, deliveryMs: verdictDeliveryMs, errorPct: verdictErrorPct,
  };
}

function renderHost() {
  if (!state.host || state.run?.active) return;
  const { cores, totalMemoryBytes, availableMemoryBytes, loadAverage } = state.host;
  const cpu = byId('cpus');
  const memory = byId('memory');
  cpu.max = cores;
  memory.max = Math.floor(totalMemoryBytes / gib);
  const availableGb = availableMemoryBytes / gib;
  text(byId('host-capacity'), 'Hôte : ' + cores + ' cœurs, charge ' + format(loadAverage[0]) +
    ', RAM dispo ' + format(availableGb, ' Go') + ' sur ' + format(totalMemoryBytes / gib, ' Go') + '.');

  const warnings = [];
  const availableCores = Math.max(0, cores - loadAverage[0]);
  if (cpu.valueAsNumber > availableCores) warnings.push(format(availableCores, ' vCPU estimés disponibles'));
  if (memory.valueAsNumber > availableGb) warnings.push(format(availableGb, ' Go de RAM disponibles'));
  const warning = byId('host-warning');
  warning.hidden = warnings.length === 0;
  text(warning, warnings.length ? 'Demande supérieure à la capacité disponible (' + warnings.join(' et ') + ').' : '');
}

function renderMetrics() {
  const sample = latest(state.health);
  const healthTone = !sample ? 'muted' : sample.code !== 200 ? 'bad' : sample.latency >= 500 ? 'warn' : 'good';
  let healthLabel = 'En attente';
  if (sample) {
    const code = sample.code === null ? 'Sonde indisponible' : 'HTTP ' + sample.code;
    healthLabel = code + ' · ' + format(sample.latency, ' ms');
  }
  text(byId('health'), healthLabel, healthTone);
  text(byId('kpi-health'), format(sample?.latency, ' ms'), healthTone);

  const lastComplete = Math.floor((state.run?.endedAt ?? state.now) / 1000) * 1000;
  const point = latest(state.metrics, lastComplete);
  for (const key of ['vus', 'requests', 'delivered', 'limited']) text(byId('kpi-' + key), format(point?.[key]));
  const { restMs, deliveryMs, errorPct } = verdictThresholds();
  for (const [key, threshold] of [['deliveryP95', deliveryMs], ['restP95', restMs]]) {
    text(byId('kpi-' + key), format(point?.[key], ' ms'), tone(point?.[key], threshold));
  }
  for (const key of ['restErrors', 'wsErrors', 'deliveryErrors']) {
    text(byId('kpi-' + key), ratio(point?.[key]), tone(point?.[key], errorPct / 100));
  }
  const generator = latest(state.generator);
  const current = state.run?.active && generator?.at >= state.run.startedAt ? generator : null;
  text(byId('kpi-cpu'), format(current?.cpu, ' %'));
  text(byId('kpi-memory'), current?.memory ?? missing);
  text(byId('load'), 'Charge système (1, 5, 15 min) · ' + (generator?.load?.map(value => format(value)).join(' / ') ?? missing));
}

function renderJournal() {
  const follow = journal.scrollHeight - journal.scrollTop - journal.clientHeight < 28;
  journal.textContent = state.logs.length ? state.logs.map(entry => time.format(entry.at) + '  ' + entry.text).join('\n') : 'En attente du run.';
  if (follow) journal.scrollTop = journal.scrollHeight;
}

function renderStages() {
  const { restMs, deliveryMs, errorPct } = verdictThresholds();
  const errorRate = errorPct / 100;
  const rows = state.stages.map(stage => {
    const row = node('tr');
    const header = node('th', String(stage.number));
    header.scope = 'row';
    row.append(header);
    const cells = [
      [format(stage.vus)], [format(stage.duration, ' s')],
      [format(stage.restP95, ' ms'), tone(stage.restP95, restMs)],
      [format(stage.deliveryP95, ' ms'), tone(stage.deliveryP95, deliveryMs)],
      [ratio(stage.restErrors), tone(stage.restErrors, errorRate)],
      [ratio(stage.wsErrors), tone(stage.wsErrors, errorRate)],
      [ratio(stage.deliveryErrors), tone(stage.deliveryErrors, errorRate)],
      [format(stage.messagesPerSecond)], [format(stage.limited)],
    ];
    for (const [value, emphasis] of cells) {
      const cell = node('td');
      text(cell, value, emphasis);
      row.append(cell);
    }
    const result = node('td');
    const label = node('strong');
    const suffix = stage.provisional ? ' (provisoire)' : '';
    text(label, stage.verdict + suffix, stage.verdict === 'tenu' ? 'good' : stage.verdict === 'franchi' ? 'bad' : 'muted');
    result.append(label);
    if (stage.warmupSeconds != null) result.append(node('small', 'échauffement exclu : ' + format(stage.warmupSeconds, ' s')));
    if (stage.causes.length) result.append(node('small', stage.causes.join(' · ')));
    row.append(result);
    return row;
  });
  if (!rows.length) {
    const placeholder = node('tr');
    const cell = node('td', 'Aucun palier mesuré.');
    cell.colSpan = 11;
    placeholder.append(cell);
    rows.push(placeholder);
  }
  byId('stage-rows').replaceChildren(...rows);
  text(byId('last-held'), state.verdict.lastHeld ? 'Palier ' + state.verdict.lastHeld : missing);
  text(byId('first-crossed'), state.verdict.firstCrossed ? 'Palier ' + state.verdict.firstCrossed : missing);
  const peak = state.verdict.resource;
  text(byId('peak'), peak ? peak.name + ' · ' + peak.metric + ' ' + ratio(peak.value) : missing);
}

function renderResources() {
  const sample = latest(state.resources);
  const resources = byId('resources');
  if (!sample) {
    text(byId('resources-info'), 'Mesures non reçues.');
    resources.replaceChildren();
    return;
  }
  text(byId('resources-info'), 'Dernière mesure à ' + time.format(sample.at));
  const values = [
    ...Object.entries(sample.vms).map(([name, { cpu }]) => [name + ' · CPU', cpu]),
    ['Cloud SQL · CPU', sample.sql.cpu], ['Cloud SQL · mémoire', sample.sql.memory],
  ];
  const peak = Math.max(...values.map(([, value]) => value));
  const rows = values.map(([label, value]) => {
    const row = node('div');
    row.className = 'resource-row' + (value === peak ? ' peak' : '');
    const meter = node('meter');
    meter.min = 0;
    meter.max = 1;
    meter.value = value;
    meter.setAttribute('aria-label', label);
    row.append(node('span', label), node('strong', ratio(value)), meter);
    return row;
  });
  const connections = node('div');
  connections.className = 'resource-row';
  connections.append(node('span', 'Cloud SQL · connexions'), node('strong', format(sample.sql.connections)));
  resources.replaceChildren(...rows, connections);
}

function settingsList(parameters) {
  const list = node('dl');
  list.className = 'settings-list';
  const n = (value, unit = '') => value == null ? null : settingNumber.format(value) + unit;
  const verdict = parameters.verdictThresholds ?? {};
  const rows = [
    ['Paires de comptes', n(parameters.pairs)],
    ['Paliers (VU:secondes)', parameters.stages?.map(stage => stage.vus + ':' + stage.duration).join(', ')],
    ['Cadence', n(parameters.msgGapMs, ' ms')],
    ['Messages par VU', n(parameters.msgsPerVu)],
    ['vCPU alloués à k6', n(parameters.cpus)],
    ['RAM allouée à k6', n(parameters.memoryGb, ' Go')],
    ['Image k6', parameters.image],
    ['Arrêt · p95 REST', n(parameters.restAbortMs, ' ms')],
    ['Arrêt · p95 livraison', n(parameters.deliveryAbortMs, ' ms')],
    ['Arrêt · taux d’erreurs', n(parameters.errorAbortPct ?? (parameters.errorAbort == null ? null : parameters.errorAbort * 100), ' %')],
    ['Échauffement', n(parameters.warmupSeconds, ' s')],
    ['Fenêtre d’arrêt', n(parameters.abortWindowSeconds, ' s')],
    ['Échantillons minimum par métrique', n(parameters.abortMinSamples)],
    ['Verdict · p95 REST', n(verdict.restMs, ' ms')],
    ['Verdict · p95 livraison', n(verdict.deliveryMs, ' ms')],
    ['Verdict · taux d’erreurs', n(verdict.errorPct, ' %')],
    ['Coupe-circuit · échecs consécutifs', n(parameters.healthFailures)],
    ['Coupe-circuit · intervalle de sonde', n(parameters.healthIntervalSeconds, ' s')],
  ];
  for (const [label, value] of rows) {
    if (value != null) list.append(node('dt', label), node('dd', value));
  }
  return list;
}

function renderActiveSettings() {
  const settings = byId('active-settings');
  const parameters = state.run?.parameters;
  if (!state.run?.active) settings.replaceChildren();
  else settings.replaceChildren(node('h3', 'Réglages actifs'),
    parameters ? settingsList(parameters) : node('p', 'Réglages indisponibles pour ce run orphelin.'));
}

async function renderHistory() {
  try {
    const response = await fetch('/api/runs');
    if (!response.ok) throw new Error();
    const runs = await response.json();
    history.replaceChildren(...runs.map(run => {
      const entry = node('li');
      const link = node('a', 'Résumé');
      link.href = '/api/runs/' + encodeURIComponent(run.id) + '/summary';
      link.setAttribute('aria-label', 'Résumé du run du ' + dateTime.format(new Date(run.startedAt)));
      const cause = run.cause?.startsWith(sustainedPrefix) ? 'Arrêt : ' + run.cause.slice(sustainedPrefix.length)
        : reasons[run.cause] ?? run.cause;
      const label = dateTime.format(new Date(run.startedAt)) + ' · ' + cause + (run.demo ? ' · Démo' : '');
      entry.append(node('span', label), link);
      if (run.parameters) {
        const details = node('details');
        details.append(node('summary', 'Réglages du run'), settingsList(run.parameters));
        entry.append(details);
      }
      return entry;
    }));
    if (!runs.length) history.append(node('li', 'Aucun run enregistré.'));
  } catch {
    history.replaceChildren(node('li', 'Historique indisponible.'));
  }
}

const chartSpecs = {
  latency: { lines: [['deliveryP95', 'mint'], ['restP95', 'blue']], unit: 'ms' },
  throughput: { lines: [['requests', 'blue'], ['delivered', 'mint'], ['vus', 'pale', 'right']], unit: '/s', rightUnit: 'VU' },
  errors: { lines: [['restErrors', 'blue'], ['wsErrors', 'purple'], ['deliveryErrors', 'rose'], ['limited', 'amber', 'right']],
    unit: '%', rightUnit: '/s' },
  health: { lines: [['latency', 'mint']], marks: [500], unit: 'ms', health: true },
};
const charts = [...document.querySelectorAll('[data-chart]')].map(card => [card.querySelector('canvas'), card.dataset.chart]);
const range = byId('chart-range');
range.value = '300000';

function axisMax(values, minimum) {
  const high = Math.max(minimum, ...values.filter(Number.isFinite));
  const magnitude = 10 ** Math.floor(Math.log10(high));
  const snapped = [1, 2, 2.5, 5, 10].find(multiplier => multiplier * magnitude >= high * 1.05) ?? 10;
  return snapped * magnitude;
}

function drawChart(canvas, spec, marks, from, to) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const pixelRatio = window.devicePixelRatio || 1;
  const w = Math.round(width * pixelRatio);
  const h = Math.round(height * pixelRatio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  const left = 43;
  const right = width - (spec.rightUnit ? 45 : 10);
  const top = 19;
  const bottom = height - 23;
  const x = at => left + (at - from) * (right - left) / (to - from);
  const points = [...(spec.health ? state.health : state.metrics).values()]
    .filter(sample => sample.at >= from && sample.at <= to).sort((a, b) => a.at - b.at);
  const max = axisMax([...marks, ...points.flatMap(sample =>
    spec.lines.filter(([, , axis]) => !axis).map(([key]) => sample[key]))], spec.unit === '%' ? 0.02 : 10);
  const rightMax = spec.rightUnit ? axisMax(points.map(sample => sample[spec.lines.at(-1)[0]]), 10) : 1;
  const y = (value, axis) => bottom - value * (bottom - top) / (axis ? rightMax : max);

  for (const stage of state.stages) {
    const start = Math.max(left, x(stage.from));
    const end = Math.min(right, x(stage.to + 1000));
    if (end <= start) continue;
    ctx.fillStyle = stage.number % 2 ? '#23394e' : '#1c2c42';
    ctx.fillRect(start, top, end - start, bottom - top);
    ctx.strokeStyle = '#637996';
    ctx.beginPath();
    ctx.moveTo(start, top);
    ctx.lineTo(start, bottom);
    ctx.stroke();
    if (end - start > 10) {
      ctx.fillStyle = color('text');
      ctx.textAlign = 'center';
      ctx.fillText(String(stage.number), (start + end) / 2, 10);
    }
  }

  for (let i = 0; i <= 4; i++) {
    const level = i / 4;
    const at = bottom - level * (bottom - top);
    ctx.strokeStyle = color('border');
    ctx.beginPath();
    ctx.moveTo(left, at);
    ctx.lineTo(right, at);
    ctx.stroke();
    ctx.fillStyle = color('muted');
    ctx.textAlign = 'right';
    ctx.fillText(spec.unit === '%' ? ratio(max * level) : format(max * level), left - 5, at);
    if (spec.rightUnit) {
      ctx.textAlign = 'left';
      ctx.fillText(format(rightMax * level), right + 5, at);
    }
  }
  ctx.fillStyle = color('muted');
  ctx.textAlign = 'left';
  ctx.fillText(spec.unit, 0, 8);
  if (spec.rightUnit) {
    ctx.textAlign = 'right';
    ctx.fillText(spec.rightUnit, width - 2, 8);
  }
  const divisions = width < 410 ? 2 : 4;
  for (let i = 0; i <= divisions; i++) {
    const at = from + (to - from) * i / divisions;
    ctx.textAlign = i === divisions ? 'right' : i === 0 ? 'left' : 'center';
    ctx.fillText(time.format(at), x(at), height - 8);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top - 1, right - left, bottom - top + 2);
  ctx.clip();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = color('threshold');
  for (const mark of marks) {
    ctx.beginPath();
    ctx.moveTo(left, y(mark));
    ctx.lineTo(right, y(mark));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const healthInterval = state.run?.parameters?.healthIntervalSeconds ?? state.defaults?.healthIntervalSeconds ?? 2;
  const maxGap = spec.health ? healthInterval * 1000 + 1100 : 1100;
  for (const [key, hue, axis] of spec.lines) {
    ctx.strokeStyle = color(hue);
    ctx.fillStyle = color(hue);
    ctx.lineWidth = hue === 'pale' ? 1 : 1.8;
    let previous = null;
    ctx.beginPath();
    for (const sample of points) {
      const value = sample[key];
      if (!Number.isFinite(value) || (spec.health && sample.code !== 200)) {
        previous = null;
        continue;
      }
      const xx = x(sample.at);
      const yy = y(value, axis);
      if (previous !== null && sample.at - previous <= maxGap) ctx.lineTo(xx, yy);
      else {
        ctx.moveTo(xx - 1, yy);
        ctx.lineTo(xx + 1, yy);
      }
      previous = sample.at;
    }
    ctx.stroke();
  }
  if (spec.health) {
    ctx.fillStyle = color('rose');
    for (const sample of points.filter(point => point.code !== 200)) {
      ctx.beginPath();
      ctx.arc(x(sample.at), y(sample.latency), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (!points.length) {
    ctx.fillStyle = color('muted');
    ctx.textAlign = 'center';
    ctx.fillText('En attente de mesures', (left + right) / 2, (top + bottom) / 2);
  }
}

function drawCharts() {
  const to = state.now;
  const from = to - Number(range.value);
  const { restMs, deliveryMs, errorPct } = verdictThresholds();
  const marks = { latency: [restMs, deliveryMs], errors: [errorPct / 100] };
  if (restMs !== undefined) {
    text(byId('latency-limits'), 'Seuils · REST ' + settingNumber.format(restMs) +
      ' ms · livraison ' + settingNumber.format(deliveryMs) + ' ms');
    text(byId('error-limit'), 'Seuil · ' + settingNumber.format(errorPct) + ' %');
  }
  for (const [canvas, name] of charts) {
    const spec = chartSpecs[name];
    drawChart(canvas, spec, (marks[name] ?? spec.marks ?? []).filter(Number.isFinite), from, to);
  }
}

function render() {
  renderControls();
  renderMetrics();
  renderStages();
  renderResources();
  drawCharts();
}

async function post(path, body) {
  busy = true;
  text(byId('feedback'), '');
  renderControls();
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Panel': '1' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return true;
  } catch (error) {
    text(byId('feedback'), error.message || 'Panneau indisponible.');
    return false;
  } finally {
    busy = false;
    renderControls();
  }
}

function updatePresets() {
  for (const button of presets) button.setAttribute('aria-pressed', String(button.value === stagesInput.value));
}

function loadSettings(restoreSaved) {
  let saved;
  if (restoreSaved) {
    try { saved = JSON.parse(localStorage.getItem(storageKey)); }
    catch { /* Le formulaire reste utilisable sans stockage local. */ }
  }
  for (const input of settingsInputs) {
    const value = saved?.[input.name];
    input.value = typeof value === 'string' ? value : state.defaults[input.name];
  }
  updatePresets();
  renderHost();
}

function saveSettings() {
  const draft = Object.fromEntries(settingsInputs.map(input => [input.name, input.value]));
  try { localStorage.setItem(storageKey, JSON.stringify(draft)); }
  catch { /* Le formulaire reste utilisable sans stockage local. */ }
}

for (const button of presets) {
  button.addEventListener('click', () => {
    stagesInput.value = button.value;
    updatePresets();
    saveSettings();
  });
}
stagesInput.addEventListener('input', updatePresets);
for (const input of settingsInputs) {
  input.addEventListener('input', () => {
    saveSettings();
    renderHost();
  });
  input.addEventListener('invalid', () => { input.closest('details').open = true; });
}
byId('reset-settings').addEventListener('click', () => {
  loadSettings(false);
  saveSettings();
});
confirmationInput.addEventListener('input', renderControls);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (byId('start').disabled) return;
  const settings = Object.fromEntries(settingsInputs.map(input =>
    [input.name, input.type === 'number' ? input.valueAsNumber : input.value.trim()]));
  const started = await post('/api/start', {
    ...settings, confirmation: confirmationInput.value,
  });
  if (started) {
    confirmationInput.value = '';
    renderControls();
  }
});
byId('stop').addEventListener('click', () => void post('/api/stop', {}));
range.addEventListener('change', drawCharts);
const resize = new ResizeObserver(drawCharts);
for (const [canvas] of charts) resize.observe(canvas);
setInterval(elapsed, 250);

const events = new EventSource('/api/stream');
events.addEventListener('state', event => {
  const snapshot = JSON.parse(event.data);
  updateClock(snapshot.now);
  const firstConnection = !state.ready;
  state.ready = true;
  state.connected = true;
  state.host = snapshot.host;
  state.defaults = snapshot.defaults;
  state.run = snapshot.run;
  state.logs = snapshot.logs;
  state.stages = snapshot.stages;
  state.verdict = snapshot.verdict;
  for (const series of ['metrics', 'health', 'generator', 'resources']) {
    state[series].clear();
    merge(series, snapshot[series]);
  }
  if (firstConnection) {
    loadSettings(true);
    byId('reset-settings').disabled = false;
  }
  renderActiveSettings();
  const warning = snapshot.production ? 'Ceci vise la production · ' : 'Cible · ';
  text(byId('target'), snapshot.demo ? 'Démonstration · charge simulée · cible configurée ' + snapshot.target : warning + snapshot.target,
    snapshot.production && !snapshot.demo ? 'warn' : 'muted');
  text(connection, 'En direct', 'good');
  render();
  renderJournal();
  void renderHistory();
});
events.addEventListener('status', event => {
  const run = JSON.parse(event.data);
  const previous = state.run;
  state.run = run;
  if (previous?.id !== run?.id || previous?.orphan !== run?.orphan || previous?.active !== run?.active) renderActiveSettings();
  if (previous?.id !== run?.id || previous?.orphan !== run?.orphan) {
    state.metrics.clear();
    state.logs = [];
    state.stages = [];
    state.verdict = {};
    renderJournal();
    render();
  }
  renderControls();
  if (previous?.active && !run?.active) void renderHistory();
});
events.addEventListener('tick', event => {
  const update = JSON.parse(event.data);
  updateClock(update.now);
  state.host = update.host;
  for (const series of ['health', 'generator', 'resources']) merge(series, update[series]);
  if ((state.run?.id ?? null) === update.id) {
    merge('metrics', update.metrics);
    state.stages = update.stages;
    state.verdict = update.verdict;
  }
  render();
});
events.addEventListener('log', event => {
  const entry = JSON.parse(event.data);
  if (state.run?.id !== entry.id) return;
  state.logs.push(entry);
  if (state.logs.length > 300) state.logs.shift();
  renderJournal();
});
events.addEventListener('error', () => {
  state.connected = false;
  text(connection, 'Reconnexion…', 'warn');
  renderControls();
});
