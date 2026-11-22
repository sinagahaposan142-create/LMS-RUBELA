/* =====================================================================
 * js/syllabus.js — Rencana Materi (admin & tutor)
 * ---------------------------------------------------------------------
 *  1. Halaman penuh "Rencana Materi": daftar subtest di kiri, minggu-minggu subtest
 *     terpilih di kanan (materi, sub materi, cakupan kelas, tutor, pelaksanaan).
 *     Klik baris untuk menyunting di panel samping; tersimpan langsung, hapus bisa diurungkan.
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
  /** "8–14 Des", atau "29 Des – 4 Jan" bila berbeda bulan. */
  const shortRange = (r) => {
    if (!r) return '';
    const a = new Date(r.from + 'T00:00:00'), b = new Date(r.to + 'T00:00:00');
    return a.getMonth() === b.getMonth() ? `${a.getDate()}–${shortDate(r.to)}` : `${shortDate(r.from)} – ${shortDate(r.to)}`;
  };
  const firstName = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).join(' ');
  const stMeta = (name) => DB.subtestByName(name) || { name, short: name || '—', icon: '📘' };
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  /* =====================================================================
   * 1) Halaman penuh — satu subtest dalam satu waktu, dikelompokkan per minggu.
   *    Klik baris untuk menyunting di panel samping; perubahan langsung tersimpan
   *    (tanpa mode draf) dan hapus dapat diurungkan.
   * ===================================================================*/
  const states = new Map();
  function stateOf(user) {
    if (!states.has(user.id)) states.set(user.id, { sub: '', q: '', tutor: '', scope: '' });
    return states.get(user.id);
  }
  /** Subtest yang tampil: subtest LMS + subtest khusus yang dipakai kelas atau rencana. */
  function allSubtests() {
    const names = DB.SUBTEST_NAMES.slice();
    const add = (n) => { if (n && !names.includes(n)) names.push(n); };
    DB.getCourses().forEach(c => add(c.subtest));
    DB.getMaterialPlans().forEach(m => add(m.subtest));
    return names;
  }
  /** Boleh menambah baris di subtest ini (umum atau untuk salah satu kelasnya)? */
  const canAddIn = (user, sub) => DB.canEditSyllabus(user, sub, null) || DB.getCoursesByTeacher(user.id).some(c => c.subtest === sub);
  const coursesOfSubtest = (subtest) => DB.getCourses().filter(c => c.active !== false && c.subtest === subtest);
  /** Kelas yang boleh dipilih pada "Berlaku untuk" (tutor: hanya kelas yang diampu). */
  const scopeCourses = (user, sub) => coursesOfSubtest(sub).filter(c => user.role === 'admin' || DB.canEditMaterialPlans(user, c));
  /** Tutor yang dapat dipilih: tutor kelasnya, atau semua tutor subtestnya. */
  function tutorChoices(sub, courseId) {
    if (courseId) { const c = DB.getCourse(courseId); return c ? DB.courseTeachers(c) : []; }
    return DB.subtestTutors(sub);
  }
  const sameKey = (m) => [m.subtest, Number(m.week), m.courseId || '', norm(m.title).toLowerCase(), norm(m.subtopicName).toLowerCase()].join('|');
  /** Rentang tanggal sebuah minggu untuk sekumpulan kelas: satu rentang bila semua sama. */
  function weekRangeOf(courses, week) {
    const rs = courses.map(c => DB.courseWeekRange(c, week)).filter(Boolean);
    if (!rs.length) return { text: '', tip: '' };
    const same = rs.every(r => r.from === rs[0].from);
    return { text: same ? shortRange(rs[0]) : `${rs.length} kelas`, tip: courses.map(c => { const r = DB.courseWeekRange(c, week); return r ? `${DB.courseTitle(c)}: ${shortRange(r)}` : ''; }).filter(Boolean).join('\n'), range: same ? rs[0] : null };
  }

  function render(container, user) {
    const st = stateOf(user);
    container.innerHTML = '<div class="sy" data-sy></div>';
    const root = container.firstElementChild;
    let progress = new Map();
    paint();

    function matches(m) {
      if (st.tutor && !(m.teacherIds || []).includes(st.tutor)) return false;
      if (st.scope === 'all' && m.courseId) return false;
      if (st.scope && st.scope !== 'all' && m.courseId && m.courseId !== st.scope) return false;
      if (st.q) {
        const c = m.courseId ? DB.getCourse(m.courseId) : null;
        const hay = DataSearch.norm([m.title, m.subtopicName, m.note, c ? DB.courseTitle(c) : 'semua kelas',
          (m.teacherIds || []).map(id => (DB.getUser(id) || {}).name).join(' '), 'minggu ' + m.week].join(' '));
        if (!DataSearch.matches(hay, st.q)) return false;
      }
      return true;
    }

    function paint() {
      const subs = allSubtests();
      const plans = DB.getMaterialPlans();
      if (!st.sub || !subs.includes(st.sub)) st.sub = subs.find(n => plans.some(m => m.subtest === n)) || subs.find(n => canAddIn(user, n)) || subs[0] || '';
      // Pelaksanaan dihitung sekali per gambar, bukan per baris/ketukan.
      progress = new Map(plans.map(m => [m.id, DB.materialPlanProgress(m)]));
      const sub = st.sub;
      const meta = stMeta(sub);
      const mine = plans.filter(m => m.subtest === sub);
      const shown = mine.filter(matches);
      const courses = coursesOfSubtest(sub);
      const scopeList = st.scope && st.scope !== 'all' ? courses.filter(c => c.id === st.scope) : courses;
      const can = canAddIn(user, sub);
      const today = DB.nowParts().ymd;
      const weeksNow = [...new Set(courses.map(c => DB.courseWeekOf(c, today)).filter(Boolean))];
      const cellsOf = (list) => list.flatMap(m => progress.get(m.id) || []);
      const pctOf = (list) => { const cs = cellsOf(list); return cs.length ? Math.round(cs.filter(x => x.state === 'done').length / cs.length * 100) : null; };
      const dupKeys = new Map();
      mine.forEach(m => dupKeys.set(sameKey(m), (dupKeys.get(sameKey(m)) || 0) + 1));
      const tutorIds = [...new Set(mine.flatMap(m => m.teacherIds || []))].map(id => DB.getUser(id)).filter(Boolean);
      const weeks = [...new Set(shown.map(m => Number(m.week)))].sort((a, b) => a - b);
      const pct = pctOf(mine);

      root.innerHTML = `
        <header class="sy-head">
          <div><h2>Rencana Materi</h2>
            <p>Materi tiap minggu per subtest. Menjadi pilihan "Materi" di Jadwal Kelas, Materi, Modul, Tugas, Rekaman, dan Whiteboard.</p></div>
          <div class="sy-head-acts">
            <label class="btn btn-sm btn-secondary sy-file" title="Impor dari Excel atau CSV">Impor<input type="file" accept=".xlsx,.xls,.csv" data-sy-import hidden /></label>
            <button type="button" class="btn btn-sm btn-secondary" data-sy-export>Ekspor Excel</button>
          </div>
        </header>
        <div class="sy-body">
          <nav class="sy-rail" aria-label="Subtest">${subs.map(n => {
            const m = stMeta(n);
            const list = plans.filter(x => x.subtest === n);
            const p = pctOf(list);
            return `<button type="button" class="sy-rl ${n === sub ? 'is-on' : ''}" data-sy-sub="${esc(n)}" aria-current="${n === sub}" title="${esc(n)}">
              <span class="sy-rl-ic" aria-hidden="true">${m.icon}</span><span class="sy-rl-t"><strong>${esc(m.short)}</strong><small>${list.length ? `${list.length} minggu${p != null ? ` • ${p}% terlaksana` : ''}` : 'belum ada'}</small></span>
              ${list.length && p != null ? `<span class="sy-rl-bar" aria-hidden="true"><i style="width:${p}%"></i></span>` : ''}</button>`;
          }).join('')}</nav>
          <section class="sy-main" aria-label="Rencana ${esc(meta.short)}">
            <div class="sy-mhead">
              <div class="sy-mtitle"><span class="sy-mic" aria-hidden="true">${meta.icon}</span>
                <div><h3>${esc(sub)}</h3>
                  <p>${mine.length} baris • ${courses.length} kelas aktif${weeksNow.length ? ` • sekarang minggu ke-${weeksNow.join(', ')}` : ''}${pct != null ? ` • ${pct}% terlaksana` : ''}</p></div></div>
              ${can ? `<div class="sy-mact">
                <button type="button" class="btn btn-sm btn-secondary" data-sy-fill ${global.Topics && Topics.topicsOf(sub).length ? '' : 'disabled title="Subtest ini belum punya daftar Materi & Sub Materi"'}>Isi dari Materi</button>
                <button type="button" class="btn btn-sm btn-primary" data-sy-new>+ Tambah materi</button></div>`
                : '<span class="sy-ro" title="Hanya admin atau tutor subtest ini yang dapat menyunting">Baca saja</span>'}
            </div>
            <div class="sy-tools">
              <input type="search" class="input" data-sy-q placeholder="Cari materi, sub materi, catatan…" value="${esc(st.q)}" aria-label="Cari rencana materi" />
              <select class="input" data-sy-tutor aria-label="Filter tutor"><option value="">Semua tutor</option>${tutorIds.map(u => `<option value="${esc(u.id)}" ${st.tutor === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
              <select class="input" data-sy-scope aria-label="Filter kelas">
                <option value="">Semua baris</option>
                <option value="all" ${st.scope === 'all' ? 'selected' : ''}>Hanya "semua kelas"</option>
                ${courses.map(c => `<option value="${esc(c.id)}" ${st.scope === c.id ? 'selected' : ''}>Untuk ${esc(DB.courseTitle(c))}</option>`).join('')}
              </select>
            </div>
            ${weeks.length ? `<ol class="sy-weeks">${weeks.map(w => weekHtml(w, shown.filter(m => Number(m.week) === w), scopeList, weeksNow, dupKeys, can)).join('')}</ol>`
              : `<div class="sy-empty">${mine.length ? 'Tidak ada baris yang cocok dengan pencarian atau filter.'
                : `<strong>Belum ada rencana untuk ${esc(meta.short)}.</strong>${can ? `<span>Tambah materi per minggu, atau isi otomatis dari daftar Materi & Sub Materi.</span>` : ''}`}</div>`}
          </section>
        </div>`;
      bind();
      if (global.Responsive) Responsive.apply(root);
    }

    function weekHtml(w, list, scopeList, weeksNow, dupKeys, can) {
      const r = weekRangeOf(scopeList, w);
      const now = weeksNow.length === 1 && weeksNow[0] === w;
      const past = r.range && r.range.to < DB.nowParts().ymd;
      return `<li class="sy-week ${now ? 'is-now' : ''} ${past ? 'is-past' : ''}">
        <div class="sy-wk"><span class="sy-wk-l">Minggu</span><span class="sy-wk-n">${w}</span>${r.text ? `<span class="sy-wk-d" title="${esc(r.tip)}">${esc(r.text)}</span>` : ''}${now ? '<span class="sy-wk-now">minggu ini</span>' : ''}
          ${can ? `<button type="button" class="sy-wk-add" data-sy-new data-week="${w}" aria-label="Tambah materi di minggu ${w}" title="Tambah materi di minggu ${w}">+</button>` : ''}</div>
        <div class="sy-items">${list.map(m => itemHtml(m, dupKeys)).join('')}</div>
      </li>`;
    }

    function itemHtml(m, dupKeys) {
      const course = m.courseId ? DB.getCourse(m.courseId) : null;
      const editable = DB.canEditSyllabus(user, m.subtest, m.courseId || null);
      const tutors = (m.teacherIds || []).map(id => DB.getUser(id)).filter(Boolean);
      const pr = progress.get(m.id) || [];
      const done = pr.filter(x => x.state === 'done').length;
      const dup = (dupKeys.get(sameKey(m)) || 0) > 1;
      return `<article class="sy-item ${editable ? 'is-edit' : ''}" data-sy-id="${esc(m.id)}" ${editable ? `tabindex="0" role="button" aria-label="Sunting ${esc(DB.materialPlanLabel(m))}"` : ''}>
        <div class="sy-it-main">
          <div class="sy-it-title"><strong>${esc(m.title)}</strong>${m.subtopicName ? `<span>${esc(m.subtopicName)}</span>` : ''}${dup ? '<em class="sy-dup" title="Ada baris lain yang sama persis di minggu ini">ganda</em>' : ''}</div>
          ${m.note ? `<p class="sy-it-note">${esc(m.note)}</p>` : ''}
        </div>
        <div class="sy-it-meta">
          <span class="sy-scope ${course ? 'is-class' : ''}">${course ? esc(DB.courseTitle(course)) : 'Semua kelas'}</span>
          <span class="sy-tutors">${tutors.length ? tutors.slice(0, 3).map(t => `<span class="sy-av" title="${esc(t.name)}">${esc(UI.initials(t.name))}</span>`).join('') + `<span class="sy-tnames">${esc(tutors.map(t => firstName(t.name)).join(', '))}</span>` : '<span class="muted small">tutor belum ditentukan</span>'}</span>
        </div>
        <div class="sy-it-run" title="${esc(pr.map(x => `${DB.courseTitle(x.course)}: ${x.state === 'done' ? 'terlaksana' : (x.state === 'planned' ? 'dijadwalkan' : 'belum dijadwalkan')}`).join('\n'))}">
          ${pr.length ? `<span class="sy-run-n">${done}/${pr.length}</span><span class="sy-run-dots">${pr.slice(0, 8).map(x => `<i class="is-${x.state}"></i>`).join('')}</span>` : '<span class="muted small">belum ada kelas</span>'}
        </div>
        ${editable ? `<div class="sy-it-act">${UI.actionMenu([
          { label: 'Sunting', icon: '✎', attrs: `data-sy-act="edit" data-id="${esc(m.id)}"` },
          { label: 'Duplikat ke minggu berikutnya', icon: '⧉', attrs: `data-sy-act="dup" data-id="${esc(m.id)}"` },
          { label: 'Hapus', icon: '🗑', danger: true, attrs: `data-sy-act="del" data-id="${esc(m.id)}"` }
        ], 'Aksi')}</div>` : ''}
      </article>`;
    }

    /* ---------- panel sunting ---------- */
    let sheet = null;
    function closeSheet() { if (sheet) { sheet.remove(); sheet = null; document.body.classList.remove('sy-sheet-open'); } }
    function openSheet(rec, preset) {
      closeSheet();
      const p = preset || {};
      const sub = rec ? rec.subtest : (p.subtest || st.sub);
      const general = DB.canEditSyllabus(user, sub, null);
      const classes = scopeCourses(user, sub);
      if (!rec && !general && !classes.length) { UI.toast('Anda tidak mengampu kelas di subtest ini.', 'error'); return; }
      const d = {
        id: rec ? rec.id : null, subtest: sub, courseId: rec ? rec.courseId || '' : (p.courseId != null ? p.courseId : (general ? '' : classes[0].id)),
        week: rec ? Number(rec.week) : (p.week || nextWeek(sub)), title: rec ? rec.title : (p.title || ''), subtopicName: rec ? rec.subtopicName || '' : (p.subtopicName || ''),
        teacherIds: rec ? (rec.teacherIds || []).slice() : (p.teacherIds || (user.role === 'guru' ? [user.id] : [])), note: rec ? rec.note || '' : (p.note || '')
      };
      const meta = stMeta(sub);
      sheet = document.createElement('div');
      sheet.className = 'sy-sheet-wrap';
      sheet.innerHTML = `<div class="sy-sheet-bg" data-sy-close></div>
        <form class="sy-sheet form" role="dialog" aria-modal="true" aria-labelledby="sySheetT" novalidate>
          <header><div><span class="sy-sheet-sub">${meta.icon} ${esc(meta.short)}</span><h3 id="sySheetT">${rec ? 'Sunting materi' : 'Tambah materi'}</h3></div>
            <button type="button" class="icon-btn" data-sy-close aria-label="Tutup"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></header>
          <div class="sy-sheet-body">
            <div class="form-group"><label for="syWeek">Minggu ke-</label>
              <div class="sy-step"><button type="button" data-step="-1" aria-label="Minggu sebelumnya">−</button>
                <input id="syWeek" name="week" type="number" min="1" max="60" step="1" inputmode="numeric" required value="${esc(d.week)}" />
                <button type="button" data-step="1" aria-label="Minggu berikutnya">+</button></div>
              <div class="sy-hint" data-sy-range aria-live="polite"></div></div>
            <div class="form-group"><label for="syTitle">Materi</label>
              <input id="syTitle" name="title" maxlength="80" required list="syTopics" autocomplete="off" placeholder="mis. Persamaan kuadrat" value="${esc(d.title)}" />
              <datalist id="syTopics">${global.Topics ? Topics.topicsOf(sub).map(t => `<option value="${esc(t.name)}"></option>`).join('') : ''}</datalist></div>
            <div class="form-group"><label for="sySubt">Sub materi <span class="muted small">(opsional)</span></label>
              <input id="sySubt" name="subtopicName" maxlength="80" list="sySubs" autocomplete="off" value="${esc(d.subtopicName)}" />
              <datalist id="sySubs"></datalist></div>
            <div class="form-group"><label for="syScope">Berlaku untuk</label>
              <select id="syScope" name="courseId">
                ${general ? `<option value="">Semua kelas ${esc(meta.short)} (${coursesOfSubtest(sub).length})</option>` : ''}
                ${classes.map(c => `<option value="${esc(c.id)}" ${d.courseId === c.id ? 'selected' : ''}>${esc(DB.courseTitle(c))}</option>`).join('')}
                ${d.courseId && !classes.some(c => c.id === d.courseId) ? `<option value="${esc(d.courseId)}" selected>${esc(DB.courseTitle(DB.getCourse(d.courseId)))}</option>` : ''}
              </select></div>
            <fieldset class="form-group sy-tut-pick"><legend>Tutor <span class="muted small">maks. 6</span></legend><div data-sy-tuts></div></fieldset>
            <div class="form-group"><label for="syNote">Catatan <span class="muted small">(opsional)</span></label>
              <textarea id="syNote" name="note" maxlength="300" rows="2" placeholder="Tujuan, rujukan, atau pesan untuk tutor">${esc(d.note)}</textarea></div>
            <div class="sy-warn" data-sy-warn hidden></div>
            <div class="alert alert-error" data-sy-err hidden></div>
          </div>
          <footer>${rec ? '<button type="button" class="btn btn-ghost sy-del" data-sy-del>Hapus</button>' : ''}<span class="sy-sp"></span>
            <button type="button" class="btn btn-secondary" data-sy-close>Batal</button>
            ${rec ? '' : '<button type="button" class="btn btn-secondary" data-sy-more>Simpan & tambah lagi</button>'}
            <button type="submit" class="btn btn-primary">Simpan</button></footer>
        </form>`;
      document.body.appendChild(sheet);
      document.body.classList.add('sy-sheet-open');
      const f = sheet.querySelector('form');
      const $ = (sel) => sheet.querySelector(sel);
      const wk = $('#syWeek'), title = $('#syTitle'), subt = $('#sySubt'), scope = $('#syScope');
      const paintSubs = () => {
        const t = global.Topics && Topics.topicsOf(sub).find(x => x.name.toLowerCase() === norm(title.value).toLowerCase());
        $('#sySubs').innerHTML = (t ? Topics.subsOf(t.id) : []).map(x => `<option value="${esc(x.name)}"></option>`).join('');
      };
      const paintRange = () => {
        const w = Math.round(Number(wk.value));
        const list = scope.value ? coursesOfSubtest(sub).filter(c => c.id === scope.value) : coursesOfSubtest(sub);
        const r = w >= 1 && w <= 60 ? weekRangeOf(list, w) : null;
        $('[data-sy-range]').textContent = !(w >= 1 && w <= 60) ? 'Minggu 1–60.' : (r && r.text ? (r.range ? `${r.text}` : `${r.text}: ${r.tip.split('\n').slice(0, 2).join(' • ')}`) : 'Kelas belum punya tanggal mulai.');
        const same = DB.getMaterialPlans().filter(m => m.id !== d.id && m.subtest === sub && Number(m.week) === w && (m.courseId || '') === scope.value);
        const box = $('[data-sy-warn]');
        box.hidden = !same.length;
        box.innerHTML = same.length ? `Minggu ${w} sudah berisi: ${same.map(m => `<strong>${esc(DB.materialPlanLabel(m))}</strong>`).join(', ')}.` : '';
      };
      const paintTutors = () => {
        const choices = tutorChoices(sub, scope.value);
        const ids = new Set(d.teacherIds);
        const extra = d.teacherIds.filter(id => !choices.some(t => t.id === id)).map(id => DB.getUser(id)).filter(Boolean);
        $('[data-sy-tuts]').innerHTML = choices.length || extra.length ? `<div class="sy-tut-list">${choices.concat(extra).map(t => `<label class="sy-tut ${ids.has(t.id) ? 'is-on' : ''}">
            <input type="checkbox" value="${esc(t.id)}" ${ids.has(t.id) ? 'checked' : ''} /><span class="sy-av">${esc(UI.initials(t.name))}</span><span>${esc(t.name)}${choices.some(x => x.id === t.id) ? '' : ' <em>(bukan tutor ' + (scope.value ? 'kelas ini' : 'subtest ini') + ')</em>'}</span></label>`).join('')}</div>`
          : `<p class="muted small">Belum ada tutor ${scope.value ? 'di kelas ini' : 'yang mengampu ' + esc(meta.short)}.</p>`;
      };
      paintSubs(); paintRange(); paintTutors();
      title.addEventListener('input', paintSubs);
      wk.addEventListener('input', paintRange);
      sheet.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
        wk.value = Math.max(1, Math.min(60, (Math.round(Number(wk.value)) || 0) + Number(b.dataset.step)));
        paintRange();
      }));
      scope.addEventListener('change', () => {
        const allowed = new Set(tutorChoices(sub, scope.value).map(t => t.id));
        if (scope.value) d.teacherIds = d.teacherIds.filter(id => allowed.has(id));
        paintTutors(); paintRange();
      });
      $('[data-sy-tuts]').addEventListener('change', (e) => {
        const cb = e.target.closest('input[type=checkbox]');
        if (!cb) return;
        if (cb.checked && d.teacherIds.length >= 6) { cb.checked = false; UI.toast('Maksimal 6 tutor per baris.', 'info'); return; }
        d.teacherIds = cb.checked ? d.teacherIds.concat([cb.value]) : d.teacherIds.filter(id => id !== cb.value);
        cb.closest('.sy-tut').classList.toggle('is-on', cb.checked);
      });
      sheet.querySelectorAll('[data-sy-close]').forEach(b => b.addEventListener('click', closeSheet));
      sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeSheet(); } });
      const save = (again) => {
        const err = $('[data-sy-err]');
        err.hidden = true;
        const row = { id: d.id || undefined, subtest: sub, courseId: scope.value || null, week: Math.round(Number(wk.value)), title: title.value,
          subtopicName: subt.value, teacherIds: d.teacherIds, note: $('#syNote').value };
        const prev = d.id ? DB.getMaterialPlan(d.id) : null;
        const dup = DB.getMaterialPlans().find(m => m.id !== d.id && sameKey(m) === sameKey(Object.assign({}, row, { courseId: row.courseId || '' })));
        if (dup && !UI.confirmDialog(`"${DB.materialPlanLabel(dup)}" sudah ada di minggu ${row.week} untuk cakupan yang sama. Tetap simpan?`)) return;
        try {
          const saved = DB.saveMaterialPlan(Object.assign(row, { topicId: prev ? prev.topicId : null, subtopicId: prev ? prev.subtopicId : null }), user);
          const linked = DB.linkMaterialPlanToSessions(saved, user, prev ? DB.materialPlanLabel(prev) : '');
          UI.toast(`${prev ? 'Perubahan disimpan' : 'Materi ditambahkan'}${linked ? `; ${linked} pertemuan ikut diperbarui` : ''}.`, 'success');
          const keep = { subtest: sub, courseId: row.courseId || '', week: Math.min(60, row.week + 1), teacherIds: d.teacherIds.slice() };
          closeSheet();
          paint();
          if (again) openSheet(null, keep);
        } catch (e2) { err.textContent = e2.message; err.hidden = false; }
      };
      f.addEventListener('submit', (e) => { e.preventDefault(); save(false); });
      const more = $('[data-sy-more]');
      if (more) more.addEventListener('click', () => save(true));
      const del = $('[data-sy-del]');
      if (del) del.addEventListener('click', () => { closeSheet(); removeRow(rec); });
      setTimeout(() => (rec ? title : (d.title ? wk : title)).focus(), 30);
    }
    function nextWeek(sub) {
      return Math.min(60, DB.getMaterialPlans().filter(m => m.subtest === sub).reduce((m, r) => Math.max(m, Number(r.week) || 0), 0) + 1);
    }
    function removeRow(rec) {
      if (!rec || !UI.confirmDialog(`Hapus "${DB.materialPlanLabel(rec)}" (minggu ${rec.week})?`)) return;
      try {
        const snap = DB.deleteMaterialPlan(rec.id, user);
        paint();
        UI.toast('Rencana materi dihapus.', 'success', { label: 'Urungkan', onClick: () => {
          try { DB.restoreMaterialPlan(snap, user); paint(); } catch (e) { UI.toast(e.message, 'error'); }
        } });
      } catch (e) { UI.toast(e.message, 'error'); }
    }

    /* ---------- isi dari Materi & Sub Materi (langsung tersimpan) ---------- */
    function openFill() {
      const sub = st.sub;
      const topics = Topics.topicsOf(sub);
      const general = DB.canEditSyllabus(user, sub, null);
      const classes = scopeCourses(user, sub);
      const m = stMeta(sub);
      const start = nextWeek(sub);
      UI.modal.open(`Isi Rencana ${m.short} dari Materi`, `
        <form id="syFill" class="form">
          <fieldset class="form-group sy-fill-mode"><legend>Satu baris untuk</legend>
            <label><input type="radio" name="mode" value="topic" checked /> setiap materi (${topics.length})</label>
            <label><input type="radio" name="mode" value="sub" /> setiap sub materi (${topics.reduce((n, t) => n + Math.max(1, Topics.subsOf(t.id).length), 0)})</label>
          </fieldset>
          <div class="form-row">
            <div class="form-group"><label for="syFillWeek">Mulai minggu ke-</label><input id="syFillWeek" type="number" min="1" max="60" value="${start}" /></div>
            <div class="form-group"><label for="syFillStep">Minggu per baris</label><select id="syFillStep"><option value="1">1 baris tiap minggu</option><option value="0">semua di minggu yang sama</option></select></div>
          </div>
          <div class="form-group"><label for="syFillScope">Berlaku untuk</label><select id="syFillScope">
            ${general ? `<option value="">Semua kelas ${esc(m.short)}</option>` : ''}${classes.map(c => `<option value="${esc(c.id)}">${esc(DB.courseTitle(c))}</option>`).join('')}</select></div>
          <p class="muted small" id="syFillNote">Materi yang sudah ada di rencana ${esc(m.short)} untuk cakupan ini dilewati.</p>
          <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-secondary" data-close>Batal</button><button type="submit" class="btn btn-primary">Tambahkan</button></div>
        </form>`);
      const f = document.getElementById('syFill');
      f.querySelector('[data-close]').addEventListener('click', () => UI.modal.close());
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const mode = f.querySelector('[name="mode"]:checked').value;
        const courseId = f.querySelector('#syFillScope').value || null;
        let week = Math.max(1, Math.min(60, Math.round(Number(f.querySelector('#syFillWeek').value)) || start));
        const step = Number(f.querySelector('#syFillStep').value);
        const mine = DB.getMaterialPlans().filter(x => x.subtest === sub && (x.courseId || null) === courseId);
        // Mode materi: cukup nama materinya sama; mode sub materi: pasangan materi + sub materi.
        const have = new Set(mine.map(x => mode === 'topic' ? norm(x.title).toLowerCase() : (norm(x.title) + '|' + norm(x.subtopicName)).toLowerCase()));
        const tutors = user.role === 'guru' ? [user.id] : [];
        let added = 0, failed = 0;
        topics.forEach(t => {
          const subsList = mode === 'sub' ? Topics.subsOf(t.id) : [];
          (subsList.length ? subsList.map(x => x.name) : ['']).forEach(sn => {
            const k = mode === 'topic' ? t.name.toLowerCase() : (t.name + '|' + sn).toLowerCase();
            if (have.has(k) || week > 60) return;
            try {
              const rec = DB.saveMaterialPlan({ subtest: sub, courseId, week, title: t.name, subtopicName: sn, teacherIds: tutors, note: '' }, user);
              DB.linkMaterialPlanToSessions(rec, user, '');
              have.add(k); added++; week += step;
            } catch (err) { failed++; }
          });
        });
        UI.modal.close();
        UI.toast(added ? `${added} baris ditambahkan ke ${m.short}${failed ? `, ${failed} gagal` : ''}.` : 'Semua materi sudah ada di rencana.', added ? 'success' : 'info');
        paint();
      });
    }

    /* ---------- impor & ekspor ---------- */
    function exportXlsx() {
      const rows = DB.getMaterialPlans();
      const head = ['Subtest', 'Minggu', 'Materi', 'Sub Materi', 'Tutor', 'Berlaku untuk', 'Catatan', 'Terlaksana'];
      const data = rows.map(m => {
        const c = m.courseId ? DB.getCourse(m.courseId) : null;
        const pr = progress.get(m.id) || DB.materialPlanProgress(m);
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
      if (iSub < 0 || iTitle < 0 || iWeek < 0) { UI.toast('Kolom "Subtest", "Minggu", dan "Materi" wajib ada di baris pertama.', 'error'); return; }
      const users = DB.getUsers().filter(u => u.role === 'guru');
      const subs = allSubtests();
      const have = new Set(DB.getMaterialPlans().map(sameKey));
      let added = 0, same = 0, skipped = 0;
      const errors = [];
      table.slice(1, 2001).forEach((row, i) => {
        const cell = (k) => (k >= 0 ? norm(row[k]) : '');
        if (!row.some(v => norm(v))) return;
        const raw = cell(iSub);
        const sub = subs.find(n => n.toLowerCase() === raw.toLowerCase()) || DB.resolveSubjectNames(raw).find(n => subs.includes(n));
        const scope = cell(iScope);
        const course = sub && scope && !/^semua/i.test(scope) ? coursesOfSubtest(sub).find(c => DB.courseTitle(c).toLowerCase() === scope.toLowerCase()) : null;
        if (!sub || (scope && !/^semua/i.test(scope) && !course)) { skipped++; if (errors.length < 3) errors.push(`baris ${i + 2}: ${!sub ? 'subtest tidak dikenal' : 'kelas tidak ditemukan'}`); return; }
        const tutors = cell(iTutor).split(/\s*[,;]\s*/).filter(Boolean).map(nm => users.find(u => u.name.toLowerCase() === nm.toLowerCase())).filter(Boolean).map(u => u.id);
        const rec = { subtest: sub, courseId: course ? course.id : null, week: Math.round(Number(cell(iWeek))), title: cell(iTitle).slice(0, 80), subtopicName: cell(iSubm).slice(0, 80),
          teacherIds: tutors.length ? tutors.slice(0, 6) : (user.role === 'guru' ? [user.id] : []), note: cell(iNote).slice(0, 300) };
        if (have.has(sameKey(Object.assign({}, rec, { courseId: rec.courseId || '' })))) { same++; return; }
        try {
          const saved = DB.saveMaterialPlan(rec, user);
          DB.linkMaterialPlanToSessions(saved, user, '');
          have.add(sameKey(saved)); added++;
        } catch (e) { skipped++; if (errors.length < 3) errors.push(`baris ${i + 2}: ${e.message}`); }
      });
      UI.toast(`${added} baris diimpor${same ? `, ${same} sudah ada` : ''}${skipped ? `, ${skipped} dilewati (${errors.join('; ')})` : ''}.`, added ? 'success' : (skipped ? 'error' : 'info'));
      paint();
    }

    /* ---------- pengikatan ---------- */
    function bind() {
      const q = root.querySelector('[data-sy-q]');
      let qt = null;
      q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { st.q = q.value.trim(); paint(); const f = root.querySelector('[data-sy-q]'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }, 220); });
      root.querySelectorAll('[data-sy-sub]').forEach(b => b.addEventListener('click', () => { st.sub = b.dataset.sySub; st.tutor = ''; st.scope = ''; paint(); }));
      root.querySelector('[data-sy-tutor]').addEventListener('change', (e) => { st.tutor = e.target.value; paint(); });
      root.querySelector('[data-sy-scope]').addEventListener('change', (e) => { st.scope = e.target.value; paint(); });
      root.querySelectorAll('[data-sy-new]').forEach(b => b.addEventListener('click', () => openSheet(null, b.dataset.week ? { week: Number(b.dataset.week), courseId: st.scope && st.scope !== 'all' ? st.scope : undefined } : null)));
      const fill = root.querySelector('[data-sy-fill]');
      if (fill) fill.addEventListener('click', openFill);
      root.querySelector('[data-sy-export]').addEventListener('click', exportXlsx);
      root.querySelector('[data-sy-import]').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importFile(f); });
      const list = root.querySelector('.sy-weeks');
      if (!list) return;
      const open = (id) => { const m = DB.getMaterialPlan(id); if (m) openSheet(m); };
      list.addEventListener('click', (e) => {
        const act = e.target.closest('[data-sy-act]');
        if (act) {
          const dd = act.closest('details'); if (dd) dd.open = false;
          const m = DB.getMaterialPlan(act.dataset.id);
          if (!m) return;
          if (act.dataset.syAct === 'edit') openSheet(m);
          else if (act.dataset.syAct === 'del') removeRow(m);
          else openSheet(null, { subtest: m.subtest, courseId: m.courseId || '', week: Math.min(60, Number(m.week) + 1), title: m.title, subtopicName: m.subtopicName, teacherIds: (m.teacherIds || []).slice(), note: m.note });
          return;
        }
        if (e.target.closest('.act-menu')) return;
        const it = e.target.closest('.sy-item.is-edit');
        if (it) open(it.dataset.syId);
      });
      list.addEventListener('keydown', (e) => {
        const it = e.target.closest('.sy-item.is-edit');
        if (it && e.target === it && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(it.dataset.syId); }
      });
    }
  }
  /** Dipanggil dashboard saat pindah halaman. */
  function stop() { document.querySelectorAll('.sy-sheet-wrap').forEach(p => p.remove()); document.body.classList.remove('sy-sheet-open'); }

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
