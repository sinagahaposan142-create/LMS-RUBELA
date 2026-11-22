/* =====================================================================
 * js/exam-guard.js — lapis keamanan setara ujian CBT untuk sesi apa pun
 * ---------------------------------------------------------------------
 * Dipakai CBT (js/exam.js), Game Battle (js/games.js), Arena & tantangan
 * streak (js/arena.js, js/vocab.js), dan Tugas kelas (js/siswa.js).
 *
 *  - layar penuh wajib (bila peramban mendukung) + kunci layar saat keluar
 *  - deteksi pindah tab/aplikasi, blokir salin/klik kanan/seret,
 *    pintasan alat pengembang, simpan/cetak, Print Screen, tempel (opsional)
 *  - konten disamarkan saat jendela kehilangan fokus
 *  - hitungan pelanggaran + batas (onLimit), spanduk peringatan
 *  - tenggang (suppress) untuk perubahan fokus yang disebabkan aplikasi
 *    sendiri, mis. dialog konfirmasi di dalam halaman
 *
 * Hanya satu sesi terjaga pada satu waktu. ExamGuard.state dibagikan dengan
 * js/exam.js (armed / suppress / intentionalExit) agar perilaku CBT tetap sama.
 *
 * const g = ExamGuard.start({ sec, root, title, onViolation(type,count,max), onLimit(count), onResume(mode) })
 * g.stop({ keepFullscreen }) • g.lock(title, body, mode) • g.count() • g.flash(text)
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const state = {
    armed: false,
    suppressUntil: 0,
    intentionalExit: false,
    suppress(ms) { this.suppressUntil = Date.now() + (ms == null ? 1500 : ms); },
    get suppressed() { return Date.now() < this.suppressUntil; }
  };
  let current = null;

  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const fsSupported = () => {
    const el = document.documentElement;
    return !!(el.requestFullscreen || el.webkitRequestFullscreen) && document.fullscreenEnabled !== false;
  };
  function requestFs() {
    const el = document.documentElement;
    const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
    if (!fn) return Promise.resolve(false);
    state.suppress(1800);
    try {
      const p = fn.call(el, { navigationUI: 'hide' });
      return p && p.then ? p.then(() => true, () => false) : Promise.resolve(true);
    } catch (e) { return Promise.resolve(false); }
  }
  function exitFs() {
    if (!fsElement()) return;
    state.suppress(1800);
    try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* noop */ }
  }
  function banner(text) {
    const old = document.querySelector('.vio-banner');
    if (old) old.remove();
    const b = document.createElement('div');
    b.className = 'vio-banner';
    b.setAttribute('role', 'alert');
    b.textContent = text;
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 4200);
  }

  /**
   * @param {object} o
   *  sec: { fullscreen, blockTabSwitch, blockCopy, blockScreenshot, blockPaste, lockScreen, maxViolations }
   *  root: elemen sesi — penjaga berhenti sendiri bila elemen ini lepas dari halaman
   *  alive(): opsional, penjaga berhenti bila mengembalikan false (mis. dialog ditutup)
   *  initialCount: pelanggaran yang sudah tercatat sebelumnya (CBT dilanjutkan)
   *  title: nama sesi untuk pesan ("ujian", "ronde game", "tugas")
   *  onViolation(type, count, max), onLimit(count), onResume(mode) → Promise<boolean> (mode khusus, mis. berbagi layar)
   *  bodyClass: kelas tambahan pada <body> (bawaan 'guard-mode')
   */
  function start(o) {
    if (current) current.stop({ keepFullscreen: true });
    const sec = Object.assign({ fullscreen: true, blockTabSwitch: true, blockCopy: true, blockScreenshot: true, blockPaste: false, lockScreen: true, maxViolations: 3 }, o.sec || {});
    const title = o.title || 'sesi';
    const listeners = [];
    const on = (t, type, fn, opts) => { t.addEventListener(type, fn, opts); listeners.push([t, type, fn, opts]); };
    let count = Math.max(0, Number(o.initialCount) || 0), lockEl = null, watchT = null, stopped = false;
    let limitHit = count >= Math.max(1, Number(sec.maxViolations) || 3);
    const wantFs = sec.fullscreen && fsSupported();

    state.armed = true;
    state.intentionalExit = false;
    state.suppress(2500);
    document.body.classList.add('exam-mode');
    if (o.bodyClass !== false) document.body.classList.add(o.bodyClass || 'guard-mode');
    if (sec.blockCopy) document.body.classList.add('exam-nocopy');

    function violation(type) {
      if (stopped) return;
      count++;
      const max = Math.max(1, Number(sec.maxViolations) || 3);
      banner(count >= max ? `⚠️ Peringatan keras! ${count} pelanggaran tercatat.` : `⚠️ Terdeteksi: ${type}. Pelanggaran ${count}/${max}.`);
      if (o.onViolation) { try { o.onViolation(type, count, max); } catch (e) { /* noop */ } }
      if (count >= max && !limitHit) {
        limitHit = true;
        if (o.onLimit) { try { o.onLimit(count); } catch (e) { /* noop */ } }
      }
    }
    function flash(text) { banner('🚫 ' + text); }

    function lock(head, body, mode) {
      if (lockEl) lockEl.remove();
      lockEl = document.createElement('div');
      lockEl.className = 'exam-lock';
      lockEl.setAttribute('role', 'alertdialog');
      lockEl.setAttribute('aria-modal', 'true');
      lockEl.innerHTML = `<div class="el-box"><div class="el-ic">🔒</div><h3>${esc(head)}</h3><p>${esc(body)}</p>
        <button type="button" class="btn btn-success" data-el-resume>${mode === 'rescreen' ? '🖥️ Mulai Berbagi Layar Lagi' : mode === 'start' ? '⛶ Masuk layar penuh & mulai' : `↩ Lanjutkan ${esc(title)}`}</button>
        <p class="el-note">${mode === 'start' ? `${esc(title.charAt(0).toUpperCase() + title.slice(1))} berjalan dalam mode aman: layar penuh, tanpa pindah tab, tanpa menyalin.` : 'Waktu tetap berjalan selama layar terkunci.'}</p></div>`;
      document.body.appendChild(lockEl);
      const btn = lockEl.querySelector('[data-el-resume]');
      btn.addEventListener('click', async () => {
        state.suppress(1800);
        if (mode && mode !== 'start' && o.onResume) {
          const ok = await o.onResume(mode);
          if (!ok) { flash('Belum dapat dilanjutkan.'); return; }
        }
        if (wantFs) await requestFs();
        unlock();
      });
      setTimeout(() => { if (btn.isConnected) btn.focus(); }, 30);
    }
    function unlock() {
      if (lockEl) { lockEl.remove(); lockEl = null; }
      document.body.classList.remove('exam-blurred');
    }

    /* ---- layar penuh ---- */
    on(document, 'fullscreenchange', () => {
      if (!state.armed || stopped) return;
      if (fsElement()) { unlock(); return; }
      if (state.intentionalExit || state.suppressed || !wantFs) return;
      violation('Keluar dari mode layar penuh');
      if (sec.lockScreen) lock(`${title.charAt(0).toUpperCase() + title.slice(1)} keluar dari mode layar penuh.`, 'Klik tombol di bawah untuk kembali ke layar penuh dan melanjutkan.');
    });
    /* ---- pindah tab / aplikasi ---- */
    if (sec.blockTabSwitch) {
      on(document, 'visibilitychange', () => {
        if (!state.armed || state.suppressed || stopped) return;
        if (document.hidden) {
          violation(`Meninggalkan halaman ${title} (pindah tab/aplikasi)`);
          document.body.classList.add('exam-blurred');
          if (sec.lockScreen) lock(`Anda meninggalkan halaman ${title}.`, 'Kembali untuk melanjutkan. Kejadian ini tercatat.');
        } else document.body.classList.remove('exam-blurred');
      });
      on(global, 'blur', () => { if (state.armed && !state.suppressed && !stopped) document.body.classList.add('exam-blurred'); });
      on(global, 'focus', () => { if (!lockEl) document.body.classList.remove('exam-blurred'); });
    }
    /* ---- salin / tempel ---- */
    const inField = (t) => !!(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
    if (sec.blockCopy) {
      const block = (e) => { if (inField(e.target)) return; e.preventDefault(); return false; };
      on(document, 'contextmenu', block);
      on(document, 'selectstart', block);
      on(document, 'dragstart', block);
      on(document, 'copy', (e) => {
        if (e.target.closest && e.target.closest('input, textarea')) return;
        e.preventDefault();
        try { e.clipboardData.setData('text/plain', ''); } catch (err) { /* noop */ }
        violation('Mencoba menyalin isi soal');
        flash('Menyalin soal tidak diizinkan.');
      });
      on(document, 'cut', (e) => { if (!(e.target.closest && e.target.closest('input, textarea'))) e.preventDefault(); });
    }
    if (sec.blockPaste) {
      on(document, 'paste', (e) => {
        e.preventDefault();
        violation('Mencoba menempel teks dari luar');
        flash('Menempel teks tidak diizinkan. Ketik jawabanmu sendiri.');
      }, true);
      on(document, 'drop', (e) => { if (inField(e.target)) { e.preventDefault(); flash('Menyeret teks ke jawaban tidak diizinkan.'); } }, true);
    }
    /* ---- pintasan keyboard ---- */
    if (sec.blockScreenshot) {
      on(document, 'keyup', (e) => {
        if (!state.armed || stopped) return;
        if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
          try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(''); } catch (err) { /* noop */ }
          violation('Menekan tombol Print Screen');
          flash('Tangkapan layar tidak diizinkan. Kejadian ini dicatat.');
        }
      });
      on(document, 'keydown', (e) => {
        if (!state.armed || stopped) return;
        const k = (e.key || '').toLowerCase();
        const ctrl = e.ctrlKey || e.metaKey;
        const devtools = e.key === 'F12' || (ctrl && e.shiftKey && ['i', 'j', 'c'].includes(k));
        const saveOrPrint = ctrl && ['s', 'p', 'u'].includes(k);
        if (devtools || saveOrPrint) {
          e.preventDefault();
          violation(devtools ? 'Mencoba membuka alat pengembang' : 'Mencoba menyimpan/mencetak halaman');
          flash('Tindakan ini diblokir selama mode aman.');
          return;
        }
        if (ctrl && ['a', 'c', 'x'].includes(k) && !(e.target.closest && e.target.closest('input, textarea'))) { e.preventDefault(); return; }
        if (e.shiftKey && k === 's' && e.metaKey) { violation('Mencoba tangkapan layar (Win+Shift+S)'); flash('Tangkapan layar dicatat.'); }
      });
    }
    on(global, 'beforeunload', (e) => {
      if (!state.armed || stopped) return;
      e.preventDefault();
      e.returnValue = `${title} masih berlangsung. Yakin ingin keluar?`;
      return e.returnValue;
    });

    if (o.root || o.alive) watchT = setInterval(() => { if ((o.root && !o.root.isConnected) || (o.alive && !o.alive())) ctl.stop(); }, 700);

    const ctl = {
      sec,
      count: () => count,
      flash, lock, unlock,
      violation,
      get active() { return !stopped; },
      stop(opts) {
        if (stopped) return;
        stopped = true;
        listeners.forEach(([t, type, fn, op]) => t.removeEventListener(type, fn, op));
        listeners.length = 0;
        clearInterval(watchT);
        unlock();
        if (current === ctl) {
          current = null;
          state.armed = false;
          state.intentionalExit = true;
          document.body.classList.remove('exam-mode', 'exam-nocopy', 'exam-blurred', o.bodyClass || 'guard-mode');
          if (!(opts && opts.keepFullscreen)) exitFs();
          setTimeout(() => { if (!current) state.intentionalExit = false; }, 2000);
        }
      }
    };
    current = ctl;
    // Layar penuh butuh gestur pengguna: bila gagal, layar dikunci dengan tombol "masuk layar penuh".
    if (wantFs && !fsElement()) requestFs().then(ok => { if (!ok && !stopped && current === ctl) lock(`Mode aman ${title}`, 'Sesi ini harus dikerjakan dalam layar penuh.', 'start'); });
    return ctl;
  }

  /** Pengaturan mode aman per area (Pengaturan admin → Mode Aman). */
  function settingsFor(area) {
    const st = (global.DB && DB.getSettings) ? DB.getSettings() : {};
    const g = Object.assign({ games: true, arena: true, assignments: true, maxViolations: 3, fullscreen: true, blockPaste: true }, st.guardSettings || {});
    const on = g[area] !== false;
    return { on, sec: { fullscreen: g.fullscreen !== false, blockTabSwitch: true, blockCopy: true, blockScreenshot: true, lockScreen: true,
      blockPaste: area === 'assignments' && g.blockPaste !== false, maxViolations: Math.max(1, Math.min(20, Number(g.maxViolations) || 3)) } };
  }

  global.ExamGuard = {
    start, state, settingsFor,
    active: () => current,
    suppress: (ms) => state.suppress(ms),
    requestFullscreen: requestFs, exitFullscreen: exitFs, banner
  };
})(window);
