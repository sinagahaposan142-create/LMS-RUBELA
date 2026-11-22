/* =====================================================================
 * js/cbt-catchup.js — Susulan, Tambah Waktu & Kirim Jawaban Tersimpan
 * ---------------------------------------------------------------------
 * Dipakai CBT, ujian di halaman kelas, remedial, dan tryout (admin):
 *   • Mendeteksi mentee yang BELUM MENGERJAKAN dan yang SUDAH MULAI tetapi
 *     jawabannya BELUM TERKIRIM (lupa kirim, waktu habis, putus jaringan).
 *   • 🗓️ Ujian susulan  → jadwal pribadi untuk yang belum mengerjakan.
 *   • ⏱️ Tambah waktu   → bagian yang sedang dikerjakan mendapat N menit lagi
 *                         saat mentee melanjutkan, ujian tetap terbuka baginya.
 *   • 📤 Kirim jawaban tersimpan → staf menilai & mengirim jawaban yang sudah
 *                         tersimpan di server (soal kosong = salah).
 *   • 🔁 Remedial (ujian ulang) memakai panel Remedial yang sudah ada.
 * Data: cbt.extensions (lihat DB.setCbtExtensions / DB.cbtWindowFor).
 * ===================================================================*/
(function (global) {
  'use strict';

  const esc = (s) => UI.esc(s);
  const H = 3600000;
  const STATE = {
    none: ['Belum mengerjakan', 'badge-gray'],
    open: ['Belum terkirim', 'badge-warning'],
    done: ['Selesai', 'badge-success']
  };

  function participants(cbt) {
    return DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') === 'Aktif' && DB.cbtTargetsStudent(cbt, u))
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'id'));
  }
  /** Status tiap peserta: none (belum mulai) | open (mulai, belum terkirim) | done. */
  function rows(cbt) {
    const byStudent = new Map(DB.getCbtAttemptsByCbt(cbt.id).map(a => [a.studentId, a]));
    return participants(cbt).map(u => {
      const a = byStudent.get(u.id) || null;
      const answered = a ? Object.keys(a.answers || {}).length : 0;
      return { user: u, attempt: a, state: !a ? 'none' : (a.submittedAt ? 'done' : 'open'), answered, ext: DB.cbtExtension(cbt, u.id) };
    });
  }
  /** Ringkasan untuk lencana di daftar ujian. */
  function counts(cbt) {
    const list = rows(cbt);
    return { none: list.filter(r => r.state === 'none').length, open: list.filter(r => r.state === 'open').length, total: list.length };
  }
  /** Lencana kecil "3 belum mengerjakan • 1 belum terkirim" (hanya setelah ujian dibuka). */
  function badgeHtml(cbt) {
    if (!cbt || Date.now() < cbt.startAt) return '';
    const c = counts(cbt);
    const ended = Date.now() > cbt.endAt;
    const bits = [];
    if (c.open) bits.push(`<span class="badge badge-warning" title="Sudah mulai tetapi jawabannya belum terkirim">${c.open} belum terkirim</span>`);
    if (c.none && ended) bits.push(`<span class="badge badge-gray" title="Tidak mengerjakan sampai ujian ditutup">${c.none} belum mengerjakan</span>`);
    return bits.length ? `<div class="cc-badges">${bits.join('')}</div>` : '';
  }
  function canManage(user, cbt) {
    if (!user || !cbt) return false;
    if (user.role === 'admin') return true;
    if (DB.isTryout && DB.isTryout(cbt)) return false;
    return user.role === 'guru' && DB.canManageContent(user, cbt, DB.getCourse(cbt.courseId));
  }

  function extLabel(x) {
    if (!x) return '';
    return x.kind === 'susulan'
      ? `🗓️ Susulan ${UI.fmtDateTime(x.startAt)} – ${UI.fmtDateTime(x.endAt)}`
      : `⏱️ +${x.minutes} menit • berlaku s.d. ${UI.fmtDateTime(x.endAt)}`;
  }
  function lastSaved(a) {
    const t = a && a.net && Number(a.net.savedAt);
    return t ? `tersimpan ${UI.fmtRelative(t)}` : (a ? `mulai ${UI.fmtRelative(a.startedAt)}` : '');
  }

  const panelState = {};
  function openPanel(cbtId, user, onDone) {
    const cbt0 = DB.getCbt(cbtId);
    if (!cbt0) { UI.toast('Ujian tidak ditemukan.', 'error'); return; }
    const st = panelState[cbtId] || (panelState[cbtId] = { tab: 'open', sel: new Set() });
    const manage = canManage(user, cbt0);
    const paint = () => {
      const cbt = DB.getCbt(cbtId);
      if (!cbt) { UI.modal.close(); return; }
      const all = rows(cbt);
      const c = { none: all.filter(r => r.state === 'none').length, open: all.filter(r => r.state === 'open').length, done: all.filter(r => r.state === 'done').length };
      if (st.tab !== 'all' && !c[st.tab] && all.length) st.tab = c.open ? 'open' : (c.none ? 'none' : 'all');
      const list = st.tab === 'all' ? all : all.filter(r => r.state === st.tab);
      [...st.sel].forEach(id => { if (!list.some(r => r.user.id === id)) st.sel.delete(id); });
      const selRows = list.filter(r => st.sel.has(r.user.id));
      const ended = Date.now() > cbt.endAt;
      const dur = Number(cbt.durationMinutes) || DB.cbtSections(cbt).reduce((n, s) => n + (Number(s.durationMinutes) || 0), 0) || 60;
      const startDef = Date.now() + 5 * 60000;
      UI.modal.open(`🕘 Susulan & Tambah Waktu — ${cbt.title}`, `
        <div class="cc form">
          <div class="cc-sum">
            <button type="button" class="cc-tab ${st.tab === 'open' ? 'is-on' : ''}" data-cc-tab="open"><strong>${c.open}</strong><span>Belum terkirim</span></button>
            <button type="button" class="cc-tab ${st.tab === 'none' ? 'is-on' : ''}" data-cc-tab="none"><strong>${c.none}</strong><span>Belum mengerjakan</span></button>
            <button type="button" class="cc-tab ${st.tab === 'done' ? 'is-on' : ''}" data-cc-tab="done"><strong>${c.done}</strong><span>Selesai</span></button>
            <button type="button" class="cc-tab ${st.tab === 'all' ? 'is-on' : ''}" data-cc-tab="all"><strong>${all.length}</strong><span>Semua peserta</span></button>
          </div>
          <p class="muted small">Jadwal ujian: ${esc(UI.fmtDateTime(cbt.startAt))} – ${esc(UI.fmtDateTime(cbt.endAt))}${ended ? ' (sudah ditutup)' : ''}.
            ${st.tab === 'open' ? 'Peserta ini sudah mulai, tetapi jawabannya belum terkirim (lupa kirim, waktu habis, atau jaringan putus).' : ''}
            ${st.tab === 'none' ? 'Peserta ini belum membuka ujian sama sekali.' : ''}</p>
          ${!list.length ? '<div class="empty"><div class="empty-icon">✅</div>Tidak ada peserta pada kelompok ini.</div>' : `
          <div class="table-wrap cc-table"><table class="table">
            <thead><tr>${manage ? `<th><input type="checkbox" id="ccAll" aria-label="Pilih semua" ${selRows.length === list.length ? 'checked' : ''} /></th>` : ''}<th>Mentee</th><th>Status</th><th>Jawaban</th><th>Susulan / waktu</th></tr></thead>
            <tbody>${list.map(r => `<tr>
              ${manage ? `<td><input type="checkbox" data-cc-sel="${esc(r.user.id)}" ${st.sel.has(r.user.id) ? 'checked' : ''} aria-label="Pilih ${esc(r.user.name)}" ${r.state === 'done' ? 'disabled' : ''} /></td>` : ''}
              <td><strong>${esc(r.user.name)}</strong><div class="muted small">${esc(r.user.kelas || '-')}</div></td>
              <td><span class="badge ${STATE[r.state][1]}">${STATE[r.state][0]}</span>${r.attempt && r.attempt.finalizedBy ? '<div class="muted small">dikirim pengawas</div>' : ''}</td>
              <td class="small">${r.attempt ? `${r.answered} soal dijawab${r.state === 'open' ? ` • bagian ${(Number(r.attempt.currentSection) || 0) + 1}<div class="muted">${esc(lastSaved(r.attempt))}</div>` : ''}` : '<span class="muted">—</span>'}</td>
              <td class="small">${r.ext ? `${esc(extLabel(r.ext))}${r.ext.kind === 'waktu' && r.attempt && Number(r.attempt.extAppliedAt) >= Number(r.ext.at) ? '<div class="muted">sudah dipakai</div>' : ''}` : '<span class="muted">—</span>'}</td>
            </tr>`).join('')}</tbody></table></div>`}
          ${manage ? `<div class="cc-actions" ${list.length && st.tab !== 'done' ? '' : 'hidden'}>
            <div class="muted small" id="ccSelInfo">${selRows.length} dipilih</div>
            ${st.tab !== 'open' ? `<fieldset class="cc-box"><legend>🗓️ Ujian susulan <span class="muted small">untuk yang belum mengerjakan</span></legend>
              <div class="form-row">
                <div class="form-group"><label for="ccStart">Dibuka</label><input id="ccStart" type="datetime-local" value="${esc(UI.toDateTimeLocalInput(startDef))}" /></div>
                <div class="form-group"><label for="ccEnd">Ditutup</label><input id="ccEnd" type="datetime-local" value="${esc(UI.toDateTimeLocalInput(startDef + Math.max(2 * H, (dur + 30) * 60000)))}" /></div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="ccSusulan">Beri susulan</button></fieldset>` : ''}
            ${st.tab !== 'none' ? `<fieldset class="cc-box"><legend>⏱️ Tambah waktu <span class="muted small">untuk yang belum terkirim</span></legend>
              <div class="form-row">
                <div class="form-group"><label for="ccMin">Tambahan (menit)</label><input id="ccMin" type="number" min="1" max="600" value="15" /></div>
                <div class="form-group"><label for="ccUntil">Bisa dilanjutkan sampai</label><input id="ccUntil" type="datetime-local" value="${esc(UI.toDateTimeLocalInput(Date.now() + 2 * H))}" /></div>
              </div>
              <div class="flex-gap"><button type="button" class="btn btn-primary btn-sm" id="ccTime">Tambah waktu</button>
                <button type="button" class="btn btn-secondary btn-sm" id="ccFinal" title="Nilai & kirim jawaban yang sudah tersimpan sekarang">📤 Kirim jawaban tersimpan</button></div></fieldset>` : ''}
            <div class="form-group"><label for="ccReason">Keterangan untuk mentee <span class="muted small">(opsional)</span></label>
              <input id="ccReason" maxlength="200" placeholder="mis. sakit saat jadwal utama, jaringan terputus" /></div>
            <div class="flex-gap"><button type="button" class="btn btn-ghost btn-sm" id="ccRevoke">Cabut susulan/waktu</button>
              ${global.Remedial && !cbt.remedialOf && !(DB.isTryout && DB.isTryout(cbt)) ? '<button type="button" class="btn btn-ghost btn-sm" id="ccRemedial">🔁 Remedial (ujian ulang) →</button>' : ''}</div>
          </div>` : '<p class="muted small">🔒 Hanya pembuat ujian atau admin yang dapat memberi susulan atau tambahan waktu.</p>'}
          <div class="pf-actions"><span></span><div class="pf-actions-r"><button type="button" class="btn btn-secondary" id="ccClose">Tutup</button></div></div>
        </div>`, { fullscreenToggle: true, fullKey: 'cbt-catchup', autofocus: false });

      const root = document.querySelector('#modalBody .cc');
      root.querySelector('#ccClose').addEventListener('click', () => { UI.modal.close(); if (typeof onDone === 'function') onDone(); });
      root.querySelectorAll('[data-cc-tab]').forEach(b => b.addEventListener('click', () => { st.tab = b.dataset.ccTab; st.sel.clear(); paint(); }));
      if (!manage) return;
      const info = root.querySelector('#ccSelInfo');
      const syncInfo = () => { if (info) info.textContent = `${st.sel.size} dipilih`; };
      root.querySelectorAll('[data-cc-sel]').forEach(cb => cb.addEventListener('change', () => { if (cb.checked) st.sel.add(cb.dataset.ccSel); else st.sel.delete(cb.dataset.ccSel); syncInfo(); }));
      const allCb = root.querySelector('#ccAll');
      if (allCb) allCb.addEventListener('change', () => {
        list.filter(r => r.state !== 'done').forEach(r => { if (allCb.checked) st.sel.add(r.user.id); else st.sel.delete(r.user.id); });
        paint();
      });
      const picked = (states) => list.filter(r => st.sel.has(r.user.id) && states.includes(r.state));
      const reason = () => (root.querySelector('#ccReason') || {}).value || '';
      const notify = (ids, title, body) => ids.forEach(id => DB.notifyStudentAndParents(id, { type: 'cbt', icon: '🕘', title, body, link: 'cbt' }, { title: title + ' (anak)', link: 'anak-nilai' }));
      const need = (n, what) => { if (!n) UI.toast(`Pilih mentee yang ${what} terlebih dahulu.`, 'error'); return n > 0; };

      const bSus = root.querySelector('#ccSusulan');
      if (bSus) bSus.addEventListener('click', () => {
        const ps = picked(['none']);
        if (!need(ps.length, 'belum mengerjakan')) return;
        const startAt = UI.tzInputToUtc(root.querySelector('#ccStart').value);
        const endAt = UI.tzInputToUtc(root.querySelector('#ccEnd').value);
        if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) { UI.toast('Waktu ditutup harus setelah waktu dibuka.', 'error'); return; }
        if (endAt < Date.now()) { UI.toast('Waktu ditutup susulan sudah lewat.', 'error'); return; }
        DB.setCbtExtensions(cbt.id, ps.map(r => r.user.id), { kind: 'susulan', startAt, endAt, reason: reason() }, user);
        notify(ps.map(r => r.user.id), 'Ujian susulan dibuka', `${cbt.title}: ${UI.fmtDateTime(startAt)} s.d. ${UI.fmtDateTime(endAt)}.`);
        DB.logActivity('cbt.susulan', `Memberi ujian susulan "${cbt.title}" untuk ${ps.length} mentee`, cbt.id);
        UI.toast(`Ujian susulan diberikan untuk ${ps.length} mentee.`, 'success');
        st.sel.clear(); paint();
      });
      const bTime = root.querySelector('#ccTime');
      if (bTime) bTime.addEventListener('click', () => {
        const ps = picked(['open']);
        if (!need(ps.length, 'belum terkirim')) return;
        const minutes = Math.round(Number(root.querySelector('#ccMin').value));
        const endAt = UI.tzInputToUtc(root.querySelector('#ccUntil').value);
        if (!(minutes >= 1 && minutes <= 600)) { UI.toast('Tambahan waktu 1–600 menit.', 'error'); return; }
        if (!Number.isFinite(endAt) || endAt <= Date.now()) { UI.toast('Batas melanjutkan harus setelah sekarang.', 'error'); return; }
        DB.setCbtExtensions(cbt.id, ps.map(r => r.user.id), { kind: 'waktu', minutes, endAt, reason: reason() }, user);
        notify(ps.map(r => r.user.id), 'Waktu ujian ditambah', `${cbt.title}: +${minutes} menit. Buka ujian dan lanjutkan sebelum ${UI.fmtDateTime(endAt)}, lalu kirim jawabanmu.`);
        DB.logActivity('cbt.waktu', `Menambah ${minutes} menit ujian "${cbt.title}" untuk ${ps.length} mentee`, cbt.id);
        UI.toast(`Waktu ditambah ${minutes} menit untuk ${ps.length} mentee.`, 'success');
        st.sel.clear(); paint();
      });
      const bFinal = root.querySelector('#ccFinal');
      if (bFinal) bFinal.addEventListener('click', () => {
        const ps = picked(['open']);
        if (!need(ps.length, 'belum terkirim')) return;
        if (!UI.confirmDialog(`Kirim jawaban tersimpan ${ps.length} mentee sekarang?\n\nJawaban dinilai apa adanya; soal yang belum dijawab dihitung salah. Mentee tidak dapat melanjutkan ujian ini lagi.`)) return;
        let n = 0;
        ps.forEach(r => { if (Exam.finalizeAttempt(cbt, r.attempt.id, user)) n++; });
        if (n) DB.setCbtExtensions(cbt.id, ps.map(r => r.user.id), null, user);
        DB.logActivity('cbt.finalize', `Mengirim jawaban tersimpan ${n} mentee pada "${cbt.title}"`, cbt.id);
        UI.toast(`${n} jawaban dikirim dan dinilai.`, 'success');
        st.sel.clear(); paint();
      });
      root.querySelector('#ccRevoke').addEventListener('click', () => {
        const ps = list.filter(r => st.sel.has(r.user.id) && r.ext);
        if (!need(ps.length, 'punya susulan/tambahan waktu')) return;
        if (!UI.confirmDialog(`Cabut susulan/tambahan waktu ${ps.length} mentee?`)) return;
        DB.setCbtExtensions(cbt.id, ps.map(r => r.user.id), null, user);
        UI.toast('Susulan/tambahan waktu dicabut.');
        st.sel.clear(); paint();
      });
      const bRem = root.querySelector('#ccRemedial');
      if (bRem) bRem.addEventListener('click', () => { UI.modal.close(); Remedial.openPanel(cbt.id, user, onDone); });
    };
    paint();
  }

  global.CbtCatchup = { openPanel, rows, counts, badgeHtml, canManage, extLabel };
})(window);
