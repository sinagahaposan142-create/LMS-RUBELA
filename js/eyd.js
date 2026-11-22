/* =====================================================================
 * js/eyd.js — Tantangan EYD V (Ejaan Bahasa Indonesia yang Disempurnakan, Edisi V)
 * ---------------------------------------------------------------------
 * Kerangka materi (4 materi × 35 sub materi) disimpan sebagai Materi & Sub Materi
 * biasa (lms_topics) di satu subtest; peta id-nya di pengaturan `eydMap`.
 * Soal EYD = soal Bank Soal yang materinya salah satu dari 4 materi EYD, sehingga
 * tutor juga dapat menambah soal lewat Bank Soal, Pusat Soal, impor Excel/Word/PDF.
 *
 * Mentee (tab Arena "✍️ EYD"):
 *   - Tantangan harian 10 soal: sub materi terlemah didahulukan (riwayat DB.qh*),
 *     maksimal 2 soal per sub materi agar bervariasi.
 *   - Peta penguasaan 35 sub materi, latihan per materi/sub materi.
 *   - Semua format yang dinilai otomatis (Games.AnswerUI + Exam.gradeQuestion).
 *   - Tercatat ke streak sebagai jenis aktivitas 'eyd' (DB.LEARNING_TYPES) dan
 *     berjalan dalam mode aman Arena bila diaktifkan admin.
 * Admin (kartu di Arena Belajar): pasang kerangka + paket awal (js/eyd-pack.js,
 * dimuat saat dibutuhkan), ambil dari Pusat Soal, buat massal, impor Excel/Word/PDF.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const SETTING = 'eydMap';
  const SESSION_N = 10;

  const ASPECTS = [
    { key: 'h', name: 'EYD V · Pemakaian Huruf', short: 'Pemakaian Huruf', icon: '🔤', subs: [
      ['abjad', 'Huruf abjad'], ['vokal', 'Huruf vokal'], ['konsonan', 'Huruf konsonan'], ['gvokal', 'Gabungan huruf vokal'],
      ['gkonsonan', 'Gabungan huruf konsonan'], ['kapital', 'Huruf kapital'], ['miring', 'Huruf miring'], ['tebal', 'Huruf tebal']] },
    { key: 'k', name: 'EYD V · Penulisan Kata', short: 'Penulisan Kata', icon: '✏️', subs: [
      ['dasar', 'Kata dasar'], ['turunan', 'Kata turunan'], ['penggal', 'Pemenggalan kata'], ['depan', 'Kata depan'],
      ['partikel', 'Partikel'], ['singkatan', 'Singkatan dan akronim'], ['angka', 'Angka dan bilangan'],
      ['ganti', 'Kata ganti ku-, kau-, -ku, -mu, dan -nya'], ['sandang', 'Kata sandang si dan sang']] },
    { key: 't', name: 'EYD V · Pemakaian Tanda Baca', short: 'Tanda Baca', icon: '❗', subs: [
      ['titik', 'Tanda titik (.)'], ['koma', 'Tanda koma (,)'], ['titikkoma', 'Tanda titik koma (;)'], ['titikdua', 'Tanda titik dua (:)'],
      ['hubung', 'Tanda hubung (-)'], ['pisah', 'Tanda pisah (—)'], ['tanya', 'Tanda tanya (?)'], ['seru', 'Tanda seru (!)'],
      ['elipsis', 'Tanda elipsis (…)'], ['petik', 'Tanda petik ("…")'], ['petiktunggal', 'Tanda petik tunggal (\'…\')'],
      ['kurung', 'Tanda kurung ((…))'], ['kurungsiku', 'Tanda kurung siku ([…])'], ['garismiring', 'Tanda garis miring (/)'],
      ['apostrof', 'Tanda penyingkat atau apostrof (\')']] },
    { key: 's', name: 'EYD V · Penulisan Unsur Serapan', short: 'Unsur Serapan', icon: '🌐', subs: [
      ['pengantar', 'Pengantar unsur serapan'], ['umum', 'Kaidah umum penyerapan'], ['khusus', 'Kaidah khusus penyerapan']] }
  ];
  const SUBS = ASPECTS.flatMap(a => a.subs.map(([k, n]) => ({ key: a.key + '.' + k, aspect: a.key, name: n })));
  const SUB_BY_KEY = new Map(SUBS.map(s => [s.key, s]));
  const ASPECT_BY_KEY = new Map(ASPECTS.map(a => [a.key, a]));
  const AUTO = new Set(['Pilihan Ganda', 'Pilihan Lebih dari Satu', 'Benar/Salah', 'Isian Singkat', 'Benar/Salah Majemuk', 'Majemuk Kompleks', 'Menjodohkan', 'Urutan']);
  const defaultSubtest = () => { const s = (DB.SUBTESTS || []).find(x => x.code === 'PBM'); return s ? s.name : ((DB.SUBTESTS || [])[0] || {}).name; };

  /* ---------------- konfigurasi & identifikasi soal ---------------- */
  function cfg() {
    const m = DB.getSettings()[SETTING];
    return m && typeof m === 'object' && typeof m.subtest === 'string' && m.aspects && m.subs ? m : null;
  }
  let idCache = { sig: '', aspectOf: new Map(), subOf: new Map() };
  function ids() {
    const c = cfg();
    const sig = c ? JSON.stringify([c.subtest, c.aspects, c.subs]) : '';
    if (sig === idCache.sig) return idCache;
    const aspectOf = new Map(), subOf = new Map();
    if (c) {
      Object.keys(c.aspects).forEach(k => { if (ASPECT_BY_KEY.has(k) && c.aspects[k]) aspectOf.set(c.aspects[k], k); });
      Object.keys(c.subs).forEach(k => { if (SUB_BY_KEY.has(k) && c.subs[k]) subOf.set(c.subs[k], k); });
    }
    idCache = { sig, aspectOf, subOf };
    return idCache;
  }
  /** Kerangka terpasang (minimal satu materi EYD masih ada). */
  function installed() {
    const c = cfg();
    return !!(c && global.Topics && Object.values(c.aspects).some(id => Topics.get(id)));
  }
  function isEydQuestion(q) {
    const c = cfg();
    return !!(c && q && q.subject === c.subtest && q.topicId && ids().aspectOf.has(q.topicId));
  }
  const aspectKeyOf = (q) => ids().aspectOf.get(q.topicId) || null;
  const subKeyOf = (q) => {
    const k = ids().subOf.get(q.subtopicId);
    return k && k[0] === aspectKeyOf(q) ? k : null;
  };
  const playable = (q) => AUTO.has(q.questionType || 'Pilihan Ganda') && !q.passageId && (!global.Games || Games.autoValid(q));
  /** Soal EYD yang dapat dikerjakan mentee (dinilai otomatis, tanpa teks bacaan). */
  const questions = () => DB.getQuestions().filter(q => isEydQuestion(q) && playable(q));
  const refOf = (q) => 'b:' + q.id;
  /** Tab Arena & daftar tantangan streak tampil bila minimal 5 soal tersedia. */
  const available = () => installed() && questions().length >= 5;

  /* ---------------- pemasangan (admin) ---------------- */
  function installFramework(user, subtest) {
    if (!user || user.role !== 'admin') throw new Error('Hanya admin yang memasang kerangka EYD.');
    if (!global.Topics) throw new Error('Modul Materi & Sub Materi belum dimuat.');
    const cur = cfg();
    const st = cur ? cur.subtest : subtest;
    if (!(DB.SUBTESTS || []).some(s => s.name === st)) throw new Error('Pilih subtest untuk materi EYD.');
    const before = Topics.all().length;
    const aspects = {}, subs = {};
    ASPECTS.forEach(a => {
      aspects[a.key] = Topics.resolveNames(st, a.name, '', user).topicId;
      a.subs.forEach(([k, n]) => { subs[a.key + '.' + k] = Topics.resolveNames(st, a.name, n, user).subtopicId; });
    });
    if (Object.values(aspects).some(v => !v) || Object.values(subs).some(v => !v)) throw new Error('Sebagian materi EYD gagal dibuat. Coba lagi.');
    const same = cur && JSON.stringify(cur.aspects) === JSON.stringify(aspects) && JSON.stringify(cur.subs) === JSON.stringify(subs);
    if (!same) DB.setSetting(SETTING, { v: 1, subtest: st, aspects, subs, at: (cur && cur.at) || Date.now(), by: (cur && cur.by) || user.id });
    return Topics.all().length - before;
  }

  let packPromise = null;
  function loadPack() {
    if (global.EYDPack) return Promise.resolve(global.EYDPack);
    if (packPromise) return packPromise;
    packPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'js/eyd-pack.js?v=1';
      s.async = true;
      s.onload = () => (global.EYDPack ? resolve(global.EYDPack) : reject(new Error('Paket soal EYD tidak terbaca.')));
      s.onerror = () => { packPromise = null; reject(new Error('Paket soal EYD gagal dimuat. Periksa koneksi lalu coba lagi.')); };
      document.head.appendChild(s);
    });
    return packPromise;
  }
  function seeded(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /** Posisi kunci pilihan ganda paket: tiap blok 4 soal memakai A–D tepat sekali (urutan blok diacak tetap). */
  function keySlots(items) {
    const pg = items.filter(it => it.format === 'pg');
    const out = new Map();
    for (let b = 0; b < pg.length; b += 4) {
      const rnd = seeded('blok' + b);
      const slots = [0, 1, 2, 3];
      for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
      pg.slice(b, b + 4).forEach((it, i) => out.set(it.packId, slots[i]));
    }
    return out;
  }
  /** Baris paket → soal Bank Soal. Pilihan ganda: kunci di posisi `slot`, pengecoh diacak tetap (seed = id paket). */
  function packQuestion(it, c, slot) {
    const topicId = c.aspects[it.sub[0]], subtopicId = c.subs[it.sub];
    if (!topicId || !subtopicId) return null;
    const q = { subject: c.subtest, questionType: it.questionType, difficulty: it.difficulty, text: it.text,
      explanation: it.explanation, topicId, subtopicId, packId: it.packId };
    if (it.format === 'pg') {
      const rnd = seeded(it.packId);
      const wrong = it.body.slice(1);
      for (let i = wrong.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [wrong[i], wrong[j]] = [wrong[j], wrong[i]]; }
      const k = Number.isInteger(slot) && slot >= 0 && slot <= wrong.length ? slot : Math.floor(rnd() * it.body.length);
      q.options = wrong.slice(0, k).concat([it.body[0]], wrong.slice(k));
      q.correctIndex = k;
    } else if (it.format === 'bs') {
      q.statements = it.body.map(([text, value]) => ({ text, value: !!value }));
    } else if (it.format === 'is') {
      q.answers = it.body.slice();
      q.shortAnswerPolicy = { mode: 'exact' };      // ejaan: tanda hubung & spasi harus persis
    } else if (it.format === 'mj') {
      q.pairs = it.body.map(([left, right]) => ({ left, right }));
    } else return null;
    return q;
  }
  /** Tambahkan soal paket yang belum ada (berdasarkan id paket & teks). */
  async function installPack(user) {
    if (!user || user.role !== 'admin') throw new Error('Hanya admin yang memasang paket EYD.');
    const c = cfg();
    if (!c) throw new Error('Pasang kerangka materi EYD terlebih dahulu.');
    const pack = await loadPack();
    const all = DB.getQuestions();
    const have = new Set(all.map(q => q.packId).filter(Boolean));
    const dup = new Set(all.map(QCore.dupKey));
    const slots = keySlots(pack.items);
    let added = 0, skipped = 0;
    pack.items.forEach(it => {
      if (have.has(it.packId)) { skipped++; return; }
      const q = packQuestion(it, c, slots.get(it.packId));
      if (!q || dup.has(QCore.dupKey(q))) { skipped++; return; }
      DB.addQuestion(Object.assign({ authorId: user.id, source: 'eyd-pack' }, q));
      dup.add(QCore.dupKey(q));
      added++;
    });
    if (added) DB.logActivity('eyd.pack', `Memasang ${added} soal paket Tantangan EYD V`, 'eyd');
    return { added, skipped, total: pack.items.length };
  }
  const packCount = () => DB.getQuestions().filter(q => q.packId && String(q.packId).startsWith('eyd5-') && isEydQuestion(q)).length;

  /** Tujuan simpan untuk Buat Massal / Impor Excel / Impor Word-PDF: soal tanpa materi EYD masuk ke sub materi pilihan. */
  function importTarget(user, subKey) {
    return {
      label: 'Tantangan EYD',
      save(list, source) {
        const c = cfg();
        if (!c) throw new Error('Kerangka EYD belum terpasang.');
        const sk = SUB_BY_KEY.has(subKey) ? subKey : SUBS[0].key;
        let n = 0;
        list.forEach(q0 => {
          const q = Object.assign({}, q0, { subject: c.subtest });
          const ak = ids().aspectOf.get(q.topicId);
          if (!ak) { q.topicId = c.aspects[sk[0]]; q.subtopicId = c.subs[sk]; }
          else if (!(ids().subOf.get(q.subtopicId) || '').startsWith(ak + '.')) q.subtopicId = null;
          delete q.passageId;
          DB.addQuestion(Object.assign({ authorId: user.id, source: source || 'eyd-import' }, q));
          n++;
        });
        return n;
      }
    };
  }

  /** Soal dari Pusat Soal → EYD. Soal Bank Soal bersubtest sama dipindah materinya; lainnya disalin. */
  function adopt(items, user, subKey) {
    const c = cfg();
    if (!c) throw new Error('Kerangka EYD belum terpasang.');
    const sk = SUB_BY_KEY.has(subKey) ? subKey : SUBS[0].key;
    const ref = { topicId: c.aspects[sk[0]], subtopicId: c.subs[sk] };
    const bank = DB.getQuestions();
    const byKey = new Map(bank.map(q => [QCore.dupKey(q), q]));
    let moved = 0, copied = 0, skipped = 0;
    const done = new Set();
    items.forEach(it => {
      let src = it.src === 'bank' ? DB.getQuestion(it.id) : byKey.get(QCore.dupKey(it.q));
      if (src && done.has(src.id)) { skipped++; return; }
      if (src && isEydQuestion(src)) { skipped++; return; }
      if (src && src.subject === c.subtest && !src.passageId) {
        DB.updateQuestion(src.id, Object.assign({ updatedAt: Date.now() }, ref));
        done.add(src.id); moved++; return;
      }
      const q = QHub.cleanQ(src || it.q);
      if (!playable(q)) { skipped++; return; }
      DB.addQuestion(Object.assign(q, ref, { subject: c.subtest, authorId: user.id, source: 'pusat-soal', originRef: it.key }));
      if (src) done.add(src.id);
      copied++;
    });
    return { moved, copied, skipped };
  }

  /* ---------------- statistik penguasaan ---------------- */
  /** Per sub materi: { total, answered, mastered, review, pct (benar dari yang dijawab) }. */
  function mastery(userId, qs) {
    const h = DB.qHistory(userId);
    const rows = new Map(SUBS.map(s => [s.key, { total: 0, answered: 0, mastered: 0, review: 0 }]));
    (qs || questions()).forEach(q => {
      const r = rows.get(subKeyOf(q));
      if (!r) return;
      r.total++;
      const st = DB.qhState(h, refOf(q));
      if (st !== 'fresh') r.answered++;
      if (st === 'mastered') r.mastered++;
      if (st === 'review') r.review++;
    });
    rows.forEach(r => { r.pct = r.answered ? Math.round(r.mastered / r.answered * 100) : null; });
    return rows;
  }
  /** Urutan kelemahan: sub materi dengan jawaban salah (persentase terendah), lalu yang belum dicoba. */
  function weakOrder(rows) {
    const list = [...rows].filter(([, r]) => r.total);
    const wrong = list.filter(([, r]) => r.review).sort((a, b) => a[1].pct - b[1].pct || b[1].review - a[1].review);
    // Sub materi yang belum dicoba diacak agar sesi awal tidak selalu dari materi pertama.
    const fresh = shuffle(list.filter(([, r]) => !r.answered));
    return wrong.concat(fresh).map(([k]) => k);
  }
  function shuffle(a) {
    const x = a.slice();
    for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
    return x;
  }
  /** Susun n soal: hingga 2 soal dari tiap sub materi terlemah, lalu isi menurut riwayat (maks. 2 per sub materi bila bisa). */
  function buildSet(user, pool, n, scopeKey, weakFirst) {
    const byRef = new Map(pool.map(q => [refOf(q), q]));
    const r = DB.qhOrder(user.id, [...byRef.keys()], pool.length, scopeKey);
    if (r.reset) UI.toast(`Semua soal EYD di bagian ini sudah kamu kuasai. Putaran ke-${r.cycle} dimulai dari awal!`, 'success');
    const order = r.refs.map(x => byRef.get(x)).filter(Boolean);
    const out = [], per = new Map();
    const take = (q) => { out.push(q); const k = subKeyOf(q) || '_'; per.set(k, (per.get(k) || 0) + 1); };
    if (weakFirst) {
      weakOrder(mastery(user.id, pool)).slice(0, 3).forEach(sk => {
        order.filter(q => subKeyOf(q) === sk && !out.includes(q)).slice(0, 2).forEach(q => { if (out.length < n) take(q); });
      });
    }
    [2, Infinity].forEach(lim => order.forEach(q => {
      if (out.length >= n || out.includes(q) || (per.get(subKeyOf(q) || '_') || 0) >= lim) return;
      take(q);
    }));
    return shuffle(out);
  }

  /* ---------------- tampilan mentee (tab Arena) ---------------- */
  const tone = (p) => (p == null ? 'is-none' : p >= 80 ? 'is-good' : p >= 50 ? 'is-mid' : 'is-low');
  const subLabel = (q) => { const s = SUB_BY_KEY.get(subKeyOf(q)); const a = ASPECT_BY_KEY.get(aspectKeyOf(q)); return s ? s.name : (a ? a.short : 'EYD'); };
  const today = (user) => DB.ymdInTz(Date.now(), DB.streakTzFor(user));

  function renderArena(box, user) {
    Arena.guardEnd();
    const qs = questions();
    if (!installed() || qs.length < 5) {
      box.innerHTML = `<div class="empty"><div class="empty-icon">✍️</div>Tantangan EYD belum disiapkan admin.</div>`;
      return;
    }
    const def = DB.LEARNING_TYPES.eyd;
    const day = today(user);
    const doneToday = DB.learnedToday(user.id, 'eyd');
    const off = doneToday ? 'disabled title="Tantangan EYD hari ini sudah dikerjakan. Lanjutkan besok."' : '';
    const rows = mastery(user.id, qs);
    const tot = [...rows.values()].reduce((a, r) => ({ total: a.total + r.total, mastered: a.mastered + r.mastered, answered: a.answered + r.answered }), { total: 0, mastered: 0, answered: 0 });
    const weak = weakOrder(rows).slice(0, 3).map(k => SUB_BY_KEY.get(k).name);
    box.innerHTML = `<div class="card ar-card eyd-hero">
        <div class="card-header">${UI.secHead('✍️', 'Tantangan EYD V', `Ejaan Bahasa Indonesia yang Disempurnakan Edisi V • ${doneToday ? 'hari ini selesai ✓' : 'satu sesi per hari'}`)}</div>
        <p class="muted small" style="margin-top:0;">Kriteria: ${esc(def.criteria)}</p>
        <div class="eyd-hero-row">
          <div class="eyd-hero-stat"><strong>${tot.mastered}</strong><span>dari ${tot.total} soal dikuasai</span></div>
          <div class="eyd-hero-stat"><strong>${tot.answered ? Math.round(tot.mastered / tot.answered * 100) + '%' : '—'}</strong><span>ketepatan terakhir</span></div>
          <div class="eyd-hero-focus"><span class="muted small">Fokus tantangan berikutnya</span>
            <div>${weak.length ? weak.map(n => `<span class="qc-chip">${esc(n)}</span>`).join('') : '<span class="muted small">Semua sub materi sudah kamu coba. Pertahankan!</span>'}</div></div>
        </div>
        ${doneToday ? `<div class="ar-done-line"><span class="ar-done-ic" aria-hidden="true">✓</span><div><strong>${(doneToday.meta || {}).correct || 0}/${(doneToday.meta || {}).total || 0} benar hari ini</strong>
            <span class="muted small">+${doneToday.xp} XP • sesi berikutnya besok pukul 00.00 dengan soal yang berbeda</span></div></div><div data-eyd-review></div>`
          : `<div class="ar-start-row"><button type="button" class="btn btn-primary" data-eyd-daily>Mulai tantangan hari ini • ${Math.min(SESSION_N, qs.length)} soal</button>
          <span class="muted small">Atau pilih satu materi/sub materi di peta. Satu sesi per hari; soal yang salah akan kembali.</span></div>`}
      </div>
      <div class="card"><div class="card-header">${UI.secHead('🗺️', 'Peta Penguasaan', 'ketuk sub materi untuk latihan terarah')}</div>
        <div class="eyd-map">${ASPECTS.map(a => {
          const subs = a.subs.map(([k]) => [a.key + '.' + k, rows.get(a.key + '.' + k)]).filter(([, r]) => r && r.total);
          const n = subs.reduce((s, [, r]) => s + r.total, 0);
          if (!n) return '';
          return `<section class="eyd-aspect"><header><span class="eyd-aspect-ic" aria-hidden="true">${a.icon}</span><h4>${esc(a.short)}</h4>
              <span class="muted small">${n} soal</span><button type="button" class="btn btn-sm btn-secondary" data-eyd-aspect="${a.key}" ${off}>Latihan</button></header>
            <div class="eyd-subs">${subs.map(([k, r]) => `<button type="button" class="eyd-sub ${tone(r.pct)}" data-eyd-sub="${k}" ${off}>
                <span class="eyd-sub-name">${esc(SUB_BY_KEY.get(k).name)}</span>
                <span class="eyd-bar" aria-hidden="true"><i style="width:${Math.round(r.mastered / r.total * 100)}%"></i></span>
                <span class="eyd-sub-meta">${r.mastered}/${r.total} dikuasai${r.review ? ` • ${r.review} perlu diulang` : ''}</span></button>`).join('')}</div></section>`;
        }).join('')}</div></div>`;
    const back = () => renderArena(box, user);
    if (doneToday) {
      const items = SessionReview.load(user.id, 'eyd', day);
      const rv = box.querySelector('[data-eyd-review]');
      if (items.length) SessionReview.mount(rv, items, { title: 'Pembahasan sesi tadi', open: 'wrong' });
      return;
    }
    box.querySelector('[data-eyd-daily]').addEventListener('click', () =>
      runSession(box, user, { title: 'Tantangan EYD harian', qs: buildSet(user, qs, SESSION_N, 'eyd:all', true), back }));
    box.querySelectorAll('[data-eyd-aspect]').forEach(b => b.addEventListener('click', () => {
      const a = ASPECT_BY_KEY.get(b.dataset.eydAspect);
      const pool = qs.filter(q => aspectKeyOf(q) === a.key);
      runSession(box, user, { title: 'Latihan ' + a.short, qs: buildSet(user, pool, SESSION_N, 'eyd:' + a.key, true), back });
    }));
    box.querySelectorAll('[data-eyd-sub]').forEach(b => b.addEventListener('click', () => {
      const sk = b.dataset.eydSub;
      const own = qs.filter(q => subKeyOf(q) === sk);
      let set = buildSet(user, own, SESSION_N, 'eyd:' + sk, false);
      // Sub materi kecil: dilengkapi soal lain dari materi yang sama agar sesi dapat dicatat (min. 5 soal).
      if (set.length < def.minAnswered) {
        const rest = qs.filter(q => aspectKeyOf(q) === sk[0] && subKeyOf(q) !== sk);
        set = set.concat(buildSet(user, rest, def.minAnswered - set.length, 'eyd:' + sk[0], true));
      }
      runSession(box, user, { title: 'Latihan ' + SUB_BY_KEY.get(sk).name, qs: set, back });
    }));
  }

  /** Sesi soal satu per satu; jawaban dicatat ke riwayat saat dijawab, sesi dicatat ke streak setelah semua dijawab. */
  function runSession(box, user, o) {
    const qs = o.qs;
    const def = DB.LEARNING_TYPES.eyd;
    if (qs.length < def.minAnswered) { UI.toast(`Butuh minimal ${def.minAnswered} soal untuk satu sesi.`, 'error'); return; }
    let tok;
    try { tok = DB.beginLearning(user.id, 'eyd', 'eyd:' + today(user)); } catch (e) { UI.toast(e.message, 'error'); return; }
    Arena.guardStart(box, user, 'Tantangan EYD', o.back);
    const guarded = () => !!document.querySelector('.guard-bar');
    box.innerHTML = `<div class="card ar-card eyd-run">
      <div class="flex-between eyd-run-head"><div>${UI.secHead('✍️', o.title, `${qs.length} soal • semua format dinilai otomatis`)}</div>
        <button type="button" class="btn btn-sm btn-secondary" data-eyd-quit>← Keluar</button></div>
      <div class="ar-rt-steps" data-eyd-steps>${qs.map((_, i) => `<span data-step="${i}">${i + 1}</span>`).join('')}</div>
      <div data-eyd-q></div><div data-eyd-status></div></div>`;
    const quit = box.querySelector('[data-eyd-quit]');
    if (guarded()) quit.hidden = true;     // keluar lewat bilah mode aman
    quit.addEventListener('click', () => {
      if (results.length && !UI.confirmDialog('Keluar dari sesi ini? Jawaban yang sudah dikirim tetap tercatat di riwayat, tetapi sesi tidak dicatat ke streak.')) return;
      Arena.guardEnd(); o.back();
    });
    const host = box.querySelector('[data-eyd-q]');
    const results = [];
    const step = (i, cls) => { const el = box.querySelector(`[data-step="${i}"]`); if (el) el.className = cls; };
    /** Lihat soal yang sudah dijawab, lalu kembali ke soal yang sedang dikerjakan. */
    const past = (k) => SessionReview.showPast(host, results, k, {
      total: qs.length, resumeLabel: results.length < qs.length ? `Kembali ke soal ${results.length + 1}` : 'Selesai & simpan', onResume: () => ask(results.length)
    });
    let done = false;
    const first = box.querySelector('[data-step="0"]');
    if (first) first.parentElement.addEventListener('click', (e) => {
      const s = e.target.closest('[data-step]');
      if (s && Number(s.dataset.step) < results.length && !done) past(Number(s.dataset.step));
    });
    const ask = (i) => {
      if (i >= qs.length) return finish();
      step(i, 'is-now');
      const q = qs[i];
      host.innerHTML = `<div class="ar-q ar-rt-q"><div class="ar-qmeta"><span class="qc-chip sub">${esc(subLabel(q))}</span>
          <span class="qc-chip">${esc(q.questionType || 'Pilihan Ganda')}</span>${q.difficulty ? `<span class="qc-chip">${esc(q.difficulty)}</span>` : ''}</div>
        <div class="ar-q-head"><span class="ar-qn">${i + 1}</span><div class="rt-content">${RichText.render(q.text || '')}</div></div>
        <div class="ar-rt-ans"></div><div class="ar-rt-fb" aria-live="polite"></div>
        ${i ? '<button type="button" class="btn btn-ghost btn-sm" data-prevq>← Lihat soal sebelumnya</button>' : ''}</div>`;
      const pv = host.querySelector('[data-prevq]');
      if (pv) pv.addEventListener('click', () => past(results.length - 1));
      const fb = host.querySelector('.ar-rt-fb');
      const ui = Games.AnswerUI.render(q, host.querySelector('.ar-rt-ans'), (ans) => {
        const ok = !!Exam.gradeQuestion(q, ans).correct;
        ui.reveal(ok);
        results.push([q, ok, ans]);
        DB.qhRecord(user.id, [{ ref: refOf(q), ok }]);
        step(i, ok ? 'is-ok' : 'is-no');
        fb.innerHTML = `<div class="alert ${ok ? 'alert-success' : 'alert-info'}">${ok ? '✓ Tepat.' : `Belum tepat. Kunci: ${esc(Games.keyText(q))}`}</div>
          ${q.explanation ? `<div class="ar-exp"><strong>Kaidah:</strong> <span class="rt-content">${RichText.render(q.explanation)}</span></div>` : ''}
          <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-primary btn-sm" data-next>${i + 1 < qs.length ? 'Soal berikutnya →' : 'Selesai & simpan'}</button></div>`;
        fb.querySelector('[data-next]').addEventListener('click', () => ask(i + 1));
      }, { rng: Math.random });
    };
    const finish = () => {
      done = true;
      quit.hidden = true;
      const correct = results.filter(r => r[1]).length;
      host.innerHTML = `<div class="ar-rt-done"><strong>${correct}/${qs.length} benar</strong><span class="muted small">Menyimpan sesi…</span></div>`;
      const items = results.map(([q2, ok, ans]) => ({ q: q2, ans, ok }));
      SessionReview.save(user.id, 'eyd', today(user), items);
      Arena.submitWhenReady(user, 'eyd', { token: tok.token, answered: results.length, total: qs.length, correct }, box.querySelector('[data-eyd-status]'), () => {
        Arena.guardEnd();
        const per = new Map();
        results.forEach(([q, ok]) => { const k = subLabel(q); const r = per.get(k) || { n: 0, ok: 0 }; r.n++; if (ok) r.ok++; per.set(k, r); });
        host.innerHTML = `<div class="ar-rt-done eyd-done"><strong>${correct}/${qs.length} benar</strong>
          <ul class="ar-res-list">${[...per].map(([k, r]) => `<li><span>${esc(k)}</span><b>${r.ok}/${r.n}</b></li>`).join('')}</ul>
          <span class="muted small">Sesi hari ini tercatat. Besok lanjut; sub materi yang masih salah menjadi fokus berikutnya.</span>
          <button type="button" class="btn btn-secondary btn-sm" data-eyd-back>Kembali ke peta EYD</button></div><div data-eyd-rv></div>`;
        SessionReview.mount(host.querySelector('[data-eyd-rv]'), items, { title: 'Pembahasan', open: 'wrong' });
        host.querySelector('[data-eyd-back]').addEventListener('click', o.back);
      });
    };
    ask(0);
  }

  /* ---------------- kartu admin (Arena Belajar) ---------------- */
  let adminSub = SUBS[0].key;
  function adminCardHtml() {
    const c = cfg();
    if (!installed()) {
      return `<div class="card eyd-admin" id="eydAdmin"><div class="card-header">${UI.secHead('✍️', 'Tantangan EYD V', 'tantangan streak ejaan: huruf, penulisan kata, tanda baca, unsur serapan')}</div>
        <p class="muted small" style="margin-top:0;">Memasang 4 materi dan 35 sub materi EYD V di Materi &amp; Sub Materi, lalu menambahkan paket awal 162 soal (pilihan ganda, Benar/Salah Majemuk, isian singkat, menjodohkan) ke Bank Soal. Soal dapat disunting seperti soal lain; tinjau paket sebelum dipakai untuk penilaian resmi.</p>
        <form class="form eyd-install" data-eyd-install>
          <div class="form-group"><label for="eydSubtest">Subtest tempat materi EYD</label>
            <select id="eydSubtest" name="subtest">${DB.SUBTESTS.map(s => `<option value="${esc(s.name)}" ${s.name === defaultSubtest() ? 'selected' : ''}>${s.icon} ${esc(s.short)}</option>`).join('')}</select></div>
          <button type="submit" class="btn btn-primary">Pasang kerangka &amp; paket EYD</button></form></div>`;
    }
    const qs = DB.getQuestions().filter(isEydQuestion);
    const ok = qs.filter(playable);
    const per = new Map();
    qs.forEach(q => { const k = subKeyOf(q) || aspectKeyOf(q); per.set(k, (per.get(k) || 0) + 1); });
    const thin = SUBS.filter(s => (per.get(s.key) || 0) < 3);
    const st = DB.subtestByName(c.subtest);
    return `<div class="card eyd-admin" id="eydAdmin"><div class="card-header">${UI.secHead('✍️', `Tantangan EYD V (${ok.length} soal aktif)`, `materi di subtest ${st ? st.short : c.subtest} • tampil di Arena bila minimal 5 soal`)}
        <span class="badge ${available() ? 'badge-success' : 'badge-warning'}">${available() ? 'Tampil untuk mentee' : 'Belum tampil'}</span></div>
      <div class="eyd-admin-grid">${ASPECTS.map(a => { const n = qs.filter(q => aspectKeyOf(q) === a.key).length; return `<div class="eyd-admin-stat"><span>${a.icon} ${esc(a.short)}</span><strong>${n}</strong><em>${a.subs.length} sub materi</em></div>`; }).join('')}</div>
      ${qs.length !== ok.length ? `<p class="muted small">${qs.length - ok.length} soal berlabel EYD tidak dipakai di tantangan (Esai, memakai teks bacaan, atau kuncinya belum lengkap).</p>` : ''}
      ${thin.length ? `<details class="eyd-thin"><summary>${thin.length} sub materi berisi kurang dari 3 soal</summary><div>${thin.map(s => `<span class="qc-chip">${esc(s.name)} • ${per.get(s.key) || 0}</span>`).join('')}</div></details>` : ''}
      <div class="form eyd-target"><div class="form-group"><label for="eydTarget">Sub materi untuk soal yang ditambahkan</label>
        <select id="eydTarget">${ASPECTS.map(a => `<optgroup label="${esc(a.short)}">${a.subs.map(([k, n]) => `<option value="${a.key}.${k}" ${adminSub === a.key + '.' + k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}</select>
        <small class="muted">Dipakai untuk soal dari Pusat Soal dan impor yang belum diberi materi EYD. Baris Excel yang menulis Materi/Sub Materi EYD sendiri tetap mengikuti tulisannya.</small></div></div>
      <div class="flex-gap eyd-admin-actions">
        <button type="button" class="btn btn-sm btn-primary" data-eyd-act="hub">🗂 Ambil dari Pusat Soal</button>
        <button type="button" class="btn btn-sm btn-secondary" data-eyd-act="bulk">✍ Buat massal</button>
        <button type="button" class="btn btn-sm btn-secondary" data-eyd-act="excel">📊 Impor Excel</button>
        <button type="button" class="btn btn-sm btn-secondary" data-eyd-act="doc">📄 Impor Word / PDF</button>
        <button type="button" class="btn btn-sm btn-ghost" data-eyd-act="pack">📦 Lengkapi paket bawaan (${packCount()}/162)</button>
      </div></div>`;
  }
  function bindAdmin(root, admin, repaint) {
    const card = root.querySelector('#eydAdmin');
    if (!card) return;
    const busy = (b, on) => { if (b) { b.disabled = on; b.classList.toggle('is-busy', on); } };
    const inst = card.querySelector('[data-eyd-install]');
    if (inst) inst.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = inst.querySelector('button[type=submit]');
      busy(btn, true);
      try {
        const made = installFramework(admin, inst.subtest.value);
        const r = await installPack(admin);
        UI.toast(`Kerangka EYD terpasang (${made} materi/sub materi baru) dan ${r.added} soal ditambahkan ke Bank Soal.`, 'success');
        repaint();
      } catch (err) { UI.toast(err.message, 'error'); busy(btn, false); }
    });
    const sel = card.querySelector('#eydTarget');
    if (sel) sel.addEventListener('change', () => { adminSub = sel.value; });
    const done = () => repaint();
    card.querySelectorAll('[data-eyd-act]').forEach(b => b.addEventListener('click', async () => {
      const act = b.dataset.eydAct;
      const sk = sel ? sel.value : adminSub;
      try {
        installFramework(admin);                          // pulihkan materi yang terhapus, tanpa menggandakan
        const c = cfg();
        if (act === 'pack') {
          busy(b, true);
          const r = await installPack(admin);
          UI.toast(r.added ? `${r.added} soal paket ditambahkan.` : 'Semua soal paket sudah ada di Bank Soal.', 'success');
          return repaint();
        }
        if (act === 'hub') {
          return QHub.pick({
            user: admin, key: 'eyd', title: 'Ambil soal untuk Tantangan EYD',
            subtitle: `Soal tanpa materi EYD masuk ke sub materi "${SUB_BY_KEY.get(sk).name}"`,
            actionLabel: 'Masukkan ke EYD',
            accept: (it) => it.q && playable(it.q) && !(it.src === 'bank' && isEydQuestion(it.q)),
            empty: 'Tidak ada soal lain yang dapat dinilai otomatis.',
            onPick: (items) => {
              const r = adopt(items, admin, sk);
              UI.toast(`${r.moved} soal Bank Soal dipindah ke materi EYD, ${r.copied} disalin${r.skipped ? `, ${r.skipped} dilewati` : ''}.`, 'success');
              repaint();
            }
          });
        }
        const d = { subtest: c.subtest, saveTo: importTarget(admin, sk) };
        if (act === 'bulk') return BankTools.openBulk(admin, done, d);
        if (act === 'excel') return BankTools.openImport(admin, done, d);
        if (act === 'doc') return DocImport.open(admin, done, d);
      } catch (err) { UI.toast(err.message, 'error'); }
      finally { busy(b, false); }
    }));
  }

  global.EYD = {
    ASPECTS, SUBS, SETTING, cfg, installed, available, isEydQuestion, questions, aspectKeyOf, subKeyOf, mastery,
    installFramework, installPack, loadPack, packQuestion, importTarget, adopt, renderArena, adminCardHtml, bindAdmin
  };
})(window);
