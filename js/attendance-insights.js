/* =====================================================================
 * js/attendance-insights.js — visualisasi persentase kehadiran
 * ---------------------------------------------------------------------
 * Dipakai bersama panel admin, tutor, siswa, dan orang tua sehingga rumus,
 * warna, dan tata letaknya identik di seluruh dashboard.
 *
 * Rumus (DB.attendanceSummary):
 *   (hadir + terlambat) / total sesi terlaksana × 100%
 *   - sesi yang rencana kelasnya DIBATALKAN tidak dihitung
 *   - izin, sakit, dan alfa digabung menjadi satu kolom "Tidak hadir" (rincian kecil di bawahnya)
 * ===================================================================*/
(function (global) {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const COLORS = {
    hadir: 'var(--success)', terlambat: '#0ea5e9', izin: 'var(--accent)',
    sakit: 'var(--warning)', alfa: 'var(--danger)'
  };
  const esc = (s) => UI.esc(s);

  function monthLabel(ym) {
    const [y, m] = String(ym).split('-');
    return `${MONTHS[Number(m) - 1] || m} ${String(y).slice(2)}`;
  }

  /** Nada warna sesuai ambang batas admin. */
  function tone(pct, threshold) {
    const t = threshold == null ? DB.attendanceThreshold() : threshold;
    if (pct >= Math.max(t + 10, 90)) return 'good';
    if (pct >= t) return 'ok';
    return 'bad';
  }

  /** Circular progress SVG (aksesibel, tanpa library). */
  function ringHtml(pct, label, size) {
    const s = size || 112;
    const r = (s / 2) - 9;
    const c = 2 * Math.PI * r;
    const v = Math.max(0, Math.min(100, Number(pct) || 0));
    const t = tone(v);
    return `<div class="ai-ring ai-${t}" style="width:${s}px;height:${s}px;" role="img"
        aria-label="${esc(label || 'Kehadiran')} ${v}%">
      <svg viewBox="0 0 ${s} ${s}" width="${s}" height="${s}">
        <circle cx="${s / 2}" cy="${s / 2}" r="${r}" class="ai-ring-bg" />
        <circle cx="${s / 2}" cy="${s / 2}" r="${r}" class="ai-ring-fg"
          stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - v / 100)).toFixed(2)}"
          transform="rotate(-90 ${s / 2} ${s / 2})" />
      </svg>
      <div class="ai-ring-val"><strong>${v}%</strong><span>${esc(label || 'hadir')}</span></div>
    </div>`;
  }

  /** Bar progress sesuai nada ambang. */
  function barHtml(pct) {
    const v = Math.max(0, Math.min(100, Number(pct) || 0));
    return `<div class="ai-bar ai-${tone(v)}" title="${v}%"><span style="width:${v}%"></span><em>${v}%</em></div>`;
  }

  /** Grafik batang sederhana berbasis CSS (bulanan / semester). */
  function chartHtml(rows, keyFn, labelFn) {
    if (!rows.length) return '<div class="muted small">Belum ada data untuk digrafikkan.</div>';
    const threshold = DB.attendanceThreshold();
    return `<div class="ai-chart" role="img" aria-label="Grafik persentase kehadiran">
      <div class="ai-chart-line" style="bottom:calc(26px + ${(threshold * 1.5).toFixed(1)}px)" title="Ambang ${threshold}%"><span>${threshold}%</span></div>
      ${rows.map(r => `
        <div class="ai-col" title="${esc(labelFn(r))}: ${r.pct}% (${r.present}/${r.sessions} sesi)">
          <div class="ai-col-val">${r.sessions ? Math.round(r.pct) + '%' : '–'}</div>
          <div class="ai-col-bar ai-${tone(r.pct)}" style="height:${r.sessions ? Math.max(3, r.pct) : 0}%"></div>
          <div class="ai-col-lbl">${esc(keyFn(r))}</div>
        </div>`).join('')}
    </div>`;
  }

  /** Status yang tampil sebagai kolom sendiri; izin/sakit/alfa digabung menjadi "Tidak hadir". */
  const PRESENT_STATUSES = () => DB.ATT_STATUSES.filter(s => s.present);
  /** Sel "Tidak hadir": jumlah + rincian kecil (mis. Alfa 1 • Sakit 2). */
  function absentCell(counts) {
    const n = DB.ABSENT_KEYS.reduce((t, k) => t + ((counts && counts[k]) || 0), 0);
    const det = DB.absentBreakdown(counts);
    return n ? `<strong class="att-abs-n">${n}</strong>${det ? `<div class="att-abs-det">${esc(det)}</div>` : ''}` : '<span class="muted">0</span>';
  }
  /** Kepala kolom tabel: Hadir, Terlambat, Tidak hadir. */
  const statusHeads = () => PRESENT_STATUSES().map(s => `<th>${esc(s.label)}</th>`).join('') + '<th title="Izin, sakit, dan alfa">Tidak hadir</th>';
  const statusCells = (counts) => PRESENT_STATUSES().map(s => `<td>${counts[s.key] || 0}</td>`).join('') + `<td>${absentCell(counts)}</td>`;

  /** Kartu ringkasan jumlah per status. */
  function countsHtml(sum) {
    const absent = sum.absent != null ? sum.absent : DB.ABSENT_KEYS.reduce((t, k) => t + (sum.counts[k] || 0), 0);
    const det = DB.absentBreakdown(sum.counts);
    return `<div class="ai-counts">
      <div class="ai-count"><span>Total sesi</span><strong>${sum.sessions}</strong></div>
      ${PRESENT_STATUSES().map(s => `
        <div class="ai-count"><span><i style="background:${COLORS[s.key]}"></i>${esc(s.label)}</span><strong>${sum.counts[s.key] || 0}</strong></div>`).join('')}
      <div class="ai-count is-absent"><span><i style="background:${COLORS.alfa}"></i>Tidak hadir</span><strong>${absent}</strong>${det ? `<em>${esc(det)}</em>` : ''}</div>
      ${sum.cancelled ? `<div class="ai-count is-muted"><span>Sesi dibatalkan</span><strong>${sum.cancelled}</strong></div>` : ''}
    </div>`;
  }

  function warningHtml(sum, who) {
    const t = DB.attendanceThreshold();
    if (!sum.sessions || sum.pct >= t) return '';
    return `<div class="alert alert-error ai-warn" role="alert">
      ⚠️ Kehadiran ${esc(who || '')} <strong>${sum.pct}%</strong> berada di bawah standar <strong>${t}%</strong>
      yang ditetapkan admin.</div>`;
  }

  /** Filter periode berbasis tanggal YYYY-MM-DD. */
  const PERIODS = [
    { key: 'all', label: 'Semua periode' },
    { key: '30', label: '30 hari terakhir' },
    { key: '90', label: '3 bulan terakhir' },
    { key: 'sem', label: 'Semester berjalan' },
    { key: 'year', label: 'Tahun ini' }
  ];
  function inPeriod(ymd, period) {
    if (!period || period === 'all') return true;
    const today = DB.ymdOf(Date.now());
    if (period === 'year') return ymd.slice(0, 4) === today.slice(0, 4);
    if (period === 'sem') {
      const y = Number(today.slice(0, 4));
      const m = Number(today.slice(5, 7));
      const from = m >= 7 ? `${y}-07-01` : `${y}-01-01`;
      const to = m >= 7 ? `${y}-12-31` : `${y}-06-30`;
      return ymd >= from && ymd <= to;
    }
    const days = Number(period) || 0;
    const from = DB.ymdOf(Date.now() - days * 86400000);
    return ymd >= from && ymd <= today;
  }

  /**
   * Panel lengkap kehadiran untuk SATU orang.
   * opts = { container, user, role:'siswa'|'guru', courses?, title? }
   */
  function renderPersonal(opts) {
    const { container, user } = opts;
    const role = opts.role || user.role;
    const courses = opts.courses || (role === 'guru'
      ? DB.getCoursesByTeacher(user.id)
      : DB.getEnrollmentsByStudent(user.id).map(e => DB.getCourse(e.courseId)).filter(Boolean));
    let period = 'all';
    let courseId = '';
    let view = 'month';

    // Bila pemanggil membatasi kelas (mis. tutor), data di luar kelas itu tidak ikut.
    const allowed = opts.courses ? new Set(courses.map(c => c.id)) : null;
    function records() {
      return DB.getAttendanceByUser(user.id)
        .filter(a => a.role === role)
        .filter(a => !allowed || allowed.has(a.courseId))
        .filter(a => !courseId || a.courseId === courseId)
        .filter(a => inPeriod(a.date, period));
    }

    function paint() {
      const recs = records();
      const sum = DB.attendanceSummary(recs);
      const monthly = DB.attendanceByMonth(recs);
      const semesters = DB.attendanceBySemester(recs);
      const perCourse = courses.map(c => ({
        c, s: DB.attendanceSummary(recs.filter(a => a.courseId === c.id))
      })).filter(x => x.s.total || x.s.cancelled);
      const t = DB.attendanceThreshold();
      const history = recs.slice().sort((a, b) => b.date.localeCompare(a.date));

      container.innerHTML = `
        <div class="card ai-card">
          <div class="card-header">
            ${UI.secHead('📊', opts.title || 'Persentase Kehadiran',
              role === 'guru' ? 'kehadiran mengajar dihitung dari jadwal yang telah dilaksanakan' : 'dihitung otomatis dari presensi tiap pertemuan')}
            <div class="ai-filters">
              <select class="input" data-ai="period" aria-label="Periode">
                ${PERIODS.map(p => `<option value="${p.key}" ${p.key === period ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
              </select>
              ${courses.length > 1 ? `<select class="input" data-ai="course" aria-label="Kelas">
                <option value="">Semua kelas</option>
                ${courses.map(c => `<option value="${c.id}" ${c.id === courseId ? 'selected' : ''}>${esc(DB.courseTitle(c))}</option>`).join('')}
              </select>` : ''}
            </div>
          </div>
          ${warningHtml(sum, role === 'guru' ? 'mengajar' : '')}
          ${role === 'siswa' ? absenceNoteHtml(user) : ''}
          <div class="ai-top">
            ${ringHtml(sum.pct, 'kehadiran')}
            <div class="ai-top-body">
              ${countsHtml(sum)}
              ${barHtml(sum.pct)}
              <div class="muted small ai-formula">
                Rumus: (hadir + terlambat) ÷ total sesi terlaksana × 100% • izin, sakit, dan alfa dihitung tidak hadir • ambang standar ${t}%
              </div>
            </div>
          </div>
        </div>

        <div class="card ai-card">
          <div class="card-header">
            ${UI.secHead('📈', 'Grafik Kehadiran', view === 'month' ? 'perkembangan per bulan' : 'perkembangan per semester')}
            <div class="ai-seg" role="tablist">
              <button type="button" class="${view === 'month' ? 'is-on' : ''}" data-ai-view="month">Bulanan</button>
              <button type="button" class="${view === 'sem' ? 'is-on' : ''}" data-ai-view="sem">Semester</button>
            </div>
          </div>
          ${view === 'month'
            ? chartHtml(monthly, r => monthLabel(r.month), r => monthLabel(r.month))
            : chartHtml(semesters, r => r.semester.replace(/^\d{2}(\d{2})\/\d{2}(\d{2})/, '$1/$2'), r => r.semester)}
        </div>

        ${perCourse.length > 1 ? `<div class="card ai-card">
          <div class="card-header">${UI.secHead('🏫', 'Statistik per Kelas', 'bandingkan kehadiran antar kelas')}</div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Kelas</th><th>Sesi</th>${statusHeads()}<th>Kehadiran</th></tr></thead>
            <tbody>${perCourse.map(x => `<tr>
              <td><strong>${esc(DB.courseTitle(x.c))}</strong></td>
              <td>${x.s.sessions}</td>
              ${statusCells(x.s.counts)}
              <td style="min-width:150px;">${barHtml(x.s.pct)}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </div>` : ''}

        <div class="card ai-card">
          <div class="card-header">${UI.secHead('🗓️', 'Riwayat per Bulan', `${monthly.length} bulan tercatat`)}</div>
          ${monthly.length === 0 ? '<div class="empty"><div class="empty-icon">📭</div>Belum ada data kehadiran.</div>' : `
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Bulan</th><th>Sesi</th>${statusHeads()}<th>Kehadiran</th></tr></thead>
            <tbody>${monthly.slice().reverse().map(m => `<tr>
              <td><strong>${esc(monthLabel(m.month))}</strong></td>
              <td>${m.sessions}</td>
              ${statusCells(m.counts)}
              <td style="min-width:150px;">${barHtml(m.pct)}</td>
            </tr>`).join('')}</tbody>
          </table></div>`}
        </div>

        <div class="card ai-card">
          <div class="card-header">${UI.secHead('📋', role === 'guru' ? 'Riwayat Kehadiran Mengajar' : 'Riwayat Kehadiran', `${history.length} catatan`)}</div>
          <div id="aiHistory"></div>
        </div>`;

      // Riwayat lengkap memakai komponen pencarian bersama (filter + pagination).
      if (global.DataSearch) {
        DataSearch.mount({
          container: container.querySelector('#aiHistory'),
          items: history,
          placeholder: 'Cari tanggal, kelas, status, atau catatan…',
          fields: (a) => {
            const c = DB.getCourse(a.courseId);
            return [a.date, UI.fmtYMD(a.date), c ? DB.courseTitle(c) : '', DB.attStatusMeta(a.status).label, a.note || ''];
          },
          filters: [{ key: 'status', label: 'Semua status', options: statusFilterOptions(), get: statusFilterValue }],
          sorts: [
            { key: 'new', label: 'Terbaru', cmp: (a, b) => b.date.localeCompare(a.date) },
            { key: 'old', label: 'Terlama', cmp: (a, b) => a.date.localeCompare(b.date) }
          ],
          pageSize: 10,
          empty: 'Belum ada catatan kehadiran.',
          render: (rows) => `<div class="table-wrap"><table class="table">
            <thead><tr><th>Tanggal</th><th>Kelas</th><th>Status</th><th>Catatan</th></tr></thead>
            <tbody>${rows.map(a => {
              const c = DB.getCourse(a.courseId);
              const cancelled = DB.isCancelledSession(a.courseId, a.date);
              return `<tr>
                <td>${UI.fmtYMD(a.date)}</td>
                <td>${esc(c ? DB.courseTitle(c) : '-')}</td>
                <td>${statusBadge(a.status)}${cancelled ? ' <span class="badge badge-gray">sesi dibatalkan</span>' : ''}</td>
                <td class="muted small">${esc(a.note || '-')}</td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`
        });
      }

      container.querySelectorAll('[data-ai]').forEach(sel => sel.addEventListener('change', () => {
        if (sel.dataset.ai === 'period') period = sel.value;
        if (sel.dataset.ai === 'course') courseId = sel.value;
        paint();
      }));
      container.querySelectorAll('[data-ai-view]').forEach(b => b.addEventListener('click', () => {
        view = b.dataset.aiView; paint();
      }));
      if (global.Responsive) Responsive.apply(container);
    }
    paint();
  }

  /** Catatan batas ketidakhadiran (status pendidikan) untuk satu mentee pada periode berjalan. */
  function absenceNoteHtml(u) {
    const st = DB.absenceStatusFor(u);
    if (!st || (st.limit == null && !st.eduStatus)) return '';
    const cls = st.exceeded ? 'is-over' : (st.atLimit ? 'is-limit' : '');
    const msg = st.limit == null
      ? `${esc(st.eduLabel)}: tidak ada batas ketidakhadiran dan tidak ada sanksi.`
      : `<strong>${esc(DB.absenceText(st))}</strong>. ` + (st.exceeded
        ? `Melewati batas ${st.over}×${st.fine > 0 ? `, denda ${esc(UI.fmtRp(st.fine))}` : ''}.`
        : (st.atLimit ? 'Sudah tepat di batas: ketidakhadiran berikutnya melewati batas.' : `Sisa ${st.remaining}× sebelum batas.`));
    return `<div class="abs-note ${cls}" role="status"><span aria-hidden="true">⏰</span><div>${msg}
      <div class="muted small">Status pendidikan: ${esc(st.eduLabel)}</div></div></div>`;
  }
  /** Pil "jumlah/batas" untuk tabel rekap. */
  function absencePillHtml(st) {
    if (!st) return '';
    if (st.limit == null) return `<span class="abs-pill" title="${esc(st.eduLabel)}">${st.count}× · tanpa batas</span>`;
    const cls = st.exceeded ? 'is-over' : (st.atLimit ? 'is-limit' : 'is-ok');
    return `<span class="abs-pill ${cls}" title="${esc(DB.absenceText(st))}">${st.count}/${st.limit}${st.exceeded ? ' · lewat' : ''}</span>`;
  }

  /** Filter status: "Tidak hadir" mencakup izin, sakit, dan alfa sekaligus. */
  function statusFilterOptions() {
    return PRESENT_STATUSES().map(s => ({ value: s.key, label: s.label }))
      .concat([{ value: 'absent', label: 'Tidak hadir (semua)' }], DB.ATT_STATUSES.filter(s => !s.present).map(s => ({ value: s.key, label: '— ' + s.label })));
  }
  const statusFilterValue = (a) => (DB.isAbsent(a.status) ? [a.status, 'absent'] : a.status);

  function statusBadge(key) {
    const m = DB.attStatusMeta(key);
    const cls = { hadir: 'badge-success', terlambat: 'badge-info', izin: 'badge-warning', sakit: 'badge-warning', alfa: 'badge-danger' }[key] || 'badge-gray';
    return `<span class="badge ${cls}">${esc(m.label)}</span>`;
  }

  /**
   * Rekap kehadiran banyak orang (admin / tutor).
   * opts = { container, people:[user], role, courses:[course], onOpen(user) }
   */
  function renderRoster(opts) {
    const { container, role } = opts;
    const courses = opts.courses || DB.getCourses();
    const courseIds = new Set(courses.map(c => c.id));
    let period = 'all';
    let courseId = '';

    function rows() {
      return opts.people.map(u => {
        const recs = DB.getAttendanceByUser(u.id)
          .filter(a => a.role === role && courseIds.has(a.courseId))
          .filter(a => !courseId || a.courseId === courseId)
          .filter(a => inPeriod(a.date, period));
        return { u, s: DB.attendanceSummary(recs) };
      });
    }

    function paint() {
      const list = rows();
      const t = DB.attendanceThreshold();
      // Batas ketidakhadiran per status pendidikan (periode berjalan, semua kelas).
      const abs = role === 'siswa' ? new Map(DB.absenceReport(null, opts.people.map(u => u.id)).map(r => [r.studentId, r])) : null;
      const absState = (r) => { const st = abs && abs.get(r.u.id); return !st || st.limit == null ? 'free' : (st.exceeded ? 'over' : (st.atLimit ? 'limit' : 'ok')); };
      const overList = abs ? list.filter(r => absState(r) === 'over') : [];
      const withData = list.filter(r => r.s.sessions);
      const all = DB.attendanceSummary(opts.people.flatMap(u => DB.getAttendanceByUser(u.id)
        .filter(a => a.role === role && courseIds.has(a.courseId))
        .filter(a => !courseId || a.courseId === courseId)
        .filter(a => inPeriod(a.date, period))));
      const below = withData.filter(r => r.s.pct < t);

      container.innerHTML = `
        <div class="card ai-card">
          <div class="card-header">
            ${UI.secHead('📊', role === 'guru' ? 'Persentase Kehadiran Tutor' : 'Persentase Kehadiran Mentee',
              `ambang standar ${t}% • ${below.length} di bawah standar`)}
            <div class="ai-filters">
              <select class="input" data-ai="period" aria-label="Periode">
                ${PERIODS.map(p => `<option value="${p.key}" ${p.key === period ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
              </select>
              <select class="input" data-ai="course" aria-label="Kelas">
                <option value="">Semua kelas</option>
                ${courses.map(c => `<option value="${c.id}" ${c.id === courseId ? 'selected' : ''}>${esc(DB.courseTitle(c))}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="ai-top">
            ${ringHtml(all.pct, 'rata-rata')}
            <div class="ai-top-body">${countsHtml(all)}${barHtml(all.pct)}</div>
          </div>
          ${below.length ? `<div class="alert alert-error ai-warn" role="alert">⚠️ ${below.length} ${role === 'guru' ? 'tutor' : 'siswa'} di bawah standar kehadiran ${t}%:
            ${below.slice(0, 8).map(r => `<strong>${esc(r.u.name)}</strong> (${r.s.pct}%)`).join(', ')}${below.length > 8 ? ', …' : ''}</div>` : ''}
          ${overList.length ? `<div class="alert alert-error ai-warn" role="alert">⏰ ${overList.length} mentee melewati batas ketidakhadiran ${esc(DB.absencePeriodLabel(DB.absencePeriodKey()))}:
            ${overList.slice(0, 8).map(r => `<strong>${esc(r.u.name)}</strong> (${abs.get(r.u.id).count}/${abs.get(r.u.id).limit})`).join(', ')}${overList.length > 8 ? ', …' : ''}</div>` : ''}
        </div>
        <div class="card ai-card"><div id="aiRoster"></div></div>`;

      DataSearch.mount({
        container: container.querySelector('#aiRoster'),
        items: list,
        placeholder: `Cari nama, username, atau ${role === 'guru' ? 'subtest' : 'kelas'}…`,
        fields: r => [r.u.name, r.u.username, r.u.id, r.u.kelas || '', DB.userSubjectsLabel(r.u), r.u.email || ''],
        filters: [
          { key: 'level', label: 'Semua tingkat', get: r => !r.s.sessions ? 'none' : (r.s.pct < t ? 'below' : 'ok'),
            options: [{ value: 'below', label: `Di bawah ${t}%` }, { value: 'ok', label: `≥ ${t}%` }, { value: 'none', label: 'Belum ada data' }] }
        ].concat(role === 'siswa' ? [{ key: 'kelas', label: 'Semua kelas utama', get: r => r.u.kelas || '',
          options: DB.getMainClasses().map(k => ({ value: k, label: k })) },
        { key: 'abs', label: 'Semua batas absen', get: absState,
          options: [{ value: 'over', label: 'Melewati batas' }, { value: 'limit', label: 'Tepat di batas' }, { value: 'ok', label: 'Di bawah batas' }, { value: 'free', label: 'Tanpa batas' }] }] : []),
        sorts: [
          { key: 'low', label: 'Kehadiran terendah', cmp: (a, b) => (a.s.sessions ? a.s.pct : 999) - (b.s.sessions ? b.s.pct : 999) },
          { key: 'high', label: 'Kehadiran tertinggi', cmp: (a, b) => (b.s.sessions ? b.s.pct : -1) - (a.s.sessions ? a.s.pct : -1) },
          { key: 'absent', label: 'Tidak hadir terbanyak', cmp: (a, b) => b.s.absent - a.s.absent },
          { key: 'name', label: 'Nama A–Z', cmp: (a, b) => a.u.name.localeCompare(b.u.name) }
        ],
        pageSize: 15,
        empty: 'Tidak ada data yang cocok.',
        render: (pageRows) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Nama</th><th>Sesi</th>${statusHeads()}<th>Kehadiran</th>${abs ? '<th title="Ketidakhadiran periode berjalan / batas status pendidikan">Batas Absen</th>' : ''}${opts.onOpen ? '<th>Aksi</th>' : ''}</tr></thead>
          <tbody>${pageRows.map(r => `<tr class="${(r.s.sessions && r.s.pct < t) || (abs && absState(r) === 'over') ? 'ai-row-warn' : ''}">
            <td><strong>${esc(r.u.name)}</strong><div class="muted small">${esc(role === 'guru' ? (DB.userSubjectsLabel(r.u) || '-') : (r.u.kelas || '-'))}</div></td>
            <td>${r.s.sessions}</td>
            ${statusCells(r.s.counts)}
            <td style="min-width:150px;">${r.s.sessions ? barHtml(r.s.pct) : '<span class="muted small">Belum ada data</span>'}</td>
            ${abs ? `<td class="nowrap">${absencePillHtml(abs.get(r.u.id))}</td>` : ''}
            ${opts.onOpen ? `<td><button type="button" class="btn btn-sm btn-primary" data-ai-open="${r.u.id}">Detail</button></td>` : ''}
          </tr>`).join('')}</tbody>
        </table></div>`,
        onPaint: (box) => {
          box.querySelectorAll('[data-ai-open]').forEach(b => b.addEventListener('click', () =>
            opts.onOpen(DB.getUser(b.dataset.aiOpen))));
        }
      });

      container.querySelectorAll('[data-ai]').forEach(sel => sel.addEventListener('change', () => {
        if (sel.dataset.ai === 'period') period = sel.value;
        if (sel.dataset.ai === 'course') courseId = sel.value;
        paint();
      }));
    }
    paint();
  }

  /* =====================================================================
   * Daftar yang tidak hadir per sesi kelas (Presensi → Tidak Hadir)
   * ---------------------------------------------------------------------
   * Satu kartu per pertemuan: nama mentee Izin/Sakit/Alfa beserta catatannya,
   * jumlah hadir & yang belum diisi, status "Selesai" (tutor sudah menekan
   * Selesai sehingga notifikasi terkirim). Sesi yang dibatalkan tidak dihitung.
   * ===================================================================*/
  const timeOf = (t) => String(t || '').replace(':', '.');
  const absDefaulted = new Set();
  /**
   * Sesi presensi mentee pada kelas-kelas tertentu.
   * @returns {Array<{key, course, date, plan, absent:[{u, rec}], present, empty, finished}>}
   */
  function absentSessions(courses) {
    const ids = new Set(courses.map(c => c.id));
    const byCourse = new Map(courses.map(c => [c.id, c]));
    const plansOf = new Map();
    courses.forEach(c => plansOf.set(c.id, DB.getClassPlansByCourse(c.id).slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))));
    const map = new Map();
    DB.getAttendance().forEach(a => {
      if (a.role !== 'siswa' || !ids.has(a.courseId)) return;
      const dayPlans = (plansOf.get(a.courseId) || []).filter(pl => pl.date === a.date);
      const plan = (a.planId && dayPlans.find(pl => pl.id === a.planId)) || (!a.planId ? dayPlans[0] : null) || null;
      if (plan && plan.status === 'cancelled') return;
      const key = a.courseId + '|' + a.date + '|' + (plan ? plan.id : (a.planId || ''));
      if (!map.has(key)) map.set(key, { key, course: byCourse.get(a.courseId), date: a.date, plan, recs: [] });
      map.get(key).recs.push(a);
    });
    return [...map.values()].map(ses => {
      const enrolled = DB.getEnrollmentsByCourse(ses.course.id).length;
      const absent = ses.recs.filter(r => DB.isAbsent(r.status)).map(rec => ({ rec, u: DB.getUser(rec.userId) })).filter(x => x.u)
        .sort((a, b) => a.u.name.localeCompare(b.u.name, 'id'));
      const present = ses.recs.filter(r => DB.attStatusMeta(r.status).present).length;
      return Object.assign(ses, {
        absent, present, empty: Math.max(0, enrolled - ses.recs.length),
        finished: absent.length > 0 && absent.every(x => x.rec.notifiedAt),
        at: ses.date + ' ' + ((ses.plan && ses.plan.time) || '')
      });
    }).sort((a, b) => b.at.localeCompare(a.at));
  }
  const sessionLabel = (ses) => `${DB.courseTitle(ses.course)} — ${UI.fmtYMD(ses.date)}${ses.plan && ses.plan.time ? ' ' + timeOf(ses.plan.time) : ''}`;
  /** Teks siap tempel (WhatsApp/catatan) untuk satu sesi. */
  function absentText(ses) {
    const lines = [sessionLabel(ses), `Tidak hadir: ${ses.absent.length} dari ${ses.absent.length + ses.present} mentee`];
    ses.absent.forEach((x, i) => lines.push(`${i + 1}. ${x.u.name} (${DB.attStatusMeta(x.rec.status).label})${x.rec.note ? ' — ' + x.rec.note : ''}`));
    return lines.join('\n');
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); UI.toast('Daftar disalin. Tempel di WhatsApp atau catatan.', 'success'); }
    catch (e) { UI.modal.open('Salin daftar', `<textarea class="input" rows="8" style="width:100%;" readonly>${esc(text)}</textarea>`); }
  }

  /**
   * opts = { container, courses:[course], title?, courseFilter?: true, onOpen?(user) }
   * Admin: semua kelas; tutor: kelas yang diampu.
   */
  function renderAbsentees(opts) {
    const box = opts.container;
    const courses = (opts.courses || []).filter(Boolean);
    if (!courses.length) { box.innerHTML = '<div class="empty"><div class="empty-icon">📭</div>Belum ada kelas.</div>'; return; }
    const sessions = absentSessions(courses);
    const monthKey = UI.todayYMD().slice(0, 7);
    const monthAbs = new Map();
    sessions.filter(ses => String(ses.date).startsWith(monthKey)).forEach(ses => ses.absent.forEach(x => monthAbs.set(x.u.id, (monthAbs.get(x.u.id) || 0) + 1)));
    const top = [...monthAbs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ u: DB.getUser(id), n })).filter(x => x.u);
    const withAbs = sessions.filter(x => x.absent.length);
    const pending = withAbs.filter(x => !x.finished).length;
    box.innerHTML = `
      <div class="abt-head">
        <div class="abt-stats">
          <div><strong>${withAbs.length}</strong><span>sesi dengan mentee tidak hadir</span></div>
          <div><strong>${withAbs.reduce((n, x) => n + x.absent.length, 0)}</strong><span>total tidak hadir</span></div>
          <div class="${pending ? 'is-warn' : ''}"><strong>${pending}</strong><span>sesi belum ditekan Selesai</span></div>
        </div>
        ${top.length ? `<div class="abt-top"><span class="abt-top-h">Paling sering tidak hadir bulan ini</span>
          <ol>${top.map(x => `<li><button type="button" class="abt-name" data-abt-user="${esc(x.u.id)}">${esc(x.u.name)}</button><b>${x.n}×</b></li>`).join('')}</ol></div>` : ''}
      </div>
      <div id="abtList"></div>`;
    const STATUS = DB.ATT_STATUSES.filter(st => !st.present);
    DataSearch.mount({
      container: box.querySelector('#abtList'), items: sessions, stateKey: 'absentees-' + (opts.key || 'x'),
      placeholder: 'Cari nama mentee atau kelas…',
      fields: x => [DB.courseTitle(x.course), x.absent.map(a => a.u.name).join(' '), x.absent.map(a => a.rec.note || '').join(' ')],
      filters: [
        { key: 'show', label: 'Semua sesi terisi', get: x => (x.absent.length ? 'abs' : 'clear'),
          options: [{ value: 'abs', label: 'Hanya yang ada tidak hadir' }, { value: 'clear', label: 'Hanya yang hadir semua' }] },
        ...(courses.length > 1 ? [{ key: 'course', label: 'Semua kelas', get: x => x.course.id, options: courses.map(c => ({ value: c.id, label: DB.courseTitle(c) })) }] : []),
        { key: 'st', label: 'Semua status', get: x => [...new Set(x.absent.map(a => a.rec.status))], options: STATUS.map(st => ({ value: st.key, label: st.label })) },
        { key: 'fin', label: 'Semua keadaan', get: x => (x.finished ? 'done' : 'open'), options: [{ value: 'done', label: 'Sudah selesai' }, { value: 'open', label: 'Belum ditekan Selesai' }] }
      ],
      dateRange: x => x.date,
      sorts: [{ key: 'new', label: 'Terbaru', cmp: (a, b) => b.at.localeCompare(a.at) }, { key: 'old', label: 'Terlama', cmp: (a, b) => a.at.localeCompare(b.at) },
        { key: 'most', label: 'Tidak hadir terbanyak', cmp: (a, b) => b.absent.length - a.absent.length || b.at.localeCompare(a.at) }],
      pageSize: 12, empty: 'Belum ada presensi tercatat.',
      render: (rows, ctx) => `<div class="abt-list">${rows.map(x => {
        const total = x.absent.length + x.present;
        const tutors = x.plan ? DB.planTeachers(x.plan) : [];
        return `<article class="abt-card ${x.absent.length ? '' : 'is-clear'}" data-abt="${esc(x.key)}">
          <header class="abt-card-h">
            <div><strong>${ctx.highlight(DB.courseTitle(x.course))}</strong>
              <span>${esc(UI.fmtYMD(x.date))}${x.plan && x.plan.time ? ' • ' + esc(timeOf(x.plan.time)) + '–' + esc(timeOf(x.plan.endTime || DB.planEndFor(x.plan.time))) : ''}${tutors.length ? ' • ' + esc(tutors.map(t => t.name).join(', ')) : ''}</span></div>
            <div class="abt-count ${x.absent.length ? 'is-abs' : ''}"><b>${x.absent.length}</b><small>dari ${total} tidak hadir</small></div>
          </header>
          ${x.absent.length ? `<ul class="abt-names">${x.absent.map(a => `<li>
              <button type="button" class="abt-name" data-abt-user="${esc(a.u.id)}">${ctx.highlight(a.u.name)}</button>
              ${statusBadge(a.rec.status)}${a.rec.note ? `<span class="abt-note">${ctx.highlight(a.rec.note)}</span>` : ''}
              ${monthAbs.get(a.u.id) > 1 ? `<span class="abt-rep" title="Tidak hadir bulan ini">${monthAbs.get(a.u.id)}× bulan ini</span>` : ''}</li>`).join('')}</ul>`
            : '<p class="abt-clear">Semua mentee yang tercatat hadir.</p>'}
          <footer class="abt-card-f">
            <span class="abt-state ${x.finished ? 'is-done' : ''}">${x.absent.length ? (x.finished ? '✓ Selesai, notifikasi terkirim' : 'Belum ditekan Selesai') : ''}${x.empty ? `${x.absent.length ? ' • ' : ''}${x.empty} mentee belum diisi` : ''}</span>
            ${x.absent.length ? `<button type="button" class="btn btn-sm btn-secondary" data-abt-copy="${esc(x.key)}">Salin daftar</button>` : ''}
          </footer>
        </article>`;
      }).join('')}</div>`,
      onPaint: (res, info) => {
        const byKey = new Map(info.list.map(x => [x.key, x]));
        res.querySelectorAll('[data-abt-copy]').forEach(b => b.addEventListener('click', () => { const x = byKey.get(b.dataset.abtCopy); if (x) copyText(absentText(x)); }));
        bindNames(res);
      }
    });
    // Saringan bawaan (sekali per halaman): hanya sesi yang ada tidak hadirnya.
    const showSel = box.querySelector('.ds-filter[data-f="show"]');
    if (showSel && !absDefaulted.has(opts.key || 'x')) { absDefaulted.add(opts.key || 'x'); showSel.value = 'abs'; showSel.dispatchEvent(new Event('change')); }
    function bindNames(root) {
      root.querySelectorAll('[data-abt-user]').forEach(b => b.addEventListener('click', () => {
        const u = DB.getUser(b.dataset.abtUser);
        if (u && typeof opts.onOpen === 'function') opts.onOpen(u);
      }));
    }
    bindNames(box.querySelector('.abt-head'));
  }

  /** Ringkasan setelah tutor menekan Selesai: nama yang tidak hadir di sesi itu. */
  function absentSummaryHtml(course, date, planId) {
    const ses = absentSessions([course]).find(x => x.date === date && (!planId || !x.plan || x.plan.id === planId));
    if (!ses) return '';
    if (!ses.absent.length) return `<div class="abt-done is-clear"><strong>Presensi selesai.</strong> Semua mentee yang tercatat hadir.</div>`;
    return `<div class="abt-done" role="status"><div class="abt-done-h"><strong>Presensi selesai: ${ses.absent.length} mentee tidak hadir</strong>
        <button type="button" class="btn btn-sm btn-secondary" data-abt-copy-now>Salin daftar</button></div>
      <ul class="abt-names">${ses.absent.map(a => `<li><span class="abt-name is-static">${esc(a.u.name)}</span>${statusBadge(a.rec.status)}${a.rec.note ? `<span class="abt-note">${esc(a.rec.note)}</span>` : ''}</li>`).join('')}</ul>
      <p class="muted small">Semua daftar per sesi ada di Presensi → Tidak Hadir.</p></div>`;
  }
  function bindAbsentSummary(root, course, date, planId) {
    const b = root.querySelector('[data-abt-copy-now]');
    if (!b) return;
    b.addEventListener('click', () => {
      const ses = absentSessions([course]).find(x => x.date === date && (!planId || !x.plan || x.plan.id === planId));
      if (ses) copyText(absentText(ses));
    });
  }

  global.AttendanceInsights = {
    renderPersonal, renderRoster, renderAbsentees, absentSessions, absentSummaryHtml, bindAbsentSummary, ringHtml, barHtml, chartHtml, countsHtml,
    statusBadge, tone, inPeriod, PERIODS, monthLabel, absenceNoteHtml, absencePillHtml, absentCell, statusFilterOptions, statusFilterValue
  };
})(window);
