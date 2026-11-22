/* ===== Panel Orang Tua / Wali =====
 * Read-only monitoring dashboard. Setiap data diambil langsung dari entitas
 * yang sama dengan panel siswa/guru/admin (enrollments, submissions, CBT,
 * absensi, pembayaran) sehingga selalu tersinkron.
 *
 * Satu akun orang tua dapat memantau beberapa anak (user.childIds).
 */
(function (global) {
  // Isi lingkaran avatar: avatar almamater / foto / inisial (js/avatars.js).
  const AV = (u) => (global.Avatars ? Avatars.inner(u) : UI.esc(UI.initials(u && u.name)));
  // Anak yang sedang dilihat (dipertahankan saat berpindah menu)
  let activeChildId = null;

  function render(container, section, user) {
    const children = DB.getChildren(user.id);

    if (children.length === 0) return renderNoChild(container, user);
    if (!activeChildId || !children.some(c => c.id === activeChildId)) {
      activeChildId = children[0].id;
    }

    // Halaman yang tidak terikat anak tertentu
    if (section === 'kalender') return Shared.renderCalendar(container, user);
    if (section === 'pengumuman') return Shared.renderAnnouncements(container, user);
    if (section === 'chat') return Shared.renderChat(container, user);
    if (section === 'feedback') return Shared.renderFeedback(container, user);
    if (section === 'profile') return renderProfile(container, user, children);

    // Halaman pemantauan: selalu diawali pemilih anak
    return paintChildPage(container, section, user, children);
  }

  function paintChildPage(container, section, user, children) {
    container.innerHTML = childSwitcherHtml(children);
    const body = document.createElement('div');
    body.id = 'ortuBody';
    container.appendChild(body);

    container.querySelectorAll('[data-child]').forEach(b => b.addEventListener('click', () => {
      activeChildId = b.dataset.child;
      paintChildPage(container, section, user, children);
    }));

    const child = DB.getUser(activeChildId);
    if (!child) {
      body.innerHTML = emptyState('Data anak tidak ditemukan.');
      return;
    }

    if (section === 'overview') renderOverview(body, user, child);
    else if (section === 'anak-nilai') renderNilai(body, child);
    else if (section === 'anak-absensi') renderAbsensi(body, child);
    else if (section === 'anak-tugas') renderTugas(body, child);
    else if (section === 'anak-kelas') renderKelas(body, child);
    else if (section === 'anak-perkembangan') renderPerkembangan(body, child);
    else if (section === 'anak-jadwal') Jadwal.renderStudentSchedule(body, user, { studentId: child.id, showChildName: true });
    else if (section === 'keuangan') renderKeuangan(body, child);
    else if (section === 'anak-streak') StreakAPI.renderPage(body, child, { readOnly: true, viewer: user });
    else if (section === 'anak-course') CourseHub.renderParent(body, child);
    else body.innerHTML = emptyState('Halaman tidak dikenali.');

    if (global.Effects) Effects.enhance(container);
    if (global.Responsive) Responsive.apply(container);
  }

  function childSwitcherHtml(children) {
    if (children.length === 1) {
      const c = children[0];
      return `<div class="child-switch">
        <div class="child-card is-active">
          <div class="avatar">${AV(c)}</div>
          <div>
            <div class="nm">${UI.esc(c.name)}</div>
            <div class="mt">${UI.esc(c.kelas || '-')} • ${UI.esc(c.targetUniv || 'Target belum diisi')}</div>
          </div>
        </div>
      </div>`;
    }
    return `<div class="child-switch">
      ${children.map(c => `
        <button type="button" class="child-card ${activeChildId === c.id ? 'is-active' : ''}" data-child="${c.id}">
          <div class="avatar">${AV(c)}</div>
          <div style="text-align:left;">
            <div class="nm">${UI.esc(c.name)}</div>
            <div class="mt">${UI.esc(c.kelas || '-')}</div>
          </div>
        </button>`).join('')}
    </div>`;
  }

  function renderNoChild(container, user) {
    container.innerHTML = `
      <section class="welcome-hero hero-parent">
        <span class="blob b1"></span><span class="blob b2"></span>
        <div class="wh-inner">
          <div class="wh-eyebrow">${UI.esc(UI.greeting())}</div>
          <h2>Selamat Datang, <span class="hl">${UI.esc(user.name)}</span></h2>
          <p class="wh-sub">Akun Anda belum dihubungkan dengan data mentee mana pun.</p>
        </div>
      </section>
      <div class="card">
        <div class="alert alert-info">
          Hubungi <strong>Admin</strong> untuk menghubungkan akun Anda dengan anak/siswa yang ingin dipantau.
          Setelah terhubung, Anda dapat melihat nilai, kehadiran, tugas, dan pembayaran secara real-time.
        </div>
      </div>`;
  }

  /* ================= OVERVIEW ================= */
  function renderOverview(el, user, child) {
    const st = Shared.studentStats(child.id);
    const courses = DB.visibleCoursesForStudent(child.id);
    const payments = DB.getPaymentsByStudent(child.id);
    const unpaid = payments.filter(p => p.status !== 'lunas').reduce((s, p) => s + (p.amount || 0), 0);
    const late = st.pendingAsg.filter(a => DB.assignmentClosed(a, child.id));

    // Indikator sederhana kondisi belajar anak
    const flags = [];
    if (st.attendanceSessions >= 3 && st.attendancePct < DB.attendanceThreshold()) flags.push(`Kehadiran baru ${st.attendancePct}% (di bawah standar ${DB.attendanceThreshold()}%)`);
    if (late.length > 0) flags.push(`${late.length} tugas melewati deadline`);
    if (st.avgAsg != null && st.avgAsg < 60) flags.push(`Rata-rata nilai tugas rendah (${st.avgAsg})`);
    if (st.avgCbtScaled != null && st.avgCbtScaled < 450) flags.push(`Rata-rata skor CBT cohort rendah (${st.avgCbtScaled}/800)`);
    if (unpaid > 0) flags.push(`Ada tagihan belum lunas sebesar ${UI.fmtRp(unpaid)}`);

    // Data masih terlalu sedikit untuk disimpulkan
    const thinData = st.attendanceTotal < 3 && st.submissions === 0 && st.cbtDone === 0;

    el.innerHTML = `
      <section class="welcome-hero hero-parent">
        <span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span>
        <div class="wh-inner">
          <div class="wh-eyebrow">${UI.esc(UI.greeting())} • ${UI.esc(UI.fmtFullDateTime(UI.nowInTz()))}</div>
          <h2>Selamat Datang, <span class="hl">${UI.esc(user.name)}</span></h2>
          <p class="wh-sub">
            Anda memantau perkembangan <strong>${UI.esc(child.name)}</strong>${child.relation ? '' : ''} —
            ${child.targetUniv
              ? `Calon Mahasiswa <strong>${UI.esc(child.targetUniv)}</strong>${child.targetMajor ? ` (${UI.esc(child.targetMajor)})` : ''}.`
              : 'universitas impian belum diisi.'}${DB.utbkTarget(child) ? ` Target skor UTBK: <strong>${DB.utbkTarget(child).total}</strong>.` : ''}
          </p>
          <div class="wh-chips">
            <span class="wh-chip">🏅 Level ${st.level} • ${st.points} poin</span>
            <span class="wh-chip">📋 Kehadiran ${st.attendancePct}%</span>
            <span class="wh-chip">📝 ${st.pendingAsg.length} tugas belum dikumpulkan</span>
            <span class="wh-chip">📚 ${courses.length} kelas</span>
          </div>
        </div>
      </section>

      ${StreakAPI.widgetHtml(child, { child: true, link: 'anak-streak' })}
      ${Shared.motivationHtml('orangtua')}

      ${flags.length ? `
      <div class="card">
        <div class="card-header">${UI.secHead('⚠️', 'Perlu Perhatian', 'Hal yang sebaiknya didiskusikan dengan anak Anda')}</div>
        <div class="alert alert-error" style="margin-bottom:0;">
          <ul style="margin:0;padding-left:18px;">${flags.map(f => `<li>${UI.esc(f)}</li>`).join('')}</ul>
        </div>
      </div>` : (thinData ? `
      <div class="card">
        <div class="alert alert-info" style="margin-bottom:0;">
          ℹ️ Data belajar ${UI.esc(child.name)} masih sedikit (${st.attendanceTotal} sesi presensi, ${st.submissions} tugas,
          ${st.cbtDone} ujian). Kesimpulan perkembangan akan lebih akurat setelah beberapa pertemuan berjalan.
        </div>
      </div>` : `
      <div class="card">
        <div class="alert alert-success" style="margin-bottom:0;">
          ✅ Perkembangan ${UI.esc(child.name)} terpantau baik. Terus berikan dukungan!
        </div>
      </div>`)}

      <div class="stats-grid">
        <div class="stat-card accent-success"><div class="label">Kehadiran</div><div class="value">${st.attendancePct}%</div><div class="sub">${(st.attendanceCounts.hadir || 0) + (st.attendanceCounts.terlambat || 0)} hadir • ${DB.ABSENT_KEYS.reduce((n, k) => n + (st.attendanceCounts[k] || 0), 0)} tidak hadir dari ${st.attendanceTotal} sesi</div></div>
        <div class="stat-card accent-primary"><div class="label">Rata-rata Tugas</div><div class="value">${st.avgAsg ?? '-'}</div><div class="sub">${st.gradedCount} tugas dinilai</div></div>
        <div class="stat-card accent-warning"><div class="label">Rata-rata CBT (200–800)</div><div class="value">${st.avgCbtScaled ?? '-'}</div><div class="sub">${st.cbtDone} ujian selesai</div></div>
        <div class="stat-card accent-danger"><div class="label">Tagihan</div><div class="value">${UI.fmtRp(unpaid)}</div><div class="sub">${unpaid > 0 ? 'belum lunas' : 'semua lunas ✓'}</div></div>
      </div>

      ${global.UtbkTarget ? UtbkTarget.cardHtml(child, { compact: true }) : ''}

      <div class="card">
        <div class="card-header">${UI.secHead('📈', 'Ringkasan Capaian', 'Gambaran cepat performa belajar')}</div>
        <div class="stats-grid" style="margin-bottom:0;">
          <div class="stat-card" style="text-align:center;">
            ${UI.meterHtml(st.attendancePct)}
            <div class="label" style="margin:0;">Kehadiran</div>
          </div>
          <div class="stat-card" style="text-align:center;">
            ${UI.meterHtml(st.avgAsg ?? 0)}
            <div class="label" style="margin:0;">Nilai Tugas</div>
          </div>
          <div class="stat-card" style="text-align:center;">
            ${UI.meterHtml(st.avgCbtScaled == null ? 0 : Scoring.scaledToPercent(st.avgCbtScaled))}
            <div class="label" style="margin:0;">Skor CBT</div>
          </div>
          <div class="stat-card" style="text-align:center;">
            ${UI.meterHtml(st.levelProgress)}
            <div class="label" style="margin:0;">Progres Level ${st.level}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('🕒', 'Aktivitas Terbaru', `Rekam jejak ${UI.esc(child.name)}`)}</div>
        <div id="ortuTimeline"></div>
      </div>
    `;

    StreakAPI.bindWidget(el);
    renderTimeline(document.getElementById('ortuTimeline'), child);
  }

  /** Gabungan submission, CBT, dan absensi menjadi satu feed kronologis. */
  function renderTimeline(box, child) {
    const items = [];
    DB.getSubmissionsByStudent(child.id).forEach(s => {
      const a = DB.getAssignment(s.assignmentId);
      const c = a ? DB.getCourse(a.courseId) : null;
      items.push({
        ts: s.submittedAt,
        title: s.grade != null ? `Tugas dinilai: ${s.grade}` : 'Mengumpulkan tugas',
        meta: `${a ? a.title : 'Tugas'}${c ? ' • ' + c.title : ''}`,
        body: s.feedback ? 'Catatan tutor: ' + s.feedback : ''
      });
    });
    DB.getCbtAttemptsByStudent(child.id).filter(a => a.submittedAt).forEach(a => {
      const cbt = DB.getCbt(a.cbtId);
      items.push({
        ts: a.submittedAt,
        title: `Menyelesaikan ujian — skor ${global.Scoring && a.scoring ? Scoring.primary(a).text : (a.score ?? 0)}`,
        meta: cbt ? cbt.title : 'CBT',
        body: `${a.correctCount ?? 0} benar dari ${a.totalCount ?? 0} soal`
      });
    });
    DB.getAttendanceByUser(child.id).filter(a => a.role === 'siswa').forEach(a => {
      const c = DB.getCourse(a.courseId);
      items.push({
        ts: new Date(a.date + 'T08:00:00').getTime(),
        title: `Presensi: ${DB.attStatusMeta(a.status).label}${DB.isAbsent(a.status) ? ' (tidak hadir)' : ''}`,
        meta: `${c ? c.title : 'Kelas'} • ${UI.fmtYMD(a.date)}`,
        body: a.note || ''
      });
    });

    const sorted = items.filter(i => i.ts).sort((a, b) => b.ts - a.ts).slice(0, 15);
    if (sorted.length === 0) {
      box.innerHTML = emptyState('Belum ada aktivitas tercatat.');
      return;
    }
    box.innerHTML = `<div class="timeline">
      ${sorted.map((i, idx) => `
        <div class="tl-item" style="animation-delay:${Math.min(0.4, idx * 0.04)}s;">
          <div class="tl-title">${UI.esc(i.title)}</div>
          <div class="tl-meta">${UI.esc(i.meta)} • ${UI.fmtRelative(i.ts)}</div>
          ${i.body ? `<div class="tl-body">${UI.esc(i.body)}</div>` : ''}
        </div>`).join('')}
    </div>`;
  }

  /* ================= NILAI & UJIAN ================= */
  function renderNilai(el, child) {
    const subs = DB.getSubmissionsByStudent(child.id).slice().sort((a, b) => b.submittedAt - a.submittedAt);
    const graded = subs.filter(s => s.grade != null);
    const avg = graded.length ? Math.round(graded.reduce((a, s) => a + s.grade, 0) / graded.length) : null;
    const best = graded.length ? Math.max(...graded.map(s => s.grade)) : null;
    const attempts = DB.getCbtAttemptsByStudent(child.id).filter(a => a.submittedAt)
      .map(a => global.Scoring ? Scoring.ensureFresh(a) : a)
      .slice().sort((a, b) => b.submittedAt - a.submittedAt);
    const cbtValue = a => a.scoring ? a.scoring.scaled200_800 : (a.score || 0);
    const scoredAttempts = attempts.filter(a => cbtValue(a) != null);
    const avgCbt = scoredAttempts.length ? Math.round(scoredAttempts.reduce((a, x) => a + cbtValue(x), 0) / scoredAttempts.length) : null;

    el.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Rata-rata Tugas</div><div class="value">${avg ?? '-'}</div></div>
        <div class="stat-card accent-success"><div class="label">Nilai Terbaik</div><div class="value">${best ?? '-'}</div></div>
        <div class="stat-card accent-warning"><div class="label">Rata-rata CBT (200–800)</div><div class="value">${avgCbt ?? '-'}</div></div>
        <div class="stat-card accent-danger"><div class="label">Menunggu Nilai</div><div class="value">${subs.length - graded.length}</div></div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('🏆', 'Nilai Tugas', `${UI.esc(child.name)} • ${subs.length} submission`)}</div>
        ${subs.length === 0 ? emptyState('Belum ada tugas yang dikumpulkan.') : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Tugas</th><th>Kelas</th><th>Dikumpulkan</th><th>Nilai</th><th>Catatan Tutor</th></tr></thead>
          <tbody>${subs.map(s => {
            const a = DB.getAssignment(s.assignmentId);
            const c = a ? DB.getCourse(a.courseId) : null;
            return `<tr>
              <td><strong>${UI.esc(a ? a.title : '-')}</strong></td>
              <td>${UI.esc(c ? c.title : '-')}</td>
              <td>${UI.fmtDateTime(s.submittedAt)}</td>
              <td>${s.grade == null ? '<span class="badge badge-warning">Menunggu</span>' : `<strong>${s.grade}</strong>`}</td>
              <td class="muted small">${UI.esc(s.feedback || '-')}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`}
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('🖥️', 'Hasil Ujian CBT', `${attempts.length} ujian diselesaikan`)}</div>
        ${attempts.length === 0 ? emptyState('Belum ada ujian yang diselesaikan.') : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Ujian</th><th>Kelas</th><th>Tanggal</th><th>Benar</th><th>Skor</th></tr></thead>
          <tbody>${attempts.map(at => {
            const cbt = DB.getCbt(at.cbtId);
            const c = cbt ? DB.getCourse(cbt.courseId) : null;
            const prim = global.Scoring && at.scoring ? Scoring.primary(at) : null;
            const tone = prim && prim.kind === 'points'
              ? (prim.percent >= 75 ? 'var(--success)' : (prim.percent >= 50 ? 'var(--warning)' : 'var(--danger)'))
              : at.scoring
              ? (at.scoring.scaled200_800 >= 600 ? 'var(--success)' : (at.scoring.scaled200_800 >= 450 ? 'var(--warning)' : 'var(--danger)'))
              : ((at.score || 0) >= 75 ? 'var(--success)' : ((at.score || 0) >= 50 ? 'var(--warning)' : 'var(--danger)'));
            return `<tr>
              <td><strong>${UI.esc(cbt ? cbt.title : '-')}</strong></td>
              <td>${UI.esc(c ? c.title : '-')}</td>
              <td>${UI.fmtDateTime(at.submittedAt)}</td>
              <td>${at.correctCount ?? 0}/${at.totalCount ?? 0}</td>
              <td style="color:${tone};">${at.scoring ? Scoring.scoreHtml(at, true) : `<strong>${at.score ?? 0}</strong>`}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`}
      </div>
    `;
  }

  /* ================= KEHADIRAN ================= */
  function renderAbsensi(el, child) {
    // Tampilan & rumus identik dengan panel siswa (hanya-baca untuk orang tua).
    AttendanceInsights.renderPersonal({ container: el, user: child, role: 'siswa', title: `Persentase Kehadiran ${child.name}` });
  }

  /* ================= TUGAS ================= */
  function renderTugas(el, child) {
    // Orang tua melihat tugas yang sama dengan yang terlihat oleh anaknya.
    const all = DB.studentContent('assignment', child.id)
      .slice().sort((a, b) => DB.assignmentDue(a, child.id) - DB.assignmentDue(b, child.id));
    const subs = DB.getSubmissionsByStudent(child.id);
    const byAsg = new Map(subs.map(s => [s.assignmentId, s]));
    const done = all.filter(a => byAsg.has(a.id)).length;
    const overdue = all.filter(a => !byAsg.has(a.id) && DB.assignmentClosed(a, child.id)).length;

    el.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Total Tugas</div><div class="value">${all.length}</div></div>
        <div class="stat-card accent-success"><div class="label">Dikumpulkan</div><div class="value">${done}</div></div>
        <div class="stat-card accent-warning"><div class="label">Belum</div><div class="value">${all.length - done}</div></div>
        <div class="stat-card accent-danger"><div class="label">Lewat Deadline</div><div class="value">${overdue}</div></div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('📝', 'Daftar Tugas', `Progres pengumpulan ${UI.esc(child.name)}`)}</div>
        ${UI.progressHtml(all.length ? Math.round(done / all.length * 100) : 0, 'Tugas terkumpul')}
        <div class="mt-2">
        <div id="ortuAsgSearch"></div>
        </div>
      </div>
    `;
    const stateOf = (a) => { const x = byAsg.get(a.id);
      return x && x.grade != null ? 'graded' : (x ? 'waiting' : (DB.assignmentClosed(a, child.id) ? 'late' : 'todo')); };
    DataSearch.mount({
      container: el.querySelector('#ortuAsgSearch'),
      items: all,
      stateKey: 'ortu-asg-' + child.id,
      placeholder: 'Cari judul tugas, deskripsi, atau kelas…',
      fields: a => { const c = DB.getCourse(a.courseId); return [a.title, DataSearch.plain(a.description || ''), c ? DB.courseTitle(c) : '']; },
      filters: [{ key: 'state', label: 'Semua status', get: stateOf, options: [
        { value: 'todo', label: 'Belum dikerjakan' }, { value: 'late', label: 'Tidak mengumpulkan' },
        { value: 'waiting', label: 'Menunggu penilaian' }, { value: 'graded', label: 'Selesai & dinilai' }] }],
      dateRange: a => DB.ymdOf(DB.assignmentDue(a, child.id)),
      sorts: [
        { key: 'due', label: 'Deadline terdekat', cmp: (a, b) => DB.assignmentDue(a, child.id) - DB.assignmentDue(b, child.id) },
        { key: 'due-desc', label: 'Deadline terjauh', cmp: (a, b) => DB.assignmentDue(b, child.id) - DB.assignmentDue(a, child.id) }
      ],
      pageSize: 15,
      empty: 'Belum ada tugas dari kelas yang diikuti.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Tugas</th><th>Kelas</th><th>Deadline</th><th>Status</th><th>Nilai</th></tr></thead>
          <tbody>${rows.map(a => {
            const c = DB.getCourse(a.courseId);
            const x = byAsg.get(a.id);
            let status = '<span class="badge badge-info">Belum Dikerjakan</span>';
            if (x && x.grade != null) status = '<span class="badge badge-success">Selesai & Dinilai</span>';
            else if (x) status = '<span class="badge badge-warning">Menunggu Penilaian</span>';
            else if (DB.assignmentClosed(a, child.id)) status = '<span class="badge badge-danger">Tidak mengumpulkan</span>';
            if (x && DB.submissionTiming(a, x) !== 'ontime') status += ` <span class="badge badge-gray">${DB.submissionTiming(a, x) === 'susulan' ? 'Susulan' : 'Terlambat'}</span>`;
            return `<tr>
              <td><strong>${ctx.highlight(a.title)}</strong><div class="muted small">${UI.esc(DataSearch.plain(a.description || '').slice(0, 140))}</div></td>
              <td>${ctx.highlight(c ? DB.courseTitle(c) : '-')}</td>
              <td>${UI.fmtDateTime(DB.assignmentDue(a, child.id))}</td>
              <td>${status}</td>
              <td>${x && x.grade != null ? `<strong>${x.grade}</strong>` : '-'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`
    });
  }

  /* ================= KELAS & GURU ================= */
  function renderKelas(el, child) {
    const enrollments = DB.getEnrollmentsByStudent(child.id);
    const courses = enrollments.map(e => ({ e, c: DB.getCourse(e.courseId) })).filter(x => x.c && x.c.active !== false);

    el.innerHTML = `
      <div class="card">
        <div class="card-header">${UI.secHead('📚', `Kelas yang Diikuti (${courses.length})`, 'Beserta tutor pengajar dan kontaknya')}</div>
        ${courses.length === 0 ? emptyState('Belum tergabung ke kelas manapun.') : `
        <div class="course-grid">
          ${courses.map(({ e, c }, i) => {
            const tutors = DB.courseTeachers(c);
            const att = DB.getAttendanceByCourse(c.id).filter(a => a.userId === child.id);
            const pct = DB.attendanceSummary(att).pct;
            return `<div class="course-card">
              <div class="course-banner ${UI.bannerClass(i)}">${UI.esc(DB.courseMark(c))}</div>
              <div class="course-body">
                <h4>${UI.esc(c.title)}</h4>
                <div class="meta">${UI.esc(c.category || 'Umum')} </div>
                <div class="course-tutors">Tutor: <strong>${UI.esc(DB.courseTutorNames(c) || 'belum ditentukan')}</strong></div>
                <p>${UI.esc(c.description || '')}</p>
                <div class="muted small">Bergabung ${UI.fmtDate(e.enrolledAt)}</div>
                <div class="mt-1">${UI.progressHtml(pct, 'Kehadiran di kelas ini', 'auto')}</div>
              </div>
              <div class="course-footer">
                <span>${DB.studentContent('material', child.id, c.id).length} materi • ${DB.studentContent('assignment', child.id, c.id).length} tugas</span>
                <div class="flex-gap">
                  <button class="btn btn-sm btn-primary" data-parent-wb="${c.id}">🖍️ Whiteboard</button>
                  ${tutors.length === 1 ? `<button class="btn btn-sm btn-secondary" data-chat-teacher="${tutors[0].id}">💭 Hubungi</button>` : ''}
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>`}
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('👨‍🏫', 'Tutor Pengajar', 'Klik Hubungi untuk membuka menu Chat Tutor')}</div>
        ${courses.length === 0 ? emptyState('Belum ada tutor terkait.') : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Tutor</th><th>Subtest / Mapel</th><th>Kelas</th><th>Kontak</th></tr></thead>
          <tbody>${courses.flatMap(({ c }) => DB.courseTeachers(c).map(t => `<tr>
              <td><strong>${UI.esc(t.name)}</strong></td>
              <td>${UI.esc(DB.userSubjectsLabel(t) || '-')}</td>
              <td>${UI.esc(c.title)}</td>
              <td class="muted small">${UI.esc(t.email || '-')}${t.whatsapp ? ' • ' + UI.esc(t.whatsapp) : ''}
                <button class="btn btn-sm btn-ghost" data-chat-teacher="${UI.esc(t.id)}">💭 Hubungi</button></td>
            </tr>`)).join('')}</tbody>
        </table></div>`}
      </div>
    `;

    el.querySelectorAll('[data-parent-wb]').forEach(b => b.addEventListener('click', () => {
      const course = DB.getCourse(b.dataset.parentWb);
      if (!course || !DB.canViewWhiteboard(Dashboard.currentUser, course, child.id)) {
        UI.toast('Whiteboard kelas tidak dapat dibuka.', 'error'); return;
      }
      UI.modal.open(`Whiteboard — ${DB.courseTitle(course)}`, '<div id="parentWhiteboard"></div>', { fullscreenToggle: true, fullKey: 'parentWb' });
      WbHub.render({ container: document.getElementById('parentWhiteboard'), course,
        user: Dashboard.currentUser, childId: child.id });
    }));

    el.querySelectorAll('[data-chat-teacher]').forEach(b => b.addEventListener('click', () => {
      UI.toast('Membuka menu Chat Tutor...', 'info');
      Dashboard.navigate('chat');
    }));
  }

  /* ================= PERKEMBANGAN ================= */
  function renderPerkembangan(el, child) {
    const st = Shared.studentStats(child.id);
    const attempts = DB.getCbtAttemptsByStudent(child.id).filter(a => a.submittedAt)
      .map(a => global.Scoring ? Scoring.ensureFresh(a) : a)
      .slice().sort((a, b) => a.submittedAt - b.submittedAt);
    const graded = DB.getSubmissionsByStudent(child.id).filter(s => s.grade != null)
      .slice().sort((a, b) => a.submittedAt - b.submittedAt);

    // Tren sederhana: bandingkan paruh awal vs paruh akhir
    const trend = (arr, pick) => {
      if (arr.length < 2) return null;
      const mid = Math.floor(arr.length / 2);
      const avgOf = (xs) => Math.round(xs.reduce((a, x) => a + pick(x), 0) / xs.length);
      return avgOf(arr.slice(mid)) - avgOf(arr.slice(0, mid));
    };
    const cbtTrend = trend(attempts.filter(a => !a.scoring || a.scoring.scaled200_800 != null),
      a => a.scoring ? a.scoring.scaled200_800 : (a.score || 0));
    const asgTrend = trend(graded, s => s.grade);
    const trendBadge = (v) => {
      if (v == null) return '<span class="badge badge-gray">Data belum cukup</span>';
      if (v > 3) return `<span class="badge badge-success">↑ Naik ${v} poin</span>`;
      if (v < -3) return `<span class="badge badge-warning">↓ Turun ${Math.abs(v)} poin</span>`;
      return '<span class="badge badge-info">→ Stabil</span>';
    };

    const bars = (rows, maxBar) => rows.length === 0
      ? emptyState('Belum ada data.')
      : `<div style="display:flex;align-items:flex-end;gap:10px;height:170px;padding:10px 0;">
          ${rows.map((r, i) => `
            <div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;min-width:34px;">
              <strong style="font-size:12px;">${r.v}</strong>
              <div title="${UI.esc(r.label)}" style="width:100%;border-radius:8px 8px 0 0;
                   background:linear-gradient(180deg,var(--primary),var(--accent));
                   height:${Math.max(4, Math.round(r.v / maxBar * 120))}px;
                   animation:fadeInUp .5s var(--ease) both;animation-delay:${(i * 0.06).toFixed(2)}s;"></div>
              <span class="muted small" style="font-size:10px;text-align:center;">${UI.esc(r.short)}</span>
            </div>`).join('')}
        </div>`;

    el.innerHTML = `
      ${global.UtbkTarget ? UtbkTarget.cardHtml(child, { title: 'Target Skor UTBK ' + child.name.split(' ')[0] }) : ''}
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Level Saat Ini</div><div class="value">${st.level}</div><div class="sub">${st.points} poin aktivitas</div></div>
        <div class="stat-card accent-success"><div class="label">Tren Nilai Tugas</div><div class="value" style="font-size:16px;">${trendBadge(asgTrend)}</div></div>
        <div class="stat-card accent-warning"><div class="label">Tren Skor CBT</div><div class="value" style="font-size:16px;">${trendBadge(cbtTrend)}</div></div>
        <div class="stat-card accent-danger"><div class="label">Tugas Tertunda</div><div class="value">${st.pendingAsg.length}</div></div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('📊', 'Grafik Skor CBT', 'Urut dari ujian terlama ke terbaru')}</div>
        ${bars(attempts.filter(a => !a.scoring || a.scoring.scaled200_800 != null).map((a, i) => {
          const cbt = DB.getCbt(a.cbtId);
          return { v: a.scoring ? a.scoring.scaled200_800 : (a.score || 0), label: cbt ? cbt.title : 'Ujian ' + (i + 1), short: 'U' + (i + 1) };
        }), attempts.some(a => a.scoring) ? 800 : 100)}
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('📈', 'Grafik Nilai Tugas', 'Urut dari tugas terlama ke terbaru')}</div>
        ${bars(graded.map((s, i) => {
          const a = DB.getAssignment(s.assignmentId);
          return { v: s.grade, label: a ? a.title : 'Tugas ' + (i + 1), short: 'T' + (i + 1) };
        }), 100)}
      </div>

      ${Shared.achievementsHtml(st)}

      <div class="card">
        <div class="card-header">${UI.secHead('💡', 'Saran untuk Orang Tua', 'Dihitung dari data belajar anak')}</div>
        <ul style="margin:0;padding-left:20px;color:var(--gray-700);font-size:14px;line-height:1.9;">
          ${st.attendancePct < 80 ? '<li>Bantu pastikan anak mengikuti sesi kelas secara rutin — kehadiran masih di bawah 80%.</li>' : '<li>Kehadiran sudah baik, pertahankan rutinitas belajarnya.</li>'}
          ${st.pendingAsg.length > 0 ? `<li>Ada ${st.pendingAsg.length} tugas belum dikumpulkan. Ajak anak menyusun jadwal pengerjaan.</li>` : '<li>Semua tugas terkumpul — apresiasi kedisiplinannya.</li>'}
          ${st.avgCbtScaled != null && st.avgCbtScaled < 500 ? '<li>Skor CBT cohort masih perlu ditingkatkan. Dorong anak memakai menu AI Tools untuk latihan terarah.</li>' : '<li>Hasil CBT cukup baik, dorong anak menaikkan target skor.</li>'}
          ${child.targetUniv ? `<li>Target kampus: <strong>${UI.esc(child.targetUniv)}</strong>${child.targetMajor ? ' — ' + UI.esc(child.targetMajor) : ''}. Diskusikan progresnya secara berkala.</li>` : '<li>Universitas impian belum diisi. Ajak anak menentukan target kampusnya.</li>'}
        </ul>
      </div>
    `;
  }

  /* ================= PEMBAYARAN ================= */
  function renderKeuangan(el, child) {
    const payments = DB.getPaymentsByStudent(child.id).slice().sort((a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt));
    const paid = payments.filter(p => p.status === 'lunas').reduce((s, p) => s + (p.amount || 0), 0);
    const pending = payments.filter(p => p.status !== 'lunas' && p.status !== 'dibatalkan').reduce((s, p) => s + (p.amount || 0), 0);
    const courses = DB.getEnrollmentsByStudent(child.id).map(e => DB.getCourse(e.courseId)).filter(Boolean);
    const billed = courses.reduce((s, c) => s + (c.price || 0), 0);

    el.innerHTML = `
      <div class="finance-summary">
        <div class="fin-card income"><div class="label">Total Terbayar</div><div class="value">${UI.fmtRp(paid)}</div></div>
        <div class="fin-card expense"><div class="label">Belum Lunas</div><div class="value">${UI.fmtRp(pending)}</div></div>
        <div class="fin-card profit"><div class="label">Estimasi Tagihan Kelas</div><div class="value">${UI.fmtRp(billed)}</div></div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('💰', 'Riwayat Pembayaran', `Tagihan dan pembayaran ${UI.esc(child.name)}`)}</div>
        ${payments.length === 0 ? emptyState('Belum ada transaksi pembayaran.') : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Tanggal</th><th>Jenis</th><th>Kelas / Keterangan</th><th>Jumlah</th><th>Metode</th><th>Status</th><th>Catatan</th></tr></thead>
          <tbody>${payments.map(p => {
            const c = p.courseId ? DB.getCourse(p.courseId) : null;
            const k = DB.paymentKindMeta(DB.paymentKind(p));
            return `<tr>
              <td>${UI.fmtDate(p.paidAt || p.createdAt)}</td>
              <td>${UI.esc(k.icon + ' ' + k.label)}${p.fineReason ? `<div class="muted small">${UI.esc(p.fineReason)}</div>` : ''}</td>
              <td>${UI.esc(c ? DB.courseTitle(c) : 'Umum')}</td>
              <td><strong>${UI.fmtRp(p.amount)}</strong></td>
              <td>${UI.esc(p.method || '-')}</td>
              <td>${p.status === 'lunas' ? '<span class="badge badge-success">Lunas</span>' : '<span class="badge badge-warning">' + UI.esc(p.status || '-') + '</span>'}</td>
              <td class="muted small">${UI.esc(p.note || '-')}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`}
      </div>

      <div class="card">
        <div class="alert alert-info" style="margin-bottom:0;">
          Pembayaran dicatat oleh Admin pada menu Keuangan. Bila ada selisih data, silakan hubungi admin melalui menu Chat.
        </div>
      </div>
    `;
  }

  /* ================= PROFIL ORANG TUA ================= */
  function renderProfile(container, user, children) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">${UI.secHead('👤', 'Profil Orang Tua / Wali', 'Perbarui data kontak Anda')}</div>
        <form id="ortuProfileForm" class="form">
          <div class="form-row">
            <div class="form-group"><label>Nama</label>
              <input name="name" required value="${UI.esc(user.name)}" /></div>
            <div class="form-group"><label>Username</label>
              <input value="${UI.esc(user.username)}" readonly /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Email</label>
              <input name="email" type="email" value="${UI.esc(user.email || '')}" /></div>
            <div class="form-group"><label>No. Telepon</label>
              <input name="phone" value="${UI.esc(user.phone || '')}" placeholder="08xxxxxxxxxx" /></div>
          </div>
          <div class="form-group"><label>Hubungan dengan Mentee</label>
            <select name="relation">
              ${['Ayah', 'Ibu', 'Wali', 'Kakak', 'Lainnya'].map(r =>
                `<option value="${r}" ${(user.relation || 'Wali') === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
          ${ProfileFields.profileExtraFields(DB.getUser(user.id))}
          <div class="form-group"><label>Password Baru (kosongkan jika tidak diubah)</label>
            <input name="password" type="password" minlength="6" /></div>
          <button class="btn btn-primary" type="submit">Simpan Perubahan</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('👨‍👩‍👦', `Anak yang Dipantau (${children.length})`, 'Hubungan akun diatur oleh Admin')}</div>
        ${children.length === 0 ? emptyState('Belum ada anak terhubung.') : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Nama</th><th>Kelas</th><th>Universitas Impian</th><th>Kelas Diikuti</th><th>Status</th></tr></thead>
          <tbody>${children.map(c => `<tr>
            <td><strong>${UI.esc(c.name)}</strong><div class="muted small">${UI.esc(c.email || '-')}</div></td>
            <td>${UI.esc(c.kelas || '-')}</td>
            <td>${UI.esc(c.targetUniv || '-')}${c.targetMajor ? '<div class="muted small">' + UI.esc(c.targetMajor) + '</div>' : ''}</td>
            <td>${DB.getEnrollmentsByStudent(c.id).length}</td>
            <td><span class="badge ${(c.status || 'Aktif') === 'Aktif' ? 'badge-success' : 'badge-warning'}">${UI.esc(c.status || 'Aktif')}</span></td>
          </tr>`).join('')}</tbody>
        </table></div>`}
      </div>
    `;

    const photoField = ProfileFields.bindPhotoField(document.getElementById('ortuProfileForm'), DB.getUser(user.id));
    document.getElementById('ortuProfileForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const birthDate = String(fd.get('birthDate') || '');
      const bdErr = ProfileFields.validateBirthDate(birthDate);
      if (bdErr) { UI.toast(bdErr, 'error'); return; }
      const patch = {
        name: fd.get('name').trim(),
        email: (fd.get('email') || '').trim(),
        phone: (fd.get('phone') || '').trim(),
        relation: fd.get('relation')
      };
      patch.birthDate = birthDate;
      patch.religion = ProfileFields.religionOf(fd);
      patch.photo = photoField.value();
      const pw = fd.get('password');
      if (pw) patch.password = pw;
      DB.updateUser(user.id, patch);
      UI.toast('Profil diperbarui.');
      Dashboard.refreshSelf();
    });
  }

  function emptyState(msg) {
    return `<div class="empty"><div class="empty-icon">📭</div>${UI.esc(msg)}</div>`;
  }

  global.OrangtuaPanel = { render };
})(window);
