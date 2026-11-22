/* ===== Admin Panel =====
 * Manage guru, siswa, courses, view stats, reset data.
 */
(function (global) {
  // Isi lingkaran avatar: avatar almamater / foto / inisial (js/avatars.js).
  const AV = (u) => (global.Avatars ? Avatars.inner(u) : UI.esc(UI.initials(u && u.name)));
  // Kelas yang sedang dibuka di tampilan detail admin (null = daftar)
  let adminCourseId = null;

  function render(container, section, user) {
    if (section === 'overview') return renderOverview(container);
    if (section === 'guru') return renderUsers(container, 'guru');
    if (section === 'siswa') return renderUsers(container, 'siswa');
    if (section === 'orangtua') return renderParents(container);
    if (section === 'staff') return renderStaff(container, user);
    if (section === 'data-ganda') return Duplicates.render(container, user);
    if (section === 'streak-admin') return StreakAPI.renderAdmin(container, user);
    if (section === 'arena-admin') return Arena.renderAdmin(container, user);
    if (section === 'game-admin') return GamesAdmin.render(container, user);
    if (section === 'course-admin') return CourseHub.renderAdmin(container, user);
    if (section === 'hub-pay') return HubPay.renderAdmin(container, user);
    if (section === 'ayat-admin') return Verses.renderAdmin(container, user);
    if (section === 'musik') return Music.renderAdmin(container, user);
    if (section === 'tema-hari-besar') return HolidayTheme.renderAdmin(container, user);
    if (section === 'mesin-waktu-admin') return TimeCapsule.renderAdmin(container, user);
    if (section === 'courses') {
      if (adminCourseId) return renderAdminCourseDetail(container, adminCourseId, user);
      return renderCourses(container);
    }
    // CBT & Bank Soal kini memakai workspace khusus (js/cbt.js)
    if (section === 'admin-cbt') return CbtAdmin.renderCbtHome(container, user);
    if (section === 'admin-bank-soal') return CbtAdmin.renderBankHome(container, user);
    if (section === 'pusat-soal') return QHub.render(container, user);
    if (section === 'jadwal-kelas') return renderJadwalKelas(container, user);
    if (section === 'rencana-materi') return Syllabus.render(container, user);
    if (section === 'batch') return renderBatch(container);
    if (section === 'pusat-konten') return ContentCenter.render(container, user);
    if (section === 'alumni') return renderAlumni(container);
    if (section === 'attendance') return renderAttendance(container, user);
    if (section === 'rekap') return renderRekap(container, user);
    if (section === 'motivasi') return renderMotivasi(container);
    if (section === 'keamanan-login') return renderKeamananLogin(container);
    if (section === 'leaderboard') return Shared.renderLeaderboard(container, user);
    if (section === 'kalender') return Shared.renderCalendar(container, user);
    if (section === 'pengumuman') return Shared.renderAnnouncements(container, user);
    if (section === 'feedback') return Shared.renderFeedback(container, user);
    if (section === 'chat') return Shared.renderChat(container, user);
    if (section === 'online') return Presence.renderPanel(container, user);
    if (section === 'ai-asisten') return AIChat.renderAssistant(container, user);
    if (section === 'ai-analytics') return Shared.renderAiAnalytics(container, user);
    if (section === 'agent-web') return renderAgentWeb(container, user);
    if (section === 'keuangan') return renderKeuangan(container);
    if (section === 'settings') return renderSettings(container);
  }

  function renderOverview(container) {
    const users = DB.getUsers();
    const gurus = users.filter(u => u.role === 'guru');
    const siswas = users.filter(u => u.role === 'siswa');
    const courses = DB.getCourses();
    const assignments = DB.getAssignments();
    const submissions = DB.getSubmissions();
    const ungraded = submissions.filter(s => s.grade == null).length;
    const cbts = DB.getCbts();
    const attempts = DB.getCbtAttempts().filter(a => a.submittedAt);
    const income = DB.getPayments().filter(p => p.status === 'lunas').reduce((s, p) => s + (p.amount || 0), 0);
    const expense = DB.getExpenses().reduce((s, e) => s + (e.amount || 0), 0)
                  + DB.getSalaries().filter(s => s.status === 'dibayar').reduce((s, p) => s + (p.amount || 0), 0);
    const profit = income - expense;
    const parents = DB.getParents();
    const lockedCourses = courses.filter(c => DB.hasCoursePassword(c.id)).length;
    const todayAtt = DB.getAttendance().filter(a => a.date === UI.todayYMD()).length;

    container.innerHTML = `
      <section class="welcome-hero hero-admin">
        <span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span>
        <div class="wh-inner">
          <div class="wh-eyebrow">${UI.esc(UI.greeting())} • ${UI.esc(UI.fmtFullDateTime(UI.nowInTz()))}</div>
          <h2>Selamat Datang, <span class="hl">Administrator</span></h2>
          <p class="wh-sub">Pusat kendali LMS Rubela — kelola tutor, mentee, orang tua, kelas, presensi, dan keuangan dari satu tempat.</p>
          <div class="wh-chips">
            <span class="wh-chip">👨‍🏫 ${gurus.length} tutor</span>
            <span class="wh-chip">👨‍🎓 ${siswas.length} mentee</span>
            <span class="wh-chip">👨‍👩‍👦 ${parents.length} orang tua</span>
            <span class="wh-chip">🔒 ${lockedCourses}/${courses.length} kelas terkunci</span>
            <span class="wh-chip">📋 ${todayAtt} presensi hari ini</span>
          </div>
          <div class="wh-cta flex-gap">
            <button class="btn btn-ghost btn-sm" id="heroAttendance">Ambil Presensi</button>
            <button class="btn btn-ghost btn-sm" id="heroParents">Kelola Orang Tua</button>
            <button class="btn btn-ghost btn-sm" id="heroLeaderboard">Papan Peringkat</button>
          </div>
        </div>
      </section>

      <div class="stats-grid">
        <div class="stat-card accent-primary is-clickable" id="kpiGuru">
          <div class="label">Total Tutor</div>
          <div class="value">${gurus.length}</div>
          <div class="sub">Pengajar terdaftar</div>
        </div>
        <div class="stat-card accent-success is-clickable" id="kpiSiswa">
          <div class="label">Total Mentee</div>
          <div class="value">${siswas.length}</div>
          <div class="sub">Peserta didik aktif</div>
        </div>
        <div class="stat-card accent-warning is-clickable" id="kpiCourses">
          <div class="label">Total Kelas</div>
          <div class="value">${courses.length}</div>
          <div class="sub">Kelas aktif di sistem</div>
        </div>
        <div class="stat-card accent-danger is-clickable" id="kpiUngraded">
          <div class="label">Belum Dinilai</div>
          <div class="value">${ungraded}</div>
          <div class="sub">dari ${submissions.length} submission</div>
        </div>
      </div>

      <div class="finance-summary">
        <div class="fin-card income">
          <div class="label">Total Pemasukan</div>
          <div class="value">${UI.fmtRp(income)}</div>
        </div>
        <div class="fin-card expense">
          <div class="label">Total Pengeluaran</div>
          <div class="value">${UI.fmtRp(expense)}</div>
        </div>
        <div class="fin-card profit">
          <div class="label">Laba Bersih</div>
          <div class="value">${UI.fmtRp(profit)}</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card accent-primary is-clickable" id="kpiCbt">
          <div class="label">Total CBT</div>
          <div class="value">${cbts.length}</div>
          <div class="sub">${attempts.length} pengerjaan selesai</div>
        </div>
        <div class="stat-card accent-success">
          <div class="label">Total Tugas</div>
          <div class="value">${assignments.length}</div>
          <div class="sub">Tersebar di ${courses.length} kelas</div>
        </div>
        <div class="stat-card accent-warning">
          <div class="label">Total Modul</div>
          <div class="value">${DB.getModules().length}</div>
          <div class="sub">${DB.getRecordings().length} rekaman</div>
        </div>
        <div class="stat-card accent-danger is-clickable" id="kpiBankSoal">
          <div class="label">Bank Soal</div>
          <div class="value">${DB.getQuestions().length}</div>
          <div class="sub">Total soal di bank soal</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          ${UI.secHead('📚', 'Kelas Terbaru', 'Lima kelas yang paling baru dibuat')}
          <button class="btn btn-sm btn-secondary" id="heroCourses">Kelola Semua Kelas</button>
        </div>
        ${courses.length === 0
          ? emptyState('Belum ada kelas.')
          : `<div class="table-wrap"><table class="table">
              <thead><tr><th>Judul</th><th>Tutor</th><th>Kategori</th><th>Mentee</th><th>Dibuat</th></tr></thead>
              <tbody>${courses.slice().sort((a,b)=>b.createdAt-a.createdAt).slice(0,5).map(c => {
                const tutors = DB.courseTutorNames(c);
                const count = DB.getEnrollmentsByCourse(c.id).length;
                return `<tr>
                  <td><strong>${UI.esc(c.title)}</strong></td>
                  <td>${UI.esc(tutors || '-')}</td>
                  <td><span class="badge badge-info">${UI.esc(c.category || '-')}</span></td>
                  <td>${count}</td>
                  <td>${UI.fmtDate(c.createdAt)}</td>
                </tr>`;
              }).join('')}</tbody>
            </table></div>`}
      </div>
    `;

    document.getElementById('heroAttendance').addEventListener('click', () => Dashboard.navigate('attendance'));
    document.getElementById('heroParents').addEventListener('click', () => Dashboard.navigate('orangtua'));
    document.getElementById('heroLeaderboard').addEventListener('click', () => Dashboard.navigate('leaderboard'));
    document.getElementById('heroCourses').addEventListener('click', () => Dashboard.navigate('courses'));
    // Kartu KPI dapat diklik seperti pada panel peran lain
    const jump = { kpiGuru: 'guru', kpiSiswa: 'siswa', kpiCourses: 'courses', kpiUngraded: 'rekap', kpiCbt: 'admin-cbt', kpiBankSoal: 'admin-bank-soal' };
    Object.keys(jump).forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => Dashboard.navigate(jump[id]));
    });
  }

  function renderUsers(container, role) {
    const list = DB.getUsers().filter(u => u.role === role);
    const isGuru = role === 'guru';
    const counts = DB.classCountByUser();
    const unplaced = list.filter(u => (u.status || 'Aktif') === 'Aktif' && !counts.get(u.id));
    const placeOf = (u) => (counts.get(u.id) ? 'yes' : 'no');
    container.innerHTML = `
      ${unplaced.length ? `<div class="place-banner" role="status">
        <span class="pb-ic" aria-hidden="true">${isGuru ? '🧑‍🏫' : '🎒'}</span>
        <div class="pb-main"><strong>${unplaced.length} ${isGuru ? 'tutor aktif belum mengajar kelas mana pun' : 'mentee aktif belum terdaftar di kelas mana pun'}</strong>
          <span>${UI.esc(unplaced.slice(0, 4).map(u => u.name).join(', '))}${unplaced.length > 4 ? ` dan ${unplaced.length - 4} lainnya` : ''}</span></div>
        <button type="button" class="btn btn-sm btn-secondary" id="showUnplaced">Tampilkan</button>
      </div>` : ''}
      <div class="card">
        <div class="card-header">
          <h3>${isGuru ? 'Daftar Tutor' : 'Daftar Mentee'} (${list.length})</h3>
          <div class="flex-gap">
            <button class="btn btn-sm btn-secondary" id="exportBtn">Export Excel</button>
            <label class="btn btn-sm btn-secondary" style="cursor:pointer;">Import Excel
              <input type="file" id="importFile" accept=".xlsx,.xls,.csv" style="display:none;" />
            </label>
            <button class="btn btn-sm btn-secondary" id="pwViewBtn" title="Lihat password akun (perlu password admin)">🔑 Lihat Password</button>
            <button class="btn btn-sm btn-secondary" id="bulkUserBtn" title="Buat banyak akun sekaligus dari daftar nama & nomor HP">⚡ Tambah Massal</button>
            <button class="btn btn-primary btn-sm" id="addUserBtn">+ Tambah ${isGuru ? 'Tutor' : 'Mentee'}</button>
          </div>
        </div>
        <details class="demo-accounts" style="margin:0 0 14px;">
          <summary>Format kolom Excel untuk import ${isGuru ? 'guru' : 'siswa'}</summary>
          <p class="muted small" style="margin:8px 0 0;">
            Kolom yang dikenali: <strong>Nama</strong>, <strong>Username</strong>, <strong>Password</strong>, <strong>Email</strong>,
            ${isGuru
              ? '<strong>WhatsApp</strong>, <strong>Subtest</strong>, <strong>Tarif Gaji</strong>'
              : `<strong>Telepon</strong>, <strong>Kelas</strong>, <strong>Subtest</strong> (pisahkan koma, mis. PU, PK — kosong = semua subtest kelas utama), <strong>Universitas Tujuan</strong>, <strong>Jurusan Tujuan</strong>, <strong>Target Skor UTBK</strong> (rata-rata 200–1000),
                 <strong>Status Pendidikan</strong> (${DB.EDU_STATUSES.map(s => UI.esc(s.label)).join(' / ')})`},
            <strong>Tanggal Lahir</strong> (format YYYY-MM-DD atau sel tanggal Excel), <strong>Agama</strong> (${DB.RELIGIONS.join(' / ')}),
            dan <strong>Status</strong>. Klik <em>Export Excel</em> untuk mendapatkan template dengan kolom lengkap.
            Bila kolom <strong>Password</strong> dikosongkan, akun dibuat dengan password <code>password123</code>.
          </p>
        </details>
        <div id="userSearch"></div>
      </div>
    `;

    document.getElementById('addUserBtn').addEventListener('click', () => openUserForm(role));
    document.getElementById('bulkUserBtn').addEventListener('click', () => Accounts.openBulk(role, { onDone: () => renderUsers(container, role) }));
    document.getElementById('pwViewBtn').addEventListener('click', () => Accounts.openPasswords(role));
    const showUn = document.getElementById('showUnplaced');
    if (showUn) showUn.addEventListener('click', () => {
      const sel = container.querySelector('.ds-filter[data-f="place"]');
      if (!sel) return;
      sel.value = 'no';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    // Pencarian menyeluruh: nama, username, ID, email, telepon, kelas/subtest, kampus tujuan, status.
    const statusOf = (u) => u.status || 'Aktif';
    DataSearch.mount({
      container: container.querySelector('#userSearch'),
      items: list,
      stateKey: 'admin-users-' + role,
      placeholder: isGuru ? 'Cari nama, username, ID, email, WhatsApp, atau subtest…' : 'Cari nama, username, ID, email, telepon, kelas, atau kampus tujuan…',
      fields: u => [u.name, u.username, u.id, u.email, u.phone, u.whatsapp, DB.userSubjects(u), DB.userSubjectsLabel(u), DB.studentSubtests(u), u.kelas, u.targetUniv, u.targetMajor, statusOf(u), u.birthDate,
        isGuru ? '' : DB.eduStatusLabel(u.eduStatus)],
      filters: [
        { key: 'status', label: 'Semua status', get: statusOf,
          options: ['Aktif', 'Nonaktif', 'Dikeluarkan', 'Alumni'].map(v => ({ value: v, label: v })) },
        isGuru
          ? { key: 'subject', label: 'Semua subtest', get: u => DB.userSubjects(u),
              options: [...new Set(DB.SUBTEST_NAMES.concat(...list.map(u => DB.userSubjects(u))))].map(v => ({ value: v, label: (DB.subtestByName(v) || {}).short || v })) }
          : { key: 'kelas', label: 'Semua kelas', get: u => u.kelas || '',
              options: [...new Set(DB.getClassOptions().concat(list.map(u => u.kelas).filter(Boolean)))].map(v => ({ value: v, label: v })) },
        { key: 'place', label: 'Semua penempatan', get: placeOf,
          options: [{ value: 'no', label: isGuru ? 'Belum mengajar kelas' : 'Belum punya kelas' }, { value: 'yes', label: isGuru ? 'Sudah mengajar kelas' : 'Sudah punya kelas' }] }
      ].concat(isGuru ? [] : [{ key: 'edu', label: 'Semua status pendidikan', get: u => (DB.eduStatusMeta(u.eduStatus) ? u.eduStatus : 'none'),
        options: DB.EDU_STATUSES.map(s => ({ value: s.key, label: s.label })).concat([{ value: 'none', label: 'Belum diisi' }]) }]),
      sorts: [
        { key: 'name', label: 'Nama A–Z', cmp: (a, b) => a.name.localeCompare(b.name) },
        { key: 'name-desc', label: 'Nama Z–A', cmp: (a, b) => b.name.localeCompare(a.name) },
        { key: 'bday', label: 'Ulang tahun terdekat', cmp: (a, b) => {
          const x = DB.birthdayInfo(a), y = DB.birthdayInfo(b);
          return (x ? x.daysUntil : 999) - (y ? y.daysUntil : 999);
        } }
      ],
      pageSize: 20,
      empty: 'Belum ada data.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr>
            <th>Nama</th><th>Username</th><th>${isGuru ? 'Subtest' : 'Kelas Utama'}</th><th>${isGuru ? 'Kelas Diajar' : 'Kelas Subtest'}</th><th>${isGuru ? 'WhatsApp' : 'Telepon'}</th><th>Tgl Lahir</th><th>Status</th><th>Aksi</th>
          </tr></thead>
          <tbody>
            ${rows.map(u => {
              const statusBadge = statusOf(u) === 'Aktif' ? 'badge-success'
                : (u.status === 'Nonaktif' ? 'badge-warning' : 'badge-gray');
              const bd = DB.birthdayInfo(u);
              return `<tr>
              <td><div class="user-cell">${Birthday.avatarHtml(u, 34)}<div><strong>${ctx.highlight(u.name)}</strong><div class="muted small">${ctx.highlight(u.email || '-')}</div></div></div></td>
              <td>${ctx.highlight(u.username)}</td>
              <td>${isGuru
                ? (DB.userSubjects(u).length ? `<span class="chip-row">${DB.userSubjects(u).map(n => { const st = DB.subtestByName(n); return `<span class="badge badge-info" title="${UI.esc(n)}">${st ? st.icon + ' ' + UI.esc(st.short) : UI.esc(n)}</span>`; }).join('')}</span>` : '<span class="muted small">-</span>')
                : `${ctx.highlight(u.kelas || '-')}${DB.studentSubtests(u).length ? `<div class="chip-row" title="Subtest yang diikuti">${DB.studentSubtests(u).map(n => { const st = DB.subtestByName(n); return `<span class="badge badge-info">${st ? UI.esc(st.short) : UI.esc(n)}</span>`; }).join('')}</div>` : ''}${DB.eduStatusMeta(u.eduStatus)
                  ? `<div><span class="edu-chip edu-${u.eduStatus}" title="Status pendidikan">${UI.esc(DB.eduStatusMeta(u.eduStatus).short)}</span></div>`
                  : '<div class="muted small">Status pendidikan belum diisi</div>'}`}</td>
              <td class="nowrap">${counts.get(u.id) ? `<strong>${counts.get(u.id)}</strong> kelas` : `<span class="badge badge-warning">${isGuru ? 'Belum mengajar' : 'Belum ada kelas'}</span>`}</td>
              <td>${ctx.highlight(isGuru ? (u.whatsapp || '-') : (u.phone || '-'))}</td>
              <td>${u.birthDate ? `${UI.fmtYMD(u.birthDate)}${bd && bd.isToday ? ' <span class="badge badge-warning">🎂 hari ini</span>' : ''}` : '<span class="muted small">-</span>'}</td>
              <td><span class="badge ${statusBadge}">${UI.esc(statusOf(u))}</span></td>
              <td class="actions">
                <button class="btn btn-sm btn-secondary" data-edit="${u.id}">Edit</button>
                <button class="btn btn-sm btn-danger" data-del="${u.id}">Hapus</button>
              </td>
            </tr>`;
            }).join('')}
          </tbody>
        </table></div>`,
      onPaint: (box) => {
        box.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openUserForm(role, b.dataset.edit)));
        box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
          if (role === 'guru') { openDeleteTutorDialog(b.dataset.del, () => renderUsers(container, role)); return; }
          if (!UI.confirmDialog('Hapus pengguna ini? Data terkait akan ikut terhapus.')) return;
          DB.deleteUser(b.dataset.del);
          UI.toast('Pengguna dihapus.');
          renderUsers(container, role);
        }));
      }
    });

    // Export Excel
    document.getElementById('exportBtn').addEventListener('click', () => {
      const users = DB.getUsers().filter(u => u.role === role);
      let rows;
      if (isGuru) {
        rows = users.map(u => ({
          Nama: u.name, Username: u.username, Password: u.password || '', Email: u.email || '',
          WhatsApp: u.whatsapp || '', Subtest: DB.userSubjectsLabel(u),
          'Tarif Gaji': u.salaryRate || 0, 'Tanggal Lahir': u.birthDate || '', Status: u.status || 'Aktif'
        }));
      } else {
        rows = users.map(u => ({
          Nama: u.name, Username: u.username, Password: u.password || '', Email: u.email || '',
          Telepon: u.phone || '', Kelas: u.kelas || '', Subtest: DB.studentSubtests(u).join(', '),
          'Universitas Tujuan': u.targetUniv || '', 'Jurusan Tujuan': u.targetMajor || '',
          'Target Skor UTBK': (DB.utbkTarget(u) || {}).total || '',
          'Status Pendidikan': DB.eduStatusMeta(u.eduStatus) ? DB.eduStatusLabel(u.eduStatus) : '',
          'Tanggal Lahir': u.birthDate || '', Agama: u.religion || '', Status: u.status || 'Aktif'
        }));
      }
      // Baris contoh agar kolom tetap terlihat walau data masih kosong
      if (rows.length === 0) {
        rows = [isGuru
          ? { Nama: 'Contoh Tutor', Username: 'guru_baru', Password: 'password123', Email: 'guru@rubela.edu',
              WhatsApp: '08123456789', Subtest: DB.SUBTESTS[0].name, 'Tarif Gaji': 3000000, 'Tanggal Lahir': '1995-08-17', Status: 'Aktif' }
          : { Nama: 'Contoh Mentee', Username: 'siswa_baru', Password: 'password123', Email: 'siswa@rubela.edu',
              Telepon: '08123456789', Kelas: (DB.getClassOptions()[0] || 'X-A'), Subtest: DB.SUBTESTS.slice(0, 2).map(x => x.short).join(', '),
              'Universitas Tujuan': 'Universitas Indonesia', 'Jurusan Tujuan': 'Teknik Informatika', 'Target Skor UTBK': 650,
              'Status Pendidikan': DB.EDU_STATUSES[0].label, 'Tanggal Lahir': '2008-05-21', Agama: 'Islam', Status: 'Aktif' }];
      }
      if (typeof XLSX === 'undefined') { UI.toast('Library Excel belum termuat. Coba reload halaman.', 'error'); return; }
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, isGuru ? 'Tutor' : 'Mentee');
      XLSX.writeFile(wb, `data_${role}_${UI.todayYMD()}.xlsx`);
      UI.toast(Auth.isServer()
        ? 'File Excel diunduh. Kolom Password sengaja kosong karena password disimpan terenkripsi di server.'
        : 'File Excel berhasil diunduh (termasuk kolom Password).');
    });

    // Import Excel
    document.getElementById('importFile').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          if (typeof XLSX === 'undefined') { UI.toast('Library Excel belum termuat.', 'error'); return; }
          const wb = XLSX.read(evt.target.result, { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const rows = XLSX.utils.sheet_to_json(ws);
          if (rows.length === 0) { UI.toast('File kosong atau format tidak sesuai.', 'error'); return; }
          let added = 0, skipped = 0, defaultPw = 0;
          rows.forEach(row => {
            const name = (row.Nama || row.nama || '').trim();
            const username = (row.Username || row.username || '').trim();
            const email = (row.Email || row.email || '').trim();
            if (!name || !username) { skipped++; return; }
            if (DB.findUserByUsername(username)) { skipped++; return; }
            // Password diambil dari kolom Excel; bila kosong pakai default
            const pwRaw = String(row.Password || row.password || row.Sandi || row.sandi || '').trim();
            const password = pwRaw || 'password123';
            if (!pwRaw) defaultPw++;
            const record = { id: DB.uid('u'), role, name, username, email, password, status: (row.Status || row.status || 'Aktif') };
            const bd = normBirthDate(row['Tanggal Lahir'] != null ? row['Tanggal Lahir'] : row.birthDate);
            if (bd) record.birthDate = bd;
            const rel = String(row.Agama || row.agama || '').trim();
            const relMatch = DB.RELIGIONS.find(r => r.toLowerCase() === rel.toLowerCase());
            if (relMatch) record.religion = relMatch;
            if (isGuru) {
              record.subjects = DB.resolveSubjectNames(row.Subtest || row.subtest || row['Mata Pelajaran'] || '');
              record.subject = record.subjects[0] || '';
              record.whatsapp = String(row.WhatsApp || row.whatsapp || row.WA || '');
              record.salaryRate = Number(row['Tarif Gaji'] || row.salaryRate || 0);
            } else {
              record.kelas = String(row['Kelas Utama'] || row.Kelas || row.kelas || '').trim();
              record.subtests = DB.resolveSubjectNames(row.Subtest || row.subtest || row['Subtest Diikuti'] || '');
              record.phone = String(row.Telepon || row.telepon || row.Phone || row.phone || '');
              record.targetUniv = row['Universitas Tujuan'] || row.targetUniv || '';
              record.targetMajor = row['Jurusan Tujuan'] || row.targetMajor || '';
              try { record.utbkTarget = DB.cleanUtbkTarget({ total: row['Target Skor UTBK'] || row['Target UTBK'] || '' }, null); } catch (e2) { record.utbkTarget = null; }
              record.eduStatus = DB.parseEduStatus(row['Status Pendidikan'] || row.eduStatus || '');
            }
            DB.addUser(record);
            added++;
          });
          UI.toast(`Import selesai: ${added} ditambahkan, ${skipped} dilewati (duplikat/kosong).` +
            (defaultPw ? ` ${defaultPw} akun tanpa kolom Password memakai "password123".` : ''),
            added > 0 ? 'success' : 'info');
          renderUsers(container, role);
        } catch (err) {
          UI.toast('Gagal membaca file: ' + err.message, 'error');
        }
      };
      reader.readAsArrayBuffer(file);
      e.target.value = ''; // reset input
    });
  }

  /** Tombol "Lihat password saat ini" di form akun → konfirmasi password admin (js/accounts.js). */
  function bindPwView() {
    const b = document.querySelector('#modalBody [data-pw-view]');
    if (!b) return;
    b.addEventListener('click', () => {
      const u = DB.getUser(b.dataset.pwView);
      if (u) Accounts.openPasswords(u.role, { users: [u] });
    });
  }

  /* ===== Tanggal lahir & foto profil (dipakai semua form akun) ===== */
  function normBirthDate(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number' && isFinite(v)) {
      // Nomor seri tanggal Excel (1900-based)
      const d = new Date(Math.round((v - 25569) * 86400000));
      return isNaN(d) ? '' : d.toISOString().slice(0, 10);
    }
    const t = String(v).trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);   // DD/MM/YYYY
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return '';
  }
  function validateBirthDate(ymd) {
    if (!ymd) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || isNaN(new Date(ymd + 'T00:00:00'))) return 'Format tanggal lahir tidak valid.';
    if (ymd > UI.todayYMD()) return 'Tanggal lahir tidak boleh di masa depan.';
    if (ymd < '1930-01-01') return 'Tanggal lahir terlalu lampau.';
    return '';
  }
  function religionOf(fd) {
    const r = String(fd.get('religion') || '');
    return DB.RELIGIONS.includes(r) ? r : '';
  }
  function profileExtraFields(editing) {
    return `<div class="form-group"><label>Agama</label>
            <select name="religion"><option value="">— tidak diisi —</option>
              ${DB.RELIGIONS.map(r => `<option value="${UI.esc(r)}" ${editing?.religion === r ? 'selected' : ''}>${UI.esc(r)}</option>`).join('')}</select>
            <div class="muted small">Dipakai untuk menampilkan ayat harian sesuai agama mentee.</div></div>
          <div class="form-row">
            <div class="form-group"><label>Tanggal Lahir</label>
              <input type="date" name="birthDate" max="${UI.todayYMD()}" value="${UI.esc(editing?.birthDate || '')}" />
              <div class="muted small">Opsional. Ulang tahun mentee dirayakan otomatis.</div></div>
            <div class="form-group"><label>Foto Profil</label>
              <div class="photo-field">
                <span class="photo-prev" data-photo-prev>${avatarInner(editing)}</span>
                ${global.Avatars ? '<button type="button" class="btn btn-sm btn-primary" data-avatar-open aria-expanded="false">Pilih avatar</button>' : ''}
                <label class="btn btn-sm btn-secondary" style="cursor:pointer;">Unggah foto
                  <input type="file" accept="image/png,image/jpeg,image/webp" data-photo-file style="display:none;" /></label>
                <button type="button" class="btn btn-sm btn-ghost ${editing?.photo ? '' : 'hidden'}" data-photo-del>Hapus</button>
                <div class="avp-host" data-avatar-panel hidden></div>
              </div>
              <div class="muted small">Avatar almamater lebih ringan daripada foto karena tidak menyimpan gambar.</div></div>
          </div>`;
  }
  const avatarInner = (u) => (global.Avatars ? Avatars.inner(u || { name: '?' }) : (u && u.photo ? `<img src="${UI.esc(u.photo)}" alt="" />` : UI.esc(UI.initials(u?.name || '?'))));
  /**
   * Mengikat kolom foto profil: avatar almamater (kode pendek, js/avatars.js) atau
   * foto unggahan yang dikompres ke 320 px lewat Editor.compressImage.
   */
  function bindPhotoField(form, editing) {
    let value = editing?.photo || '';
    const prev = form.querySelector('[data-photo-prev]');
    const file = form.querySelector('[data-photo-file]');
    const del = form.querySelector('[data-photo-del]');
    const openBtn = form.querySelector('[data-avatar-open]');
    const panel = form.querySelector('[data-avatar-panel]');
    let picker = null;
    const paint = () => {
      prev.innerHTML = avatarInner(Object.assign({}, editing || {}, { photo: value, name: editing?.name || '?' }));
      del.classList.toggle('hidden', !value);
    };
    if (openBtn && panel) openBtn.addEventListener('click', () => {
      const show = panel.hidden;
      panel.hidden = !show;
      openBtn.setAttribute('aria-expanded', String(show));
      openBtn.textContent = show ? 'Tutup pilihan' : 'Pilih avatar';
      if (show && !picker) picker = Avatars.mountPicker(panel, { value, user: editing, onPick: (code) => { value = code; paint(); } });
    });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      if (!/^image\/(png|jpe?g|webp)$/i.test(f.type)) { UI.toast('Gunakan gambar PNG, JPG, atau WEBP.', 'error'); return; }
      prev.innerHTML = '<span class="spinner"></span>';
      try { value = await Editor.compressImage(f, { maxW: 320 }); if (picker) picker.set(''); } catch (e) { UI.toast(e.message || 'Gagal membaca gambar.', 'error'); }
      paint();
      file.value = '';
    });
    del.addEventListener('click', () => { value = ''; if (picker) picker.set(''); paint(); });
    return { value: () => value };
  }
  /* ===== Subtest yang diampu tutor (boleh lebih dari satu) ===== */
  function subjectPickerHtml(selected, opts) {
    const o = opts || {};
    const sel = new Set(selected || []);
    const others = [...sel].filter(n => !DB.SUBTEST_NAMES.includes(n));
    return `<fieldset class="form-group subj-pick" data-subj-pick>
        <legend>${UI.esc(o.label || 'Subtest yang diampu')} <span class="muted small">(boleh lebih dari satu)</span></legend>
        <div class="day-chips subj-chips">${DB.SUBTESTS.map(st => `
          <label class="day-chip ${sel.has(st.name) ? 'is-on' : ''}" title="${UI.esc(st.name)}">
            <input type="checkbox" name="subjects" value="${UI.esc(st.name)}" ${sel.has(st.name) ? 'checked' : ''} />
            <span>${st.icon} ${UI.esc(st.short)}</span></label>`).join('')}</div>
        <label class="small" for="subjOther" style="display:block;margin-top:10px;">Materi lain di luar 7 subtest UTBK <span class="muted">(opsional, pisahkan koma)</span></label>
        <input id="subjOther" name="subjectsOther" value="${UI.esc(others.join(', '))}" placeholder="mis. Kimia Dasar, Kelas Intensif Saintek" />
      </fieldset>`;
  }
  function readSubjects(form) {
    const fd = new FormData(form);
    return [...new Set(fd.getAll('subjects').map(String).concat(DB.resolveSubjectNames(fd.get('subjectsOther') || '')))].filter(Boolean);
  }
  /** Sorot chip yang dicentang (dipakai form akun tutor & profil tutor). */
  function bindSubjectPicker(root) {
    (root || document).querySelectorAll('[data-subj-pick] input[type="checkbox"]').forEach(cb =>
      cb.addEventListener('change', () => cb.closest('.day-chip').classList.toggle('is-on', cb.checked)));
  }

  global.ProfileFields = { profileExtraFields, bindPhotoField, validateBirthDate, religionOf, subjectPickerHtml, readSubjects, bindSubjectPicker };

  /* ===== Kelas subtest mentee: subtest pilihan (otomatis) + kelas tambahan (manual) ===== */
  const VIA_LABEL = { main: 'otomatis', manual: 'manual', self: 'gabung sendiri' };
  /** Subtest yang dapat dipilih: subtest LMS + subtest khusus yang dipakai kelas. */
  function menteeSubtestChoices() {
    const names = DB.SUBTESTS.map(st => st.name);
    const extra = [...new Set(DB.getCourses().map(c => c.subtest).filter(n => n && !names.includes(n)))];
    return DB.SUBTESTS.map(st => ({ name: st.name, label: `${st.icon} ${st.short}` })).concat(extra.map(n => ({ name: n, label: n })));
  }
  function enrollPickHtml(editing) {
    const sel = new Set(DB.studentSubtests(editing));
    return `<fieldset class="form-group en-pick" data-en-pick>
        <legend>Kelas subtest</legend>
        <div class="en-sec"><div class="en-sec-h"><strong>Subtest yang diikuti</strong><span class="muted small">Mentee otomatis masuk kelas subtest yang sudah ada. Tanpa pilihan = semua subtest kelas utama.</span></div>
          <div class="day-chips subj-chips">${menteeSubtestChoices().map(o => `
            <label class="day-chip ${sel.has(o.name) ? 'is-on' : ''}" title="${UI.esc(o.name)}">
              <input type="checkbox" name="msubtests" value="${UI.esc(o.name)}" ${sel.has(o.name) ? 'checked' : ''} /><span>${UI.esc(o.label)}</span></label>`).join('')}</div></div>
        <div class="en-plan" id="ufPlan" aria-live="polite"></div>
        <div class="en-sec"><div class="en-sec-h"><strong>Kelas tambahan (manual)</strong><span class="muted small">Untuk kelas di luar aturan otomatis, mis. kelas kelas utama lain.</span></div>
          <div class="en-add"><select id="ufAddCourse" aria-label="Pilih kelas tambahan"></select>
            <button type="button" class="btn btn-sm btn-secondary" id="ufAddBtn">+ Tambah</button></div>
          <div class="en-manual" id="ufManual"></div></div>
      </fieldset>`;
  }
  /** Hubungkan pratinjau & kelas manual pada form mentee. Mengembalikan pembaca perubahan manual. */
  function bindEnrollPick(form, editing) {
    const kelasSel = form.querySelector('#ufKelas');
    const statusSel = form.querySelector('[name="status"]');
    const planBox = form.querySelector('#ufPlan');
    const manBox = form.querySelector('#ufManual');
    const addSel = form.querySelector('#ufAddCourse');
    const courses = DB.getCourses();
    const byId = new Map(courses.map(c => [c.id, c]));
    const label = (c) => DB.courseTitle(c);
    const cur = editing ? DB.getEnrollmentsByStudent(editing.id) : [];
    const manual = new Map(cur.filter(e => e.via === 'manual' || e.via === 'self').map(e => [e.courseId, e.via]));
    const removed = new Set();
    const picked = () => [...form.querySelectorAll('[name="msubtests"]:checked')].map(c => c.value);
    const plan = () => DB.autoEnrollPlan({ id: editing && editing.id, kelas: kelasSel ? kelasSel.value : '', subtests: picked(), status: statusSel ? statusSel.value : 'Aktif' });
    const chip = (c, tag) => `<span class="en-chip"><span>${UI.esc(label(c))}</span>${tag ? `<em>${UI.esc(tag)}</em>` : ''}</span>`;
    const paint = () => {
      const pl = plan();
      const auto = new Set(pl.courseIds);
      if (statusSel && statusSel.value === 'Dikeluarkan') planBox.innerHTML = '<div class="en-note is-warn">Mentee yang dikeluarkan tidak terdaftar di kelas mana pun.</div>';
      else if (pl.legacy) {
        const list = pl.courseIds.map(id => byId.get(id)).filter(Boolean);
        planBox.innerHTML = !(kelasSel && kelasSel.value) ? '<div class="en-note">Pilih kelas utama atau subtest agar mentee otomatis masuk kelas subtestnya.</div>'
          : list.length ? `<div class="en-row"><span class="en-sub">Semua subtest ${UI.esc(kelasSel.value)}</span><div class="en-cs">${list.map(c => chip(c)).join('')}</div></div>`
            : '<div class="en-note">Kelas utama ini belum dipakai kelas subtest mana pun.</div>';
      } else {
        planBox.innerHTML = pl.report.map(r => {
          const st = DB.subtestByName(r.subtest);
          const name = st ? `${st.icon} ${st.short}` : r.subtest;
          const body = r.how === 'none'
            ? `<div class="en-cs"><span class="en-miss">Belum ada kelas ${UI.esc(st ? st.short : r.subtest)}${kelasSel && kelasSel.value ? ` untuk ${UI.esc(kelasSel.value)}` : ''}</span>
                ${r.others.slice(0, 3).map(c => `<button type="button" class="en-sug" data-en-add="${UI.esc(c.id)}" title="Tambahkan manual">+ ${UI.esc(label(c))}</button>`).join('')}</div>`
            : `<div class="en-cs">${r.courses.map(c => chip(c, r.how === 'umum' ? 'kelas umum' : '')).join('')}</div>`;
          return `<div class="en-row ${r.how === 'none' ? 'is-miss' : ''}"><span class="en-sub">${UI.esc(name)}</span>${body}</div>`;
        }).join('');
      }
      const mine = [...manual.keys()].filter(id => !removed.has(id) && byId.has(id));
      const drops = (statusSel && statusSel.value === 'Dikeluarkan') ? [] : (pl.dropIds || []).filter(id => byId.has(id) && !mine.includes(id));
      if (drops.length) planBox.insertAdjacentHTML('beforeend', `<div class="en-row is-drop"><span class="en-sub">Keluar</span><div class="en-cs">${drops.map(id => `<span class="en-chip is-drop"><span>${UI.esc(label(byId.get(id)))}</span>
          <button type="button" class="en-keep" data-en-add="${UI.esc(id)}" title="Tetap ikutkan sebagai kelas tambahan">Tetap ikut</button></span>`).join('')}</div>
        <span class="muted small en-drop-note">Tidak termasuk subtest pilihan, jadi dilepas otomatis saat disimpan.</span></div>`);
      manBox.innerHTML = mine.length ? mine.map(id => `<span class="en-chip is-man"><span>${UI.esc(label(byId.get(id)))}</span>
          <em>${auto.has(id) ? 'juga otomatis' : UI.esc(VIA_LABEL[manual.get(id)] || 'manual')}</em>
          <button type="button" data-en-del="${UI.esc(id)}" aria-label="Lepas ${UI.esc(label(byId.get(id)))}">×</button></span>`).join('')
        : '<span class="muted small">Belum ada kelas tambahan.</span>';
      const taken = new Set(mine.concat([...auto]));
      addSel.innerHTML = '<option value="">Pilih kelas subtest…</option>' + courses.filter(c => !taken.has(c.id))
        .sort((a, b) => label(a).localeCompare(label(b), 'id')).map(c => `<option value="${UI.esc(c.id)}">${UI.esc(label(c))}${c.active === false ? ' (nonaktif)' : ''}</option>`).join('');
    };
    const addCourse = (id) => { if (!byId.has(id)) return; removed.delete(id); if (!manual.has(id)) manual.set(id, 'manual'); paint(); };
    form.querySelector('#ufAddBtn').addEventListener('click', () => addCourse(addSel.value));
    form.querySelector('[data-en-pick]').addEventListener('click', (e) => {
      const a = e.target.closest('[data-en-add]');
      if (a) { addCourse(a.dataset.enAdd); return; }
      const d = e.target.closest('[data-en-del]');
      if (d) { removed.add(d.dataset.enDel); paint(); }
    });
    form.querySelectorAll('[name="msubtests"]').forEach(cb => cb.addEventListener('change', () => { cb.closest('.day-chip').classList.toggle('is-on', cb.checked); paint(); }));
    if (kelasSel) kelasSel.addEventListener('change', paint);
    if (statusSel) statusSel.addEventListener('change', paint);
    paint();
    return {
      subtests: picked,
      /** Terapkan kelas manual setelah akun disimpan. @returns {{added:number, removed:number}} */
      apply(studentId) {
        const now = new Map(DB.getEnrollmentsByStudent(studentId).map(e => [e.courseId, e.via]));
        let added = 0, dropped = 0;
        manual.forEach((via, id) => {
          if (removed.has(id)) { if (now.has(id) && now.get(id) !== 'main') { DB.unenroll(id, studentId); dropped++; } return; }
          if (!now.has(id) && DB.enroll(id, studentId, 'manual')) added++;
        });
        return { added, removed: dropped };
      }
    };
  }

  /** opts.onSaved: dipanggil setelah simpan (bawaan: gambar ulang daftar pengguna). */
  function openUserForm(role, editId, opts) {
    const isGuru = role === 'guru';
    const editing = editId ? DB.getUser(editId) : null;
    const title = editing ? `Edit ${isGuru ? 'Tutor' : 'Mentee'}` : `Tambah ${isGuru ? 'Tutor' : 'Mentee'}`;

    // Status options
    const STATUSES = ['Aktif', 'Nonaktif', 'Dikeluarkan'];

    // Class options from settings (admin-configurable)
    const CLASS_OPTIONS = DB.getClassOptions ? DB.getClassOptions() : ['X-A', 'X-B', 'XI-A', 'XI-B', 'XII-A', 'XII-B'];

    let body;
    if (isGuru) {
      body = `
        <form id="userForm" class="form">
          <div class="form-group"><label>Nama Lengkap</label>
            <input name="name" required value="${UI.esc(editing?.name || '')}" /></div>
          <div class="form-row">
            <div class="form-group"><label>Username</label>
              <input name="username" required value="${UI.esc(editing?.username || '')}" ${editing ? 'readonly' : ''} /></div>
            <div class="form-group"><label>Email</label>
              <input type="email" name="email" required value="${UI.esc(editing?.email || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>No. WhatsApp</label>
              <input name="whatsapp" type="tel" placeholder="08xxxxxxxxxx" value="${UI.esc(editing?.whatsapp || '')}" /></div>
            <div class="form-group"><label>Status</label>
              <select name="status">
                ${STATUSES.map(s => `<option value="${s}" ${(editing?.status || 'Aktif') === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>
          ${subjectPickerHtml(DB.userSubjects(editing))}
          <div class="form-group"><label>Tarif Gaji per Bulan (Rp)</label>
            <input name="salaryRate" type="number" min="0" value="${editing?.salaryRate || 0}" /></div>
          ${profileExtraFields(editing)}
          <div class="form-group"><label>Password ${editing ? '(kosongkan jika tidak diubah)' : ''}</label>
            <input type="password" name="password" ${editing ? '' : 'required minlength="6"'} />
            ${editing ? `<button type="button" class="btn btn-sm btn-secondary mt-1" data-pw-view="${UI.esc(editing.id)}">🔑 Lihat password saat ini</button>` : ''}</div>
          <div id="userDupWarn" class="alert alert-warning small dup-warn" hidden></div>
          <div id="userFormError" class="alert alert-error hidden"></div>
          <div class="flex-gap" style="justify-content:flex-end;">
            <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`;
    } else {
      body = `
        <form id="userForm" class="form">
          <div class="form-group"><label>Nama Lengkap</label>
            <input name="name" required value="${UI.esc(editing?.name || '')}" /></div>
          <div class="form-row">
            <div class="form-group"><label>Username</label>
              <input name="username" required value="${UI.esc(editing?.username || '')}" ${editing ? 'readonly' : ''} /></div>
            <div class="form-group"><label>Email</label>
              <input type="email" name="email" required value="${UI.esc(editing?.email || '')}" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>No. Telepon</label>
              <input name="phone" type="tel" placeholder="08xxxxxxxxxx" value="${UI.esc(editing?.phone || '')}" /></div>
            <div class="form-group"><label>Status</label>
              <select name="status">
                ${STATUSES.map(s => `<option value="${s}" ${(editing?.status || 'Aktif') === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label for="ufKelas">Kelas Utama</label>
              <select name="kelas" id="ufKelas">
                <option value="">— Belum ditempatkan —</option>
                ${CLASS_OPTIONS.map(c => `<option value="${UI.esc(c)}" ${editing?.kelas === c ? 'selected' : ''}>${UI.esc(c)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Tujuan Universitas</label>
              <input name="targetUniv" maxlength="120" value="${UI.esc(editing?.targetUniv || '')}" placeholder="Ketik nama atau singkatan, mis. UGM" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Jurusan Tujuan</label>
              <input name="targetMajor" maxlength="120" value="${UI.esc(editing?.targetMajor || '')}" placeholder="Jurusan yang dituju" /></div>
          </div>
          <fieldset class="form-group edu-pick" aria-describedby="ufEduHint"><legend>Status Pendidikan</legend>
            <div class="edu-opts" role="radiogroup">
              ${DB.EDU_STATUSES.map(s => `<label class="edu-opt"><input type="radio" name="eduStatus" value="${s.key}" ${editing?.eduStatus === s.key ? 'checked' : ''} />
                <span><strong>${UI.esc(s.label)}</strong><small>${UI.esc(s.desc || '')}</small></span></label>`).join('')}
              <label class="edu-opt is-none"><input type="radio" name="eduStatus" value="" ${DB.eduStatusMeta(editing?.eduStatus) ? '' : 'checked'} />
                <span><strong>Belum diisi</strong><small>pilih nanti</small></span></label>
            </div>
            <div class="muted small" id="ufEduHint" aria-live="polite"></div>
          </fieldset>
          ${enrollPickHtml(editing)}
          <fieldset class="form-group ut-pick"><legend>Target skor UTBK</legend>${UtbkTarget.fieldsHtml(DB.utbkTarget(editing))}</fieldset>
          ${profileExtraFields(editing)}
          <div class="form-group"><label>Password ${editing ? '(kosongkan jika tidak diubah)' : ''}</label>
            <input type="password" name="password" ${editing ? '' : 'required minlength="6"'} />
            ${editing ? `<button type="button" class="btn btn-sm btn-secondary mt-1" data-pw-view="${UI.esc(editing.id)}">🔑 Lihat password saat ini</button>` : ''}</div>
          <div id="userDupWarn" class="alert alert-warning small dup-warn" hidden></div>
          <div id="userFormError" class="alert alert-error hidden"></div>
          <div class="flex-gap" style="justify-content:flex-end;">
            <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`;
    }

    UI.modal.open(title, body);
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
    const photo = bindPhotoField(document.getElementById('userForm'), editing);

    bindSubjectPicker(document.getElementById('userForm'));
    // Mentee: pratinjau kelas subtest otomatis (kelas utama + subtest pilihan) dan kelas tambahan manual.
    const enrollPick = isGuru ? null : bindEnrollPick(document.getElementById('userForm'), editing);
    // Kampus tujuan: pilih dari daftar PTN (js/ptn-picker.js), teks bebas tetap diterima.
    const ufUniv = document.querySelector('#userForm [name="targetUniv"]');
    if (ufUniv && global.PtnPicker) PtnPicker.attach(ufUniv, { majorInput: document.querySelector('#userForm [name="targetMajor"]') });
    const eduRadios = [...document.querySelectorAll('#userForm [name="eduStatus"]')];
    if (eduRadios.length) {
      // Aturan kehadiran status terpilih (Pengaturan → Kebijakan Kehadiran) tampil langsung di bawah pilihan.
      const paintEdu = () => { const on = eduRadios.find(r => r.checked); document.getElementById('ufEduHint').textContent = DB.absenceRuleText(on ? on.value : ''); };
      eduRadios.forEach(r => r.addEventListener('change', paintEdu));
      paintEdu();
    }
    // Peringatan langsung bila nama/email/nomor sudah dipakai akun lain (data ganda).
    const dupBox = document.getElementById('userDupWarn');
    const dupDraft = () => {
      const f = document.getElementById('userForm');
      const v = (n) => { const el = f.querySelector(`[name="${n}"]`); return el ? el.value : ''; };
      return { role, name: v('name'), email: v('email'), phone: v('phone'), whatsapp: v('whatsapp') };
    };
    const dupList = () => (global.Duplicates ? Duplicates.similarUsers(dupDraft(), editing && editing.id) : []);
    let dupT = null;
    const paintDup = () => {
      const list = dupList();
      dupBox.hidden = !list.length;
      dupBox.innerHTML = list.length ? `<strong>Kemungkinan data ganda:</strong><ul>${list.slice(0, 4).map(x =>
        `<li>${UI.esc(x.u.name)} (@${UI.esc(x.u.username)}, ${UI.esc({ siswa: 'mentee', guru: 'tutor', orangtua: 'orang tua', admin: 'admin' }[x.u.role] || x.u.role)}) — ${UI.esc(x.why)}</li>`).join('')}</ul>` : '';
    };
    ['name', 'email', 'phone', 'whatsapp'].forEach(n => {
      const el = document.querySelector(`#userForm [name="${n}"]`);
      if (el) el.addEventListener('input', () => { clearTimeout(dupT); dupT = setTimeout(paintDup, 250); });
    });
    if (editing) paintDup();
    bindPwView();
    const currentSubjects = () => readSubjects(document.getElementById('userForm'));

    document.getElementById('userForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const name = fd.get('name').trim();
      const username = fd.get('username').trim();
      const email = fd.get('email').trim();
      const password = fd.get('password');
      const status = fd.get('status');
      const err = document.getElementById('userFormError');
      err.classList.add('hidden');
      const birthDate = String(fd.get('birthDate') || '');
      const bdErr = validateBirthDate(birthDate);
      if (bdErr) { err.textContent = bdErr; err.classList.remove('hidden'); return; }
      let utbkTarget = null;
      if (!isGuru) {
        try { utbkTarget = UtbkTarget.readFields(e.target, Auth.getSession() && Auth.getSession().id); } catch (e2) { err.textContent = e2.message; err.classList.remove('hidden'); return; }
        const old = DB.utbkTarget(editing);
        // Tanpa perubahan angka: pertahankan cap waktu & pengisi lama.
        if (old && utbkTarget && old.total === utbkTarget.total && JSON.stringify(old.subtests || {}) === JSON.stringify(utbkTarget.subtests)) utbkTarget = old;
      }

      if (!editing) {
        if (DB.findUserByUsername(username)) {
          err.textContent = 'Username sudah dipakai.';
          err.classList.remove('hidden');
          return;
        }
        const dups = dupList();
        if (dups.length && !UI.confirmDialog(`${dups[0].u.name} (@${dups[0].u.username}) sudah terdaftar dengan ${dups[0].why}. Tetap buat akun baru?`)) return;
        if (isGuru && !currentSubjects().length) {
          err.textContent = 'Pilih minimal satu subtest, atau tulis nama materinya secara manual.';
          err.classList.remove('hidden');
          return;
        }
        const record = { id: DB.uid('u'), role, name, username, email, password, status, birthDate, photo: photo.value(), religion: religionOf(fd) };
        if (isGuru) {
          record.subjects = currentSubjects();
          record.subject = record.subjects[0];
          record.whatsapp = fd.get('whatsapp').trim();
          record.salaryRate = Number(fd.get('salaryRate') || 0);
        } else {
          record.kelas = fd.get('kelas');
          record.subtests = enrollPick.subtests();
          record.utbkTarget = utbkTarget;
          record.phone = fd.get('phone').trim();
          record.targetUniv = fd.get('targetUniv').trim();
          record.targetMajor = fd.get('targetMajor').trim();
          record.eduStatus = DB.eduStatusMeta(fd.get('eduStatus')) ? fd.get('eduStatus') : '';
        }
        DB.addUser(record);
        if (enrollPick) enrollPick.apply(record.id);
        const joined = isGuru ? 0 : DB.getEnrollmentsByStudent(record.id).length;
        UI.toast(joined ? `Mentee ditambahkan dan terdaftar di ${joined} kelas subtest.` : 'Berhasil menambahkan.', 'success');
      } else {
        if (isGuru && !currentSubjects().length) {
          err.textContent = 'Pilih minimal satu subtest, atau tulis nama materinya secara manual.';
          err.classList.remove('hidden');
          return;
        }
        const patch = { name, email, status, birthDate, photo: photo.value(), religion: religionOf(fd) };
        if (isGuru) {
          patch.subjects = currentSubjects();
          patch.subject = patch.subjects[0];
          patch.whatsapp = fd.get('whatsapp').trim();
          patch.salaryRate = Number(fd.get('salaryRate') || 0);
        } else {
          patch.kelas = fd.get('kelas');
          patch.subtests = enrollPick.subtests();
          patch.utbkTarget = utbkTarget;
          patch.phone = fd.get('phone').trim();
          patch.targetUniv = fd.get('targetUniv').trim();
          patch.targetMajor = fd.get('targetMajor').trim();
          patch.eduStatus = DB.eduStatusMeta(fd.get('eduStatus')) ? fd.get('eduStatus') : '';
        }
        if (password) patch.password = password;
        const beforeIds = isGuru ? null : new Set(DB.getEnrollmentsByStudent(editing.id).map(e => e.courseId));
        const expelling = !isGuru && status === 'Dikeluarkan' && (editing.status || 'Aktif') !== 'Dikeluarkan';
        const returning = !isGuru && status !== 'Dikeluarkan' && (editing.status || 'Aktif') === 'Dikeluarkan';
        if (expelling) {
          const nGroups = (global.Groups ? Groups._data.all() : []).filter(g => (g.memberIds || []).includes(editing.id)).length;
          const nParents = DB.getParentsOfStudent(editing.id).length;
          if (!UI.confirmDialog(`Keluarkan ${editing.name}?\n\n• Dilepas dari kelas utama ${editing.kelas || '-'} dan ${beforeIds.size} kelas subtest\n• Dikeluarkan dari ${nGroups} grup belajar\n• Tautan ke ${nParents} orang tua diputus\n• Tidak dapat login lagi\n\nNilai, presensi, dan pembayaran lama tetap tersimpan untuk laporan. Status bisa diaktifkan lagi untuk memulihkan kelasnya.`)) return;
        }
        DB.updateUser(editing.id, patch);
        if (enrollPick && !expelling) enrollPick.apply(editing.id);
        const nowIds = isGuru ? null : DB.getEnrollmentsByStudent(editing.id).map(e => e.courseId);
        const plus = nowIds ? nowIds.filter(id => !beforeIds.has(id)).length : 0;
        const minus = nowIds ? [...beforeIds].filter(id => !nowIds.includes(id)).length : 0;
        if (expelling) UI.toast(`${editing.name} dikeluarkan dari ${minus} kelas subtest beserta grup dan tautan orang tuanya.`, 'success');
        else if (returning) UI.toast(`${editing.name} aktif kembali${plus ? ` dan dipulihkan ke ${plus} kelas subtest` : ''}.`, 'success');
        else UI.toast(`Perubahan disimpan.${plus ? ` Masuk ${plus} kelas subtest.` : ''}${minus ? ` Keluar dari ${minus} kelas subtest.` : ''}`, 'success');
      }
      UI.modal.close();
      if (opts && typeof opts.onSaved === 'function') { opts.onSaved(); return; }
      const container = document.getElementById('content');
      renderUsers(container, role);
    });
  }

  function renderCourses(container, user) {
    const courses = DB.getCourses();
    const currentUser = user || (global.Dashboard && Dashboard.currentUser) || { role: 'admin' };
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Semua Kelas (${courses.length})</h3>
          <div class="flex-gap">
            <button class="btn btn-sm btn-secondary" id="exportCourseBtn">Export Excel</button>
            <label class="btn btn-sm btn-secondary" style="cursor:pointer;">Import Excel
              <input type="file" id="importCourseFile" accept=".xlsx,.xls,.csv" style="display:none;" />
            </label>
            <button class="btn btn-primary btn-sm" id="adminAddCourseBtn">+ Buat Kelas Baru</button>
          </div>
        </div>
        <details class="demo-accounts" style="margin:0 0 14px;">
          <summary>Format kolom Excel untuk import kelas</summary>
          <p class="muted small" style="margin:8px 0 0;">
            Kolom yang dikenali: <strong>Judul Kelas</strong>, <strong>Subtest</strong>,
            <strong>Kelas Utama</strong> (pisahkan koma, mis. "Kelas 11-A, Kelas 11-B"),
            <strong>Username Tutor</strong> (boleh beberapa, pisahkan koma untuk kelas dengan lebih dari satu tutor),
            <strong>Hari</strong>, <strong>Jam Mulai</strong>, <strong>Jam Selesai</strong>,
            <strong>Tanggal Mulai</strong>, <strong>Jumlah Pertemuan</strong>, <strong>Tautan Kelas</strong>,
            <strong>Kategori</strong>, <strong>Deskripsi</strong>, <strong>Biaya</strong>, dan <strong>Password</strong>.
            Mentee pada kelas utama yang dicantumkan otomatis terdaftar. Kelas dengan judul yang sama akan dilewati.
          </p>
        </details>
        <div id="courseSearch"></div>
      </div>
    `;

    Visibility.bind(container, currentUser, () => renderCourses(container, currentUser));
    const bindRows = (box) => {
      box.querySelectorAll('[data-set-pw]').forEach(b => b.addEventListener('click', () => {
        Shared.openCoursePasswordForm(b.dataset.setPw, () => renderCourses(container, currentUser));
      }));
      // Buka isi kelas seperti tampilan dashboard tutor
      box.querySelectorAll('[data-open-course]').forEach(b => b.addEventListener('click', () => {
        adminCourseId = b.dataset.openCourse;
        renderAdminCourseDetail(container, adminCourseId, currentUser);
      }));
      box.querySelectorAll('[data-edit-course]').forEach(b => b.addEventListener('click', () => openAdminCourseForm(container, b.dataset.editCourse)));
      box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
        if (!UI.confirmDialog('Hapus kelas dan semua data terkait (materi, tugas, submission)?')) return;
        DB.deleteCourse(b.dataset.del);
        UI.toast('Kelas dihapus.');
        renderCourses(container);
      }));
      box.querySelectorAll('[data-manage-students]').forEach(b => b.addEventListener('click', () => {
        openBulkEnrollModal(b.dataset.manageStudents, container);
      }));
    };
    DataSearch.mount({
      container: container.querySelector('#courseSearch'),
      items: courses,
      stateKey: 'admin-courses',
      placeholder: 'Cari judul kelas, subtest, tutor, kelas utama, jadwal, atau deskripsi…',
      fields: c => [DB.courseTitle(c), c.id, c.subtest, c.category, (c.mainClasses || []), DB.courseTeachers(c).map(t => t.name),
        DB.courseTeachers(c).map(t => t.username), DB.courseScheduleLabel(c), DataSearch.plain(c.description)],
      filters: [
        { key: 'subtest', label: 'Semua subtest', get: c => c.subtest || '', options: DB.SUBTEST_NAMES.map(n => ({ value: n, label: n })) },
        { key: 'main', label: 'Semua kelas utama', get: c => c.mainClasses || [], options: DB.getMainClasses().map(k => ({ value: k, label: k })) },
        { key: 'tutor', label: 'Semua tutor', get: c => DB.courseTeacherIds(c),
          options: DB.getUsers().filter(u => u.role === 'guru').map(u => ({ value: u.id, label: u.name })) },
        { key: 'act', label: 'Aktif & nonaktif', get: c => c.active === false ? 'off' : 'on', options: [{ value: 'on', label: 'Aktif' }, { value: 'off', label: 'Nonaktif' }] },
        { key: 'lock', label: 'Semua akses', get: c => DB.hasCoursePassword(c.id) ? 'locked' : 'open',
          options: [{ value: 'locked', label: '🔒 Berpassword' }, { value: 'open', label: 'Terbuka' }] }
      ],
      sorts: [
        { key: 'title', label: 'Judul A–Z', cmp: (a, b) => DB.courseTitle(a).localeCompare(DB.courseTitle(b)) },
        { key: 'students', label: 'Mentee terbanyak', cmp: (a, b) => DB.getEnrollmentsByCourse(b.id).length - DB.getEnrollmentsByCourse(a.id).length },
        { key: 'new', label: 'Terbaru', cmp: (a, b) => (b.createdAt || 0) - (a.createdAt || 0) }
      ],
      pageSize: 15,
      empty: 'Belum ada kelas.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table table-courses">
          <thead><tr><th>Kelas</th><th>Tutor</th><th>Jadwal</th><th>Mentee</th><th>Akses</th><th>Status</th><th class="nowrap" style="text-align:right;">Aksi</th></tr></thead>
          <tbody>
            ${rows.map(c => {
              const tutors = DB.courseTeachers(c);
              const enrollCount = DB.getEnrollmentsByCourse(c.id).length;
              const locked = DB.hasCoursePassword(c.id);
              const st = DB.subtestByName(c.subtest);
              const sc = c.schedule || {};
              const days = (sc.days || []).map(d => d.slice(0, 3)).join(', ');
              const time = sc.time ? `${sc.time}–${DB.planEndFor(sc.time)}` : '';
              const desc = RichText ? RichText.plain(c.description, 90) : (c.description || '');
              const off = c.active === false;
              return `<tr>
                <td><div class="cls-cell"><span class="cls-ic" aria-hidden="true">${st ? st.icon : '📘'}</span>
                  <div class="cls-main"><strong>${ctx.highlight(DB.courseTitle(c))}</strong>
                    ${desc ? `<span class="cls-desc" title="${UI.esc(desc)}">${UI.esc(desc)}</span>` : ''}</div></div></td>
                <td>${UI.peopleStack(tutors, 3)}</td>
                <td>${days || time ? `<span class="sched-cell"><b>${UI.esc(time || '—')}</b><span class="muted">${UI.esc(days || 'hari belum diatur')}</span></span>` : '<span class="muted small">Belum diatur</span>'}</td>
                <td class="nowrap"><strong>${enrollCount}</strong></td>
                <td><span class="pw-cell">${locked
                  ? `<span class="badge badge-warning" title="Password kelas: ${UI.esc(c.password)}">🔒 Berpassword</span>`
                  : '<span class="badge badge-gray">Terbuka</span>'}
                  <button type="button" class="icon-xs" data-set-pw="${c.id}" aria-label="Atur password kelas" title="Atur password kelas"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></button></span></td>
                <td>${off ? '<span class="badge badge-gray">Nonaktif</span>' : '<span class="badge badge-success">Aktif</span>'}
                  ${c.newStudentPolicy === 'fromJoin' ? '<div class="muted small">mentee baru: konten baru</div>' : ''}</td>
                <td class="actions"><div class="row-acts">
                  <button class="btn btn-sm btn-primary" data-open-course="${c.id}">Buka</button>
                  ${UI.actionMenu([
                    { label: 'Kelola mentee', icon: '👥', attrs: `data-manage-students="${c.id}"` },
                    { label: 'Edit kelas', icon: '✏️', attrs: `data-edit-course="${c.id}"` },
                    { label: off ? 'Aktifkan kelas' : 'Matikan kelas', icon: off ? '▶' : '⏸', attrs: `data-vis-toggle="course:${c.id}" data-on="${off ? 0 : 1}"` },
                    { label: 'Hapus kelas', icon: '🗑', danger: true, attrs: `data-del="${c.id}"` }
                  ], 'Aksi kelas ' + DB.courseTitle(c))}
                </div></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>`,
      onPaint: bindRows
    });

    /* ---- Export Excel kelas ---- */
    document.getElementById('exportCourseBtn').addEventListener('click', () => {
      if (typeof XLSX === 'undefined') { UI.toast('Library Excel belum termuat. Coba reload halaman.', 'error'); return; }
      let rows = DB.getCourses().map(c => {
        const tutors = DB.courseTeachers(c);
        const sc = c.schedule || {};
        return {
          'Judul Kelas': DB.courseTitle(c),
          Subtest: c.subtest || '',
          'Kelas Utama': (c.mainClasses || []).join(', '),
          Kategori: c.category || '',
          Deskripsi: c.description || '',
          Biaya: c.price || 0,
          Password: c.password || '',
          'Username Tutor': tutors.map(t => t.username).join(', '),
          'Nama Tutor': tutors.map(t => t.name).join(', '),
          Hari: (sc.days || []).join(', '),
          'Jam Mulai': sc.time || '',
          'Jam Selesai': sc.time ? DB.planEndFor(sc.time) : '',
          'Tanggal Mulai': sc.startDate || '',
          'Jumlah Pertemuan': sc.sessions || '',
          'Tautan Kelas': c.meetingLink || '',
          'Jumlah Mentee': DB.getEnrollmentsByCourse(c.id).length
        };
      });
      if (rows.length === 0) {
        const g = DB.getUsers().find(u => u.role === 'guru');
        rows = [{
          'Judul Kelas': DB.SUBTESTS[0].name, Kategori: 'TPS', Deskripsi: 'Kelas persiapan Penalaran Umum.',
          Biaya: 500000, Password: 'pu2026', 'Username Tutor': g ? g.username : 'guru1',
          'Nama Tutor': g ? g.name : '', 'Jumlah Mentee': 0
        }];
      }
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Kelas');
      XLSX.writeFile(wb, `data_kelas_${UI.todayYMD()}.xlsx`);
      UI.toast('File Excel kelas berhasil diunduh.');
    });

    /* ---- Import Excel kelas ---- */
    document.getElementById('importCourseFile').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          if (typeof XLSX === 'undefined') { UI.toast('Library Excel belum termuat.', 'error'); return; }
          const wb = XLSX.read(evt.target.result, { type: 'array' });
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
          if (rows.length === 0) { UI.toast('File kosong atau format tidak sesuai.', 'error'); return; }

          const existingTitles = new Set(DB.getCourses().map(c => c.title.toLowerCase()));
          const gurus = DB.getUsers().filter(u => u.role === 'guru');
          let added = 0, skipped = 0, noTeacher = 0;

          rows.forEach(row => {
            const title = String(row['Judul Kelas'] || row.Judul || row.judul || row.Title || '').trim();
            if (!title) { skipped++; return; }
            if (existingTitles.has(title.toLowerCase())) { skipped++; return; }

            const uname = String(row['Username Tutor'] || row['username tutor'] || row['Username Guru'] || row['username guru'] || row.Tutor || row.Guru || row.guru || '').trim();
            let teacher = uname ? DB.findUserByUsername(uname) : null;
            if (!teacher || teacher.role !== 'guru') {
              teacher = gurus[0] || null;
              if (uname) noTeacher++;
            }
            if (!teacher) { skipped++; return; }

            // Kolom opsional: beberapa username tutor & beberapa kelas utama
            const extraTutors = String(row['Username Tutor'] || row['Username Guru'] || '').split(/[,;]/).map(x => x.trim()).filter(Boolean)
              .map(u => DB.findUserByUsername(u)).filter(t => t && t.role === 'guru').map(t => t.id);
            const teacherIds = extraTutors.length ? [...new Set(extraTutors)] : [teacher.id];
            const mains = String(row['Kelas Utama'] || row['kelas utama'] || '').split(/[,;]/)
              .map(x => x.trim()).filter(Boolean);
            const days = String(row.Hari || row.hari || '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
            const subtestCol = String(row.Subtest || row.subtest || '').trim();

            DB.addCourse({
              subtest: subtestCol || (DB.SUBTEST_NAMES.includes(title) ? title : ''),
              title,
              mainClasses: mains,
              teacherIds,
              category: String(row.Kategori || row.kategori || row.Category || '').trim(),
              description: String(row.Deskripsi || row.deskripsi || row.Description || '').trim() || title,
              price: Number(row.Biaya || row.biaya || row.Price || row.harga || 0) || 0,
              password: String(row.Password || row.password || '').trim(),
              meetingLink: String(row['Tautan Kelas'] || row.Link || row.link || '').trim(),
              schedule: {
                days,
                time: String(row['Jam Mulai'] || row.Jam || '').trim(),
                // Setiap pertemuan 90 menit: kolom "Jam Selesai" di berkas diabaikan.
                endTime: DB.planEndFor(String(row['Jam Mulai'] || row.Jam || '').trim()),
                startDate: String(row['Tanggal Mulai'] || '').trim() || UI.todayYMD(),
                sessions: Number(row['Jumlah Pertemuan'] || 16) || 16
              }
            });
            existingTitles.add(title.toLowerCase());
            added++;
          });

          let msg = `Import selesai: ${added} kelas ditambahkan, ${skipped} dilewati (duplikat/kosong).`;
          if (noTeacher) msg += ` ${noTeacher} baris memakai tutor default karena username tutor tidak ditemukan.`;
          UI.toast(msg, added > 0 ? 'success' : 'info');
          renderCourses(container);
        } catch (err) {
          UI.toast('Gagal membaca file: ' + err.message, 'error');
        }
      };
      reader.readAsArrayBuffer(file);
      e.target.value = '';
    });

    // Add course
    document.getElementById('adminAddCourseBtn').addEventListener('click', () => openAdminCourseForm(container));
  }

  /* ========== FORM KELAS SUBTEST ==========
   * Satu kelas = 1 subtest + kelas utama yang mengisinya + 1..n tutor +
   * jadwal mengajar (hari, jam, tanggal mulai).
   */
  function openAdminCourseForm(container, editId) {
    const editing = editId ? DB.getCourse(editId) : null;
    const gurus = DB.getUsers().filter(u => u.role === 'guru' && (u.status || 'Aktif') === 'Aktif');
    const mainClasses = DB.getMainClassesWithCounts();
    const sched = (editing && editing.schedule) || {};
    const selTeachers = new Set(editing ? DB.courseTeacherIds(editing) : []);
    const selMains = new Set((editing && editing.mainClasses) || []);
    const selDays = new Set(sched.days || []);
    const curSubtest = editing ? (editing.subtest || '') : '';

    const body = `
      <form id="adminCourseForm" class="form">
        <div class="form-group">
          <label>Subtest yang Diajarkan</label>
          <select name="subtest" id="acSubtest" required>
            <option value="">-- Pilih Subtest UTBK --</option>
            ${DB.SUBTESTS.map(x => `<option value="${UI.esc(x.name)}" ${curSubtest === x.name ? 'selected' : ''}>${x.icon} ${UI.esc(x.name)}</option>`).join('')}
            <option value="__OTHER__" ${editing && curSubtest && !DB.SUBTEST_NAMES.includes(curSubtest) ? 'selected' : ''}>✏️ Lainnya (tulis manual)</option>
          </select>
        </div>
        <div class="form-group ${editing && curSubtest && !DB.SUBTEST_NAMES.includes(curSubtest) ? '' : 'hidden'}" id="acSubtestOtherBox">
          <label>Nama Subtest / Materi (manual)</label>
          <input name="subtestOther" id="acSubtestOther" value="${UI.esc(editing && !DB.SUBTEST_NAMES.includes(curSubtest) ? curSubtest : '')}" placeholder="mis. Kelas Intensif Saintek" />
        </div>

        <div class="form-group">
          <label>Kelas Utama yang Mengisi Kelas Ini</label>
          <div class="tgt-grid">
            ${mainClasses.length === 0
              ? '<div class="muted small">Belum ada kelas utama. Tambahkan lewat menu Pengaturan.</div>'
              : mainClasses.map(mc => `
                <label class="tgt-box ${selMains.has(mc.name) ? 'is-on' : ''}">
                  <input type="checkbox" name="mainClass" value="${UI.esc(mc.name)}" ${selMains.has(mc.name) ? 'checked' : ''} />
                  <div>
                    <div class="tgt-name">${UI.esc(mc.name)}</div>
                    <div class="tgt-meta">${mc.active} mentee aktif</div>
                  </div>
                </label>`).join('')}
          </div>
          <p class="muted small" style="margin:8px 0 0;">Seluruh mentee pada kelas utama yang dicentang otomatis terdaftar di kelas ini.</p>
        </div>

        <div class="form-group">
          <label>Tutor Pengajar <span class="muted small">(boleh lebih dari satu)</span></label>
          <div class="tgt-grid">
            ${gurus.length === 0
              ? '<div class="muted small">Belum ada tutor aktif.</div>'
              : gurus.map(g => `
                <label class="tgt-box ${selTeachers.has(g.id) ? 'is-on' : ''}">
                  <input type="checkbox" name="teacherIds" value="${g.id}" ${selTeachers.has(g.id) ? 'checked' : ''} />
                  <div>
                    <div class="tgt-name">${UI.esc(g.name)}</div>
                    <div class="tgt-meta">${UI.esc(DB.userSubjectsLabel(g) || 'Tanpa subtest')}</div>
                  </div>
                </label>`).join('')}
          </div>
        </div>

        <div class="form-group">
          <label>Hari Mengajar</label>
          <div class="day-chips">
            ${DB.DAY_NAMES.map(d => `
              <label class="day-chip ${selDays.has(d) ? 'is-on' : ''}">
                <input type="checkbox" name="days" value="${d}" ${selDays.has(d) ? 'checked' : ''} />
                <span>${d.slice(0, 3)}</span>
              </label>`).join('')}
          </div>
        </div>

        <div class="form-row">
          <div class="form-group"><label for="acTime">Jam Mulai</label>
            <input id="acTime" name="time" type="time" step="300" max="22:29" value="${UI.esc(sched.time || '16:00')}" /></div>
          <div class="form-group"><label for="acEnd">Jam Selesai <span class="muted small">(otomatis 90 menit)</span></label>
            <input id="acEnd" type="time" readonly tabindex="-1" value="${UI.esc(DB.planEndFor(sched.time || '16:00'))}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal Mulai Kelas</label>
            <input name="startDate" type="date" value="${UI.esc(sched.startDate || UI.todayYMD())}" /></div>
          <div class="form-group"><label>Jumlah Pertemuan</label>
            <input name="sessions" type="number" min="1" max="200" value="${sched.sessions || 16}" /></div>
        </div>

        <div class="form-row">
          <div class="form-group"><label>Kategori</label>
            <input name="category" value="${UI.esc(editing?.category || '')}" placeholder="mis. TPS / Literasi" /></div>
          <div class="form-group"><label>Biaya / SPP (Rp)</label>
            <input name="price" type="number" min="0" value="${editing?.price || 0}" /></div>
        </div>

        <div class="form-group"><label>Tautan Zoom / Google Meet</label>
          <input name="meetingLink" type="url" value="${UI.esc(editing?.meetingLink || '')}" placeholder="https://meet.google.com/xxx-xxxx-xxx" />
          <p class="muted small" style="margin:6px 0 0;">Dipakai sebagai tautan bawaan saat kelas masuk agenda "Hari Ini".</p>
        </div>

        <div class="form-group"><label>Deskripsi</label>
          <textarea name="description" required>${UI.esc(editing?.description || '')}</textarea></div>

        <div class="form-group">
          <label>🔒 Password Kelas (untuk "Jelajah Kelas")</label>
          <input name="password" value="${UI.esc(editing?.password || '')}" placeholder="Kosongkan bila kelas terbuka tanpa password" />
          <p class="muted small" style="margin:6px 0 0;">Hanya diminta saat mentee bergabung sendiri lewat halaman
          <strong>Jelajah Kelas</strong>. Pendaftaran lewat kelas utama tidak memerlukan password.</p>
        </div>

        <div class="form-row">
          <div class="form-group"><label>Status kelas</label>
            <select name="active"><option value="1" ${editing?.active !== false ? 'selected' : ''}>Aktif — terlihat mentee</option>
              <option value="0" ${editing?.active === false ? 'selected' : ''}>Nonaktif — disembunyikan dari mentee & orang tua</option></select></div>
          <div class="form-group"><label>Mentee yang bergabung belakangan</label>
            <select name="newStudentPolicy"><option value="all" ${editing?.newStudentPolicy !== 'fromJoin' ? 'selected' : ''}>Langsung melihat semua materi, tugas & ujian</option>
              <option value="fromJoin" ${editing?.newStudentPolicy === 'fromJoin' ? 'selected' : ''}>Hanya konten baru; konten lama dibuka lewat "Aktifkan ulang"</option></select></div>
        </div>

        <div id="acPreview" class="alert alert-info"></div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan</button>
        </div>
      </form>`;

    UI.modal.open(editing ? 'Edit Kelas Subtest' : 'Buat Kelas Subtest Baru', body);
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());

    const form = document.getElementById('adminCourseForm');
    const subSel = document.getElementById('acSubtest');
    const otherBox = document.getElementById('acSubtestOtherBox');
    const otherInp = document.getElementById('acSubtestOther');

    const syncOther = () => {
      const other = subSel.value === '__OTHER__';
      otherBox.classList.toggle('hidden', !other);
      otherInp.required = other;
    };
    subSel.addEventListener('change', () => { syncOther(); updatePreview(); });
    syncOther();

    // Sorot pilihan & tampilkan pratinjau nama kelas
    form.querySelectorAll('.tgt-box input, .day-chip input').forEach(cb => {
      cb.addEventListener('change', () => {
        const wrap = cb.closest('.tgt-box') || cb.closest('.day-chip');
        if (wrap) wrap.classList.toggle('is-on', cb.checked);
        updatePreview();
      });
    });
    form.querySelectorAll('[name="time"], [name="subtestOther"]')
      .forEach(el => el.addEventListener('input', () => {
        const end = form.querySelector('#acEnd');
        if (end) end.value = DB.planEndFor(form.querySelector('[name="time"]').value);
        updatePreview();
      }));

    function currentSubtest() {
      return subSel.value === '__OTHER__' ? (otherInp.value || '').trim() : subSel.value;
    }
    function updatePreview() {
      const fd = new FormData(form);
      const mains = fd.getAll('mainClass');
      const tIds = fd.getAll('teacherIds');
      const days = fd.getAll('days');
      const st = DB.subtestByName(currentSubtest());
      const tutorNames = tIds.map(id => (DB.getUser(id) || {}).name).filter(Boolean);
      const studentCount = mains.reduce((n, k) =>
        n + DB.getStudentsByMainClass(k).filter(x => (x.status || 'Aktif') === 'Aktif').length, 0);
      const title = [mains.join(', '), st ? st.short : currentSubtest()]
        .filter(Boolean).join(' • ') || '(lengkapi data di atas)';
      document.getElementById('acPreview').innerHTML =
        `<strong>Nama kelas:</strong> ${UI.esc(title)}<br>
         <strong>Tutor:</strong> ${tutorNames.length ? UI.esc(tutorNames.join(', ')) : '(belum dipilih)'}<br>
         <strong>Jadwal:</strong> ${days.length ? UI.esc(days.join(', ')) : '(belum dipilih)'} ${UI.esc(fd.get('time') || '')}${fd.get('time') ? '–' + UI.esc(DB.planEndFor(fd.get('time'))) : ''}<br>
         <strong>Perkiraan mentee:</strong> ${studentCount} mentee dari ${mains.length} kelas utama`;
    }
    updatePreview();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const subtest = currentSubtest();
      if (!subtest) { UI.toast('Pilih subtest atau tulis namanya secara manual.', 'error'); return; }

      const teacherIds = fd.getAll('teacherIds');
      if (teacherIds.length === 0) { UI.toast('Pilih minimal satu tutor pengajar.', 'error'); return; }
      const mains = fd.getAll('mainClass');
      const days = fd.getAll('days');

      const st = DB.subtestByName(subtest);
      const title = [mains.join(', '), st ? st.short : subtest].filter(Boolean).join(' • ');

      const payload = {
        subtest,
        title,
        mainClasses: mains,
        teacherIds,
        category: (fd.get('category') || '').trim(),
        price: Number(fd.get('price') || 0),
        description: (fd.get('description') || '').trim(),
        password: (fd.get('password') || '').trim(),
        meetingLink: (fd.get('meetingLink') || '').trim(),
        active: fd.get('active') !== '0',
        newStudentPolicy: fd.get('newStudentPolicy') === 'fromJoin' ? 'fromJoin' : 'all',
        schedule: {
          days,
          time: fd.get('time') || '',
          endTime: DB.planEndFor(fd.get('time') || ''),
          startDate: fd.get('startDate') || UI.todayYMD(),
          sessions: Number(fd.get('sessions') || 16)
        }
      };
      const sc = payload.schedule;
      if (sc.time && DB.timeToMinutes(sc.time) + DB.PLAN_MINUTES > 24 * 60 - 1) {
        UI.toast('Jam mulai terlalu malam: pertemuan 90 menit harus selesai sebelum 23.59.', 'error'); return;
      }
      // Peringatan dini: jadwal rutin bertabrakan dengan kelas lain di kelas utama / tutor yang sama.
      const routineClash = payload.active ? DB.courseScheduleConflicts(payload, editing ? editing.id : null) : [];
      if (routineClash.length && !UI.confirmDialog('Jadwal rutin ini bertabrakan dengan:\n' + routineClash.slice(0, 8).map(x =>
        `• ${DB.courseTitle(x.course)} (${x.days.join(', ')} ${DB.courseScheduleLabel(x.course).split(' • ').pop()})` +
        (x.mainClasses.length ? ` — kelas utama ${x.mainClasses.join(', ')}` : '') +
        (x.tutors.length ? ` — tutor ${x.tutors.map(id => (DB.getUser(id) || {}).name).filter(Boolean).join(', ')}` : '')).join('\n') +
        '\n\nIsi otomatis War Jadwal akan melewati tanggal yang bentrok. Tetap simpan jadwal rutin ini?')) return;
      // Data ganda: kelas lain dengan judul sama atau subtest + kelas utama yang sama.
      const twins = global.Duplicates ? Duplicates.similarCourses(payload, editing ? editing.id : null) : [];
      if (twins.length && !UI.confirmDialog(`Kelas serupa sudah ada:\n${twins.slice(0, 5).map(c => '• ' + DB.courseTitle(c) + (DB.courseTutorsShort(c) ? ' — ' + DB.courseTutorsShort(c, 3) : '')).join('\n')}\n\nTetap simpan kelas ini?`)) return;

      if (editing) {
        const before = new Set(DB.getEnrollmentsByCourse(editing.id).map(e => e.studentId));
        DB.updateCourse(editing.id, payload);           // kelas utama baru didaftarkan, yang dihapus dilepas
        const after = new Set(DB.getEnrollmentsByCourse(editing.id).map(e => e.studentId));
        const joined = [...after].filter(x => !before.has(x)).length;
        const left = [...before].filter(x => !after.has(x)).length;
        UI.toast(`Kelas diperbarui.${joined ? ` ${joined} mentee baru terdaftar.` : ''}${left ? ` ${left} mentee dilepas.` : ''}`);
      } else {
        const created = DB.addCourse(payload);
        const n = DB.getEnrollmentsByCourse(created.id).length;
        UI.toast(`Kelas dibuat dengan ${n} mentee dari ${mains.length} kelas utama.`);
      }
      UI.modal.close();
      renderCourses(container);
    });
  }

  /**
   * Hapus tutor tanpa kehilangan konten: semua materi, modul, rekaman, tugas,
   * ujian, dan soal buatannya dialihkan ke tutor pengganti atau Admin.
   * Kelasnya tidak ikut terhapus; sesi mendatang pindah ke tutor pengganti.
   */
  function openDeleteTutorDialog(id, onDone) {
    const t = DB.getUser(id);
    if (!t) return;
    const sum = DB.ownedContentSummary(id);
    const heirs = DB.ownerCandidates().filter(x => x.id !== id);
    const line = (n, label) => n ? `<li><strong>${n}</strong> ${label}</li>` : '';
    UI.modal.open(`Hapus Tutor — ${t.name}`, `<form id="delTutorForm" class="form">
      <div class="alert alert-warning small">Akun <strong>${UI.esc(t.name)}</strong> akan dihapus. Konten buatannya <strong>tidak ikut terhapus</strong> — tetap tersedia untuk angkatan berikutnya dengan pembuat baru di bawah.</div>
      ${sum.total || sum.courses || sum.futurePlans ? `<ul class="small">${line(sum.materials, 'materi')}${line(sum.modules, 'modul')}${line(sum.recordings, 'rekaman')}${line(sum.assignments, 'tugas')}${line(sum.cbts, 'ujian/CBT')}${line(sum.questions, 'soal bank')}${line(sum.courses, 'kelas yang diajar')}${line(sum.futurePlans, 'sesi jadwal mendatang')}</ul>` : '<p class="muted small">Tutor ini belum memiliki konten atau kelas.</p>'}
      <div class="form-group"><label for="delHeir">Pembuat baru untuk seluruh kontennya</label>
        <select id="delHeir" name="heir">${heirs.map(h => `<option value="${UI.esc(h.id)}">${UI.esc(h.name)}${h.id === DB.ADMIN_OWNER ? ' (manajemen)' : ''}</option>`).join('')}</select>
        <div class="muted small">Bila memilih tutor, tutor tersebut juga menggantikan posisinya di kelas & jadwal mendatang. Bila memilih Admin, kelas tetap ada tanpa tutor sampai admin menambahkan tutor baru.</div></div>
      <label class="check-row"><input type="checkbox" id="delConfirm" /> Saya mengerti akun ini tidak dapat dipulihkan.</label>
      <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-secondary" id="delCancel">Batal</button>
        <button type="submit" class="btn btn-danger">Hapus & Alihkan Konten</button></div></form>`);
    document.getElementById('delCancel').addEventListener('click', () => UI.modal.close());
    document.getElementById('delTutorForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!document.getElementById('delConfirm').checked) { UI.toast('Centang konfirmasi terlebih dahulu.', 'error'); return; }
      const heir = document.getElementById('delHeir').value || DB.ADMIN_OWNER;
      DB.deleteUser(id, { reassignTo: heir });
      UI.modal.close();
      UI.toast(`Tutor dihapus. ${sum.total} konten dialihkan ke ${DB.contentOwnerName({ createdBy: heir })}.`);
      if (typeof onDone === 'function') onDone();
    });
  }

  /* ========== KELOLA MENTEE DI KELAS ==========
   * Otomatis: pilih kelas utama (semua mentee di dalamnya terdaftar) — mentee yang memilih
   * subtest kelas ini juga masuk otomatis. Manual: tambah mentee perorangan.
   */
  function openBulkEnrollModal(courseId, container) {
    const course = DB.getCourse(courseId);
    const mainClasses = DB.getMainClassesWithCounts();
    const enr = DB.getEnrollmentsByCourse(courseId);
    const enrolledIds = new Set(enr.map(e => e.studentId));
    const selMains = new Set(course.mainClasses || []);
    const people = (list) => list.map(e => DB.getUser(e.studentId)).filter(Boolean);
    // Perorangan = didaftarkan admin/tutor atau bergabung sendiri; otomatis lewat subtest pilihan (bukan kelas utama).
    const extraStudents = people(enr.filter(e => e.via === 'manual' || e.via === 'self' || (!e.via && !selMains.has((DB.getUser(e.studentId) || {}).kelas))));
    const bySubtest = people(enr.filter(e => e.via === 'main')).filter(u => !selMains.has(u.kelas));
    const addable = DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') !== 'Dikeluarkan' && !enrolledIds.has(u.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
    const staged = new Set();

    const body = `
      <div class="muted small mb-2">
        Pilih <strong>kelas utama</strong> yang mengisi kelas <strong>${UI.esc(DB.courseTitle(course))}</strong>.
        Semua mentee di kelas utama itu terdaftar otomatis. Mentee yang memilih subtest ${UI.esc((DB.subtestByName(course.subtest) || {}).short || course.subtest || '')}
        di data mentee juga masuk otomatis bila kelas utamanya belum punya kelas subtest ini.
      </div>
      <div class="tgt-grid">
        ${mainClasses.length === 0
          ? '<div class="muted small">Belum ada kelas utama. Tambahkan lewat menu Pengaturan.</div>'
          : mainClasses.map(mc => {
            const already = mc.studentIds.filter(id => enrolledIds.has(id)).length;
            return `<label class="tgt-box ${selMains.has(mc.name) ? 'is-on' : ''}">
              <input type="checkbox" name="mc" value="${UI.esc(mc.name)}" ${selMains.has(mc.name) ? 'checked' : ''} />
              <div>
                <div class="tgt-name">${UI.esc(mc.name)}</div>
                <div class="tgt-meta">${mc.active} mentee aktif${already ? ` • ${already} sudah terdaftar` : ''}</div>
              </div>
            </label>`;
          }).join('')}
      </div>
      ${bySubtest.length ? `<p class="muted small mt-2">Otomatis dari subtest pilihan: ${bySubtest.map(s => UI.esc(s.name)).join(', ')}.</p>` : ''}

      <div class="en-sec mt-2"><div class="en-sec-h"><strong>Tambah mentee perorangan</strong><span class="muted small">tetap terdaftar walau kelas utamanya tidak dicentang</span></div>
        <div class="en-add"><select id="beAddSel" aria-label="Pilih mentee"></select><button type="button" class="btn btn-sm btn-secondary" id="beAddBtn">+ Tambah</button></div>
        <div class="en-manual" id="beStaged"></div></div>

      ${extraStudents.length ? `
      <div class="alert alert-warning mt-2">
        <strong>${extraStudents.length} mentee terdaftar perorangan</strong>: ${extraStudents.map(s => UI.esc(s.name)).join(', ')}.
        Mereka tetap terdaftar kecuali Anda menghapusnya di bawah.
      </div>
      <label class="qe-check"><input type="checkbox" id="dropExtra" /> Hapus juga pendaftaran perorangan tersebut</label>` : ''}

      <div id="enrollPreview" class="alert alert-info mt-2"></div>
      <div class="flex-gap mt-2" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
        <button type="button" class="btn btn-primary" id="saveEnrollBtn">Simpan Perubahan</button>
      </div>`;

    UI.modal.open('Kelola Mentee di Kelas', body);
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());

    const boxes = [...document.querySelectorAll('[name="mc"]')];
    const preview = document.getElementById('enrollPreview');
    const addSel = document.getElementById('beAddSel');
    const stagedBox = document.getElementById('beStaged');
    const updatePreview = () => {
      const picked = boxes.filter(b => b.checked).map(b => b.value);
      const total = picked.reduce((n, k) =>
        n + DB.getStudentsByMainClass(k).filter(x => (x.status || 'Aktif') === 'Aktif').length, 0);
      preview.innerHTML = (picked.length
        ? `Kelas utama: <strong>${total} mentee</strong> dari ${picked.length} kelas utama (${UI.esc(picked.join(', '))}).`
        : 'Belum ada kelas utama dipilih — pendaftaran dari kelas utama akan dilepas.')
        + (staged.size ? ` Ditambah perorangan: <strong>${staged.size}</strong>.` : '');
    };
    const paintStaged = () => {
      addSel.innerHTML = '<option value="">Pilih mentee…</option>' + addable.filter(u => !staged.has(u.id))
        .map(u => `<option value="${UI.esc(u.id)}">${UI.esc(u.name)}${u.kelas ? ' • ' + UI.esc(u.kelas) : ''}</option>`).join('');
      stagedBox.innerHTML = staged.size ? [...staged].map(id => { const u = DB.getUser(id); return `<span class="en-chip is-man"><span>${UI.esc(u ? u.name : id)}</span>
          <button type="button" data-be-del="${UI.esc(id)}" aria-label="Batal tambah ${UI.esc(u ? u.name : id)}">×</button></span>`; }).join('')
        : '<span class="muted small">Belum ada.</span>';
      updatePreview();
    };
    document.getElementById('beAddBtn').addEventListener('click', () => { if (addSel.value) { staged.add(addSel.value); paintStaged(); } });
    stagedBox.addEventListener('click', (e) => { const b = e.target.closest('[data-be-del]'); if (b) { staged.delete(b.dataset.beDel); paintStaged(); } });
    boxes.forEach(b => b.addEventListener('change', () => {
      b.closest('.tgt-box').classList.toggle('is-on', b.checked);
      updatePreview();
    }));
    paintStaged();

    document.getElementById('saveEnrollBtn').addEventListener('click', () => {
      const picked = boxes.filter(b => b.checked).map(b => b.value);
      const res = DB.syncCourseMainClasses(courseId, picked);
      let dropped = 0, manual = 0;
      const dropExtra = document.getElementById('dropExtra');
      if (dropExtra && dropExtra.checked) {
        extraStudents.forEach(s => { DB.unenroll(courseId, s.id); dropped++; });
      }
      staged.forEach(id => { if (DB.enroll(courseId, id, 'manual')) manual++; });
      const total = DB.getEnrollmentsByCourse(courseId).length;
      UI.toast(`Tersimpan: ${total} mentee terdaftar${res && res.added ? ` (+${res.added} otomatis)` : ''}${manual ? `, +${manual} perorangan` : ''}${dropped ? `, ${dropped} perorangan dilepas` : ''}.`);
      UI.modal.close();
      renderCourses(container);
    });
  }

  /* ========== DETAIL KELAS (tampilan admin, sama seperti dashboard tutor) ==========
   * Memakai komponen tab milik GuruPanel agar admin melihat modul, materi,
   * tugas, CBT, presensi, dan siswa dengan tampilan yang identik.
   */
  function renderAdminCourseDetail(container, courseId, user) {
    const course = DB.getCourse(courseId);
    if (!course) { adminCourseId = null; return renderCourses(container); }
    const tutors = DB.courseTeachers(course);
    const enrollments = DB.getEnrollmentsByCourse(course.id);
    const plans = DB.getClassPlansByCourse(course.id);
    const st = DB.subtestByName(course.subtest);

    container.innerHTML = `
      <div class="flex-between mb-2" style="flex-wrap:wrap;gap:8px;">
        <button class="btn btn-secondary btn-sm" id="acBack">← Kembali ke Semua Kelas</button>
        <div class="flex-gap">
          <button class="btn btn-secondary btn-sm" id="acPw">🔒 Password Kelas</button>
          <button class="btn btn-secondary btn-sm" id="acStudents">👥 Kelola Mentee</button>
          <button class="btn btn-primary btn-sm" id="acEdit">Edit Kelas</button>
        </div>
      </div>

      <div class="card">
        <div class="flex-between mb-1" style="flex-wrap:wrap;gap:8px;">
          <div>
            <h3 class="mt-0">${st ? st.icon + ' ' : ''}${UI.esc(DB.courseTitle(course))}</h3>
            <div class="muted small">
              ${UI.esc(course.subtest || course.category || 'Umum')} •
              ${enrollments.length} mentee • ${tutors.length} tutor
            </div>
          </div>
          <span class="badge ${DB.hasCoursePassword(course.id) ? 'badge-warning' : 'badge-gray'}">
            ${DB.hasCoursePassword(course.id) ? '🔒 Password: ' + UI.esc(course.password) : '🔓 Terbuka'}
          </span>
        </div>
        <p>${UI.esc(course.description || '')}</p>
        <div class="table-wrap"><table class="table">
          <tbody>
            <tr><th style="width:170px;">Kelas Utama</th><td>${(course.mainClasses || []).length
              ? (course.mainClasses).map(k => `<span class="badge badge-info" style="margin:2px;">${UI.esc(k)} (${DB.getStudentsByMainClass(k).length} mentee)</span>`).join('')
              : '<span class="muted">Belum diisi</span>'}</td></tr>
            <tr><th>Tutor</th><td>${tutors.length
              ? tutors.map(t => `<span class="badge badge-success" style="margin:2px;">${UI.esc(t.name)}</span>`).join('')
              : '<span class="muted">Belum ada tutor</span>'}</td></tr>
            <tr><th>Jadwal</th><td>${UI.esc(DB.courseScheduleLabel(course))}${course.schedule && course.schedule.startDate ? ` • mulai ${UI.fmtYMD(course.schedule.startDate)}` : ''}${course.schedule && course.schedule.sessions ? ` • ${course.schedule.sessions} pertemuan` : ''}</td></tr>
            <tr><th>Tautan Kelas</th><td>${course.meetingLink
              ? `<a href="${UI.esc(course.meetingLink)}" target="_blank" rel="noopener noreferrer">${UI.esc(course.meetingLink)}</a>`
              : '<span class="muted">Belum diisi</span>'}</td></tr>
            <tr><th>Rencana Kelas</th><td>${plans.length} rencana • ${plans.filter(p => p.status === 'fixed').length} sudah fix</td></tr>
            <tr><th>Biaya / SPP</th><td>${UI.fmtRp(course.price || 0)}</td></tr>
          </tbody>
        </table></div>
      </div>

      ${Jadwal.courseScheduleCardHtml(course, user, { linkToJadwal: true })}

      <div class="tabs">
        <button class="tab-btn active" data-atab="materials">Materi (${DB.getMaterialsByCourse(course.id).length})</button>
        <button class="tab-btn" data-atab="modules">Modul (${DB.getModulesByCourse(course.id).length})</button>
        <button class="tab-btn" data-atab="recordings">Rekaman (${DB.getRecordingsByCourse(course.id).length})</button>
        <button class="tab-btn" data-atab="assignments">Tugas (${DB.getAssignmentsByCourse(course.id).length})</button>
        <button class="tab-btn" data-atab="cbts">CBT (${DB.getCbtsByCourse(course.id).length})</button>
        <button class="tab-btn" data-atab="syllabus">Rencana Materi (${DB.materialPlansForCourse(course.id).length})</button>
        <button class="tab-btn" data-atab="whiteboard">Whiteboard</button>
        <button class="tab-btn" data-atab="attendance">Presensi</button>
        <button class="tab-btn" data-atab="students">Mentee (${enrollments.length})</button>
      </div>
      <div id="tabContent"></div>
    `;

    document.getElementById('acBack').addEventListener('click', () => {
      adminCourseId = null;
      renderCourses(container);
    });
    document.getElementById('acEdit').addEventListener('click', () => openAdminCourseForm(container, course.id));
    document.getElementById('acPw').addEventListener('click', () =>
      Shared.openCoursePasswordForm(course.id, () => renderAdminCourseDetail(container, course.id, user)));
    document.getElementById('acStudents').addEventListener('click', () => openBulkEnrollModal(course.id, container));

    const showTab = (tab) => {
      GuruPanel.renderCourseTab(tab, course, user, document.getElementById('tabContent'));
      if (global.Effects) Effects.enhance(container);
      if (global.Responsive) Responsive.apply(container);
    };
    container.querySelectorAll('[data-atab]').forEach(btn => btn.addEventListener('click', () => {
      container.querySelectorAll('[data-atab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      showTab(btn.dataset.atab);
    }));
    const goJ = document.getElementById('csGoJadwal');
    if (goJ) goJ.addEventListener('click', () => Dashboard.navigate('jadwal-kelas'));
    showTab('materials');
  }

  /* ========== JADWAL KELAS (agenda + War Jadwal) ==========
   * Seluruh logika ada di js/jadwal.js agar dipakai bersama panel tutor.
   */
  function renderJadwalKelas(container, user) {
    Jadwal.renderJadwalPage(container, user || (global.Dashboard && Dashboard.currentUser) || { role: 'admin' });
  }

  /* ========== TAHUN AKADEMIK / BATCH ========== */
  function renderBatch(container) {
    const batches = DB.getBatches().sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    const today = UI.todayYMD();

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Tahun Akademik / Batch (${batches.length})</h3>
          <button class="btn btn-primary btn-sm" id="addBatchBtn">+ Tambah Batch</button>
        </div>
        ${batches.length === 0 ? emptyState('Belum ada tahun akademik. Buat yang pertama!') : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Nama Batch</th><th>Mulai</th><th>Berakhir</th><th>Mentee</th><th>Konten angkatan lama</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${batches.map(b => {
              const isExpired = b.endDate && b.endDate < today;
              const isActive = b.startDate <= today && (!b.endDate || b.endDate >= today);
              const students = DB.getUsers().filter(u => u.role === 'siswa' && u.batchId === b.id);
              const statusLabel = isExpired ? 'Selesai' : (isActive ? 'Aktif' : 'Akan Datang');
              const statusBadge = isExpired ? 'badge-gray' : (isActive ? 'badge-success' : 'badge-info');
              return `<tr>
                <td><strong>${UI.esc(b.name)}</strong>${b.description ? `<div class="muted small">${UI.esc(b.description)}</div>` : ''}</td>
                <td>${UI.fmtYMD(b.startDate)}</td>
                <td>${UI.fmtYMD(b.endDate)}</td>
                <td>${students.length}</td>
                <td>${DB.isStagedBatch(b)
                  ? `<span class="badge badge-warning">🚀 Rilis bertahap</span><div class="muted small">arsip: dibuat sebelum ${UI.fmtYMD(b.archiveBefore || b.startDate)}</div>`
                  : '<span class="badge badge-gray">Semua terlihat</span>'}</td>
                <td><span class="badge ${statusBadge}">${statusLabel}</span></td>
                <td class="actions">
                  <button class="btn btn-sm btn-secondary" data-edit-batch="${b.id}">Edit</button>
                  ${DB.isStagedBatch(b) && !isExpired ? `<button class="btn btn-sm btn-primary" data-release-batch="${b.id}">🚀 Kelola Rilis</button>` : ''}
                  ${isExpired ? `<button class="btn btn-sm btn-warning" data-graduate="${b.id}">Lulus → Alumni</button>` : ''}
                  <button class="btn btn-sm btn-danger" data-del-batch="${b.id}">Hapus</button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>`}
      </div>

      <div class="card">
        <div class="card-header"><h3>Assign Mentee ke Batch</h3></div>
        <p class="muted small">Pilih batch lalu assign mentee yang belum memiliki batch.</p>
        <div class="form-row" style="max-width:500px;">
          <div class="form-group"><label>Batch</label>
            <select id="assignBatch">
              <option value="">-- Pilih --</option>
              ${batches.filter(b => !(b.endDate && b.endDate < today)).map(b => `<option value="${b.id}">${UI.esc(b.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group" style="display:flex;align-items:flex-end;">
            <button class="btn btn-primary btn-sm" id="openAssignBtn">Kelola</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('addBatchBtn').addEventListener('click', () => openBatchForm(container));
    container.querySelectorAll('[data-edit-batch]').forEach(b => b.addEventListener('click', () => openBatchForm(container, b.dataset.editBatch)));
    container.querySelectorAll('[data-del-batch]').forEach(b => b.addEventListener('click', () => {
      if (!UI.confirmDialog('Hapus batch ini? Mentee di batch ini akan kehilangan assignment batch.')) return;
      // Remove batchId from students
      DB.getUsers().filter(u => u.batchId === b.dataset.delBatch).forEach(u => DB.updateUser(u.id, { batchId: null }));
      DB.deleteBatch(b.dataset.delBatch);
      UI.toast('Batch dihapus.');
      renderBatch(container);
    }));
    container.querySelectorAll('[data-release-batch]').forEach(b => b.addEventListener('click', () => {
      if (global.ContentCenter) ContentCenter.preset({ batchId: b.dataset.releaseBatch, status: 'archive' });
      Dashboard.navigate('pusat-konten');
    }));
    container.querySelectorAll('[data-graduate]').forEach(b => b.addEventListener('click', () => {
      const batchId = b.dataset.graduate;
      const batch = DB.getBatch(batchId);
      if (!UI.confirmDialog(`Luluskan semua mentee di batch "${batch.name}" ke Alumni?`)) return;
      const students = DB.getUsers().filter(u => u.role === 'siswa' && u.batchId === batchId);
      students.forEach(u => DB.updateUser(u.id, { status: 'Alumni', batchId: batchId }));
      UI.toast(`${students.length} mentee dipindahkan ke Alumni.`);
      renderBatch(container);
    }));

    document.getElementById('openAssignBtn').addEventListener('click', () => {
      const batchId = document.getElementById('assignBatch').value;
      if (!batchId) { UI.toast('Pilih batch dulu.', 'error'); return; }
      openBatchAssign(container, batchId);
    });
  }

  function openBatchForm(container, editId) {
    const editing = editId ? DB.getBatch(editId) : null;
    const body = `
      <form id="batchForm" class="form">
        <div class="form-group"><label>Nama Batch / Tahun Akademik</label>
          <input name="name" required value="${UI.esc(editing?.name || '')}" placeholder="mis. Batch 2025/2026" /></div>
        <div class="form-row">
          <div class="form-group"><label>Tanggal Mulai</label>
            <input name="startDate" type="date" required value="${editing?.startDate || UI.todayYMD()}" /></div>
          <div class="form-group"><label>Tanggal Berakhir</label>
            <input name="endDate" type="date" required value="${editing?.endDate || ''}" /></div>
        </div>
        <div class="form-group"><label>Deskripsi (opsional)</label>
          <textarea name="description" rows="2">${UI.esc(editing?.description || '')}</textarea></div>
        <fieldset class="batch-release">
          <legend>📦 Konten dari angkatan sebelumnya</legend>
          <label class="sec-opt"><input type="radio" name="releaseMode" value="staged" ${!editing || editing.releaseMode === 'staged' ? 'checked' : ''} />
            <div><div class="so-nm">🚀 Rilis bertahap (disarankan untuk angkatan baru)</div>
            <div class="so-ds">Materi, modul, rekaman, tugas, dan ujian lama <strong>disembunyikan</strong> dari mentee angkatan ini. Admin/tutor merilisnya satu per satu atau beberapa sekaligus, langsung atau terjadwal, lewat menu Pusat Konten.</div></div></label>
          <label class="sec-opt"><input type="radio" name="releaseMode" value="all" ${editing && editing.releaseMode !== 'staged' ? 'checked' : ''} />
            <div><div class="so-nm">👀 Tampilkan semua konten</div>
            <div class="so-ds">Mentee angkatan ini langsung melihat seluruh konten yang ada di kelasnya (perilaku lama).</div></div></label>
          <div class="form-group"><label for="bArchive">Konten dianggap arsip bila dibuat sebelum</label>
            <input id="bArchive" name="archiveBefore" type="date" value="${UI.esc(editing?.archiveBefore || editing?.startDate || UI.todayYMD())}" />
            <div class="muted small">Bawaan sama dengan tanggal mulai. Konten yang dibuat setelah tanggal ini langsung terlihat oleh angkatan ini.</div></div>
        </fieldset>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan</button>
        </div>
      </form>`;
    UI.modal.open(editing ? 'Edit Batch' : 'Tambah Tahun Akademik', body);
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
    const startEl = document.querySelector('#batchForm [name="startDate"]');
    const archEl = document.getElementById('bArchive');
    let archTouched = !!(editing && editing.archiveBefore && editing.archiveBefore !== editing.startDate);
    archEl.addEventListener('input', () => { archTouched = true; });
    startEl.addEventListener('change', () => { if (!archTouched) archEl.value = startEl.value; });
    document.getElementById('batchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        name: fd.get('name').trim(),
        startDate: fd.get('startDate'),
        endDate: fd.get('endDate'),
        description: fd.get('description').trim(),
        releaseMode: fd.get('releaseMode') === 'staged' ? 'staged' : 'all',
        archiveBefore: fd.get('archiveBefore') || fd.get('startDate')
      };
      if (payload.endDate && payload.endDate < payload.startDate) { UI.toast('Tanggal berakhir harus setelah tanggal mulai.', 'error'); return; }
      if (editing) DB.updateBatch(editing.id, payload);
      else DB.addBatch(payload);
      UI.toast('Batch disimpan.');
      UI.modal.close();
      renderBatch(container);
    });
  }

  function openBatchAssign(container, batchId) {
    const batch = DB.getBatch(batchId);
    const allStudents = DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') === 'Aktif');
    const inBatch = new Set(allStudents.filter(u => u.batchId === batchId).map(u => u.id));

    const body = `
      <div class="muted small mb-1">Centang mentee untuk batch <strong>${UI.esc(batch.name)}</strong></div>
      <div style="max-height:350px;overflow-y:auto;border:1px solid var(--gray-200);border-radius:6px;">
        ${allStudents.map(s => `
          <label style="display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--gray-100);cursor:pointer;">
            <input type="checkbox" name="sid" value="${s.id}" ${inBatch.has(s.id) ? 'checked' : ''} />
            <div style="flex:1;">
              <div style="font-size:13px;font-weight:500;">${UI.esc(s.name)}</div>
              <div class="muted small">${UI.esc(s.kelas || '-')}${s.batchId && s.batchId !== batchId ? ' • Batch lain' : ''}</div>
            </div>
          </label>`).join('')}
      </div>
      <div class="flex-gap mt-2" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
        <button type="button" class="btn btn-primary" id="saveBatchAssign">Simpan</button>
      </div>`;
    UI.modal.open('Assign Mentee ke Batch', body);
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
    document.getElementById('saveBatchAssign').addEventListener('click', () => {
      const checks = document.querySelectorAll('#modalBody input[name="sid"]');
      checks.forEach(ch => {
        const user = DB.getUser(ch.value);
        if (ch.checked && user.batchId !== batchId) {
          DB.updateUser(ch.value, { batchId });
        } else if (!ch.checked && user.batchId === batchId) {
          DB.updateUser(ch.value, { batchId: null });
        }
      });
      UI.toast('Assignment batch disimpan.');
      UI.modal.close();
      renderBatch(container);
    });
  }

  /* ========== ALUMNI ========== */
  function renderAlumni(container) {
    const alumni = DB.getUsers().filter(u => u.role === 'siswa' && u.status === 'Alumni');
    const batches = DB.getBatches();

    container.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Daftar Alumni (${alumni.length})</h3></div>
        ${alumni.length === 0 ? emptyState('Belum ada alumni. Mentee otomatis masuk alumni saat batch-nya selesai dan diluluskan.') : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Nama</th><th>Email</th><th>Batch</th><th>Universitas Tujuan</th><th>Jurusan</th><th>Aksi</th></tr></thead>
          <tbody>
            ${alumni.map(u => {
              const batch = batches.find(b => b.id === u.batchId);
              return `<tr>
                <td><strong>${UI.esc(u.name)}</strong></td>
                <td>${UI.esc(u.email || '-')}</td>
                <td>${UI.esc(batch ? batch.name : '-')}</td>
                <td>${UI.esc(u.targetUniv || '-')}</td>
                <td>${UI.esc(u.targetMajor || '-')}</td>
                <td><button class="btn btn-sm btn-secondary" data-reactivate="${u.id}">Aktifkan Kembali</button></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>`}
      </div>
    `;
    container.querySelectorAll('[data-reactivate]').forEach(b => b.addEventListener('click', () => {
      if (!UI.confirmDialog('Aktifkan kembali mentee ini? Status akan berubah ke Aktif.')) return;
      DB.updateUser(b.dataset.reactivate, { status: 'Aktif' });
      UI.toast('Mentee diaktifkan kembali.');
      renderAlumni(container);
    }));
  }

  /* ========== KATA MOTIVASI ==========
   * Kotak motivasi yang tampil di dashboard siswa, tutor, dan orang tua.
   * Kalimatnya berbeda per peran dan sepenuhnya dikelola dari sini.
   */
  const MOTIV_ROLES = [
    { key: 'siswa', label: '👨‍🎓 Mentee', hint: 'Tampil di Overview mentee' },
    { key: 'guru', label: '👨‍🏫 Tutor', hint: 'Tampil di Overview tutor' },
    { key: 'orangtua', label: '👨‍👩‍👦 Orang Tua', hint: 'Tampil di Overview orang tua' }
  ];
  let motivRole = 'siswa';

  function renderMotivasi(container) {
    const settings = DB.getSettings();
    const enabled = settings.motivationEnabled !== false;

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          ${UI.secHead('💡', 'Kata Motivasi Dashboard', 'Kotak semangat yang tampil di halaman Overview tiap peran')}
          <label class="switch">
            <input type="checkbox" id="mvEnabled" ${enabled ? 'checked' : ''} />
            <span>Aktifkan kotak motivasi</span>
          </label>
        </div>
        <p class="muted small">
          Setiap peran memiliki daftar kalimat sendiri (${DB.getMotivations().filter(m => m.builtin).length} kalimat bawaan + tambahan admin).
          Satu kalimat tampil per hari secara berurutan; setelah semua kalimat aktif tampil, putaran dimulai lagi dari awal.
          Menonaktifkan sakelar di atas menyembunyikan kotak ini dari semua dashboard.
        </p>
        ${!enabled ? '<div class="alert alert-info" style="margin-bottom:0;">Kotak motivasi sedang dimatikan — tidak tampil di dashboard mana pun.</div>' : ''}
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('👁️', 'Pratinjau', 'tampilan kotak seperti yang dilihat pengguna')}</div>
        <div id="mvPreview" class="mv-preview"></div>
      </div>

      <div class="subtabs">
        ${MOTIV_ROLES.map(r => `<button class="subtab-btn ${motivRole === r.key ? 'active' : ''}" data-mvrole="${r.key}">${r.label} (${DB.getMotivations(r.key).length})</button>`).join('')}
      </div>
      <div id="mvBox"></div>
    `;

    // Pratinjau ketiga peran sekaligus
    const prev = document.getElementById('mvPreview');
    prev.innerHTML = MOTIV_ROLES.map(r => Shared.motivationHtml(r.key) ||
      `<div class="empty"><div class="empty-icon">💤</div>Belum ada kutipan aktif untuk ${UI.esc(r.label.replace(/^\S+\s/, ''))}.</div>`).join('');

    document.getElementById('mvEnabled').addEventListener('change', (e) => {
      DB.setSetting('motivationEnabled', e.target.checked);
      UI.toast(e.target.checked ? 'Kotak motivasi diaktifkan.' : 'Kotak motivasi dimatikan.', 'info');
      renderMotivasi(container);
    });

    container.querySelectorAll('[data-mvrole]').forEach(b => b.addEventListener('click', () => {
      motivRole = b.dataset.mvrole;
      renderMotivasi(container);
    }));

    paintMotivList(container);
  }

  function paintMotivList(container) {
    const box = document.getElementById('mvBox');
    const role = motivRole;
    const meta = MOTIV_ROLES.find(r => r.key === role);
    const list = DB.getMotivations(role).sort((a, b) => a._order - b._order);
    const activeCount = list.filter(m => m.active !== false).length;
    const cyc = DB.motivationCycle(role);
    box.innerHTML = `
      <div class="card">
        <div class="card-header">
          ${UI.secHead('📝', `Kutipan untuk ${meta.label.replace(/^\S+\s/, '')}`, `${list.length} kalimat • ${activeCount} aktif • ${meta.hint}${cyc ? ` • hari ini ke-${cyc.pos + 1} dari ${cyc.total}, putaran ke-${cyc.round}` : ''}`)}
          <div class="flex-gap">
            <button class="btn btn-sm btn-secondary" id="mvBulk">⬆ Impor massal</button>
            <button class="btn btn-sm btn-primary" id="mvAdd">+ Tambah Kutipan</button>
          </div>
        </div>
        <div id="mvList"></div>
      </div>`;
    document.getElementById('mvAdd').addEventListener('click', () => openMotivForm(container, role, null));
    document.getElementById('mvBulk').addEventListener('click', () => openMotivBulk(container, role));
    DataSearch.mount({
      container: box.querySelector('#mvList'), items: list, stateKey: 'motiv-admin-' + role,
      placeholder: 'Cari kalimat atau penulis…', fields: m => [m.text, m.author],
      filters: [{ key: 'st', label: 'Semua status', get: m => (m.active === false ? 'off' : 'on'), options: [{ value: 'on', label: 'Aktif' }, { value: 'off', label: 'Nonaktif' }] },
        { key: 'src', label: 'Semua asal', get: m => (m.builtin ? 'b' : 'a'), options: [{ value: 'b', label: 'Bawaan' }, { value: 'a', label: 'Tambahan admin' }] }],
      pageSize: 20, empty: 'Belum ada kutipan untuk peran ini.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Kalimat</th><th>Penulis</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>${rows.map(m => `<tr>
            <td><strong>${ctx.highlight(m.text)}</strong></td>
            <td class="muted small">${ctx.highlight(m.author || '-')}</td>
            <td>${m.active === false ? '<span class="badge badge-gray">Nonaktif</span>' : '<span class="badge badge-success">Aktif</span>'}${m.builtin ? ' <span class="badge badge-gray">Bawaan</span>' : ''}${cyc && cyc.motivation.id === m.id ? ' <span class="badge badge-info">Hari ini</span>' : ''}</td>
            <td class="actions">
              <button class="btn btn-sm btn-secondary" data-mv-toggle="${UI.esc(m.id)}">${m.active === false ? 'Aktifkan' : 'Matikan'}</button>
              <button class="btn btn-sm btn-secondary" data-mv-edit="${UI.esc(m.id)}">Edit</button>
              ${m.builtin ? '' : `<button class="btn btn-sm btn-danger" data-mv-del="${UI.esc(m.id)}">Hapus</button>`}
            </td></tr>`).join('')}</tbody></table></div>`,
      onPaint: (res) => {
        res.querySelectorAll('[data-mv-edit]').forEach(b => b.addEventListener('click', () => openMotivForm(container, role, b.dataset.mvEdit)));
        res.querySelectorAll('[data-mv-toggle]').forEach(b => b.addEventListener('click', () => {
          const m = DB.getMotivations().find(x => x.id === b.dataset.mvToggle);
          if (!m) return;
          DB.updateMotivation(m.id, { active: m.active === false });
          UI.toast(m.active === false ? 'Kutipan diaktifkan.' : 'Kutipan dimatikan.');
          renderMotivasi(container);
        }));
        res.querySelectorAll('[data-mv-del]').forEach(b => b.addEventListener('click', () => {
          if (!UI.confirmDialog('Hapus kutipan ini?')) return;
          DB.deleteMotivation(b.dataset.mvDel);
          UI.toast('Kutipan dihapus.');
          renderMotivasi(container);
        }));
        if (global.Responsive) Responsive.apply(res);
      }
    });
  }

  function openMotivForm(container, role, editId) {
    const editing = editId ? DB.getMotivations().find(m => m.id === editId) : null;
    const body = `
      <form id="mvForm" class="form">
        <div class="form-group"><label>Untuk Peran</label>
          <select name="role">
            ${MOTIV_ROLES.map(r => `<option value="${r.key}" ${(editing ? editing.role : role) === r.key ? 'selected' : ''}>${UI.esc(r.label.replace(/^\S+\s/, ''))}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Kalimat Motivasi</label>
          <textarea name="text" rows="3" required maxlength="240"
            placeholder="mis. Satu soal hari ini adalah satu langkah menuju kampus impian.">${UI.esc(editing ? editing.text : '')}</textarea>
          <div class="muted small">Maksimal 240 karakter agar tetap rapi di layar ponsel.</div>
        </div>
        <div class="form-group"><label>Penulis / Sumber</label>
          <input name="author" value="${UI.esc(editing ? (editing.author || '') : 'Tim Rubela')}" placeholder="Tim Rubela" />
        </div>
        <div class="form-group">
          <label class="switch">
            <input type="checkbox" name="active" ${editing && editing.active === false ? '' : 'checked'} />
            <span>Aktif (ikut ditampilkan bergilir)</span>
          </label>
        </div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="mvCancel">Batal</button>
          <button type="submit" class="btn btn-primary">${editing ? 'Simpan Perubahan' : 'Tambah Kutipan'}</button>
        </div>
      </form>
    `;
    UI.modal.open(editing ? 'Edit Kata Motivasi' : 'Tambah Kata Motivasi', body);
    document.getElementById('mvCancel').addEventListener('click', () => UI.modal.close());
    document.getElementById('mvForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const payload = {
        role: f.get('role'),
        text: String(f.get('text') || '').trim(),
        author: String(f.get('author') || '').trim() || 'Tim Rubela',
        active: f.get('active') === 'on'
      };
      if (!payload.text) { UI.toast('Kalimat tidak boleh kosong.', 'error'); return; }
      if (editing) DB.updateMotivation(editing.id, payload);
      else DB.addMotivation(payload);
      UI.modal.close();
      UI.toast(editing ? 'Kutipan diperbarui.' : 'Kutipan ditambahkan.');
      motivRole = payload.role;
      renderMotivasi(container);
    });
  }

  /** Impor massal kata motivasi: Excel/CSV/Word/PDF/teks, dapat dirapikan dengan AI. */
  function openMotivBulk(container, role) {
    const ROLE_OF = (x) => { const n = String(x || '').toLowerCase(); return /tutor|guru|pengajar/.test(n) ? 'guru' : /orang ?tua|ortu|wali/.test(n) ? 'orangtua' : /mentee|siswa|murid|pelajar/.test(n) ? 'siswa' : ''; };
    const keyOf = (m) => (ROLE_OF(m.role) || m.role) + '|' + String(m.text || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const labels = { siswa: 'Mentee', guru: 'Tutor', orangtua: 'Orang Tua' };
    BulkImport.open({
      title: 'Impor Massal Kata Motivasi', subtitle: 'Excel, Word, PDF, atau teks — dapat dirapikan dengan AI', noun: 'kutipan', templateName: 'templat-kata-motivasi',
      fields: [
        { key: 'role', label: 'Peran', required: true, options: ['Mentee', 'Tutor', 'Orang Tua'], aliases: ['untuk', 'sasaran', 'role'] },
        { key: 'text', label: 'Kalimat', required: true, max: 240, wide: true, aliases: ['kutipan', 'motivasi', 'kata', 'quote'] },
        { key: 'author', label: 'Penulis', max: 80, aliases: ['sumber', 'tokoh', 'oleh'] }
      ],
      defaults: { role: labels[role] },
      template: [['Mentee', 'Satu soal hari ini adalah satu langkah lebih dekat ke kampus impian.', 'Tim Rubela'], ['Tutor', 'Kesabaran Anda hari ini adalah keberanian mentee besok.', 'Tim Rubela']],
      pastePlaceholder: 'Satu kalimat per baris. Opsional: Kalimat — Penulis',
      lineParser: (l) => { const t = l.replace(/^[-*•\d.)\s]+/, '').trim(); if (t.length < 5) return null; const m = t.match(/^(.*?)\s+[—–-]\s+([^—–-]{2,60})$/); return { role: labels[role], text: (m ? m[1] : t).replace(/^["“]|["”]$/g, ''), author: m ? m[2] : '' }; },
      aiSpec: '{"role": "Mentee | Tutor | Orang Tua (bila tidak disebut, pakai ' + labels[role] + ')", "text": "kalimat motivasi persis seperti di dokumen, maks. 240 karakter", "author": "penulis/tokoh bila disebut"}',
      validate: (r) => { const k = ROLE_OF(r.role); if (!k) return 'Peran tidak dikenal'; r.role = labels[k]; const t = String(r.text || '').trim(); if (t.length < 5) return 'Kalimat terlalu pendek'; if (t.length > 240) return 'Maks. 240 karakter'; return null; },
      dupKey: keyOf, existing: new Set(DB.getMotivations().map(keyOf)),
      save: (rows) => DB.addMotivationsBulk(rows.map(r => ({ role: ROLE_OF(r.role), text: r.text, author: r.author }))),
      onDone: (n) => { if (n) renderMotivasi(container); }
    });
  }

  /* ========== KEAMANAN LOGIN (bank soal verifikasi) ==========
   * Setelah username & password benar, pengguna pada peran terpilih harus
   * menjawab satu soal UTBK mudah. Admin dapat menambah soal, mematikan
   * fitur, memilih peran, dan mengatur jumlah kesempatan.
   */
  let sqFilterSubtest = '';
  let sqSearch = '';
  let sqShown = 20;                 // daftar bank verifikasi ditampilkan bertahap

  function renderKeamananLogin(container) {
    const settings = DB.getSettings();
    const enabled = settings.loginQuizEnabled !== false;
    const roles = Array.isArray(settings.loginQuizRoles) ? settings.loginQuizRoles : ['siswa'];
    const attempts = Number(settings.loginQuizAttempts) || 3;
    const all = DB.getSecurityQuestions();
    const active = all.filter(q => q.active !== false);
    const bySubtest = {};
    all.forEach(q => {
      const k = q.subtest || 'Lainnya';
      if (!bySubtest[k]) bySubtest[k] = { total: 0, active: 0 };
      bySubtest[k].total++;
      if (q.active !== false) bySubtest[k].active++;
    });
    const lqCfg = DB.loginQuizConfig();
    const pool = DB.loginQuizPool();
    const poolAll = DB.loginQuizPool({ sources: QCore.LOGIN_SOURCES, levels: ['mudah', 'sedang', 'sulit'] });
    const guardSt = Object.assign({ games: true, arena: true, assignments: true, maxViolations: 3, fullscreen: true, blockPaste: true }, settings.guardSettings || {});
    const roleOpts = [
      { key: 'siswa', label: 'Mentee' },
      { key: 'guru', label: 'Tutor' },
      { key: 'orangtua', label: 'Orang Tua' },
      { key: 'admin', label: 'Admin' }
    ];

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Soal Siap Pakai</div><div class="value">${pool.length}</div><div class="sub">${lqCfg.sources.length} sumber • bank verifikasi ${active.length} aktif</div></div>
        <div class="stat-card accent-${enabled ? 'success' : 'danger'}"><div class="label">Status Fitur</div><div class="value" style="font-size:20px;">${enabled ? 'Aktif' : 'Mati'}</div><div class="sub">${enabled ? roles.length + ' peran diverifikasi' : 'tidak ada verifikasi'}</div></div>
        <div class="stat-card accent-info"><div class="label">Kesempatan</div><div class="value">${attempts}</div><div class="sub">sebelum jeda 1 menit</div></div>
        <div class="stat-card accent-warning"><div class="label">Cakupan Subtest</div><div class="value">${Object.keys(bySubtest).length}</div><div class="sub">dari 7 subtest UTBK</div></div>
      </div>

      <div class="card">
        <div class="card-header">
          ${UI.secHead('🔐', 'Verifikasi Keamanan Login', 'satu soal acak dari bank soal LMS sebelum sesi dibuat')}
          <label class="switch">
            <input type="checkbox" id="sqEnabled" ${enabled ? 'checked' : ''} />
            <span>Aktifkan verifikasi</span>
          </label>
        </div>
        <p class="muted small">
          Ketika aktif, pengguna pada peran terpilih harus menjawab satu soal acak dari bank di bawah
          setelah kata sandinya benar. Jawaban salah berulang membuat proses masuk dijeda satu menit.
          Mematikan sakelar di atas melewati verifikasi untuk semua peran.
        </p>

        <div class="form-row">
          <div class="form-group">
            <label>Peran yang Wajib Diverifikasi</label>
            <div class="tgt-grid">
              ${roleOpts.map(r => `
                <label class="pick-item ${roles.includes(r.key) ? 'is-on' : ''}">
                  <input type="checkbox" name="sqRole" value="${r.key}" ${roles.includes(r.key) ? 'checked' : ''} />
                  <span>${UI.esc(r.label)}</span>
                </label>`).join('')}
            </div>
          </div>
          <div class="form-group">
            <label for="sqAttempts">Jumlah Kesempatan Menjawab</label>
            <input type="number" class="input lq-num" id="sqAttempts" min="1" max="10" value="${attempts}" />
            <div class="muted small">Setiap jawaban salah menampilkan soal baru. Bila habis, masuk dijeda 1 menit.</div>
          </div>
        </div>
        <div class="form-group">
          <label>Sumber Soal (diambil otomatis)</label>
          <div class="lq-src-grid">
            ${QCore.LOGIN_SOURCES.map(k => { const n = poolAll.filter(x => x.src === k).length; const nOk = pool.filter(x => x.src === k).length;
              return `<label class="pick-item lq-src ${lqCfg.sources.includes(k) ? 'is-on' : ''}"><input type="checkbox" name="sqSrc" value="${k}" ${lqCfg.sources.includes(k) ? 'checked' : ''} />
                <span><strong>${QCore.SOURCES[k].icon} ${UI.esc(QCore.SOURCES[k].label)}</strong><small>${nOk} soal layak${n !== nOk ? ` dari ${n} (tingkat lain disaring)` : ''}${{ bank: ' • termasuk soal tugas kelas, CBT, tantangan streak & EYD', hub: ' • hanya course gratis', group: ' • hanya kuis yang sudah ditutup' }[k] || ''}</small></span></label>`; }).join('')}
          </div>
          <div class="muted small">Hanya soal Pilihan Ganda / Benar–Salah yang singkat, tanpa gambar, tabel, atau teks bacaan. Pilihan jawaban diacak dan kunci tidak pernah ditampilkan di gerbang login.</div>
        </div>
        <div class="form-group">
          <label>Tingkat Kesulitan (selain bank verifikasi)</label>
          <div class="lq-levels">${['mudah', 'sedang', 'sulit'].map(lv => `<label class="check-row" style="margin:0;"><input type="checkbox" name="sqLvl" value="${lv}" ${lqCfg.levels.includes(lv) ? 'checked' : ''}/> ${lv.charAt(0).toUpperCase() + lv.slice(1)}</label>`).join('')}</div>
        </div>
        <div class="flex-gap lq-actions">
          <button class="btn btn-primary btn-sm" id="sqSaveCfg">Simpan Pengaturan</button>
          <button class="btn btn-secondary btn-sm" id="sqTry">▶ Uji Coba Gerbang</button>
          <span class="muted small">${pool.length} soal siap dipakai gerbang login.</span>
        </div>
        ${pool.length === 0 ? '<div class="alert alert-error mt-2" style="margin-bottom:0;">Belum ada soal layak dari sumber terpilih — verifikasi otomatis dilewati agar pengguna tidak terkunci.</div>' : ''}
      </div>

      <div class="card" id="guardCard">
        <div class="card-header">${UI.secHead('🛡', 'Mode Aman (anti-curang)', 'keamanan setara ujian CBT di luar CBT')}</div>
        <p class="muted small" style="margin-top:0;">Saat aktif, mentee mengerjakan dalam layar penuh. Pindah tab/aplikasi, keluar layar penuh, menyalin soal, klik kanan, Print Screen, dan pintasan alat pengembang dicatat sebagai pelanggaran.
          Bila batasnya tercapai: ronde game dihentikan tanpa skor (battle dihitung kalah), sesi streak tidak dicatat, dan tutor tugas menerima laporan. Di ponsel yang tidak mendukung layar penuh, pengawasan pindah aplikasi tetap berjalan.</p>
        <div class="lq-src-grid">
          ${[['games', '🎮 Game Battle', 'semua ronde mentee (sendiri, battle, lawan bot)'], ['arena', '🔥 Tantangan streak & Arena', 'tantangan harian, latihan, adaptif, Reading Text, kosakata, EYD'], ['assignments', '📝 Tugas kelas', 'pilihan ganda maupun uraian']].map(([k, l, d]) =>
            `<label class="pick-item lq-src ${guardSt[k] !== false ? 'is-on' : ''}"><input type="checkbox" name="gdArea" value="${k}" ${guardSt[k] !== false ? 'checked' : ''}/><span><strong>${l}</strong><small>${d}</small></span></label>`).join('')}
        </div>
        <div class="form-row mt-1">
          <div class="form-group"><label for="gdMax">Batas pelanggaran</label><input type="number" class="input lq-num" id="gdMax" min="1" max="20" value="${Number(guardSt.maxViolations) || 3}" /></div>
          <div class="form-group" style="align-self:flex-end;"><label class="check-row"><input type="checkbox" id="gdFs" ${guardSt.fullscreen !== false ? 'checked' : ''}/> Wajib layar penuh</label>
            <label class="check-row"><input type="checkbox" id="gdPaste" ${guardSt.blockPaste !== false ? 'checked' : ''}/> Tugas: blokir tempel teks dari luar</label></div>
        </div>
        <button class="btn btn-primary btn-sm mt-1" id="gdSave">Simpan Mode Aman</button>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('🧩', 'Sebaran per Subtest', 'pastikan setiap subtest punya cukup soal')}</div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Subtest</th><th>Total</th><th>Aktif</th><th>Porsi</th></tr></thead>
          <tbody>${Object.entries(bySubtest).sort((a, b) => b[1].total - a[1].total).map(([k, v]) => `<tr>
            <td><strong>${UI.esc(k)}</strong></td>
            <td>${v.total}</td>
            <td>${v.active}</td>
            <td>${UI.progressHtml(all.length ? Math.round(v.total / all.length * 100) : 0, '', 'auto')}</td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>

      <div class="card">
        <div class="card-header">
          ${UI.secHead('📚', `Bank Soal Verifikasi (${all.length})`, 'soal singkat agar proses masuk tetap cepat')}
          <div class="flex-gap">
            <button class="btn btn-sm btn-secondary" id="sqBulk">⚡ Tambah Banyak</button>
            <button class="btn btn-sm btn-primary" id="sqAdd">+ Tambah Soal</button>
          </div>
        </div>
        <div class="rk-filters">
          <input type="search" id="sqSearch" class="input" placeholder="Cari teks soal…" value="${UI.esc(sqSearch)}" />
          <select id="sqSubtest" class="input">
            <option value="">Semua subtest</option>
            ${Object.keys(bySubtest).map(k => `<option value="${UI.esc(k)}" ${sqFilterSubtest === k ? 'selected' : ''}>${UI.esc(k)}</option>`).join('')}
          </select>
        </div>
        <div id="sqList"></div>
      </div>
    `;

    document.getElementById('sqEnabled').addEventListener('change', (e) => {
      DB.setSetting('loginQuizEnabled', e.target.checked);
      UI.toast(e.target.checked ? 'Verifikasi login diaktifkan.' : 'Verifikasi login dimatikan.', 'info');
      renderKeamananLogin(container);
    });

    container.querySelectorAll('[name="sqRole"], [name="sqSrc"], [name="gdArea"]').forEach(cb => cb.addEventListener('change', () => {
      cb.closest('.pick-item').classList.toggle('is-on', cb.checked);
    }));

    document.getElementById('sqSaveCfg').addEventListener('click', () => {
      const picked = [...container.querySelectorAll('[name="sqRole"]:checked')].map(c => c.value);
      const n = Math.max(1, Math.min(10, Number(document.getElementById('sqAttempts').value) || 3));
      const srcs = [...container.querySelectorAll('[name="sqSrc"]:checked')].map(c => c.value);
      const lvls = [...container.querySelectorAll('[name="sqLvl"]:checked')].map(c => c.value);
      if (!srcs.length) { UI.toast('Pilih minimal satu sumber soal.', 'error'); return; }
      if (!lvls.length) { UI.toast('Pilih minimal satu tingkat kesulitan.', 'error'); return; }
      DB.setSetting('loginQuizRoles', picked);
      DB.setSetting('loginQuizAttempts', n);
      DB.setSetting('loginQuizSources', srcs);
      DB.setSetting('loginQuizLevels', lvls);
      UI.toast(picked.length ? `Pengaturan disimpan untuk ${picked.length} peran.` : 'Disimpan — tidak ada peran yang diverifikasi.', 'success');
      renderKeamananLogin(container);
    });

    document.getElementById('sqTry').addEventListener('click', () => {
      if (!window.LoginQuiz) { UI.toast('Modul verifikasi tidak tersedia di halaman ini.', 'error'); return; }
      if (!DB.loginQuizPool().length) { UI.toast('Belum ada soal layak dari sumber terpilih.', 'error'); return; }
      const me = (global.Dashboard && Dashboard.currentUser) || { name: 'Admin', username: '__preview__', role: 'admin' };
      LoginQuiz.open({ name: me.name, username: '__preview__', role: me.role },
        () => UI.toast('Jawaban benar — pengguna akan diteruskan ke dashboard.', 'success'),
        (msg) => UI.toast('Uji coba selesai: ' + msg, 'info'));
    });

    const reFilter = () => {
      sqSearch = document.getElementById('sqSearch').value;
      sqFilterSubtest = document.getElementById('sqSubtest').value;
      sqShown = 20;
      paintSqList(container);
    };
    document.getElementById('sqSearch').addEventListener('input', reFilter);
    document.getElementById('sqSubtest').addEventListener('change', reFilter);
    document.getElementById('sqAdd').addEventListener('click', () => openSecQForm(container, null));
    document.getElementById('gdSave').addEventListener('click', () => {
      const areas = new Set([...container.querySelectorAll('[name="gdArea"]:checked')].map(c => c.value));
      DB.setSetting('guardSettings', {
        games: areas.has('games'), arena: areas.has('arena'), assignments: areas.has('assignments'),
        maxViolations: Math.max(1, Math.min(20, Math.round(Number(document.getElementById('gdMax').value) || 3))),
        fullscreen: document.getElementById('gdFs').checked, blockPaste: document.getElementById('gdPaste').checked
      });
      UI.toast('Mode Aman disimpan.', 'success');
      renderKeamananLogin(container);
    });
    document.getElementById('sqBulk').addEventListener('click', () => openSecQBulk(container));

    paintSqList(container);
  }

  function paintSqList(container) {
    const box = document.getElementById('sqList');
    const q = sqSearch.trim().toLowerCase();
    const rows = DB.getSecurityQuestions().filter(x => {
      if (sqFilterSubtest && (x.subtest || 'Lainnya') !== sqFilterSubtest) return false;
      if (!q) return true;
      return String(x.text || '').toLowerCase().includes(q) ||
        (x.options || []).some(o => String(o).toLowerCase().includes(q));
    });

    box.innerHTML = rows.length === 0 ? emptyState('Tidak ada soal yang cocok.') : `
      <p class="muted small">Menampilkan ${Math.min(sqShown, rows.length)} dari ${rows.length} soal.</p>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Soal</th><th>Subtest</th><th>Pilihan</th><th>Kunci</th><th>Sumber</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${rows.slice(0, sqShown).map(x => `<tr>
          <td><strong>${UI.esc(x.text)}</strong></td>
          <td>${UI.esc(x.subtest || '-')}</td>
          <td class="muted small">${(x.options || []).map((o, i) => `${String.fromCharCode(65 + i)}. ${UI.esc(o)}`).join('<br>')}</td>
          <td><span class="badge badge-success">${String.fromCharCode(65 + Number(x.correctIndex || 0))}</span></td>
          <td class="muted small">${x.source === 'admin' ? 'Admin' : 'Bawaan'}</td>
          <td>${x.active === false ? '<span class="badge badge-gray">Nonaktif</span>' : '<span class="badge badge-success">Aktif</span>'}</td>
          <td class="actions">
            <button class="btn btn-sm btn-secondary" data-sq-toggle="${x.id}">${x.active === false ? 'Aktifkan' : 'Matikan'}</button>
            <button class="btn btn-sm btn-secondary" data-sq-edit="${x.id}">Edit</button>
            <button class="btn btn-sm btn-danger" data-sq-del="${x.id}">Hapus</button>
          </td>
        </tr>`).join('')}</tbody>
      </table></div>
      ${rows.length > sqShown ? `<div class="flex-gap mt-1" style="justify-content:center;"><button type="button" class="btn btn-sm btn-secondary" data-sq-more>Tampilkan ${Math.min(20, rows.length - sqShown)} soal lagi</button></div>` : ''}`;
    const more = box.querySelector('[data-sq-more]');
    if (more) more.addEventListener('click', () => { sqShown += 20; paintSqList(container); });

    box.querySelectorAll('[data-sq-edit]').forEach(b => b.addEventListener('click', () =>
      openSecQForm(container, b.dataset.sqEdit)));
    box.querySelectorAll('[data-sq-toggle]').forEach(b => b.addEventListener('click', () => {
      const x = DB.getSecurityQuestions().find(y => y.id === b.dataset.sqToggle);
      if (!x) return;
      DB.updateSecurityQuestion(x.id, { active: x.active === false });
      UI.toast(x.active === false ? 'Soal diaktifkan.' : 'Soal dimatikan.');
      renderKeamananLogin(container);
    }));
    box.querySelectorAll('[data-sq-del]').forEach(b => b.addEventListener('click', () => {
      if (!UI.confirmDialog('Hapus soal verifikasi ini?')) return;
      DB.deleteSecurityQuestion(b.dataset.sqDel);
      UI.toast('Soal dihapus.');
      renderKeamananLogin(container);
    }));

    if (global.Responsive) Responsive.apply(box);
  }

  function openSecQForm(container, editId) {
    const editing = editId ? DB.getSecurityQuestions().find(x => x.id === editId) : null;
    const opts = editing ? (editing.options || []).slice() : ['', '', '', ''];
    while (opts.length < 4) opts.push('');
    const key = editing ? Number(editing.correctIndex || 0) : 0;
    const subtests = DB.SUBTESTS.map(s => s.name);

    const body = `
      <form id="sqForm" class="form">
        <div class="form-row">
          <div class="form-group"><label>Subtest</label>
            <select name="subtest">
              ${subtests.map(s => `<option value="${UI.esc(s)}" ${editing && editing.subtest === s ? 'selected' : ''}>${UI.esc(s)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Tingkat Kesulitan</label>
            <select name="difficulty">
              ${['mudah', 'sedang'].map(d => `<option value="${d}" ${editing && editing.difficulty === d ? 'selected' : ''}>${d === 'mudah' ? 'Mudah' : 'Sedang'}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group"><label>Pertanyaan</label>
          <textarea name="text" rows="2" required maxlength="300"
            placeholder="mis. Hasil dari 15% × 200 adalah …">${UI.esc(editing ? editing.text : '')}</textarea>
          <div class="muted small">Gunakan soal singkat agar proses masuk tidak melambat. Dukungan LaTeX: tulis di antara tanda $ … $.</div>
        </div>
        <div class="form-group"><label>Pilihan Jawaban — klik bulatan untuk menandai kunci</label>
          <div class="qe-list">
            ${opts.map((o, i) => `
              <div class="qe-row">
                <label class="qe-key" title="Tandai sebagai jawaban benar">
                  <input type="radio" name="correctIndex" value="${i}" ${key === i ? 'checked' : ''} />
                  <span>${String.fromCharCode(65 + i)}</span>
                </label>
                <input name="opt${i}" value="${UI.esc(o)}" placeholder="Pilihan ${String.fromCharCode(65 + i)}" ${i < 2 ? 'required' : ''} />
              </div>`).join('')}
          </div>
        </div>
        <div class="form-group">
          <label class="switch">
            <input type="checkbox" name="active" ${editing && editing.active === false ? '' : 'checked'} />
            <span>Aktif (ikut diundi saat login)</span>
          </label>
        </div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="sqCancel">Batal</button>
          <button type="submit" class="btn btn-primary">${editing ? 'Simpan Perubahan' : 'Tambah Soal'}</button>
        </div>
      </form>
    `;
    UI.modal.open(editing ? 'Edit Soal Verifikasi' : 'Tambah Soal Verifikasi', body);
    document.getElementById('sqCancel').addEventListener('click', () => UI.modal.close());
    document.getElementById('sqForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const options = [0, 1, 2, 3].map(i => String(f.get('opt' + i) || '').trim()).filter(Boolean);
      const correctIndex = Number(f.get('correctIndex'));
      if (options.length < 2) { UI.toast('Minimal dua pilihan jawaban harus diisi.', 'error'); return; }
      if (correctIndex >= options.length) { UI.toast('Kunci jawaban menunjuk pilihan yang kosong.', 'error'); return; }
      const payload = {
        subtest: f.get('subtest'),
        difficulty: f.get('difficulty'),
        text: String(f.get('text') || '').trim(),
        options, correctIndex,
        active: f.get('active') === 'on',
        source: 'admin'
      };
      if (!payload.text) { UI.toast('Pertanyaan tidak boleh kosong.', 'error'); return; }
      if (editing) DB.updateSecurityQuestion(editing.id, payload);
      else DB.addSecurityQuestion(payload);
      UI.modal.close();
      UI.toast(editing ? 'Soal diperbarui.' : 'Soal ditambahkan.');
      renderKeamananLogin(container);
    });
  }

  function openSecQBulk(container) {
    const subtests = DB.SUBTESTS.map(s => s.name);
    const body = `
      <form id="sqBulkForm" class="form">
        <div class="form-group"><label>Subtest</label>
          <select name="subtest">${subtests.map(s => `<option value="${UI.esc(s)}">${UI.esc(s)}</option>`).join('')}</select>
        </div>
        <div class="form-group"><label>Daftar Soal — satu soal per baris</label>
          <textarea name="lines" rows="9" required placeholder="Pertanyaan | pilihan A | pilihan B | pilihan C | pilihan D | nomor kunci (1-4)&#10;Hasil 15% dari 200 | 20 | 30 | 35 | 40 | 2"></textarea>
          <div class="muted small">
            Format tiap baris: <code>pertanyaan | A | B | C | D | nomor kunci</code>.
            Pemisahnya tanda <code>|</code>. Nomor kunci 1 berarti pilihan A. Minimal dua pilihan.
          </div>
        </div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="sqBulkCancel">Batal</button>
          <button type="submit" class="btn btn-primary">Tambahkan Semua</button>
        </div>
      </form>
    `;
    UI.modal.open('Tambah Banyak Soal Verifikasi', body);
    document.getElementById('sqBulkCancel').addEventListener('click', () => UI.modal.close());
    document.getElementById('sqBulkForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const subtest = f.get('subtest');
      let added = 0;
      const errors = [];
      String(f.get('lines') || '').split('\n').forEach((line, idx) => {
        const raw = line.trim();
        if (!raw) return;
        const parts = raw.split('|').map(p => p.trim());
        const text = parts.shift();
        const keyRaw = parts.pop();
        const keyNum = Number(keyRaw);
        const options = parts.filter(Boolean);
        if (!text || options.length < 2 || !keyNum || keyNum < 1 || keyNum > options.length) {
          errors.push(`Baris ${idx + 1}`);
          return;
        }
        DB.addSecurityQuestion({
          subtest, difficulty: 'mudah', text: text.slice(0, 300),
          options, correctIndex: keyNum - 1, active: true, source: 'admin'
        });
        added++;
      });
      UI.modal.close();
      if (added) {
        UI.toast(`${added} soal ditambahkan${errors.length ? `, ${errors.length} baris dilewati (${errors.slice(0, 3).join(', ')})` : ''}.`, 'success');
      } else {
        UI.toast(errors.length ? `Format tidak dikenali pada ${errors.length} baris. Periksa contoh format.` : 'Tidak ada soal untuk ditambahkan.', 'error');
      }
      renderKeamananLogin(container);
    });
  }

  /* ===== Batas ketidakhadiran per status pendidikan (bagian form Kebijakan Kehadiran) ===== */
  function absencePolicyFields() {
    const pol = DB.absencePolicy();
    const count = (key) => DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') !== 'Dikeluarkan' && (key === '_unset' ? !DB.eduStatusMeta(u.eduStatus) : u.eduStatus === key)).length;
    const row = (key, label, limit, desc) => `<div class="abs-row">
        <span class="abs-name">${UI.esc(label)}<small>${desc ? UI.esc(desc) + ' • ' : ''}${count(key)} mentee</small></span>
        <label class="abs-on"><input type="checkbox" data-abs-on="${key}" ${limit != null ? 'checked' : ''} /> Dibatasi</label>
        <label class="abs-max">maks.
          <input type="number" min="0" max="999" step="1" data-abs-max="${key}" value="${limit != null ? limit : 3}" ${limit != null ? '' : 'disabled'} aria-label="Batas ketidakhadiran ${UI.esc(label)}" />
          kali</label>
      </div>`;
    return `<fieldset class="abs-policy">
        <legend>Batas ketidakhadiran per status pendidikan</legend>
        <p class="muted small">Matikan "Dibatasi" agar status itu tanpa batas & tanpa sanksi. Mentee yang melewati batas ditandai otomatis di Presensi → Batas & Sanksi, di AI Analytics, dan di halaman kehadirannya. Status pendidikan dipilih pada data mentee.</p>
        <div class="abs-grid">
          ${DB.EDU_STATUSES.map(s => row(s.key, s.label, pol.limits[s.key], s.desc)).join('')}
          ${row('_unset', 'Status belum diisi', pol.unsetLimit, '')}
        </div>
        <div class="form-row">
          <div class="form-group"><label for="absPeriod">Periode hitung</label>
            <select id="absPeriod">
              <option value="month" ${pol.period === 'month' ? 'selected' : ''}>Per bulan kalender (mulai dari nol tiap bulan)</option>
              <option value="program" ${pol.period === 'program' ? 'selected' : ''}>Sepanjang program</option>
            </select></div>
          <div class="form-group"><span class="abs-label">Yang dihitung</span>
            <div class="muted small" style="padding-top:8px;">Semua ketidakhadiran: <strong>alfa, izin, dan sakit</strong> dijumlahkan menjadi satu angka.</div></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label for="absFine">Denda (Rp)</label>
            <input type="number" id="absFine" min="0" max="100000000" step="1000" value="${pol.fineAmount}" />
            <div class="muted small">0 = hanya deteksi, tanpa tagihan denda.</div></div>
          <div class="form-group"><label for="absFineMode">Cara hitung denda</label>
            <select id="absFineMode">
              <option value="per" ${pol.fineMode === 'per' ? 'selected' : ''}>Per ketidakhadiran di atas batas</option>
              <option value="flat" ${pol.fineMode === 'flat' ? 'selected' : ''}>Sekali per periode</option>
            </select></div>
        </div>
      </fieldset>`;
  }
  function bindAbsencePolicy(form) {
    form.querySelectorAll('[data-abs-on]').forEach(cb => cb.addEventListener('change', () => {
      const inp = form.querySelector(`[data-abs-max="${cb.dataset.absOn}"]`);
      if (inp) inp.disabled = !cb.checked;
    }));
  }
  function readAbsencePolicy(form) {
    const lim = (key) => {
      const on = form.querySelector(`[data-abs-on="${key}"]`);
      if (!on || !on.checked) return { v: null };
      const n = Number(form.querySelector(`[data-abs-max="${key}"]`).value);
      return Number.isInteger(n) && n >= 0 && n <= 999 ? { v: n } : { error: 'Batas ketidakhadiran harus bilangan bulat 0–999.' };
    };
    const limits = {};
    for (const s of DB.EDU_STATUSES) {
      const r = lim(s.key);
      if (r.error) return r;
      limits[s.key] = r.v;
    }
    const unset = lim('_unset');
    if (unset.error) return unset;
    const fine = Number(form.querySelector('#absFine').value || 0);
    if (!Number.isFinite(fine) || fine < 0 || fine > 100000000) return { error: 'Denda harus 0–100.000.000.' };
    return { policy: {
      period: form.querySelector('#absPeriod').value === 'program' ? 'program' : 'month',
      limits, unsetLimit: unset.v,
      fineAmount: Math.round(fine), fineMode: form.querySelector('#absFineMode').value === 'flat' ? 'flat' : 'per'
    } };
  }

  function renderSettings(container) {
    const classOpts = DB.getClassOptions();
    container.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Daftar Nama Kelas</h3></div>
        <p class="muted small">Kelas yang tersedia di dropdown formulir mentee. Klik + untuk menambah, x untuk menghapus.</p>
        <div id="classOptList" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          ${classOpts.map((c, i) => `<span class="badge badge-info" style="padding:6px 10px;font-size:13px;">${UI.esc(c)} <button type="button" data-rm-class="${i}" style="border:none;background:none;cursor:pointer;font-weight:700;color:var(--danger);margin-left:4px;">&times;</button></span>`).join('')}
        </div>
        <div class="flex-gap">
          <input id="newClassName" placeholder="Nama kelas baru..." style="padding:8px 12px;border:1px solid var(--gray-300);border-radius:6px;font-size:13px;" />
          <button class="btn btn-sm btn-primary" id="addClassBtn">+ Tambah</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          ${UI.secHead('🎨', 'Identitas & Logo Rubela', 'tampil di halaman masuk dan sidebar semua panel')}
        </div>
        <div class="brand-setting">
          <div class="bs-preview">
            <div class="bs-logo" id="brandPreview">${(() => {
              const st = DB.getSettings();
              return st.appLogo
                ? `<img src="${UI.esc(st.appLogo)}" alt="Logo" />`
                : UI.esc((st.appName || 'R').trim().charAt(0).toUpperCase());
            })()}</div>
            <div>
              <strong id="brandNamePrev">${UI.esc(DB.getSettings().appName || 'LMS Rubela')}</strong>
              <div class="muted small" id="brandTagPrev">${UI.esc(DB.getSettings().appTagline || '')}</div>
            </div>
          </div>
          <div class="bs-fields">
            <div class="form-row">
              <div class="form-group"><label for="appName">Nama Aplikasi</label>
                <input id="appName" value="${UI.esc(DB.getSettings().appName || 'LMS Rubela')}" /></div>
              <div class="form-group"><label for="appTagline">Tagline</label>
                <input id="appTagline" value="${UI.esc(DB.getSettings().appTagline || '')}" /></div>
            </div>
            <div class="form-group">
              <label for="appLogoFile">Unggah Logo (PNG/JPG/SVG)</label>
              <input type="file" id="appLogoFile" accept="image/*" />
              <div class="muted small">Gambar otomatis diperkecil agar hemat penyimpanan. Disarankan bentuk persegi.</div>
            </div>
            <div class="flex-gap">
              <button class="btn btn-primary btn-sm" id="saveBrandBtn">Simpan Identitas</button>
              <button class="btn btn-secondary btn-sm" id="removeLogoBtn" ${DB.getSettings().appLogo ? '' : 'disabled'}>Hapus Logo</button>
            </div>
          </div>
        </div>
      </div>

      ${(() => { const st = DB.getSettings(); return `
      <div class="card">
        <div class="card-header">${UI.secHead('🖍️', 'Ekspor Whiteboard: Watermark & Halaman', 'otomatis tercetak di setiap PNG/PDF whiteboard semua panel')}</div>
        <div class="wm-setting">
          <div class="wm-preview"><canvas id="wmPreview" width="480" height="270" aria-label="Pratinjau watermark"></canvas>
            <div class="muted small">Pratinjau (ukuran kecil). Tersimpan setelah menekan "Simpan Watermark".</div></div>
          <form id="wmForm" class="form wm-fields">
            <label class="check-row"><input type="checkbox" id="wmOn" ${st.wbWatermarkEnabled !== false ? 'checked' : ''} /> Tambahkan watermark saat whiteboard dicetak/diunduh</label>
            <div class="form-group"><label for="wmText">Teks watermark</label>
              <input id="wmText" maxlength="80" value="${UI.esc(st.wbWatermarkText == null ? 'Aset RUBELA Indonesia' : st.wbWatermarkText)}" placeholder="Aset RUBELA Indonesia" /></div>
            <div class="form-group"><label for="wmLogoFile">Logo watermark (PNG transparan disarankan)</label>
              <div class="flex-gap" style="align-items:center;flex-wrap:wrap;">
                <span class="wm-logo" id="wmLogoPrev">${st.wbWatermarkLogo ? `<img src="${UI.esc(st.wbWatermarkLogo)}" alt="Logo watermark" />` : (st.appLogo ? '<span class="muted small">memakai logo aplikasi</span>' : '<span class="muted small">belum ada logo</span>')}</span>
                <input type="file" id="wmLogoFile" accept="image/png,image/webp,image/svg+xml,image/jpeg" />
                <button type="button" class="btn btn-sm btn-secondary" id="wmLogoRemove" ${st.wbWatermarkLogo ? '' : 'disabled'}>Hapus logo</button>
              </div>
              <div class="muted small">Bila kosong, logo di "Identitas & Logo" dipakai. Transparansi PNG dipertahankan.</div></div>
            <div class="form-row">
              <div class="form-group"><label for="wmStyle">Tata letak</label>
                <select id="wmStyle">
                  <option value="tile" ${st.wbWatermarkStyle !== 'center' && st.wbWatermarkStyle !== 'corner' ? 'selected' : ''}>Berulang miring (paling aman)</option>
                  <option value="center" ${st.wbWatermarkStyle === 'center' ? 'selected' : ''}>Besar di tengah</option>
                  <option value="corner" ${st.wbWatermarkStyle === 'corner' ? 'selected' : ''}>Pojok kanan bawah</option>
                </select></div>
              <div class="form-group"><label for="wmOpacity">Transparansi <b id="wmOpVal">${Number(st.wbWatermarkOpacity) || 14}%</b></label>
                <input type="range" id="wmOpacity" min="3" max="60" step="1" value="${Number(st.wbWatermarkOpacity) || 14}" /></div>
            </div>
            <label class="check-row"><input type="checkbox" id="wmPages" ${st.wbPageNumbers !== false ? 'checked' : ''} /> Cetak nomor halaman ("Halaman 1 / 3") di bawah setiap halaman</label>
            <div class="flex-gap" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary btn-sm">Simpan Watermark</button></div>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('📋', 'Kebijakan Kehadiran', 'dipakai di semua panel: admin, tutor, mentee, dan orang tua')}</div>
        <form id="attPolicyForm" class="form">
          <div class="form-row">
            <div class="form-group"><label for="attThreshold">Standar minimal kehadiran (%)</label>
              <input type="number" id="attThreshold" min="0" max="100" step="1" required value="${DB.attendanceThreshold()}" />
              <div class="muted small">Di bawah angka ini, mentee/tutor diberi peringatan.</div></div>
          </div>
          <p class="muted small">Rumus: (hadir + terlambat) ÷ total sesi terlaksana × 100%. Izin, sakit, dan alfa sama-sama dihitung <strong>tidak hadir</strong>. Sesi yang rencananya dibatalkan di Jadwal Kelas tidak dihitung.</p>
          ${absencePolicyFields()}
          <div class="flex-gap" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary btn-sm">Simpan Kebijakan</button></div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('🎂', 'Ulang Tahun & Birthday Wall', 'notifikasi otomatis, ucapan, dan hadiah poin')}</div>
        <form id="bdPolicyForm" class="form">
          <label class="check-row"><input type="checkbox" id="bdEnabled" ${st.birthdayEnabled !== false ? 'checked' : ''} /> Aktifkan fitur ulang tahun</label>
          <div class="form-row">
            <div class="form-group"><label for="bdPoints">Poin hadiah ulang tahun</label>
              <input type="number" id="bdPoints" min="0" max="1000" step="1" required value="${Math.max(0, Number(st.birthdayPoints) || 0)}" />
              <div class="muted small">0–1000 poin, diberikan sekali per tahun saat kado dibuka.</div></div>
            <div class="form-group"><label for="bdModeration">Moderasi ucapan</label>
              <select id="bdModeration">
                <option value="post" ${st.birthdayModeration !== 'pre' ? 'selected' : ''}>Langsung tampil (admin meninjau laporan)</option>
                <option value="pre" ${st.birthdayModeration === 'pre' ? 'selected' : ''}>Tunggu persetujuan admin</option>
              </select></div>
          </div>
          <div class="form-group"><label for="bdMessage">Pesan khusus saat kado dibuka</label>
            <textarea id="bdMessage" rows="2" maxlength="300">${UI.esc(st.birthdayMessage || '')}</textarea></div>
          <div class="flex-gap" style="justify-content:flex-end;"><button type="submit" class="btn btn-primary btn-sm">Simpan Pengaturan Ulang Tahun</button></div>
        </form>
      </div>`; })()}

      <div class="card">
        <div class="card-header">
          ${UI.secHead('🤖', 'Integrasi AI', 'asisten belajar, analisis mentee, bantuan menulis & pembuat soal — multi-penyedia dengan cadangan otomatis')}
        </div>
        ${(() => {
          const st = DB.getSettings();
          const AP = window.AIProviders;
          const mode = AP.modeOf(st);
          const chainAll = AP.chain(st, { all: true });
          const chain = AP.chain(st, { all: mode === 'ensemble' });
          const primary = AP.primaryId(st);
          const aiOn = st.aiEnabled !== false && chain.length > 0;
          const agentOn = !!(st.aiEnabled !== false && (st.tinyfishApiKey || '').trim() && (st.tinyfishEndpoint || '').trim());
          const size = AP.ensembleSize(st);
          const provBox = (id) => {
            const p = AP.PROVIDERS[id];
            const has = !!String(st[p.keySetting] || '').trim();
            const ok = AP.configured(p, st);
            return `<details class="ai-prov" data-prov="${id}" ${has || id === primary ? 'open' : ''}>
              <summary><strong>${UI.esc(p.label)}</strong>
                <span class="ai-status ${ok ? 'is-on' : (has ? 'is-warn' : 'is-off')}">${ok ? '● siap' : (has ? '◐ lengkapi model/Base URL' : '○ belum diisi')}</span>
                ${id === primary ? '<span class="badge badge-info">utama</span>' : ''}</summary>
              <div class="muted small">${UI.esc(p.note)}${p.keyUrl ? ` <a href="${UI.esc(p.keyUrl)}" target="_blank" rel="noopener noreferrer">Buka dasbor ↗</a>` : ''}</div>
              ${p.endpointSetting ? `<div class="form-group"><label for="ai_ep_${id}">Base URL (https)</label>
                <input id="ai_ep_${id}" autocomplete="off" spellcheck="false" inputmode="url" placeholder="${UI.esc(p.defaultEndpoint || 'https://…/v1')}" value="${UI.esc(st[p.endpointSetting] || '')}" />
                <div class="muted small">${p.defaultEndpoint ? `Kosongkan untuk bawaan: <code>${UI.esc(p.defaultEndpoint)}</code>. ` : ''}Isi alamat yang diakhiri <code>/v1</code>; LMS menambahkan <code>/chat/completions</code> otomatis.</div></div>` : ''}
              <div class="form-row">
                <div class="form-group"><label for="ai_key_${id}">Kunci API ${UI.esc(p.label)}</label>
                  <div class="flex-gap"><input type="password" id="ai_key_${id}" autocomplete="off" spellcheck="false" placeholder="Tempel kunci API di sini" value="${UI.esc(st[p.keySetting] || '')}" style="flex:1;" />
                    <button type="button" class="btn btn-secondary btn-sm" data-ai-show="${id}">Lihat</button></div></div>
                <div class="form-group"><label for="ai_model_${id}">Model</label>
                  <div class="flex-gap"><input id="ai_model_${id}" list="ai_models_${id}" autocomplete="off" spellcheck="false" placeholder="${UI.esc(p.defaultModel || 'pilih dari daftar model')}" value="${UI.esc(st[p.modelSetting] || '')}" style="flex:1;" />
                    <button type="button" class="btn btn-secondary btn-sm" data-ai-models="${id}" title="Ambil daftar model dari penyedia">📋 Ambil daftar model</button></div>
                  <datalist id="ai_models_${id}"></datalist>
                  <div class="muted small" id="ai_mhint_${id}">${p.defaultModel ? `Kosongkan untuk bawaan: <code>${UI.esc(p.defaultModel)}</code>` : 'Wajib diisi — klik "Ambil daftar model".'}</div></div>
              </div>
              <div class="flex-gap"><button type="button" class="btn btn-secondary btn-sm" data-ai-test="${id}">Uji koneksi ${UI.esc(p.label)}</button></div>
              <div id="ai_test_${id}" style="margin-top:8px;"></div>
            </details>`;
          };
          const group = (g) => AP.ORDER.filter(id => AP.PROVIDERS[id].group === g).map(provBox).join('');
          return `
          <div class="flex-gap" style="margin-bottom:10px;flex-wrap:wrap;">
            <span class="ai-status ${aiOn ? 'is-on' : 'is-off'}">${aiOn
              ? (mode === 'ensemble' && chain.length >= 2
                ? `● Gabungan ${Math.min(size, chain.length)} AI: ${UI.esc(chain.slice(0, size).map(c => c.label).join(' + '))}`
                : `● AI aktif — ${UI.esc(chain.map(c => c.label).join(' → '))}`)
              : '○ AI belum aktif'}</span>
            <span class="ai-status ${agentOn ? 'is-on' : 'is-off'}">${agentOn ? '● Agent API aktif' : '○ Agent API belum aktif'}</span>
          </div>
          <div class="alert alert-warning">
            <strong>Keamanan kunci API.</strong> ${Auth.isServer()
              ? 'Kunci disimpan di <strong>database server</strong> dan hanya dapat dilihat oleh admin. Seluruh panggilan AI diteruskan oleh server (<code>/api/rubela</code>), sehingga kunci tidak pernah dikirim ke browser tutor, mentee, atau orang tua, dan tidak ikut tersimpan ke dalam kode atau repositori.'
              : 'Mode lokal — kunci yang dimasukkan di sini <strong>hanya</strong> disimpan pada browser ini (localStorage) dan tidak ikut tersimpan ke dalam kode atau repositori.'}
            Jangan membagikan kunci di chat/grup, dan segera ganti (rotate) kunci di dasbor penyedia bila pernah terkirim ke orang lain.
          </div>
          <div class="form">
            <div class="form-group">
              <label class="sec-opt ${st.aiEnabled !== false ? 'is-on' : ''}">
                <input type="checkbox" id="aiEnabled" ${st.aiEnabled !== false ? 'checked' : ''} />
                <div>
                  <div class="so-nm">🤖 Aktifkan seluruh fitur AI</div>
                  <div class="so-ds">Bila dimatikan, halaman AI tetap menampilkan analisis dari data asli LMS — hanya jawaban AI yang dinonaktifkan.</div>
                </div>
              </label>
            </div>

            <div class="form-group"><label>Cara AI menjawab</label>
              <label class="sec-opt ${mode === 'single' ? 'is-on' : ''}"><input type="radio" name="aiMode" value="single" ${mode === 'single' ? 'checked' : ''} />
                <div><div class="so-nm">⚡ Satu AI utama (+ cadangan)</div>
                  <div class="so-ds">Paling cepat & hemat kuota. Penyedia utama menjawab; bila gagal, penyedia berikutnya dicoba otomatis (bila cadangan aktif).</div></div></label>
              <label class="sec-opt ${mode === 'ensemble' ? 'is-on' : ''}"><input type="radio" name="aiMode" value="ensemble" ${mode === 'ensemble' ? 'checked' : ''} />
                <div><div class="so-nm">🧠 Gabungan beberapa AI sekaligus</div>
                  <div class="so-ds">Beberapa penyedia menjawab bersamaan, lalu penyedia utama memeriksa semua jawaban dan menyusun <strong>satu jawaban terbaik</strong>
                    (fakta & hitungan dicek ulang). Lebih teliti, tetapi lebih lambat (±20–50 detik) dan memakai kuota beberapa penyedia.
                    Fitur yang butuh format data (pembuat soal, penilai otomatis) tetap memakai satu AI agar hasilnya valid.</div></div></label>
            </div>
            <div class="form-row">
              <div class="form-group"><label for="aiProvider">Penyedia utama (juga juri mode gabungan)</label>
                <select id="aiProvider">${AP.ORDER.map(id => `<option value="${id}" ${id === primary ? 'selected' : ''}>${UI.esc(AP.PROVIDERS[id].label)}${AP.configured(AP.PROVIDERS[id], st) ? '' : ' (belum siap)'}</option>`).join('')}</select></div>
              <div class="form-group"><label for="aiEnsembleSize">Jumlah AI pada mode gabungan</label>
                <select id="aiEnsembleSize">${[2, 3, 4, 5].map(n => `<option value="${n}" ${n === size ? 'selected' : ''}>${n} AI</option>`).join('')}</select>
                <div class="muted small">Diambil berurutan: penyedia utama lalu penyedia siap lainnya (urutan daftar di bawah). Siap saat ini: ${chainAll.length}.</div></div>
              <div class="form-group"><label for="aiTimeoutMs">Batas waktu per penyedia (ms)</label>
                <input id="aiTimeoutMs" type="number" min="5000" max="55000" step="1000" value="${Number(st.aiTimeoutMs) || 30000}" /></div>
            </div>
            <div class="form-group">
              <label class="sec-opt ${st.aiFallback !== false ? 'is-on' : ''}">
                <input type="checkbox" id="aiFallback" ${st.aiFallback !== false ? 'checked' : ''} />
                <div><div class="so-nm">🔁 Cadangan otomatis</div>
                  <div class="so-ds">Bila penyedia utama gagal (kuota habis, kunci salah, server bermasalah), coba penyedia lain yang sudah siap.</div></div>
              </label>
            </div>
            <div class="form-group">
              <label class="sec-opt ${st.aiPseudonymize !== false ? 'is-on' : ''}">
                <input type="checkbox" id="aiPseudonymize" ${st.aiPseudonymize !== false ? 'checked' : ''} />
                <div><div class="so-nm">🛡️ Samarkan nama mentee untuk Asisten AI</div>
                  <div class="so-ds">Data mentee yang dibaca Asisten AI dikirim dengan kode (Mentee-01, …), lalu nama asli dikembalikan saat jawaban ditampilkan.
                    Sangat disarankan, terutama bila memakai gateway pihak ketiga. Email, nomor HP, dan password tidak pernah dikirim.</div></div>
              </label>
            </div>
            <p class="muted small">🕒 Riwayat chat AI tersimpan 7 hari sejak pesan terakhir lalu terhapus otomatis di semua perangkat, dan hanya dapat dibaca oleh pemiliknya.</p>

            <h4 style="margin:10px 0 4px;">Penyedia model resmi</h4>
            ${group('resmi')}
            <h4 style="margin:14px 0 4px;">Gateway / kompatibel OpenAI</h4>
            <div class="alert alert-info small">Gateway adalah layanan perantara pihak ketiga. Pertanyaan (dan data yang dibaca AI) melewati server mereka —
              pastikan Anda mempercayai penyedianya dan biarkan opsi "Samarkan nama mentee" aktif.</div>
            ${group('gateway')}

            <h4 style="margin:14px 0 0;">Agent API (TinyFish)</h4>
            <p class="muted small" style="margin:0;">
              Dipakai pada menu <strong>Agent Web</strong> untuk mengambil data terstruktur dari sebuah URL
              berdasarkan tujuan yang Anda tulis.
            </p>
            <div class="form-row">
              <div class="form-group">
                <label for="tinyfishEndpoint">Endpoint Agent API</label>
                <input id="tinyfishEndpoint" autocomplete="off" spellcheck="false"
                       placeholder="https://…" value="${UI.esc(st.tinyfishEndpoint || '')}" />
              </div>
              <div class="form-group">
                <label for="tinyfishApiKey">Kunci Agent API</label>
                <input type="password" id="tinyfishApiKey" autocomplete="off" spellcheck="false"
                       placeholder="Tempel kunci di sini" value="${UI.esc(st.tinyfishApiKey || '')}" />
              </div>
            </div>

            <div class="flex-gap">
              <button class="btn btn-primary btn-sm" id="saveAiBtn">Simpan Integrasi</button>
            </div>
          </div>`;
        })()}
      </div>

      ${Auth.isServer() ? `
      <div class="card" id="sysCard">
        <div class="card-header">${UI.secHead('☁️', 'Server & Sinkronisasi', 'data tersimpan di database server dan tersinkron ke semua perangkat')}</div>
        <div id="sysBody"><div class="muted small">Memuat status server…</div></div>
      </div>` : `
      <div class="card">
        <div class="card-header"><h3>Pengaturan Sistem</h3></div>
        <div class="alert alert-warning small"><strong>Mode lokal.</strong> Server belum terhubung, jadi data LMS hanya tersimpan di browser ini (localStorage) dan tidak terlihat di perangkat lain.</div>
        <p class="muted">Gunakan tombol di bawah untuk mereset browser ini ke data contoh.</p>
        <div class="flex-gap">
          <button class="btn btn-danger" id="resetBtn">Reset Semua Data</button>
        </div>
      </div>`}
      ${global.Avatars ? '<div class="card" id="avatarColorsCard"></div>' : ''}
      <div class="card">
        <div class="card-header"><h3>Tentang</h3></div>
        <p><strong>LMS Rubela</strong> v2.0 — Learning Management System berbasis web dengan fitur lengkap.</p>
        <p class="muted small">Dibuat dengan HTML, CSS, dan JavaScript murni.</p>
      </div>
    `;
    if (global.Avatars) Avatars.renderAdmin(document.getElementById('avatarColorsCard'));
    // Class management
    document.getElementById('addClassBtn').addEventListener('click', () => {
      const inp = document.getElementById('newClassName');
      const val = inp.value.trim();
      if (!val) return;
      const opts = DB.getClassOptions();
      if (opts.includes(val)) { UI.toast('Kelas sudah ada.', 'error'); return; }
      opts.push(val);
      DB.setClassOptions(opts);
      UI.toast('Kelas ditambahkan.');
      renderSettings(container);
    });
    container.querySelectorAll('[data-rm-class]').forEach(b => b.addEventListener('click', () => {
      const opts = DB.getClassOptions();
      opts.splice(Number(b.dataset.rmClass), 1);
      DB.setClassOptions(opts);
      UI.toast('Kelas dihapus.');
      renderSettings(container);
    }));

    /* ---- Identitas & logo ---- */
    let pendingLogo = null;
    const brandPrev = document.getElementById('brandPreview');
    document.getElementById('appName').addEventListener('input', (e) => {
      document.getElementById('brandNamePrev').textContent = e.target.value || 'LMS Rubela';
      if (!DB.getSettings().appLogo && !pendingLogo) {
        brandPrev.textContent = (e.target.value || 'R').trim().charAt(0).toUpperCase();
      }
    });
    document.getElementById('appTagline').addEventListener('input', (e) => {
      document.getElementById('brandTagPrev').textContent = e.target.value;
    });
    document.getElementById('appLogoFile').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      brandPrev.innerHTML = '<span class="spinner"></span>';
      try {
        // SVG tidak perlu (dan tidak bisa) dikompres lewat canvas
        pendingLogo = /svg/i.test(f.type)
          ? await Editor.readAsDataUrl(f)
          : await Editor.compressImage(f);
        brandPrev.innerHTML = `<img src="${UI.esc(pendingLogo)}" alt="Logo" />`;
        UI.toast('Logo siap disimpan. Tekan "Simpan Identitas".', 'info');
      } catch (err) {
        brandPrev.textContent = 'R';
        UI.toast(err.message || 'Gagal membaca gambar.', 'error');
      }
    });
    document.getElementById('saveBrandBtn').addEventListener('click', () => {
      const name = document.getElementById('appName').value.trim() || 'LMS Rubela';
      DB.setSetting('appName', name);
      DB.setSetting('appTagline', document.getElementById('appTagline').value.trim());
      if (pendingLogo) DB.setSetting('appLogo', pendingLogo);
      UI.toast('Identitas aplikasi disimpan.', 'success');
      if (global.Branding) Branding.apply();
      renderSettings(container);
    });
    document.getElementById('removeLogoBtn').addEventListener('click', () => {
      DB.setSetting('appLogo', '');
      pendingLogo = null;
      UI.toast('Logo dihapus, kembali memakai inisial nama.', 'info');
      if (global.Branding) Branding.apply();
      renderSettings(container);
    });

    /* ---- Watermark whiteboard ---- */
    let pendingWmLogo;            // undefined = tidak berubah, '' = hapus
    const wmVals = () => ({
      enabled: document.getElementById('wmOn').checked,
      text: document.getElementById('wmText').value.trim(),
      style: document.getElementById('wmStyle').value,
      opacity: Number(document.getElementById('wmOpacity').value) || 14,
      pageNumbers: document.getElementById('wmPages').checked,
      logo: pendingWmLogo !== undefined ? (pendingWmLogo || DB.getSettings().appLogo || '') : (DB.getSettings().wbWatermarkLogo || DB.getSettings().appLogo || '')
    });
    const wmPaint = () => { if (global.Whiteboard && Whiteboard.previewWatermark) Whiteboard.previewWatermark(document.getElementById('wmPreview'), wmVals()); };
    ['wmOn', 'wmText', 'wmStyle', 'wmOpacity', 'wmPages'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => { if (id === 'wmOpacity') document.getElementById('wmOpVal').textContent = el.value + '%'; wmPaint(); });
      el.addEventListener('change', wmPaint);
    });
    document.getElementById('wmLogoFile').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) { UI.toast('Berkas harus berupa gambar.', 'error'); return; }
      try {
        pendingWmLogo = /svg/i.test(f.type) ? await Editor.readAsDataUrl(f) : await Editor.compressImage(f, { png: true, maxW: 700, maxBytes: 250 * 1024 });
        document.getElementById('wmLogoPrev').innerHTML = `<img src="${UI.esc(pendingWmLogo)}" alt="Logo watermark" />`;
        document.getElementById('wmLogoRemove').disabled = false;
        wmPaint();
      } catch (err) { UI.toast(err.message || 'Gagal membaca gambar.', 'error'); }
    });
    document.getElementById('wmLogoRemove').addEventListener('click', () => {
      pendingWmLogo = '';
      document.getElementById('wmLogoPrev').innerHTML = '<span class="muted small">memakai logo aplikasi</span>';
      document.getElementById('wmLogoRemove').disabled = true;
      wmPaint();
    });
    document.getElementById('wmForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = wmVals();
      if (v.enabled && !v.text && !v.logo) { UI.toast('Isi teks watermark atau unggah logo.', 'error'); return; }
      DB.setSetting('wbWatermarkEnabled', v.enabled);
      DB.setSetting('wbWatermarkText', v.text);
      DB.setSetting('wbWatermarkStyle', v.style);
      DB.setSetting('wbWatermarkOpacity', Math.max(3, Math.min(60, Math.round(v.opacity))));
      DB.setSetting('wbPageNumbers', v.pageNumbers);
      if (pendingWmLogo !== undefined) DB.setSetting('wbWatermarkLogo', pendingWmLogo);
      pendingWmLogo = undefined;
      UI.toast('Pengaturan watermark whiteboard disimpan.', 'success');
    });
    wmPaint();

    /* ---- Integrasi AI (multi-penyedia) ---- */
    const AP = window.AIProviders;
    const aiVal = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    container.querySelectorAll('[data-ai-show]').forEach(btn => btn.addEventListener('click', () => {
      const inp = document.getElementById('ai_key_' + btn.dataset.aiShow);
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Sembunyikan' : 'Lihat';
    }));
    document.getElementById('saveAiBtn').addEventListener('click', () => {
      const timeout = Number(document.getElementById('aiTimeoutMs').value);
      for (const id of AP.ORDER) {
        const p = AP.PROVIDERS[id];
        if (p.endpointSetting) {
          const ep = aiVal('ai_ep_' + id);
          if (ep && !AP.safeEndpoint(ep)) { UI.toast(`Base URL ${p.label} harus https:// dan bukan alamat jaringan lokal.`, 'error'); return; }
        }
        const m = aiVal('ai_model_' + id);
        if (m && !AP.isValidModel(p, m)) { UI.toast(`Nama model ${p.label} tidak valid (tanpa spasi).`, 'error'); return; }
        if (aiVal('ai_key_' + id) && !m && !p.defaultModel) { UI.toast(`Isi nama model untuk ${p.label} (klik "Ambil daftar model").`, 'error'); return; }
        if (aiVal('ai_key_' + id) && p.endpointSetting && !aiVal('ai_ep_' + id) && !p.defaultEndpoint) { UI.toast(`Isi Base URL untuk ${p.label}.`, 'error'); return; }
      }
      const modeEl = container.querySelector('[name="aiMode"]:checked');
      DB.setSetting('aiEnabled', document.getElementById('aiEnabled').checked);
      DB.setSetting('aiProvider', document.getElementById('aiProvider').value);
      DB.setSetting('aiMode', modeEl ? modeEl.value : 'single');
      DB.setSetting('aiEnsembleSize', Number(document.getElementById('aiEnsembleSize').value) || 3);
      DB.setSetting('aiFallback', document.getElementById('aiFallback').checked);
      DB.setSetting('aiPseudonymize', document.getElementById('aiPseudonymize').checked);
      DB.setSetting('aiTimeoutMs', timeout >= 5000 ? Math.min(55000, timeout) : 30000);
      const cur = DB.getSettings();
      AP.ORDER.forEach(id => {
        const p = AP.PROVIDERS[id];
        // Hanya tulis nilai yang berubah agar tidak memicu sinkronisasi/penulisan rahasia yang tidak perlu.
        const put = (k, v) => { if (String(cur[k] == null ? '' : cur[k]) !== v) DB.setSetting(k, v); };
        put(p.keySetting, aiVal('ai_key_' + id));
        put(p.modelSetting, AP.cleanModel(p, aiVal('ai_model_' + id)));
        if (p.endpointSetting) put(p.endpointSetting, aiVal('ai_ep_' + id));
      });
      DB.setSetting('tinyfishEndpoint', document.getElementById('tinyfishEndpoint').value.trim());
      DB.setSetting('tinyfishApiKey', document.getElementById('tinyfishApiKey').value.trim());
      const st2 = DB.getSettings();
      const chosen = AP.PROVIDERS[document.getElementById('aiProvider').value];
      const ready = AP.chain(st2, { all: true }).length;
      if (chosen && !AP.configured(chosen, st2)) UI.toast(`Disimpan. Catatan: ${chosen.label} (penyedia utama) belum siap — penyedia lain yang siap akan dipakai.`, 'info');
      else if (AP.modeOf(st2) === 'ensemble' && ready < 2) UI.toast('Disimpan. Mode gabungan butuh minimal 2 penyedia siap; sementara memakai satu AI.', 'info');
      else UI.toast('Pengaturan integrasi AI disimpan.', 'success');
      renderSettings(container);
    });
    container.querySelectorAll('[data-ai-models]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.aiModels;
      const p = AP.PROVIDERS[id];
      const hint = document.getElementById('ai_mhint_' + id);
      const key = aiVal('ai_key_' + id);
      if (!key) { hint.innerHTML = `<span class="text-danger">Isi kunci API ${UI.esc(p.label)} terlebih dahulu.</span>`; return; }
      btn.disabled = true;
      hint.textContent = 'Mengambil daftar model…';
      try {
        const models = await AI.listModels(id, key, aiVal('ai_ep_' + id));
        document.getElementById('ai_models_' + id).innerHTML = models.map(m => `<option value="${UI.esc(m)}"></option>`).join('');
        hint.innerHTML = models.length
          ? `${models.length} model ditemukan — klik kolom Model lalu pilih/ketik. Contoh: ${models.slice(0, 4).map(m => `<code>${UI.esc(m)}</code>`).join(', ')}`
          : 'Penyedia tidak mengembalikan daftar model. Ketik nama model dari dokumentasi penyedia.';
        const inp = document.getElementById('ai_model_' + id);
        if (models.length && !inp.value && !p.defaultModel) inp.value = models[0];
      } catch (e) {
        hint.innerHTML = `<span class="text-danger">${UI.esc(e.message || 'Gagal mengambil daftar model.')}</span>`;
      } finally {
        btn.disabled = false;
      }
    }));
    container.querySelectorAll('[name="aiMode"]').forEach(r => r.addEventListener('change', () => {
      container.querySelectorAll('[name="aiMode"]').forEach(x => x.closest('.sec-opt').classList.toggle('is-on', x.checked));
    }));
    container.querySelectorAll('[data-ai-test]').forEach(btn => btn.addEventListener('click', async () => {
      const id = btn.dataset.aiTest;
      const p = AP.PROVIDERS[id];
      const box = document.getElementById('ai_test_' + id);
      const key = aiVal('ai_key_' + id);
      if (!key) { box.innerHTML = `<div class="alert alert-warning">Isi kunci API ${UI.esc(p.label)} terlebih dahulu.</div>`; return; }
      const ep = p.endpointSetting ? (aiVal('ai_ep_' + id) || p.defaultEndpoint || '') : '';
      if (p.endpointSetting && !AP.safeEndpoint(ep)) { box.innerHTML = '<div class="alert alert-warning">Isi Base URL https yang valid terlebih dahulu.</div>'; return; }
      if (!aiVal('ai_model_' + id) && !p.defaultModel) { box.innerHTML = '<div class="alert alert-warning">Isi nama model (klik "Ambil daftar model").</div>'; return; }
      box.innerHTML = AI.loadingHtml(`Menghubungi ${p.label}…`);
      btn.disabled = true;
      try {
        // Kunci yang sedang tampil dipakai langsung, jadi bisa diuji sebelum disimpan.
        const out = await AI.ask('Jawab dengan satu kalimat pendek dalam Bahasa Indonesia: sebutkan dirimu siap membantu LMS Rubela.',
          { temperature: 0.2, maxTokens: 400, test: { provider: id, key, model: aiVal('ai_model_' + id), endpoint: ep } });
        const used = AI.lastUsed();
        box.innerHTML = `<div class="alert alert-success"><strong>Koneksi ${UI.esc(p.label)} berhasil.</strong>${used && used.model ? ` <span class="muted small">Model: ${UI.esc(used.model)}</span>` : ''}
          <div class="ai-answer" style="margin-top:6px;">${AI.renderMarkdown(out)}</div>
          <div class="muted small">Klik <strong>Simpan Integrasi</strong> agar kunci ini dipakai.</div></div>`;
      } catch (e) {
        box.innerHTML = AI.errorHtml(e) +
          '<div class="muted small">Periksa kunci, nama model, dan Base URL. Bila pesan menyebut masalah jaringan, pastikan perangkat/server terhubung ke internet.</div>';
      } finally {
        btn.disabled = false;
      }
    }));

    bindAbsencePolicy(document.getElementById('attPolicyForm'));
    document.getElementById('attPolicyForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const t = Number(document.getElementById('attThreshold').value);
      if (!Number.isFinite(t) || t < 0 || t > 100) { UI.toast('Standar kehadiran harus 0–100.', 'error'); return; }
      const abs = readAbsencePolicy(document.getElementById('attPolicyForm'));
      if (abs.error) { UI.toast(abs.error, 'error'); return; }
      DB.setSetting('attendanceThreshold', Math.round(t));
      DB.setSetting('absencePolicy', abs.policy);
      UI.toast('Kebijakan kehadiran & batas ketidakhadiran disimpan.', 'success');
    });
    document.getElementById('bdPolicyForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const pts = Number(document.getElementById('bdPoints').value);
      if (!Number.isFinite(pts) || pts < 0 || pts > 1000) { UI.toast('Poin hadiah harus 0–1000.', 'error'); return; }
      DB.setSetting('birthdayEnabled', document.getElementById('bdEnabled').checked);
      DB.setSetting('birthdayPoints', Math.round(pts));
      DB.setSetting('birthdayModeration', document.getElementById('bdModeration').value === 'pre' ? 'pre' : 'post');
      DB.setSetting('birthdayMessage', document.getElementById('bdMessage').value.trim().slice(0, 300));
      UI.toast('Pengaturan ulang tahun disimpan.', 'success');
    });

    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      if (!UI.confirmDialog('Reset SEMUA data? Akun dan kelas akan kembali ke default.')) return;
      DB.resetAll();
      UI.toast('Data direset. Silakan login ulang.', 'info');
      setTimeout(Auth.logout, 800);
    });
    const sysBody = document.getElementById('sysBody');
    if (sysBody) renderSystemCard(sysBody, container);
  }

  /* ========== Server & sinkronisasi (mode server) ========== */
  const REGION_HINT = {
    'aws-us-east-1': 'iad1', 'aws-us-east-2': 'cle1', 'aws-us-west-2': 'pdx1', 'aws-eu-west-1': 'dub1',
    'aws-ap-northeast-1': 'hnd1', 'aws-ap-south-1': 'bom1', 'aws-ap-southeast-1': 'sin1', 'aws-ap-southeast-2': 'syd1'
  };
  async function renderSystemCard(el, settingsContainer) {
    const st = Sync.status();
    const [health, legacy] = await Promise.all([Sync.healthCheck(8000), Sync.legacy.summary()]);
    if (!document.body.contains(el)) return;
    const fmtTime = (t) => (t ? new Date(t).toLocaleString('id-ID') : '-');
    const dbRegion = health && health.db && health.db.region;
    const fnRegion = health && health.fnRegion;
    const want = dbRegion && REGION_HINT[dbRegion];
    const regionTip = want && fnRegion && want !== fnRegion
      ? `<div class="alert alert-info small">Tips performa: database berada di <strong>${UI.esc(dbRegion)}</strong>, sedangkan fungsi server berjalan di <strong>${UI.esc(fnRegion)}</strong>. Samakan region lewat Vercel → Project → Settings → Functions → Function Region (<strong>${UI.esc(want)}</strong>) agar sinkronisasi lebih cepat.</div>` : '';
    const legacyHtml = legacy ? `
      <div class="card" style="margin:14px 0 0;background:var(--gray-50);">
        <h4 style="margin:0 0 6px;">📦 Data lama di perangkat ini</h4>
        <p class="muted small" style="margin:0 0 8px;">Data ini dibuat di browser ini sebelum server aktif (dicadangkan ${UI.esc(fmtTime(legacy.at))}).
          Berisi ${legacy.users} akun (${legacy.realUsers} di luar akun contoh), ${legacy.counts.lms_courses || 0} kelas, ${legacy.counts.lms_questions || 0} soal, dan data lain.
          Data lama tidak otomatis digabung agar data contoh tidak tercampur dengan data asli.</p>
        <div class="flex-gap">
          <button type="button" class="btn btn-secondary btn-sm" id="legacyDl">⬇️ Unduh cadangan (.json)</button>
          <button type="button" class="btn btn-primary btn-sm" id="legacyImport">⬆️ Pindahkan ke server…</button>
          <button type="button" class="btn btn-ghost btn-sm" id="legacyDrop">Hapus cadangan</button>
        </div>
      </div>` : '';
    el.innerHTML = `
      ${health && health.ok === false ? `<div class="alert alert-error small">${UI.esc(health.error || 'Server bermasalah.')}</div>` : ''}
      ${health && !health.reachable ? '<div class="alert alert-warning small">Server tidak dapat dihubungi dari perangkat ini saat ini.</div>' : ''}
      <div class="table-wrap"><table class="table">
        <tbody>
          <tr><td>Status</td><td>${st.online ? (st.error ? '⚠️ ' + UI.esc(st.error) : '🟢 Terhubung') : '⚪ Offline'}</td></tr>
          <tr><td>Sinkron terakhir</td><td>${UI.esc(fmtTime(st.lastSync))}</td></tr>
          <tr><td>Perubahan menunggu</td><td>${st.pending}</td></tr>
          <tr><td>Pembaruan langsung</td><td>${st.realtime ? 'Realtime Supabase aktif' : 'Pembaruan berkala (±7–25 detik)'}</td></tr>
          <tr><td>Database</td><td>Turso${dbRegion ? ' • ' + UI.esc(dbRegion) : ''}${fnRegion ? ' • fungsi ' + UI.esc(fnRegion) : ''}</td></tr>
        </tbody>
      </table></div>
      ${regionTip}
      <p class="muted small">Semua perubahan disimpan ke server dan terlihat di perangkat lain. Password akun disimpan dalam bentuk hash, bukan teks asli.
        Segera ganti password admin awal lewat menu akun admin.</p>
      <div class="flex-gap">
        <button type="button" class="btn btn-primary btn-sm" id="syncNowBtn">🔄 Sinkronkan sekarang</button>
        <button type="button" class="btn btn-secondary btn-sm" id="clearCacheBtn">Bersihkan cache perangkat ini</button>
      </div>
      ${legacyHtml}`;
    el.querySelector('#syncNowBtn').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try { await Sync.flush(); UI.toast('Data tersinkron.', 'success'); } catch (x) { UI.toast(x.message || 'Gagal sinkron.', 'error'); }
      renderSystemCard(el, settingsContainer);
    });
    el.querySelector('#clearCacheBtn').addEventListener('click', () => {
      if (!UI.confirmDialog('Hapus salinan data di perangkat ini lalu muat ulang dari server? Data di server tidak terhapus.')) return;
      Sync.resetLocalCache();
    });
    if (!legacy) return;
    el.querySelector('#legacyDl').addEventListener('click', () => Sync.legacy.download());
    el.querySelector('#legacyDrop').addEventListener('click', async () => {
      if (!UI.confirmDialog('Hapus cadangan data lama dari perangkat ini? Unduh dulu bila masih diperlukan.')) return;
      await Sync.legacy.discard();
      UI.toast('Cadangan data lama dihapus.', 'info');
      renderSystemCard(el, settingsContainer);
    });
    el.querySelector('#legacyImport').addEventListener('click', () => openLegacyImport(el, settingsContainer));
  }

  function openLegacyImport(el, settingsContainer) {
    UI.modal.open('Pindahkan data lama ke server', `
      <form id="legacyForm" class="form">
        <p>Data dari perangkat ini akan <strong>ditambahkan</strong> ke server. Data yang sudah ada di server tidak ditimpa.</p>
        <label class="check-row"><input type="checkbox" name="skip" checked /> Lewati akun & data contoh bawaan (admin/guru1–4/siswa1–6/ortu1–2, kelas & soal contoh)</label>
        <div class="alert alert-info small">Akun tanpa password atau yang memakai password contoh (mis. guru123) diberi password acak baru. Daftarnya ditampilkan setelah selesai agar dapat dibagikan ke pemilik akun.</div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="lgCancel">Batal</button>
          <button type="submit" class="btn btn-primary">Pindahkan</button>
        </div>
      </form>`);
    document.getElementById('lgCancel').addEventListener('click', () => UI.modal.close());
    document.getElementById('legacyForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Memindahkan…';
      try {
        const res = await Sync.legacy.importToServer({ skipDemo: e.target.skip.checked });
        const list = res.resetPw || [];
        UI.modal.open('Data lama dipindahkan', `
          <p>${res.added} data ditambahkan ke server.</p>
          ${list.length ? `<p class="muted small">Password baru untuk akun berikut (catat sekarang, tidak ditampilkan lagi):</p>
            <div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Username</th><th>Password baru</th></tr></thead>
            <tbody>${list.map(r => `<tr><td>${UI.esc(r.name || '')}</td><td>${UI.esc(r.username || '')}</td><td><code>${UI.esc(r.password)}</code></td></tr>`).join('')}</tbody></table></div>` : ''}
          <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-primary" id="lgDone">Selesai</button></div>`);
        document.getElementById('lgDone').addEventListener('click', () => { UI.modal.close(); renderSystemCard(el, settingsContainer); });
      } catch (x) {
        UI.toast(x.message || 'Gagal memindahkan data.', 'error');
        btn.disabled = false; btn.textContent = 'Pindahkan';
      }
    });
  }

  function emptyState(msg) {
    return `<div class="empty"><div class="empty-icon">📭</div>${UI.esc(msg)}</div>`;
  }

  /* ========== AGENT WEB (Agent API / TinyFish) ==========
   * Kirim sebuah URL + tujuan, lalu terima data terstruktur. Berguna untuk
   * menarik informasi dari halaman pengumuman kampus, jadwal SNBT, daftar
   * beasiswa, dan sejenisnya tanpa menyalin manual.
   */
  function renderAgentWeb(container, user) {
    const PRESETS = [
      { label: 'Jadwal & tahapan SNBT', goal: 'Ambil seluruh tahapan beserta tanggalnya. Balas array JSON dengan kunci: tahap, tanggal_mulai, tanggal_selesai.' },
      { label: 'Daftar program studi', goal: 'Ambil daftar program studi beserta daya tampung dan peminat tahun lalu. Balas array JSON dengan kunci: prodi, daya_tampung, peminat.' },
      { label: 'Daftar beasiswa', goal: 'Ambil daftar beasiswa beserta penyelenggara dan batas pendaftaran. Balas array JSON dengan kunci: beasiswa, penyelenggara, batas_pendaftaran.' },
      { label: 'Pengumuman terbaru', goal: 'Ambil 15 pengumuman terbaru. Balas array JSON dengan kunci: judul, tanggal, url.' }
    ];

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          ${UI.secHead('🌐', 'Agent Web', 'Ambil data terstruktur dari sebuah halaman web lewat Agent API')}
        </div>
        ${!AI.agentReady() ? `
          <div class="alert alert-warning">
            <strong>Agent API belum dikonfigurasi.</strong>
            Isi <strong>Endpoint</strong> dan <strong>Kunci Agent API</strong> pada
            <strong>Pengaturan → Integrasi AI</strong> terlebih dahulu.
            <div class="muted small" style="margin-top:6px;">
              Formulir di bawah tetap bisa Anda siapkan, tetapi tombol "Jalankan Agent" baru aktif
              setelah endpoint dan kunci tersimpan.
            </div>
          </div>` : ''}
        <div class="form">
          <div class="form-group">
            <label for="agUrl">URL halaman sumber</label>
            <input id="agUrl" placeholder="https://contoh.ac.id/pengumuman" spellcheck="false" />
          </div>
          <div class="form-group">
            <label for="agPreset">Contoh tujuan siap pakai</label>
            <select id="agPreset" class="input">
              <option value="">— pilih untuk mengisi otomatis —</option>
              ${PRESETS.map((p, i) => `<option value="${i}">${UI.esc(p.label)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="agGoal">Tujuan pengambilan data</label>
            <textarea id="agGoal" rows="4" placeholder="Jelaskan data apa yang ingin diambil dan dalam bentuk apa. Contoh: Ambil 15 pengumuman terbaru. Balas array JSON dengan kunci: judul, tanggal, url."></textarea>
            <div class="muted small">Sebutkan nama kunci JSON yang Anda inginkan agar hasilnya rapi dan konsisten.</div>
          </div>
          <div class="flex-gap">
            <button class="btn btn-primary btn-sm" id="agRun" ${AI.agentReady() ? '' : 'disabled'}>🌐 Jalankan Agent</button>
            <button class="btn btn-secondary btn-sm" id="agCsv" disabled>⬇️ Unduh CSV</button>
          </div>
        </div>
        <div id="agOut" class="ai-agent-result"></div>
      </div>`;

    let lastRows = [];

    document.getElementById('agPreset').addEventListener('change', (e) => {
      const p = PRESETS[Number(e.target.value)];
      if (p) document.getElementById('agGoal').value = p.goal;
    });

    document.getElementById('agRun').addEventListener('click', async () => {
      const url = document.getElementById('agUrl').value.trim();
      const goal = document.getElementById('agGoal').value.trim();
      const out = document.getElementById('agOut');
      const runBtn = document.getElementById('agRun');
      const csvBtn = document.getElementById('agCsv');

      if (!url) { UI.toast('Isi URL sumber terlebih dahulu.', 'error'); return; }
      if (!goal) { UI.toast('Jelaskan tujuan pengambilan datanya.', 'error'); return; }

      runBtn.disabled = true;
      csvBtn.disabled = true;
      lastRows = [];
      out.innerHTML = AI.loadingHtml('Agent sedang membuka halaman dan mengambil data…');
      try {
        const res = await AI.agentExtract(url, goal);
        lastRows = res.rows || [];
        if (!lastRows.length) {
          out.innerHTML = `<div class="alert alert-warning">Agent berhasil dijalankan tetapi tidak menemukan data yang bisa ditabelkan.
            Coba perjelas tujuan dan sebutkan kunci JSON yang diinginkan.</div>`;
          return;
        }
        const cols = Object.keys(lastRows.reduce((acc, r) => { Object.keys(r).forEach(k => { acc[k] = 1; }); return acc; }, {}));
        out.innerHTML = `
          <div class="alert alert-success">${lastRows.length} baris data diterima.</div>
          <div class="table-wrap" style="max-height:420px;overflow:auto;">
            <table class="table">
              <thead><tr>${cols.map(c => `<th>${UI.esc(c)}</th>`).join('')}</tr></thead>
              <tbody>${lastRows.slice(0, 200).map(r => `<tr>${cols.map(c => {
                const v = r[c];
                const s = (v == null) ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
                return `<td class="small">${UI.esc(s.slice(0, 200))}</td>`;
              }).join('')}</tr>`).join('')}</tbody>
            </table>
          </div>`;
        csvBtn.disabled = false;
      } catch (e) {
        out.innerHTML = AI.errorHtml(e);
      } finally {
        runBtn.disabled = false;
      }
    });

    document.getElementById('agCsv').addEventListener('click', () => {
      if (!lastRows.length) return;
      const cols = Object.keys(lastRows.reduce((acc, r) => { Object.keys(r).forEach(k => { acc[k] = 1; }); return acc; }, {}));
      const cell = (v) => {
        const s = (v == null) ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));
        return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      const csv = [cols.join(';')].concat(lastRows.map(r => cols.map(c => cell(r[c])).join(';'))).join('\n');
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'agent-web-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      UI.toast('CSV diunduh.', 'success');
    });
  }

  /* ========== ATTENDANCE (admin) ==========
   * Tab "Ambil Presensi": pilih kelas lewat kotak berbaris ke samping, lalu
   * tandai status langsung dengan tombol — tanpa dropdown.
   * Tab lainnya: rekap siswa / guru dan log lengkap.
   */
  function renderAttendance(container, user) {
    const courses = DB.getCourses();
    const allAtt = DB.getAttendance();
    const sumS = DB.attendanceSummary(allAtt.filter(a => a.role === 'siswa'));
    const sumG = DB.attendanceSummary(allAtt.filter(a => a.role === 'guru'));
    const todayCount = allAtt.filter(a => a.date === UI.todayYMD()).length;
    const threshold = DB.attendanceThreshold();
    const overNow = DB.absenceReport().filter(r => r.exceeded && (r.student.status || 'Aktif') === 'Aktif').length;

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-success"><div class="label">Kehadiran Mentee</div><div class="value">${sumS.pct}%</div><div class="sub">${sumS.present}/${sumS.sessions} sesi • ${sumS.absent} tidak hadir • standar ${threshold}%</div></div>
        <div class="stat-card accent-primary"><div class="label">Kehadiran Tutor</div><div class="value">${sumG.pct}%</div><div class="sub">${sumG.present}/${sumG.sessions} sesi</div></div>
        <div class="stat-card accent-warning"><div class="label">Total Record</div><div class="value">${allAtt.length}</div><div class="sub">${sumS.cancelled + sumG.cancelled} pada sesi dibatalkan</div></div>
        <div class="stat-card accent-danger"><div class="label">Tercatat Hari Ini</div><div class="value">${todayCount}</div><div class="sub">${UI.fmtYMD(UI.todayYMD())}</div></div>
      </div>

      <div class="subtabs">
        <button class="subtab-btn active" data-stab="ambil">📝 Ambil Presensi</button>
        <button class="subtab-btn" data-stab="absen">Tidak Hadir</button>
        <button class="subtab-btn" data-stab="siswa">Rekap Mentee</button>
        <button class="subtab-btn" data-stab="guru">Rekap Tutor</button>
        <button class="subtab-btn" data-stab="log">Log Presensi</button>
        <button class="subtab-btn" data-stab="batas">Batas & Sanksi${overNow ? ` <span class="tab-count">${overNow}</span>` : ''}</button>
      </div>

      <div id="attBox"></div>
    `;
    let currentTab = 'ambil';
    let absMonth = UI.todayYMD().slice(0, 7);
    let takeCourseId = courses.length ? courses[0].id : '';

    const openPerson = (u, role) => {
      if (!u) return;
      UI.modal.open(`Kehadiran ${u.name}`, '<div id="aiPersonModal" class="ai-modal"></div>');
      AttendanceInsights.renderPersonal({ container: document.getElementById('aiPersonModal'), user: u, role, title: `Persentase Kehadiran ${role === 'guru' ? 'Mengajar' : ''}`.trim() });
    };

    /** Ubah status & catatan satu catatan presensi dari Log. */
    const openAttEdit = (id) => {
      const rec = DB.getAttendance().find(a => a.id === id);
      if (!rec) return;
      const u = DB.getUser(rec.userId);
      const c = DB.getCourse(rec.courseId);
      UI.modal.open('Ubah Presensi', `
        <form id="attEditForm" class="form">
          <div class="pf-course"><span><strong>${UI.esc(u ? u.name : '-')}</strong>
            <span class="pf-course-sched">${UI.esc(c ? DB.courseTitle(c) : '-')} • ${UI.esc(UI.fmtYMD(rec.date))}</span></span></div>
          <div class="form-group"><label>Status</label>
            <div class="att-pills" role="radiogroup" aria-label="Status presensi">
              ${DB.ATT_STATUSES.map(s => `<button type="button" role="radio" aria-checked="${rec.status === s.key}" class="att-pill p-${s.key} ${rec.status === s.key ? 'is-on' : ''}" data-status="${s.key}"><span class="dot"></span>${s.label}</button>`).join('')}
            </div></div>
          <div class="form-group"><label for="aeNote">Catatan</label><input id="aeNote" maxlength="500" value="${UI.esc(rec.note || '')}" /></div>
          <div class="pf-actions"><span></span><div class="pf-actions-r">
            <button type="button" class="btn btn-secondary" id="aeCancel">Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button></div></div>
        </form>`);
      const form = document.getElementById('attEditForm');
      let status = rec.status;
      form.addEventListener('click', (e) => {
        const b = e.target.closest('[data-status]');
        if (!b) return;
        status = b.dataset.status;
        form.querySelectorAll('[data-status]').forEach(x => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-checked', String(x === b)); });
      });
      document.getElementById('aeCancel').addEventListener('click', () => UI.modal.close());
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          DB.updateAttendance(rec.id, { status, note: document.getElementById('aeNote').value.trim() }, user);
        } catch (err) { UI.toast(err.message, 'error'); return; }
        UI.modal.close();
        UI.toast('Presensi diperbarui.');
        render();
      });
    };

    const render = () => {
      const box = document.getElementById('attBox');

      // --- Ambil presensi langsung dari panel admin ---
      if (currentTab === 'ambil') {
        if (courses.length === 0) { box.innerHTML = emptyState('Belum ada kelas untuk diabsen.'); return; }
        box.innerHTML = `
          <div class="card">
            <div class="card-header">${UI.secHead('🗂️', 'Pilih Kelas', 'Klik salah satu kotak kelas di bawah')}</div>
            ${Shared.classChipsHtml(courses, takeCourseId, 'data-take-course')}
          </div>
          <div id="adminAttSheet"></div>`;
        box.querySelectorAll('[data-take-course]').forEach(b => b.addEventListener('click', () => {
          takeCourseId = b.dataset.takeCourse;
          box.querySelectorAll('[data-take-course]').forEach(x => x.classList.remove('is-active'));
          b.classList.add('is-active');
          paintSheet();
        }));
        paintSheet();
        return;
      }

      if (currentTab === 'absen') {
        box.innerHTML = `<div class="card"><div class="card-header">${UI.secHead('🚫', 'Mentee Tidak Hadir', 'nama mentee izin, sakit, dan alfa per sesi kelas')}</div><div id="attAbsent"></div></div>`;
        AttendanceInsights.renderAbsentees({ container: box.querySelector('#attAbsent'), courses, key: 'admin', onOpen: (u) => openPerson(u, 'siswa') });
        return;
      }

      if (currentTab === 'log') {
        // Log lengkap (tanpa batas 200) dengan pencarian, filter, rentang tanggal, dan pagination.
        const log = DB.getAttendance().slice().sort((a, b) => b.date.localeCompare(a.date));
        box.innerHTML = '<div class="card" id="attLog"></div>';
        DataSearch.mount({
          container: box.querySelector('#attLog'),
          items: log,
          stateKey: 'admin-att-log',
          placeholder: 'Cari nama, username, kelas, status, atau catatan…',
          fields: a => { const u = DB.getUser(a.userId); const c = DB.getCourse(a.courseId);
            return [u ? u.name : '', u ? u.username : '', c ? DB.courseTitle(c) : '', DB.attStatusMeta(a.status).label, a.note, a.date, UI.fmtYMD(a.date), a.role]; },
          filters: [
            { key: 'course', label: 'Semua kelas', get: a => a.courseId, options: courses.map(c => ({ value: c.id, label: DB.courseTitle(c) })) },
            { key: 'role', label: 'Semua peran', get: a => a.role, options: [{ value: 'siswa', label: 'Mentee' }, { value: 'guru', label: 'Tutor' }] },
            { key: 'status', label: 'Semua status', get: AttendanceInsights.statusFilterValue, options: AttendanceInsights.statusFilterOptions() }
          ],
          dateRange: a => a.date,
          sorts: [
            { key: 'new', label: 'Terbaru', cmp: (a, b) => b.date.localeCompare(a.date) },
            { key: 'old', label: 'Terlama', cmp: (a, b) => a.date.localeCompare(b.date) }
          ],
          pageSize: 25,
          empty: 'Belum ada log.',
          render: (rows, ctx) => `<div class="table-wrap"><table class="table">
            <thead><tr><th>Tanggal</th><th>Peran</th><th>Nama</th><th>Kelas</th><th>Status</th><th>Catatan</th><th>Dicatat oleh</th><th>Aksi</th></tr></thead>
            <tbody>${rows.map(a => {
              const u = DB.getUser(a.userId);
              const c = DB.getCourse(a.courseId);
              const pl = a.planId ? DB.getClassPlan(a.planId) : null;
              const by = a.markedBy ? DB.getUser(a.markedBy) : null;
              return `<tr>
                <td>${UI.fmtYMD(a.date)}${pl && pl.time ? `<div class="muted small">${UI.esc(Jadwal.planTimeLabel(pl))}</div>` : ''}${DB.isCancelledSession(a.courseId, a.date) ? ' <span class="badge badge-gray">dibatalkan</span>' : ''}</td>
                <td><span class="badge ${a.role === 'guru' ? 'badge-info' : 'badge-gray'}">${UI.esc((Auth.ROLE_LABELS[a.role] || a.role).toUpperCase())}</span></td>
                <td><strong>${ctx.highlight(u ? u.name : '-')}</strong></td>
                <td>${ctx.highlight(c ? DB.courseTitle(c) : '-')}</td>
                <td>${AttendanceInsights.statusBadge(a.status)}</td>
                <td class="muted small">${ctx.highlight(a.note || '-')}</td>
                <td class="muted small">${UI.esc(by ? by.name : '-')}${a.markedAt ? `<div>${UI.esc(UI.fmtDateTime(a.markedAt))}</div>` : ''}</td>
                <td class="actions">${UI.actionMenu([
                  { label: 'Ubah status', icon: '✏️', attrs: `data-att-edit="${UI.esc(a.id)}"` },
                  { label: 'Hapus', icon: '🗑️', danger: true, attrs: `data-att-del="${UI.esc(a.id)}"` }
                ], 'Aksi presensi')}</td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`
        });
        // Satu pendengar (properti) agar halaman yang digambar ulang tidak menumpuk pendengar.
        box.querySelector('#attLog').onclick = (e) => {
          const ed = e.target.closest('[data-att-edit]');
          const del = e.target.closest('[data-att-del]');
          if (ed) openAttEdit(ed.dataset.attEdit);
          if (del) {
            const rec = DB.getAttendance().find(a => a.id === del.dataset.attDel);
            const u = rec && DB.getUser(rec.userId);
            if (!rec || !UI.confirmDialog(`Hapus presensi ${u ? u.name : ''} pada ${UI.fmtYMD(rec.date)}?`)) return;
            DB.deleteAttendance(rec.id);
            UI.toast('Presensi dihapus.', 'success', { label: 'Urungkan', onClick: () => { DB.restoreAttendance(rec); render(); } });
            render();
          }
        };
        return;
      }

      if (currentTab === 'batas') { paintAbsence(box); return; }

      // Rekap per orang: rumus tunggal DB.attendanceSummary + grafik & peringatan ambang.
      const role = currentTab; // 'siswa' | 'guru'
      AttendanceInsights.renderRoster({
        container: box,
        people: DB.getUsers().filter(u => u.role === role),
        role,
        courses,
        onOpen: (u) => openPerson(u, role)
      });
    };

    /** Batas ketidakhadiran per status pendidikan: deteksi otomatis + tagihan denda. */
    const paintAbsence = (box) => {
      const pol = DB.absencePolicy();
      const report = DB.absenceReport(absMonth).filter(r => (r.student.status || 'Aktif') !== 'Dikeluarkan');
      const fineOf = (r) => DB.getPayment(DB.absenceFineId(r));
      const state = (r) => (r.limit == null ? 'free' : (r.exceeded ? 'over' : (r.atLimit ? 'limit' : 'ok')));
      const STATE = { over: ['is-over', 'Melewati batas'], limit: ['is-limit', 'Tepat di batas'], ok: ['is-ok', 'Aman'], free: ['', 'Tanpa batas'] };
      const toBill = report.filter(r => r.exceeded && r.fine > 0 && (!fineOf(r) || (fineOf(r).status === 'pending' && Number(fineOf(r).amount) !== r.fine)));
      const n = (k) => report.filter(r => state(r) === k).length;
      const unset = report.filter(r => !r.eduStatus).length;
      box.innerHTML = `
        <div class="card">
          <div class="card-header">${UI.secHead('⏰', 'Batas Ketidakhadiran & Sanksi', `semua ketidakhadiran (izin, sakit, alfa) • ${pol.period === 'program' ? 'sepanjang program' : 'per bulan'}`)}
            <button type="button" class="btn btn-sm btn-secondary" id="absGoSettings">Atur batas</button></div>
          <div class="abs-toolbar">
            ${pol.period === 'month' ? `<label class="abs-month">Bulan <input type="month" id="absMonth" value="${UI.esc(absMonth)}" max="${UI.todayYMD().slice(0, 7)}" /></label>` : '<span class="muted small">Periode: sepanjang program</span>'}
            <div class="abs-sum">
              <span class="abs-pill is-over">${n('over')} melewati batas</span>
              <span class="abs-pill is-limit">${n('limit')} tepat di batas</span>
              <span class="abs-pill">${n('free')} tanpa batas</span>
              ${unset ? `<span class="abs-pill">${unset} status pendidikan belum diisi</span>` : ''}
            </div>
            ${pol.fineAmount > 0
              ? `<button type="button" class="btn btn-sm btn-primary" id="absBillAll" ${toBill.length ? '' : 'disabled'}>Buat tagihan denda (${toBill.length})</button>`
              : '<span class="muted small">Denda Rp0: hanya deteksi. Isi nominal denda di Pengaturan untuk membuat tagihan.</span>'}
          </div>
          <div id="absSearch"></div>
        </div>`;
      box.querySelector('#absGoSettings').addEventListener('click', () => Dashboard.navigate('settings'));
      const mi = box.querySelector('#absMonth');
      if (mi) mi.addEventListener('change', () => { if (/^\d{4}-\d{2}$/.test(mi.value)) { absMonth = mi.value; paintAbsence(box); } });
      const bill = (rows) => {
        let made = 0, changed = 0;
        rows.forEach(r => { const res = DB.issueAbsenceFine(r); if (res.created) made++; else if (res.changed) changed++; });
        UI.toast(`${made} tagihan denda dibuat${changed ? `, ${changed} diperbarui` : ''}. Mentee & orang tua mendapat notifikasi.`, 'success');
        paintAbsence(box);
      };
      const billAll = box.querySelector('#absBillAll');
      if (billAll) billAll.addEventListener('click', () => {
        if (!toBill.length || !UI.confirmDialog(`Buat/perbarui tagihan denda untuk ${toBill.length} mentee yang melewati batas ${DB.absencePeriodLabel(DB.absencePeriodKey(absMonth))}?`)) return;
        bill(toBill);
      });
      DataSearch.mount({
        container: box.querySelector('#absSearch'),
        items: report,
        stateKey: 'admin-absence',
        placeholder: 'Cari nama, username, atau kelas utama…',
        fields: r => [r.student.name, r.student.username, r.student.kelas, r.eduLabel],
        filters: [
          { key: 'state', label: 'Semua kondisi', get: state, options: Object.keys(STATE).map(k => ({ value: k, label: STATE[k][1] })) },
          { key: 'edu', label: 'Semua status pendidikan', get: r => r.eduStatus || 'none',
            options: DB.EDU_STATUSES.map(s => ({ value: s.key, label: s.label })).concat([{ value: 'none', label: 'Belum diisi' }]) }
        ],
        sorts: [
          { key: 'over', label: 'Paling banyak tidak hadir', cmp: (a, b) => (b.over - a.over) || (b.count - a.count) || a.student.name.localeCompare(b.student.name) },
          { key: 'name', label: 'Nama A–Z', cmp: (a, b) => a.student.name.localeCompare(b.student.name) }
        ],
        pageSize: 25,
        empty: 'Belum ada mentee.',
        render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Mentee</th><th>Status Pendidikan</th><th>Ketidakhadiran</th><th>Kondisi</th><th>Denda</th><th>Aksi</th></tr></thead>
          <tbody>${rows.map(r => {
            const s = STATE[state(r)];
            const f = fineOf(r);
            const fineCell = f ? `<span class="badge ${f.status === 'lunas' ? 'badge-success' : (f.status === 'pending' ? 'badge-warning' : 'badge-gray')}">${UI.esc(f.status)}</span> ${UI.fmtRp(f.amount)}`
              : (r.exceeded && r.fine > 0 ? `<span class="muted small">${UI.fmtRp(r.fine)} belum ditagih</span>` : '<span class="muted small">-</span>');
            return `<tr>
              <td><strong>${ctx.highlight(r.student.name)}</strong><div class="muted small">${ctx.highlight(r.student.kelas || '-')}</div></td>
              <td>${r.eduStatus ? `<span class="edu-chip edu-${r.eduStatus}">${UI.esc(DB.eduStatusMeta(r.eduStatus).short)}</span>` : '<span class="muted small">Belum diisi</span>'}</td>
              <td class="nowrap"><strong>${r.count}×</strong>${r.limit != null ? ` <span class="muted small">/ batas ${r.limit}×</span>` : ''}${r.count ? `<div class="att-abs-det">${UI.esc(DB.absentBreakdown(r.byStatus))}</div>` : ''}
                ${r.records.length ? `<div class="muted small">terakhir ${UI.esc(UI.fmtYMD(r.records[r.records.length - 1].date))}</div>` : ''}</td>
              <td><span class="abs-pill ${s[0]}">${s[1]}${r.exceeded ? ` +${r.over}` : ''}</span></td>
              <td class="nowrap">${fineCell}</td>
              <td class="actions">
                <button type="button" class="btn btn-sm btn-secondary" data-abs-view="${UI.esc(r.studentId)}">Rincian</button>
                ${r.exceeded && r.fine > 0 && (!f || (f.status === 'pending' && Number(f.amount) !== r.fine)) ? `<button type="button" class="btn btn-sm btn-primary" data-abs-bill="${UI.esc(r.studentId)}">${f ? 'Perbarui denda' : 'Buat denda'}</button>` : ''}
                <button type="button" class="btn btn-sm btn-ghost" data-abs-edit="${UI.esc(r.studentId)}">Ubah status</button>
              </td>
            </tr>`;
          }).join('')}</tbody></table></div>`,
        onPaint: (host) => {
          host.querySelectorAll('[data-abs-view]').forEach(b => b.addEventListener('click', () => openPerson(DB.getUser(b.dataset.absView), 'siswa')));
          host.querySelectorAll('[data-abs-edit]').forEach(b => b.addEventListener('click', () => openUserForm('siswa', b.dataset.absEdit, { onSaved: () => paintAbsence(box) })));
          host.querySelectorAll('[data-abs-bill]').forEach(b => b.addEventListener('click', () => {
            const r = report.find(x => x.studentId === b.dataset.absBill);
            if (r) bill([r]);
          }));
        }
      });
    };

    const paintSheet = () => {
      const host = document.getElementById('adminAttSheet');
      if (!host || !takeCourseId) return;
      Shared.renderAttendanceSheet({
        container: host,
        courseId: takeCourseId,
        date: UI.todayYMD(),
        user,
        canMarkTeacher: true
      });
    };

    container.querySelectorAll('[data-stab]').forEach(b => b.addEventListener('click', () => {
      container.querySelectorAll('[data-stab]').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      currentTab = b.dataset.stab;
      render();
    }));
    render();
  }

  /* ========== KELOLA ORANG TUA / WALI ==========
   * Akun orang tua dibuat admin dan dihubungkan ke satu atau lebih siswa.
   */
  /* ===== Admin & Staff =====
   * Akun peran admin. Pengaman: tidak bisa menghapus diri sendiri maupun
   * admin aktif terakhir agar sistem tidak kehilangan pengelola. */
  function renderStaff(container, me) {
    const list = DB.getUsers().filter(u => u.role === 'admin');
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          ${UI.secHead('🛡️', `Admin & Staff (${list.length})`, 'akun dengan akses penuh ke panel admin')}
          <button class="btn btn-primary btn-sm" id="addStaffBtn">+ Tambah Admin/Staff</button>
        </div>
        <div id="staffSearch"></div>
      </div>`;
    document.getElementById('addStaffBtn').addEventListener('click', () => openStaffForm(container, me));
    DataSearch.mount({
      container: container.querySelector('#staffSearch'),
      items: list,
      stateKey: 'admin-staff',
      placeholder: 'Cari nama, username, ID, email, jabatan, atau telepon…',
      fields: u => [u.name, u.username, u.id, u.email, u.phone, u.position, u.status || 'Aktif'],
      filters: [{ key: 'status', label: 'Semua status', get: u => u.status || 'Aktif',
        options: ['Aktif', 'Nonaktif'].map(v => ({ value: v, label: v })) }],
      sorts: [{ key: 'name', label: 'Nama A–Z', cmp: (a, b) => a.name.localeCompare(b.name) }],
      pageSize: 20,
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
        <thead><tr><th>Nama</th><th>Username</th><th>Jabatan</th><th>Kontak</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${rows.map(u => `<tr>
          <td><div class="user-cell">${Birthday.avatarHtml(u, 34)}<div><strong>${ctx.highlight(u.name)}</strong>${u.id === me.id ? ' <span class="badge badge-info">Anda</span>' : ''}
            <div class="muted small">${ctx.highlight(u.email || '-')}</div></div></div></td>
          <td>${ctx.highlight(u.username)}</td>
          <td>${ctx.highlight(u.position || 'Administrator')}</td>
          <td class="muted small">${ctx.highlight(u.phone || '-')}</td>
          <td><span class="badge ${(u.status || 'Aktif') === 'Aktif' ? 'badge-success' : 'badge-warning'}">${UI.esc(u.status || 'Aktif')}</span></td>
          <td class="actions">
            <button class="btn btn-sm btn-secondary" data-edit-staff="${u.id}">Edit</button>
            ${u.id === me.id ? '' : `<button class="btn btn-sm btn-danger" data-del-staff="${u.id}">Hapus</button>`}
          </td></tr>`).join('')}</tbody></table></div>`,
      onPaint: (box) => {
        box.querySelectorAll('[data-edit-staff]').forEach(b => b.addEventListener('click', () => openStaffForm(container, me, b.dataset.editStaff)));
        box.querySelectorAll('[data-del-staff]').forEach(b => b.addEventListener('click', () => {
          const activeAdmins = DB.getUsers().filter(u => u.role === 'admin' && (u.status || 'Aktif') === 'Aktif');
          const victim = DB.getUser(b.dataset.delStaff);
          if (victim && (victim.status || 'Aktif') === 'Aktif' && activeAdmins.length <= 1) {
            UI.toast('Tidak dapat menghapus admin aktif terakhir.', 'error'); return;
          }
          if (!UI.confirmDialog('Hapus akun admin/staff ini?')) return;
          DB.deleteUser(b.dataset.delStaff);
          UI.toast('Akun dihapus.');
          renderStaff(container, me);
        }));
      }
    });
  }

  function openStaffForm(container, me, editId) {
    const editing = editId ? DB.getUser(editId) : null;
    UI.modal.open(editing ? 'Edit Admin/Staff' : 'Tambah Admin/Staff', `
      <form id="userForm" class="form">
        <div class="form-group"><label>Nama Lengkap</label><input name="name" required value="${UI.esc(editing?.name || '')}" /></div>
        <div class="form-row">
          <div class="form-group"><label>Username</label><input name="username" required value="${UI.esc(editing?.username || '')}" ${editing ? 'readonly' : ''} /></div>
          <div class="form-group"><label>Email</label><input type="email" name="email" value="${UI.esc(editing?.email || '')}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Jabatan</label><input name="position" placeholder="mis. Staf Akademik" value="${UI.esc(editing?.position || '')}" /></div>
          <div class="form-group"><label>Telepon</label><input name="phone" type="tel" value="${UI.esc(editing?.phone || '')}" /></div>
        </div>
        <div class="form-group"><label>Status</label>
          <select name="status" ${editing && editing.id === me.id ? 'disabled' : ''}>
            ${['Aktif', 'Nonaktif'].map(v => `<option ${(editing?.status || 'Aktif') === v ? 'selected' : ''}>${v}</option>`).join('')}
          </select></div>
        ${profileExtraFields(editing)}
        <div class="form-group"><label>Password ${editing ? '(kosongkan jika tidak diubah)' : ''}</label>
          <input type="password" name="password" ${editing ? '' : 'required minlength="6"'} /></div>
        <div id="userFormError" class="alert alert-error hidden"></div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan</button>
        </div>
      </form>`);
    const form = document.getElementById('userForm');
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
    const photo = bindPhotoField(form, editing);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const err = document.getElementById('userFormError');
      const fail = (m) => { err.textContent = m; err.classList.remove('hidden'); };
      err.classList.add('hidden');
      const birthDate = String(fd.get('birthDate') || '');
      const bdErr = validateBirthDate(birthDate);
      if (bdErr) return fail(bdErr);
      const password = String(fd.get('password') || '');
      if (password && password.length < 6) return fail('Password minimal 6 karakter.');
      const data = {
        name: String(fd.get('name')).trim(), email: String(fd.get('email') || '').trim(),
        position: String(fd.get('position') || '').trim(), phone: String(fd.get('phone') || '').trim(),
        birthDate, photo: photo.value(), religion: religionOf(fd)
      };
      if (!data.name) return fail('Nama wajib diisi.');
      if (!(editing && editing.id === me.id)) data.status = fd.get('status') || 'Aktif';
      if (editing) {
        if (data.status === 'Nonaktif' && (editing.status || 'Aktif') === 'Aktif'
          && DB.getUsers().filter(u => u.role === 'admin' && (u.status || 'Aktif') === 'Aktif').length <= 1) {
          return fail('Tidak dapat menonaktifkan admin aktif terakhir.');
        }
        if (password) data.password = password;
        DB.updateUser(editing.id, data);
      } else {
        const username = String(fd.get('username')).trim();
        if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) return fail('Username 3–32 karakter: huruf, angka, titik, garis bawah, atau strip.');
        if (DB.findUserByUsername(username)) return fail('Username sudah dipakai.');
        DB.addUser(Object.assign({ id: DB.uid('u'), role: 'admin', username, password }, data));
      }
      UI.modal.close();
      UI.toast('Data admin/staff disimpan.');
      if (editing && editing.id === me.id && global.Dashboard) Dashboard.refreshAvatar();
      renderStaff(container, me);
    });
  }

  function renderParents(container) {
    const parents = DB.getParents();
    const students = DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') !== 'Dikeluarkan');
    const linkedIds = new Set(parents.flatMap(p => p.childIds || []));
    const unlinked = students.filter(s => !linkedIds.has(s.id));

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Akun Orang Tua</div><div class="value">${parents.length}</div></div>
        <div class="stat-card accent-success"><div class="label">Mentee Terpantau</div><div class="value">${linkedIds.size}</div><div class="sub">dari ${students.length} mentee</div></div>
        <div class="stat-card accent-warning"><div class="label">Belum Terhubung</div><div class="value">${unlinked.length}</div><div class="sub">mentee tanpa akun wali</div></div>
      </div>

      <div class="card">
        <div class="card-header">
          ${UI.secHead('👨‍👩‍👦', `Daftar Orang Tua / Wali (${parents.length})`, 'Akun ini hanya dapat memantau, tidak dapat mengubah data')}
          <div class="flex-gap">
            <button class="btn btn-sm btn-secondary" id="exportParentBtn">Export Excel</button>
            <label class="btn btn-sm btn-secondary" style="cursor:pointer;">Import Excel
              <input type="file" id="importParentFile" accept=".xlsx,.xls,.csv" style="display:none;" />
            </label>
            <button class="btn btn-sm btn-secondary" id="pwViewParentBtn" title="Lihat password akun (perlu password admin)">🔑 Lihat Password</button>
            <button class="btn btn-sm btn-secondary" id="bulkParentBtn" title="Buat banyak akun orang tua sekaligus">⚡ Tambah Massal</button>
            <button class="btn btn-primary btn-sm" id="addParentBtn">+ Tambah Orang Tua</button>
          </div>
        </div>
        <details class="demo-accounts" style="margin:0 0 14px;">
          <summary>Format kolom Excel untuk import orang tua</summary>
          <p class="muted small" style="margin:8px 0 0;">
            Kolom yang dikenali: <strong>Nama</strong>, <strong>Username</strong>, <strong>Password</strong>,
            <strong>Email</strong>, <strong>Telepon</strong>, <strong>Hubungan</strong> (Ayah/Ibu/Wali),
            dan <strong>Username Anak</strong> (username mentee, pisahkan dengan koma bila lebih dari satu).
            Baris dengan username yang sudah ada akan dilewati. Bila Password kosong, dipakai <code>password123</code>.
          </p>
        </details>
        <div id="parentSearch"></div>
      </div>

      ${unlinked.length ? `
      <div class="card">
        <div class="card-header">${UI.secHead('🔗', 'Mentee Belum Punya Akun Wali', 'Buat akun orang tua lalu hubungkan')}</div>
        <div class="flex-gap">
          ${unlinked.map(s => `<span class="badge badge-gray" style="padding:6px 10px;font-size:12px;">${UI.esc(s.name)} • ${UI.esc(s.kelas || '-')}</span>`).join('')}
        </div>
      </div>` : ''}
    `;

    document.getElementById('addParentBtn').addEventListener('click', () => openParentForm(container));
    document.getElementById('bulkParentBtn').addEventListener('click', () => Accounts.openBulk('orangtua', { onDone: () => renderParents(container) }));
    document.getElementById('pwViewParentBtn').addEventListener('click', () => Accounts.openPasswords('orangtua'));
    DataSearch.mount({
      container: container.querySelector('#parentSearch'),
      items: parents,
      stateKey: 'admin-parents',
      placeholder: 'Cari nama, username, email, telepon, atau nama/username anak…',
      fields: p => { const kids = DB.getChildren(p.id);
        return [p.name, p.username, p.id, p.email, p.phone, p.relation, kids.map(k => k.name), kids.map(k => k.username), kids.map(k => k.kelas)]; },
      filters: [
        { key: 'rel', label: 'Semua hubungan', get: p => p.relation || 'Wali', options: ['Ayah', 'Ibu', 'Wali'].map(v => ({ value: v, label: v })) },
        { key: 'link', label: 'Semua status anak', get: p => DB.getChildren(p.id).length ? 'yes' : 'no',
          options: [{ value: 'yes', label: 'Sudah terhubung' }, { value: 'no', label: 'Belum terhubung' }] }
      ],
      sorts: [
        { key: 'name', label: 'Nama A–Z', cmp: (x, y) => x.name.localeCompare(y.name) },
        { key: 'name-desc', label: 'Nama Z–A', cmp: (x, y) => y.name.localeCompare(x.name) }
      ],
      pageSize: 20,
      empty: 'Belum ada akun orang tua.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table">
          <thead><tr><th>Nama</th><th>Username</th><th>Hubungan</th><th>Kontak</th><th>Anak Dipantau</th><th>Aksi</th></tr></thead>
          <tbody>
            ${rows.map(p => {
              const kids = DB.getChildren(p.id);
              return `<tr>
                <td><div class="user-cell">${Birthday.avatarHtml(p, 34)}<div><strong>${ctx.highlight(p.name)}</strong><div class="muted small">${ctx.highlight(p.email || '-')}</div></div></div></td>
                <td>${ctx.highlight(p.username)}</td>
                <td><span class="badge badge-info">${UI.esc(p.relation || 'Wali')}</span></td>
                <td class="muted small">${ctx.highlight(p.phone || '-')}</td>
                <td>${kids.length === 0
                  ? '<span class="badge badge-warning">Belum terhubung</span>'
                  : kids.map(k => `<span class="badge badge-success" style="margin:2px;">${ctx.highlight(k.name)}</span>`).join(' ')}</td>
                <td class="actions">
                  <button class="btn btn-sm btn-primary" data-link-child="${p.id}">Hubungkan Anak</button>
                  <button class="btn btn-sm btn-secondary" data-edit-parent="${p.id}">Edit</button>
                  <button class="btn btn-sm btn-danger" data-del-parent="${p.id}">Hapus</button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>`,
      onPaint: (box) => {
        box.querySelectorAll('[data-edit-parent]').forEach(b => b.addEventListener('click', () => openParentForm(container, b.dataset.editParent)));
        box.querySelectorAll('[data-link-child]').forEach(b => b.addEventListener('click', () => openLinkChildModal(container, b.dataset.linkChild)));
        box.querySelectorAll('[data-del-parent]').forEach(b => b.addEventListener('click', () => {
          if (!UI.confirmDialog('Hapus akun orang tua ini? Data mentee tidak akan terhapus.')) return;
          DB.deleteUser(b.dataset.delParent);
          UI.toast('Akun orang tua dihapus.');
          renderParents(container);
        }));
      }
    });

    /* ---- Export Excel orang tua ---- */
    document.getElementById('exportParentBtn').addEventListener('click', () => {
      if (typeof XLSX === 'undefined') { UI.toast('Library Excel belum termuat. Coba reload halaman.', 'error'); return; }
      let rows = DB.getParents().map(p => {
        const kids = DB.getChildren(p.id);
        return {
          Nama: p.name,
          Username: p.username,
          Password: p.password || '',
          Email: p.email || '',
          Telepon: p.phone || '',
          Hubungan: p.relation || 'Wali',
          'Username Anak': kids.map(k => k.username).join(', '),
          'Nama Anak': kids.map(k => k.name).join(', '),
          Status: p.status || 'Aktif'
        };
      });
      if (rows.length === 0) {
        const sample = DB.getUsers().find(u => u.role === 'siswa');
        rows = [{
          Nama: 'Contoh Orang Tua', Username: 'ortu_baru', Password: 'password123',
          Email: 'ortu@wali.edu', Telepon: '08123456789', Hubungan: 'Ayah',
          'Username Anak': sample ? sample.username : 'siswa1', 'Nama Anak': sample ? sample.name : '', Status: 'Aktif'
        }];
      }
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Orang Tua');
      XLSX.writeFile(wb, `data_orangtua_${UI.todayYMD()}.xlsx`);
      UI.toast(Auth.isServer()
        ? 'File Excel orang tua diunduh. Kolom Password kosong karena password disimpan terenkripsi di server.'
        : 'File Excel orang tua berhasil diunduh.');
    });

    /* ---- Import Excel orang tua ---- */
    document.getElementById('importParentFile').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          if (typeof XLSX === 'undefined') { UI.toast('Library Excel belum termuat.', 'error'); return; }
          const wb = XLSX.read(evt.target.result, { type: 'array' });
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
          if (rows.length === 0) { UI.toast('File kosong atau format tidak sesuai.', 'error'); return; }

          let added = 0, skipped = 0, defaultPw = 0, linked = 0, unknownKid = 0;
          rows.forEach(row => {
            const name = String(row.Nama || row.nama || '').trim();
            const username = String(row.Username || row.username || '').trim();
            if (!name || !username) { skipped++; return; }
            if (DB.findUserByUsername(username)) { skipped++; return; }

            const pwRaw = String(row.Password || row.password || row.Sandi || '').trim();
            const password = pwRaw || 'password123';
            if (!pwRaw) defaultPw++;

            // "Username Anak" boleh berisi beberapa username dipisah koma
            const kidRaw = String(row['Username Anak'] || row['username anak'] || row.Anak || row.anak || '').trim();
            const childIds = [];
            kidRaw.split(/[,;]/).map(s => s.trim()).filter(Boolean).forEach(uname => {
              const kid = DB.findUserByUsername(uname);
              if (kid && kid.role === 'siswa') { childIds.push(kid.id); linked++; }
              else unknownKid++;
            });

            DB.addUser({
              id: DB.uid('u'), role: 'orangtua', name, username, password,
              email: String(row.Email || row.email || '').trim(),
              phone: String(row.Telepon || row.telepon || row.Phone || row.phone || '').trim(),
              relation: String(row.Hubungan || row.hubungan || 'Wali').trim() || 'Wali',
              status: String(row.Status || row.status || 'Aktif').trim() || 'Aktif',
              childIds
            });
            // Beri tahu anak yang baru terhubung
            DB.notifyUsers(childIds, {
              type: 'info', icon: '👨‍👩‍👦',
              title: 'Akun orang tua terhubung',
              body: `${name} kini dapat memantau perkembangan belajar Anda.`,
              link: 'profile'
            });
            added++;
          });

          let msg = `Import selesai: ${added} akun ditambahkan, ${skipped} dilewati (duplikat/kosong), ${linked} anak terhubung.`;
          if (defaultPw) msg += ` ${defaultPw} akun memakai password default.`;
          if (unknownKid) msg += ` ${unknownKid} username anak tidak ditemukan.`;
          UI.toast(msg, added > 0 ? 'success' : 'info');
          renderParents(container);
        } catch (err) {
          UI.toast('Gagal membaca file: ' + err.message, 'error');
        }
      };
      reader.readAsArrayBuffer(file);
      e.target.value = '';
    });
  }

  /* ===== Picker siswa yang rapi + pencarian =====
   * Dipakai pada form tambah/edit orang tua dan modal "Hubungkan Anak".
   */
  function studentPickerHtml(students, selectedSet, opts) {
    const o = opts || {};
    const inputName = o.name || 'childIds';
    const idPrefix = o.idPrefix || 'pick';
    if (students.length === 0) {
      return `<div class="pick-wrap"><div class="pick-empty">Belum ada mentee terdaftar.</div></div>`;
    }
    return `
      <div class="pick-wrap" id="${idPrefix}Wrap">
        <div class="pick-toolbar">
          <input type="search" class="pick-search" id="${idPrefix}Search" placeholder="Cari nama, username, atau kelas mentee..." autocomplete="off" />
          <span class="pick-count" id="${idPrefix}Count">${selectedSet.size} dipilih</span>
        </div>
        <div class="pick-list" id="${idPrefix}List">
          ${students.map(s => {
            const on = selectedSet.has(s.id);
            const hay = `${s.name} ${s.username || ''} ${s.kelas || ''} ${s.targetUniv || ''}`.toLowerCase();
            return `<label class="pick-item ${on ? 'is-checked' : ''}" data-hay="${UI.esc(hay)}">
              <input type="checkbox" name="${inputName}" value="${s.id}" ${on ? 'checked' : ''} />
              <span class="pick-av">${AV(s)}</span>
              <span class="pick-main">
                <span class="pick-name">${UI.esc(s.name)}</span>
                <span class="pick-meta">@${UI.esc(s.username || '-')} • ${UI.esc(s.kelas || 'tanpa kelas')}${s.targetUniv ? ' • ' + UI.esc(s.targetUniv) : ''}</span>
              </span>
              <span class="badge ${(s.status || 'Aktif') === 'Aktif' ? 'badge-success' : 'badge-gray'} pick-tag">${UI.esc(s.status || 'Aktif')}</span>
            </label>`;
          }).join('')}
          <div class="pick-empty hidden" id="${idPrefix}NoMatch">Tidak ada mentee yang cocok dengan pencarian.</div>
        </div>
        <div class="pick-foot">
          <span id="${idPrefix}Info">${students.length} mentee tersedia</span>
          <div class="flex-gap">
            <button type="button" class="btn btn-secondary" data-pick-all="${idPrefix}">Pilih Semua</button>
            <button type="button" class="btn btn-secondary" data-pick-none="${idPrefix}">Kosongkan</button>
          </div>
        </div>
      </div>`;
  }

  /** Mengaktifkan pencarian, sinkronisasi highlight, dan tombol pilih semua. */
  function bindStudentPicker(idPrefix) {
    const wrap = document.getElementById(idPrefix + 'Wrap');
    if (!wrap) return;
    const list = document.getElementById(idPrefix + 'List');
    const search = document.getElementById(idPrefix + 'Search');
    const countEl = document.getElementById(idPrefix + 'Count');
    const noMatch = document.getElementById(idPrefix + 'NoMatch');
    const items = [...list.querySelectorAll('.pick-item')];

    const refreshCount = () => {
      const n = items.filter(i => i.querySelector('input').checked).length;
      countEl.textContent = `${n} dipilih`;
    };
    const applyFilter = () => {
      const q = (search.value || '').trim().toLowerCase();
      let visible = 0;
      items.forEach(i => {
        const show = !q || i.dataset.hay.includes(q);
        i.classList.toggle('hidden', !show);
        if (show) visible++;
      });
      noMatch.classList.toggle('hidden', visible > 0);
    };

    if (search) search.addEventListener('input', applyFilter);
    items.forEach(i => {
      const cb = i.querySelector('input');
      cb.addEventListener('change', () => {
        i.classList.toggle('is-checked', cb.checked);
        refreshCount();
      });
    });
    wrap.querySelectorAll('[data-pick-all]').forEach(b => b.addEventListener('click', () => {
      items.filter(i => !i.classList.contains('hidden')).forEach(i => {
        const cb = i.querySelector('input');
        cb.checked = true;
        i.classList.add('is-checked');
      });
      refreshCount();
    }));
    wrap.querySelectorAll('[data-pick-none]').forEach(b => b.addEventListener('click', () => {
      items.forEach(i => {
        const cb = i.querySelector('input');
        cb.checked = false;
        i.classList.remove('is-checked');
      });
      refreshCount();
    }));
    refreshCount();
  }

  function openParentForm(container, editId) {
    const editing = editId ? DB.getUser(editId) : null;
    const RELATIONS = ['Ayah', 'Ibu', 'Wali', 'Kakak', 'Lainnya'];
    // Mentee yang dikeluarkan tidak dapat ditautkan lagi ke orang tua.
    const students = DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') !== 'Dikeluarkan');
    const selected = new Set(editing?.childIds || []);

    const body = `
      <form id="parentForm" class="form">
        <div class="form-group"><label>Nama Lengkap</label>
          <input name="name" required value="${UI.esc(editing?.name || '')}" /></div>
        <div class="form-row">
          <div class="form-group"><label>Username</label>
            <input name="username" required value="${UI.esc(editing?.username || '')}" ${editing ? 'readonly' : ''} /></div>
          <div class="form-group"><label>Email</label>
            <input type="email" name="email" value="${UI.esc(editing?.email || '')}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>No. Telepon / WhatsApp</label>
            <input name="phone" value="${UI.esc(editing?.phone || '')}" placeholder="08xxxxxxxxxx" /></div>
          <div class="form-group"><label>Hubungan</label>
            <select name="relation">
              ${RELATIONS.map(r => `<option value="${r}" ${(editing?.relation || 'Wali') === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Anak / Mentee yang Dipantau</label>
          ${studentPickerHtml(students, selected, { name: 'childIds', idPrefix: 'pf' })}
        </div>
        <div class="form-group"><label>Password ${editing ? '(kosongkan jika tidak diubah)' : ''}</label>
          <input type="password" name="password" ${editing ? '' : 'required minlength="6"'} />
          ${editing ? `<button type="button" class="btn btn-sm btn-secondary mt-1" data-pw-view="${UI.esc(editing.id)}">🔑 Lihat password saat ini</button>` : ''}</div>
        <div id="parentFormError" class="alert alert-error hidden"></div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan</button>
        </div>
      </form>`;

    UI.modal.open(editing ? 'Edit Orang Tua / Wali' : 'Tambah Orang Tua / Wali', body);
    bindStudentPicker('pf');
    bindPwView();
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
    document.getElementById('parentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const username = fd.get('username').trim();
      const err = document.getElementById('parentFormError');
      err.classList.add('hidden');
      if (!editing && DB.findUserByUsername(username)) {
        err.textContent = 'Username sudah dipakai.';
        err.classList.remove('hidden');
        return;
      }
      const childIds = fd.getAll('childIds');
      const payload = {
        name: fd.get('name').trim(),
        email: (fd.get('email') || '').trim(),
        phone: (fd.get('phone') || '').trim(),
        relation: fd.get('relation'),
        childIds
      };
      const password = fd.get('password');
      if (editing) {
        if (password) payload.password = password;
        DB.updateUser(editing.id, payload);
        UI.toast('Data orang tua diperbarui.');
      } else {
        DB.addUser(Object.assign({ id: DB.uid('u'), role: 'orangtua', username, password, status: 'Aktif' }, payload));
        DB.notifyUsers(childIds, {
          type: 'info', icon: '👨‍👩‍👦',
          title: 'Akun orang tua terhubung',
          body: `${payload.name} kini dapat memantau perkembangan belajar Anda.`,
          link: 'profile'
        });
        UI.toast('Akun orang tua dibuat.');
      }
      UI.modal.close();
      renderParents(container);
    });
  }

  function openLinkChildModal(container, parentId) {
    const parent = DB.getUser(parentId);
    const students = DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') !== 'Dikeluarkan');
    const selected = new Set(parent.childIds || []);
    const body = `
      <div class="muted small mb-2">Pilih mentee yang dapat dipantau oleh <strong>${UI.esc(parent.name)}</strong>.
      Gunakan kolom pencarian untuk menemukan mentee dengan cepat.</div>
      ${studentPickerHtml(students, selected, { name: 'cid', idPrefix: 'lk' })}
      <div class="flex-gap mt-2" style="justify-content:flex-end;">
        <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
        <button type="button" class="btn btn-primary" id="saveLinkBtn">Simpan Hubungan</button>
      </div>`;
    UI.modal.open('Hubungkan Anak', body);
    bindStudentPicker('lk');
    document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
    document.getElementById('saveLinkBtn').addEventListener('click', () => {
      const ids = [...document.querySelectorAll('#lkList input[name="cid"]:checked')].map(i => i.value);
      DB.setChildren(parentId, ids);
      // Kabari siswa yang baru dihubungkan
      const added = ids.filter(id => !selected.has(id));
      DB.notifyUsers(added, {
        type: 'info', icon: '👨‍👩‍👦',
        title: 'Akun orang tua terhubung',
        body: `${parent.name} kini dapat memantau perkembangan belajar Anda.`,
        link: 'profile'
      });
      UI.toast(`${ids.length} anak terhubung ke ${parent.name}.`);
      UI.modal.close();
      renderParents(container);
    });
  }

  /* ========== REKAPAN ========== */
  /* Rekap lengkap (tutor, siswa, kelas, subtest) ditangani oleh js/rekap.js */
  function renderRekap(container, user) {
    const me = user || (global.Dashboard && Dashboard.currentUser) || { role: 'admin' };
    if (global.Rekap) return Rekap.render(container, me);
    container.innerHTML = `<div class="empty"><div class="empty-icon">📈</div>Modul rekap tidak tersedia.</div>`;
  }

  /* ========== KEUANGAN ========== */
  /* Penyaring jenis pemasukan pada halaman Keuangan */

  function renderKeuangan(container) {
    const renderAll = () => {
      const payments = DB.getPayments();
      const expenses = DB.getExpenses();
      const salaries = DB.getSalaries();
      const income = payments.filter(p => p.status === 'lunas').reduce((s, p) => s + (p.amount || 0), 0);
      const pendingIncome = payments.filter(p => p.status !== 'lunas').reduce((s, p) => s + (p.amount || 0), 0);
      const expTotal = expenses.reduce((s, e) => s + (e.amount || 0), 0);
      const salTotal = salaries.filter(s => s.status === 'dibayar').reduce((s, p) => s + (p.amount || 0), 0);
      const expense = expTotal + salTotal;

      /* Pemasukan bimbel tidak hanya SPP: denda pelanggaran/keterlambatan dan
       * biaya lain juga masuk hitungan, jadi dirinci per jenis. */
      const byKind = DB.incomeByKind();
      const fineTotal = byKind.denda ? byKind.denda.lunas : 0;
      const fineCount = DB.getFines().length;

      container.innerHTML = `
        <div class="finance-summary">
          <div class="fin-card income"><div class="label">Pemasukan</div><div class="value">${UI.fmtRp(income)}</div></div>
          <div class="fin-card expense"><div class="label">Pengeluaran</div><div class="value">${UI.fmtRp(expense)}</div></div>
          <div class="fin-card profit"><div class="label">Laba Bersih</div><div class="value">${UI.fmtRp(income - expense)}</div></div>
          <div class="fin-card" style="border-left:4px solid var(--warning);"><div class="label">Piutang</div><div class="value" style="color:var(--warning);">${UI.fmtRp(pendingIncome)}</div></div>
        </div>

        <div class="card">
          <div class="card-header">${UI.secHead('📊', 'Rincian Pemasukan per Jenis', 'SPP, pendaftaran, denda mentee, dan pemasukan lain')}</div>
          <div class="kind-grid">
            ${DB.PAYMENT_KINDS.map(k => {
              const v = byKind[k.key] || { lunas: 0, pending: 0, count: 0 };
              return `<div class="kind-card ${k.fine ? 'is-fine' : ''}">
                <div class="kk-ic">${k.icon}</div>
                <div class="kk-body">
                  <div class="kk-nm">${UI.esc(k.label)}</div>
                  <div class="kk-val">${UI.fmtRp(v.lunas)}</div>
                  <div class="kk-sub">${v.count} transaksi${v.pending ? ` • piutang ${UI.fmtRp(v.pending)}` : ''}</div>
                </div>
              </div>`;
            }).join('')}
          </div>
          ${fineCount ? `<p class="muted small mt-1">
            Denda tercatat ${fineCount} kali dengan total ${UI.fmtRp(fineTotal)}. Alasan denda tersimpan
            pada tiap transaksi agar bisa ditelusuri.</p>` : ''}
        </div>

        <div class="subtabs">
          <button class="subtab-btn active" data-ftab="income">Pemasukan (${payments.length})</button>
          <button class="subtab-btn" data-ftab="expense">Pengeluaran (${expenses.length})</button>
          <button class="subtab-btn" data-ftab="salary">Gaji Tutor (${salaries.length})</button>
        </div>
        <div id="finBox"></div>
      `;
      container.querySelectorAll('[data-ftab]').forEach(b => b.addEventListener('click', () => {
        container.querySelectorAll('[data-ftab]').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        renderTab(b.dataset.ftab);
      }));
      renderTab('income');
    };

    const renderTab = (tab) => {
      const box = document.getElementById('finBox');
      if (tab === 'income') renderIncome(box);
      else if (tab === 'expense') renderExpense(box);
      else renderSalary(box);
    };

    const renderIncome = (box) => {
      const payments = DB.getPayments().slice().sort((a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt));
      box.innerHTML = `
        <div class="card">
          <div class="card-header">
            ${UI.secHead('💵', `Pemasukan (${payments.length})`, 'SPP, pendaftaran, denda mentee, dan pemasukan lain')}
            <button class="btn btn-primary btn-sm" id="addPayBtn">+ Tambah Pemasukan</button>
          </div>
          <div id="paySearch"></div>
        </div>
      `;
      document.getElementById('addPayBtn').addEventListener('click', () => openPaymentForm());
      const courses = DB.getCourses();
      DataSearch.mount({
        container: box.querySelector('#paySearch'),
        items: payments,
        stateKey: 'admin-fin-income',
        placeholder: 'Cari nama mentee, ID transaksi, kelas, metode, alasan denda, atau catatan…',
        fields: p => { const st = DB.getUser(p.studentId); const c = p.courseId ? DB.getCourse(p.courseId) : null;
          return [st ? st.name : '', st ? st.username : '', p.id, c ? DB.courseTitle(c) : 'Umum', DB.paymentKindMeta(DB.paymentKind(p)).label,
            p.method, p.status, p.note, p.fineReason, String(p.amount || 0), UI.fmtDate(p.paidAt || p.createdAt)]; },
        filters: [
          { key: 'kind', label: 'Semua jenis', get: p => DB.paymentKind(p), options: DB.PAYMENT_KINDS.map(k => ({ value: k.key, label: `${k.icon} ${k.label}` })) },
          { key: 'status', label: 'Semua status', get: p => p.status === 'lunas' ? 'lunas' : 'pending',
            options: [{ value: 'lunas', label: 'Lunas' }, { value: 'pending', label: 'Belum lunas' }] },
          { key: 'course', label: 'Semua kelas', get: p => p.courseId || '', options: courses.map(c => ({ value: c.id, label: DB.courseTitle(c) })) }
        ],
        dateRange: p => DB.ymdOf(p.paidAt || p.createdAt),
        sorts: [
          { key: 'new', label: 'Terbaru', cmp: (a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt) },
          { key: 'old', label: 'Terlama', cmp: (a, b) => (a.paidAt || a.createdAt) - (b.paidAt || b.createdAt) },
          { key: 'amount', label: 'Jumlah terbesar', cmp: (a, b) => (b.amount || 0) - (a.amount || 0) }
        ],
        pageSize: 20,
        empty: 'Belum ada pemasukan.',
        render: (rows, ctx) => `<div class="table-wrap"><table class="table">
            <thead><tr><th>Tanggal</th><th>Mentee</th><th>Jenis</th><th>Kelas</th><th>Jumlah</th><th>Metode</th><th>Status</th><th>Catatan</th><th>Aksi</th></tr></thead>
            <tbody>${rows.map(p => {
              const st = DB.getUser(p.studentId);
              const c = p.courseId ? DB.getCourse(p.courseId) : null;
              const k = DB.paymentKindMeta(DB.paymentKind(p));
              return `<tr>
                <td>${UI.fmtDate(p.paidAt || p.createdAt)}</td>
                <td><strong>${ctx.highlight(st ? st.name : '-')}</strong></td>
                <td><span class="badge ${k.fine ? 'badge-warning' : 'badge-info'}">${k.icon} ${UI.esc(k.label)}</span>
                  ${p.fineReason ? `<div class="muted small">${ctx.highlight(p.fineReason)}</div>` : ''}</td>
                <td>${ctx.highlight(c ? DB.courseTitle(c) : 'Umum')}</td>
                <td>${UI.fmtRp(p.amount)}</td>
                <td>${ctx.highlight(p.method || '-')}</td>
                <td>${p.status === 'lunas' ? '<span class="badge badge-success">Lunas</span>' : '<span class="badge badge-warning">' + UI.esc(p.status || '-') + '</span>'}</td>
                <td class="muted small">${ctx.highlight(p.note || '-')}</td>
                <td class="actions">
                  <button class="btn btn-sm btn-secondary" data-edit-pay="${p.id}">Edit</button>
                  <button class="btn btn-sm btn-danger" data-del-pay="${p.id}">Hapus</button>
                </td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`,
        onPaint: (res) => {
          res.querySelectorAll('[data-edit-pay]').forEach(b => b.addEventListener('click', () => openPaymentForm(b.dataset.editPay)));
          res.querySelectorAll('[data-del-pay]').forEach(b => b.addEventListener('click', () => {
            if (!UI.confirmDialog('Hapus pembayaran ini?')) return;
            DB.deletePayment(b.dataset.delPay);
            UI.toast('Pembayaran dihapus.');
            renderAll();
          }));
        }
      });
    };

    const openPaymentForm = (editId) => {
      const editing = editId ? DB.getPayment(editId) : null;
      const students = DB.getUsers().filter(u => u.role === 'siswa');
      const courses = DB.getCourses();
      const body = `
        <form id="payForm" class="form">
          <div class="form-row">
            <div class="form-group"><label>Mentee</label>
              <select name="studentId" required>
                <option value="">-- Pilih Mentee --</option>
                ${students.map(s => `<option value="${s.id}" ${editing?.studentId === s.id ? 'selected' : ''}>${UI.esc(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Kelas (opsional)</label>
              <select name="courseId">
                <option value="">-- Pembayaran Umum --</option>
                ${courses.map(c => `<option value="${c.id}" ${editing?.courseId === c.id ? 'selected' : ''}>${UI.esc(c.title)} (${UI.fmtRp(c.price || 0)})</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label for="payKind">Jenis Pemasukan</label>
              <select name="kind" id="payKind">
                ${DB.PAYMENT_KINDS.map(k => `<option value="${k.key}" ${DB.paymentKind(editing || {}) === k.key ? 'selected' : ''}>${k.icon} ${UI.esc(k.label)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Jumlah (Rp)</label>
              <input name="amount" type="number" min="0" required value="${editing?.amount || 0}" /></div>
          </div>

          <div class="form-group ${DB.paymentKind(editing || {}) === 'denda' ? '' : 'hidden'}" id="payFineBox">
            <label for="payFine">Alasan Denda</label>
            <select name="fineReason" id="payFine">
              ${DB.FINE_REASONS.map(r => `<option value="${UI.esc(r)}" ${editing && editing.fineReason === r ? 'selected' : ''}>${UI.esc(r)}</option>`).join('')}
            </select>
            <input name="fineReasonOther" id="payFineOther" class="mt-1 hidden"
                   placeholder="Tulis alasan denda" value="${UI.esc(editing && !DB.FINE_REASONS.includes(editing.fineReason || '') ? (editing.fineReason || '') : '')}" />
            <div class="muted small">Alasan ini tercatat pada transaksi agar denda dapat ditelusuri.</div>
          </div>

          <div class="form-row">
            <div class="form-group"><label>Metode</label>
              <select name="method">
                ${['transfer', 'cash', 'qris', 'lainnya'].map(m => `<option value="${m}" ${editing?.method === m ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Tanggal</label>
              <input name="paidAt" type="date" required value="${UI.toDateInput(editing?.paidAt || Date.now())}" /></div>
          </div>
          <div class="form-group"><label>Status</label>
            <select name="status">
              ${['lunas', 'pending', 'dibatalkan'].map(s => `<option value="${s}" ${editing?.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Catatan</label>
            <input name="note" value="${UI.esc(editing?.note || '')}" /></div>
          <div class="flex-gap" style="justify-content:flex-end;">
            <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`;
      UI.modal.open(editing ? 'Edit Pemasukan' : 'Tambah Pemasukan', body);
      document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());

      // Alasan denda hanya relevan untuk jenis "denda"
      const kindEl = document.getElementById('payKind');
      const fineBox = document.getElementById('payFineBox');
      const fineSel = document.getElementById('payFine');
      const fineOther = document.getElementById('payFineOther');
      const syncFine = () => {
        const isFine = kindEl.value === 'denda';
        fineBox.classList.toggle('hidden', !isFine);
        fineOther.classList.toggle('hidden', !(isFine && fineSel.value === 'Lainnya'));
      };
      kindEl.addEventListener('change', syncFine);
      fineSel.addEventListener('change', syncFine);
      syncFine();
      document.getElementById('payForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const kind = fd.get('kind') || 'spp';
        const payload = {
          studentId: fd.get('studentId'),
          courseId: fd.get('courseId') || null,
          kind,
          amount: Number(fd.get('amount')),
          method: fd.get('method'),
          status: fd.get('status'),
          note: fd.get('note').trim(),
          paidAt: new Date(fd.get('paidAt')).getTime()
        };
        if (kind === 'denda') {
          const picked = fd.get('fineReason') || '';
          payload.fineReason = picked === 'Lainnya'
            ? (String(fd.get('fineReasonOther') || '').trim() || 'Lainnya')
            : picked;
          if (!payload.fineReason) { UI.toast('Pilih atau tulis alasan denda.', 'error'); return; }
        } else {
          payload.fineReason = null;
        }
        if (editing) DB.updatePayment(editing.id, payload);
        else DB.addPayment(payload);
        UI.toast('Pembayaran disimpan.');
        UI.modal.close();
        renderAll();
      });
    };

    const renderExpense = (box) => {
      const expenses = DB.getExpenses().slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      box.innerHTML = `
        <div class="card">
          <div class="card-header"><h3>Pengeluaran Operasional (${expenses.length})</h3>
            <button class="btn btn-primary btn-sm" id="addExBtn">+ Tambah Pengeluaran</button></div>
          <div id="exSearch"></div>
        </div>
      `;
      document.getElementById('addExBtn').addEventListener('click', () => openExpenseForm());
      DataSearch.mount({
        container: box.querySelector('#exSearch'),
        items: expenses,
        stateKey: 'admin-fin-expense',
        placeholder: 'Cari kategori, catatan, atau jumlah…',
        fields: e => [e.category, e.note, e.id, String(e.amount || 0), e.date, UI.fmtYMD(e.date)],
        filters: [{ key: 'cat', label: 'Semua kategori', get: e => e.category || '',
          options: [...new Set(expenses.map(e => e.category).filter(Boolean))].map(v => ({ value: v, label: v })) }],
        dateRange: e => e.date,
        sorts: [
          { key: 'new', label: 'Terbaru', cmp: (a, b) => (b.date || '').localeCompare(a.date || '') },
          { key: 'amount', label: 'Jumlah terbesar', cmp: (a, b) => (b.amount || 0) - (a.amount || 0) }
        ],
        pageSize: 20,
        empty: 'Belum ada pengeluaran.',
        render: (rows, ctx) => `<div class="table-wrap"><table class="table">
            <thead><tr><th>Tanggal</th><th>Kategori</th><th>Jumlah</th><th>Catatan</th><th>Aksi</th></tr></thead>
            <tbody>${rows.map(e => `<tr>
              <td>${UI.fmtYMD(e.date)}</td>
              <td><span class="badge badge-info">${ctx.highlight(e.category)}</span></td>
              <td>${UI.fmtRp(e.amount)}</td>
              <td class="muted small">${ctx.highlight(e.note || '-')}</td>
              <td class="actions">
                <button class="btn btn-sm btn-secondary" data-edit-ex="${e.id}">Edit</button>
                <button class="btn btn-sm btn-danger" data-del-ex="${e.id}">Hapus</button>
              </td>
            </tr>`).join('')}</tbody>
          </table></div>`,
        onPaint: (res) => {
          res.querySelectorAll('[data-edit-ex]').forEach(b => b.addEventListener('click', () => openExpenseForm(b.dataset.editEx)));
          res.querySelectorAll('[data-del-ex]').forEach(b => b.addEventListener('click', () => {
            if (!UI.confirmDialog('Hapus pengeluaran ini?')) return;
            DB.deleteExpense(b.dataset.delEx);
            UI.toast('Pengeluaran dihapus.');
            renderAll();
          }));
        }
      });
    };

    const openExpenseForm = (editId) => {
      const editing = editId ? DB.getExpenses().find(x => x.id === editId) : null;
      const body = `
        <form id="exForm" class="form">
          <div class="form-row">
            <div class="form-group"><label>Kategori</label>
              <input name="category" required value="${UI.esc(editing?.category || '')}" placeholder="Operasional, Logistik, dll" /></div>
            <div class="form-group"><label>Jumlah (Rp)</label>
              <input name="amount" type="number" min="0" required value="${editing?.amount || 0}" /></div>
          </div>
          <div class="form-group"><label>Tanggal</label>
            <input name="date" type="date" required value="${editing?.date || UI.todayYMD()}" /></div>
          <div class="form-group"><label>Catatan</label>
            <input name="note" value="${UI.esc(editing?.note || '')}" /></div>
          <div class="flex-gap" style="justify-content:flex-end;">
            <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`;
      UI.modal.open(editing ? 'Edit Pengeluaran' : 'Tambah Pengeluaran', body);
      document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
      document.getElementById('exForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
          category: fd.get('category').trim(),
          amount: Number(fd.get('amount')),
          date: fd.get('date'),
          note: fd.get('note').trim()
        };
        if (editing) DB.updateExpense(editing.id, payload);
        else DB.addExpense(payload);
        UI.toast('Pengeluaran disimpan.');
        UI.modal.close();
        renderAll();
      });
    };

    const renderSalary = (box) => {
      const salaries = DB.getSalaries().slice().sort((a, b) => (b.period || '').localeCompare(a.period || ''));
      const gurus = DB.getUsers().filter(u => u.role === 'guru');
      box.innerHTML = `
        <div class="card">
          <div class="card-header"><h3>Gaji / Honor Tutor (${salaries.length})</h3>
            <button class="btn btn-primary btn-sm" id="addSalBtn">+ Catat Gaji</button></div>
          <div id="salSearch"></div>
        </div>
      `;
      document.getElementById('addSalBtn').addEventListener('click', () => openSalaryForm());
      DataSearch.mount({
        container: box.querySelector('#salSearch'),
        items: salaries,
        stateKey: 'admin-fin-salary',
        placeholder: 'Cari nama tutor, periode, atau catatan…',
        fields: x => { const g = DB.getUser(x.teacherId); return [g ? g.name : '', g ? g.username : '', x.period, x.status, x.note, String(x.amount || 0)]; },
        filters: [
          { key: 'teacher', label: 'Semua tutor', get: x => x.teacherId, options: gurus.map(g => ({ value: g.id, label: g.name })) },
          { key: 'status', label: 'Semua status', get: x => x.status === 'dibayar' ? 'dibayar' : 'pending',
            options: [{ value: 'dibayar', label: 'Dibayar' }, { value: 'pending', label: 'Pending' }] },
          { key: 'period', label: 'Semua periode', get: x => x.period || '',
            options: [...new Set(salaries.map(x => x.period).filter(Boolean))].map(v => ({ value: v, label: v })) }
        ],
        sorts: [
          { key: 'new', label: 'Periode terbaru', cmp: (a, b) => (b.period || '').localeCompare(a.period || '') },
          { key: 'amount', label: 'Jumlah terbesar', cmp: (a, b) => (b.amount || 0) - (a.amount || 0) }
        ],
        pageSize: 20,
        empty: 'Belum ada data gaji.',
        render: (rows, ctx) => `<div class="table-wrap"><table class="table">
            <thead><tr><th>Periode</th><th>Tutor</th><th>Jumlah</th><th>Status</th><th>Dibayar</th><th>Catatan</th><th>Aksi</th></tr></thead>
            <tbody>${rows.map(x => {
              const g = DB.getUser(x.teacherId);
              return `<tr>
                <td>${ctx.highlight(x.period)}</td>
                <td><strong>${ctx.highlight(g ? g.name : '-')}</strong></td>
                <td>${UI.fmtRp(x.amount)}</td>
                <td>${x.status === 'dibayar' ? '<span class="badge badge-success">Dibayar</span>' : '<span class="badge badge-warning">Pending</span>'}</td>
                <td>${x.status === 'dibayar' ? UI.fmtDate(x.paidAt) : '-'}</td>
                <td class="muted small">${ctx.highlight(x.note || '-')}</td>
                <td class="actions">
                  <button class="btn btn-sm btn-secondary" data-edit-sal="${x.id}">Edit</button>
                  <button class="btn btn-sm btn-danger" data-del-sal="${x.id}">Hapus</button>
                </td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`,
        onPaint: (res) => {
          res.querySelectorAll('[data-edit-sal]').forEach(b => b.addEventListener('click', () => openSalaryForm(b.dataset.editSal)));
          res.querySelectorAll('[data-del-sal]').forEach(b => b.addEventListener('click', () => {
            if (!UI.confirmDialog('Hapus data gaji ini?')) return;
            DB.deleteSalary(b.dataset.delSal);
            UI.toast('Gaji dihapus.');
            renderAll();
          }));
        }
      });
    };

    const openSalaryForm = (editId) => {
      const editing = editId ? DB.getSalaries().find(x => x.id === editId) : null;
      const gurus = DB.getUsers().filter(u => u.role === 'guru');
      const periodDefault = editing?.period || DB.periodKey(new Date());
      const body = `
        <form id="salForm" class="form">
          <div class="form-row">
            <div class="form-group"><label>Tutor</label>
              <select name="teacherId" required id="salTeacher">
                <option value="">-- Pilih Tutor --</option>
                ${gurus.map(g => `<option value="${g.id}" data-rate="${g.salaryRate || 0}" ${editing?.teacherId === g.id ? 'selected' : ''}>${UI.esc(g.name)} (${UI.fmtRp(g.salaryRate || 0)}/bln)</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Periode (YYYY-MM)</label>
              <input name="period" required value="${UI.esc(periodDefault)}" placeholder="2026-05" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Jumlah (Rp)</label>
              <input name="amount" type="number" min="0" required value="${editing?.amount || 0}" id="salAmount" /></div>
            <div class="form-group"><label>Status</label>
              <select name="status">
                ${['pending', 'dibayar'].map(s => `<option value="${s}" ${editing?.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Tanggal Bayar</label>
              <input name="paidAt" type="date" value="${UI.toDateInput(editing?.paidAt || Date.now())}" /></div>
            <div class="form-group"><label>Catatan</label>
              <input name="note" value="${UI.esc(editing?.note || '')}" /></div>
          </div>
          <div class="flex-gap" style="justify-content:flex-end;">
            <button type="button" class="btn btn-secondary" id="cancelBtn">Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`;
      UI.modal.open(editing ? 'Edit Gaji Tutor' : 'Catat Gaji Tutor', body);
      document.getElementById('cancelBtn').addEventListener('click', () => UI.modal.close());
      // Auto-fill amount from teacher's salaryRate
      const teacherSel = document.getElementById('salTeacher');
      const amountInp = document.getElementById('salAmount');
      teacherSel.addEventListener('change', (e) => {
        const rate = e.target.selectedOptions[0]?.dataset.rate;
        if (rate && (!editing || !amountInp.value || amountInp.value === '0')) amountInp.value = rate;
      });
      document.getElementById('salForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
          teacherId: fd.get('teacherId'),
          period: fd.get('period').trim(),
          amount: Number(fd.get('amount')),
          status: fd.get('status'),
          paidAt: new Date(fd.get('paidAt')).getTime(),
          note: fd.get('note').trim()
        };
        if (editing) DB.updateSalary(editing.id, payload);
        else DB.addSalary(payload);
        UI.toast('Gaji disimpan.');
        UI.modal.close();
        renderAll();
      });
    };

    renderAll();
  }

  global.AdminPanel = { render, openUserForm, openCourseForm: openAdminCourseForm };
})(window);
