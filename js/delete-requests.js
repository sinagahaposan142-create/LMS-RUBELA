/* =====================================================================
 * js/delete-requests.js — Persetujuan hapus
 * ---------------------------------------------------------------------
 * Tutor tidak menghapus soal, teks bacaan, tugas, ujian, atau kelas secara
 * langsung: ia mengajukan permintaan (dengan alasan), datanya tetap utuh
 * sampai admin menyetujui. Admin menghapus langsung. Server menolak
 * penghapusan oleh selain admin (api/_lib/rules.js).
 *
 * Data: lms_delete_requests { id, kind, targetId, mergeInto?, label, context,
 *   reason, requestedBy, requestedByName, status: pending|approved|rejected|cancelled,
 *   decidedBy, decidedAt, note, createdAt }
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const plain = (h, n) => {
    const t = global.RichText ? RichText.plain(h, n || 140) : String(h || '').replace(/<[^>]*>/g, ' ');
    return t.replace(/\s+/g, ' ').trim().slice(0, n || 140);
  };
  const userName = (id) => { const u = id && DB.getUser(id); return u ? u.name : 'Pengguna'; };
  const subjectShort = (name) => { const s = DB.subtestByName(name); return s ? s.short : (name || ''); };
  const courseTitle = (id) => { const c = id && DB.getCourse(id); return c ? DB.courseTitle(c) : ''; };
  const gameQuestion = (id) => (global.Games ? Games.getGameQuestions().find(q => q.id === id) : null) || null;
  const usedInCbt = (qid) => DB.getCbts().filter(c => DB.cbtQuestionIds(c).includes(qid)).length;

  /* Jenis data yang hanya boleh dihapus dengan persetujuan admin. */
  const KINDS = {
    question: {
      label: 'Soal Bank Soal', one: 'soal', get: (id) => DB.getQuestion(id),
      describe: (q) => ({ title: plain(q.text) || 'Soal tanpa teks', meta: [subjectShort(q.subject), q.questionType, q.authorId ? 'dibuat ' + userName(q.authorId) : '', usedInCbt(q.id) ? `dipakai ${usedInCbt(q.id)} ujian` : ''] }),
      run: (id, req) => {
        if (req && req.mergeInto) return Duplicates.mergeQuestions(req.mergeInto, [id]);
        DB.deleteQuestion(id);
      }
    },
    game: {
      label: 'Soal Game', one: 'soal game', get: gameQuestion,
      describe: (q) => ({ title: plain(q.text || q.question) || 'Konten game', meta: [subjectShort(q.subject), q.authorId ? 'dibuat ' + userName(q.authorId) : ''] }),
      run: (id) => Games.removeQuestion(id)
    },
    passage: {
      label: 'Teks Bacaan', one: 'teks bacaan', get: (id) => DB.getPassage(id),
      describe: (p) => ({ title: plain(p.title, 120) || plain(p.html), meta: [subjectShort(p.subject), `${DB.questionsOfPassage(p.id).length} soal menautkan teks ini`] }),
      run: (id, req, actor) => {
        if (req && req.mergeInto) return Duplicates.mergePassages(req.mergeInto, [id]);
        if (DB.readingPassageIds().includes(id)) { try { DB.setReadingPassage(id, false, actor); } catch (e) { /* teks tetap dihapus */ } }
        DB.deletePassage(id);
      }
    },
    assignment: {
      label: 'Tugas', one: 'tugas', get: (id) => DB.getAssignment(id),
      describe: (a) => ({ title: a.title, meta: [courseTitle(a.courseId), `${DB.getSubmissionsByAssignment(a.id).length} jawaban mentee ikut terhapus`] }),
      run: (id) => DB.deleteAssignment(id)
    },
    cbt: {
      label: 'CBT / Ujian', one: 'ujian', get: (id) => DB.getCbt(id),
      describe: (c) => ({ title: c.title, meta: [courseTitle(c.courseId), `${DB.getCbtAttemptsByCbt(c.id).length} hasil pengerjaan ikut terhapus`] }),
      run: (id) => DB.deleteCbt(id)
    },
    course: {
      label: 'Kelas', one: 'kelas', get: (id) => DB.getCourse(id),
      describe: (c) => ({ title: DB.courseTitle(c), meta: [`${DB.getAssignments().filter(a => a.courseId === c.id).length} tugas`, `${DB.getEnrollmentsByCourse(c.id).length} mentee`, 'materi, modul, rekaman, dan ujian kelas ikut terhapus'] }),
      run: (id) => DB.deleteCourse(id)
    }
  };
  const STATUS = {
    pending: ['Menunggu', 'badge-warning'], approved: ['Disetujui', 'badge-success'],
    rejected: ['Ditolak', 'badge-danger'], cancelled: ['Dibatalkan', 'badge-muted']
  };

  const isAdmin = (user) => !!user && user.role === 'admin';
  const pending = (kind, id) => DB.getDeleteRequests().find(r => r.status === 'pending' && r.kind === kind && r.targetId === id) || null;
  const pendingCount = () => DB.getDeleteRequests().filter(r => r.status === 'pending' && KINDS[r.kind] && KINDS[r.kind].get(r.targetId)).length;

  /* ---------------- Dialog kecil (tidak menutup modal yang sedang terbuka) ---------------- */
  function dialog(html, onMount) {
    const back = document.createElement('div');
    back.className = 'dr-back';
    back.innerHTML = `<div class="dr-box" role="dialog" aria-modal="true">${html}</div>`;
    const prev = document.activeElement;
    const close = () => { document.removeEventListener('keydown', onKey, true); back.remove(); if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* noop */ } } };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-dr-close]')) close(); });
    document.body.appendChild(back);
    onMount(back.querySelector('.dr-box'), close);
  }

  function refreshNav() { if (global.Dashboard && Dashboard.refreshBadges) Dashboard.refreshBadges(); }

  /* ---------------- Hapus / ajukan hapus ---------------- */
  /**
   * Satu pintu untuk tombol "Hapus".
   * items = [{ kind, id, mergeInto? }]; opts = { confirm, done(n) }.
   * Admin: konfirmasi lalu hapus. Tutor: dialog alasan → permintaan ke admin.
   */
  function removeMany(user, items, opts) {
    const o = opts || {};
    const seen = new Set();
    const list = (items || []).filter(it => {
      const key = it.kind + ':' + it.id;
      if (seen.has(key) || !KINDS[it.kind] || !KINDS[it.kind].get(it.id)) return false;
      seen.add(key);
      return true;
    });
    if (!list.length) return;
    if (isAdmin(user)) {
      if (o.confirm && !UI.confirmDialog(o.confirm)) return;
      list.forEach(it => KINDS[it.kind].run(it.id, it, user));
      refreshNav();
      if (o.done) o.done(list.length);
      return;
    }
    const fresh = list.filter(it => !pending(it.kind, it.id));
    if (!fresh.length) { UI.toast('Permintaan hapus untuk data ini sudah menunggu persetujuan admin.', 'info'); return; }
    const info = fresh.map(it => KINDS[it.kind].describe(KINDS[it.kind].get(it.id)));
    const kinds = [...new Set(fresh.map(it => it.kind))];
    const noun = kinds.length === 1 ? KINDS[kinds[0]].one : 'data';
    const merging = fresh.some(it => it.mergeInto);
    dialog(`
      <h3>Ajukan ${merging ? 'penggabungan duplikat' : 'penghapusan ' + esc(noun)}</h3>
      <p class="muted small">Data tetap ada dan bisa dipakai sampai admin menyetujui.</p>
      <ul class="dr-targets">${info.slice(0, 5).map(d => `<li>${esc(d.title)}</li>`).join('')}${info.length > 5 ? `<li class="muted">dan ${info.length - 5} lainnya</li>` : ''}</ul>
      <label for="drReason">Alasan</label>
      <textarea id="drReason" rows="3" maxlength="300" placeholder="mis. soal ganda, kunci salah dan sudah diganti soal baru">${merging ? 'Gabungkan data ganda.' : ''}</textarea>
      <div class="dr-actions">
        <button type="button" class="btn btn-secondary" data-dr-close>Batal</button>
        <button type="button" class="btn btn-danger" data-dr-send>Kirim ke admin</button>
      </div>`, (box, close) => {
      const reason = box.querySelector('#drReason');
      reason.focus();
      box.querySelector('[data-dr-send]').addEventListener('click', () => {
        const why = reason.value.replace(/[<>]/g, '').trim();
        if (why.length < 5) { UI.toast('Tuliskan alasan penghapusan (minimal 5 karakter).', 'error'); reason.focus(); return; }
        let sent = 0;
        fresh.forEach(it => {
          if (pending(it.kind, it.id) || !KINDS[it.kind].get(it.id)) return;
          const d = KINDS[it.kind].describe(KINDS[it.kind].get(it.id));
          const rec = { kind: it.kind, targetId: it.id, label: d.title.slice(0, 200), context: d.meta.filter(Boolean).join(' • ').slice(0, 200),
            reason: why.slice(0, 300), requestedBy: user.id, requestedByName: user.name, status: 'pending', createdAt: Date.now() };
          if (it.mergeInto) rec.mergeInto = it.mergeInto;
          DB.addDeleteRequest(rec);
          sent++;
        });
        const admins = DB.getUsers().filter(u => u.role === 'admin' && u.status !== 'Nonaktif').map(u => u.id);
        DB.notifyUsers(admins, { type: 'persetujuan', icon: '🗑', title: `${user.name} mengajukan hapus ${sent} ${noun}`,
          body: `${info[0].title}${sent > 1 ? ` dan ${sent - 1} lainnya` : ''} • Alasan: ${why.slice(0, 160)}`, link: 'persetujuan-hapus' });
        close();
        UI.toast(`Permintaan hapus ${sent} ${noun} dikirim ke admin.`, 'success');
        refreshNav();
        if (o.done) o.done(sent);
      });
    });
  }
  const remove = (user, kind, ids, opts) => removeMany(user, [].concat(ids).map(id => ({ kind, id })), opts);

  /** Penanda "menunggu persetujuan" untuk daftar; pengaju dapat membatalkan. */
  function mark(user, kind, id) {
    const r = pending(kind, id);
    if (!r) return '';
    return `<span class="dr-mark" data-dr-mark="${esc(r.id)}"><span class="badge badge-warning">Menunggu persetujuan hapus</span>${user && r.requestedBy === user.id
      ? `<button type="button" class="dr-link" data-dr-cancel="${esc(r.id)}">Batalkan</button>` : ''}</span>`;
  }
  /** Teks tombol sesuai peran. */
  const verb = (user) => (isAdmin(user) ? 'Hapus' : 'Ajukan hapus');

  function cancel(id) {
    const r = DB.getDeleteRequests().find(x => x.id === id);
    if (!r || r.status !== 'pending') return;
    DB.updateDeleteRequest(id, { status: 'cancelled' });
    refreshNav();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-dr-cancel]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.drCancel;
    cancel(id);
    document.querySelectorAll(`[data-dr-mark="${CSS.escape(id)}"]`).forEach(el => el.remove());
    UI.toast('Permintaan hapus dibatalkan.', 'info');
    if (global.Dashboard && Dashboard.currentSection() === 'persetujuan-hapus') Dashboard.refresh();
  }, true);

  /* ---------------- Keputusan admin ---------------- */
  /** Penggabungan hanya sah bila data yang dipertahankan masih ada. */
  const mergeTargetGone = (req) => !!req.mergeInto && !(KINDS[req.kind] && KINDS[req.kind].get(req.mergeInto));
  function decide(admin, req, approve, note) {
    if (!isAdmin(admin) || req.status !== 'pending') return;
    const K = KINDS[req.kind];
    if (approve && mergeTargetGone(req)) return false;
    if (approve && K.get(req.targetId)) K.run(req.targetId, req, admin);
    DB.updateDeleteRequest(req.id, { status: approve ? 'approved' : 'rejected', decidedBy: admin.id, decidedAt: Date.now(), note: String(note || '').replace(/[<>]/g, '').trim().slice(0, 300) });
  }
  function notifyDecision(reqs, approve, note) {
    const by = new Map();
    reqs.forEach(r => by.set(r.requestedBy, (by.get(r.requestedBy) || []).concat(r)));
    by.forEach((list, uid) => DB.notifyUsers([uid], { type: 'persetujuan', icon: approve ? '✅' : '⛔',
      title: `${list.length} permintaan hapus ${approve ? 'disetujui' : 'ditolak'}`,
      body: list.slice(0, 3).map(r => r.label).join(' • ') + (note ? ` — ${note}` : ''), link: 'persetujuan-hapus' }));
  }
  /** Permintaan yang datanya sudah dihapus admin lewat jalur lain ditutup sendiri. */
  function closeStale(admin) {
    DB.getDeleteRequests().filter(r => r.status === 'pending' && KINDS[r.kind] && !KINDS[r.kind].get(r.targetId))
      .forEach(r => DB.updateDeleteRequest(r.id, { status: 'approved', decidedBy: admin.id, decidedAt: Date.now(), note: 'Data sudah terhapus.' }));
  }

  /* ---------------- Halaman ---------------- */
  const view = { tab: 'pending', sel: new Set() };
  function card(r, admin) {
    const K = KINDS[r.kind] || { label: r.kind, get: () => null };
    const st = STATUS[r.status] || STATUS.pending;
    const exists = r.status === 'pending' && K.get(r.targetId);
    const live = exists && K.describe(exists);
    return `<li class="dr-item" data-dr-item="${esc(r.id)}">
      ${admin && r.status === 'pending' ? `<input type="checkbox" class="dr-pick" data-dr-sel="${esc(r.id)}" ${view.sel.has(r.id) ? 'checked' : ''} aria-label="Pilih permintaan ${esc(r.label)}" />` : ''}
      <div class="dr-main">
        <div class="dr-top"><span class="dr-kind">${esc(K.label)}${r.mergeInto ? ' • gabung duplikat' : ''}</span><span class="badge ${st[1]}">${st[0]}</span></div>
        <strong class="dr-title">${esc(live ? live.title : r.label)}</strong>
        <div class="muted small">${esc(live ? live.meta.filter(Boolean).join(' • ') : r.context || '')}</div>
        ${r.mergeInto && r.status === 'pending' ? `<div class="dr-merge small">${mergeTargetGone(r)
          ? '<span class="badge badge-danger">Data tujuan gabung sudah tidak ada</span> Tolak permintaan ini.'
          : `Dipertahankan: <strong>${esc(K.describe(K.get(r.mergeInto)).title)}</strong>`}</div>` : ''}
        <p class="dr-reason"><span>Alasan:</span> ${esc(r.reason || '-')}</p>
        <div class="muted small">${esc(r.requestedByName || userName(r.requestedBy))} • ${esc(UI.fmtDateTime(r.createdAt))}${r.decidedAt ? ` • diputuskan ${esc(userName(r.decidedBy))} ${esc(UI.fmtDateTime(r.decidedAt))}` : ''}${r.note ? ` • ${esc(r.note)}` : ''}</div>
      </div>
      <div class="dr-side">
        ${admin && r.status === 'pending' ? `<button type="button" class="btn btn-sm btn-danger" data-dr-ok="${esc(r.id)}">Setujui hapus</button>
          <button type="button" class="btn btn-sm btn-secondary" data-dr-no="${esc(r.id)}">Tolak</button>` : ''}
        ${!admin && r.status === 'pending' ? `<button type="button" class="btn btn-sm btn-secondary" data-dr-cancel="${esc(r.id)}">Batalkan</button>` : ''}
      </div>
    </li>`;
  }

  function askNote(title, cb) {
    dialog(`<h3>${esc(title)}</h3><label for="drNote">Catatan untuk tutor (opsional)</label>
      <textarea id="drNote" rows="3" maxlength="300"></textarea>
      <div class="dr-actions"><button type="button" class="btn btn-secondary" data-dr-close>Batal</button><button type="button" class="btn btn-primary" data-dr-go>Tolak permintaan</button></div>`,
    (box, close) => {
      box.querySelector('#drNote').focus();
      box.querySelector('[data-dr-go]').addEventListener('click', () => { const n = box.querySelector('#drNote').value.trim(); close(); cb(n); });
    });
  }

  function render(container, user) {
    const admin = isAdmin(user);
    if (admin) closeStale(user);
    const all = DB.getDeleteRequests().filter(r => admin || r.requestedBy === user.id).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const waiting = all.filter(r => r.status === 'pending');
    const done = all.filter(r => r.status !== 'pending');
    const list = view.tab === 'pending' ? waiting : done;
    view.sel = new Set([...view.sel].filter(id => waiting.some(r => r.id === id)));
    container.innerHTML = `
      <div class="card">
        <div class="card-header">${UI.secHead('🗑', admin ? 'Persetujuan Hapus' : 'Permintaan Hapus Saya',
          admin ? 'permintaan tutor untuk menghapus soal, tugas, ujian, dan kelas; data tetap ada sampai disetujui' : 'soal, tugas, dan ujian dihapus setelah admin menyetujui')}</div>
        <div class="tabs" role="tablist">
          <button type="button" role="tab" class="tab-btn ${view.tab === 'pending' ? 'active' : ''}" aria-selected="${view.tab === 'pending'}" data-dr-tab="pending">Menunggu${waiting.length ? ` <span class="tab-count">${waiting.length}</span>` : ''}</button>
          <button type="button" role="tab" class="tab-btn ${view.tab === 'done' ? 'active' : ''}" aria-selected="${view.tab === 'done'}" data-dr-tab="done">Riwayat</button>
        </div>
        ${admin && view.tab === 'pending' && waiting.length > 1 ? `<div class="dr-bulk">
          <label><input type="checkbox" data-dr-all ${view.sel.size === waiting.length ? 'checked' : ''} /> Pilih semua</label>
          <span class="dr-bulk-n">${view.sel.size} dipilih</span>
          <button type="button" class="btn btn-sm btn-danger" data-dr-bulk="ok" ${view.sel.size ? '' : 'disabled'}>Setujui terpilih</button>
          <button type="button" class="btn btn-sm btn-secondary" data-dr-bulk="no" ${view.sel.size ? '' : 'disabled'}>Tolak terpilih</button></div>` : ''}
        ${list.length ? `<ul class="dr-list">${list.slice(0, 200).map(r => card(r, admin)).join('')}</ul>`
          : `<div class="empty"><div class="empty-icon">✅</div>${view.tab === 'pending' ? 'Tidak ada permintaan yang menunggu.' : 'Belum ada riwayat.'}</div>`}
      </div>`;
    const again = () => render(container, user);
    const byId = (id) => DB.getDeleteRequests().find(r => r.id === id);
    const apply = (ids, approve, note) => {
      const all = ids.map(byId).filter(r => r && r.status === 'pending');
      const reqs = all.filter(r => decide(user, r, approve, note) !== false);
      if (reqs.length < all.length) UI.toast(`${all.length - reqs.length} penggabungan dilewati karena data tujuannya sudah tidak ada.`, 'error');
      if (!reqs.length) { again(); return; }
      notifyDecision(reqs, approve, note);
      UI.toast(`${reqs.length} permintaan ${approve ? 'disetujui dan datanya dihapus' : 'ditolak'}.`, approve ? 'success' : 'info');
      view.sel.clear();
      refreshNav();
      again();
    };
    container.querySelectorAll('[data-dr-tab]').forEach(b => b.addEventListener('click', () => { view.tab = b.dataset.drTab; again(); }));
    container.querySelectorAll('[data-dr-ok]').forEach(b => b.addEventListener('click', () => {
      const r = byId(b.dataset.drOk);
      if (r && UI.confirmDialog(`Setujui penghapusan "${r.label}"? Data dihapus permanen.`)) apply([r.id], true, '');
    }));
    container.querySelectorAll('[data-dr-no]').forEach(b => b.addEventListener('click', () => askNote('Tolak permintaan hapus', (n) => apply([b.dataset.drNo], false, n))));
    container.querySelectorAll('[data-dr-sel]').forEach(b => b.addEventListener('change', () => { if (b.checked) view.sel.add(b.dataset.drSel); else view.sel.delete(b.dataset.drSel); again(); }));
    const allBox = container.querySelector('[data-dr-all]');
    if (allBox) allBox.addEventListener('change', () => { view.sel = new Set(allBox.checked ? waiting.map(r => r.id) : []); again(); });
    container.querySelectorAll('[data-dr-bulk]').forEach(b => b.addEventListener('click', () => {
      const ids = [...view.sel];
      if (b.dataset.drBulk === 'ok') { if (UI.confirmDialog(`Setujui ${ids.length} permintaan? Datanya dihapus permanen.`)) apply(ids, true, ''); }
      else askNote(`Tolak ${ids.length} permintaan`, (n) => apply(ids, false, n));
    }));
  }

  global.DeleteRequests = { KINDS, remove, removeMany, mark, verb, pending, pendingCount, render, decide };
})(window);
