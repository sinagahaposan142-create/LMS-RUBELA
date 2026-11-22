/* =====================================================================
 * js/question-hub.js — Pusat Soal: semua soal LMS dalam satu tempat
 * ---------------------------------------------------------------------
 * Menghimpun soal dari Bank Soal (dipakai CBT, Tugas kelas, Tantangan
 * streak, Reading Text, EYD), Soal Game Battle, Soal Verifikasi Login
 * (admin), kuis Course Mandiri, dan kuis Grup Belajar. Untuk setiap soal:
 * di mana dipakai, kualitasnya (kunci, pembahasan, materi), dan soal ganda
 * lintas sumber. Soal dapat disalin ke Bank Soal / Soal Game / Soal Login,
 * diekspor, disunting, atau dihapus massal.
 *
 * QHub.render(container, user) — halaman (admin & tutor)
 * QHub.pick({ user, title, accept(item), actionLabel, onPick(items) }) —
 *   pemilih soal layar penuh yang dipakai halaman lain (Game Battle, EYD,
 *   Keamanan Login).
 * QHub.copyTo(target, items, user) — 'bank' | 'game' | 'security'
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const plain = (h, n) => (global.RichText ? RichText.plain(h || '', n || 400) : QCore.plainText(h, n || 400)).trim();
  const SRC = QCore.SOURCES;
  const Q_FIELDS = ['questionType', 'text', 'options', 'correctIndex', 'correctIndices', 'answers', 'numeric', 'numericTolerance', 'shortAnswerPolicy',
    'statements', 'columns', 'pairs', 'orderItems', 'keywords', 'explanation', 'explanationVideo', 'subject', 'difficulty', 'topicId', 'subtopicId', 'points'];
  const USE = {
    cbt: { label: 'CBT', icon: '🖥️' }, tryout: { label: 'Tryout', icon: '🏁' }, tugas: { label: 'Tugas kelas', icon: '📝' },
    game: { label: 'Game Battle', icon: '🎮' }, tantangan: { label: 'Tantangan streak', icon: '🏆' }, reading: { label: 'Reading Text', icon: '📰' },
    eyd: { label: 'Tantangan EYD', icon: '✍️' }, login: { label: 'Verifikasi login', icon: '🔐' }, none: { label: 'Belum dipakai', icon: '💤' }
  };
  const FLAGS = { key: 'Kunci bermasalah', exp: 'Tanpa pembahasan', topic: 'Tanpa materi', dup: 'Soal ganda' };
  const typeOf = (q) => (q && q.questionType) || 'Pilihan Ganda';
  const lsLoad = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { return []; } };

  /** Salinan bersih bidang soal standar (tanpa id/asal/status sumber). */
  function cleanQ(q) {
    const out = {};
    Q_FIELDS.forEach(k => { if (q[k] !== undefined) out[k] = JSON.parse(JSON.stringify(q[k])); });
    if (!out.questionType) out.questionType = 'Pilihan Ganda';
    return out;
  }
  const autoValid = (q) => (global.Games && Games.autoValid ? Games.autoValid(q) : true);

  /* ================================================================
   * Pengumpulan
   * ==============================================================*/
  function collect(user) {
    const isAdmin = user.role === 'admin';
    const items = [];
    const cbtUse = DB.questionUsage ? DB.questionUsage({}) : new Map();
    const asgUse = new Map();
    DB.getAssignments().forEach(a => { if (a.mode === 'soal') (a.questionIds || []).forEach(id => { const l = asgUse.get(id) || []; l.push(a.title); asgUse.set(id, l); }); });
    const games = global.Games ? Games.getGameQuestions() : [];
    const gameCopies = new Map();
    games.forEach(g => { if (g.bankId) gameCopies.set(g.bankId, (gameCopies.get(g.bankId) || 0) + 1); });
    const reading = new Set(DB.readingPassageIds ? DB.readingPassageIds() : []);
    const loginCfg = DB.loginQuizConfig ? DB.loginQuizConfig() : { sources: [], levels: [] };
    const loginOk = (src, q) => { if (!loginCfg.sources.includes(src)) return false; const f = QCore.loginForm(q); return !!f && (src === 'security' || loginCfg.levels.includes(f.difficulty)); };
    const tantanganOk = (q) => typeOf(q) === 'Pilihan Ganda' && !q.passageId && Array.isArray(q.options) && q.options.length >= 2 && q.options[q.correctIndex] != null;

    const push = (src, id, q, extra) => {
      const usage = [];
      if (src === 'bank') {
        const u = cbtUse.get(id);
        if (u && u.exam) usage.push({ k: 'cbt', n: u.exam, t: u.titles.join(', ') });
        if (u && u.tryout) usage.push({ k: 'tryout', n: u.tryout, t: u.titles.join(', ') });
        const a = asgUse.get(id);
        if (a) usage.push({ k: 'tugas', n: a.length, t: a.slice(0, 4).join(', ') });
        if (gameCopies.get(id)) usage.push({ k: 'game', n: gameCopies.get(id), t: 'disalin ke Soal Game' });
        if (q.passageId && reading.has(q.passageId)) usage.push({ k: 'reading', n: 1, t: 'teks bacaan dipakai Reading Text' });
        if (tantanganOk(q)) usage.push({ k: 'tantangan', n: 1, t: 'kandidat tantangan harian & latihan Arena' });
        if (global.EYD && EYD.isEydQuestion && EYD.isEydQuestion(q)) usage.push({ k: 'eyd', n: 1, t: 'soal Tantangan EYD' });
      }
      if (src === 'game' && q.active !== false) usage.push({ k: 'game', n: 1, t: (q.games || []).length ? `${q.games.length} game` : 'semua game yang cocok' });
      if (loginOk(src, q)) usage.push({ k: 'login', n: 1, t: 'layak untuk gerbang login' });
      const flags = [];
      if (typeOf(q) !== 'Esai' && !autoValid(q)) flags.push('key');
      if (!plain(q.explanation, 20)) flags.push('exp');
      if ((src === 'bank' || src === 'game') && !q.topicId) flags.push('topic');
      const st = DB.subtestByName(q.subject || q.subtest);
      items.push(Object.assign({
        key: src + ':' + id, src, id, q, type: typeOf(q), text: plain(q.text, 600), subject: (st && st.name) || q.subject || q.subtest || '',
        difficulty: q.difficulty || 'sedang', usage, flags, active: q.active !== false, createdAt: Number(q.createdAt) || 0,
        editable: false, where: SRC[src].label
      }, extra || {}));
    };

    DB.getQuestions().forEach(q => push('bank', q.id, q, { editable: isAdmin || !q.authorId || q.authorId === user.id }));
    games.filter(q => !q.gameKind).forEach(q => push('game', q.id, q, { editable: isAdmin || !q.authorId || q.authorId === user.id }));
    if (isAdmin) DB.getSecurityQuestions().forEach(q => push('security', q.id, Object.assign({ subject: q.subtest }, q), { editable: true }));
    DB.getHubCourses().filter(c => isAdmin || (Array.isArray(c.tutorIds) && c.tutorIds.includes(user.id))).forEach(c => QCore.hubQuestions(c).forEach(x => push('hub', x.ref.slice(2), x.q, { where: x.where })));
    const groups = new Map(lsLoad('lms_groups').map(g => [g.id, g]));
    lsLoad('lms_group_posts').filter(p => p && !p.deleted && p.kind === 'quiz').forEach(p => {
      const g = groups.get(p.groupId);
      if (!g || (!isAdmin && !(g.tutorIds || []).includes(user.id))) return;
      QCore.groupQuestions(p).forEach(x => push('group', x.ref.slice(2), x.q, { where: `${g.name} › ${x.where}` }));
    });

    // Soal ganda lintas sumber (teks & format sama).
    const byKey = new Map();
    items.forEach(it => { const k = QCore.dupKey(it.q); if (k.length < 12) return; const l = byKey.get(k) || []; l.push(it); byKey.set(k, l); });
    byKey.forEach(l => { if (l.length > 1) l.forEach(it => { it.flags.push('dup'); it.dupGroup = l; }); });
    items.forEach(it => { if (!it.usage.length) it.usage.push({ k: 'none', n: 0, t: '' }); });
    return items;
  }

  /* ================================================================
   * Salin, ekspor, hapus
   * ==============================================================*/
  function copyTo(target, items, user) {
    let added = 0, skipped = 0;
    if (target === 'bank') {
      const have = new Set(DB.getQuestions().map(QCore.dupKey));
      items.forEach(it => {
        const q = cleanQ(it.q);
        if (it.src === 'bank' || have.has(QCore.dupKey(q))) { skipped++; return; }
        if (it.src === 'security') q.subject = q.subject || it.q.subtest;
        DB.addQuestion(Object.assign(q, { authorId: user.id, source: 'pusat-soal', originRef: it.key }));
        have.add(QCore.dupKey(q)); added++;
      });
    } else if (target === 'game') {
      const list = Games.getGameQuestions();
      const have = new Set(list.map(QCore.dupKey));
      const bankIds = new Set(list.map(g => g.bankId).filter(Boolean));
      items.forEach((it, i) => {
        const q = cleanQ(it.q);
        if (it.src === 'game' || (it.src === 'bank' && bankIds.has(it.id)) || have.has(QCore.dupKey(q)) || !autoValid(q) || q.questionType === 'Esai') { skipped++; return; }
        Games.upsertQuestion(Object.assign(q, { id: 'gq_' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6), bankId: it.src === 'bank' ? it.id : undefined,
          source: it.src === 'bank' ? 'bank' : 'pusat-soal', active: true, games: [], authorId: user.id, createdAt: Date.now(), updatedAt: Date.now() }));
        have.add(QCore.dupKey(q)); added++;
      });
    } else if (target === 'security') {
      if (user.role !== 'admin') throw new Error('Soal verifikasi login dikelola admin.');
      const have = new Set(DB.getSecurityQuestions().map(QCore.dupKey));
      items.forEach(it => {
        const f = QCore.loginForm(it.q);
        if (it.src === 'security' || !f || have.has(QCore.dupKey(it.q))) { skipped++; return; }
        DB.addSecurityQuestion({ subtest: f.subtest || 'Penalaran Umum', difficulty: f.difficulty === 'sulit' ? 'sedang' : f.difficulty, text: f.text, options: f.options, correctIndex: f.key, source: 'admin' });
        have.add(QCore.dupKey(it.q)); added++;
      });
    }
    return { added, skipped };
  }
  const TARGET = { bank: 'Bank Soal', game: 'Soal Game Battle', security: 'Soal Verifikasi Login' };

  function removeItems(items, user) {
    let n = 0;
    items.forEach(it => {
      if (!it.editable) return;
      if (it.src === 'bank') { DB.deleteQuestion(it.id); n++; }
      else if (it.src === 'game') { Games.removeQuestion(it.id); n++; }
      else if (it.src === 'security' && user.role === 'admin') { DB.deleteSecurityQuestion(it.id); n++; }
    });
    if (n) DB.logActivity('qhub.delete', `Menghapus ${n} soal dari Pusat Soal`, null);
    return n;
  }

  /* ================================================================
   * Tampilan soal
   * ==============================================================*/
  const L = (i) => String.fromCharCode(65 + i);
  function previewHtml(it) {
    const q = it.q;
    const t = typeOf(q);
    const rich = (h) => (global.RichText ? RichText.render(h || '') : esc(QCore.plainText(h)));
    let body = '';
    if ((t === 'Pilihan Ganda' || t === 'Pilihan Lebih dari Satu') && Array.isArray(q.options)) {
      const keys = t === 'Pilihan Ganda' ? [q.correctIndex] : (q.correctIndices || []);
      body = `<ol class="qh-opts">${q.options.map((o, i) => `<li class="${keys.includes(i) ? 'is-key' : ''}"><b>${L(i)}</b><span class="rt-content">${rich(o)}</span>${keys.includes(i) ? '<em>kunci</em>' : ''}</li>`).join('')}</ol>`;
    } else body = `<div class="qh-key"><span>Kunci</span><strong>${esc(global.Games ? Games.keyText(q) : DB.qKeyText(q))}</strong></div>`;
    return `<div class="qh-prev">
      <div class="qc-tags"><span class="qc-chip">${SRC[it.src].icon} ${esc(it.where)}</span><span class="qc-chip type">${esc(t)}</span><span class="qc-chip">${esc(it.subject || '-')}</span><span class="qc-chip">${esc(it.difficulty)}</span></div>
      <div class="qh-prev-q rt-content">${rich(q.text)}</div>${body}
      ${plain(q.explanation, 10) ? `<div class="ar-exp"><strong>Pembahasan:</strong> <span class="rt-content">${rich(q.explanation)}</span></div>` : ''}
      <div class="qh-uses">${it.usage.map(u => `<span class="qh-use is-${u.k}" title="${esc(u.t || '')}">${USE[u.k].icon} ${esc(USE[u.k].label)}${u.n > 1 ? ' ×' + u.n : ''}</span>`).join('')}</div></div>`;
  }
  function cardHtml(it, ctx, selected) {
    const tl = global.Topics && it.q.topicId ? Topics.labelOf(it.q) : null;
    return `<article class="qh-card ${selected ? 'is-sel' : ''} ${it.active ? '' : 'is-off'}" data-key="${esc(it.key)}">
      <label class="qh-chk"><input type="checkbox" data-qh-sel="${esc(it.key)}" ${selected ? 'checked' : ''} aria-label="Pilih soal" /></label>
      <div class="qh-main">
        <div class="qh-top"><span class="qh-src is-${it.src}" title="${esc(it.where)}">${SRC[it.src].icon} ${esc(it.src === 'hub' || it.src === 'group' ? it.where : SRC[it.src].label)}</span>
          <span class="qc-chip type">${esc(it.type)}</span>${it.subject ? `<span class="qc-chip sub">${esc((DB.subtestByName(it.subject) || {}).short || it.subject)}</span>` : ''}
          ${tl ? `<span class="qc-chip">${esc(tl.text)}</span>` : ''}<span class="qc-chip">${esc(it.difficulty)}</span>${it.active ? '' : '<span class="badge badge-gray">nonaktif</span>'}</div>
        <p class="qh-text">${ctx ? ctx.highlight(it.text.slice(0, 260)) : esc(it.text.slice(0, 260))}${it.text.length > 260 ? '…' : ''}</p>
        <div class="qh-foot"><span class="qh-keyline">Kunci: <b>${esc((global.Games ? Games.keyText(it.q) : DB.qKeyText(it.q)).slice(0, 90))}</b></span>
          <span class="qh-uses">${it.usage.map(u => `<span class="qh-use is-${u.k}" title="${esc(u.t || '')}">${USE[u.k].icon} ${esc(USE[u.k].label)}${u.n > 1 ? ' ×' + u.n : ''}</span>`).join('')}</span>
          ${it.flags.length ? `<span class="qh-flags">${it.flags.map(f => `<span class="qh-flag is-${f}">${esc(FLAGS[f])}</span>`).join('')}</span>` : ''}</div>
      </div>
      <div class="qh-act"><button type="button" class="btn btn-sm btn-secondary" data-qh-view="${esc(it.key)}">Lihat</button>
        ${it.editable ? `<button type="button" class="btn btn-sm btn-ghost" data-qh-edit="${esc(it.key)}">Edit</button>` : ''}</div>
    </article>`;
  }

  /* ================================================================
   * Daftar (dipakai halaman & pemilih)
   * ==============================================================*/
  function mountList(host, opts) {
    const o = opts;
    const st = o.state;
    const all = () => o.items().filter(o.accept || (() => true));
    const byKey = () => new Map(all().map(it => [it.key, it]));
    host.innerHTML = `<div class="qh-bulk" data-qh-bulk hidden></div><div data-qh-list></div>`;
    const list = host.querySelector('[data-qh-list]');
    const bulk = host.querySelector('[data-qh-bulk]');
    const paintBulk = () => {
      const n = st.sel.size;
      bulk.hidden = !n && !o.alwaysBulk;
      bulk.innerHTML = `<strong>${n} soal dipilih</strong>
        <button type="button" class="btn btn-ghost btn-sm" data-qh-b="all">Pilih semua hasil filter (${st.visible ? st.visible.length : 0})</button>
        ${n ? '<button type="button" class="btn btn-ghost btn-sm" data-qh-b="none">Batal pilih</button>' : ''}
        <span class="qh-bulk-sp"></span>${o.bulkHtml ? o.bulkHtml(n) : ''}`;
    };
    const remount = () => {
      DataSearch.mount({
        container: list, items: all(), stateKey: o.stateKey,
        placeholder: 'Cari teks soal, sumber, atau materi…',
        fields: it => [it.text, it.where, it.subject, it.type, global.Topics && it.q.topicId ? (Topics.labelOf(it.q) || {}).text : ''],
        filters: [
          { key: 'src', label: 'Semua sumber', get: it => it.src, options: Object.keys(SRC).filter(k => all().some(it => it.src === k)).map(k => ({ value: k, label: `${SRC[k].icon} ${SRC[k].label}` })) },
          { key: 'fmt', label: 'Semua format', get: it => it.type, options: DB.QUESTION_TYPES.map(t => ({ value: t, label: t })) },
          { key: 'sub', label: 'Semua subtest', get: it => it.subject, options: DB.SUBTESTS.map(s => ({ value: s.name, label: s.short })) },
          { key: 'lvl', label: 'Semua tingkat', get: it => it.difficulty, options: DB.DIFFICULTIES.map(d => ({ value: d, label: d })) },
          { key: 'use', label: 'Dipakai di mana saja', get: it => it.usage.map(u => u.k), options: Object.keys(USE).map(k => ({ value: k, label: `${USE[k].icon} ${USE[k].label}` })) },
          { key: 'qa', label: 'Semua kualitas', get: it => (it.flags.length ? it.flags : ['ok']), options: [{ value: 'ok', label: '✓ Lengkap' }].concat(Object.keys(FLAGS).map(k => ({ value: k, label: FLAGS[k] }))) }
        ],
        sorts: [{ key: 'new', label: 'Terbaru', cmp: (a, b) => b.createdAt - a.createdAt }, { key: 'old', label: 'Terlama', cmp: (a, b) => a.createdAt - b.createdAt },
          { key: 'use', label: 'Paling sering dipakai', cmp: (a, b) => b.usage.reduce((n, u) => n + u.n, 0) - a.usage.reduce((n, u) => n + u.n, 0) }],
        pageSize: 25, empty: o.empty || 'Belum ada soal.',
        render: (rows, ctx) => `<div class="qh-list">${rows.map(it => cardHtml(it, ctx, st.sel.has(it.key))).join('')}</div>`,
        onPaint: (res, ctx) => {
          st.visible = (ctx && ctx.list) || [];
          paintBulk();
          res.querySelectorAll('[data-qh-sel]').forEach(cb => cb.addEventListener('change', () => {
            if (cb.checked) st.sel.add(cb.dataset.qhSel); else st.sel.delete(cb.dataset.qhSel);
            cb.closest('.qh-card').classList.toggle('is-sel', cb.checked);
            paintBulk();
          }));
          res.querySelectorAll('[data-qh-view]').forEach(b => b.addEventListener('click', () => { const it = byKey().get(b.dataset.qhView); if (it) UI.modal.open('Pratinjau Soal', previewHtml(it)); }));
          res.querySelectorAll('[data-qh-edit]').forEach(b => b.addEventListener('click', () => { const it = byKey().get(b.dataset.qhEdit); if (it && o.onEdit) o.onEdit(it); }));
        }
      });
    };
    bulk.addEventListener('click', (e) => {
      const b = e.target.closest('[data-qh-b]');
      if (!b) return;
      const k = b.dataset.qhB;
      if (k === 'all') { (st.visible || []).forEach(it => st.sel.add(it.key)); remount(); return; }
      if (k === 'none') { st.sel.clear(); remount(); return; }
      if (o.onBulk) o.onBulk(k, [...st.sel].map(x => byKey().get(x)).filter(Boolean));
    });
    remount();
    return { refresh: () => { const keys = new Set(all().map(it => it.key)); [...st.sel].forEach(k => { if (!keys.has(k)) st.sel.delete(k); }); remount(); } };
  }

  /* ================================================================
   * Halaman Pusat Soal
   * ==============================================================*/
  const page = { tab: 'semua', sel: new Set(), visible: null };
  let cache = null;
  function render(container, user) {
    cache = collect(user);
    const items = cache;
    const isAdmin = user.role === 'admin';
    const count = (src) => items.filter(it => it.src === src).length;
    const flagN = (f) => items.filter(it => it.flags.includes(f)).length;
    const dupGroups = [...new Set(items.filter(it => it.dupGroup).map(it => it.dupGroup))];
    const unused = items.filter(it => it.usage[0] && it.usage[0].k === 'none').length;
    container.innerHTML = `
      <section class="card qh-head">
        <div class="qh-head-top"><div><h2>Pusat Soal</h2><p class="muted">${items.length.toLocaleString('id-ID')} soal dari ${Object.keys(SRC).filter(k => count(k)).length} sumber — cari, periksa kualitas, salin, dan pakai di mana pun.</p></div>
          <details class="qh-menu"><summary class="btn btn-primary btn-sm">+ Tambah soal</summary><div class="qh-menu-pop">
            <button type="button" data-qh-add="manual">✍️ Tulis manual</button><button type="button" data-qh-add="bulk">⚡ Buat massal</button>
            <button type="button" data-qh-add="excel">📊 Impor Excel/CSV</button><button type="button" data-qh-add="doc">📄 Impor PDF/Word (AI)</button></div></details></div>
        <div class="qh-stats">${Object.keys(SRC).filter(k => count(k) || k === 'bank').map(k => `<button type="button" class="qh-stat" data-qh-src="${k}"><span>${SRC[k].icon} ${esc(SRC[k].label)}</span><strong>${count(k).toLocaleString('id-ID')}</strong></button>`).join('')}
          <div class="qh-stat is-warn"><span>⚠️ Perlu dirapikan</span><strong>${items.filter(it => it.flags.some(f => f !== 'dup')).length}</strong></div>
          <div class="qh-stat"><span>💤 Belum dipakai</span><strong>${unused}</strong></div></div>
      </section>
      <div class="tabs" role="tablist">${[['semua', '🧠 Semua soal'], ['ganda', `🧬 Soal ganda (${dupGroups.length})`], ['kualitas', `🩺 Kualitas (${flagN('key') + flagN('exp') + flagN('topic')})`]]
        .map(([k, l]) => `<button type="button" class="tab-btn ${page.tab === k ? 'active' : ''}" data-qh-tab="${k}" role="tab" aria-selected="${page.tab === k}">${l}</button>`).join('')}</div>
      <div class="card" id="qhBody"></div>`;
    container.querySelectorAll('[data-qh-tab]').forEach(b => b.addEventListener('click', () => { page.tab = b.dataset.qhTab; render(container, user); }));
    const reload = () => render(container, user);
    container.querySelectorAll('[data-qh-add]').forEach(b => b.addEventListener('click', () => {
      b.closest('details').open = false;
      const k = b.dataset.qhAdd;
      if (k === 'manual') CbtAdmin.openQuestionForm(user, null, reload);
      else if (k === 'bulk') BankTools.openBulk(user, reload);
      else if (k === 'excel') BankTools.openImport(user, reload);
      else if (global.DocImport) DocImport.open(user, reload);
    }));
    const body = container.querySelector('#qhBody');
    if (page.tab === 'ganda') return paintDup(body, user, dupGroups, reload);
    const qualityOnly = page.tab === 'kualitas';
    body.innerHTML = `${qualityOnly ? `<div class="qh-q-sum">${['key', 'exp', 'topic'].map(f => `<div class="qh-stat is-${f}"><span>${esc(FLAGS[f])}</span><strong>${flagN(f)}</strong></div>`).join('')}
      <p class="muted small">Kunci bermasalah: format belum lengkap sehingga tidak dapat dinilai otomatis (game, tantangan, dan Bank Salah melewatinya). Tanpa materi: soal tidak ikut Mode Adaptif per materi.</p></div>` : ''}<div id="qhList"></div>`;
    container.querySelectorAll('[data-qh-src]').forEach(b => b.addEventListener('click', () => {
      if (page.tab !== 'semua') { page.tab = 'semua'; render(container, user); }
      const sel = container.querySelector('#qhBody .ds-filter[data-f="src"]');
      if (sel) { sel.value = b.dataset.qhSrc; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    }));
    mountList(body.querySelector('#qhList'), {
      state: page, stateKey: qualityOnly ? 'qhub-quality' : 'qhub-all',
      items: () => cache, accept: qualityOnly ? (it => it.flags.some(f => f !== 'dup')) : null,
      empty: qualityOnly ? 'Semua soal sudah lengkap. 🎉' : 'Belum ada soal.',
      bulkHtml: (n) => n ? `<details class="qh-menu"><summary class="btn btn-secondary btn-sm">Salin ke…</summary><div class="qh-menu-pop">
          <button type="button" data-qh-b="to-bank">🗂️ Bank Soal</button><button type="button" data-qh-b="to-game">🎮 Soal Game Battle</button>
          ${isAdmin ? '<button type="button" data-qh-b="to-security">🔐 Soal Verifikasi Login</button>' : ''}</div></details>
        <button type="button" class="btn btn-secondary btn-sm" data-qh-b="export">⬇ Ekspor Excel</button>
        <button type="button" class="btn btn-danger btn-sm" data-qh-b="delete">Hapus</button>` : '',
      onEdit: (it) => editItem(it, user, reload),
      onBulk: (k, picked) => {
        if (k.startsWith('to-')) {
          const target = k.slice(3);
          try {
            const r = copyTo(target, picked, user);
            UI.toast(`${r.added} soal disalin ke ${TARGET[target]}${r.skipped ? ` • ${r.skipped} dilewati (sudah ada atau formatnya tidak cocok)` : ''}.`, r.added ? 'success' : 'info');
            page.sel.clear(); reload();
          } catch (e) { UI.toast(e.message, 'error'); }
        } else if (k === 'export') {
          BankTools.exportQuestions(picked.map(it => Object.assign(cleanQ(it.q), { id: it.id, subject: it.subject })), 'xlsx');
        } else if (k === 'delete') {
          const del = picked.filter(it => it.editable && ['bank', 'game', 'security'].includes(it.src));
          if (!del.length) { UI.toast('Soal terpilih tidak dapat dihapus dari sini (kuis Course/Grup dikelola di halamannya, atau soal milik tutor lain).', 'info'); return; }
          const used = del.filter(it => it.usage.some(u => ['cbt', 'tryout', 'tugas'].includes(u.k))).length;
          if (!UI.confirmDialog(`Hapus ${del.length} soal?${used ? ` ${used} di antaranya dipakai CBT/tugas dan akan dilepas dari sana.` : ''}${picked.length > del.length ? ` ${picked.length - del.length} soal lain dilewati.` : ''} Tindakan ini tidak dapat dibatalkan.`)) return;
          const n = removeItems(del, user);
          UI.toast(`${n} soal dihapus.`, 'success');
          page.sel.clear(); reload();
        }
      }
    });
    if (global.Responsive) Responsive.apply(container);
  }

  function editItem(it, user, done) {
    if (it.src === 'bank') CbtAdmin.openQuestionForm(user, it.id, done, { subtest: it.subject });
    else if (it.src === 'security') CbtAdmin.openQuestionForm(user, it.id, done, { bank: 'security' });
    else if (it.src === 'game') {
      const cur = Games.getGameQuestions().find(x => x.id === it.id);
      if (!cur) return;
      QEditor.open(user, null, (payload) => {
        if ((payload.questionType || '') === 'Esai') { UI.toast('Esai tidak dapat dipakai di game.', 'error'); return; }
        Games.upsertQuestion(Object.assign({}, cur, payload, { id: cur.id, updatedAt: Date.now() }));
        UI.toast('Soal game diperbarui.', 'success'); done();
      }, { detached: true, question: cur, subtest: cur.subject, heading: 'Edit Soal Game', where: 'Soal Game Battle' });
    }
  }

  function paintDup(body, user, groups, reload) {
    if (!groups.length) { body.innerHTML = '<div class="empty"><div class="empty-icon">🧬</div>Tidak ada soal ganda. Setiap soal unik di semua sumber.</div>'; return; }
    body.innerHTML = `<p class="muted small" style="margin-top:0;">Soal dengan teks & format sama di beberapa tempat. Pertahankan satu salinan di Bank Soal agar statistik dan riwayat jawaban mentee tidak terpecah.</p>
      <div class="qh-dups">${groups.slice(0, 60).map((g, gi) => `<div class="qh-dup">
        <div class="qh-dup-h"><strong>${esc(g[0].text.slice(0, 160))}${g[0].text.length > 160 ? '…' : ''}</strong><span class="badge badge-warning">${g.length} salinan</span></div>
        <ul>${g.map(it => `<li><span class="qh-src is-${it.src}">${SRC[it.src].icon} ${esc(it.where)}</span>
          <span class="qh-uses">${it.usage.map(u => `<span class="qh-use is-${u.k}">${USE[u.k].icon} ${esc(USE[u.k].label)}</span>`).join('')}</span>
          ${it.editable && ['bank', 'game'].includes(it.src) && g.length > 1 ? `<button type="button" class="btn btn-sm btn-ghost" data-dup-del="${gi}:${esc(it.key)}">Hapus salinan ini</button>` : ''}</li>`).join('')}</ul></div>`).join('')}</div>
      ${groups.length > 60 ? `<p class="muted small">Menampilkan 60 dari ${groups.length} kelompok.</p>` : ''}`;
    body.querySelectorAll('[data-dup-del]').forEach(b => b.addEventListener('click', () => {
      const [gi, key] = [Number(b.dataset.dupDel.split(':')[0]), b.dataset.dupDel.slice(b.dataset.dupDel.indexOf(':') + 1)];
      const it = (groups[gi] || []).find(x => x.key === key);
      if (!it) return;
      if (it.usage.some(u => ['cbt', 'tryout', 'tugas'].includes(u.k)) && !UI.confirmDialog('Salinan ini dipakai CBT/tugas. Tetap hapus?')) return;
      removeItems([it], user); UI.toast('Salinan dihapus.', 'success'); reload();
    }));
  }

  /* ================================================================
   * Pemilih soal (dipakai halaman lain)
   * ==============================================================*/
  let pickEl = null;
  function pick(o) {
    if (pickEl) pickEl.remove();
    const st = { sel: new Set(), visible: null };
    let items = collect(o.user);
    pickEl = document.createElement('div');
    pickEl.className = 'cbt-workspace qh-pick';
    pickEl.setAttribute('role', 'dialog');
    pickEl.setAttribute('aria-modal', 'true');
    pickEl.innerHTML = `<div class="cbt-ws-top"><button type="button" class="btn btn-secondary btn-sm" data-qp="close">← Kembali</button>
      <div><h3 class="ws-title">${esc(o.title || 'Ambil dari Pusat Soal')}</h3><div class="ws-sub">${esc(o.subtitle || 'Pilih soal dari semua sumber LMS')}</div></div><div class="ws-spacer"></div>
      <button type="button" class="btn btn-primary btn-sm" data-qp="use" disabled>${esc(o.actionLabel || 'Gunakan')}</button></div>
      <div class="cbt-ws-body"><div class="cbt-ws-inner"><div class="card" data-qp-list></div></div></div>`;
    document.body.appendChild(pickEl);
    document.body.style.overflow = 'hidden';
    const useBtn = pickEl.querySelector('[data-qp="use"]');
    const close = () => { if (pickEl) pickEl.remove(); pickEl = null; document.body.style.overflow = ''; };
    const ctl = mountList(pickEl.querySelector('[data-qp-list]'), {
      state: st, stateKey: 'qhub-pick-' + (o.key || 'x'), items: () => items, accept: o.accept, alwaysBulk: true,
      empty: o.empty || 'Tidak ada soal yang cocok untuk dipakai di sini.',
      bulkHtml: (n) => { useBtn.disabled = !n; useBtn.textContent = n ? `${o.actionLabel || 'Gunakan'} (${n})` : (o.actionLabel || 'Gunakan'); return ''; }
    });
    pickEl.querySelector('[data-qp="close"]').addEventListener('click', close);
    useBtn.addEventListener('click', () => {
      const map = new Map(items.map(it => [it.key, it]));
      const picked = [...st.sel].map(k => map.get(k)).filter(Boolean);
      if (!picked.length) return;
      close();
      o.onPick(picked);
    });
    pickEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.target.closest('input, select, textarea')) close(); });
    return { refresh: () => { items = collect(o.user); ctl.refresh(); }, close };
  }

  // Menu tarik-turun Pusat Soal tertutup saat klik di luar.
  document.addEventListener('pointerdown', (e) => {
    document.querySelectorAll('details.qh-menu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
  }, true);

  global.QHub = { render, pick, collect, copyTo, cleanQ, previewHtml, USE, TARGET };
})(window);
