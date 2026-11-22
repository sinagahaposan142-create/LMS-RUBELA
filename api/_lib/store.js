'use strict';
/* Koneksi database, skema, dan inisialisasi data awal server. */
const { TursoClient, findConfig, regionOf } = require('./turso');
const security = require('./security');
const catalog = require('../../js/sync-catalog.js');
const seedBase = require('./seed-base.json');

/* ============================ PASSWORD ADMIN ============================
 * Password admin bawaan ditaruh di sini agar mudah: begitu di-deploy, langsung
 * bisa dipakai masuk sebagai username "admin" tanpa perlu mengatur apa pun di
 * Turso/Vercel. Server membuat sendiri hash-nya, jadi yang tersimpan di
 * database tetap hash (bukan teks). Ganti nilai ini lalu redeploy untuk
 * mengubah password admin — server akan menyesuaikan otomatis saat boot.
 * Boleh juga ditimpa lewat env ADMIN_PASSWORD di Vercel. */
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || 'rubela2026');
const BOOTSTRAP_ADMIN = {
  id: 'u_admin', role: 'admin', username: 'admin', name: 'Administrator', email: 'admin@rubela.edu',
  status: 'Aktif', birthDate: '', photo: '', religion: '', streakShare: false
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kv (
     k TEXT NOT NULL, id TEXT NOT NULL, v TEXT, ver INTEGER NOT NULL, seq INTEGER NOT NULL,
     updated_at INTEGER NOT NULL, updated_by TEXT, PRIMARY KEY (k, id))`,
  'CREATE INDEX IF NOT EXISTS kv_ver ON kv (ver)',
  'CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value TEXT)',
  'CREATE TABLE IF NOT EXISTS auth (user_id TEXT PRIMARY KEY, hash TEXT NOT NULL, updated_at INTEGER NOT NULL)',
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL,
     last_seen INTEGER NOT NULL, expires_at INTEGER NOT NULL, ua TEXT)`,
  'CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)',
  `CREATE TABLE IF NOT EXISTS throttle (
     key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL, locked_until INTEGER NOT NULL)`,
  'CREATE TABLE IF NOT EXISTS challenges (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, data TEXT NOT NULL, expires_at INTEGER NOT NULL)',
  `CREATE TABLE IF NOT EXISTS presence (
     user_id TEXT NOT NULL, tab TEXT NOT NULL, data TEXT NOT NULL, last_seen INTEGER NOT NULL, PRIMARY KEY (user_id, tab))`,
  'CREATE TABLE IF NOT EXISTS blobs (key TEXT NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (key, part))',
  `CREATE TABLE IF NOT EXISTS blob_meta (
     key TEXT PRIMARY KEY, size INTEGER NOT NULL, type TEXT, parts INTEGER NOT NULL, owner TEXT,
     complete INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)`,
  // Langganan Web Push per perangkat (tidak pernah disinkronkan ke klien).
  `CREATE TABLE IF NOT EXISTS push_subs (
     endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
     ua TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, last_ok INTEGER, fails INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs (user_id)',
  // Salinan password terenkripsi (AES-256-GCM) agar admin dapat melihat password akun non-admin.
  'CREATE TABLE IF NOT EXISTS auth_vault (user_id TEXT PRIMARY KEY, enc TEXT NOT NULL, updated_at INTEGER NOT NULL)',
  "INSERT INTO meta (name, value) VALUES ('ver', '0') ON CONFLICT(name) DO NOTHING",
  "INSERT INTO meta (name, value) VALUES ('schema', '1') ON CONFLICT(name) DO NOTHING"
];

let cached = null;      // { key, db, ready }

function config() { return findConfig(process.env); }

/** Klien database (null bila env Turso belum diatur). */
function getDb() {
  const cfg = config();
  if (!cfg) return null;
  const key = cfg.url + '|' + cfg.token.length;
  if (!cached || cached.key !== key) cached = { key, db: new TursoClient({ url: cfg.url, token: cfg.token }), ready: null, cfg };
  return cached.db;
}

function dbInfo() {
  const cfg = config();
  if (!cfg) return { configured: false };
  return { configured: true, region: regionOf(cfg.url), urlVar: cfg.urlVar, tokenVar: cfg.tokenVar };
}

/** Skema + data awal; dijalankan sekali per instance fungsi. */
async function ensureReady(db) {
  if (!cached || cached.db !== db) throw new Error('database belum dipilih');
  if (!cached.ready) {
    cached.ready = (async () => {
      await db.run(SCHEMA);
      await initialize(db);
      await ensureAdminPassword(db);
      await migrateSubtestNames(db);
    })().catch(e => { cached.ready = null; throw e; });
  }
  return cached.ready;
}

/**
 * Migrasi sekali (meta `mig_lip_v1`): subtest "Literasi dalam Bahasa Indonesia" menjadi
 * "Literasi Ilmu Pengetahuan" di semua data (nilai JSON yang persis sama, termasuk kunci objek).
 * Konten game Pena Merah (koreksi ejaan bahasa Indonesia) pindah ke PBM. Setiap baris yang berubah
 * mendapat versi baru berurutan sehingga semua perangkat menarik perubahannya. Riwayat aktivitas tidak diubah.
 */
const SUBTEST_RENAMES = [{ from: 'Literasi dalam Bahasa Indonesia', to: 'Literasi Ilmu Pengetahuan', koreksi: 'Kemampuan Memahami Bacaan dan Menulis (PBM)' }];
async function migrateSubtestNames(db) {
  const done = await db.query("SELECT value FROM meta WHERE name = 'mig_lip_v1'");
  if (done.length) return;
  await db.transaction(async tx => {
    const [, verRows, chk] = await tx.run([
      "UPDATE meta SET value = value WHERE name = 'ver'",
      "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
      "SELECT value FROM meta WHERE name = 'mig_lip_v1'"
    ]);
    if (chk.length) return;                          // instance lain sudah memigrasi
    let ver = Number(verRows[0] && verRows[0].v) || 0;
    const now = Date.now();
    const writes = [];
    for (const r of SUBTEST_RENAMES) {
      const from = JSON.stringify(r.from);
      const steps = [
        { to: JSON.stringify(r.koreksi), where: "k = 'lms_game_questions' AND json_extract(v, '$.gameKind') = 'koreksi'" },
        { to: JSON.stringify(r.to), where: "k <> 'lms_activity_log'" }
      ];
      for (const st of steps) {
        const [cnt] = await tx.run([{ sql: `SELECT COUNT(*) AS n FROM kv WHERE v IS NOT NULL AND ${st.where} AND instr(v, ?) > 0`, args: [from] }]);
        const n = Number(cnt[0] && cnt[0].n) || 0;
        if (!n) continue;
        writes.push({
          sql: `UPDATE kv SET v = replace(v, ?, ?), ver = ? + r.n, updated_at = ?, updated_by = 'system'
                FROM (SELECT k AS kk, id AS ii, ROW_NUMBER() OVER (ORDER BY k, id) AS n FROM kv WHERE v IS NOT NULL AND ${st.where} AND instr(v, ?) > 0) AS r
                WHERE kv.k = r.kk AND kv.id = r.ii`,
          args: [from, st.to, ver, now, from]
        });
        // Langkah berikut menghitung ulang setelah langkah ini diterapkan (baris koreksi sudah tidak cocok).
        await tx.run([writes.pop()]);
        ver += n;
      }
    }
    writes.push({ sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] });
    writes.push({ sql: "INSERT INTO meta (name, value) VALUES ('mig_lip_v1', ?) ON CONFLICT(name) DO NOTHING", args: [String(now)] });
    await tx.commit(writes);
  });
}

function parse(v) {
  if (v == null) return null;
  try { return JSON.parse(v); } catch (e) { return null; }
}

/** Ubah satu kunci katalog menjadi baris server [{id, value}]. */
function rowsForKey(k, value) {
  const meta = catalog.info(k);
  if (!meta) return [];
  if (meta.type === catalog.RECORDS) {
    return (Array.isArray(value) ? value : []).map(rec => ({ id: catalog.idOf(k, rec), value: rec })).filter(r => r.id);
  }
  if (meta.type === catalog.MAP) {
    return Object.keys(value || {}).map(id => ({ id, value: value[id] }));
  }
  return [{ id: '*', value }];
}

async function initialize(db) {
  const done = await db.query("SELECT value FROM meta WHERE name = 'initialized'");
  if (done.length) return;
  const now = Date.now();
  // Hash dibuat oleh runtime server sendiri → selalu cocok (tidak ada risiko
  // beda parameter scrypt antar lingkungan).
  const adminHash = await security.hashPassword(ADMIN_PASSWORD || 'rubela2026');
  await db.transaction(async tx => {
    const [, verRows, initRows] = await tx.run([
      "UPDATE meta SET value = value WHERE name = 'ver'",
      "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
      "SELECT value FROM meta WHERE name = 'initialized'"
    ]);
    if (initRows.length) return;                    // instance lain sudah menginisialisasi
    let ver = Number(verRows[0] && verRows[0].v) || 0;
    const writes = [];
    const put = (k, id, value) => {
      ver++;
      writes.push({
        sql: `INSERT INTO kv (k, id, v, ver, seq, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, 'system')
              ON CONFLICT(k, id) DO NOTHING`,
        args: [k, id, JSON.stringify(value), ver, ver, now]
      });
    };
    put('lms_users', BOOTSTRAP_ADMIN.id, Object.assign({ createdAt: now }, BOOTSTRAP_ADMIN));
    Object.keys(seedBase.keys).forEach(k => rowsForKey(k, seedBase.keys[k]).forEach(r => put(k, r.id, r.value)));
    writes.push({ sql: 'INSERT INTO auth (user_id, hash, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING', args: [BOOTSTRAP_ADMIN.id, adminHash, now] });
    writes.push({ sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] });
    writes.push({ sql: "INSERT INTO meta (name, value) VALUES ('initialized', ?) ON CONFLICT(name) DO NOTHING", args: [String(now)] });
    await tx.commit(writes);
  });
}

/**
 * Jaga agar akun "admin" selalu bisa masuk dengan ADMIN_PASSWORD di kode.
 * Dijalankan tiap boot. Bila hash tersimpan belum cocok dengan password di
 * kode (mis. database terlanjur dibuat dengan hash lama, atau password di kode
 * baru diganti lalu redeploy), hash diperbaiki otomatis — tanpa perlu
 * menghapus database atau mengatur apa pun.
 *
 * Agar admin yang SUDAH mengganti passwordnya sendiri lewat UI tidak
 * ditimpa kembali, server mencatat penanda (meta `admin_pw_src`): begitu
 * password diubah dari UI, penyelarasan otomatis berhenti untuk password
 * lama itu. Mengganti ADMIN_PASSWORD di kode ke nilai baru akan mengaktifkan
 * kembali penyelarasan ke nilai baru tersebut.
 */
async function ensureAdminPassword(db) {
  const pw = ADMIN_PASSWORD;
  if (!pw || process.env.ADMIN_PASSWORD_LOCK === '1') return;
  const rows = await db.query(
    "SELECT id FROM kv WHERE k = 'lms_users' AND v IS NOT NULL AND lower(json_extract(v, '$.username')) = 'admin' ORDER BY seq LIMIT 1");
  if (!rows.length) return;
  const id = rows[0].id;
  const [authRows, srcRows] = await Promise.all([
    db.query('SELECT hash FROM auth WHERE user_id = ?', [id]),
    db.query("SELECT value FROM meta WHERE name = 'admin_pw_src'")
  ]);
  const curHash = authRows.length ? authRows[0].hash : null;
  const codeTag = security.sha256('code:' + pw).slice(0, 24);
  const srcTag = srcRows.length ? String(srcRows[0].value) : '';
  // Sudah cocok dengan password di kode → tidak perlu apa-apa.
  if (curHash && await security.verifyPassword(pw, curHash)) {
    if (srcTag !== codeTag) await db.run([{ sql: "INSERT INTO meta (name, value) VALUES ('admin_pw_src', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", args: [codeTag] }]);
    return;
  }
  // Admin sudah ganti password sendiri (penanda = 'ui') dan nilai di kode belum
  // berubah sejak itu → hormati pilihan admin, jangan timpa.
  if (srcTag === 'ui:' + codeTag) return;
  const hash = await security.hashPassword(pw);
  await db.run([
    { sql: 'INSERT INTO auth (user_id, hash, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, updated_at = excluded.updated_at', args: [id, hash, Date.now()] },
    { sql: "INSERT INTO meta (name, value) VALUES ('admin_pw_src', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", args: [codeTag] }
  ]);
}

/* ============================ BRANKAS PASSWORD ============================
 * Kunci enkripsi brankas: env PASSWORD_VAULT_KEY (disarankan) atau kunci acak di meta
 * `vault_key` yang dibuat sekali. Dikembalikan { key: Buffer(32), source: 'env'|'db' }. */
let vaultCache = null;
async function vaultKey(db) {
  const env = String(process.env.PASSWORD_VAULT_KEY || '').trim();
  if (env.length >= 16) return { key: security.vaultKeyFrom('env:' + env), source: 'env' };
  if (vaultCache && vaultCache.db === db) return vaultCache.v;
  const fresh = security.newToken();
  await db.run([{ sql: "INSERT INTO meta (name, value) VALUES ('vault_key', ?) ON CONFLICT(name) DO NOTHING", args: [fresh] }]);
  const rows = await db.query("SELECT value FROM meta WHERE name = 'vault_key'");
  const v = { key: security.vaultKeyFrom('db:' + String(rows[0] && rows[0].value)), source: 'db' };
  vaultCache = { db, v };
  return v;
}

/** Dipanggil saat admin mengganti passwordnya sendiri lewat UI (menonaktifkan penyelarasan). */
async function markAdminPasswordChanged(db) {
  const codeTag = security.sha256('code:' + ADMIN_PASSWORD).slice(0, 24);
  await db.run([{ sql: "INSERT INTO meta (name, value) VALUES ('admin_pw_src', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", args: ['ui:' + codeTag] }]);
}

/** Baca beberapa properti lms_settings → objek. */
async function readSettings(db, names) {
  const list = names && names.length ? names : null;
  const rows = list
    ? await db.query(`SELECT id, v FROM kv WHERE k = 'lms_settings' AND v IS NOT NULL AND id IN (${list.map(() => '?').join(',')})`, list)
    : await db.query("SELECT id, v FROM kv WHERE k = 'lms_settings' AND v IS NOT NULL");
  const out = {};
  rows.forEach(r => { out[r.id] = parse(r.v); });
  return out;
}

async function findUserByUsername(db, username) {
  const u = String(username || '').trim().toLowerCase();
  if (!u) return null;
  const rows = await db.query(
    "SELECT id, v FROM kv WHERE k = 'lms_users' AND v IS NOT NULL AND lower(json_extract(v, '$.username')) = ? LIMIT 1", [u]);
  return rows.length ? parse(rows[0].v) : null;
}

async function getRecord(db, k, id) {
  const rows = await db.query('SELECT v FROM kv WHERE k = ? AND id = ?', [k, id]);
  return rows.length ? parse(rows[0].v) : null;
}

/* Hash pengganti (parameter sama) untuk login dengan username yang tidak ada. */
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

module.exports = {
  getDb, dbInfo, ensureReady, parse, rowsForKey, readSettings, findUserByUsername, getRecord,
  BOOTSTRAP_ADMIN, DUMMY_HASH, ADMIN_PASSWORD, markAdminPasswordChanged, catalog, vaultKey
};
