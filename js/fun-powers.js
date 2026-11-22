/* =====================================================================
 * js/fun-powers.js — Fitur Seru Main Bareng (guncang teman, kabut, dll.)
 * ---------------------------------------------------------------------
 * Katalog jurus seru + syarat pakainya. Dipakai browser (js/game-room.js,
 * js/games-admin.js) dan server (api/_lib/rules.js) sehingga keduanya
 * menegakkan aturan yang sama. Admin mengubah syarat & teks aturan di
 * Kelola Game Battle → Fitur Seru (pengaturan `funPowers`).
 * ===================================================================*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FunPowers = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* target: 'friend' = pilih teman; 'self' = untuk diri sendiri. modes: jenis ruang yang mendukung. */
  const CATALOG = Object.freeze([
    { key: 'shake', name: 'Guncang Teman', icon: '📳', target: 'friend', disrupt: true, modes: ['raid', 'race'], cost: 1, desc: 'Layar temanmu bergetar 4 detik.' },
    { key: 'fog', name: 'Kabut', icon: '🌫', target: 'friend', disrupt: true, modes: ['raid', 'race'], cost: 1, desc: 'Soal di layar temanmu buram 4 detik.' },
    { key: 'freeze', name: 'Bekukan', icon: '🧊', target: 'friend', disrupt: true, modes: ['raid', 'race'], cost: 2, desc: 'Tombol temanmu terkunci 3 detik.' },
    { key: 'eraser', name: 'Penghapus', icon: '🩹', target: 'self', modes: ['raid', 'race'], cost: 1, desc: 'Buang satu pilihan salah di soalmu.' },
    { key: 'double', name: 'Serangan Ganda', icon: '⚡', target: 'self', modes: ['raid'], cost: 2, desc: 'Jurusmu ronde ini berdampak 2× bila benar.' },
    { key: 'shield', name: 'Perisai', icon: '🛡', target: 'self', modes: ['raid', 'race'], cost: 1, desc: 'Tahan satu gangguan berikutnya selama 30 detik.' },
    { key: 'cheer', name: 'Kirim Semangat', icon: '👏', target: 'friend', modes: ['raid', 'race'], cost: 0, desc: 'Sapa temanmu; muncul juga di layar kelas.' }
  ]);
  const KEYS = CATALOG.map(c => c.key);
  const byKey = (k) => CATALOG.find(c => c.key === k) || null;

  const DEFAULT_TERMS = [
    'Fitur seru hanya aktif bila minimal 2 mentee bermain di ruang yang sama dan tutor/admin menyalakannya.',
    'Energi didapat dari jawaban benar. Pakai seperlunya; tiap jurus punya harga energi dan jeda.',
    'Teman yang baru saja diganggu terlindungi beberapa detik. Dilarang mengeroyok satu orang.',
    'Gunakan untuk bersenang-senang. Tutor dapat mematikan fitur ini kapan saja bila mengganggu belajar.'
  ].join('\n');

  const DEFAULTS = Object.freeze({ enabled: true, minPlayers: 2, tokenEvery: 2, maxTokens: 3, maxUses: 6, cooldownSec: 15, protectSec: 10 });
  const LIMITS = { minPlayers: [2, 10], tokenEvery: [1, 10], maxTokens: [1, 10], maxUses: [1, 30], cooldownSec: [5, 120], protectSec: [0, 60] };
  const CHEER_GAP = 8000;           // jeda kirim semangat
  const SHIELD_MS = 30000;
  const EVENT_MAX = 40;

  const int = (v, k) => { const n = Math.round(Number(v)); const [lo, hi] = LIMITS[k]; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : DEFAULTS[k]; };

  /** Pengaturan mentah → konfigurasi lengkap & valid. */
  function config(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const out = { enabled: s.enabled !== false, abilities: {} };
    Object.keys(LIMITS).forEach(k => { out[k] = s[k] == null ? DEFAULTS[k] : int(s[k], k); });
    CATALOG.forEach(a => {
      const x = (s.abilities && s.abilities[a.key]) || {};
      const cost = Number(x.cost);
      out.abilities[a.key] = { on: x.on !== false, cost: a.cost === 0 ? 0 : (Number.isFinite(cost) ? Math.max(1, Math.min(5, Math.round(cost))) : a.cost) };
    });
    const terms = String(s.terms == null ? '' : s.terms).replace(/[<>]/g, '').trim().slice(0, 1500);
    out.terms = terms || DEFAULT_TERMS;
    return out;
  }

  /** Jurus yang bisa dipakai di ruang ini (dinyalakan admin & tutor, sesuai jenis ruang). */
  function roomAbilities(cfg, room) {
    if (!cfg.enabled || !room || !room.fun || !room.fun.on) return [];
    const picked = Array.isArray(room.fun.abilities) ? room.fun.abilities : KEYS;
    return CATALOG.filter(a => cfg.abilities[a.key].on && picked.includes(a.key) && a.modes.includes(room.kind));
  }

  const correctCount = (player) => Object.values((player && player.ans) || {}).filter(a => a && a.ok).length;
  const spent = (cfg, events) => (events || []).reduce((n, e) => n + (cfg.abilities[e.k] ? cfg.abilities[e.k].cost : 0), 0);
  /** Energi yang bisa dipakai sekarang. */
  const energy = (cfg, player) => Math.max(0, Math.min(cfg.maxTokens, Math.floor(correctCount(player) / cfg.tokenEvery) - spent(cfg, player && player.pw)));
  const usedCount = (player) => ((player && player.pw) || []).filter(e => e.k !== 'cheer').length;

  /**
   * Boleh pakai jurus sekarang? '' bila boleh, atau alasannya (kalimat untuk mentee).
   * o = { cfg, room, player, players (jumlah), key, now }.
   */
  function blockReason(o) {
    const { cfg, room, player, players, key, now } = o;
    const a = byKey(key);
    if (!a || !roomAbilities(cfg, room).some(x => x.key === key)) return 'Jurus ini tidak aktif di ruang ini.';
    if (players < cfg.minPlayers) return `Aktif bila minimal ${cfg.minPlayers} mentee bermain.`;
    if (!player || !player.agreed) return 'Setujui aturan fitur seru dulu.';
    const list = (player.pw || []);
    if (list.length >= EVENT_MAX) return 'Batas pemakaian di ruang ini sudah habis.';
    if (key === 'cheer') {
      const last = [...list].reverse().find(e => e.k === 'cheer');
      return last && now - last.at < CHEER_GAP ? 'Tunggu sebentar sebelum mengirim lagi.' : '';
    }
    if (usedCount(player) >= cfg.maxUses) return `Batas ${cfg.maxUses} jurus per ruang sudah habis.`;
    if (energy(cfg, player) < cfg.abilities[key].cost) return `Butuh ${cfg.abilities[key].cost} energi. Jawab benar untuk mengisinya.`;
    const lastPower = [...list].reverse().find(e => e.k !== 'cheer');
    const wait = lastPower ? Math.ceil((lastPower.at + cfg.cooldownSec * 1000 - now) / 1000) : 0;
    return wait > 0 ? `Tunggu ${wait} detik lagi.` : '';
  }

  return { CATALOG, KEYS, byKey, config, roomAbilities, energy, correctCount, usedCount, blockReason, DEFAULTS, LIMITS, DEFAULT_TERMS, SHIELD_MS, EVENT_MAX, CHEER_GAP };
});
