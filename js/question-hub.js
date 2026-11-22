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
    'statements', 'columns', 'pairs', 'orderItems', 'keywords', 'explanation', 'explanationVideo', 'subject', 'difficulty', 'topicId', 'subtopicId', 'points', 'part'];
  const USE = {
    cbt: { label: 'CBT', icon: '🖥️' }, tryout: { label: 'Tryout', icon: '🏁' }, tugas: { label: 'Tugas kelas', icon: '📝' },
    game: { label: 'Game Battle', icon: '🎮' }, tantangan: { label: 'Tantangan streak', icon: '🏆' }, reading: { label: 'Reading Text', icon: '📰' },
    eyd: { label: 'Tantangan EYD', icon: '✍️' }, login: { label: 'Verifikasi login', icon: '🔐' }, none: { label: 'Belum dipakai', icon: '💤' }
  };
  const FLAGS = { key: 'Kunci bermasalah', exp: 'Tanpa pembahasan', topic: 'Tanpa materi', part: 'Tanpa bagian', dup: 'Soal ganda' };
  /** Penjelasan singkat tiap masalah (ditampilkan di tab Kualitas). */
  const FLAG_HELP = {
    key: 'Kunci atau isi format belum lengkap, jadi soal tidak bisa dinilai otomatis. Game, Tantangan, dan Bank Salah melewatinya.',
    exp: 'Mentee tidak mendapat penjelasan setelah menjawab.',
    topic: 'Tidak ikut Mode Adaptif dan analisis per materi.',
    part: 'Literasi Ilmu Pengetahuan: belum ditandai Saintek/Soshum, jadi tidak masuk nilai per bagian.'
  };
  const typeOf = (q) => (q && q.questionType) || 'Pilihan Ganda';
  const lsLoad = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { return []; } };
  /** Alasan "Kunci bermasalah" yang dapat ditindaklanjuti. */
  function keyProblem(q) {
    const has = (h) => !!(plain(h, 20) || /<img/i.test(h || ''));
    if (!has(q.text)) return 'teks soal kosong';
    const opts = q.options || [];
    const filled = opts.filter(has).length;
    switch (typeOf(q)) {
      case 'Pilihan Ganda':
        if (filled < 2) return 'pilihan jawaban kurang dari 2';
        return Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < opts.length ? '' : 'kunci tidak menunjuk pilihan yang ada';
      case 'Pilihan Lebih dari Satu':
        if (filled < 2) return 'pilihan jawaban kurang dari 2';
        return Array.isArray(q.correctIndices) && q.correctIndices.length ? '' : 'belum ada kunci yang ditandai';
      case 'Benar/Salah': return q.correctIndex === 0 || q.correctIndex === 1 ? '' : 'kunci Benar/Salah belum dipilih';
      case 'Isian Singkat': return (q.answers || []).some(a => String(a).trim()) ? '' : 'belum ada jawaban yang diterima';
      case 'Benar/Salah Majemuk': return (q.statements || []).length ? '' : 'belum ada pernyataan';
      case 'Majemuk Kompleks': return (q.statements || []).length ? '' : 'belum ada pernyataan';
      case 'Menjodohkan': return (q.pairs || []).length >= 2 ? '' : 'pasangan kurang dari 2';
      case 'Urutan': return (q.orderItems || []).length >= 2 ? '' : 'item urutan kurang dari 2';
      default: return 'format soal tidak dikenali';
    }
  }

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
      const issues = {};
      if (typeOf(q) !== 'Esai' && !autoValid(q)) { flags.push('key'); issues.key = keyProblem(q) || 'format belum lengkap untuk dinilai otomatis'; }
      // Soal Verifikasi Login hanya gerbang masuk (tanpa tampilan pembahasan), jadi tidak dinilai pembahasannya.
      if (src !== 'security' && !plain(q.explanation, 20)) flags.push('exp');
      if ((src === 'bank' || src === 'game') && !q.topicId) flags.push('topic');
      if ((src === 'bank' || src === 'game') && DB.subtestParts(q.subject).length && !DB.questionPart(q)) flags.push('part');
      const st = DB.subtestByName(q.subject || q.subtest);
      items.push(Object.assign({
        key: src + ':' + id, src, id, q, type: typeOf(q), text: plain(q.text, 600), subject: (st && st.name) || q.subject || q.subtest || '',
        difficulty: q.difficulty || 'sedang', usage, flags, issues, dupGroups: [], active: q.active !== false, createdAt: Number(q.createdAt) || 0,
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

    items.forEach(it => { if (!it.usage.length) it.usage.push({ k: 'none', n: 0, t: '' }); });
    items.dupGroups = findDupGroups(items);
    items.dupGroups.forEach(g => g.items.forEach(it => { if (!it.flags.includes('dup')) it.flags.push('dup'); it.dupGroups.push(g); }));
    return items;
  }

  /**
   * Soal ganda memakai mesin yang sama dengan halaman Cek Data Ganda (js/duplicates.js):
   * isi sama persis atau ≥ 90% mirip.
   *  - Di dalam Bank Soal: kelompok yang sama persis dengan Cek Data Ganda (subtest & teks bacaan sama).
   *  - Lintas sumber: soal Soal Game / Soal Login / kuis Course & Grup yang sama dengan soal di sumber lain.
   *    Salinan Soal Game yang dibuat dari soal Bank Soal (tertaut lewat bankId) disengaja, jadi tidak dihitung.
   * "Bukan ganda" disimpan di daftar abaikan yang sama (Duplicates.ignore).
   */
  function findDupGroups(items) {
    if (!global.Duplicates || !Duplicates.groupSimilar) return [];
    const out = [];
    const bankById = new Map(items.filter(it => it.src === 'bank').map(it => [it.id, it]));
    Duplicates.scan({ kinds: ['questions'] }).filter(g => g.items.every(x => x.ref === 'question')).forEach(g => {
      const list = g.items.map(x => bankById.get(x.id)).filter(Boolean);
      const exact = g.reason === 'Isi soal sama';
      if (list.length > 1) out.push({ key: g.key, cross: false, exact, reason: exact ? 'Isi sama persis' : g.reason, items: list, linked: new Set() });
    });
    // Subtest diabaikan untuk lintas sumber: kuis Course/Grup & sebagian soal game tidak mencatat subtest.
    const qs = items.map(it => Object.assign({}, it.q, { subject: '', subtest: '' }));
    Duplicates.groupSimilar(qs, i => items[i].src !== 'bank').forEach(gr => {
      const list = gr.idx.map(i => items[i]);
      const bankIds = new Set(list.filter(it => it.src === 'bank').map(it => it.id));
      const linked = new Set(list.filter(it => it.src === 'game' && it.q.bankId && bankIds.has(it.q.bankId)).map(it => it.key));
      if (list.length - linked.size < 2) return;
      const key = 'qx:' + list.map(it => it.key).sort().join(',');
      if (Duplicates.isIgnored(key)) return;
      out.push({ key, cross: true, exact: gr.exact, reason: gr.exact ? 'Isi sama persis' : `Mirip ${Math.round(gr.sim * 100)}%`, items: list, linked });
    });
    return out;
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
  /** Tanda kualitas dengan alasan spesifik; tanda ganda menuju kelompoknya di tab Soal ganda. */
  function flagHtml(it, f, linkDup) {
    if (f === 'key') return `<span class="qh-flag is-key">Kunci: ${esc(it.issues.key || 'bermasalah')}</span>`;
    if (f !== 'dup') return `<span class="qh-flag is-${f}">${esc(FLAGS[f])}</span>`;
    const g = it.dupGroups[0];
    const others = g ? g.items.filter(x => x !== it) : [];
    const where = [...new Set(others.map(x => SRC[x.src].label))].join(', ');
    const text = g ? `${g.exact ? 'Sama persis' : g.reason} dengan ${others.length} soal${where ? ' di ' + where : ''}` : FLAGS.dup;
    return linkDup && g ? `<button type="button" class="qh-flag is-dup" data-qh-dup="${esc(g.key)}" title="Lihat kelompok soal ganda">${esc(text)}</button>` : `<span class="qh-flag is-dup">${esc(text)}</span>`;
  }
  function cardHtml(it, ctx, selected, linkDup) {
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
          ${it.flags.length ? `<span class="qh-flags">${it.flags.map(f => flagHtml(it, f, linkDup)).join('')}</span>` : ''}</div>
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
        render: (rows, ctx) => `<div class="qh-list">${rows.map(it => cardHtml(it, ctx, st.sel.has(it.key), !!o.onDup)).join('')}</div>`,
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
          if (o.onDup) res.querySelectorAll('[data-qh-dup]').forEach(b => b.addEventListener('click', () => o.onDup(b.dataset.qhDup)));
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
  const page = { tab: 'semua', sel: new Set(), visible: null, focusDup: null };
  let cache = null;
  /** Buka tab tertentu saat halaman Pusat Soal dirender berikutnya (dipakai Cek Data Ganda). */
  function showTab(tab) { if (['semua', 'ganda', 'kualitas', 'mentee'].includes(tab)) page.tab = tab; }
  /** Jumlah kelompok soal ganda lintas sumber (untuk catatan di Cek Data Ganda). */
  const crossDupCount = (user) => collect(user).dupGroups.filter(g => g.cross).length;
  const needsFix = (it) => it.flags.some(f => f !== 'dup');

  function render(container, user) {
    cache = collect(user);
    const items = cache;
    const isAdmin = user.role === 'admin';
    const count = (src) => items.filter(it => it.src === src).length;
    const flagN = (f) => items.filter(it => it.flags.includes(f)).length;
    const dupGroups = items.dupGroups;
    const fixN = items.filter(needsFix).length;
    const unused = items.filter(it => it.usage[0] && it.usage[0].k === 'none').length;
    container.innerHTML = `
      <section class="card qh-head">
        <div class="qh-head-top"><div><h2>Pusat Soal</h2><p class="muted">${items.length.toLocaleString('id-ID')} soal dari ${Object.keys(SRC).filter(k => count(k)).length} sumber — cari, periksa kualitas, salin, dan pakai di mana pun.</p></div>
          <details class="qh-menu"><summary class="btn btn-primary btn-sm">+ Tambah soal</summary><div class="qh-menu-pop">
            <button type="button" data-qh-add="manual">✍️ Tulis manual</button><button type="button" data-qh-add="bulk">⚡ Buat massal</button>
            <button type="button" data-qh-add="excel">📊 Impor Excel/CSV</button><button type="button" data-qh-add="doc">📄 Impor PDF/Word (AI)</button></div></details></div>
        <div class="qh-stats">${Object.keys(SRC).filter(k => count(k) || k === 'bank').map(k => `<button type="button" class="qh-stat" data-qh-src="${k}"><span>${SRC[k].icon} ${esc(SRC[k].label)}</span><strong>${count(k).toLocaleString('id-ID')}</strong></button>`).join('')}
          <button type="button" class="qh-stat is-warn" data-qh-go="kualitas" title="Lihat soal yang perlu dirapikan beserta alasannya"><span>⚠️ Perlu dirapikan</span><strong>${fixN}</strong></button>
          <button type="button" class="qh-stat" data-qh-go="ganda" title="Lihat kelompok soal ganda"><span>🧬 Kelompok ganda</span><strong>${dupGroups.length}</strong></button>
          <button type="button" class="qh-stat" data-qh-unused><span>💤 Belum dipakai</span><strong>${unused}</strong></button></div>
      </section>
      <div class="tabs" role="tablist">${[['semua', '🧠 Semua soal'], ['ganda', `🧬 Soal ganda (${dupGroups.length})`], ['kualitas', `🩺 Perlu dirapikan (${fixN})`],
        ['mentee', `🙋 Dari Mentee${QuestionFeedback.pendingCount(user) ? ` (${QuestionFeedback.pendingCount(user)})` : ''}`]]
        .map(([k, l]) => `<button type="button" class="tab-btn ${page.tab === k ? 'active' : ''}" data-qh-tab="${k}" role="tab" aria-selected="${page.tab === k}">${l}</button>`).join('')}</div>
      <div class="card" id="qhBody"></div>`;
    const go = (tab) => { page.tab = tab; render(container, user); };
    container.querySelectorAll('[data-qh-tab]').forEach(b => b.addEventListener('click', () => go(b.dataset.qhTab)));
    container.querySelectorAll('[data-qh-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.qhGo)));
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
    const setFilter = (f, v) => {
      const sel = container.querySelector(`#qhBody .ds-filter[data-f="${f}"]`);
      if (sel) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    };
    const toTabAll = (f, v) => {
      if (page.tab !== 'semua') { page.tab = 'semua'; render(container, user); }
      setFilter(f, v);
    };
    container.querySelectorAll('[data-qh-src]').forEach(b => b.addEventListener('click', () => toTabAll('src', b.dataset.qhSrc)));
    container.querySelector('[data-qh-unused]').addEventListener('click', () => toTabAll('use', 'none'));
    if (page.tab === 'ganda') { paintDup(body, user, dupGroups, reload); if (global.Responsive) Responsive.apply(container); return; }
    if (page.tab === 'mentee') {
      QuestionFeedback.render(body, user, {
        onChange: () => { if (global.Dashboard && Dashboard.refreshBadges) Dashboard.refreshBadges(); },
        onEdit: (src, id, done) => editItem({ src: src === 'b' ? 'bank' : 'game', id, subject: ((src === 'b' ? DB.getQuestion(id) : null) || {}).subject }, user, done)
      });
      if (global.Responsive) Responsive.apply(container);
      return;
    }
    const qualityOnly = page.tab === 'kualitas';
    body.innerHTML = `${qualityOnly ? `<div class="qh-q-sum">
        <p class="qh-q-intro">${fixN ? `<strong>${fixN} soal</strong> perlu dirapikan. Pilih jenis masalah untuk menyaring daftar, buka <q>Edit</q> pada soalnya, atau centang beberapa soal lalu pakai <q>Atur materi</q> (juga untuk bagian Saintek/Soshum).` : 'Semua soal sudah lengkap.'}</p>
        <div class="qh-q-cards">${['key', 'exp', 'topic'].concat(flagN('part') ? ['part'] : []).map(f => `<button type="button" class="qh-qcard is-${f}" data-qh-qa="${f}" ${flagN(f) ? '' : 'disabled'}>
          <strong>${flagN(f)}</strong><span>${esc(FLAGS[f])}</span><small>${esc(FLAG_HELP[f])}</small></button>`).join('')}</div></div>` : ''}<div id="qhList"></div>`;
    body.querySelectorAll('[data-qh-qa]').forEach(b => b.addEventListener('click', () => {
      const on = b.classList.contains('is-on');
      body.querySelectorAll('[data-qh-qa]').forEach(x => x.classList.remove('is-on'));
      if (!on) b.classList.add('is-on');
      setFilter('qa', on ? '' : b.dataset.qhQa);
    }));
    mountList(body.querySelector('#qhList'), {
      state: page, stateKey: qualityOnly ? 'qhub-quality' : 'qhub-all',
      items: () => cache, accept: qualityOnly ? needsFix : null,
      empty: qualityOnly ? 'Semua soal sudah lengkap. 🎉' : 'Belum ada soal.',
      onDup: (key) => { page.tab = 'ganda'; page.focusDup = key; render(container, user); },
      bulkHtml: (n) => n ? `<details class="qh-menu"><summary class="btn btn-secondary btn-sm">Salin ke…</summary><div class="qh-menu-pop">
          <button type="button" data-qh-b="to-bank">🗂️ Bank Soal</button><button type="button" data-qh-b="to-game">🎮 Soal Game Battle</button>
          ${isAdmin ? '<button type="button" data-qh-b="to-security">🔐 Soal Verifikasi Login</button>' : ''}</div></details>
        ${global.Topics ? '<button type="button" class="btn btn-secondary btn-sm" data-qh-b="topic">🏷️ Atur materi</button>' : ''}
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
        } else if (k === 'topic') {
          openTopicDialog(picked, user, () => { page.sel.clear(); reload(); });
        } else if (k === 'export') {
          BankTools.exportQuestions(picked.map(it => Object.assign(cleanQ(it.q), { id: it.id, subject: it.subject })), 'xlsx');
        } else if (k === 'delete') {
          const del = picked.filter(it => it.editable && ['bank', 'game', 'security'].includes(it.src));
          if (!del.length) { UI.toast('Soal terpilih tidak dapat dihapus dari sini (kuis Course/Grup dikelola di halamannya, atau soal milik tutor lain).', 'info'); return; }
          const used = del.filter(it => it.usage.some(u => ['cbt', 'tryout', 'tugas'].includes(u.k))).length;
          const skipped = picked.length > del.length ? ` ${picked.length - del.length} soal lain dilewati.` : '';
          // Soal verifikasi login hanya milik admin, sehingga tidak pernah lewat permintaan hapus.
          const security = del.filter(it => it.src === 'security' && user.role === 'admin');
          const rest = del.filter(it => it.src === 'bank' || it.src === 'game').map(it => ({ kind: it.src === 'bank' ? 'question' : 'game', id: it.id }));
          if (user.role === 'admin') {
            if (!UI.confirmDialog(`Hapus ${del.length} soal?${used ? ` ${used} di antaranya dipakai CBT/tugas dan akan dilepas dari sana.` : ''}${skipped} Tindakan ini tidak dapat dibatalkan.`)) return;
            security.forEach(it => DB.deleteSecurityQuestion(it.id));
            DeleteRequests.removeMany(user, rest);
            UI.toast(`${del.length} soal dihapus.`, 'success');
            page.sel.clear(); reload();
          } else {
            if (skipped) UI.toast(skipped.trim(), 'info');
            DeleteRequests.removeMany(user, rest, { done: () => { page.sel.clear(); reload(); } });
          }
        }
      }
    });
    if (global.Responsive) Responsive.apply(container);
  }

  /** Atur Materi & Sub Materi beberapa soal Bank Soal / Soal Game sekaligus (satu subtest). */
  function openTopicDialog(picked, user, done) {
    const list = picked.filter(it => it.editable && (it.src === 'bank' || it.src === 'game'));
    if (!list.length) { UI.toast('Materi hanya dapat diatur untuk soal Bank Soal atau Soal Game yang boleh Anda sunting.', 'info'); return; }
    const subs = [...new Set(list.map(it => it.q.subject).filter(Boolean))];
    if (subs.length !== 1) { UI.toast('Pilih soal dari satu subtest yang sama untuk mengatur materinya sekaligus.', 'info'); return; }
    const skipped = picked.length - list.length;
    Editor.openSubDialog('Atur Materi', `
      <p class="muted small" style="margin-top:0;">${list.length} soal ${esc((DB.subtestByName(subs[0]) || {}).short || subs[0])}${skipped ? ` • ${skipped} soal lain dilewati (bukan Bank Soal/Soal Game atau milik tutor lain)` : ''}.</p>
      <div id="qhTpBox">${Topics.pickerHtml('qhTp', { hint: 'Materi baru dapat ditambahkan langsung dari daftar pilihan.' })}</div>
      ${DB.subtestParts(subs[0]).length ? `<div class="form-group"><label for="qhPart">Bagian</label>
        <select id="qhPart"><option value="">— biarkan —</option>${DB.subtestParts(subs[0]).map(pt => `<option value="${esc(pt.key)}">${esc(pt.label)}</option>`).join('')}</select>
        <div class="muted small">Literasi Ilmu Pengetahuan: tandai Saintek atau Soshum agar nilainya terpisah.</div></div>` : ''}
      <div class="flex-gap mt-2" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" data-cancel>Batal</button>
        <button type="button" class="btn btn-primary" data-ok>Simpan materi</button>
      </div>`, (back, close) => {
      const pick = Topics.bindPicker(back.querySelector('#qhTpBox'), { user, subtest: subs[0], value: {} });
      back.querySelector('[data-cancel]').addEventListener('click', close);
      back.querySelector('[data-ok]').addEventListener('click', () => {
        const v = pick.get();
        const partSel = back.querySelector('#qhPart');
        const part = partSel ? partSel.value : '';
        if (!v.topicId && !part) { UI.toast('Pilih materi atau bagian terlebih dahulu.', 'error'); return; }
        const ref = Object.assign(v.topicId ? Topics.sanitizeRef(subs[0], v.topicId, v.subtopicId) : {}, part ? { part } : {});
        list.forEach(it => {
          if (it.src === 'bank') DB.updateQuestion(it.id, ref);
          else { const cur = Games.getGameQuestions().find(x => x.id === it.id); if (cur) Games.upsertQuestion(Object.assign({}, cur, ref, { updatedAt: Date.now() })); }
        });
        close();
        UI.toast(`${part && !v.topicId ? 'Bagian' : 'Materi'} ${list.length} soal diperbarui.`, 'success');
        done();
      });
    });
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

  /** Tab Soal ganda: kelompok di dalam Bank Soal (sama dengan Cek Data Ganda) dan lintas sumber. */
  function paintDup(body, user, groups, reload) {
    const intro = `<div class="qh-dup-intro">
      <p><strong>Soal ganda</strong> = soal yang isinya sama persis atau ≥ 90% mirip, sehingga mentee bisa mendapat soal yang sama dua kali dan statistik jawabannya terpecah.</p>
      <ul><li><strong>Di dalam Bank Soal</strong>: kelompok yang sama dengan halaman Cek Data Ganda (subtest & teks bacaan sama).</li>
        <li><strong>Lintas sumber</strong>: soal Bank Soal yang juga ada di Soal Game, Soal Verifikasi Login, atau kuis Course/Grup. Halaman Cek Data Ganda hanya memeriksa Bank Soal, jadi kelompok ini hanya tampil di sini.</li></ul>
      <p class="muted small">Salinan Soal Game yang dibuat dari Bank Soal (tertaut) tidak dihitung ganda. Bila salinan memang disengaja, tekan <q>Bukan ganda</q>: kelompok disembunyikan di sini dan di Cek Data Ganda.</p></div>`;
    if (!groups.length) { body.innerHTML = intro + '<div class="empty"><div class="empty-icon">🧬</div>Tidak ada soal ganda. Setiap soal unik di semua sumber.</div>'; return; }
    const isAdmin = user.role === 'admin';
    const section = (list, title, hint) => (list.length ? `<h3 class="qh-dup-sec">${esc(title)} <span class="badge badge-gray">${list.length}</span></h3><p class="muted small qh-dup-hint">${esc(hint)}</p>
      <div class="qh-dups">${list.slice(0, 60).map(g => groupHtml(g)).join('')}</div>${list.length > 60 ? `<p class="muted small">Menampilkan 60 dari ${list.length} kelompok.</p>` : ''}` : '');
    const groupHtml = (g) => {
      const canMerge = !g.cross && (isAdmin || g.items.every(it => it.q.authorId === user.id));
      const keep = g.items.slice().sort((a, b) => a.createdAt - b.createdAt)[0];
      return `<section class="qh-dup ${page.focusDup === g.key ? 'is-focus' : ''}" data-dup-key="${esc(g.key)}">
        <div class="qh-dup-h"><strong>${esc(g.items[0].text.slice(0, 160))}${g.items[0].text.length > 160 ? '…' : ''}</strong>
          <span class="qh-dup-badges"><span class="badge badge-warning">${esc(g.reason)}</span><span class="badge badge-gray">${g.items.length} soal</span></span></div>
        <ul>${g.items.map(it => `<li>
          ${canMerge ? `<label class="qh-dup-keep"><input type="radio" name="keep_${esc(g.key)}" value="${esc(it.id)}" ${it === keep ? 'checked' : ''} aria-label="Pertahankan soal ini" /></label>` : ''}
          <span class="qh-src is-${it.src}">${SRC[it.src].icon} ${esc(it.where)}</span>
          ${g.linked.has(it.key) ? '<span class="badge badge-gray" title="Disalin dari soal Bank Soal di kelompok ini">salinan tertaut</span>' : ''}
          <span class="qh-uses">${it.usage.map(u => `<span class="qh-use is-${u.k}">${USE[u.k].icon} ${esc(USE[u.k].label)}</span>`).join('')}</span>
          <span class="muted small qh-dup-at">${it.createdAt ? esc(UI.fmtDateTime(it.createdAt)) : ''}</span>
          <span class="qh-dup-acts"><button type="button" class="btn btn-sm btn-secondary" data-dup-view="${esc(it.key)}">Lihat</button>
          ${it.editable && ['bank', 'game'].includes(it.src) ? (DeleteRequests.mark(user, it.src === 'bank' ? 'question' : 'game', it.id)
            || `<button type="button" class="btn btn-sm btn-ghost" data-dup-del="${esc(g.key)}|${esc(it.key)}">${DeleteRequests.verb(user)} salinan ini</button>`) : ''}</span></li>`).join('')}</ul>
        <div class="qh-dup-foot">${canMerge ? '<button type="button" class="btn btn-sm btn-primary" data-dup-merge>Gabungkan ke yang dipilih</button><span class="muted small">Ujian yang memakai soal lain dialihkan ke soal yang dipilih, lalu soal lain dihapus.</span>' : ''}
          <button type="button" class="btn btn-sm btn-ghost" data-dup-ignore>Bukan ganda</button></div>
      </section>`;
    };
    body.innerHTML = intro + section(groups.filter(g => !g.cross), 'Di dalam Bank Soal', 'Sama dengan halaman Cek Data Ganda.')
      + section(groups.filter(g => g.cross), 'Lintas sumber', 'Soal yang sama di lebih dari satu sumber soal.');
    const byKey = new Map(groups.map(g => [g.key, g]));
    const itemOf = (gk, ik) => ((byKey.get(gk) || {}).items || []).find(x => x.key === ik);
    body.querySelectorAll('[data-dup-view]').forEach(b => b.addEventListener('click', () => {
      const it = cache.find(x => x.key === b.dataset.dupView);
      if (it) UI.modal.open('Pratinjau Soal', previewHtml(it));
    }));
    body.querySelectorAll('[data-dup-del]').forEach(b => b.addEventListener('click', () => {
      const [gk, ik] = b.dataset.dupDel.split('|');
      const it = itemOf(gk, ik);
      if (!it) return;
      const used = it.usage.some(u => ['cbt', 'tryout', 'tugas'].includes(u.k));
      DeleteRequests.remove(user, it.src === 'bank' ? 'question' : 'game', it.id, {
        confirm: used ? 'Salinan ini dipakai CBT/tugas dan akan dilepas dari sana. Tetap hapus?' : 'Hapus salinan soal ini? Tindakan ini tidak dapat dibatalkan.',
        done: () => { if (user.role === 'admin') UI.toast('Salinan dihapus.', 'success'); reload(); }
      });
    }));
    body.querySelectorAll('[data-dup-ignore]').forEach(b => b.addEventListener('click', () => {
      const g = byKey.get(b.closest('[data-dup-key]').dataset.dupKey);
      if (!g) return;
      Duplicates.ignore(user, g.key);
      UI.toast('Kelompok ditandai bukan ganda.', 'info'); reload();
    }));
    body.querySelectorAll('[data-dup-merge]').forEach(b => b.addEventListener('click', () => {
      const box = b.closest('[data-dup-key]');
      const g = byKey.get(box.dataset.dupKey);
      const keep = (box.querySelector('input[type="radio"]:checked') || {}).value;
      if (!g || !keep) return;
      const others = g.items.map(it => it.id).filter(id => id !== keep);
      if (user.role !== 'admin') {
        DeleteRequests.removeMany(user, others.map(id => ({ kind: 'question', id, mergeInto: keep })), { done: reload });
        return;
      }
      if (!UI.confirmDialog(`Gabungkan ${others.length} soal ke soal yang dipilih? Soal lain dihapus setelah rujukan ujiannya dipindahkan.`)) return;
      Duplicates.mergeQuestions(keep, others);
      UI.toast('Soal digabungkan.', 'success'); reload();
    }));
    if (page.focusDup) {
      const el = body.querySelector(`[data-dup-key="${CSS.escape(page.focusDup)}"]`);
      page.focusDup = null;
      if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);
    }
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

  global.QHub = { render, pick, collect, copyTo, cleanQ, previewHtml, showTab, crossDupCount, keyProblem, USE, TARGET };
})(window);
