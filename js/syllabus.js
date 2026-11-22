/* =====================================================================
 * js/syllabus.js — Rencana Materi (admin & tutor)
 * ---------------------------------------------------------------------
 *  1. Halaman penuh "Rencana Materi": tabel yang dapat disunting untuk semua
 *     subtest — Subtest, Minggu, Materi, Sub Materi, Tutor, Berlaku untuk
 *     (semua kelas subtest atau satu kelas), Catatan, dan Pelaksanaan per kelas.
 *     Perubahan ditampung sebagai draf (baris bertanda), lalu disimpan sekaligus.
 *  2. Tab "Rencana Materi" di Ruang Kelas: minggu-minggu kelas itu beserta
 *     status pelaksanaannya dan tombol membuat Materi/Modul/Tugas/Rekaman.
 *  3. Pemilih materi (combobox) untuk isian judul/materi di Materi, Modul,
 *     Tugas, Rekaman, dan Jadwal Kelas — tetap bisa diketik manual.
 * Data: lms_material_plans (lihat DB.saveMaterialPlan & aturan server checkMaterialPlan).
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const shortDate = (ymd) => { const d = new Date(ymd + 'T00:00:00'); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const shortRange = (r) => (r ? `${shortDate(r.from)} – ${shortDate(r.to)}` : '');
  const firstName = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).join(' ');
  const stMeta = (name) => DB.subtestByName(name) || { name, short: name || '—', icon: '📘' };
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  /* =====================================================================
   * 1) Halaman penuh
   * ===================================================================*/
  const states = new Map();
  let seq = 0;
  function stateOf(user) {
    if (!states.has(user.id)) states.set(user.id, { sub: '', q: '', tutor: '', scope: '', drafts: new Map(), created: [], removed: new Set(), collapsed: new Set(), errors: new Map(), full: false });
    return states.get(user.id);
  }
  const dirtyCount = (st) => st.drafts.size + st.created.length + st.removed.size;
  let unloadBound = false;
  function guardUnload(on) {
    if (on && !unloadBound) { global.addEventListener('beforeunload', onUnload); unloadBound = true; }
    if (!on && unloadBound) { global.removeEventListener('beforeunload', onUnload); unloadBound = false; }
  }
  function onUnload(e) { e.preventDefault(); e.returnValue = ''; return ''; }

  /** Subtest yang dapat disunting pengguna (admin: semua; tutor: yang diampu). */
  const editableSubtests = (user) => DB.SUBTEST_NAMES.filter(n => DB.canEditSyllabus(user, n, null)
    || DB.getCoursesByTeacher(user.id).some(c => c.subtest === n));
  const coursesOfSubtest = (subtest) => DB.getCourses().filter(c => c.active !== false && c.subtest === subtest);
  /** Tutor yang dapat dipilih untuk sebuah baris: tutor kelasnya, atau semua tutor subtestnya. */
  function tutorChoices(row) {
    if (row.courseId) { const c = DB.getCourse(row.courseId); return c ? DB.courseTeachers(c) : []; }
    return DB.subtestTutors(row.subtest);
  }

  function rowFromRec(rec) {
    return { key: rec.id, id: rec.id, subtest: rec.subtest, courseId: rec.courseId || '', week: rec.week, title: rec.title,
      subtopicName: rec.subtopicName || (rec.subtopicId && global.Topics && Topics.get(rec.subtopicId) ? Topics.get(rec.subtopicId).name : ''),
      teacherIds: (rec.teacherIds || []).slice(), note: rec.note || '', topicId: rec.topicId || null, subtopicId: rec.subtopicId || null, createdAt: rec.createdAt };
  }
  /** Semua baris (tersimpan + draf), sebelum disaring. */
  function allRows(st) {
    const saved = DB.getMaterialPlans().map(rowFromRec).map(r => (st.drafts.has(r.key) ? Object.assign({}, r, st.drafts.get(r.key)) : r));
    return saved.concat(st.created);
  }
  function nextWeek(st, subtest) {
    return allRows(st).filter(r => r.subtest === subtest).reduce((m, r) => Math.max(m, Number(r.week) || 0), 0) + 1;
  }
  function matches(st, r) {
    if (st.sub && r.subtest !== st.sub) return false;
    if (st.tutor && !(r.teacherIds || []).includes(st.tutor)) return false;
    if (st.scope === 'all' && r.courseId) return false;
    if (st.scope === 'class' && !r.courseId) return false;
    if (st.q) {
      const c = r.courseId ? DB.getCourse(r.courseId) : null;
      const hay = DataSearch.norm([r.title, r.subtopicName, r.note, stMeta(r.subtest).short, r.subtest, c ? DB.courseTitle(c) : 'semua kelas',
        (r.teacherIds || []).map(id => (DB.getUser(id) || {}).name).join(' '), 'minggu ' + r.week].join(' '));
      if (!DataSearch.matches(hay, st.q)) return false;
    }
    return true;
  }

  function render(container, user) {
    const st = stateOf(user);
    const root = document.createElement('div');
    root.className = 'sy' + (st.full ? ' is-full' : '');
    root.setAttribute('data-sy', '');
    container.innerHTML = '';
    container.appendChild(root);
    if (st.full) document.body.classList.add('sy-lock');
    paint();

    function paint() {
      const rows = allRows(st);
      const shown = rows.filter(r => matches(st, r));
      const edSubs = editableSubtests(user);
      const subNames = [...new Set(DB.SUBTEST_NAMES.concat(rows.map(r => r.subtest)).filter(Boolean))];
      const groups = subNames.filter(n => !st.sub || n === st.sub).map(n => ({ name: n, rows: shown.filter(r => r.subtest === n) }))
        .filter(g => g.rows.length || (!st.q && !st.tutor && (st.sub === g.name || (!st.sub && edSubs.includes(g.name)))));
      const tutorIds = [...new Set(rows.flatMap(r => r.teacherIds || []))].map(id => DB.getUser(id)).filter(Boolean);
      const saved = DB.getMaterialPlans();
      const progress = saved.map(m => DB.materialPlanProgress(m));
      const cells = progress.flat();
      const doneN = cells.filter(c => c.state === 'done').length;
      const thisWeek = saved.filter(m => DB.materialPlanCourses(m).some(c => DB.courseWeekOf(c, DB.nowParts().ymd) === Number(m.week))).length;
      const n = dirtyCount(st);
      guardUnload(n > 0);

      root.innerHTML = `
        <header class="sy-head">
          <div class="sy-title">
            <h2>📚 Rencana Materi</h2>
            <p>Materi tiap minggu untuk setiap subtest. Daftar ini menjadi pilihan "Materi" saat tutor mengisi Jadwal Kelas, Materi, Modul, Tugas, Rekaman, dan Whiteboard.</p>
          </div>
          <div class="sy-head-acts">
            <label class="btn btn-sm btn-secondary sy-file" title="Impor dari Excel atau CSV">⬆ Impor<input type="file" accept=".xlsx,.xls,.csv" data-sy-import hidden /></label>
            <button type="button" class="btn btn-sm btn-secondary" data-sy-export>⬇ Ekspor Excel</button>
            <button type="button" class="btn btn-sm btn-ghost sy-full-btn" data-sy-full aria-pressed="${st.full}">${st.full ? '⤡ Keluar layar penuh' : '⤢ Layar penuh'}</button>
          </div>
        </header>
        <div class="sy-stats" aria-label="Ringkasan">
          <div><b>${saved.length}</b><span>baris rencana</span></div>
          <div><b>${new Set(saved.map(m => m.subtest)).size}</b><span>subtest terisi</span></div>
          <div><b>${thisWeek}</b><span>dijadwalkan minggu ini</span></div>
          <div><b>${cells.length ? Math.round(doneN / cells.length * 100) : 0}%</b><span>terlaksana (${doneN}/${cells.length} kelas)</span></div>
        </div>
        <div class="sy-toolbar">
          <div class="sy-search"><input type="search" data-sy-q placeholder="Cari materi, sub materi, tutor, kelas…" value="${esc(st.q)}" aria-label="Cari rencana materi" /></div>
          <div class="sy-chips" role="tablist" aria-label="Subtest">
            <button type="button" role="tab" class="sy-chip ${!st.sub ? 'is-on' : ''}" aria-selected="${!st.sub}" data-sy-sub="">Semua <small>${rows.length}</small></button>
            ${subNames.map(nm => { const m = stMeta(nm); const c = rows.filter(r => r.subtest === nm).length;
              return `<button type="button" role="tab" class="sy-chip ${st.sub === nm ? 'is-on' : ''}" aria-selected="${st.sub === nm}" data-sy-sub="${esc(nm)}" title="${esc(nm)}">${m.icon} ${esc(m.short)} <small>${c}</small></button>`; }).join('')}
          </div>
          <div class="sy-filters">
            <select data-sy-tutor aria-label="Filter tutor"><option value="">Semua tutor</option>${tutorIds.map(u => `<option value="${esc(u.id)}" ${st.tutor === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
            <select data-sy-scope aria-label="Filter cakupan">
              <option value="">Semua cakupan</option>
              <option value="all" ${st.scope === 'all' ? 'selected' : ''}>Berlaku semua kelas</option>
              <option value="class" ${st.scope === 'class' ? 'selected' : ''}>Khusus satu kelas</option>
            </select>
            <button type="button" class="btn btn-sm btn-primary" data-sy-add ${edSubs.length ? '' : 'disabled'}>+ Baris</button>
          </div>
        </div>
        ${n ? `<div class="sy-pending">Ada <strong>${n}</strong> perubahan yang belum disimpan.</div>` : ''}
        <div class="sy-tablewrap">
          <table class="sy-table">
            <colgroup><col class="c-week" /><col class="c-title" /><col class="c-sub" /><col class="c-tutor" /><col class="c-scope" /><col class="c-note" /><col class="c-run" /><col class="c-act" /></colgroup>
            <thead><tr>
              <th scope="col">Minggu</th><th scope="col">Materi</th><th scope="col">Sub materi</th><th scope="col">Tutor</th>
              <th scope="col">Berlaku untuk</th><th scope="col">Catatan</th><th scope="col">Pelaksanaan</th><th scope="col"><span class="sr-only">Aksi</span></th>
            </tr></thead>
            ${groups.length ? groups.map(g => groupHtml(g)).join('') : `<tbody><tr><td colspan="8" class="sy-empty">${rows.length ? 'Tidak ada baris yang cocok dengan pencarian/filter.' : 'Belum ada rencana materi.'}</td></tr></tbody>`}
          </table>
        </div>
        ${datalists(groups)}
        <div class="sy-savebar ${n ? 'is-on' : ''}" role="region" aria-label="Simpan perubahan" ${n ? '' : 'hidden'}>
          <span><strong>${n}</strong> perubahan belum disimpan<span class="sy-kbd"> • <kbd>Ctrl</kbd>+<kbd>S</kbd></span></span>
          <div class="flex-gap"><button type="button" class="btn btn-secondary" data-sy-discard>Buang</button>
            <button type="button" class="btn btn-primary" data-sy-save>Simpan semua</button></div>
        </div>`;
      bind();
      if (global.Responsive) Responsive.apply(root);
    }

    function datalists(groups) {
      if (!global.Topics) return '';
      return groups.map(g => `<datalist id="${listId(g.name)}">${Topics.topicsOf(g.name).map(t => `<option value="${esc(t.name)}"></option>`).join('')}</datalist>`).join('');
    }
    function listId(subtest) { return 'syT_' + (stMeta(subtest).code || String(subtest).replace(/[^A-Za-z0-9]/g, '')).slice(0, 20); }

    function groupHtml(g) {
      const m = stMeta(g.name);
      const can = DB.canEditSyllabus(user, g.name, null) || editableSubtests(user).includes(g.name);
      const closed = st.collapsed.has(g.name);
      const courses = coursesOfSubtest(g.name);
      return `<tbody class="sy-group ${closed ? 'is-closed' : ''}" data-sy-group="${esc(g.name)}">
        <tr class="sy-ghead"><th colspan="8" scope="rowgroup">
          <div class="sy-ghead-in">
            <button type="button" class="sy-gtoggle" data-sy-collapse="${esc(g.name)}" aria-expanded="${!closed}" aria-label="${closed ? 'Buka' : 'Tutup'} ${esc(m.short)}">${closed ? '▸' : '▾'}</button>
            <span class="sy-gname">${m.icon} <strong>${esc(m.short)}</strong> <span>${esc(g.name)}</span></span>
            <span class="sy-gmeta ${g.rows.length ? '' : 'is-empty'}">${g.rows.length ? g.rows.length + ' baris' : 'belum ada rencana'} • ${courses.length} kelas aktif</span>
            ${can ? `<span class="sy-gacts">
              <button type="button" class="btn btn-sm btn-ghost" data-sy-fill="${esc(g.name)}" ${global.Topics && Topics.topicsOf(g.name).length ? '' : 'disabled title="Subtest ini belum punya daftar Materi & Sub Materi"'}>⚡ Isi dari Materi</button>
              <button type="button" class="btn btn-sm btn-secondary" data-sy-addin="${esc(g.name)}">+ Baris</button></span>` : '<span class="sy-lock" title="Hanya admin atau tutor subtest ini yang dapat menyunting">🔒 baca saja</span>'}
          </div></th></tr>
        ${closed ? '' : (g.rows.length ? g.rows.map(r => rowHtml(r)).join('') : (st.sub ? `<tr class="sy-row is-empty"><td colspan="8" class="sy-empty">Belum ada rencana untuk ${esc(m.short)}.${can ? ' Tambah baris atau isi dari Materi & Sub Materi.' : ''}</td></tr>` : ''))}
      </tbody>`;
    }

    function rowHtml(r) {
      const can = DB.canEditSyllabus(user, r.subtest, r.courseId || null);
      const dis = can ? '' : 'disabled';
      const removed = r.id && st.removed.has(r.id);
      const dirty = r.id ? st.drafts.has(r.key) : true;
      const err = st.errors.get(r.key);
      const course = r.courseId ? DB.getCourse(r.courseId) : null;
      const courses = coursesOfSubtest(r.subtest);
      const ranges = (course ? [course] : courses).map(c => ({ c, r: DB.courseWeekRange(c, Number(r.week)) })).filter(x => x.r);
      const tutors = (r.teacherIds || []).map(id => DB.getUser(id)).filter(Boolean);
      const subs = global.Topics ? (() => { const t = Topics.topicsOf(r.subtest).find(x => x.name.toLowerCase() === norm(r.title).toLowerCase()); return t ? Topics.subsOf(t.id) : []; })() : [];
      let run = '<span class="muted small">—</span>';
      if (r.id && !st.drafts.has(r.key)) {
        const rec = DB.getMaterialPlan(r.id);
        const pr = rec ? DB.materialPlanProgress(rec) : [];
        if (pr.length) {
          const done = pr.filter(x => x.state === 'done').length;
          run = `<div class="sy-run"><span class="sy-run-n">${done}/${pr.length}</span>${pr.slice(0, 6).map(x => {
            const lbl = (x.course.mainClasses || [])[0] || DB.courseTitle(x.course);
            const tip = `${DB.courseTitle(x.course)}: ${x.state === 'done' ? 'sudah terlaksana' : (x.state === 'planned' ? 'sudah dijadwalkan' : 'belum dijadwalkan')}${x.range ? ' • minggu ' + r.week + ' = ' + shortRange(x.range) : ''}`;
            return `<span class="sy-dot is-${x.state}" title="${esc(tip)}">${esc(String(lbl).replace(/^Kelas\s+/i, ''))}</span>`;
          }).join('')}${pr.length > 6 ? `<span class="sy-dot">+${pr.length - 6}</span>` : ''}</div>`;
        } else run = '<span class="muted small">Belum ada kelas</span>';
      }
      return `<tr class="sy-row ${dirty ? 'is-dirty' : ''} ${removed ? 'is-removed' : ''} ${err ? 'is-invalid' : ''} ${can ? '' : 'is-locked'}" data-sy-key="${esc(r.key)}">
        <td data-label="Minggu" class="sy-c-week"><input class="sy-in" type="number" min="1" max="60" step="1" data-f="week" value="${esc(r.week)}" ${dis} aria-label="Minggu ke-" />
          <span class="sy-hint" title="${esc(ranges.map(x => `${DB.courseTitle(x.c)}: ${shortRange(x.r)}`).join('\n'))}">${ranges.length === 1 ? esc(shortRange(ranges[0].r)) : (ranges.length ? `${ranges.length} kelas` : '')}</span></td>
        <td data-label="Materi"><input class="sy-in sy-in-title" data-f="title" maxlength="80" list="${listId(r.subtest)}" value="${esc(r.title)}" placeholder="Nama materi" ${dis} aria-label="Nama materi" autocomplete="off" /></td>
        <td data-label="Sub materi"><input class="sy-in" data-f="subtopicName" maxlength="80" list="syS_${esc(r.key)}" value="${esc(r.subtopicName)}" placeholder="opsional" ${dis} aria-label="Sub materi" autocomplete="off" />
          <datalist id="syS_${esc(r.key)}">${subs.map(x => `<option value="${esc(x.name)}"></option>`).join('')}</datalist></td>
        <td data-label="Tutor"><button type="button" class="sy-tutors" data-sy-tutors="${esc(r.key)}" ${dis} aria-haspopup="true" aria-label="Pilih tutor">
          ${tutors.length ? tutors.slice(0, 3).map(t => `<span class="sy-av" title="${esc(t.name)}">${esc(UI.initials(t.name))}</span>`).join('') + `<span class="sy-tnames">${esc(tutors.map(t => firstName(t.name)).join(', '))}</span>` : '<span class="muted">Pilih tutor</span>'}</button></td>
        <td data-label="Berlaku untuk"><select class="sy-in" data-f="courseId" ${dis} aria-label="Berlaku untuk">
          <option value="">Semua kelas ${esc(stMeta(r.subtest).short)} (${courses.length})</option>
          ${courses.map(c => `<option value="${esc(c.id)}" ${r.courseId === c.id ? 'selected' : ''}>${esc(DB.courseTitle(c))}</option>`).join('')}
          ${course && !courses.some(c => c.id === course.id) ? `<option value="${esc(course.id)}" selected>${esc(DB.courseTitle(course))}</option>` : ''}
        </select></td>
        <td data-label="Catatan"><input class="sy-in" data-f="note" maxlength="300" value="${esc(r.note)}" placeholder="opsional" ${dis} aria-label="Catatan" /></td>
        <td data-label="Pelaksanaan">${run}</td>
        <td class="sy-c-act">${can ? (removed
          ? `<button type="button" class="btn btn-sm btn-ghost" data-sy-act="undel" data-key="${esc(r.key)}">Batal hapus</button>`
          : UI.actionMenu([
            { label: 'Duplikat ke minggu berikutnya', icon: '⧉', attrs: `data-sy-act="dup" data-key="${esc(r.key)}"` },
            { label: 'Sisipkan baris di bawah', icon: '↳', attrs: `data-sy-act="ins" data-key="${esc(r.key)}"` },
            r.id && st.drafts.has(r.key) ? { label: 'Kembalikan seperti tersimpan', icon: '↺', attrs: `data-sy-act="revert" data-key="${esc(r.key)}"` } : null,
            { label: r.id ? 'Hapus' : 'Buang baris baru', icon: '🗑️', danger: true, attrs: `data-sy-act="del" data-key="${esc(r.key)}"` }
          ], 'Aksi baris')) : '<span class="sy-lock" title="Hanya admin atau tutor yang mengampu">🔒</span>'}
          ${err ? `<div class="sy-err" role="alert">${esc(err)}</div>` : ''}</td>
      </tr>`;
    }

    /* ---------- pengubahan draf ---------- */
    const rowByKey = (key) => allRows(st).find(r => r.key === key);
    function setField(key, f, v) {
      const created = st.created.find(r => r.key === key);
      if (created) { created[f] = v; return; }
      const base = DB.getMaterialPlan(key);
      if (!base) return;
      const draft = Object.assign({}, st.drafts.get(key) || {}, { [f]: v });
      const orig = rowFromRec(base);
      const same = Object.keys(draft).every(k => JSON.stringify(draft[k]) === JSON.stringify(orig[k]));
      if (same) st.drafts.delete(key); else st.drafts.set(key, draft);
    }
    function repaintRow(key, focusField) {
      const tr = root.querySelector(`[data-sy-key="${CSS.escape(key)}"]`);
      const r = rowByKey(key);
      if (!tr || !r) { paint(); return; }
      const tmp = document.createElement('tbody');
      tmp.innerHTML = rowHtml(r);
      const fresh = tmp.firstElementChild;
      tr.replaceWith(fresh);
      if (focusField) { const el = fresh.querySelector(`[data-f="${focusField}"]`); if (el) el.focus(); }
      refreshBar();
    }
    function refreshBar() {
      const n = dirtyCount(st);
      guardUnload(n > 0);
      const bar = root.querySelector('.sy-savebar');
      if (!bar) return;
      bar.hidden = !n;
      bar.classList.toggle('is-on', !!n);
      bar.querySelector('strong').textContent = n;
    }
    function addRow(subtest, after) {
      const tutors = user.role === 'guru' ? [user.id] : [];
      const ref = after || null;
      const r = { key: 'new:' + (++seq), id: null, subtest, courseId: ref ? ref.courseId : '', week: ref ? Math.min(60, Number(ref.week) + 1) : nextWeek(st, subtest),
        title: '', subtopicName: '', teacherIds: ref ? (ref.teacherIds || []).slice() : tutors, note: '', isNew: true };
      st.created.push(r);
      st.collapsed.delete(subtest);
      return r;
    }

    /* ---------- simpan ---------- */
    function saveAll() {
      st.errors.clear();
      let saved = 0, removed = 0, linked = 0;
      st.removed.forEach(id => {
        try { DB.deleteMaterialPlan(id, user); removed++; st.removed.delete(id); st.drafts.delete(id); } catch (e) { st.errors.set(id, e.message); }
      });
      const todo = [...st.drafts.keys()].map(k => rowByKey(k)).filter(Boolean).concat(st.created.slice());
      todo.forEach(r => {
        if (!norm(r.title)) { if (r.isNew && !norm(r.note)) { st.created = st.created.filter(x => x !== r); return; } st.errors.set(r.key, 'Nama materi wajib diisi.'); return; }
        const prev = r.id ? DB.getMaterialPlan(r.id) : null;
        try {
          const rec = DB.saveMaterialPlan({ id: r.id || undefined, subtest: r.subtest, courseId: r.courseId || null, week: r.week, title: r.title,
            subtopicName: r.subtopicName, teacherIds: r.teacherIds, note: r.note, topicId: prev ? prev.topicId : null, subtopicId: prev ? prev.subtopicId : null }, user);
          linked += DB.linkMaterialPlanToSessions(rec, user, prev ? DB.materialPlanLabel(prev) : '');
          saved++;
          if (r.id) st.drafts.delete(r.key); else st.created = st.created.filter(x => x !== r);
        } catch (e) { st.errors.set(r.key, e.message); }
      });
      const failed = st.errors.size;
      if (saved || removed) UI.toast(`${saved ? saved + ' baris disimpan' : ''}${saved && removed ? ', ' : ''}${removed ? removed + ' dihapus' : ''}${linked ? `; ${linked} pertemuan ikut diperbarui` : ''}.`, 'success');
      if (failed) UI.toast(`${failed} baris belum tersimpan. Periksa tanda merah.`, 'error');
      else if (!saved && !removed) UI.toast('Tidak ada perubahan untuk disimpan.', 'info');
      paint();
    }

    /* ---------- dialog: isi dari Materi & Sub Materi ---------- */
    function openFill(subtest) {
      const topics = Topics.topicsOf(subtest);
      const have = new Set(allRows(st).filter(r => r.subtest === subtest).map(r => (norm(r.title) + '|' + norm(r.subtopicName)).toLowerCase()));
      const start = nextWeek(st, subtest);
      const m = stMeta(subtest);
      UI.modal.open(`Isi Rencana ${m.short} dari Materi`, `
        <form id="syFill" class="form">
          <p class="muted small" style="margin-top:0;">Baris baru ditambahkan sebagai draf. Periksa minggu & tutornya, lalu tekan <strong>Simpan semua</strong>.</p>
          <fieldset class="form-group sy-fill-mode"><legend>Satu baris untuk</legend>
            <label><input type="radio" name="mode" value="topic" checked /> setiap materi (${topics.length})</label>
            <label><input type="radio" name="mode" value="sub" /> setiap sub materi (${topics.reduce((n, t) => n + Math.max(1, Topics.subsOf(t.id).length), 0)})</label>
          </fieldset>
          <div class="form-row">
            <div class="form-group"><label for="syFillWeek">Mulai minggu ke-</label><input id="syFillWeek" type="number" min="1" max="60" value="${start}" /></div>
            <div class="form-group"><label for="syFillStep">Minggu per baris</label><select id="syFillStep"><option value="1">1 baris tiap minggu</option><option value="0">semua di minggu yang sama</option></select></div>
          </div>
          <p class="muted small">Materi yang sudah ada di rencana ${esc(m.short)} dilewati.</p>
          <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-secondary" data-close>Batal</button><button type="submit" class="btn btn-primary">Tambahkan</button></div>
        </form>`);
      const f = document.getElementById('syFill');
      f.querySelector('[data-close]').addEventListener('click', () => UI.modal.close());
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const mode = f.querySelector('[name="mode"]:checked').value;
        let week = Math.max(1, Math.min(60, Math.round(Number(f.querySelector('#syFillWeek').value)) || start));
        const step = Number(f.querySelector('#syFillStep').value);
        let added = 0;
        topics.forEach(t => {
          const subs = mode === 'sub' ? Topics.subsOf(t.id) : [];
          (subs.length ? subs.map(x => x.name) : ['']).forEach(sn => {
            if (have.has((t.name + '|' + sn).toLowerCase()) || week > 60) return;
            const r = addRow(subtest);
            Object.assign(r, { week, title: t.name, subtopicName: sn });
            added++;
            week += step;
          });
        });
        UI.modal.close();
        UI.toast(added ? `${added} baris draf ditambahkan untuk ${m.short}.` : 'Semua materi sudah ada di rencana.', added ? 'success' : 'info');
        paint();
      });
    }

    /* ---------- pemilih tutor (popover) ---------- */
    let pop = null;
    function closePop() { if (pop) { pop.remove(); pop = null; document.removeEventListener('pointerdown', outside, true); } }
    function outside(e) { if (pop && !pop.contains(e.target) && !e.target.closest('[data-sy-tutors]')) closePop(); }
    function openTutors(btn) {
      closePop();
      const key = btn.dataset.syTutors;
      const r = rowByKey(key);
      if (!r) return;
      const list = tutorChoices(r);
      const sel = new Set(r.teacherIds || []);
      pop = document.createElement('div');
      pop.className = 'sy-pop';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Pilih tutor');
      pop.innerHTML = list.length
        ? `<div class="sy-pop-h">Tutor ${esc(r.courseId ? 'kelas ini' : stMeta(r.subtest).short)} <small>maks. 6</small></div>
          <div class="sy-pop-list">${list.map(t => `<label><input type="checkbox" value="${esc(t.id)}" ${sel.has(t.id) ? 'checked' : ''} /><span class="sy-av">${esc(UI.initials(t.name))}</span>${esc(t.name)}</label>`).join('')}</div>
          <div class="sy-pop-f"><button type="button" class="btn btn-sm btn-primary" data-ok>Selesai</button></div>`
        : `<p class="muted small">Belum ada tutor yang mengampu ${esc(stMeta(r.subtest).short)}. Atur subtest tutor di Data Tutor atau tetapkan tutor kelas.</p>`;
      document.body.appendChild(pop);
      const rect = btn.getBoundingClientRect();
      const w = Math.min(300, innerWidth - 16);
      pop.style.width = w + 'px';
      pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, rect.left)) + 'px';
      const below = rect.bottom + 6;
      pop.style.top = (below + pop.offsetHeight > innerHeight - 8 ? Math.max(8, rect.top - pop.offsetHeight - 6) : below) + 'px';
      const apply = () => {
        const ids = [...pop.querySelectorAll('input:checked')].map(x => x.value).slice(0, 6);
        setField(key, 'teacherIds', ids);
        closePop();
        repaintRow(key);
        const nb = root.querySelector(`[data-sy-tutors="${CSS.escape(key)}"]`);
        if (nb) nb.focus();
      };
      pop.querySelectorAll('input').forEach(cb => cb.addEventListener('change', () => {
        if (pop.querySelectorAll('input:checked').length > 6) { cb.checked = false; UI.toast('Maksimal 6 tutor per baris.', 'info'); }
      }));
      const ok = pop.querySelector('[data-ok]');
      if (ok) ok.addEventListener('click', apply);
      pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closePop(); btn.focus(); } if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); apply(); } });
      setTimeout(() => { const f = pop && pop.querySelector('input'); if (f) f.focus(); document.addEventListener('pointerdown', outside, true); }, 0);
    }

    /* ---------- impor & ekspor ---------- */
    function exportXlsx() {
      const rows = DB.getMaterialPlans();
      const head = ['Subtest', 'Minggu', 'Materi', 'Sub Materi', 'Tutor', 'Berlaku untuk', 'Catatan', 'Terlaksana'];
      const data = rows.map(m => {
        const c = m.courseId ? DB.getCourse(m.courseId) : null;
        const pr = DB.materialPlanProgress(m);
        return [m.subtest, m.week, m.title, m.subtopicName || '', (m.teacherIds || []).map(id => (DB.getUser(id) || {}).name).filter(Boolean).join(', '),
          c ? DB.courseTitle(c) : 'Semua kelas', m.note || '', pr.length ? `${pr.filter(x => x.state === 'done').length}/${pr.length}` : ''];
      });
      const stamp = DB.nowParts().ymd;
      if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet([head].concat(data));
        ws['!cols'] = [{ wch: 30 }, { wch: 8 }, { wch: 30 }, { wch: 28 }, { wch: 26 }, { wch: 26 }, { wch: 30 }, { wch: 11 }];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Rencana Materi');
        XLSX.writeFile(wb, `rencana_materi_${stamp}.xlsx`);
      } else {
        const csv = [head].concat(data).map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
        a.download = `rencana_materi_${stamp}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
      UI.toast(`${rows.length} baris diekspor.`, 'success');
    }
    async function importFile(file) {
      let table;
      try { table = await Office.readTableFile(file); } catch (e) { UI.toast(e.message, 'error'); return; }
      if (!table || table.length < 2) { UI.toast('Berkas kosong atau tanpa baris data.', 'error'); return; }
      const key = (h) => DataSearch.norm(h).replace(/\s+/g, '');
      const head = table[0].map(key);
      const col = (...names) => head.findIndex(h => names.includes(h));
      const iSub = col('subtest', 'mapel'), iWeek = col('minggu', 'mingguke', 'week'), iTitle = col('materi', 'namamateri', 'topik');
      const iSubm = col('submateri', 'subbab', 'subtopik'), iTutor = col('tutor', 'pengajar', 'namatutor'), iScope = col('berlakuuntuk', 'berlaku', 'kelas'), iNote = col('catatan', 'keterangan');
      if (iSub < 0 || iTitle < 0) { UI.toast('Kolom "Subtest" dan "Materi" wajib ada di baris pertama.', 'error'); return; }
      const users = DB.getUsers().filter(u => u.role === 'guru');
      let added = 0, skipped = 0;
      table.slice(1, 2001).forEach(row => {
        const cell = (i) => (i >= 0 ? norm(row[i]) : '');
        const sub = DB.resolveSubjectNames(cell(iSub))[0];
        if (!sub || !DB.SUBTEST_NAMES.includes(sub) || !cell(iTitle) || !editableSubtests(user).includes(sub)) { if (row.some(v => norm(v))) skipped++; return; }
        const scope = cell(iScope);
        const course = scope && !/^semua/i.test(scope) ? coursesOfSubtest(sub).find(c => DB.courseTitle(c).toLowerCase() === scope.toLowerCase()) : null;
        const tutors = cell(iTutor).split(/\s*[,;]\s*/).filter(Boolean).map(nm => users.find(u => u.name.toLowerCase() === nm.toLowerCase())).filter(Boolean).map(u => u.id);
        const r = addRow(sub);
        Object.assign(r, { week: Math.max(1, Math.min(60, Math.round(Number(cell(iWeek))) || r.week)), title: cell(iTitle).slice(0, 80), subtopicName: cell(iSubm).slice(0, 80),
          courseId: course ? course.id : '', teacherIds: tutors.length ? tutors.slice(0, 6) : r.teacherIds, note: cell(iNote).slice(0, 300) });
        added++;
      });
      UI.toast(`${added} baris dari berkas ditambahkan sebagai draf${skipped ? `, ${skipped} baris dilewati (subtest/materi kosong atau bukan subtest Anda)` : ''}. Periksa lalu Simpan semua.`, added ? 'success' : 'info');
      paint();
    }

    /* ---------- pengikatan ---------- */
    function bind() {
      const q = root.querySelector('[data-sy-q]');
      let qt = null;
      q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { st.q = q.value.trim(); paint(); const f = root.querySelector('[data-sy-q]'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }, 220); });
      root.querySelectorAll('[data-sy-sub]').forEach(b => b.addEventListener('click', () => { st.sub = b.dataset.sySub; paint(); }));
      root.querySelector('[data-sy-tutor]').addEventListener('change', (e) => { st.tutor = e.target.value; paint(); });
      root.querySelector('[data-sy-scope]').addEventListener('change', (e) => { st.scope = e.target.value; paint(); });
      root.querySelector('[data-sy-add]').addEventListener('click', () => {
        const eds = editableSubtests(user);
        const sub = st.sub && eds.includes(st.sub) ? st.sub : eds[0];
        if (!sub) return;
        const r = addRow(sub);
        paint();
        focusRow(r.key, 'title');
      });
      root.querySelector('[data-sy-export]').addEventListener('click', exportXlsx);
      root.querySelector('[data-sy-import]').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importFile(f); });
      root.querySelector('[data-sy-full]').addEventListener('click', () => toggleFull());
      const save = root.querySelector('[data-sy-save]');
      if (save) save.addEventListener('click', saveAll);
      const discard = root.querySelector('[data-sy-discard]');
      if (discard) discard.addEventListener('click', () => {
        if (!UI.confirmDialog(`Buang ${dirtyCount(st)} perubahan yang belum disimpan?`)) return;
        st.drafts.clear(); st.created = []; st.removed.clear(); st.errors.clear();
        paint();
      });
      root.querySelectorAll('[data-sy-collapse]').forEach(b => b.addEventListener('click', () => {
        const nm = b.dataset.syCollapse;
        if (st.collapsed.has(nm)) st.collapsed.delete(nm); else st.collapsed.add(nm);
        paint();
      }));
      root.querySelectorAll('[data-sy-addin]').forEach(b => b.addEventListener('click', () => { const r = addRow(b.dataset.syAddin); paint(); focusRow(r.key, 'title'); }));
      root.querySelectorAll('[data-sy-fill]').forEach(b => b.addEventListener('click', () => openFill(b.dataset.syFill)));
      const table = root.querySelector('.sy-table');
      table.addEventListener('input', (e) => {
        const el = e.target.closest('[data-f]');
        const tr = el && el.closest('[data-sy-key]');
        if (!tr || el.tagName === 'SELECT') return;
        const f = el.dataset.f;
        setField(tr.dataset.syKey, f, f === 'week' ? Math.round(Number(el.value)) || '' : el.value);
        tr.classList.add('is-dirty');
        refreshBar();
        if (f === 'title' && global.Topics) {
          const r = rowByKey(tr.dataset.syKey);
          const t = r && Topics.topicsOf(r.subtest).find(x => x.name.toLowerCase() === norm(el.value).toLowerCase());
          const dl = tr.querySelector('datalist');
          if (dl) dl.innerHTML = (t ? Topics.subsOf(t.id) : []).map(x => `<option value="${esc(x.name)}"></option>`).join('');
        }
      });
      table.addEventListener('change', (e) => {
        const el = e.target.closest('[data-f]');
        const tr = el && el.closest('[data-sy-key]');
        if (!tr) return;
        if (el.dataset.f === 'courseId') {
          const key = tr.dataset.syKey;
          setField(key, 'courseId', el.value);
          // Tutor baris khusus kelas harus tutor kelas itu.
          const r = rowByKey(key);
          const allowed = new Set(tutorChoices(r).map(t => t.id));
          setField(key, 'teacherIds', (r.teacherIds || []).filter(id => allowed.has(id)));
          repaintRow(key, 'courseId');
        } else if (el.dataset.f === 'week') {
          // Rentang tanggal minggu itu diperbarui tanpa menggambar ulang baris (fokus tetap).
          const r = rowByKey(tr.dataset.syKey);
          const c = r.courseId ? [DB.getCourse(r.courseId)].filter(Boolean) : coursesOfSubtest(r.subtest);
          const ranges = c.map(x => ({ c: x, r: DB.courseWeekRange(x, Number(r.week)) })).filter(x => x.r);
          const hint = tr.querySelector('.sy-hint');
          if (hint) {
            hint.textContent = ranges.length === 1 ? shortRange(ranges[0].r) : (ranges.length ? `${ranges.length} kelas` : '');
            hint.title = ranges.map(x => `${DB.courseTitle(x.c)}: ${shortRange(x.r)}`).join('\n');
          }
        }
      });
      table.addEventListener('keydown', (e) => {
        const el = e.target.closest('.sy-in');
        const tr = el && el.closest('[data-sy-key]');
        if (!tr) return;
        if (e.key === 'Enter' && el.tagName === 'INPUT') {
          e.preventDefault();
          const rowsEl = [...root.querySelectorAll('.sy-row[data-sy-key]')];
          const next = rowsEl[rowsEl.indexOf(tr) + (e.shiftKey ? -1 : 1)];
          const t = next && next.querySelector(`[data-f="${el.dataset.f}"]`);
          if (t) t.focus();
        } else if (e.key === 'Escape') {
          const base = DB.getMaterialPlan(tr.dataset.syKey);
          if (!base) return;
          e.preventDefault();
          const f = el.dataset.f;
          setField(tr.dataset.syKey, f, rowFromRec(base)[f]);
          repaintRow(tr.dataset.syKey, f);
        }
      });
      table.addEventListener('click', (e) => {
        const tb = e.target.closest('[data-sy-tutors]');
        if (tb) { openTutors(tb); return; }
        const act = e.target.closest('[data-sy-act]');
        if (!act) return;
        const d = act.closest('details'); if (d) d.open = false;
        const key = act.dataset.key;
        const r = rowByKey(key);
        if (!r) return;
        const kind = act.dataset.syAct;
        if (kind === 'dup' || kind === 'ins') {
          const nr = addRow(r.subtest, r);
          if (kind === 'dup') Object.assign(nr, { title: r.title, subtopicName: r.subtopicName, note: r.note });
          else nr.week = r.week;
          paint();
          focusRow(nr.key, 'title');
        } else if (kind === 'revert') { st.drafts.delete(key); st.errors.delete(key); repaintRow(key); }
        else if (kind === 'del') {
          if (!r.id) { st.created = st.created.filter(x => x.key !== key); st.errors.delete(key); paint(); return; }
          st.removed.add(r.id); repaintRow(key);
        } else if (kind === 'undel') { st.removed.delete(r.id); repaintRow(key); }
      });
    }
    function focusRow(key, f) {
      const el = root.querySelector(`[data-sy-key="${CSS.escape(key)}"] [data-f="${f}"]`);
      if (el) { el.focus(); el.scrollIntoView({ block: 'nearest' }); }
    }
    function toggleFull(force) {
      st.full = force == null ? !st.full : force;
      root.classList.toggle('is-full', st.full);
      document.body.classList.toggle('sy-lock', st.full);
      const b = root.querySelector('[data-sy-full]');
      if (b) { b.textContent = st.full ? '⤡ Keluar layar penuh' : '⤢ Layar penuh'; b.setAttribute('aria-pressed', st.full); }
    }
    // Ctrl/Cmd+S menyimpan; Esc keluar layar penuh. Pendengar dilepas begitu halaman ditinggalkan.
    const onKey = (e) => {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveAll(); }
      else if (e.key === 'Escape' && st.full && !UI.modal.isOpen() && !pop && !e.target.closest('.sy-in')) toggleFull(false);
    };
    document.addEventListener('keydown', onKey);
  }
  /** Dipanggil dashboard saat pindah halaman. */
  function stop() { document.body.classList.remove('sy-lock'); document.querySelectorAll('.sy-pop').forEach(p => p.remove()); }

  /* =====================================================================
   * 2) Tab Rencana Materi di Ruang Kelas
   * ===================================================================*/
  function renderCourseTab(el, course, user) {
    const rows = DB.materialPlansForCourse(course.id);
    const now = DB.nowParts();
    const week = DB.courseWeekOf(course, now.ymd);
    const canContent = user.role === 'admin' || DB.courseTeacherIds(course).includes(user.id);
    const contentOf = (m) => {
      const lbl = DB.materialPlanLabel(m).toLowerCase();
      const t = String(m.title).toLowerCase();
      const hit = (list) => list.filter(x => x.materialPlanId === m.id || [lbl, t].includes(String(x.title || '').trim().toLowerCase())).length;
      return { mat: hit(DB.getMaterialsByCourse(course.id)), mod: hit(DB.getModulesByCourse(course.id)), tug: hit(DB.getAssignmentsByCourse(course.id)), rek: hit(DB.getRecordingsByCourse(course.id)) };
    };
    el.innerHTML = `<div class="card sy-course">
      <div class="card-header">${UI.secHead('📚', 'Rencana Materi Kelas Ini', week ? `hari ini minggu ke-${week} • ${rows.length} baris` : 'kelas belum dimulai')}
        <button type="button" class="btn btn-sm btn-secondary" data-syc-open>Buka Rencana Materi →</button></div>
      ${rows.length ? `<ol class="syc-list">${rows.map(m => {
        const pr = DB.materialPlanProgress(m).find(x => x.course.id === course.id) || { state: 'none', sessions: [] };
        const range = DB.courseWeekRange(course, Number(m.week));
        const tutors = (m.teacherIds || []).map(id => (DB.getUser(id) || {}).name).filter(Boolean);
        const c = contentOf(m);
        const past = range && range.to < now.ymd;
        return `<li class="syc-item ${Number(m.week) === week ? 'is-now' : ''} ${past ? 'is-past' : ''}">
          <div class="syc-week"><strong>${esc(m.week)}</strong><span>${esc(shortRange(range))}</span></div>
          <div class="syc-main">
            <div class="syc-title">${esc(m.title)}${m.subtopicName ? ` <span class="syc-sub">› ${esc(m.subtopicName)}</span>` : ''}${Number(m.week) === week ? ' <span class="badge badge-info">minggu ini</span>' : ''}${m.courseId ? ' <span class="badge badge-gray">khusus kelas ini</span>' : ''}</div>
            <div class="syc-meta">${tutors.length ? '👤 ' + esc(tutors.join(', ')) : '<span class="muted">tutor belum ditentukan</span>'}${m.note ? ' • ' + esc(m.note) : ''}</div>
            <div class="syc-chips">
              <span class="syc-state is-${pr.state}">${pr.state === 'done' ? '✓ terlaksana' : (pr.state === 'planned' ? '🗓 dijadwalkan' : 'belum dijadwalkan')}</span>
              ${c.mat ? `<span class="cs-chip ok">📄 ${c.mat} materi</span>` : ''}${c.mod ? `<span class="cs-chip ok">📘 ${c.mod} modul</span>` : ''}${c.tug ? `<span class="cs-chip ok">📝 ${c.tug} tugas</span>` : ''}${c.rek ? `<span class="cs-chip ok">🎥 ${c.rek} rekaman</span>` : ''}
            </div>
          </div>
          ${canContent && global.ContentEditor ? `<div class="syc-acts">${UI.actionMenu([
            { label: 'Buat materi', icon: '📄', attrs: `data-syc-make="material" data-plan="${esc(m.id)}"` },
            { label: 'Buat modul', icon: '📘', attrs: `data-syc-make="module" data-plan="${esc(m.id)}"` },
            { label: 'Buat tugas', icon: '📝', attrs: `data-syc-make="assignment" data-plan="${esc(m.id)}"` },
            { label: 'Tambah rekaman', icon: '🎥', attrs: `data-syc-make="recording" data-plan="${esc(m.id)}"` }
          ], 'Buat konten dari materi ini')}</div>` : ''}
        </li>`;
      }).join('')}</ol>` : `<div class="empty"><div class="empty-icon">📚</div>Belum ada rencana materi untuk ${esc(stMeta(course.subtest).short)}. Susun di halaman Rencana Materi.</div>`}
    </div>`;
    el.querySelector('[data-syc-open]').addEventListener('click', () => {
      const st = stateOf(user);
      st.sub = course.subtest || '';
      Dashboard.navigate('rencana-materi');
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-syc-make]');
      if (!b) return;
      const d = b.closest('details'); if (d) d.open = false;
      const m = DB.getMaterialPlan(b.dataset.plan);
      if (!m) return;
      const prefill = { title: DB.materialPlanLabel(m), topicId: m.topicId || null, subtopicId: m.subtopicId || null, materialPlanId: m.id };
      const fn = { material: 'openMaterial', module: 'openModule', assignment: 'openAssignment', recording: 'openRecording' }[b.dataset.sycMake];
      ContentEditor[fn]({ user, course, prefill, onSaved: (r) => { if (r) renderCourseTab(el, course, user); } });
    });
    if (global.Effects) Effects.enhance(el);
    if (rows.length && global.Tour) Tour.feature('course-syllabus');
  }

  /* =====================================================================
   * 3) Pemilih materi untuk isian judul/materi (combobox, tetap bisa diketik)
   * ===================================================================*/
  let pickSeq = 0;
  /**
   * @param {HTMLInputElement} input
   * @param {{ courseId, onPick?(item) }} o
   */
  function attachPicker(input, o) {
    if (!input || input.__syPick) return;
    const listId = 'syPick' + (++pickSeq);
    input.__syPick = true;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', listId);
    input.removeAttribute('list');
    input.autocomplete = 'off';
    const wrap = document.createElement('div');
    wrap.className = 'syp';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const panel = document.createElement('div');
    panel.className = 'syp-panel';
    panel.id = listId;
    panel.setAttribute('role', 'listbox');
    panel.hidden = true;
    wrap.appendChild(panel);
    let items = [], active = -1;
    const choices = () => DB.materialChoices(typeof o.courseId === 'function' ? o.courseId() : o.courseId);
    function paint() {
      const q = DataSearch.norm(input.value);
      const all = choices();
      items = (q ? all.filter(it => DataSearch.matches(DataSearch.norm(it.label + ' ' + (it.tutors || []).join(' ') + (it.week ? ' minggu ' + it.week : '')), q)) : all).slice(0, 60);
      if (!items.length) { close(); return; }
      const plans = items.filter(it => it.kind === 'plan');
      const topics = items.filter(it => it.kind !== 'plan');
      let idx = -1;
      const opt = (it) => { idx++; return `<div class="syp-opt ${idx === active ? 'is-active' : ''} ${it.current ? 'is-now' : ''}" role="option" id="${listId}_${idx}" data-i="${idx}" aria-selected="${idx === active}">
        ${it.kind === 'plan' ? `<span class="syp-week">M${esc(it.week)}</span>` : `<span class="syp-week is-topic">${it.kind === 'sub' ? '›' : '•'}</span>`}
        <span class="syp-txt"><strong>${esc(it.name)}</strong>${it.sub ? ` <span>› ${esc(it.sub)}</span>` : ''}${it.current ? ' <em>minggu ini</em>' : ''}
          ${it.tutors && it.tutors.length ? `<small>${esc(it.tutors.map(firstName).join(', '))}</small>` : ''}</span></div>`; };
      const ordered = plans.concat(topics);
      items = ordered;
      panel.innerHTML = (plans.length ? `<div class="syp-h">Rencana Materi</div>${plans.map(opt).join('')}` : '')
        + (topics.length ? `<div class="syp-h">Materi & Sub Materi</div>${topics.map(opt).join('')}` : '')
        + '<div class="syp-foot">Ketik bebas untuk nama lain • ↑↓ pilih • Enter pakai</div>';
      panel.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }
    function close() { panel.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function choose(i) {
      const it = items[i];
      if (!it) return;
      input.value = it.label;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      close();
      if (typeof o.onPick === 'function') o.onPick(it);
    }
    input.addEventListener('focus', () => { if (!input.readOnly && !input.disabled) paint(); });
    input.addEventListener('input', (e) => { if (e.isTrusted) { active = -1; paint(); } });
    input.addEventListener('blur', () => setTimeout(close, 150));
    input.addEventListener('keydown', (e) => {
      if (panel.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { paint(); }
      if (panel.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        panel.querySelectorAll('.syp-opt').forEach(x => { const on = Number(x.dataset.i) === active; x.classList.toggle('is-active', on); x.setAttribute('aria-selected', on); if (on) x.scrollIntoView({ block: 'nearest' }); });
        input.setAttribute('aria-activedescendant', listId + '_' + active);
      } else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
    panel.addEventListener('mousedown', (e) => e.preventDefault());
    panel.addEventListener('click', (e) => { const x = e.target.closest('[data-i]'); if (x) choose(Number(x.dataset.i)); });
  }

  global.Syllabus = { render, renderCourseTab, attachPicker, stop };
})(window);
