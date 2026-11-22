/* =====================================================================
 * js/audit-catalog.js — katalog Riwayat Aktivitas (dipakai browser & server)
 * ---------------------------------------------------------------------
 * Menerjemahkan perubahan data (kunci, id, sebelum, sesudah) menjadi
 * kalimat yang mudah dibaca admin, mis. 'Memperbarui kelas "PK 11-A"
 * (jadwal, tutor)'. Dipakai oleh:
 *  - server (api/_lib/audit.js): setiap perubahan yang diterima /api/rubela
 *    dicatat otomatis atas nama pelaku dari sesi (tidak dapat dipalsukan);
 *  - mode lokal (js/audit.js): perubahan localStorage dicatat dengan aturan sama.
 *
 * Satu entri riwayat dapat mewakili beberapa perubahan sejenis dari pelaku
 * yang sama dalam 10 menit (mis. "Mengisi presensi 24 peserta di kelas …"),
 * sehingga riwayat tetap lengkap tanpa ribuan baris.
 *
 * Tidak dicatat (privasi/kebisingan): chat pribadi, kritik & saran (bisa anonim),
 * ulasan sesi anonim, chat AI, Mesin Waktu, notifikasi, riwayat jawaban &
 * progres kartu kosakata, status Ruang Belajar, jawaban sementara ujian.
 * ===================================================================*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AuditCatalog = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WINDOW_MS = 10 * 60000;          // perubahan sejenis dalam 10 menit digabung
  const MAX_IDS = 60;                    // id record yang diingat per entri (hitungan unik)
  const MAX_NAMES = 6;
  const RETENTION_DAYS = 180;

  /* Kategori (urutan = urutan saringan di halaman admin). */
  const CATS = {
    akun: 'Akun & profil', kelas: 'Kelas & pendaftaran', konten: 'Materi & konten kelas', soal: 'Bank Soal & materi soal',
    ujian: 'CBT & tryout', tugas: 'Tugas & penilaian', presensi: 'Presensi', jadwal: 'Jadwal & rencana',
    keuangan: 'Keuangan', course: 'Course Mandiri', gamifikasi: 'Streak, Arena & Game', komunitas: 'Grup, berita & motivasi',
    tools: 'Data PTN & seleksi', pengaturan: 'Pengaturan', keamanan: 'Login & keamanan'
  };
  const ROLE = { admin: 'Admin', guru: 'Tutor', siswa: 'Mentee', orangtua: 'Orang Tua' };
  const OP_LABEL = { create: 'Tambah', update: 'Ubah', delete: 'Hapus', other: 'Aksi' };
  const VERB = { create: 'Menambah', update: 'Memperbarui', delete: 'Menghapus' };
  const ATT = { hadir: 'Hadir', terlambat: 'Terlambat', izin: 'Izin', sakit: 'Sakit', alfa: 'Alfa' };
  const LEARN = { latihan: 'Latihan soal', reading: 'Reading Text', tantangan: 'Tantangan harian', games: 'Games Area',
    katabaku: 'Kata Baku', vocab: 'Vocab Inggris', eyd: 'Tantangan EYD', tryout: 'Tryout', tugas: 'Tugas', kelas: 'Kelas', target: 'Target harian' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  /* ---------------- teks ---------------- */
  const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
  function plain(v, n) {
    const s = String(v == null ? '' : v).replace(/<[^>]*>/g, ' ').replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, m => ENT[m])
      .replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();
    const max = n || 70;
    return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
  }
  function ymd(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] || m[2]} ${m[1]}` : '';
  }
  const rupiah = (n) => 'Rp ' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const q = (s) => (s ? `"${s}"` : '');

  /* ---------------- rujukan nama ---------------- */
  /** Judul kelas ringkas tanpa DB (server): judul tersimpan, atau kelas utama + subtest. */
  function courseName(c) {
    if (!c) return '';
    const t = plain(c.title, 60);
    if (t) return t.split(/\s+[—–]\s+/)[0];
    return plain([(c.mainClasses || []).join(', '), c.subtest].filter(Boolean).join(' • '), 60) || 'kelas';
  }
  const userName = (u) => (u ? plain(u.name || u.username, 50) : '');
  function refName(ctx, k, id) {
    if (!id || !ctx || typeof ctx.ref !== 'function') return '';
    const r = ctx.ref(k, id);
    if (!r) return '';
    if (k === 'lms_courses') return courseName(r);
    if (k === 'lms_users') return userName(r);
    return plain(r.title || r.name, 60);
  }
  const inCourse = (ctx, id, prep) => { const n = refName(ctx, 'lms_courses', id); return n ? `${prep || 'di'} kelas ${q(n)}` : ''; };

  /* ---------------- field ---------------- */
  /** Field yang diubah: label yang dikenal; field bising diabaikan. null = tidak ada perubahan berarti. */
  const ALWAYS_IGNORE = ['updatedAt', 'updated_at', 'ver', 'seq', 'lastSeen', 'lastLogin', 'lastActiveAt', '_ver'];
  function changedFields(before, after, labels, ignore) {
    const skip = new Set(ALWAYS_IGNORE.concat(ignore || []));
    const keys = new Set(Object.keys(before || {}).concat(Object.keys(after || {})));
    const out = [];
    let other = false;
    keys.forEach(f => {
      if (skip.has(f)) return;
      const a = before ? before[f] : undefined, b = after ? after[f] : undefined;
      if (JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b)) return;
      if (labels && labels[f]) { if (!out.includes(labels[f])) out.push(labels[f]); } else other = true;
    });
    if (!out.length && !other) return null;
    if (other) out.push(out.length ? 'data lain' : 'detail');
    return out;
  }

  /* ---------------- spesifikasi per kunci ----------------
   * code: nama aksi (mis. course → course.update); cat: kategori; noun: sebutan;
   * name(r, ctx): nama record; scope(r): pengelompokan (mis. per kelas); where(r, ctx): keterangan tempat;
   * fields: label field penting; ignore: field bising; refs(r): rujukan nama yang perlu dibaca server;
   * custom(op, before, after, ctx): override { verb, noun, name, where, tag, extra, action, fields } atau null = lewati. */
  const SPEC = {
    lms_users: {
      code: 'user', cat: 'akun', noun: 'akun', name: r => userName(r),
      fields: { name: 'nama', username: 'username', email: 'email', phone: 'nomor HP', whatsapp: 'WhatsApp', status: 'status akun', role: 'peran',
        kelas: 'kelas utama', subtests: 'subtest diikuti', eduStatus: 'status pendidikan', photo: 'foto profil', birthDate: 'tanggal lahir',
        religion: 'agama', targetUniv: 'kampus tujuan', targetMajor: 'jurusan tujuan', utbkTarget: 'target skor UTBK', subjects: 'subtest ampuan',
        subject: 'subtest ampuan', salaryRate: 'tarif gaji', childIds: 'anak', batchId: 'angkatan', password: 'password', streakShare: 'berbagi streak',
        streakTz: 'zona waktu streak', gameAvailable: 'status main game', bio: 'bio' },
      ignore: ['tourDone', 'tours', 'prefs', 'theme', 'notifPrefs', 'exit', 'createdAt'],
      custom(op, b, a, ctx) {
        const r = a || b;
        const role = ROLE[r.role] || '';
        const self = ctx.actor && ctx.actor.id === r.id;
        if (op === 'update' && self) return { verb: 'Memperbarui', noun: 'profil sendiri', name: '' };
        if (op === 'update' && b && a && (b.status || 'Aktif') !== (a.status || 'Aktif')) {
          return { verb: a.status === 'Dikeluarkan' ? 'Mengeluarkan' : 'Mengubah status', noun: 'akun ' + role, extra: `${b.status || 'Aktif'} → ${a.status || 'Aktif'}`, action: 'user.status' };
        }
        return { noun: 'akun ' + role };
      }
    },
    lms_class_options: { code: 'mainclass', cat: 'kelas', noun: 'daftar kelas utama', name: () => '' },
    lms_courses: {
      code: 'course', cat: 'kelas', noun: 'kelas', name: r => courseName(r),
      fields: { title: 'judul', label: 'label', subtest: 'subtest', mainClasses: 'kelas utama', teacherIds: 'tutor', teacherId: 'tutor', schedule: 'jadwal rutin',
        meetingLink: 'tautan pertemuan', password: 'password kelas', price: 'harga', active: 'status aktif', description: 'deskripsi', category: 'kategori', color: 'warna' },
      custom(op, b, a) {
        if (op === 'update' && b && a && (b.active !== false) !== (a.active !== false)) return { verb: a.active === false ? 'Menonaktifkan' : 'Mengaktifkan', action: 'course.active', fields: [] };
        return {};
      }
    },
    lms_enrollments: {
      code: 'enroll', cat: 'kelas', noun: 'mentee', scope: r => r.courseId, refs: r => [['lms_users', r.studentId], ['lms_courses', r.courseId]],
      name: (r, ctx) => refName(ctx, 'lms_users', r.studentId) || 'mentee',
      custom(op, b, a, ctx) {
        const r = a || b;
        const self = ctx.actor && ctx.actor.id === r.studentId;
        if (op === 'create') return self ? { verb: 'Bergabung', noun: 'ke kelas', name: refName(ctx, 'lms_courses', r.courseId), where: '' }
          : { verb: 'Mendaftarkan', where: inCourse(ctx, r.courseId, 'ke') };
        if (op === 'delete') return self ? { verb: 'Keluar', noun: 'dari kelas', name: refName(ctx, 'lms_courses', r.courseId), where: '' }
          : { verb: 'Melepas', where: inCourse(ctx, r.courseId, 'dari') };
        return null;                                     // perubahan kecil pendaftaran (cap waktu) tidak dicatat
      }
    },
    lms_batches: { code: 'batch', cat: 'kelas', noun: 'angkatan', name: r => plain(r.name, 50), fields: { name: 'nama', startDate: 'tanggal mulai', endDate: 'tanggal selesai', active: 'status' } },

    lms_materials: { code: 'material', cat: 'konten', noun: 'materi', name: r => plain(r.title), scope: r => r.courseId, refs: r => [['lms_courses', r.courseId]],
      where: (r, ctx) => inCourse(ctx, r.courseId), fields: { title: 'judul', content: 'isi', link: 'tautan', heldAt: 'waktu pertemuan', topicId: 'materi', subtopicId: 'sub materi', sortKey: 'urutan', releaseAt: 'jadwal rilis' } },
    lms_modules: { code: 'module', cat: 'konten', noun: 'modul', name: r => plain(r.title), scope: r => r.courseId, refs: r => [['lms_courses', r.courseId]],
      where: (r, ctx) => inCourse(ctx, r.courseId), fields: { title: 'judul', description: 'deskripsi', sections: 'isi modul', link: 'tautan', sortKey: 'urutan' } },
    lms_recordings: { code: 'recording', cat: 'konten', noun: 'rekaman kelas', name: r => plain(r.title), scope: r => r.courseId, refs: r => [['lms_courses', r.courseId]],
      where: (r, ctx) => inCourse(ctx, r.courseId), fields: { title: 'judul', url: 'tautan video', recordedAt: 'waktu rekaman', notes: 'catatan', sortKey: 'urutan' } },
    lms_assignments: { code: 'assignment', cat: 'konten', noun: 'tugas', name: r => plain(r.title), scope: r => r.courseId, refs: r => [['lms_courses', r.courseId]],
      where: (r, ctx) => inCourse(ctx, r.courseId), fields: { title: 'judul', description: 'instruksi', dueDate: 'tenggat', questionIds: 'soal', mode: 'jenis', points: 'poin', sortKey: 'urutan' } },
    lms_announcements: { code: 'announcement', cat: 'konten', noun: 'pengumuman', name: r => plain(r.title || r.text), scope: r => r.courseId || '',
      refs: r => [['lms_courses', r.courseId]], where: (r, ctx) => inCourse(ctx, r.courseId), fields: { title: 'judul', content: 'isi', text: 'isi', pinned: 'sematan' } },
    lms_whiteboards: { code: 'whiteboard', cat: 'konten', noun: 'whiteboard', name: r => plain(r.title || r.name, 50), scope: r => r.courseId || '',
      refs: r => [['lms_courses', r.courseId]], where: (r, ctx) => inCourse(ctx, r.courseId), fields: { title: 'judul', name: 'judul' }, ignore: ['thumb', 'viewport', 'cursor'] },

    lms_questions: { code: 'question', cat: 'soal', noun: 'soal Bank Soal', name: r => plain(r.text, 50), scope: r => r.subject || '',
      where: r => (r.subject ? `(${plain(r.subject, 50)})` : ''),
      fields: { text: 'teks soal', options: 'pilihan', correctIndex: 'kunci', correctIndices: 'kunci', answers: 'jawaban', statements: 'pernyataan', pairs: 'pasangan',
        orderItems: 'urutan', explanation: 'pembahasan', explanationVideo: 'video pembahasan', subject: 'subtest', difficulty: 'tingkat', topicId: 'materi',
        subtopicId: 'sub materi', questionType: 'format', passageId: 'teks bacaan', points: 'poin', part: 'bagian' } },
    lms_topics: { code: 'topic', cat: 'soal', noun: 'materi', name: r => plain(r.name, 60), scope: r => r.subtest || '',
      custom: (op, b, a) => ({ noun: (a || b).parentId ? 'sub materi' : 'materi' }), fields: { name: 'nama', order: 'urutan', parentId: 'induk' } },
    lms_subtests: { code: 'subtest', cat: 'soal', noun: 'subtest', name: r => plain(r.name, 60), fields: { name: 'nama', short: 'singkatan', active: 'status', defaultMinutes: 'durasi', icon: 'ikon', order: 'urutan' } },
    lms_passages: { code: 'passage', cat: 'soal', noun: 'teks bacaan', name: r => plain(r.title || r.html, 50), fields: { title: 'judul', html: 'isi teks', subject: 'subtest' } },
    lms_game_questions: { code: 'gamequestion', cat: 'soal', noun: 'soal game', name: r => plain(r.text || r.title, 50), scope: r => r.subject || '',
      fields: { text: 'teks soal', options: 'pilihan', correctIndex: 'kunci', active: 'status', games: 'game', explanation: 'pembahasan', subject: 'subtest' } },
    lms_security_questions: { code: 'securityq', cat: 'soal', noun: 'soal verifikasi login', name: r => plain(r.text, 50), fields: { text: 'teks soal', options: 'pilihan', correctIndex: 'kunci', active: 'status' } },
    lms_vocab_items: { code: 'vocab', cat: 'soal', noun: 'kosakata', name: r => plain(r.word || r.baku || r.term, 40), fields: { word: 'kata', baku: 'kata baku', arti: 'arti', active: 'status' } },
    lms_cbt_contribs: { code: 'contrib', cat: 'ujian', noun: 'setoran soal tryout', name: r => plain(r.subtest || '', 40), refs: r => [['lms_cbts', r.cbtId]],
      where: (r, ctx) => { const n = refName(ctx, 'lms_cbts', r.cbtId); return n ? `untuk ${q(n)}` : ''; },
      custom(op, b, a) {
        if (op === 'update' && b && a && b.status !== a.status) return { verb: a.status === 'accepted' ? 'Menerima' : a.status === 'rejected' ? 'Menolak' : 'Memperbarui', action: 'contrib.review', fields: [] };
        return {};
      } },

    lms_question_reports: { code: 'report', cat: 'soal', noun: 'laporan soal', name: r => plain(r.text, 50),
      custom(op, b, a) {
        if (op === 'create') return { verb: 'Mengirim', fields: [] };
        if (op === 'update' && b && a && b.status !== a.status) return { verb: a.status === 'fixed' ? 'Menyelesaikan' : a.status === 'dismissed' ? 'Mengabaikan' : 'Membuka lagi', action: 'report.handle', fields: [] };
        return null;
      } },

    lms_delete_requests: { code: 'delreq', cat: 'soal', noun: 'permintaan hapus', name: r => plain(r.label, 50),
      custom(op, b, a) {
        if (op === 'create') return { verb: 'Mengajukan', fields: [] };
        if (op === 'update' && b && a && b.status !== a.status) return { verb: a.status === 'approved' ? 'Menyetujui' : a.status === 'rejected' ? 'Menolak' : 'Membatalkan', action: 'delreq.decide', fields: [] };
        return null;
      } },

    lms_cbts: { code: 'cbt', cat: 'ujian', noun: 'ujian', name: r => plain(r.title, 60),
      fields: { title: 'judul', sections: 'subtest & soal', questionIds: 'soal', startAt: 'waktu mulai', endAt: 'waktu selesai', durationMinutes: 'durasi',
        security: 'keamanan', courseIds: 'kelas sasaran', targetClasses: 'kelas sasaran', status: 'status terbit', publishAt: 'jadwal terbit', extensions: 'susulan & tambahan waktu',
        remedial: 'remedial', points: 'poin', showResult: 'tampilan hasil', description: 'deskripsi' },
      custom(op, b, a) {
        const r = a || b;
        const noun = r.kind === 'tryout' ? 'tryout' : 'ujian';
        if (op === 'update' && b && a && r.kind === 'tryout' && b.status !== 'published' && a.status === 'published') return { verb: 'Menerbitkan', noun, action: 'cbt.publish', fields: [] };
        return { noun };
      } },
    lms_cbt_attempts: { code: 'attempt', cat: 'ujian', noun: 'ujian', refs: r => [['lms_cbts', r.cbtId], ['lms_users', r.studentId]],
      name: (r, ctx) => refName(ctx, 'lms_cbts', r.cbtId) || 'ujian',
      custom(op, b, a, ctx) {
        const r = a || b;
        const own = ctx.actor && ctx.actor.id === r.studentId;
        const who = refName(ctx, 'lms_users', r.studentId);
        if (op === 'delete') return { verb: 'Menghapus hasil', where: who ? `milik ${who}` : '' };
        if (own) {
          if (a && a.submittedAt && !(b && b.submittedAt)) return { verb: 'Mengumpulkan', action: 'attempt.submit', tag: a.score != null ? `skor ${Math.round(Number(a.score))}` : '', fields: [] };
          if (op === 'create') return { verb: 'Mulai mengerjakan', action: 'attempt.start', fields: [] };
          return null;                                   // simpan otomatis jawaban: tidak dicatat
        }
        return { verb: 'Memperbarui hasil', where: who ? `milik ${who}` : '', action: 'attempt.review' };
      } },

    lms_submissions: { code: 'submission', cat: 'tugas', noun: 'tugas', refs: r => [['lms_assignments', r.assignmentId], ['lms_users', r.studentId]],
      name: (r, ctx) => refName(ctx, 'lms_assignments', r.assignmentId) || 'tugas', ignore: ['violations', 'notifiedAt'],
      fields: { content: 'jawaban', answers: 'jawaban', grade: 'nilai', feedback: 'umpan balik', files: 'lampiran', attachments: 'lampiran' },
      custom(op, b, a, ctx) {
        const r = a || b;
        const own = ctx.actor && ctx.actor.id === r.studentId;
        const who = refName(ctx, 'lms_users', r.studentId);
        if (op === 'delete') return { verb: 'Menghapus pengumpulan', where: who ? `milik ${who}` : '' };
        if (own) return op === 'create' ? { verb: 'Mengumpulkan', action: 'submission.send', fields: [] } : { verb: 'Memperbarui jawaban', action: 'submission.edit', fields: [] };
        if (a && a.grade != null && (!b || b.grade !== a.grade)) return { verb: 'Menilai', where: who ? `milik ${who}` : '', tag: `nilai ${a.grade}`, action: 'submission.grade', fields: [] };
        return { verb: 'Memperbarui pengumpulan', where: who ? `milik ${who}` : '' };
      } },

    lms_attendance: { code: 'attendance', cat: 'presensi', noun: 'peserta', scope: r => (r.courseId || '') + '|' + (r.date || ''),
      refs: r => [['lms_users', r.userId], ['lms_courses', r.courseId]], name: (r, ctx) => refName(ctx, 'lms_users', r.userId) || 'peserta',
      where: (r, ctx) => [inCourse(ctx, r.courseId), ymd(r.date)].filter(Boolean).join(' • '),
      ignore: ['notifiedAt', 'markedBy', 'markedAt', 'createdAt'], fields: { status: 'status', note: 'catatan', planId: 'sesi' },
      custom(op, b, a) {
        if (op === 'delete') return { verb: 'Mengosongkan presensi', tag: ATT[b.status] || '' };
        if (op === 'update' && b && a && b.status === a.status && (b.note || '') === (a.note || '')) return null;
        return { verb: op === 'create' ? 'Mengisi presensi' : 'Mengubah presensi', tag: ATT[a.status] || a.status || '', action: 'attendance.mark', fields: [] };
      } },

    lms_class_plans: { code: 'plan', cat: 'jadwal', noun: 'pertemuan', scope: r => r.courseId || '', refs: r => [['lms_courses', r.courseId]],
      name: r => [ymd(r.date), r.time ? String(r.time).replace(':', '.') : ''].filter(Boolean).join(' '),
      where: (r, ctx) => inCourse(ctx, r.courseId),
      fields: { date: 'tanggal', time: 'jam', endTime: 'jam selesai', teacherIds: 'tutor', teacherId: 'tutor', topic: 'topik', note: 'catatan', meetingLink: 'tautan',
        courseId: 'kelas', materialPlanId: 'rencana materi', topicId: 'materi', subtopicId: 'sub materi' },
      ignore: ['confirmedAt', 'createdBy'],
      custom(op, b, a) {
        if (op === 'update' && b && a && b.status !== a.status) {
          const v = a.status === 'fixed' ? 'Memvalidasi' : a.status === 'cancelled' ? 'Membatalkan' : b.status === 'cancelled' ? 'Memulihkan' : 'Mengubah status';
          return { verb: v, action: 'plan.status', fields: [] };
        }
        return {};
      } },
    lms_material_plans: { code: 'matplan', cat: 'jadwal', noun: 'rencana materi', name: r => plain(r.title, 60), scope: r => r.subtest || r.courseId || '',
      where: r => (r.week ? `minggu ke-${r.week}` : ''), fields: { title: 'materi', subtopicName: 'sub materi', week: 'minggu', teacherIds: 'tutor', note: 'catatan', courseId: 'kelas', subtest: 'subtest' } },
    lms_events: { code: 'event', cat: 'jadwal', noun: 'agenda kalender', name: r => plain(r.title, 60), fields: { title: 'judul', date: 'tanggal', startDate: 'tanggal', endDate: 'tanggal selesai', description: 'deskripsi', type: 'jenis' } },
    lms_admission_events: { code: 'admission', cat: 'tools', noun: 'jadwal seleksi', name: r => plain(r.title, 60), fields: { title: 'judul', startDate: 'tanggal mulai', endDate: 'tanggal selesai', link: 'tautan', track: 'jalur' } },

    lms_payments: { code: 'payment', cat: 'keuangan', noun: 'pembayaran', refs: r => [['lms_users', r.studentId]],
      name: (r, ctx) => [refName(ctx, 'lms_users', r.studentId), rupiah(r.amount)].filter(Boolean).join(' • '),
      fields: { amount: 'nominal', status: 'status', method: 'metode', note: 'catatan', kind: 'jenis', paidAt: 'tanggal bayar', dueDate: 'jatuh tempo', proof: 'bukti' },
      custom(op, b, a) {
        if (op === 'update' && b && a && b.status !== a.status) {
          const v = a.status === 'paid' ? 'Mengonfirmasi' : a.status === 'cancelled' ? 'Membatalkan' : 'Mengubah status';
          return { verb: v, action: 'payment.status', fields: [], tag: a.status };
        }
        return {};
      } },
    lms_expenses: { code: 'expense', cat: 'keuangan', noun: 'pengeluaran', name: r => [plain(r.category, 30), rupiah(r.amount)].filter(Boolean).join(' • '),
      fields: { amount: 'nominal', category: 'kategori', note: 'catatan', date: 'tanggal' } },
    lms_salaries: { code: 'salary', cat: 'keuangan', noun: 'gaji', refs: r => [['lms_users', r.teacherId]],
      name: (r, ctx) => [refName(ctx, 'lms_users', r.teacherId), r.period, rupiah(r.amount)].filter(Boolean).join(' • '),
      fields: { amount: 'nominal', status: 'status', note: 'catatan', period: 'periode', paidAt: 'tanggal bayar' } },
    lms_hub_payments: { code: 'hubpay', cat: 'keuangan', noun: 'pembayaran course', refs: r => [['lms_users', r.studentId], ['lms_hub_courses', r.courseId]],
      name: (r, ctx) => [refName(ctx, 'lms_users', r.studentId), refName(ctx, 'lms_hub_courses', r.courseId)].filter(Boolean).join(' • '),
      fields: { status: 'status', amount: 'nominal', proof: 'bukti', note: 'catatan' },
      custom(op, b, a) {
        if (op === 'update' && b && a && b.status !== a.status) return { verb: a.status === 'approved' ? 'Menyetujui' : a.status === 'rejected' ? 'Menolak' : 'Mengubah status', action: 'hubpay.status', fields: [] };
        return {};
      } },

    lms_hub_courses: { code: 'hub', cat: 'course', noun: 'course mandiri', name: r => plain(r.title, 60),
      fields: { title: 'judul', subtitle: 'subjudul', description: 'deskripsi', sections: 'kurikulum', price: 'harga', active: 'status', tutorIds: 'tutor',
        enrollMode: 'cara bergabung', audience: 'sasaran', cover: 'sampul', outcomes: 'tujuan', requirements: 'persyaratan' } },

    /* Aktivitas belajar mentee (streak, game, Ruang Belajar) digabung per mentee per hari: satu catatan harian. */
    lms_learning_log: { code: 'learning', cat: 'gamifikasi', noun: 'aktivitas belajar', window: 'day', name: r => LEARN[r.type] || r.type,
      custom(op, b, a) {
        if (op !== 'create' || !a || a.type === 'login') return null;
        const m = a.meta || {};
        const res = m.total ? `${m.correct || 0}/${m.total} benar` : '';
        return { verb: 'Menyelesaikan', name: (LEARN[a.type] || a.type) + (res ? ` (${res})` : ''), action: 'learning.day', fields: [] };
      } },
    lms_game_scores: { code: 'gamescore', cat: 'gamifikasi', noun: 'aktivitas belajar', window: 'day', name: r => plain(r.gameName || r.game, 40),
      custom: (op, b, a) => (op === 'create' && a ? { verb: 'Menyelesaikan', name: `Game ${plain(a.gameName || a.game, 30)}${a.score != null ? ` (skor ${a.score})` : ''}`, action: 'learning.day', fields: [] } : null) },
    lms_game_battles: { code: 'battle', cat: 'gamifikasi', noun: 'battle', name: r => plain(r.game, 40), refs: r => [['lms_users', r.p2Id]],
      custom: (op, b, a, ctx) => (op === 'create' && a ? { verb: 'Membuat', where: a.p2Id ? `melawan ${refName(ctx, 'lms_users', a.p2Id) || 'mentee lain'}` : 'terbuka', fields: [] } : null) },
    lms_game_rooms: { code: 'gameroom', cat: 'gamifikasi', noun: 'ruang Main Bareng', name: r => plain(r.title || r.game, 40),
      custom: (op) => (op === 'create' ? { verb: 'Membuka', fields: [] } : op === 'delete' ? { verb: 'Menutup', fields: [] } : null) },
    lms_streak_grants: { code: 'streakgrant', cat: 'gamifikasi', noun: 'pembekuan streak', refs: r => [['lms_users', r.userId]],
      name: (r, ctx) => refName(ctx, 'lms_users', r.userId), custom: (op) => (op === 'create' ? { verb: 'Memberi', fields: [] } : op === 'delete' ? { verb: 'Mencabut', fields: [] } : null) },
    lms_study_sessions: { code: 'study', cat: 'gamifikasi', noun: 'aktivitas belajar', window: 'day', name: () => 'Ruang Belajar',
      custom: (op, b, a) => (op === 'create' && a ? { verb: 'Menyelesaikan', name: `Ruang Belajar${a.minutes ? ` (${Math.round(a.minutes)} menit)` : ''}`, action: 'learning.day', fields: [] } : null) },

    lms_groups: { code: 'group', cat: 'komunitas', noun: 'grup belajar', name: r => plain(r.name, 50), fields: { name: 'nama', memberIds: 'anggota', tutorIds: 'tutor', description: 'deskripsi', locked: 'kunci', archived: 'arsip' } },
    lms_group_posts: { code: 'grouppost', cat: 'komunitas', noun: '', refs: r => [['lms_groups', r.groupId]],
      name: (r) => plain(r.title || '', 50),
      custom(op, b, a, ctx) {
        const r = a || b;
        if (!r || r.kind === 'message') return null;    // obrolan grup tidak dicatat
        const KIND = { quiz: 'kuis', material: 'materi', announcement: 'pengumuman', discussion: 'diskusi' };
        const g = refName(ctx, 'lms_groups', r.groupId);
        if (op === 'update' && b && a && !b.deleted && a.deleted) return { verb: 'Menghapus', noun: KIND[r.kind] || 'kiriman', where: g ? `di grup ${q(g)}` : '', fields: [] };
        if (op === 'update') return null;
        return { verb: op === 'create' ? 'Membuat' : 'Menghapus', noun: KIND[r.kind] || 'kiriman', where: g ? `di grup ${q(g)}` : '', fields: [] };
      } },
    lms_birthday_wishes: { code: 'wish', cat: 'komunitas', noun: 'ucapan ulang tahun', name: () => '', fields: { status: 'tampilan', text: 'isi' } },
    lms_birthday_rewards: { code: 'reward', cat: 'komunitas', noun: 'hadiah ulang tahun', name: r => plain(r.title || r.name, 40) },
    lms_motivations: { code: 'motivation', cat: 'komunitas', noun: 'kata motivasi', name: r => plain(r.text, 50), fields: { text: 'kalimat', author: 'penulis', role: 'sasaran', active: 'status' } },
    lms_verses: { code: 'verse', cat: 'komunitas', noun: 'ayat', name: r => plain(r.ref || r.source || r.text, 40), fields: { text: 'isi', ref: 'sumber', religion: 'agama', active: 'status' } },
    lms_news: { code: 'news', cat: 'komunitas', noun: 'berita', name: r => plain(r.title, 60),
      custom(op, b, a) {
        if (op === 'update' && b && a && b.status !== 'published' && a.status === 'published') return { verb: 'Menerbitkan', action: 'news.publish', fields: [] };
        return {};
      }, fields: { title: 'judul', body: 'isi', content: 'isi', status: 'status', cover: 'sampul', publishAt: 'jadwal' } },
    lms_music_tracks: { code: 'music', cat: 'komunitas', noun: 'lagu', name: r => plain(r.title, 50), fields: { title: 'judul', active: 'status', order: 'urutan' } },
    lms_reading_texts: { code: 'reading', cat: 'soal', noun: 'Reading Text', name: r => plain(r.title, 50) },

    lms_ptn_campuses: { code: 'campus', cat: 'tools', noun: 'kampus', name: r => plain(r.name, 60), fields: { name: 'nama', short: 'singkatan', city: 'kota', province: 'provinsi', type: 'jenis', website: 'situs' } },
    lms_ptn_faculties: { code: 'faculty', cat: 'tools', noun: 'fakultas', name: r => plain(r.name, 60), refs: r => [['lms_ptn_campuses', r.campusId]],
      where: (r, ctx) => { const n = refName(ctx, 'lms_ptn_campuses', r.campusId); return n ? `di ${n}` : ''; } },
    lms_ptn_majors: { code: 'major', cat: 'tools', noun: 'jurusan', name: r => plain(r.name, 60), scope: r => r.campusId || '', refs: r => [['lms_ptn_campuses', r.campusId]],
      where: (r, ctx) => { const n = refName(ctx, 'lms_ptn_campuses', r.campusId); return n ? `di ${n}` : ''; },
      fields: { name: 'nama', capacity: 'daya tampung', applicants: 'peminat', avgScore: 'rata-rata skor', minScore: 'skor minimum', level: 'jenjang', year: 'tahun', subtests: 'bobot subtest' } },

    lms_settings: { code: 'settings', cat: 'pengaturan', noun: 'pengaturan', name: () => '' }
  };

  const SECRET = /(api|secret)[_-]?key|token|password|secret|vault/i;
  /** Kunci yang tidak dicatat sama sekali. */
  function audited(k) { return Object.prototype.hasOwnProperty.call(SPEC, k); }

  /**
   * Satu perubahan → deskripsi, atau null bila tidak perlu dicatat.
   * @param {{k:string, id:string, before:any, after:any, password?:boolean}} ch
   * @param {{actor:{id,role,name}, ref:(k,id)=>object|null}} ctx
   */
  function describe(ch, ctx) {
    const spec = SPEC[ch.k];
    if (!spec) return null;
    const b = ch.before == null ? null : ch.before, a = ch.after == null ? null : ch.after;
    if (!b && !a) return null;
    const op = !b ? 'create' : (!a ? 'delete' : 'update');

    if (ch.k === 'lms_settings') {
      const name = plain(ch.id, 60);
      const secret = SECRET.test(ch.id);
      const val = a == null ? '' : (typeof a === 'object' ? '' : plain(String(a), 40));
      return { k: ch.k, id: ch.id, cat: 'pengaturan', op: 'update', action: 'settings', scope: ch.id, verb: op === 'delete' ? 'Menghapus' : 'Mengubah',
        noun: 'pengaturan', name, where: '', fields: [], tag: '', extra: secret ? 'nilai rahasia' : (val ? '→ ' + val : '') };
    }
    if (ch.k === 'lms_class_options') {
      return { k: ch.k, id: ch.id, cat: 'kelas', op: 'update', action: 'mainclass.update', scope: '', verb: 'Memperbarui', noun: 'daftar kelas utama', name: '', where: '', fields: [], tag: '', extra: '' };
    }
    const rec = a || b;
    let fields = [];
    if (op === 'update') {
      fields = changedFields(b, a, spec.fields, spec.ignore);
      if (ch.password) fields = (fields || []).concat('password');
      if (!fields) return null;
    }
    const base = {
      verb: VERB[op], noun: spec.noun, name: spec.name ? spec.name(rec, ctx) : '',
      where: spec.where ? spec.where(rec, ctx) : '', tag: '', extra: '', action: spec.code + '.' + op, fields
    };
    let over = {};
    if (spec.custom) {
      over = spec.custom(op, b, a, ctx);
      if (over === null) return null;
    }
    const d = Object.assign(base, over || {});
    if (op === 'update' && Array.isArray(d.fields) && !d.fields.length && !over.verb) return null;
    return {
      k: ch.k, id: String(ch.id), cat: spec.cat, op, action: d.action, scope: spec.scope ? String(spec.scope(rec) || '') : '', window: spec.window || '',
      verb: d.verb, noun: d.noun, name: plain(d.name, 70), where: d.where || '', fields: (d.fields || []).slice(0, 8), tag: d.tag || '', extra: d.extra || ''
    };
  }
  /** Rujukan nama yang dibutuhkan describe (dibaca server sekaligus). */
  function refsOf(ch) {
    const spec = SPEC[ch.k];
    const rec = ch.after || ch.before;
    if (!spec || !spec.refs || !rec) return [];
    return spec.refs(rec).filter(x => x && x[1] && typeof x[1] === 'string');
  }

  /** Kalimat entri (tunggal maupun gabungan). */
  function render(e) {
    const n = Number(e.count) || 1;
    const names = (e.names || []).filter(Boolean);
    const noun = e.noun ? ' ' + e.noun : '';
    let s;
    if (n <= 1) s = `${e.verb}${noun}${names[0] ? ' ' + q(names[0]) : ''}`;
    else {
      const lim = e.window === 'day' ? MAX_NAMES : 3;
      const shown = names.slice(0, lim).map(q).join(', ');
      s = `${e.verb} ${n}${noun || ' data'}${shown ? ': ' + shown + (n > Math.min(lim, names.length) ? ` dan ${n - Math.min(lim, names.length)} lainnya` : '') : ''}`;
    }
    if (e.where) s += ' ' + e.where;
    if (e.fields && e.fields.length) s += ` (${e.fields.join(', ')})`;
    const tally = e.tally && Object.keys(e.tally).length ? Object.keys(e.tally).map(t => (n > 1 ? `${t} ${e.tally[t]}` : t)).join(' • ') : '';
    const tail = [tally, e.extra].filter(Boolean).join(' • ');
    return (tail ? `${s} • ${tail}` : s).slice(0, 300);
  }

  /** Id entri gabungan: pelaku + aksi + kelompok + jendela waktu (sama di semua perangkat). */
  function hash(s) {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  }
  const DAY_MS = 86400000, WIB_MS = 7 * 3600000;
  /** Jendela penggabungan: 10 menit, atau satu hari WIB untuk aktivitas belajar harian. */
  const bucketOf = (d, at) => (d.window === 'day' ? 'd' + Math.floor((at + WIB_MS) / DAY_MS) : Math.floor(at / WINDOW_MS));
  function entryId(actorId, d, at) {
    return 'au_' + hash([actorId, d.action, d.scope, bucketOf(d, at)].join('|'));
  }

  /**
   * Gabungkan deskripsi ke entri (baru atau yang sudah ada di jendela waktu yang sama).
   * Hitungan berdasarkan id record unik, jadi menyunting record yang sama berulang kali tetap 1.
   */
  function merge(entry, d, actor, at, batch) {
    const e = entry ? Object.assign({}, entry) : {
      id: entryId(actor.id, d, at), at, actorId: actor.id, actorName: plain(actor.name || actor.username, 60), actorRole: actor.role || '',
      action: d.action, cat: d.cat, op: d.op, verb: d.verb, noun: d.noun, where: d.where, scope: d.scope, targetKey: d.k, window: d.window || '',
      ids: [], names: [], fields: [], tally: {}, count: 0, extra: d.extra, auto: true
    };
    e.lastAt = at;
    if (batch) e.batch = batch;
    e.ids = (e.ids || []).slice();
    const fresh = !e.ids.includes(d.id);
    if (fresh) {
      if (e.ids.length < MAX_IDS) e.ids.push(d.id);
      e.count = (Number(e.count) || 0) + 1;
      if (d.name && (e.names || []).length < MAX_NAMES && !(e.names || []).includes(d.name)) e.names = (e.names || []).concat(d.name);
      if (d.tag) { e.tally = Object.assign({}, e.tally); e.tally[d.tag] = (e.tally[d.tag] || 0) + 1; }
    } else if (d.tag && e.count === 1) e.tally = { [d.tag]: 1 };     // satu record diubah lagi: status terakhir
    e.fields = [...new Set((e.fields || []).concat(d.fields || []))].slice(0, 8);
    if (d.extra) e.extra = d.extra;
    e.targetId = e.count === 1 ? d.id : null;
    e.detail = render(e);
    return e;
  }

  /** Entri tunggal di luar perubahan data (mis. masuk/keluar). */
  function eventEntry(actor, action, cat, detail, at, id) {
    return { id: id || 'au_' + hash([actor.id, action, at, Math.random()].join('|')), at, lastAt: at, actorId: actor.id, actorName: plain(actor.name || actor.username, 60),
      actorRole: actor.role || '', action, cat, op: 'other', detail: plain(detail, 300), count: 1, auto: true };
  }

  /** Kategori sebuah entri (entri lama/manual: dari awalan aksi). */
  const PREFIX_CAT = { user: 'akun', settings: 'pengaturan', birthday: 'komunitas', subtest: 'soal', news: 'komunitas', content: 'konten', plan: 'jadwal',
    motivation: 'komunitas', gami: 'gamifikasi', hub: 'course', ptn: 'tools', qhub: 'soal', eyd: 'soal', group: 'komunitas', remedial: 'ujian',
    cbt: 'ujian', capsule: 'akun', accounts: 'akun', game: 'gamifikasi', auth: 'keamanan', vault: 'keamanan' };
  function catOf(e) {
    if (e && e.cat && CATS[e.cat]) return e.cat;
    const p = String((e && e.action) || '').split('.')[0];
    if (PREFIX_CAT[p]) return PREFIX_CAT[p];
    const hit = Object.keys(SPEC).find(k => SPEC[k].code === p);
    return hit ? SPEC[hit].cat : 'pengaturan';
  }
  function opOf(e) {
    if (e && e.op && OP_LABEL[e.op]) return e.op;
    const a = String((e && e.action) || '');
    if (/\.(add|create)$/.test(a)) return 'create';
    if (/\.(delete|remove)$/.test(a)) return 'delete';
    if (/\.(update|save|edit)$/.test(a)) return 'update';
    return 'other';
  }

  return { WINDOW_MS, RETENTION_DAYS, CATS, ROLE, OP_LABEL, SPEC, audited, describe, refsOf, render, merge, entryId, eventEntry, catOf, opOf, plain, hash };
});
