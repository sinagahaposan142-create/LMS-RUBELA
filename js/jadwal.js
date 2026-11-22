/* ===== LMS Rubela - Jadwal Kelas, War Jadwal & Rencana Materi =====
 * Satu modul untuk seluruh peran:
 *
 *  - renderJadwalPage(container, user)        Admin & Tutor: Hari Ini, Akan Datang,
 *                                              War Jadwal, Rencana Materi, Selesai
 *  - renderStudentSchedule(container, user)   Mentee & orang tua (baca-saja)
 *  - courseScheduleCardHtml(course, user)     kartu jadwal di halaman detail kelas
 *
 * Aturan pertemuan:
 *  - Setiap pertemuan berlangsung 90 menit (DB.PLAN_MINUTES). Tutor cukup memilih
 *    jam mulai; jam selesai dihitung otomatis.
 *  - Satu pertemuan boleh diajar lebih dari satu tutor (teacherIds). Hanya tutor
 *    pertemuan itu atau admin yang dapat mengubah rencana & presensinya.
 *  - Pertemuan pindah sendiri ke "Selesai" begitu jam selesainya lewat.
 *  - Materi pertemuan diambil dari Rencana Materi (minggu ke-n) kelas tersebut.
 */
(function (global) {

  const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const STATUS_FLAG = { fixed: '✔', cancelled: '✕', changed: '↻', draft: '•' };
  const STATUS_OPTION = {
    draft: 'Rencana (belum divalidasi)', fixed: 'Fix (sudah divalidasi)',
    changed: 'Diubah (jadwal bergeser)', cancelled: 'Dibatalkan'
  };

  /* Keadaan halaman yang bertahan saat halaman digambar ulang (per pengguna). */
  const pageTab = {};
  const warState = {};
  const scheduleTab = {};

  function esc(s) { return UI.esc(s); }
  function emptyState(msg, icon) {
    return `<div class="empty"><div class="empty-icon">${icon || '🗓️'}</div>${esc(msg)}</div>`;
  }
  const byDateTime = (a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));

  /* =====================================================================
   * LABEL & HAK AKSES
   * ===================================================================*/

  /** Kelas yang boleh dikelola pengguna ini. */
  function coursesFor(user) {
    return user.role === 'admin' ? DB.getCourses() : DB.getCoursesByTeacher(user.id);
  }

  /** Rencana yang terlihat di halaman Jadwal: admin semua; tutor kelasnya + pertemuan yang ia ajar. */
  function visiblePlans(user) {
    if (user.role === 'admin') return DB.getClassPlans();
    const ids = new Set(DB.getCoursesByTeacher(user.id).map(c => c.id));
    return DB.getClassPlans().filter(p => ids.has(p.courseId) || DB.planTeacherIds(p).includes(user.id));
  }

  /** Label kelas: "11-A • PK" + "bersama Bu Maria, Pak Budi +3". */
  function courseRowLabel(course) {
    const st = DB.subtestByName(course.subtest);
    const mains = (course.mainClasses || []).join(', ');
    const n = DB.courseTeachers(course).length;
    const sub = st ? st.short : (course.subtest || course.category || 'Kelas');
    return {
      main: [mains, sub].filter(Boolean).join(' • '),
      sub: n ? 'bersama ' + DB.courseTutorsShort(course, 2) : 'belum ada tutor',
      icon: st ? st.icon : '📘'
    };
  }
  function subShort(course) {
    const st = course ? DB.subtestByName(course.subtest) : null;
    return st ? st.short : (course ? (course.subtest || '-') : '-');
  }
  /** "11-A PU" — label ringkas untuk chip. */
  function compactLabel(course) {
    return course ? `${(course.mainClasses || [])[0] || ''} ${subShort(course)}`.trim() : '-';
  }

  /** "Bu Maria Simbolon" → "Bu Maria". */
  function shortName(name) {
    return String(name || '').trim().split(/\s+/).slice(0, 2).join(' ');
  }
  /** Nama tutor pertemuan. short: "Bu Maria +1". */
  function tutorLabel(pl, short) {
    const list = DB.planTeachers(pl);
    if (!list.length) return short ? '' : 'Tutor belum ditentukan';
    if (short) return shortName(list[0].name) + (list.length > 1 ? ' +' + (list.length - 1) : '');
    return list.map(u => u.name).join(' & ');
  }
  function lockText(pl) {
    const names = DB.planTeacherNames(pl, ', ');
    return `Pertemuan ini hanya dapat diubah oleh ${names || 'tutor yang ditugaskan'} atau admin.`;
  }

  function statusBadge(status) {
    const meta = (DB.PLAN_STATUS && DB.PLAN_STATUS[status]) || { label: status, badge: 'badge-gray' };
    return `<span class="badge ${meta.badge}">${esc(meta.label)}</span>`;
  }

  /** Tautan rapat efektif: milik rencana, jatuh ke tautan kelas. */
  function meetingLinkOf(plan, course) {
    return (plan && plan.meetingLink) || (course && course.meetingLink) || '';
  }

  /** "19:20" → "19.20" (format jam Indonesia). */
  function fmtTime(t) { return String(t || '').replace(':', '.'); }
  function planEnd(pl) { return pl.endTime || DB.planEndFor(pl.time); }
  function planTimeLabel(pl) { return pl.time ? fmtTime(pl.time) + '–' + fmtTime(planEnd(pl)) : '--.--'; }
  function shortDate(ymd) {
    const [, m, d] = String(ymd).split('-').map(Number);
    return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
  }

  /** "Minggu ke-3" untuk pertemuan (dari rencana materi yang ditautkan, atau tanggal). */
  function weekOfPlan(pl) {
    const mp = pl.materialPlanId ? DB.getMaterialPlan(pl.materialPlanId) : null;
    if (mp) return Number(mp.week);
    return DB.courseWeekOf(DB.getCourse(pl.courseId), pl.date);
  }

  /** Penjaga di setiap aksi (bukan hanya saat menggambar), selaras dengan aturan server. */
  function guardPlan(user, planId) {
    const pl = DB.getClassPlan(planId);
    if (!pl) { UI.toast('Pertemuan tidak ditemukan.', 'error'); return null; }
    if (DB.canManagePlan(user, pl)) return pl;
    UI.toast(lockText(pl), 'error');
    return null;
  }

  /** Bagi rencana menurut fase waktu: hari ini (belum selesai), akan datang, selesai. */
  function splitPlans(plans) {
    const now = DB.nowParts();
    const out = { today: [], upcoming: [], past: [], live: 0 };
    plans.forEach(p => {
      const ph = DB.planPhase(p, now);
      if (ph === 'ended') out.past.push(p);
      else if (ph === 'upcoming') out.upcoming.push(p);
      else { out.today.push(p); if (ph === 'live' && p.status !== 'cancelled') out.live++; }
    });
    out.today.sort(byDateTime);
    out.upcoming.sort(byDateTime);
    out.past.sort((a, b) => byDateTime(b, a));
    return out;
  }

  /**
   * Pindahkan pertemuan ke "Selesai" secara otomatis: tiap 30 detik fase
   * pertemuan diperiksa; bila ada yang berubah, halaman digambar ulang —
   * ditunda selama pengguna sedang mengisi formulir atau membuka dialog.
   */
  let phaseTimer = null;
  function watchPhases(container, getPlans, repaint) {
    clearInterval(phaseTimer);
    const sig = () => { const s = splitPlans(getPlans()); return [s.today.length, s.upcoming.length, s.past.length, s.live].join('/'); };
    let last = sig();
    phaseTimer = setInterval(() => {
      if (!container.isConnected) { clearInterval(phaseTimer); phaseTimer = null; return; }
      const now = sig();
      if (now === last || document.hidden || isBusy(container)) return;
      last = now;
      repaint();
    }, 30000);
  }
  function isBusy(container) {
    if (UI.modal.isOpen() || document.querySelector('details.act-menu[open]')) return true;
    const a = document.activeElement;
    return !!(a && container.contains(a) && a.matches('input, textarea, select, [contenteditable]'));
  }

  /** Kelas dikelompokkan per kelas utama (kelas yang memuat beberapa kelas utama tampil di tiap kelompok). */
  function groupByMainClass(courses) {
    const order = DB.getMainClasses();
    const map = new Map();
    courses.forEach(c => {
      const mains = (c.mainClasses || []).length ? c.mainClasses : ['—'];
      mains.forEach(m => { if (!map.has(m)) map.set(m, []); map.get(m).push(c); });
    });
    const rank = (m) => { const i = order.indexOf(m); return m === '—' ? 1e6 : (i < 0 ? 1e5 : i); };
    return [...map.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
      .map(([name, list]) => ({ name, courses: list.slice().sort((a, b) => DB.subtestOrder(a.subtest) - DB.subtestOrder(b.subtest)) }));
  }
  /** <option> kelas dikelompokkan per kelas utama (tiap kelas sekali saja). */
  function courseOptionsHtml(courses, selectedId) {
    const seen = new Set();
    return groupByMainClass(courses).map(g => {
      const opts = g.courses.filter(c => !seen.has(c.id)).map(c => {
        seen.add(c.id);
        return `<option value="${esc(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${esc(DB.courseTitle(c))}</option>`;
      }).join('');
      return opts ? `<optgroup label="${esc(g.name === '—' ? 'Tanpa kelas utama' : g.name)}">${opts}</optgroup>` : '';
    }).join('');
  }

  /* =====================================================================
   * SINKRONISASI KE HALAMAN KELAS & KALENDER
   * ===================================================================*/

  /**
   * Rencana kelas yang relevan untuk seorang pengguna pada rentang tanggal.
   * Admin melihat semua, tutor kelas yang diampunya & pertemuan yang ia ajar,
   * mentee kelas yang diikutinya, orang tua gabungan kelas anak-anaknya.
   */
  function plansForUser(user, from, to) {
    if (!user) return [];
    const inRange = (p) => (!from || p.date >= from) && (!to || p.date <= to);
    if (user.role === 'admin' || user.role === 'guru') return visiblePlans(user).filter(inRange);
    if (user.role === 'siswa') return DB.getClassPlansForStudent(user.id).filter(inRange);
    if (user.role === 'orangtua') {
      const seen = new Set();
      const out = [];
      (DB.getChildren(user.id) || []).forEach(child => {
        DB.getClassPlansForStudent(child.id).forEach(p => {
          if (!inRange(p) || seen.has(p.id)) return;
          seen.add(p.id);
          out.push(Object.assign({}, p, { __childName: child.name }));
        });
      });
      return out;
    }
    return [];
  }

  /**
   * Kartu "Jadwal & Kesiapan Materi" di halaman detail kelas: pertemuan hari
   * ini/berikutnya, tutornya, materinya, dan kesiapan bahan ajar.
   */
  function courseScheduleCardHtml(course, user, opts) {
    const o = opts || {};
    const now = DB.nowParts();
    const open = DB.getClassPlansByCourse(course.id).filter(p => DB.planPhase(p, now) !== 'ended').sort(byDateTime);
    const todayPlans = open.filter(p => p.date === now.ymd);
    const upcoming = open.filter(p => p.date > now.ymd).slice(0, 3);
    const week = DB.courseWeekOf(course, now.ymd);
    const weekPlan = DB.materialPlanForDate(course.id, now.ymd);

    const counts = [
      ['📄', DB.getMaterialsByCourse(course.id).length, 'materi'],
      ['📘', DB.getModulesByCourse(course.id).length, 'modul'],
      ['🎥', DB.getRecordingsByCourse(course.id).length, 'rekaman'],
      ['📝', DB.getAssignmentsByCourse(course.id).length, 'tugas'],
      ['🖥️', DB.getCbtsByCourse(course.id).length, 'CBT']
    ];

    const rowFor = (pl, isToday) => {
      const link = meetingLinkOf(pl, course);
      const ahead = DB.planDaysAhead(pl.date);
      const live = DB.planPhase(pl, now) === 'live';
      const tutors = tutorLabel(pl);
      return `<div class="cs-row ${isToday ? 'is-today' : ''} ${pl.status === 'cancelled' ? 'is-cancelled' : ''}">
        <div class="cs-date">
          <span class="cs-d">${esc(shortDate(pl.date))}</span>
          <span class="cs-h">${live ? 'berlangsung' : (isToday ? 'hari ini' : (ahead > 0 ? 'H-' + ahead : ''))}</span>
        </div>
        <div class="cs-body">
          <div class="cs-topic">${pl.topic ? esc(pl.topic) : '<span class="muted">Materi belum diisi tutor</span>'}</div>
          <div class="cs-meta">
            <span>⏰ ${esc(planTimeLabel(pl))}</span>
            <span>👤 ${esc(tutors)}</span>
            ${statusBadge(pl.status)}
          </div>
        </div>
        ${isToday && link && pl.status === 'fixed'
          ? `<a class="btn btn-sm btn-primary" href="${esc(link)}" target="_blank" rel="noopener noreferrer">🎥 Masuk Kelas</a>`
          : ''}
      </div>`;
    };

    return `
      <div class="card course-sched">
        <div class="card-header">
          ${UI.secHead('🗓️', 'Jadwal Kelas & Kesiapan Materi', week ? `minggu ke-${week}${weekPlan ? ' • ' + DB.materialPlanLabel(weekPlan) : ''}` : 'tersinkron dengan War Jadwal Kelas')}
          ${o.linkToJadwal ? `<button type="button" class="btn btn-sm btn-secondary" id="csGoJadwal">Buka Jadwal Kelas →</button>` : ''}
        </div>
        <div class="cs-list">
          ${todayPlans.length
            ? todayPlans.map(p => rowFor(p, true)).join('')
            : `<div class="cs-row is-empty">
                 <div class="cs-date"><span class="cs-d">Hari ini</span></div>
                 <div class="cs-body"><div class="cs-topic muted">Tidak ada pertemuan yang belum selesai hari ini.</div>
                   <div class="cs-meta">Jadwal rutin: ${esc(DB.courseScheduleLabel(course))}</div></div>
               </div>`}
          ${upcoming.map(p => rowFor(p, false)).join('')}
        </div>
        <div class="cs-ready">
          ${counts.map(([ic, n, label]) => `<span class="cs-chip ${n ? 'ok' : ''}">${ic} ${n} ${label}</span>`).join('')}
        </div>
      </div>`;
  }

  /* =====================================================================
   * FORM PERTEMUAN
   * ===================================================================*/
  function tutorPickerHtml(course, selected) {
    const tutors = DB.courseTeachers(course);
    if (!tutors.length) return '<p class="muted small pf-none">Kelas ini belum punya tutor. Tetapkan tutor lewat menu Semua Kelas.</p>';
    const sel = new Set(selected || []);
    return `<div class="pf-tutors">${tutors.map(t => `
      <label class="pf-tutor"><input type="checkbox" name="teacherIds" value="${esc(t.id)}" ${sel.has(t.id) ? 'checked' : ''} />
        <span class="pf-tutor-av" aria-hidden="true">${esc(UI.initials(t.name))}</span><span class="pf-tutor-name">${esc(t.name)}</span></label>`).join('')}</div>`;
  }
  function defaultTutors(course, user) {
    const ids = DB.courseTeacherIds(course);
    if (user.role === 'guru' && ids.includes(user.id)) return [user.id];
    return ids.slice(0, 1);
  }
  /** Cocokkan nama materi dengan pilihan materi kelas (Rencana Materi, lalu Materi & Sub Materi) → { topicId, materialPlanId }. */
  function materialRef(courseId, topic) {
    const t = String(topic || '').trim().toLowerCase();
    const list = t ? DB.materialChoices(courseId) : [];
    const hit = list.find(m => m.label.toLowerCase() === t) || list.find(m => m.kind === 'plan' && m.name.toLowerCase() === t);
    return { topicId: (hit && hit.topicId) || null, materialPlanId: (hit && hit.planId) || null };
  }

  /** Jam kosong terdekat (langkah 10 menit) pada hari yang sama. */
  function suggestFreeSlot(d, extra) {
    const w = DB.planWindow(d);
    if (!w) return null;
    const last = 24 * 60 - 1 - DB.PLAN_MINUTES;
    for (let start = w.start + 10; start <= last; start += 10) {
      const time = DB.minutesToTime(start);
      const cand = Object.assign({}, d, { time, endTime: DB.planEndFor(time) });
      if (!DB.planConflicts(cand, { extra }).length) return cand;
    }
    return null;
  }

  function openPlanForm(opts, onDone) {
    const o = opts || {};
    const user = o.user;
    const editing = o.planId ? DB.getClassPlan(o.planId) : null;
    const courses = coursesFor(user);
    let courseId = editing ? editing.courseId : (o.courseId || (courses[0] && courses[0].id));
    let course = DB.getCourse(courseId);
    if (!course) { UI.toast(courses.length ? 'Kelas tidak ditemukan.' : 'Belum ada kelas untuk dijadwalkan.', 'error'); return; }
    if (editing && !DB.canManagePlan(user, editing)) { UI.toast(lockText(editing), 'info'); return; }

    const today = DB.nowParts().ymd;
    // Mode "Catat kelas terlaksana" (khusus admin): pertemuan yang sudah berlangsung tetapi belum masuk jadwal.
    const canBackfill = user.role === 'admin' && !editing;
    const backfill = canBackfill && !!o.backfill;
    const yesterday = DB.ymdOf(new Date(today + 'T12:00:00').getTime() - 86400000);
    const date = editing ? editing.date : (backfill ? (o.date && o.date <= today ? o.date : yesterday) : (o.date && o.date >= today ? o.date : today));
    const time = editing ? editing.time : ((course.schedule || {}).time || '19:00');
    const settings = DB.getSettings();
    const statuses = backfill ? ['fixed'] : ['draft', 'fixed', 'changed'].concat(editing && editing.status === 'cancelled' ? ['cancelled'] : []);
    const curStatus = editing ? editing.status : (backfill ? 'fixed' : 'draft');
    let autoTopic = '';
    let topic = editing ? (editing.topic || '') : '';
    if (!editing) {
      const mp = DB.materialPlanForDate(course.id, date);
      if (mp) { topic = DB.materialPlanLabel(mp); autoTopic = topic; }
    }
    const banner = (c) => {
      const lbl = courseRowLabel(c);
      return `<span class="pf-course-ic" aria-hidden="true">${lbl.icon}</span>
        <span><strong>${esc(lbl.main)}</strong><span class="muted small"> ${esc(lbl.sub)}</span>
        <span class="pf-course-sched">Jadwal rutin: ${esc(DB.courseScheduleLabel(c))}</span></span>`;
    };

    const body = `
      <form id="planForm" class="form pf-form ${backfill ? 'is-backfill' : ''}" novalidate>
        ${canBackfill ? `<div class="pf-mode" role="radiogroup" aria-label="Jenis pencatatan">
          <button type="button" role="radio" aria-checked="${!backfill}" class="pf-mode-btn ${backfill ? '' : 'is-on'}" data-pf-mode="plan"><strong>🗓️ Jadwalkan</strong><small>pertemuan yang akan datang</small></button>
          <button type="button" role="radio" aria-checked="${backfill}" class="pf-mode-btn ${backfill ? 'is-on' : ''}" data-pf-mode="backfill"><strong>🕘 Catat kelas terlaksana</strong><small>sudah berlangsung, belum tercatat</small></button>
        </div>` : ''}
        ${backfill ? `<div class="pf-backfill-note">Pertemuan dicatat dengan status <strong>Fix (terlaksana)</strong> dan tanda "dicatat admin". Mentee tidak menerima notifikasi jadwal;
          tutor pengajar diberi tahu untuk mengisi presensinya. Setelah disimpan, lembar presensi sesi ini langsung terbuka.</div>` : ''}
        <div class="pf-course" id="pfBanner">${banner(course)}</div>

        ${!editing && courses.length > 1 ? `
        <div class="form-group"><label for="pfCourse">Kelas</label>
          <select name="courseId" id="pfCourse">${courseOptionsHtml(courses, courseId)}</select>
        </div>` : ''}

        <div class="form-row">
          <div class="form-group"><label for="pfDate">Tanggal</label>
            <input id="pfDate" name="date" type="date" required value="${esc(date)}" ${editing ? '' : (backfill ? `max="${today}"` : `min="${today}"`)} /></div>
          <div class="form-group"><label for="pfTime">Jam mulai</label>
            <div class="pf-time">
              <input id="pfTime" name="time" type="time" required step="300" max="22:29" value="${esc(time)}" />
              <span class="pf-end" id="pfEnd" aria-live="polite"></span>
            </div>
            <div class="pf-quick" id="pfQuick"></div>
          </div>
        </div>
        <p class="pf-rule">Setiap pertemuan berlangsung <strong>${DB.PLAN_MINUTES} menit</strong>; jam selesai terisi otomatis.</p>
        <div id="pfClash" class="pf-clash" aria-live="polite"></div>

        <fieldset class="form-group pf-fs">
          <legend>Tutor pengajar <span class="muted small">boleh lebih dari satu</span></legend>
          <div id="pfTutorBox">${tutorPickerHtml(course, editing ? DB.planTeacherIds(editing) : defaultTutors(course, user))}</div>
          <p class="muted small pf-hint" id="pfTutorHint"></p>
        </fieldset>

        <div class="form-group"><label for="pfTopic">Materi</label>
          <input id="pfTopic" name="topic" maxlength="200" autocomplete="off" required
                 value="${esc(topic)}" placeholder="Pilih dari Rencana Materi atau ketik nama materi" />
          <div class="pf-mat" id="pfMat"></div>
        </div>

        <div class="form-group"><label for="pfLink">Tautan Zoom / Google Meet</label>
          <input id="pfLink" name="meetingLink" type="url" maxlength="300" value="${esc(editing ? (editing.meetingLink || '') : (course.meetingLink || ''))}"
                 placeholder="https://meet.google.com/xxx-xxxx-xxx" />
          <p class="muted small pf-hint">Dipakai tombol "Masuk Kelas" di agenda mentee dan orang tua.</p>
        </div>

        <div class="form-group" ${backfill ? 'hidden' : ''}><label for="pfStatus">Status</label>
          <select name="status" id="pfStatus">
            ${statuses.map(s => `<option value="${s}" ${s === curStatus ? 'selected' : ''}>${STATUS_OPTION[s]}</option>`).join('')}
          </select>
          <p class="muted small pf-hint" id="pfStatusHint"></p>
        </div>
        ${backfill ? `<div class="form-group"><label for="pfBackReason">Alasan dicatat belakangan <span class="muted small">(opsional)</span></label>
          <input id="pfBackReason" maxlength="200" placeholder="mis. kelas pengganti mendadak, jadwal lupa diisi" /></div>` : ''}
        ${editing && editing.backfill ? `<p class="pf-backfill-tag">🕘 Dicatat admin setelah terlaksana${editing.backfill.reason ? ' — ' + esc(editing.backfill.reason) : ''}</p>` : ''}

        <div class="form-group"><label for="pfNote">Catatan <span class="muted small">(opsional)</span></label>
          <textarea id="pfNote" name="note" rows="2" maxlength="1000" placeholder="mis. ruang berubah, bahan yang perlu disiapkan">${esc(editing ? (editing.note || '') : '')}</textarea></div>

        <div class="pf-actions">
          <div class="pf-actions-l">${editing ? `
            <button type="button" class="btn btn-ghost pf-danger" id="pfDelete">Hapus</button>
            ${editing.status !== 'cancelled' ? '<button type="button" class="btn btn-ghost" id="pfCancelPlan">Batalkan pertemuan</button>' : ''}` : ''}
          </div>
          <div class="pf-actions-r">
            <button type="button" class="btn btn-secondary" id="cancelBtn">Tutup</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </div>
      </form>`;

    UI.modal.open(editing ? 'Ubah Pertemuan' : (backfill ? 'Catat Kelas Terlaksana' : 'Tambah Pertemuan'), body);
    const form = document.getElementById('planForm');
    const $ = (sel) => form.querySelector(sel);
    form.querySelectorAll('[data-pf-mode]').forEach(b => b.addEventListener('click', () => {
      const want = b.dataset.pfMode === 'backfill';
      if (want === backfill) return;
      UI.modal.close();
      openPlanForm(Object.assign({}, o, { backfill: want, courseId, date: $('#pfDate').value }), onDone);
    }));
    const dateEl = $('#pfDate'), timeEl = $('#pfTime'), topicEl = $('#pfTopic'), statusEl = $('#pfStatus');
    const clashBox = $('#pfClash');
    $('#cancelBtn').addEventListener('click', () => UI.modal.close());

    const teacherIds = () => [...form.querySelectorAll('input[name="teacherIds"]:checked')].map(x => x.value);
    const readDraft = () => ({
      id: editing ? editing.id : undefined, courseId, teacherIds: teacherIds(),
      date: dateEl.value, time: timeEl.value, endTime: DB.planEndFor(timeEl.value), status: statusEl.value
    });
    const sameTeam = (a, b) => a.slice().sort().join(',') === b.slice().sort().join(',');
    const slotChanged = (d) => !editing || editing.status === 'cancelled' || editing.courseId !== d.courseId
      || editing.date !== d.date || editing.time !== d.time || !sameTeam(DB.planTeacherIds(editing), d.teacherIds);

    function paintEnd() {
      const end = DB.planEndFor(timeEl.value);
      $('#pfEnd').textContent = end ? `s.d. ${fmtTime(end)}` : '';
      const sc = course.schedule || {};
      const quick = $('#pfQuick');
      quick.innerHTML = sc.time && sc.time !== timeEl.value
        ? `<button type="button" class="pf-chip" data-quick-time="${esc(sc.time)}">Jam rutin ${esc(fmtTime(sc.time))}</button>` : '';
    }
    function paintTutorHint() {
      const ids = teacherIds();
      const hint = $('#pfTutorHint');
      const n = DB.courseTeachers(course).length;
      if (!n) { hint.textContent = ''; return; }
      if (!ids.length) { hint.textContent = 'Pilih minimal satu tutor.'; hint.classList.add('is-warn'); return; }
      hint.classList.toggle('is-warn', user.role === 'guru' && !ids.includes(user.id));
      hint.textContent = user.role === 'guru' && !ids.includes(user.id)
        ? 'Anda tidak tercantum sebagai pengajar, sehingga tidak dapat mengubah pertemuan & presensinya setelah disimpan.'
        : `Hanya tutor yang dicentang (dan admin) yang dapat mengubah pertemuan ini dan mengisi presensinya.`;
    }
    function paintStatusHint() {
      const ahead = DB.planDaysAhead(dateEl.value);
      $('#pfStatusHint').textContent = `Validasi Fix dianjurkan mulai H-${settings.planConfirmLead || 5}. `
        + (ahead > 0 ? `Tanggal ini H-${ahead}.` : (ahead === 0 ? 'Tanggal ini hari ini.' : `Tanggal ini sudah lewat ${Math.abs(ahead)} hari.`));
    }
    function paintMaterial() {
      const box = $('#pfMat');
      const ymd = dateEl.value;
      const week = ymd ? DB.courseWeekOf(course, ymd) : 0;
      const mp = ymd ? DB.materialPlanForDate(course.id, ymd) : null;
      if (!ymd) { box.innerHTML = ''; return; }
      if (!week) { box.innerHTML = '<span class="muted small">Tanggal ini sebelum kelas dimulai.</span>'; return; }
      if (!mp) {
        box.innerHTML = `<span class="muted small">Rencana materi minggu ke-${week} belum diisi (tab Rencana Materi).</span>`;
        return;
      }
      const label = DB.materialPlanLabel(mp);
      const used = topicEl.value.trim().toLowerCase() === label.toLowerCase();
      box.innerHTML = `<span class="small">Minggu ke-${week}: <strong>${esc(label)}</strong></span>
        ${used ? '<span class="pf-mat-ok small">✓ dipakai</span>' : '<button type="button" class="pf-chip" id="pfUseMat">Pakai</button>'}`;
      const use = box.querySelector('#pfUseMat');
      if (use) use.addEventListener('click', () => { topicEl.value = label; autoTopic = label; paintMaterial(); });
    }
    /** Ganti materi otomatis bila tanggal/kelas berubah, selama tutor belum mengetik sendiri. */
    function refreshAutoTopic() {
      const cur = topicEl.value.trim();
      if (cur && cur !== autoTopic) return;
      const mp = dateEl.value ? DB.materialPlanForDate(course.id, dateEl.value) : null;
      autoTopic = mp ? DB.materialPlanLabel(mp) : '';
      topicEl.value = autoTopic;
    }
    function checkClash() {
      const d = readDraft();
      const err = d.status === 'cancelled' ? null : DB.validatePlanTimes(d);
      if (err) { clashBox.innerHTML = `<div class="alert alert-warning small">${esc(err)}</div>`; return { err, list: [] }; }
      if (!editing && !backfill && d.date && DB.planPhase(d) === 'ended') {
        clashBox.innerHTML = `<div class="alert alert-warning small">Jam pertemuan ini sudah lewat. Pilih jam atau tanggal lain.${canBackfill ? ' Bila kelasnya sudah berlangsung, pilih <strong>Catat kelas terlaksana</strong>.' : ''}</div>`;
        return { err: 'past', list: [] };
      }
      if (backfill && d.date && ['upcoming', 'today'].includes(DB.planPhase(d))) {
        clashBox.innerHTML = '<div class="alert alert-warning small">Pertemuan ini belum dimulai. Untuk pertemuan yang akan datang, pilih <strong>Jadwalkan</strong>.</div>';
        return { err: 'future', list: [] };
      }
      const list = DB.planConflicts(d);
      if (!list.length) {
        clashBox.innerHTML = d.status === 'cancelled' ? '' : '<div class="pf-ok small">✓ Tidak bentrok dengan kelas utama, kelas subtest, maupun tutor yang sama.</div>';
        return { list };
      }
      if (backfill) {
        clashBox.innerHTML = `<div class="alert alert-warning small"><strong>Bersamaan dengan sesi lain pada ${esc(UI.fmtYMD(d.date))}:</strong>
          <ul class="pf-clash-list">${list.map(c => `<li>${esc(DB.describePlanConflict(c))}</li>`).join('')}</ul>
          Periksa kembali jam dan tutornya. Bila kelas memang berlangsung bersamaan, pencatatan tetap dapat disimpan.</div>`;
        return { list, soft: true };
      }
      const free = suggestFreeSlot(d);
      clashBox.innerHTML = `<div class="alert alert-error small"><strong>Jadwal bentrok pada ${esc(UI.fmtYMD(d.date))}:</strong>
        <ul class="pf-clash-list">${list.map(c => `<li>${esc(DB.describePlanConflict(c))}</li>`).join('')}</ul>
        ${slotChanged(d) ? 'Ubah tanggal, jam, atau tutor agar tidak bertabrakan.' : 'Bentrok ini sudah ada sebelumnya; sebaiknya jadwal digeser.'}
        ${free ? `<div class="mt-1"><button type="button" class="btn btn-sm btn-secondary" id="pfUseFree">Pakai jam kosong terdekat: ${esc(fmtTime(free.time))}–${esc(fmtTime(free.endTime))}</button></div>` : ''}</div>`;
      const use = clashBox.querySelector('#pfUseFree');
      if (use) use.addEventListener('click', () => { timeEl.value = free.time; paintEnd(); checkClash(); });
      return { list };
    }
    const repaintAll = () => { paintEnd(); paintTutorHint(); paintStatusHint(); paintMaterial(); checkClash(); };

    const courseSel = $('#pfCourse');
    if (courseSel) courseSel.addEventListener('change', () => {
      const c = DB.getCourse(courseSel.value);
      if (!c) return;
      course = c;
      courseId = c.id;
      $('#pfBanner').innerHTML = banner(c);
      $('#pfTutorBox').innerHTML = tutorPickerHtml(c, defaultTutors(c, user));
      if ((c.schedule || {}).time) timeEl.value = c.schedule.time;
      const linkEl = $('#pfLink');
      if (!linkEl.value.trim() || courses.some(x => x.meetingLink && x.meetingLink === linkEl.value.trim())) linkEl.value = c.meetingLink || '';
      refreshAutoTopic();
      repaintAll();
    });
    dateEl.addEventListener('change', () => { refreshAutoTopic(); repaintAll(); });
    timeEl.addEventListener('input', () => { paintEnd(); checkClash(); });
    statusEl.addEventListener('change', checkClash);
    topicEl.addEventListener('input', paintMaterial);
    form.addEventListener('change', (e) => { if (e.target.name === 'teacherIds') { paintTutorHint(); checkClash(); } });
    form.addEventListener('click', (e) => {
      const q = e.target.closest('[data-quick-time]');
      if (q) { timeEl.value = q.dataset.quickTime; paintEnd(); checkClash(); }
    });
    repaintAll();
    if (global.Syllabus) Syllabus.attachPicker(topicEl, { courseId: () => courseId, onPick: () => paintMaterial() });

    const del = $('#pfDelete');
    if (del) del.addEventListener('click', () => {
      UI.modal.close();
      deletePlanFlow(user, editing.id, onDone);
    });
    const cancelPlan = $('#pfCancelPlan');
    if (cancelPlan) cancelPlan.addEventListener('click', () => openCancelDialog(user, editing.id, onDone));

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = readDraft();
      const topicVal = topicEl.value.replace(/\s+/g, ' ').trim();
      const link = $('#pfLink').value.trim();
      if (!d.date) { UI.toast('Tanggal wajib diisi.', 'error'); dateEl.focus(); return; }
      if (!editing && !backfill && d.date < today) { UI.toast('Tanggal sudah lewat.', 'error'); dateEl.focus(); return; }
      if (backfill && d.date > today) { UI.toast('Tanggal kelas terlaksana tidak boleh setelah hari ini.', 'error'); dateEl.focus(); return; }
      if (editing && user.role !== 'admin' && d.date !== editing.date && d.date < today && d.status !== 'cancelled') {
        UI.toast('Pertemuan hanya dapat dipindah ke hari ini atau setelahnya. Kelas terlewat dicatat oleh admin.', 'error'); dateEl.focus(); return;
      }
      if (DB.courseTeachers(course).length && !d.teacherIds.length) { UI.toast('Pilih minimal satu tutor pengajar.', 'error'); return; }
      if (topicVal.length < 2) { UI.toast('Materi pertemuan wajib diisi.', 'error'); topicEl.focus(); return; }
      if (link && !/^https?:\/\/[^\s<>"']+$/i.test(link)) { UI.toast('Tautan harus diawali http:// atau https://', 'error'); $('#pfLink').focus(); return; }
      const res = checkClash();
      if (res.err) { UI.toast(res.err === 'past' ? 'Jam pertemuan ini sudah lewat.' : (res.err === 'future' ? 'Pertemuan ini belum dimulai.' : res.err), 'error'); timeEl.focus(); return; }
      if (res.soft && !UI.confirmDialog(`Pertemuan ini bersamaan dengan ${res.list.length} sesi lain. Tetap catat sebagai kelas terlaksana?`)) return;
      if (res.list.length && !res.soft && slotChanged(d)) {
        UI.toast(`Jadwal bentrok dengan ${res.list.length} sesi lain. Geser jam/tanggal atau ganti tutor.`, 'error');
        return;
      }
      if (user.role === 'guru' && !d.teacherIds.includes(user.id)
        && !UI.confirmDialog('Anda tidak tercantum sebagai pengajar pertemuan ini, sehingga tidak dapat mengubahnya lagi setelah disimpan. Lanjutkan?')) return;

      const payload = Object.assign({
        courseId, teacherIds: d.teacherIds, date: d.date, time: d.time, endTime: d.endTime,
        topic: topicVal, meetingLink: link, status: d.status, note: $('#pfNote').value.trim()
      }, materialRef(courseId, topicVal));
      if (payload.status === 'fixed' && (!editing || editing.status !== 'fixed')) payload.confirmedAt = Date.now();
      if (backfill) payload.backfill = { by: user.id, at: Date.now(), reason: ($('#pfBackReason').value || '').replace(/[<>]/g, '').trim().slice(0, 200) };
      if (editing && editing.status === 'cancelled' && payload.status !== 'cancelled') Object.assign(payload, { cancelledAt: null, cancelReason: '', prevStatus: null });

      const before = editing ? DB.planTeacherIds(editing) : [];
      let saved;
      if (editing) {
        saved = DB.updateClassPlan(editing.id, payload);
        UI.toast('Pertemuan diperbarui.');
        const visible = ['date', 'time', 'topic', 'status', 'meetingLink'].some(k => String(editing[k] || '') !== String(payload[k] || ''));
        if (visible && (editing.status === 'fixed' || ['fixed', 'changed'].includes(payload.status))) notifyPlanChange(saved, editing.status !== 'fixed' && payload.status === 'fixed' ? 'fixed' : 'update');
      } else if (backfill) {
        saved = DB.addClassPlan(Object.assign({ createdBy: user.id }, payload));
        notifyBackfill(saved, user);
        UI.toast('Kelas terlaksana dicatat. Lanjutkan dengan mengisi presensi.', 'success');
        UI.modal.close();
        if (typeof onDone === 'function') onDone();
        openSessionAttendance(saved, user, onDone);
        return;
      } else {
        saved = DB.addClassPlan(Object.assign({ createdBy: user.id }, payload));
        UI.toast('Pertemuan ditambahkan.');
        if (payload.status === 'fixed') notifyPlanChange(saved, 'fixed');
      }
      notifyNewTutors(saved, before, user);
      UI.modal.close();
      if (typeof onDone === 'function') onDone();
    });
  }

  /**
   * Ubah kelas subtest pertemuan yang sudah selesai. Satu tutor bisa terdaftar di dua kelas
   * subtest (mis. PK & PM) sehingga pertemuan kadang tercatat di kelas yang salah. Presensi
   * ikut pindah untuk mentee yang terdaftar di kelas tujuan.
   */
  function openMoveCourseDialog(user, planId, onDone) {
    const pl = guardPlan(user, planId);
    if (!pl) return;
    const from = DB.getCourse(pl.courseId);
    const tutors = DB.planTeacherIds(pl);
    // Kelas tujuan: admin semua kelas; tutor kelas yang ia ampu. Kelas yang diampu tutor sesi ini didahulukan.
    const pool = coursesFor(user).filter(c => c.id !== pl.courseId && c.active !== false);
    if (!pool.length) { UI.toast(user.role === 'admin' ? 'Belum ada kelas subtest lain.' : 'Anda hanya mengampu kelas subtest ini.', 'info'); return; }
    const sameTutor = (c) => DB.courseTeacherIds(c).some(id => tutors.includes(id));
    const sameMain = (c) => (c.mainClasses || []).some(m => ((from && from.mainClasses) || []).includes(m));
    const rank = (c) => (sameTutor(c) ? 0 : 2) + (sameMain(c) ? 0 : 1);
    const sorted = pool.slice().sort((a, b) => rank(a) - rank(b) || DB.courseTitle(a).localeCompare(DB.courseTitle(b), 'id'));
    const optGroup = (label, list) => (list.length ? `<optgroup label="${esc(label)}">${list.map(c => `<option value="${esc(c.id)}">${esc(DB.courseTitle(c))}</option>`).join('')}</optgroup>` : '');
    const firstId = sorted[0].id;
    const teamFor = (c) => {
      const ids = DB.courseTeacherIds(c);
      const keep = tutors.filter(id => ids.includes(id));
      return keep.length ? keep : defaultTutors(c, user);
    };
    UI.modal.open('Ubah Kelas Subtest Pertemuan', `
      <form id="mvForm" class="form pf-form">
        <div class="pf-course"><span><strong>${esc(planSummary(pl))}</strong>
          <span class="pf-course-sched">Sekarang tercatat di ${esc(from ? DB.courseTitle(from) : 'kelas yang dihapus')} • ${esc(tutorLabel(pl))}${pl.topic ? ' • ' + esc(pl.topic) : ''}</span></span></div>
        <div class="form-group"><label for="mvCourse">Pindahkan ke kelas subtest</label>
          <select id="mvCourse">
            ${optGroup('Diampu tutor sesi ini', sorted.filter(c => sameTutor(c)))}
            ${optGroup('Kelas subtest lain', sorted.filter(c => !sameTutor(c)))}
          </select></div>
        <fieldset class="form-group pf-fs"><legend>Tutor pengajar di kelas tujuan</legend>
          <div id="mvTutors">${tutorPickerHtml(DB.getCourse(firstId), teamFor(DB.getCourse(firstId)))}</div></fieldset>
        <div id="mvPreview" aria-live="polite"></div>
        <div class="pf-actions"><span></span><div class="pf-actions-r">
          <button type="button" class="btn btn-secondary" id="mvBack">Batal</button>
          <button type="submit" class="btn btn-primary">Pindahkan</button></div></div>
      </form>`);
    const form = document.getElementById('mvForm');
    const sel = form.querySelector('#mvCourse');
    const team = () => [...form.querySelectorAll('input[name="teacherIds"]:checked')].map(x => x.value);
    const paint = () => {
      const to = DB.getCourse(sel.value);
      const pv = to ? DB.planMovePreview(pl.id, to.id, team()) : null;
      const box = form.querySelector('#mvPreview');
      if (!pv) { box.innerHTML = ''; return; }
      const nS = (list) => list.filter(a => a.role === 'siswa').length;
      const clash = DB.planConflicts(Object.assign({}, pl, { courseId: to.id, teacherIds: team() })).filter(c => c.plan && c.plan.id !== pl.id);
      box.innerHTML = `<div class="mv-preview">
        <div><strong>${nS(pv.keep)}</strong> presensi mentee ikut pindah${pv.keep.length - nS(pv.keep) ? ` • ${pv.keep.length - nS(pv.keep)} presensi tutor` : ''}</div>
        ${nS(pv.drop) ? `<div class="mv-warn">⚠️ ${nS(pv.drop)} presensi mentee dilepas karena mentee tersebut tidak terdaftar di ${esc(DB.courseTitle(to))}.</div>` : ''}
        ${pv.unmarked ? `<div class="muted small">${pv.unmarked} mentee kelas tujuan belum punya presensi sesi ini — isi lewat tombol Presensi setelah dipindah.</div>` : ''}
        ${clash.length ? `<div class="mv-warn">Bersamaan dengan: ${clash.slice(0, 3).map(c => esc(DB.describePlanConflict(c))).join('; ')}. Pemindahan tetap bisa disimpan karena pertemuan sudah berlangsung.</div>` : ''}
        <div class="muted small">Papan whiteboard sesi ini tetap tersimpan di kelas asal.</div>
      </div>`;
    };
    sel.addEventListener('change', () => {
      const to = DB.getCourse(sel.value);
      form.querySelector('#mvTutors').innerHTML = tutorPickerHtml(to, teamFor(to));
      paint();
    });
    form.addEventListener('change', (e) => { if (e.target.name === 'teacherIds') paint(); });
    form.querySelector('#mvBack').addEventListener('click', () => UI.modal.close());
    paint();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const to = DB.getCourse(sel.value);
      if (!to || !guardPlan(user, planId)) return;
      const ids = team();
      if (DB.courseTeachers(to).length && !ids.length) { UI.toast('Pilih minimal satu tutor pengajar.', 'error'); return; }
      if (user.role === 'guru' && !ids.includes(user.id)
        && !UI.confirmDialog('Anda tidak tercantum sebagai pengajar di kelas tujuan, sehingga tidak dapat mengubah pertemuan ini lagi. Lanjutkan?')) return;
      const pv = DB.planMovePreview(pl.id, to.id, ids);
      const dropped = pv.drop.filter(a => a.role === 'siswa').length;
      if (dropped && !UI.confirmDialog(`${dropped} presensi mentee yang tidak terdaftar di ${DB.courseTitle(to)} akan dilepas. Lanjutkan?`)) return;
      const res = DB.movePlanCourse(pl.id, to.id, Object.assign({ teacherIds: ids }, materialRef(to.id, pl.topic)));
      UI.modal.close();
      if (!res) { UI.toast('Pertemuan tidak dapat dipindahkan.', 'error'); return; }
      notifyNewTutors(res.plan, tutors, user);
      UI.toast(`Pertemuan dipindah ke ${DB.courseTitle(to)}${res.moved ? ` beserta ${res.moved} presensi` : ''}.`, 'success');
      if (typeof onDone === 'function') onDone();
    });
  }

  /** Tutor pertemuan yang dicatat admin setelah terlaksana diminta melengkapi presensinya. */
  function notifyBackfill(plan, actor) {
    const course = plan && DB.getCourse(plan.courseId);
    const ids = DB.planTeacherIds(plan).filter(id => id !== actor.id);
    if (!course || !ids.length) return;
    DB.notifyUsers(ids, {
      type: 'jadwal', icon: '🕘', title: 'Pertemuan terlaksana dicatat admin',
      body: `${DB.courseTitle(course)} — ${UI.fmtYMD(plan.date)} ${planTimeLabel(plan)}${plan.topic ? ' • ' + plan.topic : ''}. Lengkapi presensinya bila belum.`,
      link: 'jadwal-kelas'
    });
  }

  /** Lembar presensi satu pertemuan dalam dialog (dipakai setelah mencatat kelas terlaksana & di kartu Selesai). */
  function openSessionAttendance(plan, user, onDone) {
    const course = plan && DB.getCourse(plan.courseId);
    if (!course || !global.Shared || !Shared.renderAttendanceSheet) return;
    UI.modal.open(`Presensi — ${DB.courseTitle(course)}`, `<p class="muted small" style="margin-top:0;">${esc(UI.fmtYMD(plan.date))} • ${esc(planTimeLabel(plan))} • ${esc(tutorLabel(plan))}${plan.topic ? ' • ' + esc(plan.topic) : ''}</p>
      <div id="pfAttHost"></div>
      <div class="pf-actions"><span></span><div class="pf-actions-r"><button type="button" class="btn btn-primary" id="pfAttDone">Selesai</button></div></div>`);
    const host = document.getElementById('pfAttHost');
    Shared.renderAttendanceSheet({ container: host, courseId: course.id, date: plan.date, planId: plan.id, user, canMarkTeacher: user.role === 'admin' });
    document.getElementById('pfAttDone').addEventListener('click', () => { UI.modal.close(); if (typeof onDone === 'function') onDone(); });
  }

  /** Beri tahu tutor yang baru ditambahkan ke sebuah pertemuan. */
  function notifyNewTutors(plan, before, actor) {
    if (!plan) return;
    const was = new Set(before || []);
    const fresh = DB.planTeacherIds(plan).filter(id => !was.has(id) && id !== actor.id);
    if (!fresh.length) return;
    const course = DB.getCourse(plan.courseId);
    DB.notifyUsers(fresh, {
      type: 'jadwal', icon: '🗓️', title: 'Anda dijadwalkan mengajar',
      body: `${course ? DB.courseTitle(course) : 'Kelas'} — ${UI.fmtYMD(plan.date)} ${planTimeLabel(plan)}${plan.topic ? ' • ' + plan.topic : ''}`,
      link: 'jadwal-kelas'
    });
  }

  /** Beritahu mentee & orang tua bila pertemuan difinalkan / berubah / dibatalkan. */
  function notifyPlanChange(plan, kind) {
    const course = plan && DB.getCourse(plan.courseId);
    if (!course) return;
    const students = DB.getEnrollmentsByCourse(course.id).map(e => e.studentId);
    const title = kind === 'fixed' ? 'Jadwal kelas dikonfirmasi'
      : (plan.status === 'cancelled' ? 'Kelas dibatalkan' : 'Jadwal kelas diperbarui');
    const body = `${DB.courseTitle(course)} — ${UI.fmtYMD(plan.date)} ${plan.time ? planTimeLabel(plan) : ''}${plan.topic ? ' • ' + plan.topic : ''}`
      + (plan.status === 'cancelled' && plan.cancelReason ? ` (${plan.cancelReason})` : '');
    DB.notifyUsers(students, { type: 'jadwal', icon: '🗓️', title, body, link: 'jadwal-siswa' });
    students.forEach(sid => {
      DB.getParentsOfStudent(sid).forEach(p => DB.addNotification({
        userId: p.id, type: 'jadwal', icon: '🗓️', title, body, link: 'anak-jadwal'
      }));
    });
  }

  /* ---- Batalkan, pulihkan, hapus ---- */
  function planSummary(pl) {
    const c = DB.getCourse(pl.courseId);
    return `${c ? courseRowLabel(c).main : 'Kelas'} • ${UI.fmtYMD(pl.date)} • ${planTimeLabel(pl)}`;
  }
  function openCancelDialog(user, planId, onDone) {
    const pl = guardPlan(user, planId);
    if (!pl) return;
    const ended = DB.planEnded(pl);
    UI.modal.open('Batalkan Pertemuan', `
      <form id="cancelPlanForm" class="form">
        <div class="pf-course"><span><strong>${esc(planSummary(pl))}</strong>
          <span class="pf-course-sched">${esc(pl.topic || 'Materi belum diisi')} • ${esc(tutorLabel(pl))}</span></span></div>
        <p class="muted small">Pertemuan tetap tercatat dengan status <strong>Dibatalkan</strong> dan tidak dihitung dalam persentase kehadiran. Anda dapat memulihkannya kapan saja.</p>
        <div class="form-group"><label for="cpReason">Alasan <span class="muted small">(opsional)</span></label>
          <input id="cpReason" maxlength="200" placeholder="mis. tutor berhalangan, libur nasional" /></div>
        <label class="check-row"><input type="checkbox" id="cpNotify" ${ended ? '' : 'checked'} /> Beri tahu mentee & orang tua</label>
        <div class="pf-actions"><span></span><div class="pf-actions-r">
          <button type="button" class="btn btn-secondary" id="cpBack">Kembali</button>
          <button type="submit" class="btn btn-danger">Batalkan pertemuan</button></div></div>
      </form>`);
    document.getElementById('cpBack').addEventListener('click', () => UI.modal.close());
    document.getElementById('cancelPlanForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!guardPlan(user, planId)) return;
      const saved = DB.cancelClassPlan(planId, document.getElementById('cpReason').value);
      const notify = document.getElementById('cpNotify').checked;
      UI.modal.close();
      if (notify && saved) notifyPlanChange(saved, 'cancel');
      UI.toast('Pertemuan dibatalkan.', 'success', {
        label: 'Urungkan', onClick: () => { restorePlanFlow(user, planId, onDone); }
      });
      if (typeof onDone === 'function') onDone();
    });
  }
  function restorePlanFlow(user, planId, onDone) {
    const pl = guardPlan(user, planId);
    if (!pl || pl.status !== 'cancelled') return;
    const draft = Object.assign({}, pl, { status: pl.prevStatus && pl.prevStatus !== 'cancelled' ? pl.prevStatus : 'draft', endTime: DB.planEndFor(pl.time) });
    const clash = DB.planConflicts(draft);
    if (clash.length) {
      UI.toast(`Tidak dapat dipulihkan: jamnya kini bentrok dengan ${DB.describePlanConflict(clash[0])}.`, 'error');
      return;
    }
    DB.restoreClassPlan(planId);
    UI.toast('Pertemuan dipulihkan.');
    if (typeof onDone === 'function') onDone();
  }
  function deletePlanFlow(user, planId, onDone) {
    const pl = guardPlan(user, planId);
    if (!pl) return;
    const att = DB.planAttendance(pl).length;
    const msg = `Hapus pertemuan ${planSummary(pl)}?`
      + (att ? `\n\n${att} catatan presensi pertemuan ini ikut terhapus. Pilih "Batalkan" pada pertemuan bila presensinya ingin tetap disimpan.` : '');
    if (!UI.confirmDialog(msg)) return;
    const snap = DB.deleteClassPlan(planId);
    UI.toast(att ? `Pertemuan & ${att} presensi dihapus.` : 'Pertemuan dihapus.', 'success', {
      label: 'Urungkan', onClick: () => {
        if (DB.reinstateClassPlan(snap)) { UI.toast('Pertemuan dikembalikan.'); if (typeof onDone === 'function') onDone(); }
      }
    });
    if (typeof onDone === 'function') onDone();
  }
  function confirmPlanFlow(user, planId, onDone) {
    if (!guardPlan(user, planId)) return;
    const pl = DB.confirmClassPlan(planId);
    UI.toast('Pertemuan divalidasi Fix. Mentee & orang tua diberi notifikasi.');
    if (pl) notifyPlanChange(pl, 'fixed');
    if (typeof onDone === 'function') onDone();
  }

  /** Satu pendengar klik untuk seluruh aksi pertemuan di dalam `root`. */
  function bindPlanActions(root, user, onDone) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-plan-act]');
      if (!b || !root.contains(b)) return;
      const id = b.dataset.plan;
      const act = b.dataset.planAct;
      if (act === 'edit') { if (guardPlan(user, id)) openPlanForm({ user, planId: id }, onDone); }
      else if (act === 'fix') confirmPlanFlow(user, id, onDone);
      else if (act === 'cancel') openCancelDialog(user, id, onDone);
      else if (act === 'restore') restorePlanFlow(user, id, onDone);
      else if (act === 'delete') deletePlanFlow(user, id, onDone);
      else if (act === 'attend') { const pl = DB.getClassPlan(id); if (pl) openSessionAttendance(pl, user, onDone); }
      else if (act === 'move') openMoveCourseDialog(user, id, onDone);
    });
  }

  /* =====================================================================
   * WAR JADWAL KELAS — rencana satu bulan (tabel atau per hari)
   * ===================================================================*/
  function renderWarSheet(container, user, onChange) {
    const now = UI.nowInTz();
    const st = warState[user.id] || (warState[user.id] = {
      year: now.getFullYear(), month: now.getMonth(),
      view: global.matchMedia && matchMedia('(max-width: 767px)').matches ? 'day' : 'table'
    });
    const changed = () => { if (typeof onChange === 'function') onChange(); else paint(); };
    // Admin dapat mencatat kelas yang sudah terlaksana tetapi belum masuk jadwal (tanggal lewat).
    const canBackfill = user.role === 'admin';
    bindPlanActions(container, user, changed);
    paint();

    function paint() {
      const { year, month } = st;
      const courses = coursesFor(user);
      const visibleIds = new Set(courses.map(c => c.id));
      const nowP = DB.nowParts();
      const todayYmd = nowP.ymd;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const settings = DB.getSettings();
      const p2 = n => String(n).padStart(2, '0');
      const cellDate = (d) => `${year}-${p2(month + 1)}-${p2(d)}`;
      const from = cellDate(1), to = cellDate(daysInMonth);

      const plans = DB.getClassPlansInRange(from, to);
      const scoped = user.role === 'admin' ? plans
        : plans.filter(x => visibleIds.has(x.courseId) || DB.planTeacherIds(x).includes(user.id));
      const byCell = new Map();
      plans.forEach(pl => {
        const k = pl.courseId + '|' + pl.date;
        if (!byCell.has(k)) byCell.set(k, []);
        byCell.get(k).push(pl);
      });
      const clashes = DB.planClashesInRange(from, to, user.role === 'admin' ? null : [...visibleIds]);
      const clashIds = new Set();
      clashes.forEach(x => { clashIds.add(x.a.id); clashIds.add(x.b.id); });
      const groups = groupByMainClass(courses);
      const myPlans = user.role === 'guru' ? plans.filter(pl => DB.planTeacherIds(pl).includes(user.id)) : [];
      const fixedCount = scoped.filter(x => x.status === 'fixed').length;
      const draftCount = scoped.filter(x => x.status === 'draft').length;
      // Hanya pertemuan yang BOLEH divalidasi pengguna ini.
      const needConfirm = scoped.filter(x => {
        const ahead = DB.planDaysAhead(x.date);
        return x.status === 'draft' && ahead >= 0 && ahead <= (settings.planConfirmLead || 5)
          && DB.planPhase(x, nowP) !== 'ended' && DB.canManagePlan(user, x);
      }).sort(byDateTime);
      const sortByTime = (list) => list.slice().sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
      const tipOf = (pl, label) => {
        const c = DB.getCourse(pl.courseId);
        return [label || (c ? DB.courseTitle(c) : ''), planTimeLabel(pl), pl.topic || '(materi belum diisi)',
          (DB.PLAN_STATUS[pl.status] || {}).label || pl.status, 'diajar ' + tutorLabel(pl),
          clashIds.has(pl.id) ? 'BENTROK' : ''].filter(Boolean).join(' • ');
      };
      const chip = (pl, label) => {
        const clash = clashIds.has(pl.id);
        return `<button type="button" class="wc-chip st-${esc(pl.status)} ${clash ? 'is-clash' : ''} ${DB.planPhase(pl, nowP) === 'ended' ? 'is-ended' : ''}" data-plan="${esc(pl.id)}" title="${esc(tipOf(pl, label))}">
          ${label ? `<span class="wc-sub">${esc(label)}</span>` : ''}
          <span class="wc-time">${esc(fmtTime(pl.time))}</span>
          ${!label && pl.topic ? `<span class="wc-topic">${esc(RichText.plain(pl.topic, 22))}</span>` : ''}
          <span class="wc-tutor">${esc(tutorLabel(pl, true))}</span>
          <span class="wc-flag" aria-hidden="true">${clash ? '⚠' : (STATUS_FLAG[pl.status] || '•')}</span>
        </button>`;
      };

      /* ---------- tampilan tabel ---------- */
      const tableHtml = () => {
        const dayHead = Array.from({ length: daysInMonth }, (_, i) => {
          const ymd = cellDate(i + 1);
          const dow = new Date(year, month, i + 1).getDay();
          return `<th class="wj-day ${ymd === todayYmd ? 'is-today' : ''} ${dow === 0 ? 'is-weekend' : ''}" data-day="${ymd}" title="Lihat semua sesi tanggal ini">
            <span class="wd-num">${i + 1}</span><span class="wd-dow">${DB.DAY_NAMES[dow].slice(0, 3)}</span></th>`;
        }).join('');
        const summaryCells = (pick, labelOf) => Array.from({ length: daysInMonth }, (_, i) => {
          const ymd = cellDate(i + 1);
          const list = sortByTime(pick(ymd));
          return `<td class="wj-cell wj-sum ${list.some(x => clashIds.has(x.id)) ? 'has-clash' : ''} ${ymd === todayYmd ? 'is-today' : ''}" data-date="${ymd}">
            ${list.map(x => chip(x, labelOf(x))).join('')}</td>`;
        }).join('');
        const rows = groups.map(g => {
          const ids = new Set(g.courses.map(c => c.id));
          const sum = `<tr class="wj-grouprow">
            <th class="wj-rowhead wj-ghead"><div class="wr-main">🏫 ${esc(g.name === '—' ? 'Tanpa kelas utama' : g.name)}</div>
              <div class="wr-sub">${g.courses.length} kelas subtest</div></th>
            ${summaryCells(ymd => plans.filter(x => x.date === ymd && ids.has(x.courseId)), x => subShort(DB.getCourse(x.courseId)))}
          </tr>`;
          return sum + g.courses.map(c => {
            const lbl = courseRowLabel(c);
            const schedDays = new Set((c.schedule && c.schedule.days) || []);
            return `<tr>
              <th class="wj-rowhead">
                <div class="wr-main">${lbl.icon} ${esc(subShort(c))} <span class="wr-tag">${esc((c.mainClasses || []).join(', ') || '-')}</span></div>
                <div class="wr-sub">${esc(lbl.sub)}</div>
                <div class="wr-sched">${esc(DB.courseScheduleLabel(c))}</div>
              </th>
              ${Array.from({ length: daysInMonth }, (_, i) => {
                const ymd = cellDate(i + 1);
                const dow = new Date(year, month, i + 1).getDay();
                const list = sortByTime(byCell.get(c.id + '|' + ymd) || []);
                const past = ymd < todayYmd;
                const cls = ['wj-cell', schedDays.has(DB.DAY_NAMES[dow]) ? 'is-sched' : '', list.length ? 'has-plan' : '',
                  list.some(x => clashIds.has(x.id)) ? 'has-clash' : '', ymd === todayYmd ? 'is-today' : '', past ? 'is-past' : ''].filter(Boolean).join(' ');
                return `<td class="${cls}" data-course="${esc(c.id)}" data-date="${ymd}">
                  ${list.map(x => chip(x)).join('')}
                  ${past && !canBackfill ? '' : `<button type="button" class="wc-add ${past ? 'is-backfill' : ''}" data-add-course="${esc(c.id)}" data-date="${ymd}" title="${past ? 'Catat kelas yang sudah terlaksana' : 'Tambah pertemuan'}" aria-label="${past ? 'Catat kelas terlaksana' : 'Tambah pertemuan'} ${esc(subShort(c))} ${esc(UI.fmtYMD(ymd))}">＋</button>`}
                </td>`;
              }).join('')}
            </tr>`;
          }).join('');
        }).join('');
        return `<div class="wj-wrap" id="wjWrap">
            <table class="wj-sheet">
              <thead><tr><th class="wj-corner">Kelas / Tanggal</th>${dayHead}</tr></thead>
              <tbody>
                ${user.role === 'guru' ? `<tr class="wj-grouprow wj-mine">
                  <th class="wj-rowhead wj-ghead"><div class="wr-main">🧑‍🏫 Jadwal Saya</div>
                    <div class="wr-sub">${myPlans.length} pertemuan bulan ini</div></th>
                  ${summaryCells(ymd => myPlans.filter(x => x.date === ymd), x => compactLabel(DB.getCourse(x.courseId)))}
                </tr>` : ''}
                ${rows}
              </tbody>
            </table>
          </div>
          <div class="wj-legend" aria-label="Keterangan warna">
            <span><i class="lg-sched"></i>Hari mengajar</span><span><i class="lg-draft"></i>Rencana</span>
            <span><i class="lg-fixed"></i>Fix</span><span><i class="lg-changed"></i>Diubah</span>
            <span><i class="lg-cancel"></i>Dibatalkan</span><span><i class="lg-clash"></i>Bentrok</span>
          </div>`;
      };

      /* ---------- tampilan per hari (ponsel) ---------- */
      const dayHtml = () => {
        const out = [];
        for (let d = 1; d <= daysInMonth; d++) {
          const ymd = cellDate(d);
          if (!st.showPast && ymd < todayYmd) continue;
          const dow = new Date(year, month, d).getDay();
          const list = sortByTime(scoped.filter(x => x.date === ymd));
          const free = ymd < todayYmd ? [] : courses.filter(c => ((c.schedule || {}).days || []).includes(DB.DAY_NAMES[dow])
            && (c.schedule || {}).time && !list.some(x => x.courseId === c.id));
          if (!list.length && !free.length) continue;
          out.push(`<section class="wjd ${ymd === todayYmd ? 'is-today' : ''} ${ymd < todayYmd ? 'is-past' : ''}">
            <header class="wjd-head">
              <div class="wjd-date"><strong>${d} ${MONTHS[month].slice(0, 3)}</strong><span>${ymd === todayYmd ? 'Hari ini' : DB.DAY_NAMES[dow]}</span></div>
              ${ymd >= todayYmd ? `<button type="button" class="btn btn-sm btn-ghost" data-add-date="${ymd}">＋ Tambah</button>`
                : (canBackfill ? `<button type="button" class="btn btn-sm btn-ghost" data-add-date="${ymd}" title="Catat kelas yang sudah terlaksana">🕘 Catat</button>` : '')}
            </header>
            ${list.map(x => {
              const c = DB.getCourse(x.courseId);
              const clash = clashIds.has(x.id);
              return `<button type="button" class="wjd-item st-${esc(x.status)} ${clash ? 'is-clash' : ''} ${DB.planPhase(x, nowP) === 'ended' ? 'is-ended' : ''}" data-plan="${esc(x.id)}">
                <span class="wjd-time">${esc(fmtTime(x.time))}<small>${esc(fmtTime(planEnd(x)))}</small></span>
                <span class="wjd-body"><strong>${esc(c ? courseRowLabel(c).main : 'Kelas dihapus')}</strong>
                  <span class="wjd-topic">${x.topic ? esc(x.topic) : '<em>Materi belum diisi</em>'}</span>
                  <span class="wjd-tutor">${esc(tutorLabel(x))}</span></span>
                <span class="wjd-flag">${clash ? '<span class="badge badge-danger">Bentrok</span>' : statusBadge(x.status)}</span>
              </button>`;
            }).join('')}
            ${free.length ? `<div class="wjd-free"><span>Jadwal rutin belum diisi:</span>
              ${free.map(c => `<button type="button" class="pf-chip" data-add-course="${esc(c.id)}" data-date="${ymd}">＋ ${esc(compactLabel(c))} ${esc(fmtTime(c.schedule.time))}</button>`).join('')}</div>` : ''}
          </section>`);
        }
        const pastToggle = year === now.getFullYear() && month === now.getMonth()
          ? `<button type="button" class="btn btn-sm btn-ghost wjd-past" id="wjPast">${st.showPast ? 'Sembunyikan tanggal yang lewat' : 'Tampilkan tanggal yang lewat'}</button>` : '';
        return `${pastToggle}<div class="wjd-list">${out.join('') || emptyState('Tidak ada pertemuan atau jadwal rutin pada sisa bulan ini.')}</div>`;
      };

      container.innerHTML = `
        <div class="stats-grid wj-stats">
          <div class="stat-card accent-primary"><div class="label">Pertemuan</div><div class="value">${scoped.length}</div><div class="sub">${MONTHS[month]} ${year}</div></div>
          <div class="stat-card accent-success"><div class="label">Sudah Fix</div><div class="value">${fixedCount}</div><div class="sub">tervalidasi tutor</div></div>
          <div class="stat-card accent-warning"><div class="label">Rencana</div><div class="value">${draftCount}</div><div class="sub">${needConfirm.length} perlu validasi Anda</div></div>
          <div class="stat-card accent-danger"><div class="label">Bentrok</div><div class="value">${clashes.length}</div><div class="sub">pasang sesi</div></div>
        </div>

        ${clashes.length ? `
        <div class="card wj-clash-card">
          <div class="card-header">${UI.secHead('⚠️', `Jadwal Bentrok (${clashes.length})`, 'Sesi berjam sama pada kelas utama, kelas subtest, atau tutor yang sama')}</div>
          <div class="wj-confirm-list">
            ${clashes.map(x => `<div class="wj-confirm-row is-clash">
              <div><strong>${UI.fmtYMD(x.a.date)}</strong>
                <div class="small">${esc(DB.courseTitle(DB.getCourse(x.a.courseId)))} ${esc(planTimeLabel(x.a))}</div>
                <div class="small">↔ ${esc(DB.describePlanConflict(x.conflict))}</div></div>
              <div class="flex-gap">
                ${DB.canManagePlan(user, x.a) ? `<button type="button" class="btn btn-sm btn-secondary" data-plan-act="edit" data-plan="${esc(x.a.id)}">Ubah sesi 1</button>` : ''}
                ${DB.canManagePlan(user, x.b) ? `<button type="button" class="btn btn-sm btn-secondary" data-plan-act="edit" data-plan="${esc(x.b.id)}">Ubah sesi 2</button>` : ''}
              </div></div>`).join('')}
          </div>
        </div>` : ''}

        ${needConfirm.length ? `
        <div class="card">
          <div class="card-header">${UI.secHead('⏰', 'Menunggu Validasi Anda', `Pertemuan dalam ${settings.planConfirmLead || 5} hari ke depan yang belum Fix`)}</div>
          <div class="wj-confirm-list">
            ${needConfirm.map(pl => {
              const c = DB.getCourse(pl.courseId);
              const lbl = c ? courseRowLabel(c) : { main: '-', icon: '📘' };
              return `<div class="wj-confirm-row">
                <div>
                  <strong>${lbl.icon} ${esc(lbl.main)}</strong>
                  <div class="muted small">${UI.fmtYMD(pl.date)} • ${esc(planTimeLabel(pl))} • ${esc(pl.topic || 'materi belum diisi')} • H-${DB.planDaysAhead(pl.date)}</div>
                  <div class="muted small">Tutor: ${esc(tutorLabel(pl))}</div>
                </div>
                <div class="flex-gap">
                  <button type="button" class="btn btn-sm btn-secondary" data-plan-act="edit" data-plan="${esc(pl.id)}">Ubah</button>
                  <button type="button" class="btn btn-sm btn-success" data-plan-act="fix" data-plan="${esc(pl.id)}">✔ Validasi Fix</button>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>` : ''}

        <div class="card wj-card">
          <div class="card-header">${UI.secHead('🗂️', 'War Jadwal Kelas', 'Rencana pertemuan satu bulan per kelas utama')}</div>
          <div class="wj-bar">
            <div class="wj-month" role="group" aria-label="Pilih bulan">
              <button type="button" class="btn btn-sm btn-secondary wj-nav" id="wjPrev" aria-label="Bulan sebelumnya">‹</button>
              <strong class="wj-month-label">${MONTHS[month]} ${year}</strong>
              <button type="button" class="btn btn-sm btn-secondary wj-nav" id="wjNext" aria-label="Bulan berikutnya">›</button>
              <button type="button" class="btn btn-sm btn-ghost" id="wjToday">Hari ini</button>
            </div>
            <div class="wj-view" role="group" aria-label="Tampilan">
              <button type="button" class="wj-seg ${st.view === 'table' ? 'is-on' : ''}" data-wjview="table" aria-pressed="${st.view === 'table'}">Tabel</button>
              <button type="button" class="wj-seg ${st.view === 'day' ? 'is-on' : ''}" data-wjview="day" aria-pressed="${st.view === 'day'}">Per hari</button>
            </div>
            <div class="wj-acts">
              <button type="button" class="btn btn-sm btn-secondary" id="wjGenerate" ${courses.length ? '' : 'disabled'} title="Buat pertemuan bulan ini dari jadwal rutin kelas">⚡ Isi otomatis</button>
              ${canBackfill ? `<button type="button" class="btn btn-sm btn-secondary" id="wjBackfill" ${courses.length ? '' : 'disabled'} title="Kelas yang sudah berlangsung tetapi belum masuk jadwal">🕘<span class="wj-long"> Catat terlaksana</span></button>` : ''}
              <button type="button" class="btn btn-sm btn-primary" id="wjAdd" ${courses.length ? '' : 'disabled'}>＋ Tambah<span class="wj-long"> pertemuan</span></button>
            </div>
          </div>
          <p class="wj-rule">Setiap pertemuan berlangsung <strong>${DB.PLAN_MINUTES} menit</strong>. Pilih jam mulai; jam selesai terisi otomatis.</p>
          ${courses.length === 0
            ? emptyState(user.role === 'admin' ? 'Belum ada kelas. Buat kelas terlebih dahulu.' : 'Anda belum memiliki kelas.')
            : (st.view === 'day' ? dayHtml() : tableHtml())}
        </div>`;

      /* ---- navigasi ---- */
      const go = (dm) => { st.month += dm; if (st.month < 0) { st.month = 11; st.year--; } if (st.month > 11) { st.month = 0; st.year++; } paint(); };
      container.querySelector('#wjPrev').addEventListener('click', () => go(-1));
      container.querySelector('#wjNext').addEventListener('click', () => go(1));
      const wrap = container.querySelector('#wjWrap');
      const scrollToDay = (ymd) => {
        const th = wrap && wrap.querySelector(`[data-day="${ymd}"]`);
        const corner = wrap && wrap.querySelector('.wj-corner');
        if (th && corner) wrap.scrollLeft = Math.max(0, th.offsetLeft - corner.offsetWidth - 8);
      };
      container.querySelector('#wjToday').addEventListener('click', () => {
        if (st.year !== now.getFullYear() || st.month !== now.getMonth()) { st.year = now.getFullYear(); st.month = now.getMonth(); paint(); }
        scrollToDay(todayYmd);
      });
      if (todayYmd >= from && todayYmd <= to) setTimeout(() => scrollToDay(todayYmd), 0);
      container.querySelectorAll('[data-wjview]').forEach(b => b.addEventListener('click', () => {
        if (st.view === b.dataset.wjview) return;
        st.view = b.dataset.wjview;
        paint();
      }));
      const pastBtn = container.querySelector('#wjPast');
      if (pastBtn) pastBtn.addEventListener('click', () => { st.showPast = !st.showPast; paint(); });

      container.querySelector('#wjAdd').addEventListener('click', () => openPlanForm({ user, date: todayYmd }, changed));
      const wjBf = container.querySelector('#wjBackfill');
      if (wjBf) wjBf.addEventListener('click', () => openPlanForm({ user, backfill: true }, changed));
      container.querySelector('#wjGenerate').addEventListener('click', () => autoFill(courses, cellDate, daysInMonth, byCell));

      /* ---- sesi, sel, & tanggal ---- */
      container.querySelectorAll('[data-plan]:not([data-plan-act])').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const pl = DB.getClassPlan(b.dataset.plan);
        if (!pl) return;
        if (!DB.canManagePlan(user, pl)) { openDayDetail(pl.date); return; }
        openPlanForm({ user, planId: pl.id }, changed);
      }));
      container.querySelectorAll('[data-add-course]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        openPlanForm({ user, courseId: b.dataset.addCourse, date: b.dataset.date, backfill: b.dataset.date < todayYmd }, changed);
      }));
      container.querySelectorAll('[data-add-date]').forEach(b => b.addEventListener('click', () => openPlanForm({ user, date: b.dataset.addDate, backfill: b.dataset.addDate < todayYmd }, changed)));
      container.querySelectorAll('.wj-cell[data-course]').forEach(td => td.addEventListener('click', () => {
        if (td.dataset.date < todayYmd) {
          if (canBackfill) openPlanForm({ user, courseId: td.dataset.course, date: td.dataset.date, backfill: true }, changed);
          else UI.toast('Tanggal ini sudah lewat. Kelas yang terlaksana tetapi belum tercatat hanya dapat dicatat admin.', 'info');
          return;
        }
        openPlanForm({ user, courseId: td.dataset.course, date: td.dataset.date }, changed);
      }));
      container.querySelectorAll('.wj-sum, [data-day]').forEach(el => el.addEventListener('click', () => openDayDetail(el.dataset.date || el.dataset.day)));

      /** Semua sesi satu tanggal, dikelompokkan per kelas utama. */
      function openDayDetail(ymd) {
        const dayPlans = DB.getClassPlansByDate(ymd).filter(x => user.role === 'admin' || visibleIds.has(x.courseId) || DB.planTeacherIds(x).includes(user.id));
        const dayClash = new Set();
        DB.planClashesInRange(ymd, ymd).forEach(x => { dayClash.add(x.a.id); dayClash.add(x.b.id); });
        const html = groups.map(g => {
          const ids = new Set(g.courses.map(c => c.id));
          const list = sortByTime(dayPlans.filter(x => ids.has(x.courseId)));
          return `<div class="wj-day-group"><h4>🏫 ${esc(g.name === '—' ? 'Tanpa kelas utama' : g.name)}</h4>
            ${list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Jam</th><th>Kelas subtest</th><th>Tutor</th><th>Materi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
              ${list.map(x => { const c = DB.getCourse(x.courseId);
                return `<tr class="${dayClash.has(x.id) ? 'row-clash' : ''} ${x.status === 'cancelled' ? 'row-cancelled' : ''}">
                  <td><strong>${esc(planTimeLabel(x))}</strong>${dayClash.has(x.id) ? ' <span class="badge badge-danger">bentrok</span>' : ''}</td>
                  <td>${esc(subShort(c))}<div class="muted small">${esc(c ? DB.courseTitle(c) : '-')}</div></td>
                  <td>${esc(tutorLabel(x))}</td><td>${esc(x.topic || '—')}</td><td>${statusBadge(x.status)}</td>
                  <td>${DB.canManagePlan(user, x) ? `<button type="button" class="btn btn-sm btn-secondary" data-dd-edit="${esc(x.id)}">Ubah</button>` : '<span class="muted small">🔒</span>'}</td></tr>`; }).join('')}
            </tbody></table></div>` : '<div class="muted small">Belum ada sesi.</div>'}
            ${ymd >= todayYmd || canBackfill ? `<div class="flex-gap mt-1 wj-dd-add">${ymd < todayYmd ? '<span class="muted small">Catat kelas yang terlaksana:</span>' : ''}${g.courses.map(c => `<button type="button" class="pf-chip" data-dd-add="${esc(c.id)}">＋ ${esc(subShort(c))}</button>`).join('')}</div>` : ''}
          </div>`;
        }).join('');
        UI.modal.open(`Semua Sesi — ${UI.fmtYMD(ymd)}`, `<div class="wj-day-detail">${html || emptyState('Tidak ada kelas.')}</div>`);
        const mb = document.getElementById('modalBody');
        mb.querySelectorAll('[data-dd-edit]').forEach(b => b.addEventListener('click', () => openPlanForm({ user, planId: b.dataset.ddEdit }, changed)));
        mb.querySelectorAll('[data-dd-add]').forEach(b => b.addEventListener('click', () => openPlanForm({ user, courseId: b.dataset.ddAdd, date: ymd, backfill: ymd < todayYmd }, changed)));
        if (global.Responsive) Responsive.apply(mb);
      }

      if (global.Effects) Effects.enhance(container);
      if (global.Responsive) Responsive.apply(container);
    }

    /** Isi otomatis sebulan dari jadwal rutin kelas (90 menit; melewati yang bentrok atau sudah lewat). */
    function autoFill(courses, cellDate, daysInMonth, byCell) {
      const nowP = DB.nowParts();
      const clashed = [];
      const pending = [];
      let skipped = 0;
      courses.forEach(c => {
        const sc = c.schedule || {};
        const days = new Set(sc.days || []);
        if (!days.size || !sc.time) return;
        const ids = DB.courseTeacherIds(c);
        const team = user.role === 'guru' && ids.includes(user.id) ? [user.id] : ids.slice(0, 1);
        for (let d = 1; d <= daysInMonth; d++) {
          const ymd = cellDate(d);
          if (!days.has(DB.DAY_NAMES[new Date(st.year, st.month, d).getDay()])) continue;
          if ((byCell.get(c.id + '|' + ymd) || []).length) { skipped++; continue; }
          const cand = { courseId: c.id, teacherIds: team, date: ymd, time: sc.time, endTime: DB.planEndFor(sc.time), status: 'draft' };
          if (DB.validatePlanTimes(cand) || DB.planPhase(cand, nowP) === 'ended') continue;
          const cf = DB.planConflicts(cand, { extra: pending });
          if (cf.length) { clashed.push(`${UI.fmtYMD(ymd)} ${DB.courseTitle(c)} ↔ ${DB.describePlanConflict(cf[0])}`); continue; }
          pending.push(cand);
        }
      });
      if (!pending.length) {
        UI.toast(clashed.length ? `${clashed.length} tanggal dilewati karena bentrok. Atur jamnya manual.` : 'Tidak ada tanggal baru untuk diisi pada bulan ini.', 'info');
        if (clashed.length) showSkipped(clashed);
        return;
      }
      if (!UI.confirmDialog(`Buat ${pending.length} pertemuan (masing-masing 90 menit) dari jadwal rutin ${MONTHS[st.month]} ${st.year}?`
        + (clashed.length ? `\n${clashed.length} tanggal dilewati karena bentrok.` : ''))) return;
      pending.forEach(cand => {
        const mp = DB.materialPlanForDate(cand.courseId, cand.date);
        DB.addClassPlan(Object.assign({}, cand, {
          topic: mp ? DB.materialPlanLabel(mp) : '', topicId: mp ? (mp.topicId || null) : null, materialPlanId: mp ? mp.id : null,
          meetingLink: (DB.getCourse(cand.courseId) || {}).meetingLink || '', createdBy: user.id
        }));
      });
      UI.toast(`${pending.length} pertemuan dibuat${skipped ? `, ${skipped} tanggal sudah terisi` : ''}${clashed.length ? `, ${clashed.length} dilewati karena bentrok` : ''}. Lengkapi materinya lalu validasi.`);
      changed();
      if (clashed.length) showSkipped(clashed);
    }
    function showSkipped(clashed) {
      UI.modal.open('Tanggal yang dilewati karena bentrok', `<div class="alert alert-warning small">Jadwal rutin kelas berikut bertabrakan pada tanggal tersebut, sehingga tidak dibuat otomatis. Tambahkan pertemuannya secara manual dengan jam yang berbeda.</div>
        <ul class="pf-clash-list">${clashed.slice(0, 80).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        ${clashed.length > 80 ? `<div class="muted small">…dan ${clashed.length - 80} lainnya.</div>` : ''}`);
    }
  }

  /* =====================================================================
   * AGENDA — Hari Ini / Akan Datang / Selesai
   * ===================================================================*/
  function planCardHtml(pl, opts) {
    const o = opts || {};
    const course = DB.getCourse(pl.courseId);
    const lbl = course ? courseRowLabel(course) : { main: 'Kelas dihapus', sub: '', icon: '📘' };
    const phase = DB.planPhase(pl);
    const ended = phase === 'ended';
    const cancelled = pl.status === 'cancelled';
    const isFixed = pl.status === 'fixed';
    const link = meetingLinkOf(pl, course);
    const ahead = DB.planDaysAhead(pl.date);
    const week = weekOfPlan(pl);
    const manage = o.user && o.staff ? DB.canManagePlan(o.user, pl) : false;
    const id = esc(pl.id);

    let side = '';
    if (cancelled) side = '<div class="muted small">Pertemuan dibatalkan</div>';
    else if (ended) side = '<div class="muted small">Pertemuan selesai</div>';
    else if (isFixed && link) side = `<a class="btn btn-sm ${phase === 'live' ? 'btn-primary' : 'btn-success'}" href="${esc(link)}" target="_blank" rel="noopener noreferrer">🎥 Masuk Kelas</a>`;
    else side = `<div class="muted small">${isFixed ? 'Tautan belum diisi' : 'Menunggu validasi tutor'}</div>`;

    let actions = '';
    if (o.staff && manage) {
      if (ended) {
        actions = `<div class="pc-actions">
          ${!cancelled && course && DB.canTakeAttendance(o.user, course, pl.date, pl.id) ? `<button type="button" class="btn btn-sm btn-primary" data-plan-act="attend" data-plan="${id}">📋 Presensi</button>` : ''}
          ${cancelled
            ? `<button type="button" class="btn btn-sm btn-secondary" data-plan-act="restore" data-plan="${id}">Pulihkan</button>`
            : `<button type="button" class="btn btn-sm btn-secondary" data-plan-act="cancel" data-plan="${id}">Batalkan</button>`}
          <button type="button" class="btn btn-sm btn-ghost pf-danger" data-plan-act="delete" data-plan="${id}">Hapus</button>
          ${UI.actionMenu([
            { label: 'Ubah catatan & materi', icon: '✏️', attrs: `data-plan-act="edit" data-plan="${id}"` },
            { label: 'Ubah kelas subtest', icon: '🔁', attrs: `data-plan-act="move" data-plan="${id}"` }
          ], 'Aksi lain')}
        </div>`;
      } else {
        actions = `<div class="pc-actions">
          ${!cancelled && !isFixed ? `<button type="button" class="btn btn-sm btn-success" data-plan-act="fix" data-plan="${id}">✔ Fix</button>` : ''}
          <button type="button" class="btn btn-sm btn-secondary" data-plan-act="edit" data-plan="${id}">Ubah</button>
          ${UI.actionMenu([
            cancelled ? { label: 'Pulihkan pertemuan', icon: '↩️', attrs: `data-plan-act="restore" data-plan="${id}"` }
              : { label: 'Batalkan pertemuan', icon: '✕', attrs: `data-plan-act="cancel" data-plan="${id}"` },
            { label: 'Hapus', icon: '🗑️', danger: true, attrs: `data-plan-act="delete" data-plan="${id}"` }
          ], 'Aksi lain')}
        </div>`;
      }
    } else if (o.staff) {
      actions = `<div class="pc-actions"><span class="lock-note">🔒 ${esc(lockText(pl))}</span></div>`;
    }

    const when = phase === 'live' ? '<span class="pc-live">● Sedang berlangsung</span>'
      : (ended ? '' : (ahead > 0 ? `H-${ahead}` : (ahead === 0 ? 'hari ini' : '')));
    return `<article class="plan-card ${cancelled ? 'is-cancelled' : ''} ${isFixed ? 'is-fixed' : ''} ${phase === 'live' ? 'is-live' : ''} ${ended ? 'is-ended' : ''}">
      <div class="pc-main">
        <div class="pc-title">${lbl.icon} ${esc(lbl.main)}${pl.__childName ? ` <span class="muted small">• ${esc(pl.__childName)}</span>` : ''}</div>
        <div class="pc-sub">Diajar ${esc(tutorLabel(pl))}</div>
        <div class="pc-meta">
          <span>🗓️ ${UI.fmtYMD(pl.date)}</span>
          <span>⏰ ${esc(planTimeLabel(pl))}</span>
          ${week ? `<span>Minggu ke-${week}</span>` : ''}
          ${when ? `<span>${when}</span>` : ''}
          ${pl.backfill ? '<span class="pc-backfill" title="Dicatat admin setelah kelas berlangsung">🕘 dicatat admin</span>' : ''}
        </div>
        ${pl.topic ? `<div class="pc-topic">📚 ${esc(pl.topic)}</div>` : '<div class="pc-topic muted">Materi belum diisi tutor</div>'}
        ${cancelled && pl.cancelReason ? `<div class="pc-note">Alasan batal: ${esc(pl.cancelReason)}</div>` : ''}
        ${pl.note ? `<div class="pc-note">📝 ${esc(pl.note)}</div>` : ''}
      </div>
      <div class="pc-side">
        ${statusBadge(pl.status)}
        ${ended && o.staff && global.SessionReviews ? SessionReviews.planBadgeHtml(pl, o.user) : ''}
        ${side}
      </div>
      ${actions}
    </article>`;
  }

  function renderAgenda(container, user, mode, plans, onChange) {
    const meta = {
      today: ['📅', 'Pertemuan Hari Ini', 'Pertemuan pindah ke Selesai begitu jam selesainya lewat', 'Tidak ada pertemuan tersisa hari ini.'],
      upcoming: ['⏭️', 'Pertemuan Akan Datang', 'Rencana pertemuan berikutnya', 'Belum ada rencana pertemuan ke depan.'],
      past: ['✅', 'Pertemuan Selesai', 'Batalkan pertemuan yang tidak terlaksana, atau hapus yang salah dibuat', 'Belum ada pertemuan yang selesai.']
    }[mode];
    const backfillBtn = mode === 'past' && user.role === 'admin';
    container.innerHTML = `
      <div class="card">
        <div class="card-header">${UI.secHead(meta[0], `${meta[1]} (${plans.length})`, meta[2])}
          ${backfillBtn ? '<button type="button" class="btn btn-sm btn-primary" id="agBackfill" title="Kelas yang sudah berlangsung tetapi belum masuk jadwal">🕘 Catat kelas terlaksana</button>' : ''}</div>
        <div id="agendaSearch"></div>
      </div>`;
    const bf = container.querySelector('#agBackfill');
    if (bf) bf.addEventListener('click', () => openPlanForm({ user, backfill: true }, onChange));
    mountPlanSearch(container.querySelector('#agendaSearch'), plans, {
      stateKey: `agenda-${user.role}-${mode}`,
      empty: meta[3],
      dates: mode !== 'today',
      newestFirst: mode === 'past',
      render: (rows) => `<div class="plan-list">${rows.map(pl => planCardHtml(pl, { user, staff: true })).join('')}</div>`
    });
    bindPlanActions(container, user, onChange);
    if (global.Effects) Effects.enhance(container);
  }

  /** Pencarian bersama untuk daftar rencana kelas (kelas, tutor, materi, catatan, tanggal). */
  function mountPlanSearch(box, plans, o) {
    const courseIds = [...new Set(plans.map(p => p.courseId))];
    const tutorIds = [...new Set(plans.flatMap(p => DB.planTeacherIds(p)))];
    DataSearch.mount({
      container: box,
      items: plans,
      stateKey: o.stateKey,
      placeholder: 'Cari kelas, subtest, tutor, materi, catatan, atau tanggal…',
      fields: pl => { const c = DB.getCourse(pl.courseId);
        return [c ? DB.courseTitle(c) : '', c ? c.subtest : '', c ? (c.mainClasses || []) : [], DB.planTeacherNames(pl, ' '), pl.topic, pl.note,
          pl.cancelReason, pl.date, UI.fmtYMD(pl.date), pl.time, (DB.PLAN_STATUS[pl.status] || {}).label || pl.status]; },
      filters: [
        { key: 'course', label: 'Semua kelas', get: pl => pl.courseId,
          options: courseIds.map(id => DB.getCourse(id)).filter(Boolean).map(c => ({ value: c.id, label: DB.courseTitle(c) })) },
        { key: 'status', label: 'Semua status', get: pl => pl.status,
          options: Object.keys(DB.PLAN_STATUS).map(k => ({ value: k, label: DB.PLAN_STATUS[k].label || k })) }
      ].concat(tutorIds.length > 1 ? [{ key: 'tutor', label: 'Semua tutor', get: pl => DB.planTeacherIds(pl),
        options: tutorIds.map(id => DB.getUser(id)).filter(Boolean).map(u => ({ value: u.id, label: u.name })) }] : []),
      dateRange: o.dates ? (pl => pl.date) : null,
      sorts: o.newestFirst
        ? [{ key: 'new', label: 'Terbaru', cmp: (a, b) => byDateTime(b, a) }, { key: 'old', label: 'Terlama', cmp: byDateTime }]
        : [{ key: 'old', label: 'Terdekat', cmp: byDateTime }, { key: 'new', label: 'Terjauh', cmp: (a, b) => byDateTime(b, a) }],
      pageSize: o.pageSize || 12,
      empty: o.empty,
      render: o.render,
      onPaint: o.onPaint
    });
  }

  /* =====================================================================
   * HALAMAN JADWAL (Admin & Tutor)
   * ===================================================================*/
  function renderJadwalPage(container, user) {
    const part = splitPlans(visiblePlans(user));
    const tabs = [
      ['today', '📅', `Hari Ini (${part.today.length})`],
      ['upcoming', '⏭️', `Akan Datang (${part.upcoming.length})`],
      ['war', '🗂️', 'War Jadwal'],
      ['past', '✅', `Selesai (${part.past.length})`],
      ['ulasan', '⭐', `Ulasan (${global.SessionReviews ? SessionReviews.visibleTo(user).length : 0})`]
    ];
    const tab = tabs.some(t => t[0] === pageTab[user.id]) ? pageTab[user.id] : 'war';
    container.innerHTML = `
      <div class="subtabs" role="tablist" aria-label="Jadwal kelas">
        ${tabs.map(([k, ic, label]) => `<button type="button" role="tab" class="subtab-btn ${k === tab ? 'active' : ''}" aria-selected="${k === tab}" data-jtab="${k}">${ic} ${label}</button>`).join('')}
        <button type="button" class="subtab-btn is-link" data-jgo="rencana-materi" title="Materi tiap minggu per subtest — menjadi pilihan Materi di setiap pertemuan">📚 Rencana Materi ↗</button>
      </div>
      <div id="jadwalBox"></div>`;
    const box = container.querySelector('#jadwalBox');
    const reload = () => renderJadwalPage(container, user);
    container.querySelectorAll('[data-jtab]').forEach(b => b.addEventListener('click', () => {
      if (pageTab[user.id] === b.dataset.jtab && b.classList.contains('active')) return;
      pageTab[user.id] = b.dataset.jtab;
      reload();
    }));
    container.querySelector('[data-jgo]').addEventListener('click', () => Dashboard.navigate('rencana-materi'));
    if (tab === 'war') renderWarSheet(box, user, reload);
    else if (tab === 'ulasan') SessionReviews.renderStaff(box, user);
    else renderAgenda(box, user, tab, part[tab], reload);
    watchPhases(container, () => visiblePlans(user), reload);
  }

  /* =====================================================================
   * TAMPILAN MENTEE & ORANG TUA (baca-saja)
   * ===================================================================*/
  function renderPlanTable(container, user, opts) {
    const o = opts || {};
    const studentId = o.studentId || user.id;
    const student = DB.getUser(studentId);
    const all = DB.getClassPlansForStudent(studentId);
    const part = splitPlans(all);

    // Mentee yang melihat jadwalnya sendiri dapat memberi ulasan anonim untuk kelas yang sudah selesai.
    const reviewer = user.role === 'siswa' && studentId === user.id && global.SessionReviews ? user : null;
    const rowsHtml = (list) => list.map(pl => {
      const course = DB.getCourse(pl.courseId);
      const lbl = course ? courseRowLabel(course) : { main: '-', icon: '📘' };
      const link = meetingLinkOf(pl, course);
      const ended = DB.planEnded(pl);
      const canJoin = pl.status === 'fixed' && link && !ended;
      const review = reviewer && ended ? SessionReviews.rowActionHtml(pl, reviewer) : '';
      return `<tr class="${pl.status === 'cancelled' ? 'row-cancelled' : ''}">
        <td>${UI.fmtYMD(pl.date)}<div class="muted small">${esc(planTimeLabel(pl))}</div></td>
        <td><strong>${lbl.icon} ${esc(lbl.main)}</strong></td>
        <td>${pl.topic ? esc(pl.topic) : '<span class="muted">Belum diisi</span>'}</td>
        <td>${esc(tutorLabel(pl))}</td>
        <td>${statusBadge(pl.status)}</td>
        <td>${canJoin
          ? `<a class="btn btn-sm btn-success" href="${esc(link)}" target="_blank" rel="noopener noreferrer">🎥 Masuk</a>`
          : (review || `<span class="muted small">${pl.status === 'cancelled' ? 'Dibatalkan' : (ended ? 'Selesai' : 'Menunggu')}</span>`)}</td>
      </tr>`;
    }).join('');
    const tableFor = (list) => `<div class="table-wrap"><table class="table">
        <thead><tr><th>Tanggal</th><th>Kelas</th><th>Materi</th><th>Tutor</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${rowsHtml(list)}</tbody>
      </table></div>`;

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card accent-success"><div class="label">Kelas Hari Ini</div><div class="value">${part.today.length}</div><div class="sub">${part.today.filter(p => p.status === 'fixed').length} sudah fix</div></div>
        <div class="stat-card accent-primary"><div class="label">Akan Datang</div><div class="value">${part.upcoming.length}</div><div class="sub">rencana kelas</div></div>
        <div class="stat-card accent-warning"><div class="label">Menunggu Validasi</div><div class="value">${part.today.concat(part.upcoming).filter(p => p.status === 'draft').length}</div><div class="sub">belum dipastikan tutor</div></div>
        <div class="stat-card accent-danger"><div class="label">Dibatalkan</div><div class="value">${all.filter(p => p.status === 'cancelled').length}</div></div>
      </div>

      ${reviewer ? SessionReviews.promptCardHtml(reviewer) : ''}
      ${o.showChildName && student ? `<div class="alert alert-info">Menampilkan jadwal kelas <strong>${esc(student.name)}</strong> (${esc(student.kelas || '-')}).</div>` : ''}

      <div class="card">
        <div class="card-header">${UI.secHead('📅', `Kelas Hari Ini (${part.today.length})`, 'Klik "Masuk Kelas" untuk membuka Zoom / Google Meet')}</div>
        ${part.today.length === 0 ? emptyState('Tidak ada kelas tersisa hari ini.')
          : `<div class="plan-list">${part.today.map(pl => planCardHtml(pl, {})).join('')}</div>`}
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('🗂️', 'Rencana Kelas (Akan Datang)', 'Tabel rencana kelas yang disusun tutor')}</div>
        <div id="planUpcoming"></div>
      </div>

      <div class="card">
        <div class="card-header">${UI.secHead('✅', 'Riwayat Kelas', `${part.past.length} pertemuan`)}</div>
        <div id="planPast"></div>
      </div>`;
    mountPlanSearch(container.querySelector('#planUpcoming'), part.upcoming, {
      stateKey: `plan-up-${studentId}`, dates: true, empty: 'Belum ada rencana kelas ke depan.', render: tableFor
    });
    const reload = () => renderPlanTable(container, user, o);
    mountPlanSearch(container.querySelector('#planPast'), part.past, {
      stateKey: `plan-past-${studentId}`, dates: true, newestFirst: true, empty: 'Belum ada riwayat kelas.', render: tableFor,
      onPaint: reviewer ? (box) => SessionReviews.bind(box, reviewer, reload) : null
    });
    if (reviewer) SessionReviews.bind(container.querySelector('.rv-prompt') || document.createElement('div'), reviewer, reload);

    if (global.Effects) Effects.enhance(container);
    if (global.Responsive) Responsive.apply(container);
  }

  /* =====================================================================
   * JADWAL MENTEE & ORANG TUA — 2 halaman:
   *   1. Jadwal Kelasku   : kelas yang diikuti (dengan tautan masuk kelas)
   *   2. Kelas Utama Lain : jadwal kelas utama lain (baca-saja, tanpa tautan)
   * ===================================================================*/
  function renderStudentSchedule(container, user, opts) {
    const o = opts || {};
    const studentId = o.studentId || user.id;
    const student = DB.getUser(studentId) || user;
    const key = user.id + '|' + studentId;
    const tab = scheduleTab[key] || 'mine';
    const myIds = new Set(DB.getEnrollmentsByStudent(studentId).map(e => e.courseId));
    const activeCourses = DB.getCourses().filter(c => c.active !== false);
    // Kelas utama milik mentee: kelas di profil + kelas utama dari kelas subtest yang diikuti.
    const myMains = new Set([student.kelas].concat(activeCourses.filter(c => myIds.has(c.id)).flatMap(c => c.mainClasses || [])).filter(Boolean));
    // Semua kelas utama: daftar resmi + yang hanya tercatat di kelas subtest.
    const allMains = [...new Set(DB.getMainClasses().concat(activeCourses.flatMap(c => c.mainClasses || [])))];
    const otherMains = allMains.filter(m => !myMains.has(m)
      && activeCourses.some(c => (c.mainClasses || []).includes(m) && !myIds.has(c.id)));
    container.innerHTML = `
      <div class="subtabs" role="tablist">
        <button type="button" class="subtab-btn ${tab === 'mine' ? 'active' : ''}" data-stab="mine" role="tab" aria-selected="${tab === 'mine'}">📚 Jadwal ${o.studentId && o.studentId !== user.id ? 'Kelas Anak' : 'Kelasku'}</button>
        <button type="button" class="subtab-btn ${tab === 'others' ? 'active' : ''}" data-stab="others" role="tab" aria-selected="${tab === 'others'}">🏫 Kelas Utama Lain (${otherMains.length})</button>
      </div>
      <div id="stSchedBox"></div>`;
    const reload = () => renderStudentSchedule(container, user, o);
    container.querySelectorAll('[data-stab]').forEach(b => b.addEventListener('click', () => {
      scheduleTab[key] = b.dataset.stab;
      reload();
    }));
    const box = container.querySelector('#stSchedBox');
    if (tab === 'others') renderOtherMainClasses(box, student, otherMains, myIds, Object.assign({}, o, { myMains: [...myMains] }));
    else renderPlanTable(box, user, o);
    watchPhases(container, () => DB.getClassPlansForStudent(studentId), reload);
  }

  function renderOtherMainClasses(box, student, mains, myIds, o) {
    const mainSet = new Set(mains);
    const courses = DB.getCourses().filter(c => c.active !== false && !myIds.has(c.id) && (c.mainClasses || []).some(m => mainSet.has(m)));
    const cids = new Set(courses.map(c => c.id));
    const nowP = DB.nowParts();
    const plans = DB.getClassPlans().filter(p => cids.has(p.courseId) && DB.planPhase(p, nowP) !== 'ended').sort(byDateTime);
    const today = plans.filter(p => p.date === nowP.ymd);
    box.innerHTML = `
      <div class="alert alert-info small">Jadwal kelas utama lain hanya untuk dilihat (tanpa tautan masuk kelas).
        ${(o.myMains || []).length ? `Kelas utama ${o.showChildName ? esc(student.name) : 'kamu'}: <strong>${esc(o.myMains.join(', '))}</strong>.` : ''}</div>
      ${!mains.length ? emptyState('Belum ada kelas utama lain yang memiliki jadwal.') : `
      <div class="stats-grid">
        <div class="stat-card accent-primary"><div class="label">Kelas Utama Lain</div><div class="value">${mains.length}</div><div class="sub">${courses.length} kelas subtest</div></div>
        <div class="stat-card accent-success"><div class="label">Sesi Hari Ini</div><div class="value">${today.filter(p => p.status !== 'cancelled').length}</div></div>
        <div class="stat-card accent-warning"><div class="label">Akan Datang</div><div class="value">${plans.length}</div><div class="sub">rencana kelas</div></div>
      </div>
      <div class="card">
        <div class="card-header">${UI.secHead('🏫', 'Jadwal Kelas Utama Lain', 'pilih kelas utama untuk menyaring')}</div>
        <div id="otherPlans"></div>
      </div>`}`;
    if (!mains.length) return;
    const mainOf = (pl) => { const c = DB.getCourse(pl.courseId); return ((c && c.mainClasses) || []).filter(m => mainSet.has(m)); };
    DataSearch.mount({
      container: box.querySelector('#otherPlans'),
      items: plans,
      stateKey: 'plan-other-' + student.id,
      placeholder: 'Cari kelas utama, subtest, tutor, atau materi…',
      fields: pl => { const c = DB.getCourse(pl.courseId);
        return [mainOf(pl), c ? c.subtest : '', c ? DB.courseTitle(c) : '', DB.planTeacherNames(pl, ' '), pl.topic, UI.fmtYMD(pl.date), pl.time]; },
      filters: [
        { key: 'main', label: 'Semua kelas utama', get: pl => mainOf(pl), options: mains.map(m => ({ value: m, label: m })) },
        { key: 'sub', label: 'Semua subtest', get: pl => (DB.getCourse(pl.courseId) || {}).subtest || '',
          options: [...new Set(courses.map(c => c.subtest).filter(Boolean))].map(x => ({ value: x, label: (DB.subtestByName(x) || {}).short || x })) }
      ],
      dateRange: pl => pl.date,
      sorts: [{ key: 'old', label: 'Terdekat', cmp: byDateTime }],
      pageSize: 15,
      empty: 'Belum ada jadwal ke depan untuk kelas utama ini.',
      render: (rows) => `<div class="table-wrap"><table class="table">
        <thead><tr><th>Tanggal</th><th>Kelas utama</th><th>Subtest</th><th>Tutor</th><th>Materi</th><th>Status</th></tr></thead>
        <tbody>${rows.map(pl => { const c = DB.getCourse(pl.courseId);
          return `<tr class="${pl.status === 'cancelled' ? 'row-cancelled' : ''}">
            <td>${UI.fmtYMD(pl.date)}<div class="muted small">${esc(planTimeLabel(pl))}</div></td>
            <td><strong>${esc(mainOf(pl).join(', '))}</strong></td>
            <td>${c ? courseRowLabel(c).icon : '📘'} ${esc(subShort(c))}</td>
            <td>${esc(tutorLabel(pl))}</td>
            <td>${pl.topic ? esc(pl.topic) : '<span class="muted">Belum diisi</span>'}</td>
            <td>${statusBadge(pl.status)}</td></tr>`; }).join('')}</tbody></table></div>`
    });
    if (global.Effects) Effects.enhance(box);
    if (global.Responsive) Responsive.apply(box);
  }

  global.Jadwal = {
    plansForUser, courseScheduleCardHtml, renderStudentSchedule, renderJadwalPage, groupByMainClass,
    planTimeLabel, tutorLabel
  };
})(window);
