'use strict';
/* =====================================================================
 * Handler API LMS Rubela (dipanggil oleh api/rubela.js).
 * Semua jawaban berbentuk { ok: true, ... } atau { ok: false, error }.
 * ===================================================================*/
const crypto = require('crypto');
const store = require('./store');
const security = require('./security');
const audit = require('./audit');
const AuditCatalog = require('../../js/audit-catalog.js');
const rules = require('./rules');
const catalog = require('../../js/sync-catalog.js');
const QCore = require('../../js/question-core.js');
const aiProviders = require('../../js/ai-providers.js');
const push = require('./push');

const SESSION_DAYS = 30;
const PRESENCE_TTL = 90 * 1000;
const PULL_ROWS = 600;
const PULL_BYTES = 3000000;
const QUIZ_COOLDOWN = 60 * 1000;
const ROLE_LABELS = { admin: 'Admin', guru: 'Tutor', siswa: 'Mentee', orangtua: 'Orang Tua' };
const MASK = catalog.MASK;

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra || {}; }
}
const bad = (msg) => new HttpError(400, msg);
const unauthorized = (msg) => new HttpError(401, msg || 'Sesi berakhir. Silakan masuk lagi.', { code: 'unauthorized' });
const forbidden = (msg) => new HttpError(403, msg || 'Akses ditolak.');

const str = (v, max) => (typeof v === 'string' ? v : (v == null ? '' : String(v))).slice(0, max || 500);
const int = (v, d) => { const n = Number(v); return Number.isFinite(n) ? Math.floor(n) : d; };
const parse = store.parse;

function bearer(req) {
  const h = String((req.headers && req.headers.authorization) || '');
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(h.trim());
  return m ? m[1] : '';
}

/** Data akun untuk dikirim ke pemiliknya (tanpa password). */
function publicUser(u) {
  const out = Object.assign({}, u);
  delete out.password;
  return out;
}

function sessionStmt(tokenHash) {
  return {
    sql: `SELECT s.user_id AS uid, s.expires_at AS exp, u.v AS uv FROM sessions s
          LEFT JOIN kv u ON u.k = 'lms_users' AND u.id = s.user_id WHERE s.token_hash = ?`,
    args: [tokenHash]
  };
}

function userFromSessionRows(rows, now) {
  const r = rows && rows[0];
  if (!r || !(Number(r.exp) > now) || r.uv == null) return null;
  const user = parse(r.uv);
  if (!user || (user.status || 'Aktif') === 'Dikeluarkan') return null;
  return user;
}

async function requireUser(db, req) {
  const token = bearer(req);
  if (!token) throw unauthorized();
  const tokenHash = security.sha256(token);
  const [rows] = await db.run([sessionStmt(tokenHash)]);
  const user = userFromSessionRows(rows, Date.now());
  if (!user) throw unauthorized();
  return { user, tokenHash };
}

async function createSession(db, user, req) {
  const token = security.newToken();
  const now = Date.now();
  const exp = now + SESSION_DAYS * 86400000;
  await db.run([{
    sql: 'INSERT INTO sessions (token_hash, user_id, created_at, last_seen, expires_at, ua) VALUES (?, ?, ?, ?, ?, ?)',
    args: [security.sha256(token), user.id, now, now, exp, str(req.headers && req.headers['user-agent'], 200)]
  }]);
  await logAuth(db, user, 'auth.login', `Masuk ke LMS${deviceOf(req) ? ' dari ' + deviceOf(req) : ''}`);
  return { token, expiresAt: exp };
}

/** Jenis perangkat ringkas dari user-agent (tanpa menyimpan alamat IP). */
function deviceOf(req) {
  const ua = String((req && req.headers && req.headers['user-agent']) || '');
  const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(' • ');
}
/** Riwayat Aktivitas: masuk/keluar/percobaan gagal. Kegagalan pencatatan tidak pernah menggagalkan login. */
async function logAuth(db, user, action, detail, opts) {
  try {
    const o = opts || {};
    const now = Date.now();
    const actor = { id: user.id, name: user.name || user.username, role: user.role };
    const entry = AuditCatalog.eventEntry(actor, action, 'keamanan', detail, now, o.id);
    if (o.detailFor) entry.detailFor = o.detailFor;
    await audit.appendEvent(db, entry);
  } catch (e) { console.warn('[audit]', e && e.message); }
}

/* ============================ HEALTH ============================ */
/** Tema hari besar untuk halaman masuk (publik, tanpa data rahasia). Lihat js/holiday-theme.js. */
function publicHoliday(st) {
  const id = typeof st.holidayTheme === 'string' && /^[a-z][a-z-]{1,23}$/.test(st.holidayTheme) ? st.holidayTheme : '';
  const msgs = st.holidayMessages && typeof st.holidayMessages === 'object' && !Array.isArray(st.holidayMessages) ? st.holidayMessages : {};
  const m = id && msgs[id] && typeof msgs[id] === 'object' ? msgs[id] : {};
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  return { id, effects: st.holidayEffects !== false, banner: st.holidayBanner !== false, title: text(m.title, 80), text: text(m.text, 240) };
}

async function health(db) {
  const info = store.dbInfo();
  const out = { ok: true, configured: !!db, db: { region: info.region || null }, fnRegion: process.env.VERCEL_REGION || null, time: Date.now(), api: 1 };
  if (!db) {
    out.hint = 'Hubungkan database Turso ke project Vercel (TURSO_DATABASE_URL & TURSO_AUTH_TOKEN), lalu redeploy.';
    return out;
  }
  try {
    await store.ensureReady(db);
    const st = await store.readSettings(db, ['appName', 'appTagline', 'appLogo', 'holidayTheme', 'holidayEffects', 'holidayBanner', 'holidayMessages']);
    out.branding = { appName: st.appName || '', appTagline: st.appTagline || '', appLogo: st.appLogo || '' };
    out.holiday = publicHoliday(st);
    out.ready = true;
  } catch (e) {
    out.ok = false;
    out.ready = false;
    out.error = 'Database belum dapat diakses: ' + (e.code === 'AUTH' ? 'token Turso ditolak.' : (e.message || 'kesalahan tak dikenal'));
  }
  return out;
}

/* ============================ LOGIN ============================ */
async function loginQuizConfig(db) {
  const st = await store.readSettings(db, ['loginQuizEnabled', 'loginQuizRoles', 'loginQuizAttempts', 'loginQuizSources', 'loginQuizLevels']);
  const src = Array.isArray(st.loginQuizSources) ? st.loginQuizSources.filter(x => QCore.LOGIN_SOURCES.includes(x)) : QCore.LOGIN_SOURCES.slice();
  const lv = Array.isArray(st.loginQuizLevels) ? st.loginQuizLevels.filter(x => ['mudah', 'sedang', 'sulit'].includes(x)) : ['mudah', 'sedang'];
  return {
    enabled: st.loginQuizEnabled !== false,
    roles: Array.isArray(st.loginQuizRoles) ? st.loginQuizRoles : ['siswa'],
    attempts: Math.max(1, Math.min(10, Number(st.loginQuizAttempts) || 3)),
    sources: src.length ? src : ['security'],
    levels: lv.length ? lv : ['mudah', 'sedang']
  };
}

/**
 * Kumpulan soal verifikasi dari sumber pilihan admin (Keamanan → Verifikasi Login): bank verifikasi,
 * Bank Soal (termasuk soal tugas/CBT/streak), Soal Game, kuis Course Mandiri gratis, dan kuis grup yang
 * sudah ditutup. Hanya PG/Benar–Salah singkat tanpa gambar (QCore.loginForm). Diambil acak & dibatasi
 * agar login tetap cepat walau bank berisi ribuan soal.
 */
async function loginQuestionPool(db, cfg, exclude) {
  const out = [];
  const seen = new Set(exclude || []);
  const take = (ref, src, q, levels) => {
    if (seen.has(ref)) return;
    const f = QCore.loginForm(q);
    if (!f) return;
    if (src !== 'security' && levels && !levels.includes(f.difficulty)) return;
    seen.add(ref);
    out.push(Object.assign({ ref, src }, f));
  };
  const lite = (k, extra) => db.query(`SELECT id, v FROM kv WHERE k = ? AND v IS NOT NULL AND length(v) < 12000
    AND coalesce(json_extract(v, '$.questionType'), 'Pilihan Ganda') IN ('Pilihan Ganda', 'Benar/Salah')
    AND json_extract(v, '$.passageId') IS NULL ${extra || ''} ORDER BY random() LIMIT 60`, [k]);
  const jobs = [];
  if (cfg.sources.includes('security')) jobs.push(db.query("SELECT id, v FROM kv WHERE k = 'lms_security_questions' AND v IS NOT NULL ORDER BY random() LIMIT 60")
    .then(rows => rows.forEach(r => take('s:' + r.id, 'security', parse(r.v)))));
  if (cfg.sources.includes('bank')) jobs.push(lite('lms_questions').then(rows => rows.forEach(r => take('b:' + r.id, 'bank', parse(r.v), cfg.levels))));
  if (cfg.sources.includes('game')) jobs.push(lite('lms_game_questions', "AND json_extract(v, '$.gameKind') IS NULL")
    .then(rows => rows.forEach(r => take('g:' + r.id, 'game', parse(r.v), cfg.levels))));
  if (cfg.sources.includes('hub')) jobs.push(db.query("SELECT v FROM kv WHERE k = 'lms_hub_courses' AND v IS NOT NULL ORDER BY random() LIMIT 20")
    .then(rows => rows.map(r => parse(r.v)).filter(QCore.hubFree).forEach(c => QCore.hubQuestions(c).slice(0, 40).forEach(x => take(x.ref, 'hub', x.q, cfg.levels)))));
  if (cfg.sources.includes('group')) jobs.push(db.query("SELECT v FROM kv WHERE k = 'lms_group_posts' AND v IS NOT NULL AND json_extract(v, '$.kind') = 'quiz' ORDER BY random() LIMIT 30")
    .then(rows => { const now = Date.now(); rows.map(r => parse(r.v)).filter(p => p && !p.deleted && QCore.groupQuizClosed(p, now)).forEach(p => QCore.groupQuestions(p).forEach(x => take(x.ref, 'group', x.q, cfg.levels))); }));
  await Promise.all(jobs);
  return out;
}

/** Soal untuk dikirim ke peramban: tanpa kunci; pilihan diacak per tantangan. */
function quizChallengeQuestion(q) {
  const perm = q.options.map((_, i) => i);
  for (let i = perm.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  return {
    pub: { id: q.ref, text: q.text, options: perm.map(i => q.options[i]), subtest: q.subtest || '', difficulty: q.difficulty || 'mudah', source: (QCore.SOURCES[q.src] || {}).label || '' },
    secret: { ref: q.ref, key: perm.indexOf(q.key) }
  };
}

async function login(db, req, body) {
  const username = str(body.username, 120).trim();
  const password = str(body.password, 200);
  const role = str(body.role, 20);
  if (!username || !password) throw bad('Username dan password wajib diisi.');
  const now = Date.now();
  const ip = security.clientIp(req);
  const uKey = 'login:u:' + username.toLowerCase();
  const ipKey = 'login:ip:' + ip;
  const [uState, ipState, quizState] = await Promise.all([
    security.throttleState(db, uKey, now), security.throttleState(db, ipKey, now),
    security.throttleState(db, 'quiz:u:' + username.toLowerCase(), now)
  ]);
  const locked = Math.max(uState.lockedFor, ipState.lockedFor);
  if (locked > 0) return { ok: false, error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${Math.ceil(locked / 60000)} menit.` };

  const user = await store.findUserByUsername(db, username);
  const auth = user ? await db.query('SELECT hash FROM auth WHERE user_id = ?', [user.id]) : [];
  // Akun tidak ada tetap menjalankan scrypt agar waktu respons tidak membocorkan username.
  const hash = auth.length ? auth[0].hash : store.DUMMY_HASH;
  const good = !!(await security.verifyPassword(password, hash)) && !!(user && auth.length);
  if (!good) {
    await Promise.all([
      security.throttleFail(db, uKey, { limit: 8, windowMs: 15 * 60000, lockMs: 15 * 60000 }, now),
      security.throttleFail(db, ipKey, { limit: 40, windowMs: 15 * 60000, lockMs: 15 * 60000 }, now)
    ]);
    // Hanya akun yang benar-benar ada (tebakan username acak tidak memenuhi riwayat).
    if (user && auth.length) {
      const id = 'au_' + AuditCatalog.hash('fail|' + user.id + '|' + Math.floor(now / AuditCatalog.WINDOW_MS));
      await logAuth(db, user, 'auth.fail', 'Percobaan masuk gagal (password salah)', { id, detailFor: (n) => `Percobaan masuk gagal (password salah) ${n}×` });
    }
    return { ok: false, error: 'Username atau password salah.' };
  }
  await security.throttleClear(db, uKey);
  if (role && user.role !== role) {
    return { ok: false, error: `Akun ini terdaftar sebagai ${ROLE_LABELS[user.role] || user.role}, bukan ${ROLE_LABELS[role] || role}.` };
  }
  if ((user.status || 'Aktif') === 'Dikeluarkan') return { ok: false, error: 'Akun ini sudah tidak aktif. Hubungi admin.' };

  const quiz = await loginQuizConfig(db);
  if (quiz.enabled && quiz.roles.includes(user.role)) {
    if (quizState.lockedFor > 0) return { ok: false, error: `Terlalu banyak jawaban salah. Coba lagi dalam ${Math.ceil(quizState.lockedFor / 1000)} detik.` };
    const pool = await loginQuestionPool(db, quiz);
    if (pool.length) {
      const pick = quizChallengeQuestion(pool[crypto.randomInt(pool.length)]);
      const challenge = security.randomId('lq');
      const data = { userId: user.id, username: user.username, left: quiz.attempts, used: [pick.secret.ref], cur: pick.secret };
      await db.run([
        { sql: 'DELETE FROM challenges WHERE expires_at < ?', args: [now] },
        { sql: 'INSERT INTO challenges (id, user_id, data, expires_at) VALUES (?, ?, ?, ?)', args: [challenge, user.id, JSON.stringify(data), now + 10 * 60000] }
      ]);
      return { ok: true, quiz: { challenge, question: pick.pub, left: quiz.attempts, name: user.name || user.username } };
    }
  }
  const s = await createSession(db, user, req);
  return { ok: true, token: s.token, expiresAt: s.expiresAt, user: publicUser(user) };
}

async function quizAnswer(db, req, body) {
  const id = str(body.challenge, 80);
  const pick = int(body.pick, -1);
  const now = Date.now();
  const rows = await db.query('SELECT data, expires_at FROM challenges WHERE id = ?', [id]);
  if (!rows.length || !(Number(rows[0].expires_at) > now)) return { ok: false, done: true, error: 'Sesi verifikasi berakhir. Silakan masuk lagi.' };
  const data = parse(rows[0].data) || {};
  const user = await store.getRecord(db, 'lms_users', data.userId);
  if (!user || (user.status || 'Aktif') === 'Dikeluarkan') {
    await db.run([{ sql: 'DELETE FROM challenges WHERE id = ?', args: [id] }]);
    return { ok: false, done: true, error: 'Akun tidak dapat digunakan. Hubungi admin.' };
  }
  const cur = data.cur && Number.isInteger(data.cur.key) ? data.cur : null;
  const pass = async () => {
    await db.run([{ sql: 'DELETE FROM challenges WHERE id = ?', args: [id] }]);
    await security.throttleClear(db, 'quiz:u:' + String(user.username || '').toLowerCase());
    const s = await createSession(db, user, req);
    return { ok: true, token: s.token, expiresAt: s.expiresAt, user: publicUser(user) };
  };
  if (!cur) {                                            // tantangan rusak/format lama: minta masuk ulang, jangan meloloskan
    await db.run([{ sql: 'DELETE FROM challenges WHERE id = ?', args: [id] }]);
    return { ok: false, done: true, error: 'Sesi verifikasi berakhir. Silakan masuk lagi.' };
  }
  if (pick === cur.key) return pass();
  const left = (Number(data.left) || 1) - 1;
  if (left <= 0) {
    await db.run([{ sql: 'DELETE FROM challenges WHERE id = ?', args: [id] }]);
    await security.throttleLock(db, 'quiz:u:' + String(user.username || '').toLowerCase(), QUIZ_COOLDOWN, now);
    return { ok: false, done: true, error: 'Kesempatan menjawab habis. Silakan coba masuk lagi dalam 1 menit.' };
  }
  // Kunci tidak dikirim balik: soal dari Bank Soal/kuis tidak boleh bocor lewat gerbang login.
  const used = Array.isArray(data.used) ? data.used : [];
  const fresh = await loginQuestionPool(db, await loginQuizConfig(db), used);
  if (!fresh.length) return pass();                      // bank soal terlalu sedikit: jangan kunci pengguna
  const next = quizChallengeQuestion(fresh[crypto.randomInt(fresh.length)]);
  const nextData = Object.assign({}, data, { left, cur: next.secret, used: used.concat([next.secret.ref]).slice(-50) });
  await db.run([{ sql: 'UPDATE challenges SET data = ? WHERE id = ?', args: [JSON.stringify(nextData), id] }]);
  return { ok: false, done: false, left, question: next.pub };
}

/* ============================ REGISTER ============================ */
async function register(db, req, body) {
  const name = str(body.name, 120).trim();
  const email = str(body.email, 160).trim();
  const username = str(body.username, 60).trim();
  const password = str(body.password, 200);
  if (!name || !email || !username || !password) return { ok: false, error: 'Semua field wajib diisi.' };
  if (password.length < 6) return { ok: false, error: 'Password minimal 6 karakter.' };
  if (!/^\S{3,40}$/.test(username)) return { ok: false, error: 'Username 3–40 karakter tanpa spasi.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Format email tidak valid.' };
  const now = Date.now();
  const ipKey = 'register:ip:' + security.clientIp(req);
  const st = await security.throttleState(db, ipKey, now);
  if (st.lockedFor > 0) return { ok: false, error: 'Terlalu banyak pendaftaran dari jaringan ini. Coba lagi nanti.' };
  const hash = await security.hashPassword(password);
  const vault = await store.vaultKey(db);
  const user = {
    id: security.randomId('u'), role: 'siswa', name, email, username, kelas: '', status: 'Aktif',   // kelas utama ditetapkan admin (bukan pilihan mentee)
    targetUniv: str(body.targetUniv, 160).trim(), targetMajor: str(body.targetMajor, 160).trim(), phone: str(body.phone, 40).trim(),
    birthDate: '', photo: '', religion: '', streakShare: false, createdAt: now
  };
  const notif = {
    id: security.randomId('not'), userId: user.id, type: 'info', icon: '🎉', read: false, createdAt: now,
    title: 'Selamat datang di LMS Rubela!',
    body: 'Lengkapi profil dan mulai jelajahi kelas untuk menggapai kampus impianmu.', link: 'browse'
  };
  const { tx, rows } = await db.begin([
    "UPDATE meta SET value = value WHERE name = 'ver'",
    "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
    { sql: "SELECT id FROM kv WHERE k = 'lms_users' AND v IS NOT NULL AND lower(json_extract(v, '$.username')) = ?", args: [username.toLowerCase()] }
  ]);
  if (rows[2].length) { await tx.rollback(); return { ok: false, error: 'Username sudah dipakai.' }; }
  let ver = Number(rows[1][0] && rows[1][0].v) || 0;
  const put = (k, id, v) => { ver++; return { sql: 'INSERT INTO kv (k, id, v, ver, seq, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)', args: [k, id, JSON.stringify(v), ver, ver, now, user.id] }; };
  await tx.commit([
    put('lms_users', user.id, user),
    put('lms_notifications', notif.id, notif),
    { sql: 'INSERT INTO auth (user_id, hash, updated_at) VALUES (?, ?, ?)', args: [user.id, hash, now] },
    { sql: 'INSERT INTO auth_vault (user_id, enc, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET enc = excluded.enc, updated_at = excluded.updated_at', args: [user.id, security.vaultEncrypt(vault.key, password), now] },
    { sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] }
  ]);
  await security.throttleFail(db, ipKey, { limit: 10, windowMs: 3600000, lockMs: 3600000 }, now);
  const s = await createSession(db, user, req);
  return { ok: true, token: s.token, expiresAt: s.expiresAt, user: publicUser(user) };
}

/* ============================ SESSION ============================ */
async function logout(db, req) {
  const token = bearer(req);
  if (!token) return { ok: true };
  const th = security.sha256(token);
  const rows = await db.query('SELECT user_id FROM sessions WHERE token_hash = ?', [th]);
  await db.run([{ sql: 'DELETE FROM sessions WHERE token_hash = ?', args: [th] }]);
  const user = rows.length ? await store.getRecord(db, 'lms_users', rows[0].user_id) : null;
  if (user) await logAuth(db, user, 'auth.logout', 'Keluar dari LMS');
  return { ok: true };
}

/** Cocokkan password akun yang sedang masuk (verifikasi identitas / perbandingan kode F2). */
async function verify(db, req, body) {
  const { user } = await requireUser(db, req);
  const purpose = body.purpose === 'compare' ? 'compare' : 'identity';
  const now = Date.now();
  const key = 'verify:' + purpose + ':' + user.id;
  const st = await security.throttleState(db, key, now);
  if (st.lockedFor > 0) return { ok: false, error: `Terlalu banyak percobaan. Tunggu ${Math.ceil(st.lockedFor / 1000)} detik.` };
  const rows = await db.query('SELECT hash FROM auth WHERE user_id = ?', [user.id]);
  const match = !!(rows.length && await security.verifyPassword(str(body.password, 200), rows[0].hash));
  if (purpose === 'identity') {
    if (!match) await security.throttleFail(db, key, { limit: 5, windowMs: 10 * 60000, lockMs: 5 * 60000 }, now);
    else await security.throttleClear(db, key);
  } else {
    await security.throttleFail(db, key, { limit: 30, windowMs: 10 * 60000, lockMs: 5 * 60000 }, now);
  }
  return { ok: true, match };
}

/* ============================ BRANKAS PASSWORD (admin) ============================
 * mode 'status' → id mana saja yang passwordnya tersimpan (tanpa membuka isinya).
 * mode 'reveal' → admin memasukkan ulang passwordnya sendiri, lalu password akun
 *                 non-admin yang diminta dibuka. Salah 5× dalam 10 menit → dikunci 5 menit. */
async function pwVault(db, req, body) {
  const { user } = await requireUser(db, req);
  if (user.role !== 'admin') throw new HttpError(403, 'Hanya admin yang dapat melihat password akun.');
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(x => str(x, 200)).filter(Boolean).slice(0, 500);
  const vault = await store.vaultKey(db);
  if (!ids.length) return { ok: true, passwords: {}, stored: [], source: vault.source };
  const qs = ids.map(() => '?').join(',');
  const [vrows, urows] = await db.run([
    { sql: `SELECT user_id, enc FROM auth_vault WHERE user_id IN (${qs})`, args: ids },
    { sql: `SELECT id, json_extract(v, '$.role') AS r FROM kv WHERE k = 'lms_users' AND v IS NOT NULL AND id IN (${qs})`, args: ids }
  ]);
  const roleOf = new Map(urows.map(r => [r.id, r.r]));
  const rows = vrows.filter(r => roleOf.has(r.user_id) && roleOf.get(r.user_id) !== 'admin');
  if (body.mode !== 'reveal') return { ok: true, stored: rows.map(r => r.user_id), source: vault.source };

  const now = Date.now();
  const key = 'verify:vault:' + user.id;
  const st = await security.throttleState(db, key, now);
  if (st.lockedFor > 0) return { ok: false, error: `Terlalu banyak percobaan. Tunggu ${Math.ceil(st.lockedFor / 1000)} detik.` };
  const auth = await db.query('SELECT hash FROM auth WHERE user_id = ?', [user.id]);
  const match = !!(auth.length && await security.verifyPassword(str(body.password, 200), auth[0].hash));
  if (!match) {
    await security.throttleFail(db, key, { limit: 5, windowMs: 10 * 60000, lockMs: 5 * 60000 }, now);
    return { ok: false, code: 'bad_password', error: 'Password admin salah.' };
  }
  await security.throttleClear(db, key);
  const passwords = {};
  const broken = [];
  rows.forEach(r => {
    const pw = security.vaultDecrypt(vault.key, r.enc);
    if (pw == null) broken.push(r.user_id); else passwords[r.user_id] = pw;
  });
  return { ok: true, passwords, broken, source: vault.source };
}

/* ============================ ULASAN SESI (anonim) ============================
 * Ulasan dikirim sendirian (bukan bersama antrean sinkron lain) agar urutan versinya
 * tidak berdampingan dengan data lain milik pengirim yang terlihat tutor/admin. */
async function sessionReview(db, req, body) {
  const token = bearer(req);
  if (!token) throw unauthorized();
  const changes = normalizeChanges([body.change]);
  if (changes.length !== 1 || changes[0].k !== 'lms_session_reviews') throw bad('Ulasan tidak valid.');
  const out = await applyChanges(db, req, security.sha256(token), changes, Date.now(), null, { isolated: true });
  return { ok: true, applied: out.applied, rejected: out.rejected };
}

/* ============================ RESET PROGRAM GAMIFIKASI (admin) ============================
 * Menghapus progres mentee (Streak & XP, Arena, Game Battle, opsional Ruang Belajar) di server
 * dalam satu transaksi: setiap baris menjadi tombstone ber-versi baru sehingga semua perangkat
 * ikut menghapus saat sinkron. Batas reset (gamiResetAt) ditulis bersamaan, sehingga perangkat
 * yang masih menyimpan data lama tidak dapat mengirimnya kembali (lihat rules.gamiProblem).
 * Wajib memasukkan ulang password admin (dibatasi 5 percobaan / 10 menit). */
async function gamiReset(db, req, body) {
  const { user, tokenHash } = await requireUser(db, req);
  if (user.role !== 'admin') throw new HttpError(403, 'Hanya admin yang dapat mereset progres mentee.');
  const scopes = [...new Set((Array.isArray(body.scopes) ? body.scopes : []).map(x => str(x, 20)))].filter(s => catalog.GAMI_SCOPES[s]);
  if (!scopes.length) return { ok: false, error: 'Pilih minimal satu bagian yang direset.' };
  const now = Date.now();
  const tkey = 'verify:gamireset:' + user.id;
  const st = await security.throttleState(db, tkey, now);
  if (st.lockedFor > 0) return { ok: false, error: `Terlalu banyak percobaan. Tunggu ${Math.ceil(st.lockedFor / 1000)} detik.` };
  const auth = await db.query('SELECT hash FROM auth WHERE user_id = ?', [user.id]);
  if (!(auth.length && await security.verifyPassword(str(body.password, 200), auth[0].hash))) {
    await security.throttleFail(db, tkey, { limit: 5, windowMs: 10 * 60000, lockMs: 5 * 60000 }, now);
    return { ok: false, code: 'bad_password', error: 'Password admin salah.' };
  }
  await security.throttleClear(db, tkey);

  const keys = scopes.flatMap(s => catalog.GAMI_SCOPES[s].keys);
  const inKeys = keys.map(() => '?').join(',');
  const { tx, rows } = await db.begin([
    "UPDATE meta SET value = value WHERE name = 'ver'",
    "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
    sessionStmt(tokenHash),
    { sql: `SELECT COUNT(*) AS n FROM kv WHERE k IN (${inKeys}) AND v IS NOT NULL`, args: keys },
    "SELECT v, seq FROM kv WHERE k = 'lms_settings' AND id = 'gamiResetAt'"
  ]);
  try {
    if (!userFromSessionRows(rows[2], now)) throw unauthorized();
    let ver = Number(rows[1][0] && rows[1][0].v) || 0;
    const n = Number(rows[3][0] && rows[3][0].n) || 0;
    const prevMap = rows[4][0] ? parse(rows[4][0].v) : null;
    const map = {};
    Object.keys(catalog.GAMI_SCOPES).forEach(k => { map[k] = prevMap && typeof prevMap === 'object' ? Math.max(0, Number(prevMap[k]) || 0) : 0; });
    scopes.forEach(s => { map[s] = now; });
    const base = ver;
    ver += n;
    const writes = [{
      // Tombstone untuk setiap baris; versi berurutan unik (base+1 … base+n) agar tertarik oleh semua perangkat.
      sql: `UPDATE kv SET v = NULL, ver = ? + r.n, updated_at = ?, updated_by = ?
            FROM (SELECT k AS kk, id AS ii, ROW_NUMBER() OVER (ORDER BY k, id) AS n FROM kv WHERE k IN (${inKeys}) AND v IS NOT NULL) AS r
            WHERE kv.k = r.kk AND kv.id = r.ii`,
      args: [base, now, user.id].concat(keys)
    }];
    const put = (k, id, value, seq) => {
      ver++;
      writes.push({
        sql: `INSERT INTO kv (k, id, v, ver, seq, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(k, id) DO UPDATE SET v = excluded.v, ver = excluded.ver, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        args: [k, id, JSON.stringify(value), ver, seq || ver, now, user.id]
      });
    };
    put('lms_settings', 'gamiResetAt', map, rows[4][0] ? Number(rows[4][0].seq) : 0);
    const label = scopes.map(s => catalog.GAMI_SCOPES[s].label).join(', ');
    const logId = security.randomId('act');
    put('lms_activity_log', logId, { id: logId, at: now, actorId: user.id, actorName: user.name || user.username || '', actorRole: 'admin',
      action: 'gami.reset', detail: `Mereset progres mentee: ${label} (${n} data)`, targetId: null });
    writes.push({ sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] });
    await tx.commit(writes);
    return { ok: true, removed: n, resetAt: map, scopes };
  } catch (e) {
    await tx.rollback();
    throw e;
  }
}

/* ============================ SYNC ============================ */
function normalizeChanges(list) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw bad('Format perubahan tidak valid.');
  if (list.length > 2000) throw bad('Terlalu banyak perubahan dalam satu permintaan.');
  const seen = new Map();
  list.forEach((c, i) => {
    if (!c || typeof c !== 'object') throw bad('Perubahan #' + i + ' tidak valid.');
    const k = str(c.k, 80);
    const id = str(c.id, 200);
    if (!catalog.has(k) || !id) throw bad('Kunci data tidak dikenal: ' + k);
    const op = c.op;
    if (!['put', 'patch', 'del'].includes(op)) throw bad('Operasi tidak dikenal.');
    const meta = catalog.info(k);
    if (op === 'patch' && meta.type !== catalog.RECORDS) throw bad('Patch hanya untuk record.');
    const payload = op === 'put' ? c.v : (op === 'patch' ? { set: c.set, unset: c.unset } : null);
    if (op !== 'del' && JSON.stringify(payload == null ? null : payload).length > catalog.MAX_RECORD_BYTES) {
      throw bad('Data terlalu besar untuk disimpan (' + k + ').');
    }
    if (op === 'patch' && (typeof c.set !== 'object' || c.set == null || Array.isArray(c.set))) throw bad('Patch tidak valid.');
    seen.set(k + '\u0001' + id, { k, id, op, v: c.v, set: c.set || {}, unset: Array.isArray(c.unset) ? c.unset.map(String) : [] });
  });
  return [...seen.values()];
}

function mergeChange(change, before) {
  if (change.op === 'del') return { after: null };
  if (change.op === 'put') return { after: change.v === undefined ? null : change.v };
  if (before == null) return { gone: true };
  const after = Object.assign({}, before, change.set);
  change.unset.forEach(f => { delete after[f]; });
  return { after };
}

function sanitizePresence(p) {
  if (!p || typeof p !== 'object') return null;
  const tab = str(p.tab, 60);
  if (!/^[A-Za-z0-9_-]{4,60}$/.test(tab)) return null;
  if (p.gone) return { tab, gone: true };
  const data = {
    page: str(p.page, 60), visibility: p.visibility === 'hidden' ? 'hidden' : 'visible',
    idle: Math.max(0, Math.min(86400000, int(p.idle, 0))), browser: str(p.browser, 30), os: str(p.os, 30), device: str(p.device, 30)
  };
  // Kesehatan koneksi tab (js/safe-save.js): antrean belum terkirim & riwayat putus sambung.
  if (p.net && typeof p.net === 'object') {
    const n = (v, max) => Math.max(0, Math.min(max, int(v, 0)));
    data.net = { pending: n(p.net.pending, 100000), drops: n(p.net.drops, 10000), offlineMs: n(p.net.offlineMs, 7 * 86400000), lastDropAt: n(p.net.lastDropAt, 9e15) };
  }
  return { tab, data };
}

function presenceStmts(tokenHash, pres, now) {
  const out = [];
  if (pres && pres.gone) {
    out.push({ sql: 'DELETE FROM presence WHERE tab = ? AND user_id = (SELECT user_id FROM sessions WHERE token_hash = ?)', args: [pres.tab, tokenHash] });
  } else if (pres) {
    out.push({
      sql: `INSERT INTO presence (user_id, tab, data, last_seen)
            SELECT s.user_id, ?, ?, ? FROM sessions s WHERE s.token_hash = ? AND s.expires_at > ?
            ON CONFLICT(user_id, tab) DO UPDATE SET data = excluded.data, last_seen = excluded.last_seen`,
      args: [pres.tab, JSON.stringify(pres.data), now, tokenHash, now]
    });
  }
  out.push({
    sql: `SELECT p.user_id, p.tab, p.data, p.last_seen, json_extract(u.v, '$.role') AS role
          FROM presence p LEFT JOIN kv u ON u.k = 'lms_users' AND u.id = p.user_id WHERE p.last_seen > ?`,
    args: [now - PRESENCE_TTL]
  });
  out.push({
    sql: 'UPDATE sessions SET last_seen = ?, expires_at = ? WHERE token_hash = ? AND last_seen < ?',
    args: [now, now + SESSION_DAYS * 86400000, tokenHash, now - 10 * 60000]
  });
  return out;
}

function presenceFor(ctx, rows) {
  // Siswa melihat sesama siswa yang online (untuk mencari lawan Game Battle), tanpa detail perangkat.
  return (rows || []).filter(r => ctx.isStaff || r.user_id === ctx.id || (ctx.role === 'siswa' && r.role === 'siswa')).map(r => {
    const d = parse(r.data) || {};
    const base = { tabId: r.tab, userId: r.user_id, lastSeen: Number(r.last_seen) };
    if (ctx.isStaff || r.user_id === ctx.id) return Object.assign(base, d);
    return Object.assign(base, {
      page: d.page === 'game-battle' ? 'game-battle' : 'lainnya', visibility: d.visibility === 'hidden' ? 'hidden' : 'visible',
      idle: Math.max(0, int(d.idle, 0)), browser: '', os: '', device: ''
    });
  });
}

function pullMetaStmt(cursor, full, snap) {
  // Tarik penuh halaman pertama: tanpa tombstone. Halaman berikutnya: tombstone setelah snapshot.
  const floor = full ? (cursor === 0 ? null : snap) : -1;
  if (floor === null) {
    return { sql: 'SELECT k, id, ver, length(v) AS sz FROM kv WHERE ver > ? AND v IS NOT NULL ORDER BY ver LIMIT ?', args: [cursor, PULL_ROWS] };
  }
  return { sql: 'SELECT k, id, ver, CASE WHEN v IS NULL THEN 0 ELSE length(v) END AS sz FROM kv WHERE ver > ? AND (v IS NOT NULL OR ver > ?) ORDER BY ver LIMIT ?', args: [cursor, floor, PULL_ROWS] };
}

async function teacherStudents(db, teacherId) {
  const rows = await db.query("SELECT k, v FROM kv WHERE k IN ('lms_courses', 'lms_enrollments') AND v IS NOT NULL");
  const courses = new Set();
  const enroll = [];
  rows.forEach(r => {
    const v = parse(r.v);
    if (!v) return;
    if (r.k === 'lms_courses') {
      const ids = Array.isArray(v.teacherIds) && v.teacherIds.length ? v.teacherIds : (v.teacherId ? [v.teacherId] : []);
      if (ids.includes(teacherId)) courses.add(v.id);
    } else enroll.push(v);
  });
  return new Set(enroll.filter(e => courses.has(e.courseId)).map(e => e.studentId));
}

/* ---------- Grup Belajar: rujukan ringkas untuk aturan & nudge ---------- */
const GROUP_KEYS = new Set(['lms_groups', 'lms_group_posts', 'lms_group_answers']);
const GROUP_REF_SQL = "SELECT id, json_extract(v, '$.memberIds') AS m, json_extract(v, '$.tutorIds') AS t, json_extract(v, '$.archived') AS a, json_extract(v, '$.createdBy') AS c FROM kv WHERE k = 'lms_groups' AND v IS NOT NULL";
const GROUP_POST_COLS = "json_extract(v, '$.groupId') AS g, json_extract(v, '$.kind') AS kd, json_extract(v, '$.deleted') AS d, json_extract(v, '$.quiz.dueAt') AS due";
const jsonIds = (raw) => { try { const a = typeof raw === 'string' ? JSON.parse(raw) : raw; return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } };
function groupRef(r) {
  return { id: r.id, memberIds: jsonIds(r.m), tutorIds: jsonIds(r.t), archived: r.a === 1 || r.a === true || r.a === 'true', createdBy: r.c || null };
}
function groupPostRef(r) {
  return { groupId: r.g, kind: r.kd, deleted: r.d === 1 || r.d === true || r.d === 'true', dueAt: r.due == null ? null : Number(r.due) || null };
}
/** Penerima sinyal realtime untuk perubahan grup: anggota, tutor, dan pembuat grup. Rujukan ikut diperbarui. */
function groupNudge(ctx, k, id, value, before, targets) {
  const refs = ctx.refs || {};
  const add = (g) => { if (!g) return; (g.memberIds || []).concat(g.tutorIds || [], g.createdBy ? [g.createdBy] : []).forEach(u => { if (typeof u === 'string') targets.add(u); }); };
  if (k === 'lms_groups') {
    add(before); add(value);
    if (refs.groups) {
      if (value) refs.groups.set(id, { id, memberIds: (value.memberIds || []).map(String), tutorIds: (value.tutorIds || []).map(String), archived: !!value.archived, createdBy: value.createdBy || null });
      else refs.groups.delete(id);
      ctx.groupAccess = rules.groupAccessFrom([...refs.groups.values()], ctx.id);
    }
    return;
  }
  const rec = value || before;
  const g = refs.groups && refs.groups.get(rec.groupId);
  if (k === 'lms_group_posts') {
    add(g);
    if (refs.groupPosts && value) refs.groupPosts.set(id, { groupId: value.groupId, kind: value.kind, deleted: !!value.deleted, dueAt: value.quiz && value.quiz.dueAt ? Number(value.quiz.dueAt) : null });
    return;
  }
  // Jawaban kuis: hanya saat dikirim/diatur ulang (bukan draf), ke tutor & pembuat grup serta pemiliknya.
  if (value && !value.submittedAt) return;
  if (g) (g.tutorIds || []).concat(g.createdBy ? [g.createdBy] : []).forEach(u => targets.add(u));
  if (typeof rec.userId === 'string') targets.add(rec.userId);
}

/** Pilih baris pull sampai batas ukuran lalu ambil nilainya. */
async function fetchPull(db, ctx, metaRows, cursor, full, snap) {
  if (!metaRows.length) return { records: [], cursor, more: false };
  let bytes = 0, cut = metaRows[0].ver;
  for (const r of metaRows) {
    if (bytes > 0 && bytes + (Number(r.sz) || 0) > PULL_BYTES) break;
    bytes += Number(r.sz) || 0;
    cut = r.ver;
  }
  const more = metaRows.length >= PULL_ROWS || cut < metaRows[metaRows.length - 1].ver;
  const floor = full ? (cursor === 0 ? null : snap) : -1;
  const rows = floor === null
    ? await db.query('SELECT k, id, v, ver, seq FROM kv WHERE ver > ? AND ver <= ? AND v IS NOT NULL ORDER BY ver', [cursor, cut])
    : await db.query('SELECT k, id, v, ver, seq FROM kv WHERE ver > ? AND ver <= ? AND (v IS NOT NULL OR ver > ?) ORDER BY ver', [cursor, cut, floor]);
  if (ctx.role === 'guru' && !ctx.teacherStudents && rows.some(r => r.k === 'lms_payments')) {
    ctx.teacherStudents = await teacherStudents(db, ctx.id);
  }
  if (!ctx.isAdmin && !ctx.groupAccess && rows.some(r => r.k === 'lms_group_posts' || r.k === 'lms_group_answers')) {
    const groups = await db.query(GROUP_REF_SQL);
    ctx.groupAccess = rules.groupAccessFrom(groups.map(groupRef), ctx.id);
  }
  if (ctx.role === 'guru' && !ctx.hubTutorOf && rows.some(r => r.k === 'lms_hub_progress')) {
    const hubs = await db.query("SELECT id, json_extract(v, '$.tutorIds') AS tu FROM kv WHERE k = 'lms_hub_courses' AND v IS NOT NULL");
    ctx.hubTutorOf = new Set(hubs.filter(r => jsonIds(r.tu).includes(ctx.id)).map(r => r.id));
  }
  if (!ctx.isAdmin && !ctx.paidCourses && rows.some(r => r.k === 'lms_hub_courses')) {
    const paid = await db.query("SELECT json_extract(v, '$.courseId') AS c FROM kv WHERE k = 'lms_hub_payments' AND v IS NOT NULL AND json_extract(v, '$.studentId') = ? AND json_extract(v, '$.status') = 'approved'", [ctx.id]);
    ctx.paidCourses = new Set(paid.map(r => r.c));
  }
  const records = [];
  rows.forEach(r => {
    if (!catalog.has(r.k)) return;
    const v = r.v == null ? null : rules.present(ctx, r.k, r.id, parse(r.v));
    if (v === undefined) return;
    records.push({ k: r.k, id: r.id, v, ver: Number(r.ver), seq: Number(r.seq) });
  });
  return { records, cursor: Number(cut), more };
}

/* Naikkan saat aturan baca (rules.present) diperketat: setiap perangkat menarik ulang seluruh datanya
 * sekali sehingga salinan lokal yang kini tidak boleh dilihat (mis. kritik & saran milik orang lain) terhapus. */
const VIEW_REV = 'r21';
function viewSig(user) {
  const kids = Array.isArray(user.childIds) ? user.childIds.slice().sort().join(',') : '';
  return security.sha256(VIEW_REV + '|' + user.id + '|' + user.role + '|' + kids).slice(0, 12);
}

function chunk(list, n) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

async function sync(db, req, body) {
  const token = bearer(req);
  if (!token) throw unauthorized();
  const tokenHash = security.sha256(token);
  const now = Date.now();
  const cursor = Math.max(0, int(body.cursor, 0));
  const full = !!body.full;
  const snap = Math.max(0, int(body.snap, 0));
  const changes = normalizeChanges(body.changes);
  const pres = sanitizePresence(body.presence);
  const metaStmt = { sql: "SELECT name, value FROM meta WHERE name IN ('ver', 'purge_ver')" };

  let user, metaRows, presRows, verNow, purgeVer, applied = [], rejected = [], nudge = null;
  if (!changes.length) {
    const res = await db.run([sessionStmt(tokenHash), metaStmt, pullMetaStmt(cursor, full, snap)].concat(presenceStmts(tokenHash, pres, now)));
    user = userFromSessionRows(res[0], now);
    if (!user) throw unauthorized();
    const m = {};
    res[1].forEach(r => { m[r.name] = Number(r.value) || 0; });
    verNow = m.ver || 0; purgeVer = m.purge_ver || 0;
    metaRows = res[2];
    presRows = res[res.length - 2];
  } else {
    // Transaksi lain sedang menulis (kunci database) → coba lagi sebentar.
    let out;
    for (let attempt = 0; ; attempt++) {
      try {
        out = await applyChanges(db, req, tokenHash, changes, now, [metaStmt, pullMetaStmt(cursor, full, snap)].concat(presenceStmts(tokenHash, pres, now)));
        break;
      } catch (e) {
        const transient = e && !(e instanceof HttpError) && /BUSY|LOCKED|locked|busy|stream|baton/i.test(String(e.code) + ' ' + String(e.message));
        if (!transient || attempt >= 3) throw e;
        await new Promise(r => setTimeout(r, 150 * (attempt + 1) + Math.floor(Math.random() * 120)));
      }
    }
    user = out.user;
    applied = out.applied; rejected = out.rejected; nudge = out.nudge;
    if (out.createdNotifs && out.createdNotifs.length) {
      // Dikirim setelah commit (bukan di dalam transaksi) dengan tenggat singkat.
      try { await deliverPush(db, req, user, out.createdNotifs, now); } catch (e) { console.warn('[push]', e && e.message); }
    }
    const m = {};
    (out.after[0].rows || []).forEach(r => { m[r.name] = Number(r.value) || 0; });
    verNow = m.ver || 0; purgeVer = m.purge_ver || 0;
    metaRows = out.after[1].rows || [];
    presRows = (out.after[out.after.length - 2] || {}).rows || [];
  }
  const ctx = rules.makeCtx(user);
  if (cursor > 0 && purgeVer > cursor && !full) {
    return { ok: true, reset: true, now, me: publicUser(user), viewSig: viewSig(user), applied, rejected, nudge };
  }
  const pulled = await fetchPull(db, ctx, metaRows, cursor, full, full && cursor === 0 ? verNow : snap);
  if (Math.random() < 0.02) housekeeping(db, now).then(() => pruneAiChats(db, now)).then(() => audit.prune(db, now)).catch(() => {});
  return {
    ok: true, now, cursor: pulled.cursor, more: pulled.more, snap: full ? (cursor === 0 ? verNow : snap) : 0,
    records: pulled.records, applied, rejected, nudge,
    presence: presenceFor(ctx, presRows), me: publicUser(rules.present(ctx, 'lms_users', user.id, user)), viewSig: viewSig(user)
  };
}

async function housekeeping(db, now) {
  const old = now - 45 * 86400000;
  const [maxRows] = await db.run([{ sql: 'SELECT MAX(ver) AS m FROM kv WHERE v IS NULL AND updated_at < ?', args: [old] }]);
  const m = Number(maxRows[0] && maxRows[0].m) || 0;
  const stmts = [
    { sql: 'DELETE FROM sessions WHERE expires_at < ?', args: [now] },
    { sql: 'DELETE FROM presence WHERE last_seen < ?', args: [now - 86400000] },
    { sql: 'DELETE FROM challenges WHERE expires_at < ?', args: [now] },
    { sql: 'DELETE FROM throttle WHERE locked_until < ? AND window_start < ?', args: [now, now - 86400000] },
    { sql: 'DELETE FROM push_subs WHERE fails >= 8 OR (updated_at < ? AND (last_ok IS NULL OR last_ok < ?))', args: [now - 120 * 86400000, now - 120 * 86400000] }
  ];
  if (m) {
    stmts.push({ sql: 'DELETE FROM kv WHERE v IS NULL AND ver <= ?', args: [m] });
    stmts.push({ sql: "INSERT INTO meta (name, value) VALUES ('purge_ver', ?) ON CONFLICT(name) DO UPDATE SET value = CASE WHEN CAST(meta.value AS INTEGER) < CAST(excluded.value AS INTEGER) THEN excluded.value ELSE meta.value END", args: [String(m)] });
  }
  await db.run(stmts);
}

/**
 * Terapkan perubahan klien di dalam satu transaksi (kunci tulis diambil di
 * awal sehingga tidak ada lost update antar-perangkat).
 */
async function applyChanges(db, req, tokenHash, changes, now, afterStmts, opts) {
  const o = opts || {};
  // Hash password lebih dulu (di luar kunci tulis) supaya transaksi singkat.
  const pwHashes = new Map();
  for (const c of changes) {
    if (c.k !== 'lms_users' || c.op === 'del') continue;
    const pw = c.op === 'put' ? (c.v && c.v.password) : c.set.password;
    if (typeof pw === 'string' && pw.length >= 6 && pw.length <= 200) pwHashes.set(c.id, await security.hashPassword(pw));
  }
  // Kunci brankas password (salinan terenkripsi untuk dilihat admin) — hanya bila ada password baru.
  const vault = pwHashes.size ? await store.vaultKey(db) : null;

  const byKey = new Map();
  changes.forEach(c => { if (!byKey.has(c.k)) byKey.set(c.k, []); byKey.get(c.k).push(c.id); });
  const reads = [];
  byKey.forEach((ids, k) => chunk(ids, 200).forEach(part => reads.push({
    sql: `SELECT k, id, v, ver, seq FROM kv WHERE k = ? AND id IN (${part.map(() => '?').join(',')})`, args: [k].concat(part)
  })));
  const touchesUsers = byKey.has('lms_users');
  const deletedUsers = changes.filter(c => c.k === 'lms_users' && c.op === 'del').map(c => c.id);
  const head = [
    "UPDATE meta SET value = value WHERE name = 'ver'",
    "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
    sessionStmt(tokenHash)
  ];
  const idxUsers = head.length + reads.length;
  const extra = [];
  if (touchesUsers) {
    extra.push("SELECT id, lower(json_extract(v, '$.username')) AS u, json_extract(v, '$.role') AS r, json_extract(v, '$.status') AS s FROM kv WHERE k = 'lms_users' AND v IS NOT NULL");
  }
  if (deletedUsers.length) {
    const qs = deletedUsers.map(() => '?').join(',');
    extra.push({
      sql: `SELECT k, id, v, ver, seq FROM kv WHERE k IN ('lms_messages', 'lms_notifications') AND v IS NOT NULL AND (
              json_extract(v, '$.userId') IN (${qs}) OR json_extract(v, '$.senderId') IN (${qs}) OR json_extract(v, '$.receiverId') IN (${qs}))`,
      args: deletedUsers.concat(deletedUsers, deletedUsers)
    });
  }
  // Rujukan course berbayar: ringkasan semua course + pembayaran milik pengirim (validasi pembayaran & progres).
  let idxRefs = -1;
  if (byKey.has('lms_hub_payments') || byKey.has('lms_hub_progress')) {
    idxRefs = head.length + reads.length + extra.length;
    extra.push("SELECT id, json_extract(v, '$.accessType') AS t, json_extract(v, '$.price') AS p, json_extract(v, '$.active') AS a, json_extract(v, '$.tutorIds') AS tu FROM kv WHERE k = 'lms_hub_courses' AND v IS NOT NULL");
    extra.push({
      sql: "SELECT id, json_extract(v, '$.courseId') AS c, json_extract(v, '$.status') AS s FROM kv WHERE k = 'lms_hub_payments' AND v IS NOT NULL AND json_extract(v, '$.studentId') = (SELECT user_id FROM sessions WHERE token_hash = ?)",
      args: [tokenHash]
    });
  }
  // Rujukan ujian untuk percobaan baru (aturan remedial: peserta, jadwal, sakelar admin).
  let idxCbtRefs = -1;
  const attemptCbtIds = [...new Set(changes.filter(c => c.k === 'lms_cbt_attempts' && c.op === 'put' && c.v && typeof c.v.cbtId === 'string')
    .map(c => c.v.cbtId.slice(0, 200)))].slice(0, 200);
  if (attemptCbtIds.length) {
    idxCbtRefs = head.length + reads.length + extra.length;
    extra.push({
      sql: `SELECT id, json_extract(v, '$.remedialOf') AS r, json_extract(v, '$.targetStudentIds') AS t,
              json_extract(v, '$.startAt') AS s, json_extract(v, '$.endAt') AS e,
              json_extract(v, '$.kind') AS kd, json_extract(v, '$.status') AS st, json_extract(v, '$.publishAt') AS pa,
              json_extract(v, '$.extensions.' || json_quote((SELECT user_id FROM sessions WHERE token_hash = ?))) AS ex
            FROM kv WHERE k = 'lms_cbts' AND v IS NOT NULL AND id IN (${attemptCbtIds.map(() => '?').join(',')})`,
      args: [tokenHash].concat(attemptCbtIds)
    });
    extra.push("SELECT v FROM kv WHERE k = 'lms_settings' AND id = 'remedialEnabled'");
  }
  // Rujukan tugas untuk jawaban mentee: batas waktu & susulan milik mentee ini.
  // Perubahan dikirim utuh (put) atau sebagian (patch); untuk patch, tugasnya diambil dari jawaban tersimpan.
  let idxAsgRefs = -1;
  const subChanges = changes.filter(c => c.k === 'lms_submissions' && c.op !== 'del').slice(0, 200);
  const asgIds = [...new Set(subChanges.map(c => (c.op === 'put' ? c.v && c.v.assignmentId : c.set.assignmentId)).filter(x => typeof x === 'string').map(x => x.slice(0, 200)))];
  const patchedSubs = subChanges.filter(c => c.op === 'patch').map(c => c.id);
  if (subChanges.length) {
    idxAsgRefs = head.length + reads.length + extra.length;
    extra.push({
      sql: `SELECT id, json_extract(v, '$.dueDate') AS d, json_extract(v, '$.dueHasTime') AS h, json_extract(v, '$.mode') AS m,
              json_extract(v, '$.maxScore') AS mx,
              json_extract(v, '$.extensions.' || json_quote((SELECT user_id FROM sessions WHERE token_hash = ?))) AS ex
            FROM kv WHERE k = 'lms_assignments' AND v IS NOT NULL AND (id IN (${asgIds.map(() => '?').join(',') || "''"})
              OR id IN (SELECT json_extract(v, '$.assignmentId') FROM kv WHERE k = 'lms_submissions' AND v IS NOT NULL AND id IN (${patchedSubs.map(() => '?').join(',') || "''"})))`,
      args: [tokenHash].concat(asgIds, patchedSubs)
    });
  }
  // Rujukan fitur seru Main Bareng: ruang, anggotanya, dan syarat dari admin (hanya bila ada jurus baru).
  let idxFunRefs = -1;
  // Id record pemain = "<ruang>:<mentee>", jadi ruang bisa diketahui juga dari perubahan sebagian.
  const funRooms = [...new Set(changes.filter(c => c.k === 'lms_game_players' && c.op !== 'del' && Array.isArray((c.op === 'put' ? c.v || {} : c.set).pw))
    .map(c => String(c.id).split(':')[0].slice(0, 120)))].slice(0, 5);
  if (funRooms.length) {
    idxFunRefs = head.length + reads.length + extra.length;
    const qs = funRooms.map(() => '?').join(',');
    extra.push({ sql: `SELECT id, v FROM kv WHERE k = 'lms_game_rooms' AND v IS NOT NULL AND id IN (${qs})`, args: funRooms });
    extra.push({ sql: `SELECT json_extract(v, '$.roomId') AS room, json_extract(v, '$.userId') AS u FROM kv WHERE k = 'lms_game_players' AND v IS NOT NULL AND json_extract(v, '$.roomId') IN (${qs})`, args: funRooms });
    extra.push("SELECT v FROM kv WHERE k = 'lms_settings' AND id = 'funPowers' AND v IS NOT NULL");
  }
  // Rujukan Grup Belajar: semua grup (kecil) + kuis yang dijawab (aturan keanggotaan & batas waktu).
  let idxGroupRefs = -1;
  const touchesGroups = byKey.has('lms_groups') || byKey.has('lms_group_posts') || byKey.has('lms_group_answers');
  if (touchesGroups) {
    idxGroupRefs = head.length + reads.length + extra.length;
    extra.push(GROUP_REF_SQL);
    const quizIds = [...new Set((byKey.get('lms_group_answers') || []).map(id => String(id).split(':')[0]).filter(Boolean))].slice(0, 200);
    extra.push(quizIds.length
      ? { sql: `SELECT id, ${GROUP_POST_COLS} FROM kv WHERE k = 'lms_group_posts' AND v IS NOT NULL AND id IN (${quizIds.map(() => '?').join(',')})`, args: quizIds }
      : "SELECT id FROM kv WHERE 0");
  }
  // Rujukan jadwal & presensi: tutor tiap kelas + rencana kelas (hak tutor per pertemuan).
  let idxTeachRefs = -1;
  if (byKey.has('lms_attendance') || byKey.has('lms_class_plans') || byKey.has('lms_material_plans')) {
    idxTeachRefs = head.length + reads.length + extra.length;
    extra.push("SELECT id, json_extract(v, '$.teacherIds') AS t, json_extract(v, '$.teacherId') AS t1, json_extract(v, '$.subtest') AS st FROM kv WHERE k = 'lms_courses' AND v IS NOT NULL");
    extra.push(byKey.has('lms_attendance')
      ? `SELECT id, json_extract(v, '$.courseId') AS c, json_extract(v, '$.date') AS d, json_extract(v, '$.time') AS tm,
           json_extract(v, '$.status') AS s, json_extract(v, '$.teacherIds') AS t, json_extract(v, '$.teacherId') AS t1
         FROM kv WHERE k = 'lms_class_plans' AND v IS NOT NULL`
      : "SELECT id FROM kv WHERE 0");
  }
  // Rujukan setoran soal tryout: jenis & subtest tryout tujuan.
  let idxTryRefs = -1;
  const contribCbtIds = [...new Set(changes.filter(c => c.k === 'lms_cbt_contribs' && c.op === 'put' && c.v && typeof c.v.cbtId === 'string')
    .map(c => c.v.cbtId.slice(0, 200)))].slice(0, 100);
  if (contribCbtIds.length) {
    idxTryRefs = head.length + reads.length + extra.length;
    extra.push({
      sql: `SELECT id, json_extract(v, '$.kind') AS kd, json_extract(v, '$.sections') AS sec FROM kv
            WHERE k = 'lms_cbts' AND v IS NOT NULL AND id IN (${contribCbtIds.map(() => '?').join(',')})`,
      args: contribCbtIds
    });
  }
  // Rujukan ulasan sesi: pertemuan yang diulas, pendaftaran & presensi pengirim, ulasan miliknya.
  let idxReviewRefs = -1;
  const reviewPlanIds = [...new Set(changes.filter(c => c.k === 'lms_session_reviews' && c.op !== 'del')
    .map(c => (c.op === 'put' ? c.v && c.v.planId : c.set && c.set.planId)).filter(x => typeof x === 'string').map(x => x.slice(0, 200)))].slice(0, 20);
  if (byKey.has('lms_session_reviews')) {
    idxReviewRefs = head.length + reads.length + extra.length;
    const me = "(SELECT user_id FROM sessions WHERE token_hash = ?)";
    extra.push(reviewPlanIds.length ? {
      sql: `SELECT id, json_extract(v, '$.courseId') AS c, json_extract(v, '$.date') AS d, json_extract(v, '$.time') AS tm, json_extract(v, '$.endTime') AS et,
              json_extract(v, '$.status') AS s, json_extract(v, '$.teacherIds') AS t, json_extract(v, '$.teacherId') AS t1
            FROM kv WHERE k = 'lms_class_plans' AND v IS NOT NULL AND id IN (${reviewPlanIds.map(() => '?').join(',')})`,
      args: reviewPlanIds
    } : "SELECT id FROM kv WHERE 0");
    extra.push({ sql: `SELECT json_extract(v, '$.courseId') AS c FROM kv WHERE k = 'lms_enrollments' AND v IS NOT NULL AND json_extract(v, '$.studentId') = ${me}`, args: [tokenHash] });
    extra.push({
      sql: `SELECT json_extract(v, '$.courseId') AS c, json_extract(v, '$.date') AS d, json_extract(v, '$.planId') AS p, json_extract(v, '$.status') AS s
            FROM kv WHERE k = 'lms_attendance' AND v IS NOT NULL AND json_extract(v, '$.userId') = ${me} AND json_extract(v, '$.date') >= ?`,
      args: [tokenHash, new Date(now - 40 * 86400000).toISOString().slice(0, 10)]
    });
    extra.push({ sql: `SELECT id, json_extract(v, '$.planId') AS p FROM kv WHERE k = 'lms_session_reviews' AND v IS NOT NULL AND json_extract(v, '$.by') = ${me}`, args: [tokenHash] });
  }
  // Aktivitas streak sekali sehari (rules.ONCE_A_DAY): catatan mentee 3 hari terakhir untuk menolak sesi kedua.
  let idxLearnRefs = -1;
  if (changes.some(c => c.k === 'lms_learning_log' && c.op === 'put' && c.v && rules.ONCE_A_DAY.includes(c.v.type))) {
    idxLearnRefs = head.length + reads.length + extra.length;
    extra.push({
      sql: `SELECT id, json_extract(v, '$.type') AS t, json_extract(v, '$.day') AS d FROM kv WHERE k = 'lms_learning_log' AND v IS NOT NULL
            AND json_extract(v, '$.userId') = (SELECT user_id FROM sessions WHERE token_hash = ?) AND json_extract(v, '$.day') >= ?`,
      args: [tokenHash, new Date(now - 3 * 86400000).toISOString().slice(0, 10)]
    });
  }
  // Status program gamifikasi (jeda / batas reset) untuk kiriman yang menyentuh data Streak, Arena, Game.
  let idxGamiRefs = -1;
  if ([...byKey.keys()].some(k => catalog.gamiScopeOf(k))) {
    idxGamiRefs = head.length + reads.length + extra.length;
    extra.push("SELECT id, v FROM kv WHERE k = 'lms_settings' AND v IS NOT NULL AND id IN ('gamiStatus', 'gamiLaunchAt', 'gamiResetAt', 'streakEnabled')");
  }
  // Rujukan Kritik & Saran: peran & status akun penerima (penerima harus akun tutor terdaftar).
  let idxFbRefs = -1;
  const fbRecipients = [...new Set(changes.filter(c => c.k === 'lms_feedbacks' && c.op === 'put' && c.v && typeof c.v.recipientId === 'string')
    .map(c => c.v.recipientId.slice(0, 200)))].slice(0, 200);
  if (fbRecipients.length) {
    idxFbRefs = head.length + reads.length + extra.length;
    extra.push({
      sql: `SELECT id, json_extract(v, '$.role') AS r, json_extract(v, '$.status') AS s FROM kv WHERE k = 'lms_users' AND v IS NOT NULL AND id IN (${fbRecipients.map(() => '?').join(',')})`,
      args: fbRecipients
    });
  }
  const { tx, rows } = await db.begin(head.concat(reads, extra));
  try {
    const user = userFromSessionRows(rows[2], now);
    if (!user) throw unauthorized();
    const ctx = rules.makeCtx(user, { isolated: !!o.isolated, now });
    // Riwayat Aktivitas otomatis (api/_lib/audit.js): dicatat atas nama pelaku sesi ini.
    const auditor = audit.createAuditor(user, now);
    const wroteVals = new Map();
    if (idxLearnRefs >= 0) {
      const learnDays = new Map();
      (rows[idxLearnRefs] || []).forEach(r => { if (rules.ONCE_A_DAY.includes(r.t)) learnDays.set(r.t + '|' + r.d, r.id); });
      ctx.refs = Object.assign(ctx.refs || {}, { learnDays });
    }
    if (idxFunRefs >= 0) {
      const rooms = new Map();
      (rows[idxFunRefs] || []).forEach(r => {
        const room = parse(r.v);
        if (room) rooms.set(r.id, { status: room.status, kind: room.kind, fun: room.fun || null, players: new Set() });
      });
      (rows[idxFunRefs + 1] || []).forEach(r => { const room = rooms.get(r.room); if (room) room.players.add(r.u); });
      const st = (rows[idxFunRefs + 2] || [])[0];
      ctx.refs = Object.assign(ctx.refs || {}, { fun: { rooms, setting: st ? parse(st.v) : null } });
    }
    if (idxAsgRefs >= 0) {
      const assignments = new Map();
      (rows[idxAsgRefs] || []).forEach(r => {
        let ex = null;
        try { ex = r.ex ? (typeof r.ex === 'string' ? JSON.parse(r.ex) : r.ex) : null; } catch (e) { ex = null; }
        assignments.set(r.id, { dueDate: Number(r.d) || 0, dueHasTime: !!r.h, mode: r.m || 'uraian', maxScore: Number(r.mx) || 100, until: ex ? Number(ex.until) || 0 : 0 });
      });
      ctx.refs = Object.assign(ctx.refs || {}, { assignments, now });
    }
    if (idxGamiRefs >= 0) {
      const st = {};
      (rows[idxGamiRefs] || []).forEach(r => { st[r.id] = parse(r.v); });
      ctx.refs = Object.assign(ctx.refs || {}, { gami: rules.gamiStateOf(st, now) });
    }
    if (idxReviewRefs >= 0) {
      const ids = (raw, one) => { const a = jsonIds(raw); return a.length ? a : (one ? [String(one)] : []); };
      const plans = new Map();
      (rows[idxReviewRefs] || []).forEach(r => plans.set(r.id, { courseId: r.c, date: r.d, time: r.tm || '', endTime: r.et || '', status: r.s, teacherIds: ids(r.t, r.t1) }));
      ctx.refs = Object.assign(ctx.refs || {}, { review: {
        plans,
        enrolled: new Set((rows[idxReviewRefs + 1] || []).map(r => r.c)),
        attendance: (rows[idxReviewRefs + 2] || []).map(r => ({ courseId: r.c, date: r.d, planId: r.p || null, status: r.s })),
        mine: (rows[idxReviewRefs + 3] || []).map(r => ({ id: r.id, planId: r.p }))
      } });
    }
    if (idxTryRefs >= 0) {
      const tryouts = new Map();
      (rows[idxTryRefs] || []).forEach(r => {
        if (r.kd !== 'tryout') return;
        let sec = [];
        try { sec = typeof r.sec === 'string' ? JSON.parse(r.sec) : (r.sec || []); } catch (e) { sec = []; }
        tryouts.set(r.id, { subtests: Array.isArray(sec) ? sec.map(s => s && s.subtest).filter(x => typeof x === 'string') : [] });
      });
      ctx.refs = Object.assign(ctx.refs || {}, { tryouts });
    }
    if (idxFbRefs >= 0) {
      const users = new Map();
      (rows[idxFbRefs] || []).forEach(r => users.set(r.id, { r: r.r, s: r.s || 'Aktif' }));
      ctx.refs = Object.assign(ctx.refs || {}, { users });
    }
    if (idxRefs >= 0) {
      const courses = new Map();
      (rows[idxRefs] || []).forEach(r => courses.set(r.id, {
        accessType: r.t || 'free', price: r.p == null ? null : Number(r.p), active: !(r.a === 0 || r.a === false || r.a === 'false'),
        tutorIds: jsonIds(r.tu)
      }));
      ctx.refs = Object.assign(ctx.refs || {}, { courses, myPayments: (rows[idxRefs + 1] || []).map(r => ({ id: r.id, courseId: r.c, status: r.s })) });
      // Nilai balasan untuk tutor course memuat jawaban peserta (lihat rules.present).
      if (ctx.role === 'guru') ctx.hubTutorOf = new Set([...courses].filter(([, c]) => c.tutorIds.includes(ctx.id)).map(([id]) => id));
    }
    if (idxCbtRefs >= 0) {
      const cbts = new Map();
      (rows[idxCbtRefs] || []).forEach(r => {
        let t = [];
        try { t = r.t ? JSON.parse(r.t) : []; } catch (e) { t = []; }
        let ex = null;
        try { ex = r.ex ? (typeof r.ex === 'string' ? JSON.parse(r.ex) : r.ex) : null; } catch (e) { ex = null; }
        cbts.set(r.id, { remedialOf: r.r || null, targetStudentIds: Array.isArray(t) ? t.map(String) : [], startAt: Number(r.s) || 0, endAt: Number(r.e) || 0,
          kind: r.kd || null, status: r.st || null, publishAt: Number(r.pa) || 0, ext: ex && typeof ex === 'object' ? ex : null });
      });
      const sw = (rows[idxCbtRefs + 1] || [])[0];
      ctx.refs = Object.assign(ctx.refs || {}, { cbts, remedialEnabled: !(sw && parse(sw.v) === false), now });
    }
    if (idxGroupRefs >= 0) {
      const groups = new Map();
      (rows[idxGroupRefs] || []).forEach(r => groups.set(r.id, groupRef(r)));
      const groupPosts = new Map();
      (rows[idxGroupRefs + 1] || []).forEach(r => groupPosts.set(r.id, groupPostRef(r)));
      ctx.refs = Object.assign(ctx.refs || {}, { groups, groupPosts });
      ctx.groupAccess = rules.groupAccessFrom([...groups.values()], ctx.id);
    }
    if (idxTeachRefs >= 0) {
      const ids = (raw, one) => { const a = jsonIds(raw); return a.length ? a : (one ? [String(one)] : []); };
      const courses = new Map();
      const subtests = new Map();      // subtest → Set(tutor) dari kelas yang diampu (rencana materi per subtest)
      (rows[idxTeachRefs] || []).forEach(r => {
        const tutors = ids(r.t, r.t1);
        courses.set(r.id, tutors);
        if (typeof r.st === 'string' && r.st) {
          if (!subtests.has(r.st)) subtests.set(r.st, new Set());
          tutors.forEach(t => subtests.get(r.st).add(t));
        }
      });
      const plans = new Map();
      (rows[idxTeachRefs + 1] || []).forEach(r => {
        if (r.c) plans.set(r.id, { courseId: r.c, date: r.d, time: r.tm || '', status: r.s, teacherIds: ids(r.t, r.t1) });
      });
      // plans     = keadaan tersimpan (dipakai memeriksa presensi lama yang diubah/dihapus).
      // plansNext = keadaan setelah perubahan rencana di kiriman ini DITERIMA (sesi baru lalu langsung diabsen,
      //             atau sesi selesai dipindah ke kelas subtest lain beserta presensinya). Diisi saat loop di bawah.
      ctx.refs = Object.assign(ctx.refs || {}, { teach: { courses, plans, plansNext: new Map(plans), subtests } });
    }
    let ver = Number(rows[1][0] && rows[1][0].v) || 0;
    const current = new Map();
    rows.slice(head.length, head.length + reads.length).forEach(list => list.forEach(r => {
      current.set(r.k + '\u0001' + r.id, { v: parse(r.v), ver: Number(r.ver), seq: Number(r.seq) });
    }));
    const userIdx = new Map();
    if (touchesUsers) rows[idxUsers].forEach(r => userIdx.set(r.id, { u: r.u || '', r: r.r, s: r.s || 'Aktif' }));

    const writes = [];
    const applied = [];
    const rejected = [];
    const targets = new Set();
    let broadcastAll = false;
    const written = new Set();
    const createdNotifs = [];
    const put = (k, id, value, seqOf) => {
      ver++;
      written.add(k + '\u0001' + id);
      writes.push({
        sql: `INSERT INTO kv (k, id, v, ver, seq, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(k, id) DO UPDATE SET v = excluded.v, ver = excluded.ver, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        args: [k, id, value == null ? null : JSON.stringify(value), ver, seqOf || ver, now, user.id]
      });
      return ver;
    };
    const visible = (k, id, v) => rules.present(ctx, k, id, v);
    const noteNudge = (k, value, before) => {
      const meta = catalog.info(k) || {};
      if (meta.quiet) return;
      if (meta.target) {
        [value, before].forEach(r => {
          if (!r) return;
          meta.target.forEach(f => {
            if (typeof r[f] === 'string') targets.add(r[f]);
            else if (Array.isArray(r[f])) r[f].slice(0, 300).forEach(u => { if (typeof u === 'string') targets.add(u); });
          });
        });
      } else broadcastAll = true;
    };
    const activeAdmins = () => [...userIdx.entries()].filter(([, x]) => x.r === 'admin' && x.s !== 'Dikeluarkan').length;

    // Rencana kelas diperiksa lebih dulu agar presensi di kiriman yang sama memakai rencana yang sudah diterima.
    const ordered = changes.filter(c => c.k === 'lms_class_plans').concat(changes.filter(c => c.k !== 'lms_class_plans'));
    for (const c of ordered) {
      const key = c.k + '\u0001' + c.id;
      const cur = current.get(key) || null;
      const before = cur ? cur.v : null;
      const merged = mergeChange(c, before);
      if (merged.gone) {
        rejected.push({ k: c.k, id: c.id, reason: 'Data ini sudah dihapus oleh pengguna lain.', v: null, ver: cur ? cur.ver : 0 });
        continue;
      }
      let after = merged.after;
      let password = null;
      if (c.k === 'lms_users' && after && typeof after === 'object') {
        if (Object.prototype.hasOwnProperty.call(after, 'password')) {
          password = after.password;
          after = Object.assign({}, after);
          delete after.password;
        }
      }
      const verdict = rules.checkWrite(ctx, c.k, c.id, before, after);
      const reject = (reason) => {
        const v = before == null ? null : visible(c.k, c.id, before);
        rejected.push(v === undefined ? { k: c.k, id: c.id, reason, hidden: true } : { k: c.k, id: c.id, reason, v, ver: cur ? cur.ver : 0, seq: cur ? cur.seq : 0 });
      };
      if (!verdict.ok) { reject(verdict.reason); continue; }
      let value = verdict.value;
      // Catatan riwayat buatan klien (aksi bermakna, mis. "Mengeluarkan mentee") ditandai satu kelompok dengan catatan otomatis.
      if (c.k === 'lms_activity_log' && value && before == null) value = Object.assign({}, value, { batch: auditor.batch });
      if (c.k === 'lms_class_plans' && ctx.refs && ctx.refs.teach) {
        const nx = ctx.refs.teach.plansNext;
        if (value && typeof value.courseId === 'string') {
          const tids = Array.isArray(value.teacherIds) && value.teacherIds.length ? value.teacherIds.map(String) : (value.teacherId ? [String(value.teacherId)] : []);
          nx.set(c.id, { courseId: value.courseId, date: value.date, time: value.time || '', status: value.status, teacherIds: tids });
        } else nx.delete(c.id);
      }

      if (c.k === 'lms_users') {
        if (password != null && password !== '') {
          if (typeof password !== 'string' || password.length < 6) { reject('Password minimal 6 karakter.'); continue; }
          if (!ctx.isAdmin && c.id !== ctx.id) { reject('Password hanya dapat diubah admin atau pemilik akun.'); continue; }
        }
        if (value) {
          const uname = String(value.username || '').trim().toLowerCase();
          const clash = [...userIdx.entries()].some(([id, x]) => id !== c.id && x.u === uname);
          if (clash) { reject('Username sudah dipakai akun lain.'); continue; }
        }
        const prev = userIdx.get(c.id);
        const wasAdmin = prev && prev.r === 'admin' && prev.s !== 'Dikeluarkan';
        const stillAdmin = value && value.role === 'admin' && (value.status || 'Aktif') !== 'Dikeluarkan';
        if (wasAdmin && !stillAdmin && activeAdmins() <= 1) { reject('Minimal harus ada satu admin aktif.'); continue; }
        if (value) userIdx.set(c.id, { u: String(value.username || '').trim().toLowerCase(), r: value.role, s: value.status || 'Aktif' });
        else userIdx.delete(c.id);
      }

      if (value == null && before == null) {                     // hapus data yang memang tidak ada
        applied.push({ k: c.k, id: c.id, v: null, ver: 0 });
        continue;
      }
      if (value != null && before != null && rules.same(value, before) && password == null) {   // tidak ada perubahan
        const v = visible(c.k, c.id, before);
        applied.push(v === undefined ? { k: c.k, id: c.id, hidden: true } : { k: c.k, id: c.id, v, ver: cur.ver, seq: cur.seq });
        continue;
      }
      const newVer = (value != null && before != null && rules.same(value, before)) ? cur.ver : put(c.k, c.id, value, cur ? cur.seq : 0);
      wroteVals.set(c.k + '\u0001' + c.id, value);
      auditor.note(c.k, c.id, before, value, { password: !!(password && pwHashes.has(c.id)) });
      if (GROUP_KEYS.has(c.k)) groupNudge(ctx, c.k, c.id, value, before, targets);
      else noteNudge(c.k, value, before);
      if (c.k === 'lms_hub_courses' && JSON.stringify((before && before.tutorIds) || []) !== JSON.stringify((value && value.tutorIds) || [])) {
        // Tutor course berubah → progres peserta dikirim ulang agar tutor baru menerima jawaban kuis untuk dinilai.
        ver++;
        writes.push({ sql: "UPDATE kv SET ver = ?, updated_at = ?, updated_by = ? WHERE k = 'lms_hub_progress' AND v IS NOT NULL AND json_extract(v, '$.courseId') = ?", args: [ver, now, user.id, c.id] });
        broadcastAll = true;
      }
      if (c.k === 'lms_hub_payments') {
        // Akses berubah → naikkan versi course agar perangkat siswa menarik ulang (isi terbuka/tertutup).
        const was = before && before.status === 'approved', now2 = value && value.status === 'approved';
        const cid = (value && value.courseId) || (before && before.courseId);
        if (was !== now2 && typeof cid === 'string' && !written.has('lms_hub_courses\u0001' + cid)) {
          ver++;
          written.add('lms_hub_courses\u0001' + cid);
          writes.push({ sql: "UPDATE kv SET ver = ?, updated_at = ?, updated_by = ? WHERE k = 'lms_hub_courses' AND id = ? AND v IS NOT NULL", args: [ver, now, user.id, cid] });
          broadcastAll = true;
        }
        if (ctx.refs && value) {
          ctx.refs.myPayments = ctx.refs.myPayments.filter(p => p.id !== c.id);
          if (value.studentId === ctx.id) ctx.refs.myPayments.push({ id: c.id, courseId: value.courseId, status: value.status });
        }
      }
      // Notifikasi terjadwal (showAt di masa depan, mis. tryout yang terbit nanti) tidak dikirim sebagai push sekarang.
      if (c.k === 'lms_notifications' && before == null && value && typeof value.userId === 'string' && !(Number(value.showAt) > now + 60000)) createdNotifs.push(value);
      if (c.k === 'lms_users') {
        if (password && pwHashes.has(c.id)) {
          writes.push({ sql: 'INSERT INTO auth (user_id, hash, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, updated_at = excluded.updated_at', args: [c.id, pwHashes.get(c.id), now] });
          // Brankas: salinan terenkripsi untuk akun non-admin (password admin tidak pernah disimpan dapat dibuka).
          if (vault && value && value.role !== 'admin') {
            writes.push({ sql: 'INSERT INTO auth_vault (user_id, enc, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET enc = excluded.enc, updated_at = excluded.updated_at', args: [c.id, security.vaultEncrypt(vault.key, password), now] });
          } else {
            writes.push({ sql: 'DELETE FROM auth_vault WHERE user_id = ?', args: [c.id] });
          }
          // Password berubah: keluarkan sesi lain (sesi sendiri tetap berlaku).
          writes.push({ sql: 'DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', args: [c.id, c.id === ctx.id ? tokenHash : ''] });
          // Admin mengganti password bawaannya sendiri → hentikan penyelarasan otomatis
          // dari ADMIN_PASSWORD di kode agar pilihan admin tidak ditimpa saat boot.
          const uname = String((value && value.username) || (before && before.username) || '').toLowerCase();
          if (uname === 'admin' && store.ADMIN_PASSWORD) {
            const codeTag = security.sha256('code:' + store.ADMIN_PASSWORD).slice(0, 24);
            writes.push({ sql: "INSERT INTO meta (name, value) VALUES ('admin_pw_src', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", args: ['ui:' + codeTag] });
          }
        }
        if (value && value.role === 'admin' && before && before.role !== 'admin' && !(password && pwHashes.has(c.id))) {
          writes.push({ sql: 'DELETE FROM auth_vault WHERE user_id = ?', args: [c.id] });      // naik menjadi admin
        }
        if (value == null) {
          writes.push({ sql: 'DELETE FROM auth_vault WHERE user_id = ?', args: [c.id] });
          writes.push({ sql: 'DELETE FROM auth WHERE user_id = ?', args: [c.id] });
          writes.push({ sql: 'DELETE FROM sessions WHERE user_id = ?', args: [c.id] });
          writes.push({ sql: 'DELETE FROM presence WHERE user_id = ?', args: [c.id] });
          writes.push({ sql: 'DELETE FROM push_subs WHERE user_id = ?', args: [c.id] });
          writes.push({ sql: "DELETE FROM blobs WHERE key >= ? AND key < ?", args: ['cap:' + c.id + ':', 'cap:' + c.id + ';'] });
          writes.push({ sql: "DELETE FROM blob_meta WHERE key >= ? AND key < ?", args: ['cap:' + c.id + ':', 'cap:' + c.id + ';'] });
          writes.push({ sql: "DELETE FROM blobs WHERE key >= ? AND key < ?", args: ['proof:' + c.id + ':', 'proof:' + c.id + ';'] });
          writes.push({ sql: "DELETE FROM blob_meta WHERE key >= ? AND key < ?", args: ['proof:' + c.id + ':', 'proof:' + c.id + ';'] });
        } else if ((value.status || 'Aktif') === 'Dikeluarkan') {
          writes.push({ sql: 'DELETE FROM sessions WHERE user_id = ?', args: [c.id] });
        }
      }
      const v = value == null ? null : visible(c.k, c.id, value);
      applied.push(v === undefined ? { k: c.k, id: c.id, hidden: true, ver: newVer } : { k: c.k, id: c.id, v, ver: newVer, seq: cur && cur.seq ? cur.seq : newVer });
    }

    // Kaskade akun terhapus: pesan & notifikasi yang tidak terlihat admin.
    if (deletedUsers.length) {
      const gone = new Set(deletedUsers.filter(id => !userIdx.has(id)));
      (rows[idxUsers + (touchesUsers ? 1 : 0)] || []).forEach(r => {
        const key = r.k + '\u0001' + r.id;
        if (written.has(key)) return;
        const v = parse(r.v) || {};
        if (gone.has(v.userId) || gone.has(v.senderId) || gone.has(v.receiverId)) put(r.k, r.id, null, Number(r.seq));
      });
    }

    if (auditor.size) {
      const known = new Map();
      current.forEach((row, key) => known.set(key, row.v));
      wroteVals.forEach((v, key) => known.set(key, v));
      await auditor.flush(tx, known, put);
    }
    if (writes.length) writes.push({ sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] });
    const out = await tx.commit(writes, afterStmts);
    let nudge = null;
    if (broadcastAll) nudge = { scope: 'all' };
    else if (targets.size) nudge = { scope: 'users', users: [...targets] };
    return { user, applied, rejected, after: out.after, nudge, createdNotifs };
  } catch (e) {
    await tx.rollback();
    throw e;
  }
}

/* ============================ WEB PUSH ============================ */
const PUSH_ROLES_DEFAULT = ['admin', 'guru', 'siswa', 'orangtua'];

async function pushSettings(db) {
  const st = await store.readSettings(db, ['pushEnabled', 'pushRoles', 'appName']);
  return {
    enabled: st.pushEnabled !== false,
    roles: Array.isArray(st.pushRoles) ? st.pushRoles.filter(r => PUSH_ROLES_DEFAULT.includes(r)) : PUSH_ROLES_DEFAULT.slice(),
    appName: typeof st.appName === 'string' && st.appName.trim() ? st.appName.trim() : 'LMS Rubela'
  };
}

/** Kunci publik VAPID + status fitur untuk peran pengguna ini. */
async function pushKey(db, req) {
  const { user } = await requireUser(db, req);
  const cfg = await pushSettings(db);
  const v = await push.vapid(db);
  const rows = await db.query('SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ?', [user.id]);
  return { ok: true, publicKey: v.publicKey, enabled: cfg.enabled, allowed: cfg.enabled && cfg.roles.includes(user.role), devices: Number(rows[0] && rows[0].n) || 0 };
}

/** Simpan / hapus langganan perangkat ini. body: { on, sub:{endpoint, keys:{p256dh, auth}} } */
async function pushSubscribe(db, req, body) {
  const { user } = await requireUser(db, req);
  const sub = body.sub && typeof body.sub === 'object' ? body.sub : {};
  const endpoint = str(sub.endpoint, 1000);
  const now = Date.now();
  if (body.on === false) {
    if (endpoint) await db.run([{ sql: 'DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?', args: [endpoint, user.id] }]);
    return { ok: true, on: false };
  }
  const keys = sub.keys && typeof sub.keys === 'object' ? sub.keys : {};
  const p256dh = str(keys.p256dh, 200), auth = str(keys.auth, 100);
  if (!push.validEndpoint(endpoint)) throw bad('Alamat layanan notifikasi peramban tidak dikenali.');
  if (!push.validKeys(p256dh, auth)) throw bad('Kunci langganan notifikasi tidak valid.');
  const cfg = await pushSettings(db);
  if (!cfg.enabled || !cfg.roles.includes(user.role)) return { ok: false, code: 'disabled', error: 'Notifikasi perangkat sedang dinonaktifkan admin untuk peran Anda.' };
  const tkey = 'pushsub:' + user.id;
  const tst = await security.throttleState(db, tkey, now);
  if (tst.lockedFor > 0) return { ok: false, error: 'Terlalu sering mengubah langganan. Coba lagi sebentar lagi.' };
  await security.throttleFail(db, tkey, { limit: 30, windowMs: 3600000, lockMs: 600000 }, now);
  // Satu pengguna maksimal 10 perangkat: yang paling lama tidak dipakai dihapus.
  await db.run([
    { sql: `INSERT INTO push_subs (endpoint, user_id, p256dh, auth, ua, created_at, updated_at, fails) VALUES (?, ?, ?, ?, ?, ?, ?, 0)
            ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
            ua = excluded.ua, updated_at = excluded.updated_at, fails = 0`,
      args: [endpoint, user.id, p256dh, auth, str(req.headers && req.headers['user-agent'], 200), now, now] },
    { sql: `DELETE FROM push_subs WHERE user_id = ? AND endpoint NOT IN
            (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY updated_at DESC LIMIT 10)`, args: [user.id, user.id] }
  ]);
  return { ok: true, on: true };
}

/** Kirim notifikasi uji ke semua perangkat milik pengguna ini. */
async function pushTest(db, req) {
  const { user } = await requireUser(db, req);
  const now = Date.now();
  const key = 'pushtest:' + user.id;
  const st = await security.throttleState(db, key, now);
  if (st.lockedFor > 0) return { ok: false, error: `Tunggu ${Math.ceil(st.lockedFor / 1000)} detik sebelum mengirim tes lagi.` };
  await security.throttleFail(db, key, { limit: 5, windowMs: 600000, lockMs: 120000 }, now);
  const cfg = await pushSettings(db);
  const res = await sendPushTo(db, req, [{ userId: user.id, notif: {
    id: 'test_' + now.toString(36), title: 'Notifikasi aktif 🎉',
    body: `Perangkat ini akan menerima pemberitahuan dari ${cfg.appName}, walau situs sedang ditutup.`, link: 'notifikasi', createdAt: now
  } }], cfg, now, { ignoreRoles: true });
  return { ok: true, sent: res.sent, failed: res.failed, devices: res.devices };
}

/**
 * Notifikasi baru di sync → push ke perangkat penerima.
 * Batas: notifikasi lama (>6 jam) diabaikan, maks 3 pesan per penerima per batch
 * (sisanya diringkas), dan pengirim non-staf dibatasi agar tidak bisa membanjiri.
 */
async function deliverPush(db, req, sender, notifs, now) {
  const fresh = notifs.filter(n => !(Number(n.createdAt) < now - 6 * 3600000));
  if (!fresh.length) return;
  const cfg = await pushSettings(db);
  if (!cfg.enabled) return;
  const staff = sender.role === 'admin' || sender.role === 'guru';
  const byUser = new Map();
  fresh.forEach(n => { if (!byUser.has(n.userId)) byUser.set(n.userId, []); byUser.get(n.userId).push(n); });
  let recipients = [...byUser.keys()];
  const cap = staff ? 1500 : 12;
  if (recipients.length > cap) recipients = recipients.slice(0, cap);
  if (!staff) {
    const tkey = 'pushsend:' + sender.id;
    const tst = await security.throttleState(db, tkey, now);
    if (tst.lockedFor > 0) return;
    await security.throttleFail(db, tkey, { limit: 120, windowMs: 600000, lockMs: 300000 }, now);
  }
  const jobs = [];
  recipients.forEach(uid => {
    const list = byUser.get(uid).sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    if (list.length <= 3) list.forEach(n => jobs.push({ userId: uid, notif: n }));
    else jobs.push({ userId: uid, notif: { id: 'sum_' + now.toString(36), title: `${list.length} notifikasi baru`,
      body: list.slice(0, 3).map(n => n.title).filter(Boolean).join(' • '), link: 'notifikasi', createdAt: now } });
  });
  await sendPushTo(db, req, jobs, cfg, now, {});
}

async function sendPushTo(db, req, jobs, cfg, now, opts) {
  const o = opts || {};
  const uids = [...new Set(jobs.map(j => j.userId))];
  if (!uids.length) return { sent: 0, failed: 0, devices: 0 };
  const subs = [], roles = new Map();
  for (const part of chunk(uids, 200)) {
    const qs = part.map(() => '?').join(',');
    const [srows, urows] = await db.run([
      { sql: `SELECT endpoint, user_id, p256dh, auth FROM push_subs WHERE user_id IN (${qs})`, args: part },
      { sql: `SELECT id, json_extract(v, '$.role') AS r, json_extract(v, '$.status') AS s FROM kv WHERE k = 'lms_users' AND v IS NOT NULL AND id IN (${qs})`, args: part }
    ]);
    srows.forEach(r => subs.push(r));
    urows.forEach(r => roles.set(r.id, { r: r.r, s: r.s || 'Aktif' }));
  }
  if (!subs.length) return { sent: 0, failed: 0, devices: 0 };
  const v = await push.vapid(db);
  const subject = push.subjectFor(req);
  const tasks = [];
  jobs.forEach(j => {
    const u = roles.get(j.userId);
    if (!u || u.s === 'Dikeluarkan') return;
    if (!o.ignoreRoles && !cfg.roles.includes(u.r)) return;
    const payload = push.payloadOf(j.notif, cfg.appName);
    subs.filter(sb => sb.user_id === j.userId).forEach(sb => tasks.push(async () => {
      const r = await push.sendOne(v, sb, payload, { subject, urgency: 'high', timeoutMs: 5000 });
      return { sb, r };
    }));
  });
  const results = await push.pool(tasks.slice(0, 3000), 24, 8000);
  const gone = [], okEp = [], failEp = [];
  let sent = 0, failed = 0;
  results.forEach(x => {
    if (!x || !x.r) { failed++; return; }
    if (x.r.ok) { sent++; okEp.push(x.sb.endpoint); }
    else { failed++; if (x.r.gone) gone.push(x.sb.endpoint); else failEp.push(x.sb.endpoint); }
  });
  const stmts = [];
  chunk([...new Set(gone)], 200).forEach(p => stmts.push({ sql: `DELETE FROM push_subs WHERE endpoint IN (${p.map(() => '?').join(',')})`, args: p }));
  chunk([...new Set(okEp)], 200).forEach(p => stmts.push({ sql: `UPDATE push_subs SET last_ok = ?, fails = 0 WHERE endpoint IN (${p.map(() => '?').join(',')})`, args: [now].concat(p) }));
  chunk([...new Set(failEp)], 200).forEach(p => stmts.push({ sql: `UPDATE push_subs SET fails = fails + 1 WHERE endpoint IN (${p.map(() => '?').join(',')})`, args: p }));
  if (stmts.length) await db.run(stmts);
  return { sent, failed, devices: new Set(subs.map(sb => sb.endpoint)).size };
}

/* ============================ BERITA PUBLIK ============================
 * GET /api/rubela?action=news            → daftar berita terbit (tanpa isi)
 *     &cat=…&q=…&limit=…&offset=…
 * GET /api/rubela?action=news&id=<slug|id> → satu berita lengkap + 3 terkait
 * Tanpa login; hanya berita berstatus terbit yang waktunya sudah tiba.
 * Respons boleh di-cache CDN sebentar (lihat api/rubela.js). */
const NEWS_PUB = "json_extract(v, '$.status') = 'published' AND CAST(json_extract(v, '$.publishAt') AS INTEGER) <= ?";
const NEWS_COLS = `id, json_extract(v, '$.title') AS title, json_extract(v, '$.slug') AS slug, json_extract(v, '$.excerpt') AS excerpt,
  json_extract(v, '$.category') AS category, json_extract(v, '$.thumb') AS thumb, json_extract(v, '$.coverAlt') AS coverAlt,
  CAST(json_extract(v, '$.publishAt') AS INTEGER) AS publishAt, json_extract(v, '$.pinned') AS pinned,
  json_extract(v, '$.readMin') AS readMin, json_extract(v, '$.authorName') AS authorName`;
function newsCard(r) {
  return {
    id: r.id, slug: r.slug || r.id, title: r.title || '', excerpt: r.excerpt || '', category: r.category || '',
    thumb: typeof r.thumb === 'string' && /^data:image\//.test(r.thumb) ? r.thumb : '', coverAlt: r.coverAlt || '',
    publishAt: Number(r.publishAt) || 0, pinned: r.pinned === 1 || r.pinned === true, readMin: Number(r.readMin) || 1, authorName: r.authorName || ''
  };
}
async function publicNews(db, req, q) {
  if (!db) return { ok: false, configured: false, items: [] };
  await store.ensureReady(db);
  const now = Date.now();
  const id = str(q.id, 200).trim();
  if (id) {
    const rows = await db.query(`SELECT id, v FROM kv WHERE k = 'lms_news' AND v IS NOT NULL AND (id = ? OR json_extract(v, '$.slug') = ?) AND ${NEWS_PUB} LIMIT 1`, [id, id, now]);
    if (!rows.length) return { ok: false, notFound: true, error: 'Berita tidak ditemukan atau belum diterbitkan.' };
    const n = parse(rows[0].v) || {};
    const related = await db.query(`SELECT ${NEWS_COLS} FROM kv WHERE k = 'lms_news' AND v IS NOT NULL AND ${NEWS_PUB} AND id <> ?
      ORDER BY CASE WHEN json_extract(v, '$.category') = ? THEN 0 ELSE 1 END, publishAt DESC LIMIT 3`, [now, rows[0].id, n.category || '']);
    const item = Object.assign(newsCard(Object.assign({ id: rows[0].id }, n)), {
      content: typeof n.content === 'string' ? n.content : '',
      cover: typeof n.cover === 'string' && /^data:image\//.test(n.cover) ? n.cover : '',
      updatedAt: Number(n.updatedAt) || 0
    });
    return { ok: true, item, related: related.map(newsCard) };
  }
  const cat = str(q.cat, 40).trim();
  const term = str(q.q, 80).trim().toLowerCase().replace(/[\\%_]/g, (m) => '\\' + m);
  const limit = Math.min(24, Math.max(1, int(q.limit, 12)));
  const offset = Math.min(10000, Math.max(0, int(q.offset, 0)));
  let where = `k = 'lms_news' AND v IS NOT NULL AND ${NEWS_PUB}`;
  const args = [now];
  if (cat) { where += " AND json_extract(v, '$.category') = ?"; args.push(cat); }
  if (term) {
    where += " AND (lower(json_extract(v, '$.title')) LIKE ? ESCAPE '\\' OR lower(json_extract(v, '$.excerpt')) LIKE ? ESCAPE '\\')";
    args.push('%' + term + '%', '%' + term + '%');
  }
  const [items, count, cats] = await db.run([
    { sql: `SELECT ${NEWS_COLS} FROM kv WHERE ${where} ORDER BY CASE WHEN json_extract(v, '$.pinned') = 1 THEN 0 ELSE 1 END, publishAt DESC LIMIT ? OFFSET ?`, args: args.concat([limit, offset]) },
    { sql: `SELECT COUNT(*) AS n FROM kv WHERE ${where}`, args },
    { sql: `SELECT json_extract(v, '$.category') AS c, COUNT(*) AS n FROM kv WHERE k = 'lms_news' AND v IS NOT NULL AND ${NEWS_PUB} GROUP BY c ORDER BY n DESC`, args: [now] }
  ]);
  return {
    ok: true, items: items.map(newsCard), total: Number(count[0] && count[0].n) || 0, offset, limit,
    categories: cats.filter(r => r.c).map(r => ({ name: r.c, count: Number(r.n) || 0 }))
  };
}

/* ============================ BLOB ============================ */
const BLOB_CHUNK_MAX = 1100000;   // karakter base64 per bagian (~800 KB data)

/**
 * Kebijakan berkas per awalan kunci:
 *  music:<id>               lagu latar — baca semua, tulis/hapus admin
 *  cap:<siswaId>:<...>      lampiran Mesin Waktu — hanya pemilik (hapus juga admin)
 *  qris:<courseId>:<versi>  gambar QRIS course berbayar — baca semua yang login, tulis/hapus admin
 *  proof:<siswaId>:<payId>  bukti transfer — baca pemilik/admin, tulis pemilik (sekali), hapus admin
 * images:true = isi wajib PNG/JPEG/WEBP (diperiksa dari byte awal, bukan dari nama/tipe kiriman).
 */
function blobPolicy(ctx, key) {
  const m = /^(music|cap|qris|proof|wb):([A-Za-z0-9_.:-]{1,200})$/.exec(String(key || ''));
  if (!m) return null;
  if (m[1] === 'music') return { read: true, write: ctx.isAdmin, del: ctx.isAdmin, maxBytes: 16 * 1024 * 1024 };
  // Halaman PDF / gambar whiteboard: "wb:<kelas>:<papan>:<berkas>". Hak per kelas dicek di wbAccess().
  if (m[1] === 'wb') {
    if (!/^[A-Za-z0-9_.-]{1,80}:[A-Za-z0-9_.-]{1,80}:/.test(m[2])) return null;
    const staff = ctx.isAdmin || ctx.role === 'guru';
    return { read: true, write: staff, del: staff, maxBytes: WB_FILE_MAX, images: true, wb: m[2].split(':')[0] };
  }
  if (m[1] === 'qris') return { read: true, write: ctx.isAdmin, del: ctx.isAdmin, maxBytes: 1536 * 1024, images: true };
  const owner = m[2].split(':')[0];
  const mine = owner === ctx.id;
  if (m[1] === 'proof') {
    if (!/^[A-Za-z0-9_.-]{1,80}:[A-Za-z0-9_.-]{1,80}$/.test(m[2])) return null;
    return { read: mine || ctx.isAdmin, write: mine && ctx.role === 'siswa', del: ctx.isAdmin, maxBytes: 3 * 1024 * 1024, images: true, once: true };
  }
  return { read: mine, write: mine && ctx.role === 'siswa', del: mine || ctx.isAdmin, maxBytes: 4 * 1024 * 1024 };
}

const WB_FILE_MAX = 900 * 1024;               // satu halaman PDF/gambar setelah dikompres di browser
const WB_COURSE_MAX = 8 * 1024 * 1024;        // total berkas whiteboard per kelas
/**
 * Hak berkas whiteboard per kelas: tutor kelas & admin menulis; anggota kelas
 * (mentee terdaftar, orang tuanya, tutor kelas) membaca.
 */
async function wbAccess(db, user, ctx, courseId, write) {
  if (ctx.isAdmin) return true;
  const rows = await db.query("SELECT v FROM kv WHERE k = 'lms_courses' AND id = ? AND v IS NOT NULL", [courseId]);
  const course = rows.length ? parse(rows[0].v) : null;
  if (!course) return false;
  const tutors = Array.isArray(course.teacherIds) && course.teacherIds.length ? course.teacherIds : (course.teacherId ? [course.teacherId] : []);
  if (ctx.role === 'guru') return tutors.includes(user.id);
  if (write) return false;
  const ids = ctx.role === 'orangtua' ? (Array.isArray(user.childIds) ? user.childIds.map(String) : []) : [user.id];
  if (!ids.length) return false;
  const en = await db.query(`SELECT 1 FROM kv WHERE k = 'lms_enrollments' AND v IS NOT NULL AND json_extract(v, '$.courseId') = ?
    AND json_extract(v, '$.studentId') IN (${ids.map(() => '?').join(',')}) LIMIT 1`, [courseId].concat(ids));
  return en.length > 0;
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
/** Kenali gambar dari byte awal (magic number). */
function sniffImage(b64) {
  let bytes;
  try { bytes = Buffer.from(String(b64).slice(0, 24), 'base64'); } catch (e) { return null; }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

async function blobPut(db, req, body) {
  const { user } = await requireUser(db, req);
  const ctx = rules.makeCtx(user);
  const key = str(body.key, 240);
  const pol = blobPolicy(ctx, key);
  if (!pol || !pol.write) throw forbidden('Anda tidak berhak mengunggah berkas ini.');
  const part = int(body.part, -1), parts = int(body.parts, 0), size = int(body.size, -1);
  if (pol.wb && part === 0) {
    if (!(await wbAccess(db, user, ctx, pol.wb, true))) throw forbidden('Hanya tutor kelas ini dan admin yang dapat mengunggah berkas whiteboard.');
    const pre = 'wb:' + pol.wb + ':';
    const [used] = await db.query('SELECT COALESCE(SUM(size), 0) AS s FROM blob_meta WHERE key >= ? AND key < ? AND key <> ?', [pre, pre.slice(0, -1) + ';', key]);
    if (Number(used && used.s) + Math.max(0, size) > WB_COURSE_MAX) {
      throw bad(`Ruang berkas whiteboard kelas ini (${WB_COURSE_MAX / 1048576} MB) sudah penuh. Hapus papan berisi PDF/gambar lama terlebih dahulu.`);
    }
  }
  const data = typeof body.data === 'string' ? body.data : '';
  if (!(parts >= 1 && parts <= 40 && part >= 0 && part < parts)) throw bad('Bagian berkas tidak valid.');
  if (!(size >= 0 && size <= pol.maxBytes)) throw bad('Ukuran berkas melebihi batas.');
  if (!data || data.length > BLOB_CHUNK_MAX || !/^[A-Za-z0-9+/=]+$/.test(data)) throw bad('Data berkas tidak valid.');
  let type = str(body.type, 100);
  if (pol.images) {
    if (part === 0) {
      const real = sniffImage(data);
      if (!real) throw bad('Berkas harus berupa gambar PNG, JPG, atau WEBP.');
      type = real;
    } else if (!IMAGE_TYPES.includes(type)) throw bad('Berkas harus berupa gambar PNG, JPG, atau WEBP.');
  }
  if (pol.once) {
    // Bukti transfer tidak dapat ditimpa: unggahan ulang memakai kunci baru (riwayat tetap utuh).
    const meta = await db.query('SELECT complete, owner FROM blob_meta WHERE key = ?', [key]);
    if (meta.length && (Number(meta[0].complete) === 1 || meta[0].owner !== user.id)) throw forbidden('Bukti transfer ini sudah tersimpan dan tidak dapat diganti.');
  }
  const now = Date.now();
  const stmts = [];
  if (part === 0) {
    stmts.push({ sql: 'DELETE FROM blobs WHERE key = ?', args: [key] });
    stmts.push({
      sql: `INSERT INTO blob_meta (key, size, type, parts, owner, complete, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?)
            ON CONFLICT(key) DO UPDATE SET size = excluded.size, type = excluded.type, parts = excluded.parts, owner = excluded.owner, complete = 0, updated_at = excluded.updated_at`,
      args: [key, size, type, parts, user.id, now]
    });
  }
  stmts.push({ sql: 'INSERT INTO blobs (key, part, data) VALUES (?, ?, ?) ON CONFLICT(key, part) DO UPDATE SET data = excluded.data', args: [key, part, data] });
  if (part === parts - 1) {
    stmts.push({ sql: 'UPDATE blob_meta SET complete = CASE WHEN (SELECT COUNT(*) FROM blobs WHERE key = ?) = parts THEN 1 ELSE 0 END, updated_at = ? WHERE key = ?', args: [key, now, key] });
  }
  await db.atomic(stmts);
  if (part === parts - 1) {
    const meta = await db.query('SELECT complete FROM blob_meta WHERE key = ?', [key]);
    if (!meta.length || Number(meta[0].complete) !== 1) return { ok: false, error: 'Unggahan berkas tidak lengkap. Coba lagi.' };
  }
  return { ok: true, part, parts };
}

async function blobGet(db, req, body) {
  const { user } = await requireUser(db, req);
  const ctx = rules.makeCtx(user);
  const key = str(body.key, 240);
  const pol = blobPolicy(ctx, key);
  if (!pol || !pol.read) throw forbidden('Anda tidak berhak membuka berkas ini.');
  if (pol.wb && !(await wbAccess(db, user, ctx, pol.wb, false))) throw forbidden('Berkas whiteboard ini hanya untuk anggota kelasnya.');
  const part = Math.max(0, int(body.part, 0));
  const [meta, data] = await db.run([
    { sql: 'SELECT size, type, parts, complete FROM blob_meta WHERE key = ?', args: [key] },
    { sql: 'SELECT data FROM blobs WHERE key = ? AND part = ?', args: [key, part] }
  ]);
  if (!meta.length || Number(meta[0].complete) !== 1 || !data.length) return { ok: false, missing: true, error: 'Berkas tidak ditemukan di server.' };
  return { ok: true, size: Number(meta[0].size), type: meta[0].type || '', parts: Number(meta[0].parts), part, data: data[0].data };
}

async function blobDel(db, req, body) {
  const { user } = await requireUser(db, req);
  const ctx = rules.makeCtx(user);
  const prefix = str(body.prefix, 240);
  if (prefix) {
    if (!/^(music|cap|wb):[A-Za-z0-9_.:-]*$/.test(prefix)) throw bad('Prefix tidak valid.');
    // Prefix whiteboard minimal satu kelas ("wb:<kelas>:"); diuji dengan berkas contoh di bawahnya.
    const pol = blobPolicy(ctx, prefix.startsWith('wb:') ? (/^wb:[^:]+:$/.test(prefix) ? prefix + 'x:x' : prefix + 'x') : prefix + 'x');
    if (!pol || !pol.del || (prefix.startsWith('cap:') && !/^cap:[^:]+:/.test(prefix) && !ctx.isAdmin)) throw forbidden('Anda tidak berhak menghapus berkas ini.');
    if (pol.wb && !(await wbAccess(db, user, ctx, pol.wb, true))) throw forbidden('Anda tidak berhak menghapus berkas whiteboard kelas ini.');
    const end = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
    await db.atomic([
      { sql: 'DELETE FROM blobs WHERE key >= ? AND key < ?', args: [prefix, end] },
      { sql: 'DELETE FROM blob_meta WHERE key >= ? AND key < ?', args: [prefix, end] }
    ]);
    return { ok: true };
  }
  const key = str(body.key, 240);
  const pol = blobPolicy(ctx, key);
  if (!pol || !pol.del) throw forbidden('Anda tidak berhak menghapus berkas ini.');
  if (pol.wb && !(await wbAccess(db, user, ctx, pol.wb, true))) throw forbidden('Anda tidak berhak menghapus berkas whiteboard kelas ini.');
  await db.atomic([
    { sql: 'DELETE FROM blobs WHERE key = ?', args: [key] },
    { sql: 'DELETE FROM blob_meta WHERE key = ?', args: [key] }
  ]);
  return { ok: true };
}

/* ============================ AI PROXY ============================
 * Multi-penyedia: Gemini, Groq, Mistral, OpenRouter, atau endpoint
 * kompatibel OpenAI. Permintaan berformat Gemini diterjemahkan oleh
 * js/ai-providers.js. Bila penyedia utama gagal (kuota habis, kunci
 * salah, server/jaringan bermasalah), penyedia lain yang kuncinya sudah
 * diisi dicoba otomatis (dapat dimatikan: aiFallback = false). */
const AI_DEADLINE_MS = 55000;

/** Satu panggilan ke satu penyedia → { ok, status, data } atau { ok:false, code, error }. */
async function callAiProvider(c, payload, timeoutMs, plain) {
  const reqDef = aiProviders.buildRequest(c, payload, { plain, noJson: plain });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(reqDef.url, { method: 'POST', headers: reqDef.headers, body: JSON.stringify(reqDef.body), signal: ctrl.signal });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    return aiProviders.normalizeResponse(c, res.status, data);
  } catch (e) {
    const timeout = e && e.name === 'AbortError';
    return { ok: false, code: timeout ? 'timeout' : 'network',
      error: timeout ? `${c.label}: permintaan melebihi batas waktu.` : `Server tidak dapat menghubungi ${c.label}.` };
  } finally {
    clearTimeout(timer);
  }
}

/** Batas ukuran permintaan AI agar satu panggilan tidak menghabiskan kuota/memori. */
const AI_MAX_PAYLOAD = 400000;

async function aiProxy(db, req, body) {
  const { user } = await requireUser(db, req);
  const now = Date.now();
  const key = 'ai:' + user.id;
  const st = await security.throttleState(db, key, now);
  if (st.lockedFor > 0) return { ok: true, status: 429, data: { error: { message: 'Batas permintaan AI tercapai. Tunggu 2 menit.' } } };
  await security.throttleFail(db, key, { limit: 60, windowMs: 10 * 60000, lockMs: 2 * 60000 }, now);
  const s = await store.readSettings(db, aiProviders.SETTING_KEYS);
  // Uji koneksi (admin saja): satu penyedia tertentu, boleh memakai kunci yang belum disimpan.
  const isTest = user.role === 'admin' && body.test === true && !!aiProviders.PROVIDERS[str(body.provider, 30)];
  const testKey = isTest ? str(body.testKey, 300).trim() : '';
  if (s.aiEnabled === false && !isTest) return { ok: false, code: 'disabled', error: 'Fitur AI sedang dimatikan oleh admin pada menu Pengaturan.' };
  const payload = body.payload && typeof body.payload === 'object' ? body.payload : null;
  if (!payload || !Array.isArray(payload.contents)) throw bad('Permintaan AI tidak valid.');
  if (JSON.stringify(payload).length > AI_MAX_PAYLOAD) return { ok: false, code: 'toolarge', error: 'Permintaan AI terlalu panjang. Perpendek pertanyaan atau mulai percakapan baru.' };
  // Mode gabungan: pengaturan admin; klien boleh menurunkan ke "single" (fitur ringan),
  // dan admin/tutor boleh meminta "ensemble" bila minimal 2 penyedia siap.
  let mode = aiProviders.modeOf(s);
  if (body.mode === 'single') mode = 'single';
  else if (body.mode === 'ensemble' && (user.role === 'admin' || user.role === 'guru')) mode = 'ensemble';
  const chain = isTest
    ? aiProviders.chain(s, { only: str(body.provider, 30), key: testKey && testKey !== MASK ? testKey : '', model: str(body.model, 120), endpoint: str(body.endpoint, 300) })
    : aiProviders.chain(s, { all: mode === 'ensemble' });
  if (!chain.length) {
    return { ok: false, code: 'nokey', error: isTest ? 'Kunci API/endpoint penyedia ini belum diisi atau tidak valid.'
      : 'Kunci API AI belum diisi. Admin dapat menambahkannya di Pengaturan → Integrasi AI.' };
  }
  const perCall = Math.min(AI_DEADLINE_MS, Math.max(5000, Number(s.aiTimeoutMs) || 30000));
  const out = await aiProviders.run(chain, payload, {
    call: callAiProvider, mode: isTest ? 'single' : mode, size: aiProviders.ensembleSize(s),
    deadlineMs: AI_DEADLINE_MS, perCallMs: perCall
  });
  if (Math.random() < 0.15) pruneAiChats(db, Date.now()).catch(() => {});
  const r = out.r;
  const meta = { tried: out.tried, ensemble: out.ensemble || null };
  if (r && r.ok && !aiProviders.shouldFallback(r)) {
    return Object.assign({ ok: true, status: r.status, data: r.data, provider: out.c.id, model: out.c.model }, meta);
  }
  if (r && r.code) return Object.assign({ ok: false, code: r.code, error: r.error, provider: out.c ? out.c.id : '' }, meta);
  return Object.assign({ ok: true, status: r ? r.status : 502, data: r ? r.data : null, provider: out.c ? out.c.id : '' }, meta);
}

/** Daftar model sebuah penyedia (admin saja) — membantu memilih nama model yang benar. */
async function aiModels(db, req, body) {
  const { user } = await requireUser(db, req);
  if (user.role !== 'admin') throw forbidden('Hanya admin yang dapat melihat daftar model.');
  const id = str(body.provider, 30);
  if (!aiProviders.PROVIDERS[id]) throw bad('Penyedia tidak dikenal.');
  const s = await store.readSettings(db, aiProviders.SETTING_KEYS);
  const testKey = str(body.testKey, 300).trim();
  const list = aiProviders.chain(s, { only: id, key: testKey && testKey !== MASK ? testKey : '', model: 'x', endpoint: str(body.endpoint, 300) });
  if (!list.length) return { ok: false, code: 'nokey', error: 'Isi kunci API (dan Base URL untuk gateway) terlebih dahulu.' };
  const c = list[0];
  const def = aiProviders.listModelsRequest(c);
  if (!def.url) return { ok: false, code: 'noendpoint', error: 'Base URL tidak valid.' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(def.url, { method: 'GET', headers: def.headers, signal: ctrl.signal });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status < 200 || res.status >= 300) {
      const msg = data && data.error ? (data.error.message || String(data.error)) : (data && data.message) || ('HTTP ' + res.status);
      return { ok: false, code: 'http', status: res.status, error: String(msg).slice(0, 300) };
    }
    return { ok: true, models: aiProviders.parseModels(c, data) };
  } catch (e) {
    return { ok: false, code: e && e.name === 'AbortError' ? 'timeout' : 'network', error: `Server tidak dapat menghubungi ${c.label}.` };
  } finally {
    clearTimeout(timer);
  }
}

/* Riwayat chat AI disimpan maksimal 7 hari sejak pesan terakhir. Utas yang
 * kedaluwarsa dihapus di server (tombstone) agar ikut terhapus di semua
 * perangkat, termasuk milik pengguna yang tidak membuka LMS lagi. */
const AI_CHAT_TTL_MS = 7 * 86400000;
async function pruneAiChats(db, now) {
  const cutoff = now - AI_CHAT_TTL_MS;
  const { tx, rows } = await db.begin([
    "UPDATE meta SET value = value WHERE name = 'ver'",
    "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
    { sql: "SELECT id FROM kv WHERE k = 'lms_ai_chats' AND v IS NOT NULL AND COALESCE(CAST(json_extract(v, '$.updatedAt') AS INTEGER), 0) < ? LIMIT 300", args: [cutoff] }
  ]);
  const ids = rows[2].map(r => r.id);
  if (!ids.length) { await tx.rollback(); return 0; }
  let ver = Number(rows[1][0] && rows[1][0].v) || 0;
  const stmts = ids.map(id => {
    ver++;
    return { sql: "UPDATE kv SET v = NULL, ver = ?, updated_at = ?, updated_by = 'system' WHERE k = 'lms_ai_chats' AND id = ?", args: [ver, now, id] };
  });
  stmts.push({ sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] });
  await tx.commit(stmts);
  return ids.length;
}

async function agentProxy(db, req, body) {
  const { user } = await requireUser(db, req);
  if (!['admin', 'guru'].includes(user.role)) throw forbidden('Agent API hanya untuk admin/tutor.');
  const s = await store.readSettings(db, ['aiEnabled', 'tinyfishApiKey', 'tinyfishEndpoint']);
  if (s.aiEnabled === false) return { ok: false, code: 'disabled', error: 'Fitur AI sedang dimatikan oleh admin pada menu Pengaturan.' };
  const endpoint = String(s.tinyfishEndpoint || '').trim();
  const apiKey = String(s.tinyfishApiKey || '').trim();
  if (!/^https:\/\//i.test(endpoint)) return { ok: false, code: 'noendpoint', error: 'Endpoint Agent API (https) belum diisi di Pengaturan → Integrasi AI.' };
  if (!apiKey) return { ok: false, code: 'nokey', error: 'Kunci Agent API belum diisi di Pengaturan → Integrasi AI.' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 58000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      body: JSON.stringify({ url: str(body.url, 2000), goal: str(body.goal, 4000) }), signal: ctrl.signal
    });
    const text = await res.text();
    return { ok: true, status: res.status, contentType: res.headers.get('content-type') || '', text: text.slice(0, 2000000) };
  } catch (e) {
    return { ok: false, code: e && e.name === 'AbortError' ? 'timeout' : 'network', error: 'Agent API tidak dapat dihubungi dari server.' };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  HttpError, health, publicNews, login, quizAnswer, register, logout, verify, sync, pwVault, sessionReview, gamiReset,
  blobPut, blobGet, blobDel, aiProxy, aiModels, agentProxy, pushKey, pushSubscribe, pushTest,
  _internals: { normalizeChanges, mergeChange, viewSig, publicUser, pruneAiChats }
};
