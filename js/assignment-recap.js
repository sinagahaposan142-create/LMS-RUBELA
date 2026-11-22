/* =====================================================================
 * js/assignment-recap.js — Rekap satu tugas & pengerjaan susulan
 * ---------------------------------------------------------------------
 * Siapa sudah/belum mengumpulkan, tepat waktu/susulan, nilai, lalu dari
 * sini: buka/tutup susulan per mentee, ingatkan yang belum, salin daftar
 * nama, ekspor CSV. Dipakai tutor pembuat tugas & admin.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const STATUS = {
    graded: ['Dinilai', 'badge-success'], waiting: ['Menunggu nilai', 'badge-warning'],
    missing: ['Belum mengumpulkan', 'badge-gray'], closed: ['Tidak mengumpulkan', 'badge-danger']
  };
  const TIMING = { ontime: 'Tepat waktu', susulan: 'Susulan', late: 'Terlambat' };

  function rowsOf(asg) {
    const course = DB.getCourse(asg.courseId);
    const subs = new Map(DB.getSubmissionsByAssignment(asg.id).map(s => [s.studentId, s]));
    const ids = new Set(DB.getEnrollmentsByCourse(asg.courseId).map(e => e.studentId));
    subs.forEach((s, id) => ids.add(id));                     // jawaban mentee yang sudah keluar tetap tampil
    const now = Date.now();
    return [...ids].map(id => DB.getUser(id)).filter(u => {
      if (!u) return false;
      if (subs.has(u.id)) return true;
      return (u.status || 'Aktif') === 'Aktif' && (!DB.contentVisibleToStudent || DB.contentVisibleToStudent(asg, course, u.id));
    }).map(u => {
      const sub = subs.get(u.id) || null;
      const ext = DB.assignmentExtension(asg, u.id);
      const state = sub ? (sub.grade != null ? 'graded' : 'waiting') : (DB.assignmentClosed(asg, u.id, now) ? 'closed' : 'missing');
      return { u, sub, ext, state, timing: sub ? DB.submissionTiming(asg, sub) : null, openSusulan: !!ext && Number(ext.until) > now };
    }).sort((a, b) => a.u.name.localeCompare(b.u.name, 'id'));
  }

  function statsOf(rows) {
    const graded = rows.filter(r => r.sub && r.sub.grade != null).map(r => Number(r.sub.grade));
    return {
      total: rows.length,
      done: rows.filter(r => r.sub).length,
      missing: rows.filter(r => !r.sub).length,
      susulan: rows.filter(r => r.timing === 'susulan').length,
      late: rows.filter(r => r.timing === 'late').length,
      ungraded: rows.filter(r => r.sub && r.sub.grade == null).length,
      avg: graded.length ? Math.round(graded.reduce((n, v) => n + v, 0) / graded.length) : null,
      max: graded.length ? Math.max(...graded) : null,
      min: graded.length ? Math.min(...graded) : null
    };
  }

  const FILTERS = [
    ['all', 'Semua', () => true],
    ['missing', 'Belum mengumpulkan', r => !r.sub],
    ['done', 'Sudah mengumpulkan', r => !!r.sub],
    ['susulan', 'Susulan', r => r.openSusulan || r.timing === 'susulan'],
    ['ungraded', 'Belum dinilai', r => r.sub && r.sub.grade == null]
  ];

  function csv(asg, rows) {
    const cell = (v) => {
      let t = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;                 // cegah rumus Excel dari nama/umpan balik
      return /[",;\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    const head = ['Nama', 'Kelas', 'Status', 'Waktu kirim', 'Ketepatan', 'Nilai', 'Susulan sampai', 'Umpan balik'];
    const lines = [head.join(';')].concat(rows.map(r => [r.u.name, r.u.kelas || '', STATUS[r.state][0],
      r.sub ? UI.fmtDateTime(r.sub.submittedAt) : '', r.timing ? TIMING[r.timing] : '', r.sub && r.sub.grade != null ? r.sub.grade : '',
      r.ext ? UI.fmtDateTime(r.ext.until) : '', r.sub ? r.sub.feedback || '' : ''].map(cell).join(';')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rekap_${String(asg.title || 'tugas').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 50) || 'tugas'}_${UI.todayYMD()}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function open(assignmentId, user, onChange, keep) {
    const asg0 = DB.getAssignment(assignmentId);
    if (!asg0) { UI.toast('Tugas tidak ditemukan.', 'error'); return; }
    if (!DB.canManageContent(user, asg0, DB.getCourse(asg0.courseId))) { UI.toast('Hanya tutor pembuat tugas atau admin yang dapat membuka rekapnya.', 'error'); return; }
    const view = keep || { filter: 'all', q: '', sel: new Set(), form: false, changed: false };
    UI.modal.open('Rekap Tugas', '<div class="asr" id="asrRoot"></div>', { fullscreenToggle: true, fullscreen: true });
    const root = () => document.getElementById('asrRoot');
    const closeHook = () => {
      if (!root() || !UI.modal.isOpen()) { observer.disconnect(); if (view.changed && typeof onChange === 'function') onChange(); }
    };
    const observer = new MutationObserver(closeHook);
    observer.observe(document.getElementById('genericModal'), { attributes: true, childList: true, subtree: true });

    function paint() {
      const host = root();
      if (!host) return;
      const asg = DB.getAssignment(assignmentId);
      if (!asg) { host.innerHTML = '<div class="empty">Tugas sudah dihapus.</div>'; return; }
      const all = rowsOf(asg);
      const st = statsOf(all);
      const needle = view.q.trim().toLowerCase();
      const f = FILTERS.find(x => x[0] === view.filter) || FILTERS[0];
      const rows = all.filter(f[2]).filter(r => !needle || (r.u.name + ' ' + (r.u.kelas || '')).toLowerCase().includes(needle));
      view.sel = new Set([...view.sel].filter(id => all.some(r => r.u.id === id)));
      const base = DB.assignmentBaseDue(asg);
      const defaultUntil = UI.utcToTzInput(Math.max(Date.now(), base) + 2 * 86400000).slice(0, 10) + 'T23:59';
      const notDone = all.filter(r => !r.sub);
      const targets = view.sel.size ? all.filter(r => view.sel.has(r.u.id)) : notDone;
      host.innerHTML = `
        <header class="asr-head">
          <div><h3>${esc(asg.title)}</h3>
            <p class="muted small">${esc(DB.courseTitle(DB.getCourse(asg.courseId)))} • Batas ${esc(UI.fmtDateTime(base))}${Date.now() > base ? ' • sudah ditutup' : ''}</p></div>
          <div class="asr-head-acts">
            <button type="button" class="btn btn-sm btn-secondary" data-asr="copy" ${notDone.length ? '' : 'disabled'}>Salin nama yang belum</button>
            <button type="button" class="btn btn-sm btn-secondary" data-asr="csv">Ekspor CSV</button>
            <button type="button" class="btn btn-sm btn-secondary" data-asr="remind" ${notDone.length ? '' : 'disabled'}>Ingatkan yang belum</button>
          </div>
        </header>
        <dl class="asr-stats">
          <div><dt>Terkumpul</dt><dd>${st.done}<small>/${st.total}</small></dd></div>
          <div class="${st.missing ? 'is-warn' : ''}"><dt>Belum</dt><dd>${st.missing}</dd></div>
          <div><dt>Susulan</dt><dd>${st.susulan}</dd></div>
          <div><dt>Belum dinilai</dt><dd>${st.ungraded}</dd></div>
          <div><dt>Rata-rata</dt><dd>${st.avg == null ? '–' : st.avg}</dd></div>
          <div><dt>Tertinggi / terendah</dt><dd>${st.max == null ? '–' : st.max + ' / ' + st.min}</dd></div>
        </dl>
        <section class="asr-susulan">
          <div class="asr-susulan-h">
            <div><strong>Pengerjaan susulan</strong>
              <p class="muted small">Buka pengumpulan lagi untuk ${view.sel.size ? view.sel.size + ' mentee terpilih' : 'semua yang belum mengumpulkan (' + notDone.length + ')'}.</p></div>
            <button type="button" class="btn btn-sm btn-primary" data-asr="form" ${targets.length ? '' : 'disabled'} aria-expanded="${view.form}">${view.form ? 'Tutup' : 'Atur susulan'}</button>
          </div>
          ${view.form ? `<div class="asr-form">
            <label>Batas susulan (${esc(UI.getTimezone())})<input type="datetime-local" id="asrUntil" value="${esc(defaultUntil)}" /></label>
            <label class="asr-note">Catatan untuk mentee (opsional)<input type="text" id="asrNote" maxlength="200" placeholder="mis. Kirim sebelum pertemuan berikutnya" /></label>
            <button type="button" class="btn btn-success" data-asr="grant">Buka untuk ${targets.length} mentee</button>
          </div>` : ''}
        </section>
        <div class="asr-tools">
          <div class="asr-chips" role="group" aria-label="Saring mentee">${FILTERS.map(([k, l, fn]) =>
            `<button type="button" class="asr-chip ${view.filter === k ? 'is-on' : ''}" aria-pressed="${view.filter === k}" data-asr-filter="${k}">${l} <b>${all.filter(fn).length}</b></button>`).join('')}</div>
          <input type="search" class="input asr-q" placeholder="Cari nama atau kelas…" value="${esc(view.q)}" aria-label="Cari mentee" />
        </div>
        ${rows.length ? `<div class="table-wrap"><table class="table asr-table">
          <thead><tr><th><input type="checkbox" data-asr="all" aria-label="Pilih semua" ${rows.every(r => view.sel.has(r.u.id)) ? 'checked' : ''} /></th>
            <th>Mentee</th><th>Status</th><th>Dikirim</th><th>Nilai</th><th>Susulan</th><th></th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td><input type="checkbox" data-asr-sel="${esc(r.u.id)}" ${view.sel.has(r.u.id) ? 'checked' : ''} aria-label="Pilih ${esc(r.u.name)}" /></td>
            <td><strong>${esc(r.u.name)}</strong><div class="muted small">${esc(r.u.kelas || '-')}</div></td>
            <td><span class="badge ${STATUS[r.state][1]}">${STATUS[r.state][0]}</span></td>
            <td>${r.sub ? `${esc(UI.fmtDateTime(r.sub.submittedAt))}<div class="muted small">${TIMING[r.timing]}</div>` : '–'}</td>
            <td>${r.sub && r.sub.grade != null ? `<strong>${esc(r.sub.grade)}</strong>` : '–'}</td>
            <td>${r.ext ? `<span class="${r.openSusulan ? 'asr-open' : 'muted'}">${r.openSusulan ? 'Sampai ' : 'Berakhir '}${esc(UI.fmtDateTime(r.ext.until))}</span>` : '–'}</td>
            <td class="actions">${r.sub ? `<button type="button" class="btn btn-sm btn-secondary" data-asr-grade="${esc(r.sub.id)}">${r.sub.grade != null ? 'Ubah nilai' : 'Nilai'}</button>` : ''}
              ${r.openSusulan ? `<button type="button" class="btn btn-sm btn-ghost" data-asr-revoke="${esc(r.u.id)}">Tutup susulan</button>` : ''}</td>
          </tr>`).join('')}</tbody></table></div>`
          : '<div class="empty"><div class="empty-icon">🔎</div>Tidak ada mentee yang cocok.</div>'}`;
      bind(host, asg, all, rows, targets, notDone);
      if (global.Responsive) Responsive.apply(host);
    }

    function bind(host, asg, all, rows, targets, notDone) {
      const on = (sel, ev, fn) => host.querySelectorAll(sel).forEach(el => el.addEventListener(ev, () => fn(el)));
      on('[data-asr-filter]', 'click', el => { view.filter = el.dataset.asrFilter; paint(); });
      const q = host.querySelector('.asr-q');
      q.addEventListener('input', () => {
        view.q = q.value;
        const pos = q.selectionStart;
        paint();
        const n = root().querySelector('.asr-q');
        n.focus(); n.setSelectionRange(pos, pos);
      });
      on('[data-asr-sel]', 'change', el => { if (el.checked) view.sel.add(el.dataset.asrSel); else view.sel.delete(el.dataset.asrSel); paint(); });
      on('[data-asr="all"]', 'change', el => { rows.forEach(r => (el.checked ? view.sel.add(r.u.id) : view.sel.delete(r.u.id))); paint(); });
      on('[data-asr="form"]', 'click', () => { view.form = !view.form; paint(); });
      on('[data-asr="grant"]', 'click', () => {
        const until = UI.tzInputToUtc(host.querySelector('#asrUntil').value);
        const note = host.querySelector('#asrNote').value;
        try {
          const ids = targets.map(r => r.u.id);
          const n = DB.grantAssignmentExtension(asg.id, ids, until, note, user);
          ids.forEach(id => DB.notifyStudentAndParents(id, { type: 'tugas', icon: '🕘', title: 'Susulan tugas dibuka',
            body: `${asg.title} dapat dikerjakan sampai ${UI.fmtDateTime(until)}.${note.trim() ? ' ' + note.trim().slice(0, 160) : ''}`, link: 'assignments' },
            { link: 'anak-tugas' }));
          view.form = false; view.changed = true; view.sel.clear();
          UI.toast(`Susulan dibuka untuk ${n} mentee sampai ${UI.fmtDateTime(until)}.`, 'success');
          paint();
        } catch (e) { UI.toast(e.message, 'error'); }
      });
      on('[data-asr-revoke]', 'click', el => {
        const u = DB.getUser(el.dataset.asrRevoke);
        if (!UI.confirmDialog(`Tutup susulan untuk ${u ? u.name : 'mentee ini'}?`)) return;
        DB.revokeAssignmentExtension(asg.id, [el.dataset.asrRevoke], user);
        view.changed = true; paint();
      });
      on('[data-asr-grade]', 'click', el => {
        observer.disconnect();
        const changed = view.changed;
        GuruPanel.gradeSubmission(el.dataset.asrGrade, asg.id, user, () => open(assignmentId, user, onChange, Object.assign(view, { changed: changed || true })));
      });
      on('[data-asr="csv"]', 'click', () => csv(asg, all));
      on('[data-asr="copy"]', 'click', async () => {
        const text = `Belum mengumpulkan "${asg.title}" (${notDone.length}):\n` + notDone.map((r, i) => `${i + 1}. ${r.u.name}${r.u.kelas ? ' — ' + r.u.kelas : ''}`).join('\n');
        try { await navigator.clipboard.writeText(text); UI.toast('Daftar disalin.', 'success'); }
        catch (e) { UI.toast('Peramban menolak menyalin. Gunakan Ekspor CSV.', 'error'); }
      });
      on('[data-asr="remind"]', 'click', () => {
        const openOnes = notDone.filter(r => !DB.assignmentClosed(asg, r.u.id));
        if (!openOnes.length) { UI.toast('Pengumpulan sudah ditutup. Buka susulan terlebih dulu.', 'info'); return; }
        const key = 'lms_asg_remind:' + asg.id;
        const last = Number(localStorage.getItem(key)) || 0;
        if (Date.now() - last < 6 * 3600000 && !UI.confirmDialog('Pengingat sudah dikirim dalam 6 jam terakhir. Kirim lagi?')) return;
        openOnes.forEach(r => DB.notifyStudentAndParents(r.u.id, { type: 'tugas', icon: '⏰', title: 'Tugas belum dikumpulkan',
          body: `${asg.title} — batas ${UI.fmtDateTime(DB.assignmentDue(asg, r.u.id))}.`, link: 'assignments' }, { link: 'anak-tugas' }));
        localStorage.setItem(key, String(Date.now()));
        UI.toast(`Pengingat dikirim ke ${openOnes.length} mentee.`, 'success');
      });
    }
    paint();
  }

  global.AssignmentRecap = { open, rowsOf, statsOf };
})(window);
