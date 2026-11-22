/* =====================================================================
 * js/arena.js — Arena Belajar (aktivitas harian penyala streak)
 * ---------------------------------------------------------------------
 * Tantangan harian, latihan soal (kategori: js/qscope.js), Mode Adaptif
 * (subtest terlemah dari hasil tryout), Kata Baku & Vocab Inggris (js/vocab.js),
 * Reading Text (Teks Bacaan + soalnya dari Bank Soal), Tantangan EYD V (js/eyd.js), dan Games Area. Soal Bank Soal
 * mengikuti riwayat jawaban mentee (DB.qh*): yang sudah benar tidak muncul
 * lagi, yang salah diulang, dan setelah semua dikuasai diulang dari awal. Setiap aktivitas memakai token sesi dari
 * DB.beginLearning sehingga durasi minimum & kelengkapan jawaban
 * divalidasi di lapisan data (DB.recordLearning), bukan oleh tombol UI.
 * Admin memilih teks Reading Text di menu Arena Belajar atau Bank Soal → Teks Bacaan.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  let tab = 'challenge';
  let timers = [];
  const clearTimers = () => { timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = []; if (global.Vocab) Vocab.stop(); guardEnd(); };

  /* ---------- Mode aman (js/exam-guard.js) untuk sesi Arena & tantangan streak ---------- */
  let guard = null, guardBar = null;
  const guardOn = (user) => !!(global.ExamGuard && user && user.role === 'siswa' && ExamGuard.settingsFor('arena').on);
  function guardEnd() {
    if (guard) { guard.stop(); guard = null; }
    if (guardBar) { guardBar.remove(); guardBar = null; }
  }
  /** Mulai sesi terjaga: layar penuh, tanpa pindah tab/salin. onExit dipanggil saat keluar/dihentikan. */
  function guardStart(box, user, title, onExit) {
    guardEnd();
    if (!guardOn(user)) return;
    const cfg = ExamGuard.settingsFor('arena');
    const back = () => { guardEnd(); timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = []; onExit(); };
    guard = ExamGuard.start({
      title, root: box, sec: cfg.sec,
      onLimit: () => {
        guardEnd();
        timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers = [];
        box.innerHTML = `<div class="card ar-card"><div class="alert alert-error">🛡 <strong>Sesi dihentikan.</strong> Batas pelanggaran mode aman (${cfg.sec.maxViolations}×) tercapai, sehingga ${esc(title)} ini tidak dicatat ke streak.</div>
          <button type="button" class="btn btn-secondary" data-guard-back>Kembali</button></div>`;
        box.querySelector('[data-guard-back]').addEventListener('click', onExit);
      }
    });
    guardBar = document.createElement('div');
    guardBar.className = 'guard-bar';
    guardBar.innerHTML = `<span class="guard-chip">🛡 Mode aman</span><span class="muted small">${esc(title)} • layar penuh, tanpa pindah tab, tanpa menyalin</span>
      <button type="button" class="btn btn-sm btn-ghost" data-guard-exit>Keluar sesi</button>`;
    box.before(guardBar);
    guardBar.querySelector('[data-guard-exit]').addEventListener('click', () => {
      ExamGuard.suppress(4000);
      if (UI.confirmDialog('Keluar dari sesi ini? Aktivitas yang belum selesai tidak dicatat ke streak.')) back();
    });
  }
  /** Kartu pembuka sesi terjaga (layar penuh butuh klik pengguna). */
  function guardGateHtml(icon, title, sub) {
    return `<div class="card guard-gate"><div class="empty-icon">${icon}</div><h3>${esc(title)}</h3><p class="muted">${esc(sub)}</p>
      <ul><li>Layar penuh selama mengerjakan.</li><li>Pindah tab/aplikasi, menyalin soal, dan pintasan alat pengembang dicatat sebagai pelanggaran.</li>
      <li>Bila batas pelanggaran tercapai, sesi dihentikan dan tidak dicatat ke streak.</li></ul>
      <button type="button" class="btn btn-primary" data-guard-go>⛶ Mulai dalam mode aman</button></div>`;
  }

  const SYNONYMS = [['cerdas', 'pandai'], ['gigih', 'tekun'], ['rintangan', 'hambatan'], ['ringkas', 'singkat'], ['akurat', 'tepat'],
    ['lazim', 'umum'], ['kendala', 'halangan'], ['mahir', 'cakap'], ['hakikat', 'esensi'], ['sahih', 'valid'], ['khalayak', 'publik'], ['nisbi', 'relatif']];

  /** Soal pilihan ganda Bank Soal (opsional: kategori js/qscope.js atau nama subtest). */
  function pool(scope) {
    const sc = scope ? QScope.normalize(scope) : null;
    return DB.getQuestions().filter(q => (q.questionType || 'Pilihan Ganda') === 'Pilihan Ganda'
      && Array.isArray(q.options) && q.options.length >= 2 && q.correctIndex >= 0 && q.correctIndex < q.options.length
      && !q.passageId && (!sc || QScope.matches(q, sc)));
  }
  const refOf = (q) => 'b:' + q.id;
  /**
   * Pilih n soal menurut riwayat mentee: yang pernah salah & baru dulu, yang sudah benar disisihkan.
   * Satu set per hari per kategori (tersimpan di perangkat): memulai ulang sesi hari yang sama
   * memberi soal yang sama, bukan soal baru yang dipilih-pilih.
   */
  function pickByHistory(user, list, n, key) {
    const byRef = new Map(list.map(q => [refOf(q), q]));
    const dk = 'rubela_dayset:' + user.id + ':' + key;
    const day = today(user);
    try {
      const saved = JSON.parse(localStorage.getItem(dk) || 'null');
      if (saved && saved.day === day && Array.isArray(saved.refs)) {
        const again = saved.refs.map(x => byRef.get(x)).filter(Boolean);
        if (again.length >= Math.min(n, 5)) return again.slice(0, n);
      }
    } catch (e) { /* set lama rusak: susun ulang */ }
    const r = DB.qhOrder(user.id, [...byRef.keys()], n, key);
    if (r.reset) UI.toast(`Semua soal di kategori ini sudah kamu jawab benar. Mulai putaran ke-${r.cycle} dari awal!`, 'success');
    const out = r.refs.slice(0, n).map(x => byRef.get(x)).filter(Boolean);
    try { localStorage.setItem(dk, JSON.stringify({ day, refs: out.map(refOf) })); } catch (e) { /* penyimpanan penuh */ }
    return out;
  }
  const record = (user, items) => DB.qhRecord(user.id, items.map(([q, ok]) => ({ ref: refOf(q), ok })));
  function shuffle(a, seed) {
    const arr = a.slice();
    let h = seed == null ? Math.random() * 1e9 : seed;
    const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor((seed == null ? Math.random() : rnd()) * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
  const hashStr = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const today = (user) => DB.ymdInTz(Date.now(), DB.streakTzFor(user));
  const qText = (q) => global.RichText ? RichText.render(q.text || '') : esc(q.text);
  // Pilihan & pembahasan Bank Soal berupa teks kaya (rumus, gambar); disanitasi RichText.
  const rich = (h) => (global.RichText ? RichText.render(String(h == null ? '' : h)) : esc(h));

  /** Kirim catatan; bila durasi minimum belum terpenuhi, tunggu lalu kirim otomatis. */
  function submitWhenReady(user, type, payload, statusEl, onDone) {
    const wait = DB.learningTokenWait(payload.token);
    const go = () => {
      try {
        const r = DB.recordLearning(user.id, type, payload);
        const xp = r.entry ? r.entry.xp : 0;
        UI.toast(r.entry && r.entry.capped ? 'Tercatat. Batas XP harian aktivitas ini sudah tercapai.' : `Aktivitas tercatat! +${xp} XP 🔥`);
        if (global.Effects && statusEl) Effects.pop && Effects.pop(statusEl);
        onDone(r);
      } catch (err) {
        if (statusEl) statusEl.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
        else UI.toast(err.message, 'error');
      }
    };
    if (wait == null) { if (statusEl) statusEl.innerHTML = '<div class="alert alert-error">Sesi aktivitas berakhir. Mulai ulang.</div>'; return; }
    if (wait <= 0) return go();
    if (statusEl) statusEl.innerHTML = `<div class="alert alert-info">Menyimpan dalam <strong data-left>${wait}</strong> detik (durasi minimum aktivitas)…</div>`;
    const t = setInterval(() => {
      // Hitung ulang dari token (timer tab latar bisa diperlambat browser).
      const left = DB.learningTokenWait(payload.token);
      const el = statusEl && statusEl.querySelector('[data-left]');
      if (el && left != null) el.textContent = left;
      if (left == null || left <= 0 || (statusEl && !statusEl.isConnected)) { clearInterval(t); if (left != null && (!statusEl || statusEl.isConnected)) go(); }
    }, 1000);
    timers.push(t);
  }

  /** Aktivitas sekali sehari yang sudah dikerjakan: ringkasan + pembahasan sesi tadi. */
  function renderDoneToday(box, user, type, icon, title, note) {
    guardEnd();
    const e = DB.learnedToday(user.id, type);
    const m = (e && e.meta) || {};
    box.innerHTML = `<div class="card ar-card ar-done-today">
      <div class="card-header">${UI.secHead(icon, `${title} hari ini selesai`, type === 'reading' ? 'teks bacaan berikutnya tersedia besok pukul 00.00' : 'sesi berikutnya tersedia besok pukul 00.00 dengan soal yang berbeda')}</div>
      <div class="ar-done-line"><span class="ar-done-ic" aria-hidden="true">✓</span><div><strong>${m.total ? `${m.correct || 0}/${m.total} benar` : 'Tercatat'}</strong>
        <span class="muted small">+${e ? e.xp : 0} XP${note ? ' • ' + esc(note) : ''}</span></div></div>
      <div data-ar-review></div></div>`;
    const items = global.SessionReview ? SessionReview.load(user.id, type, today(user)) : [];
    if (items.length) SessionReview.mount(box.querySelector('[data-ar-review]'), items, { title: 'Pembahasan sesi tadi', open: 'wrong' });
    else box.querySelector('[data-ar-review]').innerHTML = '<p class="muted small">Pembahasan sesi tadi tersimpan di perangkat tempat kamu mengerjakannya. Soal yang salah juga ada di menu Bank Salah.</p>';
  }

  function questionHtml(q, i, name, opts) {
    const o = opts || {};
    return `<fieldset class="ar-q" data-qi="${i}"><legend><span class="ar-qn">${i + 1}</span><div class="rt-content">${qText(q)}</div></legend>
      <div class="ar-opts">${q.options.map((op, k) => `<label class="ar-opt ${o.reveal ? (k === q.correctIndex ? 'is-key' : (o.chosen === k ? 'is-wrong' : '')) : ''}">
        <input type="radio" name="${name}${i}" value="${k}" ${o.chosen === k ? 'checked' : ''} ${o.reveal ? 'disabled' : ''}/>
        <span class="ar-letter">${String.fromCharCode(65 + k)}</span><span class="rt-content">${rich(op)}</span></label>`).join('')}</div>
      ${o.reveal && q.explanation ? `<div class="ar-exp"><strong>Pembahasan:</strong> <span class="rt-content">${rich(q.explanation)}</span></div>` : ''}
    </fieldset>${QFlags.bar(refOf(q), { text: q.text, subject: q.subject, context: o.context || 'Arena Belajar' })}`;
  }

  function render(container, user) {
    clearTimers();
    const me = DB.getUser(user.id) || user;
    if (!DB.gamiLive()) {
      container.innerHTML = StreakAPI.pausedHtml('arena');
      StreakAPI.bindPaused(container);
      return;
    }
    const s = global.StreakAPI ? StreakAPI.compute(me.id) : null;
    const TABS = [['challenge', '🏆 Tantangan Harian'], ['practice', '🧮 Latihan Soal'], ['adaptive', '🎯 Mode Adaptif']]
      .concat(global.Vocab && Vocab.enabled() ? [['katabaku', '🔤 Kata Baku'], ['vocab', '🗂️ Vocab Inggris']] : [])
      .concat([['reading', '📰 Reading Text']], global.EYD && EYD.available() ? [['eyd', '✍️ EYD']] : [], [['games', '🎮 Games Area']]);
    if (!TABS.some(t => t[0] === tab)) tab = 'challenge';
    container.innerHTML = `<div class="ar-root">
      ${s ? StreakAPI.widgetHtml(me) : ''}
      <div class="tabs">${TABS.map(([k, l]) => `<button type="button" class="tab-btn ${tab === k ? 'active' : ''}" data-ar-tab="${k}">${l}</button>`).join('')}</div>
      <div id="arBox"></div></div>`;
    if (s) StreakAPI.bindWidget(container);
    container.querySelectorAll('[data-ar-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.arTab; render(container, user); }));
    const box = container.querySelector('#arBox');
    if (tab === 'challenge') return renderChallenge(box, me);
    if (tab === 'practice') return renderPractice(box, me);
    if (tab === 'adaptive') return renderAdaptive(box, me);
    if (tab === 'katabaku') return Vocab.renderKataBaku(box, me);
    if (tab === 'vocab') return Vocab.renderEnglish(box, me);
    if (tab === 'reading') return renderReadingList(box, me);
    if (tab === 'eyd') return EYD.renderArena(box, me);
    return renderGames(box, me);
  }

  /* ------------------------- tantangan harian ------------------------- */
  function renderChallenge(box, user) {
    const day = today(user);
    const list = pool();
    const done = DB.getLearningLog(user.id).find(e => e.type === 'tantangan' && e.day === day);
    if (!list.length) { box.innerHTML = '<div class="empty"><div class="empty-icon">📭</div>Bank soal pilihan ganda belum tersedia.</div>'; return; }
    const q = list.slice().sort((a, b) => a.id.localeCompare(b.id))[hashStr(day) % list.length];
    if (done) {
      guardEnd();
      const chosen = done.meta && done.meta.choice;
      box.innerHTML = `<div class="card ar-card"><div class="card-header">${UI.secHead('🏆', 'Tantangan Hari Ini Selesai', 'soal baru tersedia besok pukul 00.00')}</div>
        ${questionHtml(q, 0, 'ch', { reveal: true, chosen })}
        <div class="alert ${done.meta && done.meta.correct ? 'alert-success' : 'alert-info'}">${done.meta && done.meta.correct ? '🎉 Jawabanmu benar!' : 'Jawabanmu belum tepat, pelajari pembahasannya.'} +${done.xp} XP</div></div>`;
      return;
    }
    if (guardOn(user) && !(guard && guard.active)) {
      box.innerHTML = guardGateHtml('🏆', 'Tantangan Akademik Harian', 'Satu soal, satu kesempatan per hari.');
      box.querySelector('[data-guard-go]').addEventListener('click', () => { guardStart(box, user, 'tantangan harian', () => renderChallenge(box, user)); renderChallenge(box, user); });
      return;
    }
    const tok = DB.beginLearning(user.id, 'tantangan', 'ch:' + day);
    box.innerHTML = `<form class="card ar-card" id="arChForm"><div class="card-header">${UI.secHead('🏆', 'Tantangan Akademik Harian', `${esc(q.subject || '')} • satu kesempatan per hari, sama untuk semua mentee`)}</div>
      ${questionHtml(q, 0, 'ch')}
      <div id="arChStatus"></div>
      <div class="flex-gap" style="justify-content:flex-end;"><button class="btn btn-primary" type="submit">Kunci Jawaban</button></div></form>`;
    const f = box.querySelector('#arChForm');
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = f.querySelector('input[name=ch0]:checked');
      if (!v) { UI.toast('Pilih satu jawaban.', 'error'); return; }
      const choice = Number(v.value);
      const correct = choice === q.correctIndex ? 1 : 0;
      record(user, [[q, !!correct]]);
      f.querySelector('button[type=submit]').disabled = true;
      submitWhenReady(user, 'tantangan', { token: tok.token, answered: 1, total: 1, correct, choice }, f.querySelector('#arChStatus'), () => renderChallenge(box, user));
    });
  }

  /* ------------------------- latihan soal ------------------------- */
  let practiceScope = null;
  function renderPractice(box, user) {
    if (DB.learnedToday(user.id, 'latihan')) return renderDoneToday(box, user, 'latihan', '🧮', 'Latihan soal', 'Latihan Soal & Mode Adaptif berbagi satu sesi per hari');
    if (!practiceScope || practiceScope.uid !== user.id) practiceScope = { uid: user.id, sc: QScope.load('arena', user.id) };
    const list = pool(practiceScope.sc);
    let resume = readSession(user.id, today(user));
    const resumeQs = resume ? resume.ids.map(id => DB.getQuestion(id)).filter(Boolean) : [];
    if (resume && resumeQs.length !== resume.ids.length) { clearSession(user.id); resume = null; }   // soalnya sudah berubah
    box.innerHTML = `<div class="card ar-card"><div class="card-header">${UI.secHead('🧮', 'Latihan Soal', 'pilih kategori: semua subtest, beberapa subtest, atau per materi • pembahasan langsung')}</div>
      <p class="muted">Kriteria: ${esc(DB.LEARNING_TYPES.latihan.criteria)}</p>
      <div id="arScope"></div>
      ${resume ? `<div class="ar-resume"><div><strong>Latihan hari ini belum diselesaikan</strong><span class="muted small">${esc(resume.title)} • ${resume.answers.filter(a => a != null).length}/${resume.ids.length} dijawab</span></div>
        <button type="button" class="btn btn-primary" id="arPrResume">Lanjutkan</button></div>` : ''}
      <div class="ar-start-row">
        <button type="button" class="btn btn-primary" id="arPrStart" ${list.length >= 5 ? '' : 'disabled'}>Mulai latihan hari ini • ${Math.min(10, list.length)} soal</button>
        ${list.length < 5 ? `<span class="muted small">Kategori ini baru berisi ${list.length} soal pilihan ganda (minimal 5).</span>` : ''}
      </div></div>`;
    QScope.mount(box.querySelector('#arScope'), {
      scope: practiceScope.sc, userId: user.id, title: 'Kategori latihan',
      refs: (sc) => pool(sc).map(refOf), count: (name) => pool({ s: [name] }).length,
      onChange: (sc) => { practiceScope.sc = sc; QScope.save('arena', user.id, sc); renderPractice(box, user); }
    });
    const rb = box.querySelector('#arPrResume');
    if (rb) rb.addEventListener('click', () => startPractice(box, user, { title: resume.title, adaptive: resume.adaptive, qs: resumeQs, resume, back: () => renderPractice(box, user) }));
    box.querySelector('#arPrStart').addEventListener('click', () => {
      if (resume && !UI.confirmDialog('Mulai sesi baru? Jawaban sesi yang belum diselesaikan tetap tercatat di riwayat, tetapi urutan soalnya diganti.')) return;
      const sc = practiceScope.sc;
      startPractice(box, user, { title: QScope.label(sc), qs: pickByHistory(user, pool(sc), 10, 'arena:' + QScope.key(sc)), back: () => renderPractice(box, user) });
    });
  }
  /* Sesi latihan hari ini disimpan di perangkat agar bisa dilanjutkan bila halaman tertutup. */
  const sessKey = (uid) => 'lms_arena_session:' + uid;
  const readSession = (uid, day) => {
    try { const x = JSON.parse(localStorage.getItem(sessKey(uid)) || 'null'); return x && x.day === day && Array.isArray(x.ids) ? x : null; }
    catch (e) { return null; }
  };
  const writeSession = (uid, data) => { try { localStorage.setItem(sessKey(uid), JSON.stringify(data)); } catch (e) { /* penyimpanan penuh */ } };
  const clearSession = (uid) => { try { localStorage.removeItem(sessKey(uid)); } catch (e) { /* noop */ } };
  const MIN_PRACTICE = 5;

  /**
   * Sesi latihan: o = { title, qs, back(), adaptive?, resume? }.
   * Soal bisa dibuka bolak-balik, dilewati, lalu dijawab belakangan; yang sudah diperiksa
   * terkunci dan tetap bisa dilihat lengkap dengan kunci & pembahasannya.
   */
  function startPractice(box, user, o) {
    const qs = o.qs;
    if (!qs.length) { UI.toast('Belum ada soal untuk kategori ini.', 'error'); return; }
    let tok;
    try { tok = DB.beginLearning(user.id, 'latihan', ''); } catch (e) { UI.toast(e.message, 'error'); o.back(); return; }
    guardStart(box, user, o.adaptive ? 'latihan adaptif' : 'latihan soal', o.back);
    const day = today(user);
    const answers = new Array(qs.length).fill(null);
    const picks = new Array(qs.length).fill(null);           // pilihan yang belum diperiksa
    if (o.resume) o.resume.answers.forEach((a, k) => { if (k < qs.length) answers[k] = a; });
    let i = o.resume ? Math.min(qs.length - 1, Math.max(0, Number(o.resume.i) || 0)) : 0;
    const save = () => writeSession(user.id, { day, title: o.title, adaptive: !!o.adaptive, ids: qs.map(q => q.id), answers, i });
    const answeredN = () => answers.filter(a => a != null).length;
    const need = () => Math.min(MIN_PRACTICE, qs.length);
    const unsure = (q) => { const f = DB.getQuestionFlag(user.id, refOf(q)); return !!(f && f.unsure); };
    const go = (k) => { i = Math.min(qs.length - 1, Math.max(0, k)); save(); paint(); };
    const nextUnanswered = () => {
      for (let step = 1; step <= qs.length; step++) { const k = (i + step) % qs.length; if (answers[k] == null) return k; }
      return -1;
    };
    const palette = () => qs.map((q2, k) => {
      const st = answers[k] != null ? (answers[k] === q2.correctIndex ? 'is-ok' : 'is-bad') : (picks[k] != null ? 'is-picked' : '');
      const label = `Soal ${k + 1}, ${answers[k] != null ? (answers[k] === q2.correctIndex ? 'benar' : 'salah') : 'belum dijawab'}${unsure(q2) ? ', ragu-ragu' : ''}`;
      return `<button type="button" class="ar-pal ${st} ${k === i ? 'is-cur' : ''} ${unsure(q2) ? 'is-unsure' : ''}" data-go="${k}" aria-label="${label}" ${k === i ? 'aria-current="step"' : ''}>${k + 1}</button>`;
    }).join('');
    const paint = () => {
      const q = qs[i];
      const answered = answers[i] != null;
      const done = answeredN();
      const st = DB.subtestByName(q.subject);
      const tl = global.Topics ? Topics.labelOf(q) : null;
      const rest = nextUnanswered();
      box.innerHTML = `<div class="card ar-card"><div class="card-header">${UI.secHead(o.adaptive ? '🎯' : '🧮', esc(o.title), `Soal ${i + 1} dari ${qs.length}`)}</div>
        <div class="ar-progress">
          <span><b>${done}</b>/${qs.length} dijawab</span>
          <span class="${done >= need() ? 'is-ok' : ''}">${done >= need() ? '✓ Sudah bisa dicatat ke streak' : `Jawab ${need() - done} soal lagi agar tercatat`}</span>
        </div>
        <nav class="ar-palette" aria-label="Daftar soal">${palette()}</nav>
        <div class="ar-qmeta"><span class="qc-chip sub">${st ? st.icon + ' ' + esc(st.short) : esc(q.subject || '-')}</span>${tl ? `<span class="qc-chip">${esc(tl.text)}</span>` : ''}
          ${DB.qhState(DB.qHistory(user.id), refOf(q)) === 'review' && !answered ? '<span class="qc-chip ar-chip-review">pernah salah</span>' : ''}</div>
        <form id="arPrForm">${questionHtml(q, i, 'pr', answered ? { reveal: true, chosen: answers[i], context: 'Latihan soal' } : { chosen: picks[i], context: 'Latihan soal' })}</form>
        <div id="arPrStatus"></div>
        <div class="ar-nav">
          <button type="button" class="btn btn-secondary" id="arPrPrev" ${i ? '' : 'disabled'}>← Sebelumnya</button>
          ${answered ? (rest >= 0 ? `<button type="button" class="btn btn-primary" id="arPrRest">Soal belum dijawab (${rest + 1})</button>` : '')
            : '<button type="button" class="btn btn-primary" id="arPrCheck">Periksa jawaban</button>'}
          <button type="button" class="btn btn-secondary" id="arPrNext" ${i < qs.length - 1 ? '' : 'disabled'}>${answered ? 'Berikutnya' : 'Lewati'} →</button>
        </div>
        <div class="ar-finish">
          <span class="muted small">Yang dilewati masih bisa dijawab sebelum sesi diselesaikan.</span>
          <button type="button" class="btn ${done === qs.length ? 'btn-success' : 'btn-ghost'}" id="arPrFinish" ${done >= need() ? '' : 'disabled'}>Selesaikan sesi</button>
        </div></div>`;
      box.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(Number(b.dataset.go))));
      box.querySelector('.ar-card').addEventListener('qf:change', (e) => {
        if (e.detail.kind === 'unsure') box.querySelector(`[data-go="${i}"]`).classList.toggle('is-unsure', e.detail.on);
      });
      box.querySelectorAll(`input[name=pr${i}]`).forEach(r => r.addEventListener('change', () => { picks[i] = Number(r.value); }));
      box.querySelector('#arPrPrev').addEventListener('click', () => go(i - 1));
      box.querySelector('#arPrNext').addEventListener('click', () => go(i + 1));
      const restBtn = box.querySelector('#arPrRest');
      if (restBtn) restBtn.addEventListener('click', () => go(rest));
      const check = box.querySelector('#arPrCheck');
      if (check) check.addEventListener('click', () => {
        const v = box.querySelector(`input[name=pr${i}]:checked`);
        if (!v) { UI.toast('Pilih jawaban dulu.', 'error'); return; }
        answers[i] = Number(v.value);
        picks[i] = null;
        record(user, [[q, answers[i] === q.correctIndex]]);
        save();
        paint();
      });
      box.querySelector('#arPrFinish').addEventListener('click', () => {
        const n = answeredN();
        if (n < need()) return;
        if (n < qs.length) {
          const left = qs.map((_, k) => k + 1).filter((k) => answers[k - 1] == null);
          if (global.ExamGuard) ExamGuard.suppress(4000);
          if (!UI.confirmDialog(`Soal nomor ${left.join(', ')} belum dijawab. Selesaikan sekarang? Latihan hanya bisa dikerjakan sekali sehari.\n\nBatal = kembali menjawab.`)) { go(left[0] - 1); return; }
        }
        finishPractice(n, qs.reduce((c, q2, k) => c + (answers[k] === q2.correctIndex ? 1 : 0), 0));
      });
    };
    /** Hasil langsung tampil (dengan pembahasan); penyimpanan streak berjalan di atasnya. */
    const finishPractice = (done, correct) => {
      clearSession(user.id);
      const items = qs.map((q2, k) => ({ q: q2, ans: answers[k], ok: answers[k] === q2.correctIndex }));
      const per = new Map();
      qs.forEach((q2, k) => {
        if (answers[k] == null) return;
        const r = per.get(q2.subject) || { n: 0, ok: 0 };
        r.n++; if (answers[k] === q2.correctIndex) r.ok++;
        per.set(q2.subject, r);
      });
      // Nilai per subtest (persen benar) + rata-rata semua subtest; bagian wajib (Saintek/Soshum) bila ada.
      const subRows = [...per].sort((x, y) => DB.subtestOrder(x[0]) - DB.subtestOrder(y[0])).map(([sj, r]) => {
        const asked = qs.filter((q2, k) => q2.subject === sj && answers[k] != null);
        const parts = DB.partScores(sj, asked, q2 => ({ auto: true, correct: answers[qs.indexOf(q2)] === q2.correctIndex }));
        return { sj, st: DB.subtestByName(sj), r, pct: Math.round((r.ok / r.n) * 100), parts };
      });
      const avg = subRows.length ? Math.round(subRows.reduce((n2, x) => n2 + x.pct, 0) / subRows.length) : 0;
      box.innerHTML = `<div class="card ar-card"><div class="card-header">${UI.secHead('✅', `Latihan selesai: ${correct}/${qs.length} benar`, o.title)}</div>
        <div class="ar-res-avg"><span>Rata-rata ${subRows.length} subtest</span><strong>${avg}%</strong></div>
        <ul class="ar-res-list">${subRows.map(x => `<li><span>${x.st ? x.st.icon + ' ' + esc(x.st.short) : esc(x.sj)}</span><b>${x.pct}%</b><small>${x.r.ok}/${x.r.n} benar</small>
          ${x.parts.length ? `<div class="ar-res-parts">${x.parts.map(pt => `<span>${esc(pt.label)} <b>${pt.score}%</b> <small>${pt.correct}/${pt.total}</small></span>`).join('')}</div>` : ''}</li>`).join('')}</ul>
        <div id="arPrStatus"></div>
        <div id="arPrReview"></div>
        <p class="muted small">Soal yang benar tidak muncul lagi; yang salah kembali di latihan berikutnya dan tersimpan di Bank Salah.${o.adaptive ? ' Profil kelemahanmu ikut diperbarui.' : ''}</p>
        <button type="button" class="btn btn-secondary" id="arPrBack">Selesai</button></div>`;
      SessionReview.mount(box.querySelector('#arPrReview'), items, { title: 'Pembahasan', open: 'wrong' });
      SessionReview.save(user.id, 'latihan', today(user), items);
      box.querySelector('#arPrBack').addEventListener('click', () => { guardEnd(); o.back(); });
      const status = box.querySelector('#arPrStatus');
      submitWhenReady(user, 'latihan', { token: tok.token, answered: done, total: qs.length, correct }, status, (r) => {
        guardEnd();
        status.innerHTML = `<div class="alert alert-success">Latihan hari ini tercatat${r.entry ? ` (+${r.entry.xp} XP)` : ''}. Besok lanjut dengan soal berikutnya.</div>`;
      });
    };
    save();
    paint();
  }

  /* ------------------------- Mode Adaptif ------------------------- */
  const tone = (p) => (p == null ? 'is-none' : p >= 75 ? 'is-good' : p >= 50 ? 'is-mid' : 'is-low');
  const STRONG = 85;   // subtest ≥ 85% dianggap sudah kuat
  /**
   * Urutan fokus adaptif: subtest terukur yang belum kuat (terlemah dulu), lalu subtest
   * yang belum pernah diukur (titik buta), lalu subtest yang sudah kuat. Hanya subtest
   * yang punya soal di Bank Soal.
   */
  function adaptivePlan(prof) {
    const all = pool();
    const has = (name) => all.some(q => q.subject === name);
    const measured = prof.subtests.filter(s => s.pct != null && has(s.name));
    const unmeasured = DB.SUBTEST_NAMES.filter(n => has(n) && !measured.some(s => s.name === n)).map(n => ({ name: n, pct: null }));
    return measured.filter(s => s.pct < STRONG).concat(unmeasured, measured.filter(s => s.pct >= STRONG));
  }
  const QUOTA = [6, 3, 1];
  /**
   * Susun n soal mengikuti urutan fokus: ±60% fokus utama (materi terlemah didahulukan), ±30% fokus
   * kedua, sisanya fokus ketiga; kekurangan diisi dari subtest lain. Mengikuti riwayat jawaban.
   */
  function adaptiveSet(user, prof, plan, n) {
    const all = pool();
    const weakTopic = new Map(prof.topics.filter(t => t.pct != null && t.pct < 70).map((t, i) => [t.topicId + '|' + (t.subtopicId || ''), i]));
    const rank = (q) => { const k1 = weakTopic.get(q.topicId + '|' + (q.subtopicId || '')); const k2 = weakTopic.get(q.topicId + '|'); return k1 != null ? k1 : (k2 != null ? k2 + 0.5 : 999); };
    const out = [];
    const used = new Set();
    plan.slice(0, 3).forEach((s2, i) => {
      const want = Math.round(QUOTA[i] * n / 10);
      const list = all.filter(q => q.subject === s2.name && !used.has(q.id));
      const picked = pickByHistory(user, list.sort((a, b) => rank(a) - rank(b)), want, 'adaptif:' + s2.name);
      // Soal materi terlemah didahulukan, lalu urutan riwayat.
      picked.sort((a, b) => rank(a) - rank(b)).slice(0, want).forEach(q => { used.add(q.id); out.push(q); });
    });
    if (out.length < n) {
      // Kuota subtest fokus tidak terpenuhi → lanjut ke subtest berikutnya dalam urutan fokus.
      const order = plan.map(x => x.name);
      const rest = all.filter(q => !used.has(q.id)).sort((a, b) => order.indexOf(a.subject) - order.indexOf(b.subject));
      pickByHistory(user, rest, n - out.length, 'adaptif:lainnya').forEach(q => { used.add(q.id); out.push(q); });
    }
    return out.slice(0, n);
  }
  function renderAdaptive(box, user) {
    if (DB.learnedToday(user.id, 'latihan')) return renderDoneToday(box, user, 'latihan', '🎯', 'Latihan soal', 'Latihan Soal & Mode Adaptif berbagi satu sesi per hari');
    const prof = DB.studentWeakness(user.id);
    const plan = adaptivePlan(prof);
    const focus = plan.slice(0, 3);
    const topicLabel = (t) => {
      const a = global.Topics ? Topics.get(t.topicId) : null;
      const b = global.Topics && t.subtopicId ? Topics.get(t.subtopicId) : null;
      return a ? a.name + (b ? ' › ' + b.name : '') : null;
    };
    const weakTopics = prof.topics.filter(t => t.pct != null && t.pct < 70 && topicLabel(t)).slice(0, 4);
    const all = pool();
    const total = all.length;
    const SRC = {
      tryout: `Dihitung dari ${prof.attempts} tryout/ujian terakhir (hasil terbaru berbobot lebih besar).`,
      latihan: 'Belum ada hasil tryout — sementara memakai riwayat latihan & game Bank Soal.',
      none: 'Belum ada hasil tryout maupun latihan. Kerjakan tryout agar soal diarahkan ke subtest terlemahmu; untuk sekarang soal dicampur merata.'
    };
    const measured = plan.filter(s => s.pct != null).length;
    const allStrong = measured && plan.every(s => s.pct != null && s.pct >= STRONG);
    const note = !measured ? '' : (allStrong ? 'Semua subtest yang terukur sudah kuat (≥ ' + STRONG + '%). Soal tetap diarahkan ke nilai terendah untuk menjaga konsistensi.'
      : (plan.some(s => s.pct == null) ? 'Subtest yang belum pernah diukur ikut diprioritaskan setelah subtest yang lemah, supaya kelemahan yang belum terlihat ikut ketahuan.' : ''));
    const stName = (name) => { const st = DB.subtestByName(name); return st ? st.short : name; };
    const quotaOf = (i) => {
      const n = all.filter(q => q.subject === focus[i].name).length;
      return Math.min(QUOTA[i], n);
    };
    const planned = focus.map((s2, i) => quotaOf(i));
    const mixed = 10 - planned.reduce((a, b) => a + b, 0);
    box.innerHTML = `<div class="card ar-card ar-adapt">
      <div class="card-header">${UI.secHead('🎯', 'Mode Adaptif', 'soal otomatis diarahkan ke subtest terlemahmu')}</div>
      <p class="muted small">${esc(SRC[prof.source])}</p>
      ${(() => { const ut = DB.utbkProgress(DB.getUser(user.id) || user); const far = ut ? ut.rows.filter(r => r.gap != null && r.gap < 0).sort((a, b) => a.gap - b.gap).slice(0, 3) : [];
        return far.length ? `<p class="ar-ut-hint">🎯 Menuju target skormu (${ut.target}), paling jauh: ${far.map(r => `<strong>${esc(r.short)}</strong> ${r.gap}`).join(' • ')}.</p>` : ''; })()}
      ${plan.length && prof.source !== 'none' ? `<div class="ar-adapt-grid">
        <ol class="ar-mastery" aria-label="Penguasaan per subtest, urutan fokus latihan">
          ${plan.map((s2, i) => { const st = DB.subtestByName(s2.name); return `<li class="${i < 3 ? 'is-focus' : ''} ${s2.pct == null ? 'is-unknown' : ''}">
            <span class="ar-m-name">${st ? st.icon + ' ' + esc(st.short) : esc(s2.name)}</span>
            <span class="ar-m-bar ${tone(s2.pct)}"><i style="width:${s2.pct == null ? 0 : Math.max(2, s2.pct)}%"></i></span>
            <b>${s2.pct == null ? '–' : s2.pct + '%'}</b>${i === 0 ? '<span class="badge badge-danger">Fokus utama</span>' : (i < 3 ? '<span class="badge badge-warning">Fokus</span>' : (s2.pct == null ? '<span class="badge badge-secondary">Belum diukur</span>' : ''))}</li>`; }).join('')}
        </ol>
        <div class="ar-adapt-side">
          <h4>Susunan 10 soal</h4>
          <ul class="ar-plan">${focus.map((s2, i) => planned[i] ? `<li class="is-q"><b>${planned[i]}</b><span>soal ${esc(stName(s2.name))}</span>${s2.pct == null ? '<small>belum diukur</small>' : `<small>${s2.pct}%</small>`}</li>` : '').join('')}
            ${mixed > 0 ? `<li class="is-q"><b>${mixed}</b><span>soal subtest berikutnya</span></li>` : ''}</ul>
          ${weakTopics.length ? `<h4>Materi yang paling perlu diperkuat</h4><ul class="ar-plan">${weakTopics.map(t => `<li><span>${esc(topicLabel(t))}</span><b class="${tone(t.pct)}">${t.pct}%</b></li>`).join('')}</ul>` : ''}
        </div>
      </div>${note ? `<p class="muted small">${esc(note)}</p>` : ''}` : ''}
      <div class="ar-start-row">
        <button type="button" class="btn btn-primary" id="arAdStart" ${total >= 5 ? '' : 'disabled'}>Mulai latihan adaptif • 10 soal</button>
        ${total < 5 ? '<span class="muted small">Bank Soal belum berisi cukup soal pilihan ganda.</span>' : ''}
      </div></div>`;
    box.querySelector('#arAdStart').addEventListener('click', () => {
      const qs = adaptiveSet(user, prof, prof.source === 'none' ? [] : plan, 10);
      if (qs.length < 5) { UI.toast('Soal belum cukup untuk latihan adaptif.', 'error'); return; }
      const lead = prof.source !== 'none' && focus.length ? stName(focus[0].name) : '';
      startPractice(box, user, { title: lead ? `Latihan Adaptif • fokus ${lead}` : 'Latihan Adaptif', qs, adaptive: true, back: () => renderAdaptive(box, user) });
    });
  }

  /* ------------------------- Reading Text (Teks Bacaan Bank Soal) -------------------------
   * Teks & soal berasal dari Bank Soal → Teks Bacaan yang dipilih admin (DB.readingPassages).
   * Soal tampil satu per satu di samping teks dan mendukung semua format yang dinilai otomatis
   * (Games.AnswerUI + Exam.gradeQuestion). Aktivitas tercatat setelah waktu baca minimum. */
  const plainOf = (h) => (global.RichText ? RichText.plain(String(h || ''), 20000) : String(h || '').replace(/<[^>]*>/g, ' '));
  function readMinSec(p) {
    const words = plainOf(p.html).split(/\s+/).filter(Boolean).length;
    return Math.max(45, Math.min(300, Math.round(words / 4 * 0.5)));   // ±50% waktu baca 240 kata/menit
  }
  const readRef = (p) => 'psg:' + p.id;
  function renderReadingList(box, user) {
    if (DB.learnedToday(user.id, 'reading')) return renderDoneToday(box, user, 'reading', '📰', 'Reading Text', 'satu teks per hari');
    const day = today(user);
    const log = DB.getLearningLog(user.id).filter(e => e.type === 'reading');
    const texts = DB.readingPassages();
    box.innerHTML = `<div class="card"><div class="card-header">${UI.secHead('📰', 'Reading Text', 'baca teks lalu jawab soal pemahamannya')}</div><div id="arRtList"></div></div>`;
    DataSearch.mount({
      container: box.querySelector('#arRtList'), items: texts, stateKey: 'arena-rt',
      placeholder: 'Cari judul, isi teks, atau subtest…',
      fields: p => [p.title, plainOf(p.html), p.subject],
      filters: [{ key: 'sub', label: 'Semua subtest', get: p => p.subject || '',
        options: [...new Set(texts.map(p => p.subject).filter(Boolean))].map(v => ({ value: v, label: (DB.subtestByName(v) || {}).short || v })) }],
      pageSize: 8, empty: 'Admin belum memilih teks bacaan untuk Reading Text.',
      render: (rows, ctx) => `<div class="ar-rt-grid">${rows.map(p => {
        const doneToday = log.some(e => e.refId === readRef(p) && e.day === day);
        const ever = log.some(e => e.refId === readRef(p));
        const st = DB.subtestByName(p.subject);
        return `<article class="ar-rt"><span class="badge badge-info">${esc(st ? st.short : (p.subject || 'Literasi'))}</span>
          <h4>${ctx.highlight(Passages.titleOf(p))}</h4><p class="muted small">${esc(plainOf(p.html).slice(0, 140))}…</p>
          <div class="muted small">${DB.readingQuestions(p.id).length} soal • baca min. ${readMinSec(p)} detik</div>
          <button type="button" class="btn btn-sm ${doneToday ? 'btn-secondary' : 'btn-primary'}" data-rt="${esc(p.id)}" ${doneToday ? 'disabled' : ''}>
            ${doneToday ? '✓ Selesai hari ini' : ever ? 'Baca lagi' : 'Mulai membaca'}</button></article>`;
      }).join('')}</div>`,
      onPaint: (res) => res.querySelectorAll('[data-rt]').forEach(b => b.addEventListener('click', () => openReading(box, user, b.dataset.rt)))
    });
  }
  function openReading(box, user, id) {
    const p = DB.getPassage(id);
    const qs = p ? DB.readingQuestions(p.id) : [];
    if (!p || !qs.length || !DB.readingPassageIds().includes(id)) { UI.toast('Teks ini tidak lagi tersedia.', 'error'); renderReadingList(box, user); return; }
    const minSec = readMinSec(p);
    let tok;
    try { tok = DB.beginLearning(user.id, 'reading', readRef(p), { minSec }); } catch (e) { UI.toast(e.message, 'error'); return; }
    guardStart(box, user, 'Reading Text', () => renderReadingList(box, user));
    const st = DB.subtestByName(p.subject);
    box.innerHTML = `<div class="card ar-card ar-reading">
      <div class="flex-between"><button type="button" class="btn btn-sm btn-secondary" id="arRtBack">← Daftar teks</button>
        <span class="ar-read-timer" id="arRtTimer" aria-live="polite">⏱️ Waktu baca minimum ${minSec} detik</span></div>
      <div class="psg-group ar-rt-layout">
        <aside class="psg-pane" aria-label="${esc(Passages.titleOf(p))}">
          <div class="psg-head"><span class="psg-ic">${Passages.ICON}</span><div class="psg-ttl"><strong>${esc(Passages.titleOf(p))}</strong>
            <span>${esc(st ? st.short : (p.subject || ''))} • untuk soal 1–${qs.length}</span></div></div>
          <div class="psg-body rt-content">${RichText.render(p.html)}</div>
        </aside>
        <div class="psg-qs"><div class="ar-rt-steps" id="arRtSteps">${qs.map((_, i) => `<span data-step="${i}">${i + 1}</span>`).join('')}</div>
          <div id="arRtQ"></div><div id="arRtStatus"></div></div>
      </div></div>`;
    box.querySelector('#arRtBack').addEventListener('click', () => {
      if (guard) { ExamGuard.suppress(4000); if (!UI.confirmDialog('Kembali ke daftar teks? Bacaan ini belum dicatat ke streak.')) return; }
      guardEnd(); renderReadingList(box, user);
    });
    const timer = box.querySelector('#arRtTimer');
    const tk = setInterval(() => {
      const w = DB.learningTokenWait(tok.token);
      if (w == null || !timer.isConnected) { clearInterval(tk); return; }
      timer.textContent = w > 0 ? `⏱️ Waktu baca minimum: ${w} detik lagi` : '✅ Waktu baca minimum terpenuhi';
      if (w <= 0) clearInterval(tk);
    }, 1000);
    timers.push(tk);
    const results = [];
    const host = box.querySelector('#arRtQ');
    const step = (i, cls) => { const el = box.querySelector(`[data-step="${i}"]`); if (el) el.className = cls; };
    /** Lihat soal yang sudah dijawab, lalu kembali ke soal yang sedang dikerjakan. */
    const past = (k) => SessionReview.showPast(host, results, k, {
      total: qs.length, resumeLabel: results.length < qs.length ? `Kembali ke soal ${results.length + 1}` : 'Selesai & kumpulkan', onResume: () => ask(results.length)
    });
    box.querySelector('#arRtSteps').addEventListener('click', (e) => {
      const s = e.target.closest('[data-step]');
      if (s && Number(s.dataset.step) < results.length && !done) past(Number(s.dataset.step));
    });
    let done = false;
    const ask = (i) => {
      if (i >= qs.length) return finish();
      step(i, 'is-now');
      const q = qs[i];
      host.innerHTML = `<div class="ar-q ar-rt-q"><div class="ar-q-head"><span class="ar-qn">${i + 1}</span><div class="rt-content">${qText(q)}</div></div>
        <div class="ar-rt-ans"></div><div class="ar-rt-fb" aria-live="polite"></div>
        ${i ? '<button type="button" class="btn btn-ghost btn-sm" data-prevq>← Lihat soal sebelumnya</button>' : ''}</div>`;
      const pv = host.querySelector('[data-prevq]');
      if (pv) pv.addEventListener('click', () => past(results.length - 1));
      const fb = host.querySelector('.ar-rt-fb');
      const ui = Games.AnswerUI.render(q, host.querySelector('.ar-rt-ans'), (ans) => {
        const ok = !!Exam.gradeQuestion(q, ans).correct;
        ui.reveal(ok);
        results.push([q, ok, ans]);
        step(i, ok ? 'is-ok' : 'is-no');
        fb.innerHTML = `<div class="alert ${ok ? 'alert-success' : 'alert-info'}">${ok ? '✓ Tepat.' : `Belum tepat. Kunci: ${esc(Games.keyText(q))}`}</div>
          ${q.explanation ? `<div class="ar-exp"><strong>Pembahasan:</strong> <span class="rt-content">${rich(q.explanation)}</span></div>` : ''}
          <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-primary btn-sm" data-next>${i + 1 < qs.length ? 'Soal berikutnya →' : 'Selesai & kumpulkan'}</button></div>`;
        fb.querySelector('[data-next]').addEventListener('click', () => ask(i + 1));
      }, { rng: Math.random });
    };
    const finish = () => {
      done = true;
      const correct = results.filter(r => r[1]).length;
      record(user, results);
      host.innerHTML = `<div class="ar-rt-done"><strong>${correct}/${qs.length} benar</strong><span class="muted small">Menyimpan hasil membaca…</span></div>`;
      const items = results.map(([q2, ok, ans]) => ({ q: q2, ans, ok }));
      SessionReview.save(user.id, 'reading', today(user), items);
      submitWhenReady(user, 'reading', { token: tok.token, answered: qs.length, total: qs.length, correct }, box.querySelector('#arRtStatus'), () => {
        guardEnd();
        host.innerHTML = `<div class="ar-rt-done"><strong>${correct}/${qs.length} benar</strong><span class="muted small">Reading Text hari ini tercatat. Besok tersedia teks berikutnya.</span>
          <button type="button" class="btn btn-secondary btn-sm" id="arRtList2">Selesai</button></div><div id="arRtReview"></div>`;
        SessionReview.mount(host.querySelector('#arRtReview'), items, { title: 'Pembahasan', open: 'wrong' });
        host.querySelector('#arRtList2').addEventListener('click', () => renderReadingList(box, user));
      });
    };
    ask(0);
  }

  /* ------------------------- Games Area ------------------------- */
  /** Layar penuh: target = kotak permainan (tetap ada walau isinya digambar ulang). */
  function bindFs(box) {
    if (!global.GameFS) return;
    if (box._arFsRelease) box._arFsRelease(true);
    box._arFsRelease = GameFS.bind(box);
    if (box.classList.contains('game-fs')) GameFS.set(box, true);   // sinkronkan ikon tombol
  }
  function releaseFs(box) {
    if (box && box._arFsRelease) { box._arFsRelease(); box._arFsRelease = null; }
  }
  function renderGames(box, user) {
    releaseFs(box);
    box._arRun = (box._arRun || 0) + 1;
    const day = today(user);
    const played = DB.getLearningLog(user.id).filter(e => e.type === 'games' && e.day === day).length;
    box.innerHTML = `<div class="card"><div class="card-header">${UI.secHead('🎮', 'Games Area', `${played}/${DB.LEARNING_TYPES.games.cap} ronde ber-XP hari ini`)}</div>
      <p class="muted small">Kriteria: ${esc(DB.LEARNING_TYPES.games.criteria)} (skor minimal ${DB.LEARNING_TYPES.games.minScore}).</p>
      <div class="ar-games">
        <button type="button" class="ar-game" data-game="math"><span>⚡➕</span><strong>Kilat Hitung</strong><em>60 detik aritmetika cepat • skor = jawaban benar</em></button>
        <button type="button" class="ar-game" data-game="pairs"><span>🧩</span><strong>Pasangan Kata</strong><em>Cocokkan 6 pasangan sinonim (Literasi)</em></button>
      </div></div>`;
    box.querySelector('[data-game=math]').addEventListener('click', () => gameMath(box, user));
    box.querySelector('[data-game=pairs]').addEventListener('click', () => gamePairs(box, user));
  }
  function gameMath(box, user) {
    const tok = DB.beginLearning(user.id, 'games', '');
    let score = 0, left = 60, q = null;
    const next = () => {
      const op = ['+', '−', '×'][Math.floor(Math.random() * 3)];
      let a = 2 + Math.floor(Math.random() * 18), b = 2 + Math.floor(Math.random() * 12);
      if (op === '−' && b > a) [a, b] = [b, a];
      q = { text: `${a} ${op} ${b}`, ans: op === '+' ? a + b : op === '−' ? a - b : a * b };
    };
    next();
    // Penanda ronde: pewaktu ronde lama berhenti bila ronde baru dimulai di kotak yang sama.
    const run = (box._arRun = (box._arRun || 0) + 1);
    box.innerHTML = `<div class="card ar-card ar-math"><div class="card-header">${UI.secHead('⚡', 'Kilat Hitung', 'tekan Enter untuk menjawab')}
        <span class="flex-gap"><span class="ar-timer" id="gmT">60</span>${global.GameFS ? GameFS.buttonHtml() : ''}</span></div>
      <div class="ar-math-q" id="gmQ" aria-live="polite">${q.text}</div>
      <form id="gmF" class="flex-gap" style="justify-content:center;"><input id="gmA" class="input" inputmode="numeric" autocomplete="off" aria-label="Jawaban" style="max-width:160px;text-align:center;font-size:20px;" />
        <button class="btn btn-primary" type="submit">Jawab</button></form>
      <div class="ar-math-score">Skor: <strong id="gmS">0</strong></div><div id="gmStatus"></div></div>`;
    bindFs(box);
    const inp = box.querySelector('#gmA');
    inp.focus();
    box.querySelector('#gmF').addEventListener('submit', (e) => {
      e.preventDefault();
      if (left <= 0) return;
      // Kolom kosong bukan jawaban (dulu dihitung 0 sehingga benar untuk soal "a − a").
      const raw = inp.value.trim().replace(/[−–]/g, '-');
      if (!/^-?\d+$/.test(raw)) { inp.focus(); return; }
      if (Number(raw) === q.ans) { score++; box.querySelector('#gmS').textContent = score; }
      inp.value = ''; next(); box.querySelector('#gmQ').textContent = q.text;
    });
    const t = setInterval(() => {
      const el = box.querySelector('#gmT');
      if (!el || box._arRun !== run) { clearInterval(t); return; }
      left--;
      el.textContent = left;
      if (left > 0) return;
      clearInterval(t);
      inp.disabled = true;
      const st = box.querySelector('#gmStatus');
      if (score < DB.LEARNING_TYPES.games.minScore) {
        st.innerHTML = `<div class="alert alert-info">Skor ${score}. Butuh minimal ${DB.LEARNING_TYPES.games.minScore} agar ronde tercatat. <button type="button" class="btn btn-sm btn-primary" id="gmAgain">Main lagi</button></div>`;
        st.querySelector('#gmAgain').addEventListener('click', () => gameMath(box, user));
        return;
      }
      submitWhenReady(user, 'games', { token: tok.token, score }, st, () => {
        st.innerHTML = `<div class="alert alert-success">🎉 Skor ${score}! Ronde tercatat. <button type="button" class="btn btn-sm btn-secondary" id="gmBack">Kembali</button></div>`;
        st.querySelector('#gmBack').addEventListener('click', () => renderGames(box, user));
      });
    }, 1000);
    timers.push(t);
  }
  function gamePairs(box, user) {
    const tok = DB.beginLearning(user.id, 'games', '');
    const pairs = shuffle(SYNONYMS).slice(0, 6);
    const cards = shuffle(pairs.flatMap((p, i) => [{ w: p[0], g: i }, { w: p[1], g: i }]));
    let open = [], matched = new Set(), moves = 0;
    const run = (box._arRun = (box._arRun || 0) + 1);
    const paint = () => {
      if (box._arRun !== run) return;
      box.innerHTML = `<div class="card ar-card"><div class="card-header">${UI.secHead('🧩', 'Pasangan Kata', `${matched.size}/6 pasangan • ${moves} langkah`)}${global.GameFS ? GameFS.buttonHtml() : ''}</div>
        <div class="ar-pairs">${cards.map((c, i) => `<button type="button" class="ar-pair ${matched.has(c.g) ? 'is-done' : ''} ${open.includes(i) ? 'is-open' : ''}" data-i="${i}" ${matched.has(c.g) ? 'disabled' : ''}>${esc(c.w)}</button>`).join('')}</div>
        <div id="gpStatus"></div></div>`;
      bindFs(box);
      box.querySelectorAll('.ar-pair:not([disabled])').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        if (open.includes(i) || open.length === 2) return;
        open.push(i);
        if (open.length === 2) {
          moves++;
          const [a, c] = open;
          if (cards[a].g === cards[c].g) { matched.add(cards[a].g); open = []; }
          else { paint(); const t = setTimeout(() => { open = []; paint(); }, 650); timers.push(t); return; }
        }
        paint();
        if (matched.size === 6) {
          submitWhenReady(user, 'games', { token: tok.token, score: 6 }, box.querySelector('#gpStatus'), () => {
            box.querySelector('#gpStatus').innerHTML = `<div class="alert alert-success">🎉 Semua pasangan cocok dalam ${moves} langkah! <button type="button" class="btn btn-sm btn-secondary" id="gpBack">Kembali</button></div>`;
            box.querySelector('#gpBack').addEventListener('click', () => renderGames(box, user));
          });
        }
      }));
    };
    paint();
  }

  /* ------------------------- admin: ringkasan Arena & pilihan Reading Text ------------------------- */
  function renderAdmin(container, admin) {
    clearTimers();
    const log = DB.getLearningLog();
    const today0 = DB.ymdInTz(Date.now(), DB.getSettings().lmsTimezone || 'WIB');
    const counts = {};
    log.filter(e => e.day === today0 && e.learning).forEach(e => { counts[e.type] = (counts[e.type] || 0) + 1; });
    const picked = DB.readingPassageIds();
    const all = DB.getPassages();
    const rows = all.map(p => ({ p, n: DB.readingQuestions(p.id).length, on: picked.includes(p.id), reads: log.filter(e => e.refId === 'psg:' + p.id).length }))
      .sort((a, b) => (b.on - a.on) || (b.n - a.n) || String(Passages.titleOf(a.p)).localeCompare(Passages.titleOf(b.p), 'id'));
    container.innerHTML = `
      ${StreakAPI.staffNoteHtml('Anda tetap dapat menyiapkan Teks Bacaan dan soal')}
      <div class="stats-grid">${['tantangan', 'latihan', 'reading', 'eyd', 'games', 'katabaku', 'vocab'].map(k => `<div class="stat-card accent-primary">
        <div class="label">${DB.LEARNING_TYPES[k].icon} ${esc(DB.LEARNING_TYPES[k].label)}</div><div class="value">${counts[k] || 0}</div><div class="sub">tercatat hari ini</div></div>`).join('')}</div>
      <div class="card"><div class="card-header">${UI.secHead('📰', `Reading Text (${rows.filter(r => r.on && r.n).length} dipakai)`, 'teks & soalnya berasal dari Bank Soal → Teks Bacaan')}
        <button type="button" class="btn btn-primary btn-sm" id="rtStudio">📖 Buka Teks Bacaan</button></div>
        <p class="muted small">Centang teks yang menjadi tantangan Reading Text mentee. Soal Esai tidak dipakai karena dinilai manual.</p>
        <div id="rtAdmList"></div></div>
      <div class="card"><div class="card-header">${UI.secHead('🏆', 'Tantangan Harian', 'otomatis dari Bank Soal pilihan ganda (sama untuk semua mentee per hari)')}</div>
        <p class="muted small">Soal pilihan ganda tersedia: <strong>${pool().length}</strong>. Latihan per kategori memerlukan minimal 5 soal. Mentee tidak lagi melihat soal yang sudah ia jawab benar sampai semua soal kategorinya dikuasai.</p></div>
      ${global.EYD ? EYD.adminCardHtml() : ''}
      <div class="card"><div class="card-header">${UI.secHead('📕', 'Bank Salah', 'soal yang pernah dijawab salah mentee — dari Arena, Game Battle, CBT, tugas, kuis grup, dan Course')}</div>
        <form class="form wrb-set" id="wbSet">
          <label class="check-row"><input type="checkbox" name="on" ${DB.getSettings().wrongBankEnabled !== false ? 'checked' : ''}/> Tampilkan menu Bank Salah untuk mentee</label>
          <div class="wrb-set-row"><div class="form-group"><label for="wbDays">Soal hilang otomatis setelah (hari)</label><input id="wbDays" name="days" type="number" min="1" max="365" value="${(global.WrongBank ? WrongBank.settings().days : 14)}" /></div>
            <button type="submit" class="btn btn-primary">Simpan</button></div></form>
        <p class="muted small" style="margin:0;">Masa simpan dihitung dari saat terakhir soal dijawab salah. Soal CBT tampil setelah jendela ujiannya ditutup, soal tugas setelah dinilai atau lewat tenggat, dan kuis grup setelah kuncinya boleh dilihat — agar kunci tidak bocor saat masih dikerjakan.</p></div>
      <div class="card ar-vocab-link"><div class="card-header">${UI.secHead('🔤', 'Kata Baku & Vocab Inggris', 'soal kartu streak dikelola di halaman Streak & Gamifikasi → Soal Kosakata')}
        <button type="button" class="btn btn-secondary btn-sm" id="arVocabGo">Kelola kosakata →</button></div></div>`;
    const repaint = () => renderAdmin(container, admin);
    container.querySelector('#arVocabGo').addEventListener('click', () => { if (global.StreakAPI && StreakAPI.openTab) StreakAPI.openTab('vocab'); Dashboard.navigate('streak-admin'); });
    if (global.EYD) EYD.bindAdmin(container, admin, repaint);
    container.querySelector('#wbSet').addEventListener('submit', (e) => {
      e.preventDefault();
      const days = Math.round(Number(e.target.days.value));
      if (!(days >= 1 && days <= 365)) { UI.toast('Masa simpan 1–365 hari.', 'error'); return; }
      DB.setSetting('wrongBankEnabled', e.target.on.checked);
      DB.setSetting('wrongBankDays', days);
      UI.toast('Pengaturan Bank Salah disimpan.', 'success');
    });
    container.querySelector('#rtStudio').addEventListener('click', () => PassageStudio.open(admin, { onClose: repaint }));
    DataSearch.mount({
      container: container.querySelector('#rtAdmList'), items: rows, stateKey: 'arena-rt-admin',
      placeholder: 'Cari judul atau isi teks…', fields: r => [Passages.titleOf(r.p), plainOf(r.p.html), r.p.subject],
      filters: [{ key: 'on', label: 'Semua teks', get: r => (r.on ? 'on' : 'off'), options: [{ value: 'on', label: 'Dipakai Reading Text' }, { value: 'off', label: 'Belum dipakai' }] }],
      pageSize: 10, empty: 'Belum ada teks bacaan. Buat dari Bank Soal → Teks Bacaan.',
      render: (list, ctx) => `<div class="table-wrap"><table class="table"><thead><tr><th>Dipakai</th><th>Teks</th><th>Subtest</th><th>Soal</th><th>Dibaca</th></tr></thead>
        <tbody>${list.map(r => `<tr><td><label class="switch" title="${r.n ? 'Pakai untuk Reading Text' : 'Tambahkan soal (selain Esai) terlebih dahulu'}">
            <input type="checkbox" data-rt-pick="${esc(r.p.id)}" ${r.on ? 'checked' : ''} ${!r.n && !r.on ? 'disabled' : ''} aria-label="Pakai ${esc(Passages.titleOf(r.p))}"/><span></span></label></td>
          <td><strong>${ctx.highlight(Passages.titleOf(r.p))}</strong><div class="muted small">${esc(plainOf(r.p.html).slice(0, 90))}</div></td>
          <td>${esc((DB.subtestByName(r.p.subject) || {}).short || r.p.subject || '-')}</td>
          <td>${r.n ? r.n : '<span class="badge badge-warning">0 soal</span>'}</td><td>${r.reads}×</td></tr>`).join('')}</tbody></table></div>`,
      onPaint: (res) => res.querySelectorAll('[data-rt-pick]').forEach(cb => cb.addEventListener('change', () => {
        try { DB.setReadingPassage(cb.dataset.rtPick, cb.checked, admin); UI.toast(cb.checked ? 'Teks dipakai untuk Reading Text.' : 'Teks dilepas dari Reading Text.'); }
        catch (e) { cb.checked = !cb.checked; UI.toast(e.message, 'error'); }
      }))
    });
  }

  global.Arena = { render, renderAdmin, stop: clearTimers, setTab: (k) => { tab = String(k || 'challenge'); }, guardStart, guardEnd, guardOn, guardGateHtml, submitWhenReady };
})(window);
