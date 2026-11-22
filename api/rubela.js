'use strict';
/* =====================================================================
 * Satu-satunya Vercel Function LMS Rubela: /api/rubela
 *   GET  /api/rubela?action=health          → status server & database
 *   GET  /api/rubela?action=news[&id=…]     → berita terbit untuk halaman publik
 *   POST /api/rubela {action: ...}          → login, quiz, register, logout,
 *        verify, pw_vault, review, gami_reset, sync, blob_put, blob_get, blob_del, ai, ai_models, agent,
 *        push_key, push_sub, push_test (notifikasi perangkat / Web Push)
 * Database: Turso (env TURSO_DATABASE_URL + TURSO_AUTH_TOKEN).
 * ===================================================================*/
const store = require('./_lib/store');
const h = require('./_lib/handlers');

/* Aksi tanpa login. cache = Cache-Control respons (berita boleh di-cache CDN sebentar). */
const PUBLIC = {
  health: { fn: h.health, cache: 'no-store' },
  news: { fn: h.publicNews, cache: 'public, max-age=30, s-maxage=60, stale-while-revalidate=300' }
};
const ACTIONS = {
  login: h.login, quiz: h.quizAnswer, register: h.register, logout: h.logout, verify: h.verify, pw_vault: h.pwVault, review: h.sessionReview, gami_reset: h.gamiReset,
  sync: h.sync, blob_put: h.blobPut, blob_get: h.blobGet, blob_del: h.blobDel, ai: h.aiProxy, ai_models: h.aiModels, agent: h.agentProxy,
  push_key: h.pushKey, push_sub: h.pushSubscribe, push_test: h.pushTest
};

async function readBody(req) {
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (typeof req.body === 'string') return JSON.parse(req.body);
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
    if (typeof req.body === 'object') return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 5 * 1024 * 1024) throw new h.HttpError(413, 'Permintaan terlalu besar.');
    chunks.push(c);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function send(res, status, obj, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(obj));
}

function queryOf(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  // Parse query string manual (tanpa url.parse / new URL) agar bebas DeprecationWarning DEP0169.
  const out = {};
  const url = String(req.url || '');
  const q = url.indexOf('?');
  if (q < 0) return out;
  url.slice(q + 1).split('&').forEach(pair => {
    if (!pair) return;
    const eq = pair.indexOf('=');
    const k = eq < 0 ? pair : pair.slice(0, eq);
    const v = eq < 0 ? '' : pair.slice(eq + 1);
    try { out[decodeURIComponent(k.replace(/\+/g, ' '))] = decodeURIComponent(v.replace(/\+/g, ' ')); }
    catch (e) { out[k] = v; }
  });
  return out;
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.setHeader('Allow', 'GET, POST, OPTIONS'); return res.end(); }
  let body = {};
  const q = queryOf(req);
  try {
    if (req.method === 'POST') {
      try { body = await readBody(req); } catch (e) { return send(res, e.status || 400, { ok: false, error: e.status ? e.message : 'Body JSON tidak valid.' }); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
    } else if (req.method !== 'GET') {
      return send(res, 405, { ok: false, error: 'Metode tidak didukung.' });
    }
    const action = String(body.action || q.action || 'health');
    const db = store.getDb();
    if (PUBLIC[action]) {
      const out = await PUBLIC[action].fn(db, req, Object.assign({}, q, body));
      // Hanya respons GET yang berhasil boleh di-cache.
      return send(res, 200, out, req.method === 'GET' && out && out.ok ? PUBLIC[action].cache : 'no-store');
    }
    const fn = ACTIONS[action];
    if (!fn) return send(res, 404, { ok: false, error: 'Aksi tidak dikenal.' });
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Gunakan POST.' });
    if (!db) return send(res, 503, { ok: false, code: 'not_configured', error: 'Server belum terhubung ke database. Hubungi admin.' });
    await store.ensureReady(db);
    return send(res, 200, await fn(db, req, body));
  } catch (e) {
    if (e instanceof h.HttpError) return send(res, e.status, Object.assign({ ok: false, error: e.message }, e.extra));
    console.error('[api/rubela]', e && (e.stack || e));
    const dbDown = e && ['NETWORK', 'TIMEOUT', 'HTTP', 'AUTH'].includes(e.code);
    return send(res, dbDown ? 503 : 500, { ok: false, code: dbDown ? 'db_unavailable' : 'server_error',
      error: dbDown ? 'Database sedang tidak dapat diakses. Coba lagi sebentar lagi.' : 'Terjadi kesalahan di server. Coba lagi.' });
  }
};
