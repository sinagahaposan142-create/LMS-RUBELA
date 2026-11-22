/* =====================================================================
 * js/passage-studio.js — Bank Soal → Teks Bacaan (halaman penuh)
 * ---------------------------------------------------------------------
 * Alur "teks dulu, soal kemudian": tulis/tempel teks bacaan (bacaan, tabel,
 * grafik), simpan, lalu tambahkan soal-soalnya tepat di bawah teks.
 * Urutan soal di sini = urutan "Teks ini untuk soal nomor 1–3" di ujian.
 *
 *  - Daftar teks (cari, saring subtest) di panel samping.
 *  - Soal ditambah lewat editor soal Bank Soal yang sama (semua 9 format),
 *    otomatis tertaut ke teks; bisa juga menautkan soal yang sudah ada.
 *  - Naik/turun urutan soal, lepas dari teks, hapus, pratinjau tampilan ujian.
 *  - Admin: pakai teks sebagai tantangan Reading Text streak (DB.setReadingPassage).
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const plain = (h, n) => RichText.plain(h || '', n || 400);
  const TYPE_SHORT = { 'Pilihan Ganda': 'PG', 'Pilihan Lebih dari Satu': 'PG kompleks', 'Benar/Salah': 'B/S', 'Isian Singkat': 'Isian',
    'Benar/Salah Majemuk': 'B/S majemuk', 'Majemuk Kompleks': 'Matriks', Menjodohkan: 'Jodohkan', Urutan: 'Urutan', Esai: 'Esai' };
  const UP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
  const DOWN = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  let ws = null;
  const st = { id: null, q: '', sub: '', dirty: false, draft: null, user: null, onClose: null };

  function open(user, opts) {
    const o = opts || {};
    if (!user || !['admin', 'guru'].includes(user.role)) { UI.toast('Teks bacaan dikelola admin dan tutor.', 'error'); return; }
    Object.assign(st, { user, onClose: o.onClose || null, dirty: false, draft: null, q: '', sub: o.subtest || '' });
    const list = sortedList();
    st.id = o.passageId && DB.getPassage(o.passageId) ? o.passageId : (list[0] ? list[0].id : null);
    if (!st.id) newDraft(o.subtest);
    ws = ContentEditor.openWorkspace('Teks Bacaan', 'Buat teksnya dulu, lalu tambahkan soal-soalnya tepat di bawah teks',
      '<button type="button" class="btn btn-primary" id="psNew">+ Teks Baru</button>');
    ws.classList.add('ps-ws');
    ws.querySelector('#ceBack').textContent = '← Tutup';
    ws.querySelector('#ceBack').addEventListener('click', () => {
      if (st.dirty && !UI.confirmDialog('Perubahan teks belum disimpan. Tutup tanpa menyimpan?')) return;
      close();
    });
    ws.querySelector('#psNew').addEventListener('click', () => {
      if (st.dirty && !UI.confirmDialog('Perubahan teks belum disimpan. Buat teks baru tanpa menyimpan?')) return;
      newDraft(currentSubject());
      paint();
    });
    paint();
  }
  function close() {
    ContentEditor.closeWorkspace();
    ws = null;
    const cb = st.onClose;
    st.onClose = null;
    if (typeof cb === 'function') cb();
  }
  const sortedList = () => DB.getPassages().slice().sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  const currentSubject = () => (st.draft ? st.draft.subject : ((DB.getPassage(st.id) || {}).subject)) || st.sub || DB.SUBTEST_NAMES[0];
  function newDraft(subject) {
    st.id = null; st.dirty = false;
    st.draft = { title: '', subject: subject && DB.SUBTEST_NAMES.includes(subject) ? subject : (DB.SUBTEST_NAMES.find(n => /Literasi/.test(n)) || DB.SUBTEST_NAMES[0]), html: '' };
  }
  const canDelete = (p) => st.user.role === 'admin' || p.authorId === st.user.id;

  function paint() {
    if (!ws) return;
    paintSide();
    paintMain();
  }

  /* ---------------- panel samping: daftar teks ---------------- */
  function paintSide() {
    const side = ws.querySelector('#ceSide');
    const reading = new Set(DB.readingPassageIds());
    const f = st.q.trim().toLowerCase();
    const list = sortedList().filter(p => (!st.sub || p.subject === st.sub)
      && (!f || (Passages.titleOf(p) + ' ' + plain(p.html, 600)).toLowerCase().includes(f)));
    const subs = [...new Set(DB.getPassages().map(p => p.subject).filter(Boolean))];
    side.innerHTML = `
      <div class="ce-side-head"><h3>Daftar Teks (${DB.getPassages().length})</h3><p class="muted small">Klik teks untuk menyunting teks & soalnya</p></div>
      <div class="ps-filter">
        <input type="search" class="input" id="psSearch" placeholder="Cari judul atau isi…" value="${esc(st.q)}" aria-label="Cari teks bacaan" />
        <select class="input" id="psSub" aria-label="Saring subtest"><option value="">Semua subtest</option>${subs.map(n => `<option value="${esc(n)}" ${st.sub === n ? 'selected' : ''}>${esc((DB.subtestByName(n) || {}).short || n)}</option>`).join('')}</select>
      </div>
      <ul class="ps-list">${list.map(p => {
        const n = DB.questionsOfPassage(p.id).length;
        const s = DB.subtestByName(p.subject);
        return `<li><button type="button" class="ps-item ${p.id === st.id ? 'is-on' : ''}" data-ps="${esc(p.id)}">
          <strong>${esc(Passages.titleOf(p))}</strong>
          <span class="ps-item-meta">${s ? `${s.icon} ${esc(s.short)}` : esc(p.subject || '—')} • ${n ? `soal 1–${n}` : 'belum ada soal'}${reading.has(p.id) ? ' • <em>Reading Text</em>' : ''}</span>
          <span class="ps-item-ex">${esc(plain(p.html, 90))}</span></button></li>`;
      }).join('') || '<li class="muted small ps-empty">Tidak ada teks yang cocok.</li>'}</ul>`;
    const search = side.querySelector('#psSearch');
    search.addEventListener('input', () => { st.q = search.value; const pos = search.selectionStart; paintSide(); const s2 = ws.querySelector('#psSearch'); s2.focus(); s2.setSelectionRange(pos, pos); });
    side.querySelector('#psSub').addEventListener('change', (e) => { st.sub = e.target.value; paintSide(); });
    side.querySelectorAll('[data-ps]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.ps === st.id) return;
      if (st.dirty && !UI.confirmDialog('Perubahan teks belum disimpan. Pindah tanpa menyimpan?')) return;
      st.id = b.dataset.ps; st.draft = null; st.dirty = false;
      paint();
      ws.querySelector('#ceMain').scrollTop = 0;
    }));
  }

  /* ---------------- panel utama: teks + soal ---------------- */
  function paintMain() {
    const main = ws.querySelector('#ceMain');
    const p = st.id ? DB.getPassage(st.id) : null;
    if (!st.draft) st.draft = { title: p ? p.title || '' : '', subject: p ? p.subject || '' : currentSubject(), html: p ? p.html || '' : '' };
    const d = st.draft;
    const qs = p ? DB.passageQuestions(p.id) : [];
    const reading = p ? DB.readingPassageIds().includes(p.id) : false;
    const eligible = p ? DB.readingQuestions(p.id).length : 0;
    main.innerHTML = `
      <div class="form ce-form">
        <section class="ce-card">
          <div class="flex-between ps-head"><h3 class="ce-h">1. Teks bacaan ${p ? '' : '<span class="badge badge-info">baru</span>'}</h3>
            <span class="ps-save-state ${st.dirty ? 'is-dirty' : ''}" id="psState">${st.dirty ? 'Belum disimpan' : (p ? '✓ Tersimpan' : '')}</span></div>
          <div class="form-row">
            <div class="form-group"><label for="psTitle">Judul teks</label>
              <input id="psTitle" maxlength="120" value="${esc(d.title)}" placeholder="mis. Teks 1 — Perubahan Iklim di Pesisir" /></div>
            <div class="form-group"><label for="psSubject">Subtest</label>
              <select id="psSubject">${DB.SUBTESTS.map(s => `<option value="${esc(s.name)}" ${d.subject === s.name ? 'selected' : ''}>${s.icon} ${esc(s.short)}</option>`).join('')}</select></div>
          </div>
          <div class="form-group"><label>Isi teks</label>${Editor.toolbarHtml('psText')}
            <div class="qe-editor ce-editor-tall" id="psText" contenteditable="true" spellcheck="false" data-ph="Tempel atau tulis bacaan, tabel, grafik (gambar), atau puisi di sini…">${d.html}</div>
            <p class="muted small mt-1">${p && qs.length > 1 ? `Dipakai ${qs.length} soal — perubahan berlaku untuk semuanya.` : 'Teks tampil sekali di atas soal-soalnya, seperti "Teks ini untuk soal nomor 1–3".'}</p></div>
          <div class="flex-gap ps-acts">
            <button type="button" class="btn btn-primary" id="psSave">${p ? '💾 Simpan teks' : '💾 Simpan & lanjut ke soal'}</button>
            ${p && canDelete(p) ? (DeleteRequests.mark(st.user, 'passage', p.id) || `<button type="button" class="btn btn-ghost pf-danger" id="psDel">${DeleteRequests.verb(st.user)} teks</button>`) : ''}
          </div>
        </section>

        <section class="ce-card ${p ? '' : 'is-locked'}">
          <div class="flex-between ps-head"><h3 class="ce-h">2. Soal untuk teks ini ${qs.length ? `<span class="muted small">(soal 1–${qs.length})</span>` : ''}</h3>
            <div class="flex-gap">
              <button type="button" class="btn btn-secondary btn-sm" id="psLink" ${p ? '' : 'disabled'}>🔗 Tautkan soal yang ada</button>
              <button type="button" class="btn btn-secondary btn-sm" id="psPrev" ${qs.length ? '' : 'disabled'}>👁️ Pratinjau ujian</button>
              <button type="button" class="btn btn-primary btn-sm" id="psAddQ" ${p ? '' : 'disabled'}>+ Tambah soal</button>
            </div></div>
          ${!p ? '<p class="muted small">Simpan teks terlebih dahulu, lalu tambahkan soal-soalnya di sini.</p>'
            : qs.length ? `<ol class="ps-qs">${qs.map((q, i) => qRowHtml(q, i, qs.length)).join('')}</ol>`
              : '<div class="empty ps-noq"><div class="empty-icon">📝</div>Belum ada soal. Tekan <strong>+ Tambah soal</strong>; soal otomatis tertaut ke teks ini.</div>'}
        </section>

        ${p && st.user.role === 'admin' ? `<section class="ce-card ps-reading">
          <label class="switch"><input type="checkbox" id="psReading" ${reading ? 'checked' : ''} ${!eligible && !reading ? 'disabled' : ''} />
            <span><strong>Pakai untuk tantangan Reading Text streak</strong></span></label>
          <p class="muted small">${eligible ? `${eligible} soal dapat dinilai otomatis dan akan tampil di Arena Belajar mentee.` : 'Tambahkan minimal satu soal selain Esai agar teks ini dapat dipakai.'}</p>
        </section>` : ''}
      </div>`;

    const markDirty = () => {
      st.dirty = true;
      const s = main.querySelector('#psState');
      if (s) { s.textContent = 'Belum disimpan'; s.classList.add('is-dirty'); }
    };
    main.querySelector('#psTitle').addEventListener('input', (e) => { d.title = e.target.value; markDirty(); });
    main.querySelector('#psSubject').addEventListener('change', (e) => { d.subject = e.target.value; markDirty(); });
    Editor.attach(main, { onInput: (el) => { if (el.id === 'psText') { d.html = el.innerHTML; markDirty(); } } });
    main.querySelector('#psSave').addEventListener('click', save);
    const del = main.querySelector('#psDel');
    if (del) del.addEventListener('click', () => removePassage(p));
    main.querySelector('#psAddQ').addEventListener('click', () => addQuestion());
    main.querySelector('#psLink').addEventListener('click', () => openLinkPicker(p));
    main.querySelector('#psPrev').addEventListener('click', () => preview(p));
    const rd = main.querySelector('#psReading');
    if (rd) rd.addEventListener('change', () => {
      try { DB.setReadingPassage(p.id, rd.checked, st.user); UI.toast(rd.checked ? 'Teks dipakai untuk Reading Text.' : 'Teks dilepas dari Reading Text.'); paintSide(); }
      catch (e) { rd.checked = !rd.checked; UI.toast(e.message, 'error'); }
    });
    main.querySelectorAll('[data-qact]').forEach(b => b.addEventListener('click', () => questionAction(b.dataset.qact, b.dataset.qid)));
  }

  function qRowHtml(q, i, n) {
    const f = q.questionType || 'Pilihan Ganda';
    return `<li class="ps-q">
      <span class="ps-qn">${i + 1}</span>
      <div class="ps-q-main"><div class="ps-q-text">${esc(plain(q.text, 180) || '(soal tanpa teks)')}</div>
        <div class="qc-tags"><span class="qc-chip type">${esc(TYPE_SHORT[f] || f)}</span><span class="qc-chip d-${esc(q.difficulty || 'sedang')}">${esc((q.difficulty || 'sedang').toUpperCase())}</span>
          ${f === 'Esai' ? '<span class="qc-chip">dinilai manual</span>' : ''}${DeleteRequests.mark(st.user, 'question', q.id)}</div></div>
      <div class="ps-q-acts">
        <button type="button" class="btn btn-sm btn-secondary" data-qact="up" data-qid="${esc(q.id)}" ${i === 0 ? 'disabled' : ''} aria-label="Naikkan soal ${i + 1}" title="Naikkan">${UP}</button>
        <button type="button" class="btn btn-sm btn-secondary" data-qact="down" data-qid="${esc(q.id)}" ${i === n - 1 ? 'disabled' : ''} aria-label="Turunkan soal ${i + 1}" title="Turunkan">${DOWN}</button>
        <button type="button" class="btn btn-sm btn-secondary" data-qact="edit" data-qid="${esc(q.id)}">Edit</button>
        ${UI.actionMenu([
          { label: 'Lepas dari teks ini', icon: '⛓️', attrs: `data-qact="unlink" data-qid="${esc(q.id)}"` },
          DeleteRequests.pending('question', q.id) ? null : { label: `${DeleteRequests.verb(st.user)} soal`, icon: '🗑️', danger: true, attrs: `data-qact="delete" data-qid="${esc(q.id)}"` }
        ], 'Aksi lain')}
      </div></li>`;
  }

  /* ---------------- aksi ---------------- */
  function save() {
    const d = st.draft;
    const title = String(d.title || '').replace(/[<>]/g, '').trim().slice(0, 120);
    const html = RichText.sanitize(d.html || '');
    if (!plain(html, 30).trim() && !/<img|<table/i.test(html)) { UI.toast('Isi teks bacaan masih kosong.', 'error'); return; }
    if (!title) { UI.toast('Beri judul teks agar mudah dicari, mis. "Teks 1 — Perubahan Iklim".', 'error'); ws.querySelector('#psTitle').focus(); return; }
    if (st.id) {
      DB.updatePassage(st.id, { title, html, subject: d.subject });
      UI.toast('Teks disimpan.', 'success');
    } else {
      const twin = DB.findPassage({ html, subject: d.subject });
      if (twin && !UI.confirmDialog(`Teks dengan isi yang sama sudah ada ("${Passages.titleOf(twin)}"). Buka teks itu saja?`)) return;
      const p = twin || DB.addPassage({ title, html, subject: d.subject, authorId: st.user.id });
      st.id = p.id;
      UI.toast(twin ? 'Membuka teks yang sudah ada.' : 'Teks dibuat. Sekarang tambahkan soal-soalnya.', 'success');
    }
    st.draft = null; st.dirty = false;
    paint();
  }
  function removePassage(p) {
    const n = DB.questionsOfPassage(p.id).length;
    DeleteRequests.remove(st.user, 'passage', p.id, {
      confirm: n ? `Hapus teks "${Passages.titleOf(p)}"? ${n} soalnya tetap ada di Bank Soal tetapi tanpa teks bacaan.` : `Hapus teks "${Passages.titleOf(p)}"?`,
      done: () => {
        if (st.user.role !== 'admin') { paint(); return; }
        UI.toast('Teks dihapus.');
        const next = sortedList()[0];
        st.id = next ? next.id : null; st.draft = null; st.dirty = false;
        if (!st.id) newDraft(p.subject);
        paint();
      }
    });
  }
  function afterEditor() {
    if (!ws) return;
    document.body.style.overflow = 'hidden';            // editor soal melepas kunci gulir saat ditutup
    paint();
  }
  function addQuestion() {
    if (st.dirty && !UI.confirmDialog('Perubahan teks belum disimpan dan akan dibuang. Lanjut menambah soal?')) return;
    const p = DB.getPassage(st.id);
    if (!p) return;
    st.draft = null; st.dirty = false;
    CbtAdmin.openQuestionForm(st.user, null, (saved) => {
      afterEditor();
      if (saved) UI.toast('Soal ditambahkan ke teks ini.', 'success', { label: '+ Soal berikutnya', onClick: () => addQuestion() });
    }, { subtest: p.subject, passageId: p.id });
  }
  function questionAction(act, qid) {
    const q = DB.getQuestion(qid);
    if (!q) return;
    if (act === 'up' || act === 'down') { DB.movePassageQuestion(qid, act === 'up' ? -1 : 1); paintMain(); return; }
    if (act === 'edit') { CbtAdmin.openQuestionForm(st.user, qid, () => afterEditor(), { subtest: q.subject }); return; }
    if (act === 'unlink') {
      if (!UI.confirmDialog('Lepas soal ini dari teks? Soal tetap ada di Bank Soal sebagai soal berdiri sendiri.')) return;
      DB.updateQuestion(qid, { passageId: null, passageOrder: null });
      paint();
      return;
    }
    if (act === 'delete') {
      const canDel = st.user.role === 'admin' || q.authorId === st.user.id;
      if (!canDel) { UI.toast('Hanya pembuat soal atau admin yang dapat menghapusnya.', 'error'); return; }
      DeleteRequests.remove(st.user, 'question', qid, {
        confirm: 'Hapus soal ini dari Bank Soal? Soal juga dilepas dari ujian yang memakainya.',
        done: () => { if (st.user.role === 'admin') UI.toast('Soal dihapus.'); paint(); }
      });
    }
  }
  /** Tautkan soal Bank Soal (subtest sama, belum punya teks) ke teks ini. */
  function openLinkPicker(p) {
    if (!p) return;
    const cand = DB.getQuestions().filter(q => !q.passageId && q.subject === p.subject)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    UI.modal.open('Tautkan Soal yang Ada', `
      <p class="muted small" style="margin-top:0;">Soal ${esc((DB.subtestByName(p.subject) || {}).short || p.subject)} yang belum memakai teks bacaan. Soal yang dipilih ditambahkan di akhir urutan.</p>
      <input type="search" class="input" id="pslQ" placeholder="Cari isi soal…" aria-label="Cari soal" />
      <div class="ps-link-list" id="pslList"></div>
      <div class="pf-actions"><span class="muted small" id="pslN">0 dipilih</span><div class="pf-actions-r">
        <button type="button" class="btn btn-secondary" id="pslCancel">Batal</button>
        <button type="button" class="btn btn-primary" id="pslOk">Tautkan</button></div></div>`);
    const chosen = new Set();
    const list = document.getElementById('pslList');
    const paintList = (f) => {
      const t = String(f || '').toLowerCase();
      const rows = cand.filter(q => !t || plain(q.text, 400).toLowerCase().includes(t)).slice(0, 150);
      list.innerHTML = rows.length ? rows.map(q => `<label class="ps-link-row"><input type="checkbox" value="${esc(q.id)}" ${chosen.has(q.id) ? 'checked' : ''} />
        <span>${esc(plain(q.text, 160))}<small>${esc(TYPE_SHORT[q.questionType || 'Pilihan Ganda'] || q.questionType)} • ${esc(q.difficulty || 'sedang')}</small></span></label>`).join('')
        : '<div class="empty"><div class="empty-icon">🔎</div>Tidak ada soal yang dapat ditautkan.</div>';
    };
    paintList('');
    document.getElementById('pslQ').addEventListener('input', (e) => paintList(e.target.value));
    list.addEventListener('change', (e) => {
      if (e.target.type !== 'checkbox') return;
      if (e.target.checked) chosen.add(e.target.value); else chosen.delete(e.target.value);
      document.getElementById('pslN').textContent = `${chosen.size} dipilih`;
    });
    document.getElementById('pslCancel').addEventListener('click', () => UI.modal.close());
    document.getElementById('pslOk').addEventListener('click', () => {
      if (!chosen.size) { UI.toast('Pilih minimal satu soal.', 'error'); return; }
      let order = DB.nextPassageOrder(p.id);
      [...chosen].forEach(id => DB.updateQuestion(id, { passageId: p.id, passageOrder: order++ }));
      UI.modal.close();
      UI.toast(`${chosen.size} soal ditautkan ke teks ini.`, 'success');
      paint();
    });
  }
  /** Tampilan seperti di ujian: teks di samping kelompok soalnya. */
  function preview(p) {
    if (!p) return;
    const qs = DB.passageQuestions(p.id);
    UI.modal.open('Pratinjau Tampilan Ujian', `<div class="ps-preview">${Passages.layoutHtml(qs, (q, i) => `<div class="question-card ps-pv-q">
        <div class="ps-pv-n">Soal ${i + 1}</div><div class="rt-content">${RichText.render(q.text || '')}</div>
        ${(q.options || []).length && /Pilihan|Benar\/Salah$/.test(q.questionType || 'Pilihan Ganda') ? `<ol class="ps-pv-opts" type="A">${q.options.map(o => `<li class="rt-content">${RichText.render(o)}</li>`).join('')}</ol>` : ''}
      </div>`)}</div>`, { fullscreenToggle: true, fullKey: 'psg-preview' });
    Passages.bindLayout(document.querySelector('#modalBody .ps-preview'));
  }

  global.PassageStudio = { open, close };
})(window);
