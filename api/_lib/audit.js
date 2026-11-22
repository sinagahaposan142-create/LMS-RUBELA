/* =====================================================================
 * api/_lib/audit.js — Riwayat Aktivitas otomatis di server
 * ---------------------------------------------------------------------
 * Setiap perubahan yang diterima /api/rubela (sync) dicatat di dalam
 * transaksi yang sama, atas nama pelaku dari sesi. Klien tidak dapat
 * melewati atau memalsukan catatan ini. Bahasa & aturan pencatatan ada di
 * js/audit-catalog.js (dipakai juga mode lokal).
 *
 * Perubahan sejenis dari pelaku yang sama dalam 10 menit digabung ke satu
 * entri ber-id tetap (AuditCatalog.entryId), sehingga entri itu dibaca lalu
 * diperbarui (bukan ditambah) — riwayat tetap ringkas di database & perangkat.
 * ===================================================================*/
'use strict';
const AC = require('../../js/audit-catalog.js');
const security = require('./security');

const KEY = 'lms_activity_log';
const parse = (v) => { if (v == null) return null; try { return JSON.parse(v); } catch (e) { return null; } };

/**
 * Pengumpul perubahan untuk satu permintaan sync.
 * @param {{id,role,name,username}} actor
 */
function createAuditor(actor, now) {
  const changes = [];
  const batch = security.randomId('bt');
  return {
    batch,
    /** Catat satu perubahan yang sudah diterima (before/after = nilai tersimpan). */
    note(k, id, before, after, opts) {
      if (!AC.audited(k)) return;
      changes.push({ k, id, before, after, password: !!(opts && opts.password) });
    },
    get size() { return changes.length; },
    /**
     * Baca rujukan nama + entri gabungan yang sudah ada (satu putaran ke database), lalu tulis entri.
     * @param tx          transaksi aktif (tx.run)
     * @param known       Map("k\u0001id" → nilai) record yang sudah dibaca/ditulis di permintaan ini
     * @param put(k, id, value, seq)
     */
    async flush(tx, known, put) {
      if (!changes.length) return 0;
      const refVals = new Map(known);
      const missing = new Map();          // k → Set(id)
      const ref = (k, id) => {
        const key = k + '\u0001' + id;
        if (refVals.has(key)) return refVals.get(key);
        if (!missing.has(k)) missing.set(k, new Set());
        missing.get(k).add(String(id).slice(0, 200));
        return null;
      };
      const ctx = { actor, ref };
      // Putaran 1: kenali aksi & kelompok (id entri), sekaligus kumpulkan nama rujukan yang belum ada.
      changes.forEach(ch => { AC.refsOf(ch).forEach(([k, id]) => ref(k, id)); });
      const first = changes.map(ch => AC.describe(ch, ctx)).filter(Boolean);
      if (!first.length) return 0;
      const ids = [...new Set(first.map(d => AC.entryId(actor.id, d, now)))];
      const stmts = [{ sql: `SELECT id, v, seq FROM kv WHERE k = '${KEY}' AND v IS NOT NULL AND id IN (${ids.map(() => '?').join(',')})`, args: ids }];
      const refKeys = [...missing.keys()];
      refKeys.forEach(k => {
        const list = [...missing.get(k)].slice(0, 200);
        stmts.push({ sql: `SELECT id, v FROM kv WHERE k = ? AND v IS NOT NULL AND id IN (${list.map(() => '?').join(',')})`, args: [k].concat(list) });
      });
      const res = await tx.run(stmts);
      refKeys.forEach((k, i) => (res[i + 1] || []).forEach(r => refVals.set(k + '\u0001' + r.id, parse(r.v))));
      missing.forEach((set, k) => set.forEach(id => { if (!refVals.has(k + '\u0001' + id)) refVals.set(k + '\u0001' + id, null); }));
      const existing = new Map((res[0] || []).map(r => [r.id, { v: parse(r.v), seq: Number(r.seq) || 0 }]));
      // Putaran 2: deskripsi lengkap dengan nama rujukan, lalu gabungkan per entri.
      const out = new Map();
      changes.forEach(ch => {
        const d = AC.describe(ch, ctx);
        if (!d) return;
        const id = AC.entryId(actor.id, d, now);
        const cur = out.has(id) ? out.get(id) : (existing.get(id) ? existing.get(id).v : null);
        out.set(id, AC.merge(cur, d, actor, now, batch));
      });
      out.forEach((entry, id) => put(KEY, id, entry, existing.get(id) ? existing.get(id).seq : 0));
      return out.size;
    }
  };
}

/** Tulis satu entri peristiwa (mis. masuk/keluar) dalam transaksi kecil sendiri. */
async function appendEvent(db, entry) {
  const now = Date.now();
  const { tx, rows } = await db.begin([
    "UPDATE meta SET value = value WHERE name = 'ver'",
    "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
    { sql: `SELECT v, seq FROM kv WHERE k = '${KEY}' AND id = ?`, args: [entry.id] }
  ]);
  try {
    const ver = (Number(rows[1][0] && rows[1][0].v) || 0) + 1;
    const prev = rows[2][0] ? parse(rows[2][0].v) : null;
    const value = prev && prev.action === entry.action ? Object.assign({}, prev, { lastAt: entry.at, count: (Number(prev.count) || 1) + 1, detail: entry.detailFor ? entry.detailFor((Number(prev.count) || 1) + 1) : prev.detail }) : entry;
    delete value.detailFor;
    const seq = rows[2][0] ? Number(rows[2][0].seq) || ver : ver;
    await tx.commit([
      { sql: `INSERT INTO kv (k, id, v, ver, seq, updated_at, updated_by) VALUES ('${KEY}', ?, ?, ?, ?, ?, ?)
              ON CONFLICT(k, id) DO UPDATE SET v = excluded.v, ver = excluded.ver, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        args: [entry.id, JSON.stringify(value), ver, seq, now, entry.actorId || 'system'] },
      { sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] }
    ]);
  } catch (e) {
    await tx.rollback();
    throw e;
  }
}

/** Hapus (tombstone) entri yang lebih tua dari masa simpan pengaturan admin `activityRetentionDays`. */
async function prune(db, now) {
  const [setRows] = await db.run([{ sql: "SELECT v FROM kv WHERE k = 'lms_settings' AND id = 'activityRetentionDays' AND v IS NOT NULL", args: [] }]);
  const raw = setRows[0] ? Number(parse(setRows[0].v)) : NaN;
  const days = Number.isFinite(raw) && raw >= 30 && raw <= 730 ? Math.round(raw) : AC.RETENTION_DAYS;
  const cutoff = now - days * 86400000;
  const { tx, rows } = await db.begin([
    "UPDATE meta SET value = value WHERE name = 'ver'",
    "SELECT CAST(value AS INTEGER) AS v FROM meta WHERE name = 'ver'",
    { sql: `SELECT id FROM kv WHERE k = '${KEY}' AND v IS NOT NULL AND updated_at < ? LIMIT 500`, args: [cutoff] }
  ]);
  const ids = rows[2].map(r => r.id);
  if (!ids.length) { await tx.rollback(); return 0; }
  let ver = Number(rows[1][0] && rows[1][0].v) || 0;
  const stmts = ids.map(id => { ver++; return { sql: `UPDATE kv SET v = NULL, ver = ?, updated_at = ?, updated_by = 'system' WHERE k = '${KEY}' AND id = ?`, args: [ver, now, id] }; });
  stmts.push({ sql: "UPDATE meta SET value = ? WHERE name = 'ver'", args: [String(ver)] });
  await tx.commit(stmts);
  return ids.length;
}

module.exports = { createAuditor, appendEvent, prune, KEY };
