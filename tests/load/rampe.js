import http from 'k6/http';
import ws from 'k6/ws';
import { sleep } from 'k6';
import { randomBytes } from 'k6/crypto';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';
import { pairRoles, rampOptions, readRampConfig, readVerdictThresholds } from './rampe-config.mjs';

const config = readRampConfig(__ENV);
const { origin } = config;
const api = origin + '/api/v1';
const socketUrl = api.replace(/^https:/, 'wss:') + '/ws';
const cookieName = '__Host-chatisen';
const setupTimeout = 3600;
const teardownTimeout = 1200;
const deliveryTimeoutMs = 12000;
const loadHttpTimeout = Math.max(10000, Math.ceil(config.restAbortMs) + 1000) + 'ms';

export const options = {
  ...rampOptions(config, readVerdictThresholds(__ENV)), maxRedirects: 0,
  setupTimeout: setupTimeout + 's', teardownTimeout: teardownTimeout + 's',
  systemTags: ['status', 'method', 'scenario', 'expected_response', 'error_code'],
};

const restMs = new Trend('rest_ms', true);
const wsMs = new Trend('ws_ms', true);
const deliveryMs = new Trend('delivery_ms', true);
const restErrors = new Rate('rest_errors');
const wsErrors = new Rate('ws_errors');
const deliveryErrors = new Rate('delivery_errors');
const rateLimited = new Counter('rate_limited_total');
const headers = { Origin: origin, 'Content-Type': 'application/json' };
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const seq = /^(0|[1-9]\d*)$/;

function hex(bytes) {
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}

function messageId() {
  const bytes = new Uint8Array(randomBytes(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const id = hex(bytes);
  return [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20)].join('-');
}

function params(session, write = false, timeout = '3s') {
  const requestHeaders = { ...headers };
  if (session && write) requestHeaders['X-CSRF-Token'] = session.csrf;
  const jar = new http.CookieJar();
  if (session) jar.set(origin, cookieName, session.cookie, { path: '/', secure: true });
  return { headers: requestHeaders, jar, timeout };
}

function json(response) {
  try { return response.json(); } catch { return null; }
}

function revoke(session) {
  try {
    const response = http.del(api + '/sessions/current', null, params(session, true));
    if (response.status !== 204) console.warn('Révocation de session e2e_ non confirmée (HTTP ' + response.status + ').');
  } catch {
    console.warn('Révocation de session e2e_ non confirmée.');
  }
}

export function setup() {
  const sessions = [];
  const pairs = [];
  const run = hex(new Uint8Array(randomBytes(8)));
  const total = 2 * config.pairs;
  // Réserve le temps de révocation avant que k6 interrompe la préparation.
  const deadline = Date.now() + (setupTimeout - teardownTimeout - 120) * 1000;
  function checkTime() {
    if (Date.now() >= deadline) throw new Error('Préparation trop longue. Arrêt de la rampe.');
  }

  try {
    for (let n = 1; n <= total; n++) {
      const handle = 'e2e_' + run + '_' + n;
      const password = hex(new Uint8Array(randomBytes(24)));
      if (n > 10) sleep(3.334);
      for (let attempt = 1; attempt <= 3; attempt++) {
        checkTime();
        const response = http.post(api + '/users', JSON.stringify({ handle, displayName: handle, password }), params());
        if (response.status === 429 && attempt < 3) {
          console.warn('Inscription e2e_ limitée (HTTP 429). Reprise dans 65 s.');
          sleep(65);
          continue;
        }
        const profile = json(response);
        const cookie = response.cookies?.[cookieName]?.[0]?.value;
        if (response.status === 201 && profile?.csrfToken && cookie) {
          sessions.push({ id: profile.id, csrf: profile.csrfToken, cookie });
          if (uuid.test(profile.id)) break;
        }
        throw new Error('Inscription e2e_ impossible (HTTP ' + response.status + '). Arrêt de la rampe.');
      }
      if (n % 10 === 0 || n === total) console.log('Comptes e2e_ inscrits : ' + n + '/' + total + '.');
    }

    for (let n = 0; n < total; n += 2) {
      checkTime();
      const [first, second] = [sessions[n], sessions[n + 1]];
      const response = http.post(api + '/conversations', JSON.stringify({ peerId: second.id }), params(first, true));
      const conversation = json(response);
      if (![200, 201].includes(response.status) || !uuid.test(conversation?.id) ||
          typeof conversation.lastSeq !== 'string' || !seq.test(conversation.lastSeq)) {
        throw new Error('Conversation e2e_ indisponible (HTTP ' + response.status + ').');
      }
      pairs.push({ sessions: [first, second], conversationId: conversation.id, initialSeq: conversation.lastSeq });
    }
    return { pairs };
  } catch (error) {
    for (const session of sessions) revoke(session);
    throw error;
  }
}

export function teardown({ pairs }) {
  for (const pair of pairs) {
    for (const session of pair.sessions) revoke(session);
  }
}

function recordRest(response, ok, operation) {
  if (response.status > 0) restMs.add(response.timings.duration, { operation });
  restErrors.add(!ok, { operation });
}

export default function ({ pairs }) {
  exec.vu.metrics.tags.plateau_start_ms = String(exec.scenario.startTime);
  const { pairIndex, senderIndex, receiverIndex } = pairRoles(__VU, __ITER, pairs.length);
  const { sessions, conversationId, initialSeq } = pairs[pairIndex];
  const sender = sessions[senderIndex];
  const receiver = sessions[receiverIndex];
  const path = api + '/conversations/' + conversationId + '/messages';
  const history = http.get(path + '?limit=1', params(receiver, false, loadHttpTimeout));
  const items = json(history)?.items;
  const afterSeq = items?.length === 0 ? initialSeq : items?.[0]?.seq;
  const historyOk = history.status === 200 && Array.isArray(items) && typeof afterSeq === 'string' && seq.test(afterSeq);
  recordRest(history, historyOk, 'historique');
  if (!historyOk) {
    deliveryErrors.add(true);
    return;
  }

  const started = Date.now();
  const pending = new Map();
  let sent = 0;
  let subscribed = false;
  let completed = false;
  let wsFailed = false;
  let response;
  try {
    const wsHeaders = { Origin: origin, Cookie: cookieName + '=' + receiver.cookie };
    response = ws.connect(socketUrl, { headers: wsHeaders }, socket => {
      function closeWhenComplete() {
        if (sent === config.msgsPerVu && pending.size === 0) {
          completed = true;
          socket.close();
        }
      }

      function sendMessage() {
        const clientId = messageId();
        const sentAt = Date.now();
        sent++;
        pending.set(clientId, sentAt);
        const posted = http.post(path, JSON.stringify({ clientId, text: 'Message de charge e2e' }), params(sender, true, loadHttpTimeout));
        const ok = [200, 201].includes(posted.status) && json(posted)?.clientId === clientId;
        recordRest(posted, ok, 'envoi');
        if (posted.status === 429) rateLimited.add(1, { operation: 'envoi' });

        if (ok) {
          socket.setTimeout(() => {
            if (pending.delete(clientId)) {
              deliveryErrors.add(true);
              closeWhenComplete();
            }
          }, Math.max(1, deliveryTimeoutMs - (Date.now() - sentAt)));
        } else {
          pending.delete(clientId);
          deliveryErrors.add(true);
        }

        if (sent < config.msgsPerVu) {
          // La cadence dépend du début du POST. Plusieurs livraisons peuvent être en attente.
          socket.setTimeout(sendMessage, Math.max(1, config.msgGapMs - (Date.now() - sentAt)));
        }
        closeWhenComplete();
      }

      socket.on('open', () => wsMs.add(Date.now() - started));
      socket.on('error', () => { wsFailed = true; });
      socket.on('message', raw => {
        let frame;
        try { frame = JSON.parse(raw); } catch { wsFailed = true; socket.close(); return; }
        if (frame?.v !== 1) { wsFailed = true; socket.close(); return; }
        if (frame.type === 'ready') {
          socket.send(JSON.stringify({ v: 1, type: 'subscribe', conversationId, afterSeq }));
        } else if (frame.type === 'subscribed' && frame.conversationId === conversationId && !subscribed) {
          subscribed = true;
          sendMessage();
        } else if (frame.type === 'event' && frame.conversationId === conversationId &&
                   frame.event === 'message.created' && pending.has(frame.data?.clientId)) {
          const clientId = frame.data.clientId;
          deliveryMs.add(Date.now() - pending.get(clientId));
          deliveryErrors.add(false);
          pending.delete(clientId);
          closeWhenComplete();
        } else if (['error', 'resync_required'].includes(frame.type)) {
          wsFailed = true;
          socket.close();
        }
      });
      socket.setTimeout(() => {
        if (!subscribed) socket.close();
      }, deliveryTimeoutMs);
    });
  } catch {
    wsFailed = true;
  }
  wsErrors.add(response?.status !== 101 || !subscribed || !completed || wsFailed);
  for (let remaining = pending.size; remaining > 0; remaining--) deliveryErrors.add(true);
  if (sent < config.msgsPerVu) deliveryErrors.add(true);
}
