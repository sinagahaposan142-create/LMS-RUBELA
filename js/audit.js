/* =====================================================================
 * js/audit.js — Riwayat Aktivitas otomatis untuk mode lokal
 * ---------------------------------------------------------------------
 * Mode server: server mencatat sendiri setiap perubahan (api/_lib/audit.js),
 * jadi modul ini tidak aktif. Mode lokal (tanpa backend): perubahan pada
 * kunci data yang diaudit (js/audit-catalog.js) dibandingkan per record lalu
 * dicatat ke lms_activity_log dengan bahasa & penggabungan yang sama.
 * Penulisan saat halaman dimuat (data contoh & migrasi) tidak dicatat.
 * ===================================================================*/
(function (global) {
  'use strict';
  const AC = global.AuditCatalog;
  const CAT = global.LMSSyncCatalog;
  const proto = global.Storage && Storage.prototype;
  if (!AC || !CAT || !proto) return;
  if (global.Sync && typeof Sync.isServer === 'function' && Sync.isServer()) return;

  const LS = global.localStorage;
  const rawGet = proto.getItem, rawSet = proto.setItem;
  const KEY = 'lms_activity_log';
  const MAX = 3000;
  const snaps = new Map();              // kunci → nilai sebelum perubahan pertama di jendela ini
  let timer = null;
  let ready = false;
  // Penulisan saat memuat (data contoh, migrasi, perapian otomatis) bukan aktivitas pengguna.
  global.addEventListener('load', () => setTimeout(() => { ready = true; }, 2000));

  const parse = (s, d) => { if (s == null) return d; try { return JSON.parse(s); } catch (e) { return d; } };
  const actor = () => { const s = parse(rawGet.call(LS, 'lms_session'), null); return s && s.id ? s : null; };

  proto.setItem = function (k, v) {
    if (this === LS && ready && AC.audited(k) && !snaps.has(k)) snaps.set(k, rawGet.call(this, k));
    const out = rawSet.call(this, k, v);
    if (snaps.size && !timer) timer = setTimeout(flush, 250);
    return out;
  };

  /** Pasangan id → record untuk satu kunci katalog. */
  function entriesOf(k, str) {
    const meta = CAT.info(k);
    const v = parse(str, null);
    const out = new Map();
    if (!meta || v == null) return out;
    if (meta.type === CAT.RECORDS) (Array.isArray(v) ? v : []).forEach(r => { const id = CAT.idOf(k, r); if (id) out.set(id, r); });
    else if (meta.type === CAT.MAP) Object.keys(v || {}).forEach(id => out.set(id, v[id]));
    else out.set('*', v);
    return out;
  }

  function flush() {
    timer = null;
    const who = actor();
    const jobs = [...snaps.entries()];
    snaps.clear();
    if (!who) return;
    const cache = new Map();
    const ref = (k, id) => {
      if (!cache.has(k)) cache.set(k, entriesOf(k, rawGet.call(LS, k)));
      return cache.get(k).get(String(id)) || null;
    };
    const ctx = { actor: who, ref };
    const now = Date.now();
    const list = parse(rawGet.call(LS, KEY), []);
    const log = Array.isArray(list) ? list : [];
    const byId = new Map(log.map((e, i) => [e.id, i]));
    const batch = 'bt_' + now.toString(36);
    let changed = false;
    jobs.forEach(([k, prevStr]) => {
      const before = entriesOf(k, prevStr);
      const after = entriesOf(k, rawGet.call(LS, k));
      const ids = new Set([...before.keys(), ...after.keys()]);
      ids.forEach(id => {
        const b = before.get(id) || null, a = after.get(id) || null;
        if (b && a && CAT.canon(b) === CAT.canon(a)) return;
        const d = AC.describe({ k, id, before: b, after: a }, ctx);
        if (!d) return;
        const eid = AC.entryId(who.id, d, now);
        const i = byId.has(eid) ? byId.get(eid) : -1;
        const e = AC.merge(i >= 0 ? log[i] : null, d, who, now, batch);
        if (i >= 0) log[i] = e; else { byId.set(eid, log.length); log.push(e); }
        changed = true;
      });
    });
    if (!changed) return;
    const days = Number((parse(rawGet.call(LS, 'lms_settings'), {}) || {}).activityRetentionDays) || AC.RETENTION_DAYS;
    const cutoff = now - days * 86400000;
    rawSet.call(LS, KEY, JSON.stringify(log.filter(e => (Number(e.lastAt) || Number(e.at) || 0) >= cutoff).slice(-MAX)));
  }

  global.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); flush(); } });
})(window);
