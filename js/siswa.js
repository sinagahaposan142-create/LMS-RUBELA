/* ===== Siswa Panel =====
 * Browse + enroll courses, view materials, submit assignments, view grades.
 */
(function (global) {
  /* Lencana "oleh <tutor>" agar siswa tahu tutor mana yang menyiapkan konten. */
  function credit(rec, course) {
    return global.ContentEditor ? ContentEditor.creditHtml(rec, course) : '';
  }

  let currentCourseId = null;

  function render(container, section, user) {
    if (section === 'overview') return renderOverview(container, user);
    if (section === 'my-courses') {
      if (currentCourseId) return renderCourseDetail(container, user);
      return renderMyCourses(container, user);
    }
    if (section === 'browse') return renderBrowse(container, user);
    if (section === 'modul') return renderModulSection(container, user);
    if (section === 'rekaman') return renderRekamanSection(container, user);
    if (section === 'cbt') return renderCbtSection(container, user);
    if (section === 'assignments') return renderAssignments(container, user);
    if (section === 'grades') return renderGrades(container, user);
    if (section === 'bank-salah') return WrongBank.render(container, user);
    if (section === 'absensi') return renderAbsensiSection(container, user);
    if (section === 'leaderboard') return Shared.renderLeaderboard(container, user);
    if (section === 'ai-tools') return Shared.renderAiTools(container, user);
    if (section === 'jadwal-siswa') return Jadwal.renderStudentSchedule(container, user);
    if (section === 'kalender') return Shared.renderCalendar(container, user);
    if (section === 'pengumuman') return Shared.renderAnnouncements(container, user);
    if (section === 'chat') return Shared.renderChat(container, user);
    if (section === 'feedback') return Shared.renderFeedback(container, user);
    if (section === 'keuangan') return renderPaymentsSection(container, user);
    if (section === 'profile') return renderProfile(container, user);
    if (section === 'streak') return StreakAPI.renderPage(container, DB.getUser(user.id) || user);
    if (section === 'arena') return Arena.render(container, user);
    if (section === 'game-battle') return Games.render(container, user);
    if (section === 'course') return CourseHub.render(container, user);
    if (section === 'ayat') return Verses.renderPage(container, user);
    if (section === 'mesin-waktu') return TimeCapsule.renderPage(container, DB.getUser(user.id) || user);
  }

  function renderOverview(container, user) {
    const enrolledCourses = DB.visibleCoursesForStudent(user.id);
    const allAsg = DB.studentContent('assignment', user.id);
    const mySubs = DB.getSubmissionsByStudent(user.id);
    const submittedIds = new Set(mySubs.map(s => s.assignmentId));
    const pending = allAsg.filter(a => !submittedIds.has(a.id));
    const graded = mySubs.filter(s => s.grade != null);
    const avg = graded.length ? Math.round(graded.reduce((sum, s) => sum + s.grade, 0) / graded.length) : null;
    const stats = Shared.studentStats(user.id);

    // Sambutan: "Selamat Datang <Nama>, Calon Mahasiswa <Universitas Impian>"
    const dreamUniv = (user.targetUniv || '').trim();
    const dreamMajor = (user.targetMajor || '').trim();

    container.innerHTML = `
      <section class="welcome-hero">
        <span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span>
        <div class="wh-inner">
          <div class="wh-eyebrow">${UI.esc(UI.greeting())} • ${UI.esc(UI.fmtFullDateTime(UI.nowInTz()))}</div>
          <h2>Selamat Datang, <span class="hl">${UI.esc(user.name)}</span></h2>
          ${dreamUniv
            ? `<p class="wh-sub">Calon Mahasiswa <strong>${UI.esc(dreamUniv)}</strong>${dreamMajor ? ` — ${UI.esc(dreamMajor)}` : ''}. Semangat, satu langkah kecil hari ini mendekatkanmu ke kampus impian! 🚀</p>
               <div class="wh-dream">🎓 Target: ${UI.esc(dreamUniv)}${dreamMajor ? ' • ' + UI.esc(dreamMajor) : ''}${DB.utbkTarget(user) ? ` • skor ${DB.utbkTarget(user).total}` : ''}
                 <button type="button" class="wh-dream-edit" id="setDreamBtn" aria-label="Ubah target kampus & skor">Ubah</button></div>`
            : `<p class="wh-sub">Calon Mahasiswa Hebat! Lengkapi universitas impianmu agar sambutan ini menampilkan targetmu dan AI dapat memberi rekomendasi yang tepat.</p>
               <div class="wh-cta"><button class="btn btn-ghost btn-sm" id="setDreamBtn">🎯 Atur Universitas Impian</button></div>`}
          <div class="wh-chips">
            <span class="wh-chip">🏅 Level ${stats.level} • ${stats.points} poin</span>
            <span class="wh-chip">📚 ${enrolledCourses.length} kelas</span>
            <span class="wh-chip">📋 Kehadiran ${stats.attendancePct}%</span>
            <span class="wh-chip">📝 ${pending.length} tugas menanti</span>
          </div>
        </div>
      </section>

      <div class="ov-duo">
        ${StreakAPI.widgetHtml(DB.getUser(user.id) || user)}
        ${Verses.cardHtml(user)}
      </div>

      ${Shared.motivationHtml('siswa')}

      ${global.UtbkTarget ? `<div id="ovUtbk">${UtbkTarget.cardHtml(DB.getUser(user.id) || user, { compact: true, editable: true })}</div>` : ''}

      ${global.SessionReviews ? `<div id="ovReviewPrompt">${SessionReviews.promptCardHtml(user)}</div>` : ''}

      ${global.Tryout ? Tryout.studentCardHtml(user) : ''}

      <div class="card">
        <div class="card-header">
          ${UI.secHead('🏅', `Level ${stats.level}`, `${stats.points} poin • ${Math.max(0, stats.nextLevelAt - stats.points)} poin lagi menuju Level ${stats.level + 1}`)}
          <button class="btn btn-sm btn-secondary" id="goLeaderboard">Lihat Papan Peringkat</button>
        </div>
        ${UI.progressHtml(stats.levelProgress, `Progres menuju Level ${stats.level + 1}`, 'good')}
      </div>

      <div class="stats-grid">
        <div class="stat-card accent-primary">
          <div class="label">Kelas Diikuti</div>
          <div class="value">${enrolledCourses.length}</div>
        </div>
        <div class="stat-card accent-warning">
          <div class="label">Tugas Pending</div>
          <div class="value">${pending.length}</div>
          <div class="sub">belum dikumpulkan</div>
        </div>
        <div class="stat-card accent-success">
          <div class="label">Tugas Selesai</div>
          <div class="value">${mySubs.length}</div>
          <div class="sub">${graded.length} sudah dinilai</div>
        </div>
        <div class="stat-card accent-danger">
          <div class="label">Rata-rata Nilai</div>
          <div class="value">${avg ?? '-'}</div>
          <div class="sub">dari ${graded.length} tugas dinilai</div>
        </div>
      </div>

      ${Shared.achievementsHtml(stats)}

      <div class="card">
        <div class="card-header">
          <h3>Tugas Akan Datang</h3>
          ${pending.length ? '<button class="btn btn-sm btn-secondary" id="viewAllAsg">Lihat Semua</button>' : ''}
        </div>
        ${pending.length === 0 ? emptyState('Tidak ada tugas tertunda. Kerja bagus!') :
          pending.sort((a, b) => DB.assignmentDue(a, user.id) - DB.assignmentDue(b, user.id)).slice(0, 5).map(a => {
            const course = DB.getCourse(a.courseId);
            const closed = DB.assignmentClosed(a, user.id);
            return `<div class="list-item">
              <div class="flex-between">
                <div class="title">${UI.esc(a.title)}</div>
                ${dueBadge(a, user.id)}
              </div>
              <div class="meta">${UI.esc(course ? course.title : '-')}</div>
              <button class="btn btn-sm ${closed ? 'btn-secondary' : 'btn-primary'} mt-1" data-goto-asg="${a.id}">${closed ? 'Lihat' : 'Kerjakan'}</button>
            </div>`;
          }).join('')}
      </div>

      <div class="card">
        <div class="card-header"><h3>Kelas Saya</h3></div>
        ${enrolledCourses.length === 0 ?
          `<div class="empty"><div class="empty-icon">🔎</div>Belum bergabung kelas. <a href="#" id="goBrowse">Jelajahi kelas</a>.</div>` :
          `<div class="course-grid">${enrolledCourses.map((c, i) => courseCard(c, i)).join('')}</div>`}
      </div>
    `;

    StreakAPI.bindWidget(container);
    Verses.bindCard(container);
    const rvBox = container.querySelector('#ovReviewPrompt');
    if (rvBox) {
      const paintRv = () => { rvBox.innerHTML = SessionReviews.promptCardHtml(user); SessionReviews.bind(rvBox, user, paintRv); };
      SessionReviews.bind(rvBox, user, paintRv);
    }
    if (global.Tryout) Tryout.bindStudentCard(container);
    const viewAll = document.getElementById('viewAllAsg');
    if (viewAll) viewAll.addEventListener('click', () => Dashboard.navigate('assignments'));
    const goLb = document.getElementById('goLeaderboard');
    if (goLb) goLb.addEventListener('click', () => Dashboard.navigate('leaderboard'));
    const setDream = document.getElementById('setDreamBtn');
    if (setDream) setDream.addEventListener('click', () => UtbkTarget.openForm(DB.getUser(user.id) || user, () => Dashboard.refreshSelf()));
    const ovUt = document.getElementById('ovUtbk');
    if (ovUt) UtbkTarget.bind(ovUt, user, () => Dashboard.refreshSelf());
    const goBrowse = document.getElementById('goBrowse');
    if (goBrowse) goBrowse.addEventListener('click', (e) => { e.preventDefault(); Dashboard.navigate('browse'); });
    container.querySelectorAll('[data-goto-asg]').forEach(b => b.addEventListener('click', () => {
      Dashboard.navigate('assignments');
    }));
    container.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => {
      currentCourseId = b.dataset.open;
      Dashboard.navigate('my-courses');
    }));
  }

  /** Form cepat untuk mengatur universitas & jurusan impian (dipakai sambutan). */
  function courseCard(c, idx) {
    const tutors = DB.courseTutorNames(c);
    const sid = global.Dashboard && Dashboard.currentUser ? Dashboard.currentUser.id : null;
    const matCount = sid ? DB.studentContent('material', sid, c.id).length : DB.getMaterialsByCourse(c.id).length;
    const asgCount = sid ? DB.studentContent('assignment', sid, c.id).length : DB.getAssignmentsByCourse(c.id).length;
    return `
      <div class="course-card">
        <div class="course-banner ${UI.bannerClass(idx)}">${UI.esc(DB.courseMark(c))}</div>
        <div class="course-body">
          <h4>${UI.esc(c.title)}</h4>
          <div class="meta">${UI.esc(c.category || 'Umum')}</div>
          <div class="course-tutors">Tutor: <strong>${UI.esc(tutors || 'belum ditentukan')}</strong></div>
          <p>${UI.esc(c.description)}</p>
        </div>
        <div class="course-footer">
          <span>${matCount} materi • ${asgCount} tugas</span>
          <button class="btn btn-sm btn-primary" data-open="${c.id}">Buka</button>
        </div>
      </div>
    `;
  }

  function renderMyCourses(container, user) {
    const courses = DB.visibleCoursesForStudent(user.id);
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Kelas yang Saya Ikuti (${courses.length})</h3>
          <button class="btn btn-secondary btn-sm" id="browseBtn">+ Gabung Kelas Baru</button>
        </div>
        ${courses.length === 0 ? emptyState('Belum bergabung ke kelas manapun.') :
          `<div class="course-grid">${courses.map((c, i) => courseCard(c, i)).join('')}</div>`}
      </div>
    `;
    document.getElementById('browseBtn').addEventListener('click', () => Dashboard.navigate('browse'));
    container.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => {
      currentCourseId = b.dataset.open;
      Dashboard.navigate('my-courses');
    }));
  }

  /* Jelajah Kelas — pendaftaran mandiri tetap tersedia, namun setiap kelas
   * dapat dilindungi password yang diatur oleh admin atau guru pengajar. */
  function renderBrowse(container, user) {
    // Kelas yang dimatikan admin tidak tampil di Jelajah Kelas.
    const all = DB.getCourses().filter(c => c.active !== false);
    const lockedCount = all.filter(c => DB.hasCoursePassword(c.id)).length;

    container.innerHTML = `
      <div class="card">
        <div class="alert alert-info" style="margin-bottom:0;">
          🔐 <strong>Kelas berpassword.</strong> Penempatan kelas utama diatur oleh <strong>Admin</strong>.
          Di halaman ini Anda masih bisa bergabung sendiri, tetapi kelas bertanda <strong>Terkunci</strong>
          memerlukan password dari admin atau tutor pengajarnya.
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          ${UI.secHead('🔎', `Jelajah Kelas (${all.length})`, `${lockedCount} kelas terkunci • ${all.length - lockedCount} kelas terbuka`)}
          <input type="search" id="searchBox" placeholder="Cari kelas..." style="padding:8px 12px;border:1px solid var(--gray-300);border-radius:6px;max-width:240px;" />
        </div>
        <div id="browseList"></div>
      </div>
    `;

    const renderList = (q = '') => {
      const list = document.getElementById('browseList');
      const filter = q.trim().toLowerCase();
      const filtered = all.filter(c =>
        !filter || c.title.toLowerCase().includes(filter) || (c.category || '').toLowerCase().includes(filter) || (c.description || '').toLowerCase().includes(filter));
      if (filtered.length === 0) { list.innerHTML = emptyState('Tidak ada kelas cocok.'); return; }
      list.innerHTML = `<div class="course-grid">${filtered.map((c, i) => {
        const tutors = DB.courseTutorNames(c);
        const enrolled = DB.isEnrolled(c.id, user.id);
        const locked = DB.hasCoursePassword(c.id);
        return `<div class="course-card">
          <div class="course-banner ${UI.bannerClass(i)}">
            ${UI.esc(DB.courseMark(c))}
            <span class="lock-chip">${locked ? '🔒 Terkunci' : '🔓 Terbuka'}</span>
          </div>
          <div class="course-body">
            <h4>${UI.esc(c.title)}</h4>
            <div class="meta">${UI.esc(c.category || 'Umum')}</div>
            <div class="course-tutors">Tutor: <strong>${UI.esc(tutors || 'belum ditentukan')}</strong></div>
            <p>${UI.esc(c.description)}</p>
            ${locked && !enrolled ? '<div class="muted small">Butuh password kelas untuk bergabung.</div>' : ''}
          </div>
          <div class="course-footer">
            <span>${DB.getEnrollmentsByCourse(c.id).length} mentee</span>
            ${enrolled
              ? '<span class="badge badge-success">Sudah Bergabung</span>'
              : `<button class="btn btn-sm btn-primary" data-enroll="${c.id}">${locked ? '🔒 Masukkan Password' : 'Gabung'}</button>`}
          </div>
        </div>`;
      }).join('')}</div>`;

      list.querySelectorAll('[data-enroll]').forEach(b => b.addEventListener('click', () => {
        const courseId = b.dataset.enroll;
        const course = DB.getCourse(courseId);
        if (!course) return;
        const join = () => {
          DB.enroll(courseId, user.id, 'self');
          UI.toast(`Berhasil bergabung ke kelas ${course.title}. 🎉`);
          // Beritahu guru pengajar + orang tua siswa agar data tetap sinkron
          const tids = DB.courseTeacherIds(course);
          if (tids.length) DB.notifyUsers(tids, {
            type: 'kelas', icon: '👋', title: 'Mentee baru bergabung',
            body: `${user.name} bergabung ke kelas ${course.title}.`, link: 'courses'
          });
          DB.getParentsOfStudent(user.id).forEach(p => DB.addNotification({
            userId: p.id, type: 'kelas', icon: '📚',
            title: `${user.name} bergabung kelas baru`,
            body: `Kelas ${course.title}.`,
            link: 'anak-kelas'
          }));
          if (window.Dashboard) Dashboard.refreshNotifications();
          renderList(document.getElementById('searchBox').value);
        };
        // Gerbang password hanya muncul bila kelas dilindungi
        Shared.openCoursePasswordGate(course, user, join);
      }));
      if (window.Effects) Effects.enhance(list);
    };
    renderList();
    document.getElementById('searchBox').addEventListener('input', (e) => renderList(e.target.value));
  }

  function renderCourseDetail(container, user) {
    const course = DB.getCourse(currentCourseId);
    if (!course || course.active === false || !DB.isEnrolled(course.id, user.id)) {
      currentCourseId = null;
      return renderMyCourses(container, user);
    }
    const tutors = DB.courseTutorNames(course);
    const materials = DB.studentContent('material', user.id, course.id);
    const assignments = DB.studentContent('assignment', user.id, course.id);

    container.innerHTML = `
      <div class="flex-between mb-2">
        <button class="btn btn-secondary btn-sm" id="backBtn">← Kembali</button>
        <button class="btn btn-danger btn-sm" id="leaveBtn">Keluar dari Kelas</button>
      </div>
      <div class="card">
        <h3 class="mt-0">${UI.esc(course.title)}</h3>
        <div class="muted small">${UI.esc(course.category || 'Umum')} • Tutor: <strong>${UI.esc(tutors || 'belum ditentukan')}</strong></div>
        <p class="mt-2">${UI.esc(course.description)}</p>
      </div>

      ${Jadwal.courseScheduleCardHtml(course, user, { linkToJadwal: true })}

      <div class="tabs">
        <button class="tab-btn active" data-tab="materials">Materi (${materials.length})</button>
        <button class="tab-btn" data-tab="modules">Modul (${DB.studentContent('module', user.id, course.id).length})</button>
        <button class="tab-btn" data-tab="recordings">Rekaman (${DB.studentContent('recording', user.id, course.id).length})</button>
        <button class="tab-btn" data-tab="assignments">Tugas (${assignments.length})</button>
        <button class="tab-btn" data-tab="cbts">CBT (${DB.studentContent('cbt', user.id, course.id).length})</button>
        <button class="tab-btn" data-tab="whiteboard">Whiteboard</button>
        <button class="tab-btn" data-tab="attendance">Presensi</button>
      </div>
      <div id="tabContent"></div>
    `;
    document.getElementById('backBtn').addEventListener('click', () => {
      currentCourseId = null;
      Dashboard.navigate('my-courses');
    });
    const goJ = document.getElementById('csGoJadwal');
    if (goJ) goJ.addEventListener('click', () => Dashboard.navigate('jadwal-siswa'));
    document.getElementById('leaveBtn').addEventListener('click', () => {
      if (!UI.confirmDialog('Keluar dari kelas ini?')) return;
      DB.unenroll(course.id, user.id);
      currentCourseId = null;
      UI.toast('Keluar dari kelas.', 'info');
      Dashboard.navigate('my-courses');
    });
    document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      const el = document.getElementById('tabContent');
      if (global.WbHub) WbHub.destroy();
      if (tab === 'materials') renderCourseMaterials(el, course, user);
      else if (tab === 'modules') renderCourseModules(el, course, user);
      else if (tab === 'recordings') renderCourseRecordings(el, course, user);
      else if (tab === 'assignments') renderCourseAssignments(el, course, user);
      else if (tab === 'cbts') renderCourseCbts(el, course, user);
      else if (tab === 'whiteboard') WbHub.render({ container: el, course, user });
      else if (tab === 'attendance') renderCourseAttendance(el, course, user);
    }));
    renderCourseMaterials(document.getElementById('tabContent'), course, user);
  }

  function renderCourseMaterials(el, course, user) {
    const materials = DB.sortContent(DB.studentContent('material', user.id, course.id));
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Materi Pembelajaran</h3></div>
        <div id="matSearch"></div>
      </div>
    `;
    DataSearch.mount({
      container: el.querySelector('#matSearch'),
      items: materials,
      placeholder: 'Cari judul atau isi materi…',
      fields: m => [m.title, DataSearch.plain(m.content || ''), m.link, global.Topics && Topics.labelOf(m) ? Topics.labelOf(m).text : '', (DB.getUser(m.authorId || m.createdBy) || {}).name, UI.fmtDate(DB.contentWhen(m))],
      sorts: ContentEditor.orderSorts(),
      pageSize: 10,
      empty: 'Tutor belum mengunggah materi.',
      render: (rows, ctx) => rows.map(m => `
            <div class="list-item">
              <div class="flex-between"><div class="title">${ctx.highlight(m.title)}</div>${ContentEditor.orderControlsHtml('material', m, materials, user, course)}</div>
              ${global.Topics ? Topics.chipsHtml(m) : ''}
              <div class="meta">${credit(m, course)} • 🗓️ ${UI.fmtDateTime(DB.contentWhen(m))}</div>
              <div class="content rt-content">${RichText.render(m.content || '')}</div>
              ${m.link ? `<div class="mt-1"><a href="${UI.esc(m.link)}" target="_blank" rel="noopener">Buka tautan →</a></div>` : ''}
            </div>`).join('')
    });
  }

  /** "Batas 20 Des 23.59 WIB" (plus keterangan susulan milik mentee ini). */
  function dueText(a, sid) {
    const due = DB.assignmentDue(a, sid);
    if (!due) return 'Tanpa batas';
    const x = DB.assignmentExtension(a, sid);
    return x && due > DB.assignmentBaseDue(a) ? `<span class="asg-susulan">Susulan sampai ${UI.esc(UI.fmtDateTime(due))}</span>` : `Batas ${UI.esc(UI.fmtDateTime(due))}`;
  }
  function dueBadge(a, sid) {
    const closed = DB.assignmentClosed(a, sid);
    const x = DB.assignmentExtension(a, sid);
    return `<span class="badge ${closed ? 'badge-danger' : (x ? 'badge-warning' : 'badge-info')}">${closed ? 'Ditutup' : (x ? 'Susulan' : 'Batas')} ${UI.esc(UI.fmtDateTime(DB.assignmentDue(a, sid)))}</span>`;
  }

  function renderCourseAssignments(el, course, user) {
    const assignments = DB.studentContent('assignment', user.id, course.id).slice().sort((a, b) => DB.assignmentDue(a, user.id) - DB.assignmentDue(b, user.id));
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Daftar Tugas</h3></div>
        ${assignments.length === 0 ? emptyState('Belum ada tugas.') :
          assignments.map(a => {
            const sub = DB.getSubmissionByStudent(a.id, user.id);
            const closed = DB.assignmentClosed(a, user.id);
            let statusBadge = '<span class="badge badge-info">Belum Dikerjakan</span>';
            if (sub && sub.grade != null) statusBadge = `<span class="badge badge-success">Nilai: ${sub.grade}</span>`;
            else if (sub) statusBadge = '<span class="badge badge-warning">Menunggu Nilai</span>';
            else if (closed) statusBadge = '<span class="badge badge-danger">Tidak mengumpulkan</span>';
            const qCount = (a.questionIds || []).length;
            return `
              <div class="list-item">
                <div class="flex-between">
                  <div class="title">${UI.esc(a.title)}</div>
                  <div class="flex-gap">
                    <span class="badge badge-gray">${a.mode === 'soal' ? `🧮 ${qCount} soal` : '✍️ Uraian'}</span>
                    ${statusBadge}
                  </div>
                </div>
                <div class="meta">${credit(a, course)} • ${dueText(a, user.id)}</div>
                <div class="content rt-content">${RichText.render(a.description || '')}</div>
                ${sub ? `<div class="muted small">Dikirim ${UI.fmtDateTime(sub.submittedAt)}${sub.feedback ? ' • Feedback: ' + UI.esc(sub.feedback) : ''}</div>` : ''}
                <div class="flex-gap mt-1">
                  <button class="btn btn-sm ${closed ? 'btn-secondary' : 'btn-primary'}" data-submit="${a.id}">${closed ? 'Lihat' : (sub ? 'Ubah Jawaban' : 'Kerjakan')}</button>
                </div>
              </div>
            `;
          }).join('')}
      </div>
    `;
    el.querySelectorAll('[data-submit]').forEach(b => b.addEventListener('click', () => openSubmitForm(b.dataset.submit, user)));
  }

  /** "sisa 2 hari", "sisa 3 jam 10 menit", atau '' bila sudah lewat. */
  function timeLeft(ms) {
    if (ms <= 0) return '';
    const m = Math.ceil(ms / 60000);
    if (m >= 2880) return `sisa ${Math.floor(m / 1440)} hari`;
    if (m >= 60) return `sisa ${Math.floor(m / 60)} jam ${m % 60} menit`;
    return `sisa ${m} menit`;
  }
  function dueChipHtml(asg, sid) {
    const due = DB.assignmentDue(asg, sid);
    if (!due) return '<span class="asgw-due">Tanpa batas waktu</span>';
    const left = due - Date.now();
    const state = left <= 0 ? 'closed' : (left < 24 * 3600000 ? 'soon' : 'open');
    const susulan = DB.assignmentExtension(asg, sid) && due > DB.assignmentBaseDue(asg);
    return `<span class="asgw-due" data-state="${state}"><b>${susulan ? 'Susulan' : (left <= 0 ? 'Ditutup' : 'Batas')}</b> ${UI.esc(UI.fmtDateTime(due))}${left > 0 ? ` <em>${timeLeft(left)}</em>` : ''}</span>`;
  }
  function assignmentHeadHtml(asg, course, user, extra) {
    return `
      <header class="asgw-head">
        <div class="asgw-title"><strong>${UI.esc(asg.title)}</strong><span class="muted small">${credit(asg, course)}${extra || ''}</span></div>
        <div id="asgDue">${dueChipHtml(asg, user.id)}</div>
      </header>
      ${asg.description ? `<details class="asgw-instr" open><summary>Instruksi tugas</summary><div class="content rt-content">${RichText.render(asg.description)}</div></details>` : ''}`;
  }
  const draftKeyOf = (userId, assignmentId) => `lms_assignment_draft:${userId}:${assignmentId}`;
  /**
   * Draf di perangkat. Setelah dikirim, draf tetap disimpan sampai jawaban di server sama
   * persis; bila server menolak (mis. sinyal baru kembali lewat batas), isinya tidak hilang.
   */
  function readDraft(userId, assignmentId, sub) {
    const key = draftKeyOf(userId, assignmentId);
    let d = null;
    try { d = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { d = null; }
    if (!d) return null;
    const same = sub && (d.answers && Object.keys(d.answers).length
      ? JSON.stringify(d.answers) === JSON.stringify(sub.answers || {})
      : String(d.content || '') === String(sub.content || ''));
    if (same) { try { localStorage.removeItem(key); } catch (e) { /* noop */ } return null; }
    // Draf yang belum pernah dikirim dan lebih lama dari jawaban terakhir sudah usang.
    if (!d.sent && sub && d.savedAt <= (sub.submittedAt || 0)) return null;
    return d;
  }
  const gradeBoxHtml = (sub) => (sub && sub.grade != null
    ? `<div class="alert alert-info"><strong>Nilai: ${UI.esc(sub.grade)}</strong>${sub.feedback ? ' — ' + UI.esc(sub.feedback) : ''}</div>` : '');

  /** Pengumpulan sudah ditutup: lihat jawaban sendiri, nilai, dan minta susulan. */
  function openClosedAssignment(asg, sub, user) {
    const course = DB.getCourse(asg.courseId);
    const questions = asg.mode === 'soal' ? (asg.questionIds || []).map(id => DB.getQuestion(id)).filter(Boolean) : [];
    const answers = (sub && sub.answers) || {};
    const unsent = readDraft(user.id, asg.id, sub);
    const key = `lms_susulan_ask:${user.id}:${asg.id}`;
    const asked = Date.now() - (Number(localStorage.getItem(key)) || 0) < 12 * 3600000;
    UI.modal.open(sub ? 'Jawaban Saya' : 'Tugas Ditutup', `
      <div class="asgw">
        ${assignmentHeadHtml(asg, course, user)}
        <div class="asgw-closed" role="status">
          <div><strong>Pengumpulan sudah ditutup.</strong>
          <span>${sub ? `Jawabanmu dikirim ${UI.esc(UI.fmtDateTime(sub.submittedAt))}.` : 'Kamu belum mengumpulkan tugas ini.'} Hanya tutor yang dapat membuka susulan.</span></div>
          <button type="button" class="btn btn-sm btn-secondary" id="askSusulan" ${asked ? 'disabled' : ''}>${asked ? 'Permintaan susulan terkirim' : 'Minta susulan'}</button>
        </div>
        <form class="asgw-ask" id="askForm" hidden>
          <label for="askWhy">Kenapa kamu perlu susulan?</label>
          <textarea id="askWhy" rows="3" maxlength="200" placeholder="mis. Sakit dan baru bisa mengerjakan hari ini"></textarea>
          <button type="submit" class="btn btn-sm btn-primary">Kirim ke tutor</button>
        </form>
        ${gradeBoxHtml(sub)}
        ${unsent && unsent.content && RichText.plain(unsent.content, 50).trim() ? `<div class="asgw-unsent"><strong>Ada draf di perangkat ini yang belum diterima server.</strong>
          <span class="muted small">Tunjukkan ke tutor atau minta susulan; draf otomatis terisi lagi saat susulan dibuka.</span>
          <div class="asgw-answer rt-content">${RichText.render(unsent.content)}</div></div>` : ''}
        ${questions.length ? `<div class="asgw-readonly">${questions.map((q, i) => `
          <div class="asg-q"><div class="asg-q-head"><span class="asg-q-n">${i + 1}</span><span class="badge badge-gray">${UI.esc(q.questionType || 'Pilihan Ganda')}</span></div>
            <div class="asg-q-text rt-content">${RichText.render(q.text || '')}</div>
            <fieldset class="asg-q-answer asgw-locked" disabled>${answerInputHtml(q, answers[q.id])}</fieldset>
            ${QFlags.bar('b:' + q.id, { text: q.text, subject: q.subject, context: 'Tugas ' + asg.title, compact: true })}</div>`).join('')}</div>`
          : (sub && sub.content ? `<h4 class="asgw-sub-h">Jawabanmu</h4><div class="asgw-answer rt-content">${RichText.render(sub.content)}</div>` : '')}
      </div>`, { fullscreenToggle: true, fullKey: 'siswa-tugas' });
    const ask = document.getElementById('askSusulan');
    const form = document.getElementById('askForm');
    ask.addEventListener('click', () => { form.hidden = false; document.getElementById('askWhy').focus(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const why = document.getElementById('askWhy').value.replace(/[<>]/g, '').trim();
      if (why.length < 5) { UI.toast('Tuliskan alasanmu (minimal 5 karakter).', 'error'); return; }
      const ids = new Set([asg.createdBy].concat(course ? DB.courseTeacherIds(course) : []).filter(Boolean));
      DB.notifyUsers([...ids], { type: 'tugas', icon: '🕘', title: `${user.name} meminta susulan`,
        body: `${asg.title}${course ? ' (' + DB.courseTitle(course) + ')' : ''}: ${why.slice(0, 200)}`, link: 'grading' });
      localStorage.setItem(key, String(Date.now()));
      form.hidden = true;
      ask.disabled = true;
      ask.textContent = 'Permintaan susulan terkirim';
      UI.toast('Permintaan susulan dikirim ke tutor.', 'success');
    });
  }

  /**
   * Kerjakan tugas.
   * Tugas "uraian" memakai editor teks kaya; tugas "berbasis soal" memakai
   * kedelapan format soal yang sama dengan CBT dan langsung dinilai otomatis
   * untuk format objektif.
   */
  function openSubmitForm(assignmentId, user) {
    const asg = DB.getAssignment(assignmentId);
    if (!asg) { UI.toast('Tugas tidak ditemukan.', 'error'); return; }
    const sub = DB.getSubmissionByStudent(assignmentId, user.id);
    if (DB.assignmentClosed(asg, user.id)) { openClosedAssignment(asg, sub, user); return; }
    const course = DB.getCourse(asg.courseId);
    const isSoal = asg.mode === 'soal' && (asg.questionIds || []).length;

    const draftKey = draftKeyOf(user.id, assignmentId);
    const savedDraft = readDraft(user.id, assignmentId, sub);
    const answers = Object.assign({}, (sub && sub.answers) || {}, (savedDraft && savedDraft.answers) || {});
    const questions = isSoal ? (asg.questionIds || []).map(id => DB.getQuestion(id)).filter(Boolean) : [];
    const initialContent = savedDraft && Object.prototype.hasOwnProperty.call(savedDraft, 'content')
      ? savedDraft.content : ((sub && sub.content) || '');

    const footer = `
      <div class="asgw-foot">
        <span class="muted small">${isSoal ? '' : '<b id="asgWords">0</b> kata • '}<span id="asgDraftStatus">${savedDraft ? 'Draf dipulihkan • ' + UI.fmtRelative(savedDraft.savedAt) : 'Draf tersimpan otomatis'}</span></span>
        <div class="flex-gap">
          <button type="button" class="btn btn-secondary" id="cancelBtn">Simpan draf & tutup</button>
          <button type="submit" class="btn btn-primary">${sub ? 'Perbarui jawaban' : 'Kirim jawaban'}</button>
        </div>
      </div>`;
    const body = `
      <form id="submitForm" class="form asgw">
        ${assignmentHeadHtml(asg, course, user, isSoal ? ` • ${questions.length} soal` : '')}
        ${gradeBoxHtml(sub)}
        ${isSoal ? '<div id="asgQuestions"></div>' : `
        <div class="asgw-paper">
          ${Editor.toolbarHtml('asgAnswer', { compact: true })}
          <div id="asgAnswer" class="qe-editor asg-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Jawaban Anda" enterkeyhint="enter"
               data-ph="Tulis jawabanmu di sini…">${initialContent}</div>
        </div>`}
        ${footer}
      </form>`;

    // Mode aman setara CBT (Pengaturan → Mode Aman): layar penuh, tanpa pindah tab, salin/tempel diblokir.
    const gcfg = global.ExamGuard ? ExamGuard.settingsFor('assignments') : { on: false };
    UI.modal.open(sub ? 'Ubah Jawaban' : 'Kerjakan Tugas', body, gcfg.on ? { fullscreenToggle: true, fullscreen: true } : { fullscreenToggle: true, fullKey: 'siswa-tugas' });
    const formEl = document.getElementById('submitForm');
    const vio = [];
    let guard = null;
    if (gcfg.on) {
      guard = ExamGuard.start({
        title: 'tugas', root: formEl, alive: () => UI.modal.isOpen() && document.getElementById('submitForm') === formEl, sec: gcfg.sec,
        onViolation: (type) => vio.push({ at: Date.now(), type: String(type).slice(0, 120) }),
        onLimit: (count) => {
          const ids = new Set([asg.createdBy].concat(course ? DB.courseTeacherIds(course) : []).filter(Boolean));
          DB.notifyUsers([...ids], { type: 'tugas', icon: '🚨', title: 'Pelanggaran saat mengerjakan tugas', body: `${user.name} mencatat ${count} pelanggaran pada tugas ${asg.title}.`, link: 'grading' });
        }
      });
      formEl.querySelector('.asgw-head').insertAdjacentHTML('afterend', '<div class="asgw-guard"><span class="guard-chip">🛡 Mode aman</span> <span class="small">Pindah tab, menyalin soal, dan menempel teks dicatat dan dilaporkan ke tutor.</span></div>');
    }
    const endGuard = () => { if (guard) { guard.stop(); guard = null; } };

    // Hitung mundur diperbarui berkala; saat batas lewat, pengumpulan dikunci.
    const ticker = setInterval(() => {
      const chip = document.getElementById('asgDue');
      if (!formEl.isConnected || !chip) { clearInterval(ticker); return; }
      const latest = DB.getAssignment(assignmentId) || asg;
      chip.innerHTML = dueChipHtml(latest, user.id);
      if (DB.assignmentClosed(latest, user.id)) {
        clearInterval(ticker);
        const btn = formEl.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Batas sudah lewat';
        saveDraft();
        UI.toast('Batas pengumpulan sudah lewat. Draf tersimpan di perangkat ini; minta susulan ke tutor.', 'error');
      }
    }, 20000);

    let draftTimer = null;
    function saveDraft() {
      if (draftTimer) clearTimeout(draftTimer);
      draftTimer = null;
      const ed = document.getElementById('asgAnswer');
      const draft = {
        assignmentId, studentId: user.id, savedAt: Date.now(),
        answers: isSoal ? answers : {},
        content: !isSoal && ed ? RichText.sanitize(ed.innerHTML) : ''
      };
      const status = document.getElementById('asgDraftStatus');
      try {
        localStorage.setItem(draftKey, JSON.stringify(draft));
        if (status) status.textContent = 'Draf tersimpan';
      } catch (e) { if (status) status.textContent = 'Draf gagal disimpan (penyimpanan penuh)'; }
    }
    function scheduleDraft() {
      const status = document.getElementById('asgDraftStatus');
      if (status) status.textContent = 'Menyimpan draf…';
      if (draftTimer) clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, 1000);
    }
    const countWords = () => {
      const ed = document.getElementById('asgAnswer');
      const el = document.getElementById('asgWords');
      if (ed && el) el.textContent = (ed.innerText.trim().match(/\S+/g) || []).length;
    };

    if (isSoal) {
      const box = document.getElementById('asgQuestions');
      box.innerHTML = questions.map((q, i) => `
        <div class="asg-q" data-qid="${UI.esc(q.id)}">
          <div class="asg-q-head">
            <span class="asg-q-n">${i + 1}</span>
            <span class="badge badge-gray">${UI.esc(q.questionType || 'Pilihan Ganda')}</span>
          </div>
          <div class="asg-q-text rt-content">${RichText.render(q.text || '')}</div>
          <div class="asg-q-answer">${answerInputHtml(q, answers[q.id])}</div>
          ${QFlags.bar('b:' + q.id, { text: q.text, subject: q.subject, context: 'Tugas ' + asg.title, compact: true })}
        </div>`).join('');
      bindAnswerInputs(box, answers, scheduleDraft);
    } else {
      Editor.setHost(document.getElementById('genericModal'));
      Editor.attach(document.getElementById('modalBody'), { onInput: () => { scheduleDraft(); countWords(); } });
      countWords();
    }

    document.getElementById('cancelBtn').addEventListener('click', () => {
      saveDraft(); clearInterval(ticker); endGuard(); Editor.setHost(null); UI.modal.close();
    });
    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      if (DB.assignmentClosed(DB.getAssignment(assignmentId) || asg, user.id)) {
        saveDraft();
        UI.toast('Batas pengumpulan sudah lewat. Minta susulan ke tutor.', 'error');
        return;
      }
      let payload;
      if (isSoal) {
        const answered = questions.filter(q => {
          const v = answers[q.id];
          if (v == null || v === '') return false;
          if (Array.isArray(v)) return v.some(x => x != null && x !== '');
          return true;
        }).length;
        if (!answered) { UI.toast('Jawab minimal satu soal sebelum mengirim.', 'error'); return; }
        if (answered < questions.length && !UI.confirmDialog(`${questions.length - answered} soal belum dijawab. Tetap kirim?`)) return;
        // Skor otomatis untuk format objektif; esai tetap dinilai tutor
        let auto = 0, autoTotal = 0;
        questions.forEach(q => {
          const g = global.Exam ? Exam.gradeQuestion(q, answers[q.id]) : { auto: false };
          if (g.auto) { autoTotal++; if (g.correct) auto++; }
        });
        const hasEssay = questions.some(q => (q.questionType || '') === 'Esai');
        payload = { answers, content: '', autoCorrect: auto, autoTotal, submittedAt: Date.now() };
        // Bila seluruh soal objektif, nilai final bisa langsung ditetapkan
        if (!hasEssay && autoTotal) {
          payload.grade = Math.round((auto / autoTotal) * (asg.maxScore || 100));
          payload.feedback = `Dinilai otomatis: ${auto}/${autoTotal} benar.`;
        }
      } else {
        const ed = document.getElementById('asgAnswer');
        const content = RichText.sanitize(ed ? ed.innerHTML : '');
        if (!RichText.plain(content, 400).trim()) { UI.toast('Jawaban masih kosong.', 'error'); return; }
        payload = { content, submittedAt: Date.now() };
      }

      if (vio.length || (sub && sub.violations)) payload.violations = ((sub && sub.violations) || []).concat(vio).slice(0, 200);
      clearInterval(ticker);
      endGuard();
      if (sub) DB.updateSubmission(sub.id, AutoGrader.invalidateOnAnswerChange(sub, payload));
      else DB.addSubmission(Object.assign({ assignmentId, studentId: user.id }, payload));
      // Antrean kirim langsung ditulis ke perangkat; bila offline terkirim otomatis saat sinyal kembali.
      if (global.Sync && Sync.saveNow) Sync.saveNow();
      const offline = !!(global.SafeSave && !SafeSave.net().online);
      if (draftTimer) clearTimeout(draftTimer);
      // Mode server: draf dipertahankan sampai server menerima (dibersihkan readDraft).
      try {
        if (global.Sync && Sync.isServer && Sync.isServer()) {
          localStorage.setItem(draftKey, JSON.stringify({ assignmentId, studentId: user.id, savedAt: Date.now(), sent: true,
            answers: isSoal ? answers : {}, content: payload.content || '' }));
        } else localStorage.removeItem(draftKey);
      } catch (err) { /* penyimpanan penuh */ }

      // Notifikasi ke tutor PEMBUAT tugas (bukan sembarang tutor kelas)
      const ownerId = (asg.createdBy) || (course && DB.courseTeacherIds(course)[0]);
      if (ownerId) {
        DB.addNotification({
          userId: ownerId, type: 'tugas', icon: '📥',
          title: sub ? 'Jawaban diperbarui' : 'Submission baru',
          body: `${user.name} — ${asg.title}${course ? ' (' + DB.courseTitle(course) + ')' : ''}.`,
          link: 'grading'
        });
      }
      DB.getParentsOfStudent(user.id).forEach(p => DB.addNotification({
        userId: p.id, type: 'tugas', icon: '✅',
        title: `${user.name} mengumpulkan tugas`,
        body: `${asg.title}${course ? ' • ' + DB.courseTitle(course) : ''}.`,
        link: 'anak-tugas'
      }));
      UI.toast(offline ? 'Sinyal sedang putus. Jawaban tersimpan di perangkat ini dan terkirim otomatis saat sinyal kembali.'
        : payload.grade != null ? `Jawaban terkirim. Nilai otomatis: ${payload.grade}. 🚀` : 'Jawaban terkirim. 🚀', offline ? 'info' : 'success');
      Editor.setHost(null);
      UI.modal.close();
      Dashboard.refresh();
    });
  }

  /**
   * Pengacakan tetap (deterministik) berdasarkan kunci teks.
   * Dipakai agar soal Urutan dan Menjodohkan tidak menampilkan kunci apa
   * adanya, tetapi urutannya tidak berubah setiap kali dirender ulang.
   */
  function seededShuffle(arr, seed) {
    const out = arr.slice();
    let h = 2166136261;
    const key = String(seed || '');
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
    let x = (h >>> 0) || 1;
    const next = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  /**
   * Kolom jawaban sesuai format soal.
   * PENTING: bentuk nilai jawaban harus sama persis dengan yang diharapkan
   * Exam.gradeQuestion agar penilaian otomatis konsisten dengan CBT:
   *   Pilihan Ganda / Benar-Salah -> Number (indeks)
   *   Pilihan Lebih dari Satu     -> Array<Number>
   *   Benar/Salah Majemuk         -> Array<Boolean> (indeks = pernyataan)
   *   Majemuk Kompleks            -> Array<Number>  (indeks kolom per pernyataan)
   *   Menjodohkan                 -> Array<String>  (indeks = pasangan)
   *   Urutan                      -> Array<String>  (teks asli item)
   *   Isian Singkat / Esai        -> String
   */
  function answerInputHtml(q, val) {
    const fmt = q.questionType || 'Pilihan Ganda';
    const opts = q.options || [];
    if (fmt === 'Pilihan Ganda' || fmt === 'Benar/Salah') {
      return opts.map((o, i) => `
        <label class="asg-opt ${Number(val) === i ? 'is-on' : ''}">
          <input type="radio" name="q_${UI.esc(q.id)}" value="${i}" ${Number(val) === i ? 'checked' : ''} />
          <span class="ao-k">${String.fromCharCode(65 + i)}</span>
          <span class="rt-content">${RichText.render(o)}</span>
        </label>`).join('');
    }
    if (fmt === 'Pilihan Lebih dari Satu') {
      const arr = Array.isArray(val) ? val.map(String) : [];
      return opts.map((o, i) => `
        <label class="asg-opt ${arr.includes(String(i)) ? 'is-on' : ''}">
          <input type="checkbox" data-multi="${UI.esc(q.id)}" value="${i}" ${arr.includes(String(i)) ? 'checked' : ''} />
          <span class="ao-k">${String.fromCharCode(65 + i)}</span>
          <span class="rt-content">${RichText.render(o)}</span>
        </label>`).join('');
    }
    if (fmt === 'Isian Singkat') {
      return `<input type="text" class="input" data-short="${UI.esc(q.id)}" value="${UI.esc(val || '')}"
                     placeholder="Tulis jawaban singkat" />`;
    }
    if (fmt === 'Majemuk Kompleks') {
      const cols = DB.qMatrixColumns(q);
      const cur = DB.qMatrixAnswer(q, val);
      return `<div class="table-wrap"><table class="table asg-matrix"><thead><tr><th>Pernyataan</th>${cols.map(c => `<th class="ct">${UI.esc(c)}</th>`).join('')}</tr></thead><tbody>
        ${(q.statements || []).map((st, si) => `<tr>
            <td class="rt-content">${RichText.render(st.text || '')}</td>
            ${cols.map((c, ci) => `<td class="ct"><input type="radio" name="mtx_${UI.esc(q.id)}_${si}" data-mtx="${UI.esc(q.id)}" data-si="${si}" value="${ci}" aria-label="${UI.esc(c)}" ${cur[si] === ci ? 'checked' : ''} /></td>`).join('')}
          </tr>`).join('')}
      </tbody></table></div>`;
    }
    if (fmt === 'Benar/Salah Majemuk') {
      return `<div class="table-wrap"><table class="table"><thead><tr><th>Pernyataan</th><th>Benar</th><th>Salah</th></tr></thead><tbody>
        ${(q.statements || []).map((st, si) => {
          const cur = (Array.isArray(val) && val[si] != null) ? String(val[si]) : '';
          return `<tr>
            <td class="rt-content">${RichText.render(st.text || '')}</td>
            <td><input type="radio" name="cplx_${UI.esc(q.id)}_${si}" data-cplx="${UI.esc(q.id)}" data-si="${si}" value="true" ${cur === 'true' ? 'checked' : ''} /></td>
            <td><input type="radio" name="cplx_${UI.esc(q.id)}_${si}" data-cplx="${UI.esc(q.id)}" data-si="${si}" value="false" ${cur === 'false' ? 'checked' : ''} /></td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`;
    }
    if (fmt === 'Menjodohkan') {
      const rights = seededShuffle((q.pairs || []).map(pp => pp.right), q.id + '|match');
      return `<div class="asg-match">
        ${(q.pairs || []).map((pp, pi) => `
          <div class="am-row">
            <span class="rt-content">${RichText.render(pp.left || '')}</span>
            <select class="input" data-match="${UI.esc(q.id)}" data-pi="${pi}">
              <option value="">— pilih —</option>
              ${rights.map(r => `<option value="${UI.esc(r)}" ${(Array.isArray(val) && val[pi] === r) ? 'selected' : ''}>${UI.esc(RichText.plain(r, 60))}</option>`).join('')}
            </select>
          </div>`).join('')}
      </div>`;
    }
    if (fmt === 'Urutan') {
      const items = Array.isArray(val) && val.length
        ? val
        : seededShuffle((q.orderItems || []).slice(), q.id + '|order');
      return `<ol class="asg-order" data-order="${UI.esc(q.id)}">
        ${items.map(it => `<li data-raw="${UI.esc(it)}"><span class="rt-content">${RichText.render(it)}</span>
          <span class="ao-move"><button type="button" class="btn btn-sm btn-secondary" data-mv="up">↑</button>
          <button type="button" class="btn btn-sm btn-secondary" data-mv="down">↓</button></span></li>`).join('')}
      </ol>`;
    }
    // Esai
    return `<textarea class="input" rows="5" data-essay="${UI.esc(q.id)}"
                      placeholder="Tulis uraian jawaban Anda">${UI.esc(val || '')}</textarea>`;
  }

  /** Sambungkan semua kolom jawaban ke objek answers (bentuk sesuai grader). */
  function bindAnswerInputs(box, answers, onChange) {
    box.querySelectorAll('input[type="radio"][name^="q_"]').forEach(r => r.addEventListener('change', () => {
      const qid = r.name.slice(2);
      answers[qid] = Number(r.value);          // indeks sebagai ANGKA, seperti CBT
      r.closest('.asg-q-answer').querySelectorAll('.asg-opt').forEach(l =>
        l.classList.toggle('is-on', !!l.querySelector('input').checked));
    }));
    box.querySelectorAll('[data-multi]').forEach(cb => cb.addEventListener('change', () => {
      const qid = cb.dataset.multi;
      answers[qid] = [...box.querySelectorAll(`[data-multi="${qid}"]:checked`)].map(x => Number(x.value));
      box.querySelectorAll(`[data-multi="${qid}"]`).forEach(x =>
        x.closest('.asg-opt').classList.toggle('is-on', x.checked));
    }));
    box.querySelectorAll('[data-short]').forEach(inp => inp.addEventListener('input', () => {
      answers[inp.dataset.short] = inp.value;
    }));
    box.querySelectorAll('[data-essay]').forEach(t => t.addEventListener('input', () => {
      answers[t.dataset.essay] = t.value;
    }));
    // Majemuk Kompleks & Menjodohkan memakai ARRAY berindeks, bukan objek,
    // karena grader membacanya dengan ans[i].
    box.querySelectorAll('[data-cplx]').forEach(r => r.addEventListener('change', () => {
      const qid = r.dataset.cplx;
      if (!Array.isArray(answers[qid])) answers[qid] = [];
      answers[qid][Number(r.dataset.si)] = r.value === 'true';
    }));
    // Majemuk Kompleks (kolom kustom): simpan indeks kolom sebagai ANGKA
    box.querySelectorAll('[data-mtx]').forEach(r => r.addEventListener('change', () => {
      const qid = r.dataset.mtx;
      if (!Array.isArray(answers[qid])) answers[qid] = [];
      answers[qid][Number(r.dataset.si)] = Number(r.value);
    }));
    box.querySelectorAll('[data-match]').forEach(sel => sel.addEventListener('change', () => {
      const qid = sel.dataset.match;
      if (!Array.isArray(answers[qid])) answers[qid] = [];
      answers[qid][Number(sel.dataset.pi)] = sel.value;
    }));
    box.querySelectorAll('[data-order]').forEach(ol => {
      const qid = ol.dataset.order;
      // Simpan teks ASLI item (data-raw), bukan HTML hasil render, agar
      // perbandingan dengan kunci urutan tepat.
      const sync = () => {
        answers[qid] = [...ol.querySelectorAll('li')].map(li => li.dataset.raw || '');
      };
      ol.querySelectorAll('[data-mv]').forEach(btn => btn.addEventListener('click', () => {
        const li = btn.closest('li');
        if (btn.dataset.mv === 'up' && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling);
        if (btn.dataset.mv === 'down' && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li);
        sync();
      }));
      sync();
    });
    if (typeof onChange === 'function') {
      box.addEventListener('input', onChange);
      box.addEventListener('change', onChange);
      box.addEventListener('click', (e) => { if (e.target.closest('[data-mv]')) onChange(); });
    }
  }

  function renderAssignments(container, user) {
    const enrolled = DB.visibleCoursesForStudent(user.id).map(c => c.id);
    const allAsg = DB.studentContent('assignment', user.id)
      .slice().sort((a, b) => DB.assignmentDue(a, user.id) - DB.assignmentDue(b, user.id));
    container.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Semua Tugas (${allAsg.length})</h3></div>
        <div id="asgSearch"></div>
      </div>
    `;
    const stateOf = (a) => {
      const sub = DB.getSubmissionByStudent(a.id, user.id);
      if (sub && sub.grade != null) return 'graded';
      if (sub) return 'waiting';
      return DB.assignmentClosed(a, user.id) ? 'late' : 'todo';
    };
    const courses = enrolled.map(id => DB.getCourse(id)).filter(Boolean);
    DataSearch.mount({
      container: container.querySelector('#asgSearch'),
      items: allAsg,
      stateKey: 'siswa-asg-' + user.id,
      placeholder: 'Cari judul tugas, isi soal, kelas, atau subtest…',
      fields: a => { const c = DB.getCourse(a.courseId); return [a.title, DataSearch.plain(a.description || a.instructions || ''), c ? DB.courseTitle(c) : '', c ? c.subtest : '', UI.fmtDate(DB.assignmentDue(a, user.id))]; },
      filters: [
        { key: 'state', label: 'Semua status', get: stateOf, options: [
          { value: 'todo', label: 'Belum dikerjakan' }, { value: 'late', label: 'Lewat batas' },
          { value: 'waiting', label: 'Menunggu nilai' }, { value: 'graded', label: 'Sudah dinilai' }] },
        { key: 'course', label: 'Semua kelas', get: a => a.courseId, options: courses.map(c => ({ value: c.id, label: DB.courseTitle(c) })) }
      ],
      dateRange: a => DB.ymdOf(DB.assignmentDue(a, user.id)),
      sorts: [
        { key: 'due', label: 'Deadline terdekat', cmp: (a, b) => DB.assignmentDue(a, user.id) - DB.assignmentDue(b, user.id) },
        { key: 'due-desc', label: 'Deadline terjauh', cmp: (a, b) => DB.assignmentDue(b, user.id) - DB.assignmentDue(a, user.id) },
        { key: 'title', label: 'Judul A–Z', cmp: (a, b) => a.title.localeCompare(b.title) }
      ],
      pageSize: 15,
      empty: 'Belum ada tugas dari kelas yang diikuti.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Tugas</th><th>Kelas</th><th>Deadline</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${rows.map(a => {
              const c = DB.getCourse(a.courseId);
              const sub = DB.getSubmissionByStudent(a.id, user.id);
              const closed = DB.assignmentClosed(a, user.id);
              let status = '<span class="badge badge-info">Belum</span>';
              if (sub && sub.grade != null) status = `<span class="badge badge-success">Nilai ${sub.grade}</span>`;
              else if (sub) status = '<span class="badge badge-warning">Menunggu Nilai</span>';
              else if (closed) status = '<span class="badge badge-danger">Tidak mengumpulkan</span>';
              return `<tr>
                <td><strong>${ctx.highlight(a.title)}</strong></td>
                <td>${ctx.highlight(c ? DB.courseTitle(c) : '-')}</td>
                <td>${dueText(a, user.id)}</td>
                <td>${status}</td>
                <td><button class="btn btn-sm ${closed ? 'btn-secondary' : 'btn-primary'}" data-submit="${a.id}">${closed ? 'Lihat' : (sub ? 'Lihat/Ubah' : 'Kerjakan')}</button></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>`,
      onPaint: (res) => res.querySelectorAll('[data-submit]').forEach(b => b.addEventListener('click', () => openSubmitForm(b.dataset.submit, user)))
    });
  }

  function renderGrades(container, user) {
    const mySubs = DB.getSubmissionsByStudent(user.id).slice().sort((a, b) => b.submittedAt - a.submittedAt);
    const graded = mySubs.filter(s => s.grade != null);
    const avg = graded.length ? Math.round(graded.reduce((sum, s) => sum + s.grade, 0) / graded.length) : null;
    const best = graded.length ? Math.max(...graded.map(s => s.grade)) : null;

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Total Tugas</div><div class="value">${mySubs.length}</div></div>
        <div class="stat-card accent-success"><div class="label">Dinilai</div><div class="value">${graded.length}</div></div>
        <div class="stat-card accent-warning"><div class="label">Nilai Terbaik</div><div class="value">${best ?? '-'}</div></div>
        <div class="stat-card accent-danger"><div class="label">Rata-rata</div><div class="value">${avg ?? '-'}</div></div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Riwayat Nilai</h3></div>
        <div id="gradeSearch"></div>
      </div>
    `;
    DataSearch.mount({
      container: container.querySelector('#gradeSearch'),
      items: mySubs,
      stateKey: 'siswa-grades-' + user.id,
      placeholder: 'Cari judul tugas, kelas, nilai, atau feedback…',
      fields: x => { const a = DB.getAssignment(x.assignmentId); const c = a ? DB.getCourse(a.courseId) : null;
        return [a ? a.title : '', c ? DB.courseTitle(c) : '', x.feedback, x.grade != null ? String(x.grade) : '']; },
      filters: [{ key: 'state', label: 'Semua status', get: x => x.grade != null ? 'graded' : 'waiting',
        options: [{ value: 'graded', label: 'Sudah dinilai' }, { value: 'waiting', label: 'Menunggu' }] }],
      dateRange: x => DB.ymdOf(x.submittedAt),
      sorts: [
        { key: 'new', label: 'Terbaru', cmp: (a, b) => b.submittedAt - a.submittedAt },
        { key: 'grade', label: 'Nilai tertinggi', cmp: (a, b) => (b.grade ?? -1) - (a.grade ?? -1) }
      ],
      pageSize: 15,
      empty: 'Belum ada submission.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Tugas</th><th>Kelas</th><th>Dikirim</th><th>Nilai</th><th>Feedback</th></tr></thead>
          <tbody>
            ${rows.map(x => {
              const a = DB.getAssignment(x.assignmentId);
              const c = a ? DB.getCourse(a.courseId) : null;
              return `<tr>
                <td><strong>${ctx.highlight(a ? a.title : '-')}</strong></td>
                <td>${ctx.highlight(c ? DB.courseTitle(c) : '-')}</td>
                <td>${UI.fmtDateTime(x.submittedAt)}</td>
                <td>${x.grade == null ? '<span class="badge badge-warning">Menunggu</span>' : `<strong>${x.grade}</strong>`}</td>
                <td class="muted small">${ctx.highlight(x.feedback || '-')}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>`
    });
  }

  function renderProfile(container, user) {
    const stats = Shared.studentStats(user.id);
    const parents = DB.getParentsOfStudent(user.id);
    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Level</div><div class="value">${stats.level}</div><div class="sub">${stats.points} poin</div></div>
        <div class="stat-card accent-success"><div class="label">Kehadiran</div><div class="value">${stats.attendancePct}%</div><div class="sub">${stats.attendanceTotal} sesi tercatat</div></div>
        <div class="stat-card accent-warning"><div class="label">Rata Tugas</div><div class="value">${stats.avgAsg ?? '-'}</div><div class="sub">${stats.gradedCount} dinilai</div></div>
        <div class="stat-card accent-danger"><div class="label">Rata CBT (200–800)</div><div class="value">${stats.avgCbtScaled ?? '-'}</div><div class="sub">${stats.cbtDone} ujian selesai</div></div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('👤', 'Profil Saya', 'Data ini dipakai untuk sambutan dashboard & rekomendasi AI')}</div>
        <div class="profile-id">${Birthday.avatarHtml(DB.getUser(user.id), 64)}<div><strong>${UI.esc(user.name)}</strong>
          ${Birthday.badgesHtml(DB.getUser(user.id)) || '<div class="muted small">Isi tanggal lahir agar ulang tahunmu dirayakan otomatis 🎂</div>'}</div></div>
        <form id="profileForm" class="form">
          <div class="form-row">
            <div class="form-group"><label>Nama</label>
              <input name="name" required value="${UI.esc(user.name)}" /></div>
            <div class="form-group"><label>Username</label>
              <input value="${UI.esc(user.username)}" readonly /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Email</label>
              <input name="email" type="email" required value="${UI.esc(user.email || '')}" /></div>
            <div class="form-group"><label>No. Telepon</label>
              <input name="phone" value="${UI.esc(user.phone || '')}" placeholder="08xxxxxxxxxx" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Kelas Utama</label>
              <input value="${UI.esc(user.kelas || 'Belum ditempatkan')}" readonly aria-describedby="pfKelasHint" />
              <div class="muted small" id="pfKelasHint">Ditentukan admin. ${DB.studentSubtests(DB.getUser(user.id)).length
                ? `Subtest yang diikuti: ${UI.esc(DB.studentSubtests(DB.getUser(user.id)).map(n => (DB.subtestByName(n) || {}).short || n).join(', '))}.`
                : 'Kelas subtest mengikuti kelas utama secara otomatis.'}</div></div>
            <div class="form-group"><label>🎓 Universitas Impian</label>
              <input name="targetUniv" maxlength="120" value="${UI.esc(user.targetUniv || '')}" placeholder="Ketik nama atau singkatan, mis. UI" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Jurusan Impian</label>
              <input name="targetMajor" maxlength="120" value="${UI.esc(user.targetMajor || '')}" placeholder="mis. Teknik Informatika" /></div>
            <div class="form-group"><label>Status Pendidikan</label>
              <input value="${UI.esc(DB.eduStatusLabel(DB.getUser(user.id)?.eduStatus))}" readonly aria-describedby="pfEduHint" />
              <div class="muted small" id="pfEduHint">Ditentukan admin. ${UI.esc(DB.absenceRuleText(DB.getUser(user.id)?.eduStatus))}</div></div>
          </div>
          ${ProfileFields.profileExtraFields(DB.getUser(user.id))}
          <div class="form-group"><label>Password Baru (kosongkan jika tidak diubah)</label>
            <input name="password" type="password" minlength="6" /></div>
          <button class="btn btn-primary" type="submit">Simpan Perubahan</button>
        </form>
      </div>

      ${global.UtbkTarget ? `<div id="pfUtbk">${UtbkTarget.cardHtml(DB.getUser(user.id) || user, { editable: true })}</div>` : ''}

      <div class="card">
        <div class="card-header">${UI.secHead('👨‍👩‍👦', 'Orang Tua / Wali Terhubung', 'Akun yang dapat memantau perkembangan belajar Anda')}</div>
        ${parents.length === 0
          ? emptyState('Belum ada akun orang tua yang terhubung. Hubungi admin untuk menghubungkannya.')
          : parents.map(p => `<div class="list-item">
              <div class="flex-between">
                <div>
                  <div class="title">${UI.esc(p.name)}</div>
                  <div class="meta">${UI.esc(p.relation || 'Wali')} • ${UI.esc(p.email || '-')} • ${UI.esc(p.phone || '-')}</div>
                </div>
                <span class="badge badge-info">Terhubung</span>
              </div>
            </div>`).join('')}
      </div>
    `;
    const photoField = ProfileFields.bindPhotoField(document.getElementById('profileForm'), DB.getUser(user.id));
    const pfForm = document.getElementById('profileForm');
    if (global.PtnPicker) PtnPicker.attach(pfForm.querySelector('[name="targetUniv"]'), { majorInput: pfForm.querySelector('[name="targetMajor"]') });
    const pfUt = document.getElementById('pfUtbk');
    if (pfUt) UtbkTarget.bind(pfUt, user, () => renderProfile(container, DB.getUser(user.id) || user));
    document.getElementById('profileForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const birthDate = String(fd.get('birthDate') || '');
      const bdErr = ProfileFields.validateBirthDate(birthDate);
      if (bdErr) { UI.toast(bdErr, 'error'); return; }
      const patch = {
        name: fd.get('name').trim(),
        email: fd.get('email').trim(),
        phone: (fd.get('phone') || '').trim(),
        targetUniv: (fd.get('targetUniv') || '').trim(),
        targetMajor: (fd.get('targetMajor') || '').trim()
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
    return `<div class="empty"><div class="empty-icon">📭</div>${msg}</div>`;
  }

  /* ========== Course detail extra tabs ========== */
  function renderCourseModules(el, course, user) {
    const modules = DB.sortContent(DB.studentContent('module', user.id, course.id));
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Modul Pembelajaran</h3></div>
        ${modules.length === 0 ? emptyState('Belum ada modul.') : modules.map(m => `
          <div class="module-card">
            <div class="module-head">
              <div class="flex-between"><h4>${UI.esc(m.title)}</h4>${ContentEditor.orderControlsHtml('module', m, modules, user, course)}</div>
              ${global.Topics ? Topics.chipsHtml(m) : ''}
              <div class="meta">${credit(m, course)} • ${UI.esc(m.description || '')} • ${(m.sections || []).length} bagian • 🗓️ ${UI.fmtDateTime(DB.contentWhen(m))}</div>
            </div>
            <div class="module-body">
              ${(m.sections || []).map(s => `
                <div class="module-section">
                  <div class="module-section-title">${UI.esc(s.title)}</div>
                  <div class="module-section-content rt-content">${RichText.render(s.content || '')}</div>
                </div>`).join('') || '<div class="module-section muted">Belum ada bagian.</div>'}
              ${m.link ? `<div class="module-section"><a href="${UI.esc(m.link)}" target="_blank" rel="noopener">Buka tautan modul →</a></div>` : ''}
            </div>
          </div>`).join('')}
      </div>
    `;
  }

  function renderCourseRecordings(el, course, user) {
    const recs = DB.sortContent(DB.studentContent('recording', user.id, course.id));
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Rekaman Kelas</h3></div>
        ${recs.length === 0 ? emptyState('Belum ada rekaman.') : recs.map(r => `
          <div class="list-item">
            <div class="flex-between">
              <div class="title">${UI.esc(r.title)}</div>
              ${ContentEditor.orderControlsHtml('recording', r, recs, user, course)}
            </div>
            <div class="meta">${credit(r, course)} • 🗓️ ${UI.fmtDateTime(DB.contentWhen(r))} • ${UI.fmtDuration(r.duration)}</div>
            ${Shared.videoEmbedHtml(r.url)}
            ${r.notes ? `<div class="content rt-content">${RichText.render(r.notes)}</div>` : ''}
          </div>`).join('')}
      </div>
    `;
  }

  function renderCourseCbts(el, course, user) {
    const cbts = DB.studentContent('cbt', user.id, course.id);
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Ujian Online</h3></div>
        ${cbts.length === 0 ? emptyState('Belum ada ujian.') : cbts.map(c => cbtRowHtml(c, user, { inClass: true })).join('')}
      </div>
    `;
    bindCbtRowActions(el, user);
  }

  /**
   * @param {object} opts { inClass } — keterangan tutor pembuat hanya tampil
   *   untuk ujian di dalam halaman kelas, tidak pada CBT umum/utama.
   */
  function cbtRowHtml(c, user, opts) {
    const inClass = !!(opts && opts.inClass);
    const attempt = DB.getCbtAttemptByStudent(c.id, user.id);
    const now = Date.now();
    // Jadwal efektif: ujian susulan / tambahan waktu memperluas jadwal untuk mentee ini.
    const win = DB.cbtWindowFor(c, user.id);
    const before = now < win.startAt;
    const after = now > win.endAt;
    const done = attempt && attempt.submittedAt;
    const plan = DB.cbtPlan(c, attempt);
    const sec = c.security || {};

    let badge = '<span class="badge badge-info">Tersedia</span>';
    let btn = `<button class="btn btn-sm btn-primary" data-start="${c.id}">Mulai Ujian</button>`;
    if (before) { badge = `<span class="badge badge-gray">Belum Dibuka (${UI.fmtDateTime(win.startAt)})</span>`; btn = '<button class="btn btn-sm btn-secondary" disabled>Belum Dibuka</button>'; }
    else if (done) {
      const doneAttempt = global.Scoring ? Scoring.ensureFresh(attempt) : attempt;
      badge = `<span class="badge badge-success">Skor: ${UI.esc(global.Scoring && doneAttempt.scoring
        ? Scoring.primary(doneAttempt).text
        : String(doneAttempt.score ?? 0))}</span>`;
      btn = `<button class="btn btn-sm btn-secondary" data-view="${c.id}">Lihat Hasil</button>`;
    }
    else if (attempt && !done) { badge = '<span class="badge badge-warning">Sedang Dikerjakan</span>'; btn = `<button class="btn btn-sm btn-primary" data-start="${c.id}">Lanjutkan</button>`; }
    else if (after) { badge = '<span class="badge badge-warning">Sudah Ditutup</span>'; btn = '<button class="btn btn-sm btn-secondary" disabled>Ditutup</button>'; }

    const secBadges = [
      sec.requireCamera ? '📷 Kamera' : '', sec.requireMic ? '🎙️ Mikrofon' : '',
      sec.fullscreen ? '🖥️ Layar penuh' : '', sec.blockTabSwitch ? '🚫 Anti pindah tab' : ''
    ].filter(Boolean);

    const rmHint = global.Remedial ? Remedial.rowHintHtml(c, user.id) : '';
    return `<div class="list-item">
      <div class="flex-between">
        <div class="title">${UI.esc(c.title)}</div>
        ${badge}
      </div>
      ${rmHint ? `<div class="rm-row-hint">${rmHint}</div>` : ''}
      <div class="meta">
        ${inClass ? `${credit(c, DB.getCourse(c.courseId))} • ` : ''}
        ${c.subtestMode === 'full' ? '<span class="badge badge-warning">Gabungan 7 Subtest</span> ' : ''}
        ${plan.questions} soal • ${plan.parts} bagian • ${c.durationMinutes} menit •
        ${UI.fmtDateTime(c.startAt)} s.d. ${UI.fmtDateTime(c.endAt)}
      </div>
      ${win.ext && !done ? `<div class="cbt-ext-note">${win.ext.kind === 'susulan' ? '🗓️ Ujian susulan untukmu' : `⏱️ Tambahan waktu ${Number(win.ext.minutes) || 0} menit`}: ${UI.fmtDateTime(win.startAt)} s.d. ${UI.fmtDateTime(win.endAt)}</div>` : ''}
      ${c.description ? `<div class="content">${UI.esc(c.description)}</div>` : ''}
      ${plan.parts > 1 ? `<div class="exam-secbar" style="margin:8px 0;">
        ${plan.items.map((it, i) => {
          const st = DB.subtestByName(it.section.subtest);
          return `<span class="esb">${i + 1}. ${st ? st.icon : '📘'} ${UI.esc(st ? st.short : it.section.subtest)}</span>`;
        }).join('')}
      </div>` : ''}
      ${secBadges.length ? `<div class="flex-gap" style="margin-bottom:8px;">
        ${secBadges.map(b => `<span class="badge badge-gray" style="font-size:10px;">${b}</span>`).join('')}
      </div>` : ''}
      <div class="flex-gap mt-1">${btn}</div>
    </div>`;
  }

  function bindCbtRowActions(el, user) {
    el.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', () => {
      const cbt = DB.getCbt(b.dataset.start);
      // Runner baru: halaman pembuka + cek kamera/mic + per-subtest berurutan
      Exam.start(cbt, user);
    }));
    el.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
      const cbt = DB.getCbt(b.dataset.view);
      const attempt = DB.getCbtAttemptByStudent(cbt.id, user.id);
      if (attempt && attempt.submittedAt) Exam.showResult(cbt, attempt);
    }));
  }

  function renderCourseAttendance(el, course, user) {
    // Rumus & tampilan sama dengan halaman Presensi Saya, dibatasi kelas ini.
    AttendanceInsights.renderPersonal({ container: el, user, role: 'siswa', courses: [course], title: 'Kehadiran di Kelas Ini' });
  }

  /* ========== Global sections ========== */
  function renderModulSection(container, user) {
    const enrolled = DB.getEnrollmentsByStudent(user.id).map(e => e.courseId);
    const courses = enrolled.map(cid => DB.getCourse(cid)).filter(Boolean);
    const modules = DB.studentContent('module', user.id);
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Modul dari Kelas Saya (${modules.length})</h3>
        </div>
        <div id="modList"></div>
      </div>
    `;
    DataSearch.mount({
      container: document.getElementById('modList'),
      items: modules,
      stateKey: 'siswa-modul-' + user.id,
      placeholder: 'Cari judul modul, isi materi, kelas, atau subtest…',
      fields: m => { const c = DB.getCourse(m.courseId);
        return [m.title, c ? DB.courseTitle(c) : '', c ? c.subtest : '', (m.sections || []).map(x => x.title + ' ' + DataSearch.plain(x.content || ''))]; },
      filters: [{ key: 'course', label: 'Semua kelas', get: m => m.courseId, options: courses.map(c => ({ value: c.id, label: DB.courseTitle(c) })) }],
      sorts: ContentEditor.courseOrderSorts(),
      pageSize: 8,
      empty: 'Belum ada modul.',
      render: (rows, ctx) => rows.map(m => {
        const c = DB.getCourse(m.courseId);
        return `
          <div class="module-card">
            <div class="module-head">
              <h4>${ctx.highlight(m.title)}</h4>
              ${global.Topics ? Topics.chipsHtml(m) : ''}
              <div class="meta">${UI.esc(c ? DB.courseTitle(c) : '-')} • ${credit(m, c)} • ${(m.sections || []).length} bagian • 🗓️ ${UI.fmtDateTime(DB.contentWhen(m))}</div>
            </div>
            <div class="module-body">
              ${(m.sections || []).map(x => `
                <div class="module-section">
                  <div class="module-section-title">${ctx.highlight(x.title)}</div>
                  <div class="module-section-content rt-content">${RichText.render(x.content || '')}</div>
                </div>`).join('') || '<div class="module-section muted">Belum ada bagian.</div>'}
              ${m.link ? `<div class="module-section"><a href="${UI.esc(m.link)}" target="_blank" rel="noopener">Buka tautan →</a></div>` : ''}
            </div>
          </div>`;
      }).join('')
    });
  }

  function renderRekamanSection(container, user) {
    const enrolled = DB.getEnrollmentsByStudent(user.id).map(e => e.courseId);
    const courses = enrolled.map(cid => DB.getCourse(cid)).filter(Boolean);
    const recs = DB.studentContent('recording', user.id).sort(ContentEditor.courseOrderSorts()[0].cmp);
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Rekaman Kelas (${recs.length})</h3>
          <select id="recFilter" class="form" style="max-width:220px;">
            <option value="">Semua Kelas</option>
            ${courses.map(c => `<option value="${c.id}">${UI.esc(c.title)}</option>`).join('')}
          </select>
        </div>
        <div id="recList"></div>
      </div>
    `;
    const render = (cid) => {
      const list = document.getElementById('recList');
      const filtered = cid ? recs.filter(r => r.courseId === cid) : recs;
      if (filtered.length === 0) { list.innerHTML = emptyState('Belum ada rekaman.'); return; }
      list.innerHTML = filtered.map(r => {
        const c = DB.getCourse(r.courseId);
        return `<div class="list-item">
          <div class="flex-between">
            <div class="title">${UI.esc(r.title)}</div>
            <span class="muted small">${UI.esc(c ? DB.courseTitle(c) : '-')} • ${UI.fmtDateTime(DB.contentWhen(r))}</span>
          </div>
          ${Shared.videoEmbedHtml(r.url)}
          ${r.notes ? `<div class="content">${UI.esc(r.notes)}</div>` : ''}
        </div>`;
      }).join('');
    };
    document.getElementById('recFilter').addEventListener('change', (e) => render(e.target.value));
    render('');
  }

  function renderCbtSection(container, user) {
    // Ujian ditentukan oleh kelas tingkat / "semua kelas" / kelas mata pelajaran
    const cbts = DB.getCbtsForStudent(user.id);
    const attempts = DB.getCbtAttemptsByStudent(user.id);
    const doneIds = new Set(attempts.filter(a => a.submittedAt).map(a => a.cbtId));
    const pending = cbts.filter(c => !doneIds.has(c.id));
    const avg = attempts.filter(a => a.submittedAt).length
      ? Math.round(attempts.filter(a => a.submittedAt).reduce((s, a) => s + (a.score || 0), 0) / attempts.filter(a => a.submittedAt).length)
      : null;
    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Total Ujian</div><div class="value">${cbts.length}</div></div>
        <div class="stat-card accent-success"><div class="label">Selesai</div><div class="value">${doneIds.size}</div></div>
        <div class="stat-card accent-warning"><div class="label">Tersedia</div><div class="value">${pending.length}</div></div>
        <div class="stat-card accent-danger"><div class="label">Rata-rata</div><div class="value">${avg ?? '-'}</div></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Daftar Ujian & Hasil Tryout</h3></div>
        <div id="cbtSearch"></div>
      </div>
    `;
    const now = Date.now();
    const stateOf = (c) => { const w = DB.cbtWindowFor(c, user.id); return doneIds.has(c.id) ? 'done' : (w.endAt < now ? 'missed' : (w.startAt <= now ? 'live' : 'upcoming')); };
    DataSearch.mount({
      container: container.querySelector('#cbtSearch'),
      items: cbts,
      stateKey: 'siswa-cbt-' + user.id,
      placeholder: 'Cari judul ujian, deskripsi, atau subtest…',
      fields: c => [c.title, c.description, DB.cbtTargetLabel(c), DB.cbtSections(c).map(x => x.subtest || ''), UI.fmtDateTime(c.startAt)],
      filters: [{ key: 'state', label: 'Semua status', get: stateOf, options: [
        { value: 'live', label: 'Sedang dibuka' }, { value: 'upcoming', label: 'Akan datang' },
        { value: 'done', label: 'Sudah dikerjakan' }, { value: 'missed', label: 'Terlewat' }] }],
      dateRange: c => DB.ymdOf(c.startAt),
      sorts: [
        { key: 'start', label: 'Jadwal terbaru', cmp: (a, b) => b.startAt - a.startAt },
        { key: 'start-asc', label: 'Jadwal terlama', cmp: (a, b) => a.startAt - b.startAt },
        { key: 'title', label: 'Judul A–Z', cmp: (a, b) => a.title.localeCompare(b.title) }
      ],
      pageSize: 10,
      empty: 'Belum ada ujian tersedia.',
      render: (rows) => rows.map(c => cbtRowHtml(c, user)).join(''),
      onPaint: (box) => bindCbtRowActions(box, user)
    });
  }

  function renderAbsensiSection(container, user) {
    AttendanceInsights.renderPersonal({ container, user, role: 'siswa', title: 'Persentase Kehadiran Saya' });
  }

  function renderPaymentsSection(container, user) {
    const payments = DB.getPaymentsByStudent(user.id).slice().sort((a, b) => b.createdAt - a.createdAt);
    const paid = payments.filter(p => p.status === 'lunas').reduce((s, p) => s + (p.amount || 0), 0);
    const pending = payments.filter(p => p.status !== 'lunas' && p.status !== 'dibatalkan').reduce((s, p) => s + (p.amount || 0), 0);

    container.innerHTML = `
      <div class="finance-summary">
        <div class="fin-card income">
          <div class="label">Total Terbayar</div>
          <div class="value">${UI.fmtRp(paid)}</div>
        </div>
        <div class="fin-card expense">
          <div class="label">Belum Lunas</div>
          <div class="value">${UI.fmtRp(pending)}</div>
        </div>
        <div class="fin-card profit">
          <div class="label">Total Transaksi</div>
          <div class="value">${payments.length}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Riwayat Pembayaran</h3></div>
        <div id="paySearch"></div>
      </div>
    `;
    DataSearch.mount({
      container: container.querySelector('#paySearch'),
      items: payments,
      placeholder: 'Cari kelas, metode, catatan, atau jumlah…',
      fields: p => { const c = p.courseId ? DB.getCourse(p.courseId) : null;
        return [c ? DB.courseTitle(c) : 'Umum', p.method, p.status, p.note, p.fineReason, String(p.amount || 0), DB.paymentKindMeta(DB.paymentKind(p)).label]; },
      filters: [{ key: 'status', label: 'Semua status', get: p => p.status === 'lunas' ? 'lunas' : 'pending',
        options: [{ value: 'lunas', label: 'Lunas' }, { value: 'pending', label: 'Belum lunas' }] }],
      dateRange: p => DB.ymdOf(p.paidAt || p.createdAt),
      sorts: [{ key: 'new', label: 'Terbaru', cmp: (a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt) }],
      pageSize: 15,
      empty: 'Belum ada pembayaran.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Tanggal</th><th>Jenis</th><th>Kelas/Keterangan</th><th>Jumlah</th><th>Metode</th><th>Status</th><th>Catatan</th></tr></thead>
          <tbody>${rows.map(p => {
            const c = p.courseId ? DB.getCourse(p.courseId) : null;
            const k = DB.paymentKindMeta(DB.paymentKind(p));
            return `<tr>
              <td>${UI.fmtDate(p.paidAt || p.createdAt)}</td>
              <td>${UI.esc(k.icon + ' ' + k.label)}${p.fineReason ? `<div class="muted small">${ctx.highlight(p.fineReason)}</div>` : ''}</td>
              <td>${ctx.highlight(c ? DB.courseTitle(c) : 'Umum')}</td>
              <td><strong>${UI.fmtRp(p.amount)}</strong></td>
              <td>${ctx.highlight(p.method || '-')}</td>
              <td>${p.status === 'lunas' ? '<span class="badge badge-success">Lunas</span>' : '<span class="badge badge-warning">' + UI.esc(p.status) + '</span>'}</td>
              <td class="muted small">${ctx.highlight(p.note || '-')}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`
    });
  }

  global.SiswaPanel = { render };
  /* Komponen jawaban soal (8 format CBT) dipakai juga oleh kuis Course Mandiri. */
  global.QuestionUI = { answerInputHtml, bindAnswerInputs, seededShuffle };
})(window);
