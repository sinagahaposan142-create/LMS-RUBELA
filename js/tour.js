/* =====================================================================
 * js/tour.js — Panduan interaktif (tur beranimasi) untuk semua peran
 * ---------------------------------------------------------------------
 * - Muncul otomatis saat pengguna pertama kali membuka sebuah halaman atau
 *   fitur: sorotan bergerak dari satu bagian ke bagian lain, gelembung
 *   penjelasan, penunjuk "ketuk", dan progres langkah.
 * - Halaman tanpa panduan khusus mendapat panduan ringkas otomatis
 *   (judul halaman, tab, tombol utama, pencarian).
 * - Tombol "?" di topbar: ulangi panduan halaman ini, tur pengenalan,
 *   daftar panduan fitur, dan sakelar panduan otomatis.
 * - Status "sudah dilihat" disimpan per pengguna di perangkat ini.
 *   Admin dapat mematikan panduan otomatis untuk semua (setting toursEnabled).
 * Langkah yang elemennya tidak ada/tersembunyi dilewati otomatis.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => (global.UI ? UI.esc(s) : String(s));
  const SEEN_KEY = 'lms_tour_seen';
  const reduced = () => !!(global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const narrow = () => innerWidth <= 600;

  /* ---------------- definisi panduan ----------------
   * id: { title, roles?, page?, v (versi; naikkan bila isi berubah agar tampil lagi), steps: [{ el, title, text, tap? }] }
   * el: selektor CSS (beberapa dipisah "||" = alternatif) atau fungsi () => Element */
  const T = {};
  function define(id, def) { T[id] = Object.assign({ v: 1 }, def, { id }); }

  define('welcome', { title: 'Tur pengenalan dashboard', v: 1, steps: [
    { el: '#sideNav || #bottomNav', title: 'Menu utama', text: 'Semua halaman ada di sini, dikelompokkan per kategori. Di ponsel, menu cepat ada di bawah dan menu lengkap lewat tombol ☰.' },
    { el: '#pageTitle', title: 'Halaman yang sedang dibuka', text: 'Judul ini selalu menunjukkan halaman aktif.' },
    { el: '#bellBtn', title: 'Notifikasi', text: 'Pemberitahuan jadwal, nilai, tugas, dan pesan masuk ke sini. Titik merah berarti ada yang belum dibaca.', tap: true },
    { el: '#themeToggle', title: 'Tema terang/gelap', text: 'Ganti tampilan sesuai kenyamanan mata.' },
    { el: '#tourHelp', title: 'Butuh panduan lagi?', text: 'Tekan tombol ini kapan saja untuk mengulang panduan halaman, melihat panduan fitur, atau mematikan panduan otomatis.', tap: true }
  ] });

  /* --- Admin & tutor --- */
  define('page:jadwal-kelas', { roles: ['admin', 'guru'], page: 'jadwal-kelas', title: 'Jadwal Kelas & War Jadwal', v: 3, steps: [
    { el: '.subtabs', title: 'Lihat per bagian', text: 'Hari Ini, Akan Datang, War Jadwal (sebulan), dan Selesai. Pertemuan pindah ke Selesai otomatis setelah jam selesainya lewat. Di Selesai, "Aksi lain → Ubah kelas subtest" memindah pertemuan yang salah kelas beserta presensinya.' },
    { el: '[data-jtab="ulasan"]', title: 'Ulasan mentee', text: 'Bintang dan kritik mentee untuk setiap pertemuan. Anonim: nama dan waktu kirim tidak pernah ditampilkan.', tap: true },
    { el: '#wjGenerate', title: 'Isi otomatis sebulan', text: 'Buat pertemuan 90 menit dari jadwal rutin kelas. Tanggal yang bentrok dilewati dan dilaporkan.', tap: true },
    { el: '#wjAdd', title: 'Tambah pertemuan', text: 'Isi tanggal, jam mulai, tutor, dan materi. Materi dapat dipilih dari Rencana Materi tanpa mengetik ulang.' },
    { el: '#wjBackfill', title: 'Catat kelas yang sudah terlaksana', text: 'Khusus admin: kelas yang berlangsung tetapi belum tercatat dapat dicatat pada tanggal lampau, lalu presensinya langsung diisi.', tap: true },
    { el: '#wjWrap', title: 'Tabel bulan ini', text: 'Klik sel kosong untuk menambah pertemuan, klik pertemuan untuk mengubahnya. Warna merah menandai jadwal bentrok.' },
    { el: '[data-jgo="rencana-materi"]', title: 'Rencana Materi', text: 'Susun materi tiap minggu per subtest; daftarnya menjadi pilihan di setiap pertemuan.' }
  ] });
  define('page:rencana-materi', { roles: ['admin', 'guru'], page: 'rencana-materi', title: 'Rencana Materi', v: 1, steps: [
    { el: '.sy-chips', title: 'Pilih subtest', text: 'Tampilkan semua subtest atau satu subtest saja. Angka menunjukkan jumlah baris rencana.' },
    { el: '[data-sy-fill]:not([disabled]) || [data-sy-addin]', title: 'Isi cepat', text: '"Isi dari Materi" membuat baris otomatis dari daftar Materi & Sub Materi subtest. "+ Baris" menambah satu baris kosong.', tap: true },
    { el: '.sy-row[data-sy-key] .sy-in-title || .sy-table', title: 'Sunting langsung di tabel', text: 'Klik sel untuk mengubah minggu, materi, sub materi, dan catatan. Enter pindah ke baris berikutnya, Esc membatalkan perubahan sel.' },
    { el: '.sy-row[data-sy-key] [data-sy-tutors]', title: 'Tutor per minggu', text: 'Pilih tutor yang mengajar materi ini. Kolom "Berlaku untuk" menentukan semua kelas subtest atau satu kelas saja.' },
    { el: '.sy-head-acts', title: 'Impor, ekspor, layar penuh', text: 'Impor dari Excel/CSV, ekspor ke Excel, atau buka tabel di layar penuh.' },
    { el: '.sy-stats', title: 'Simpan & pantau', text: 'Perubahan ditandai kuning dan disimpan sekaligus dengan "Simpan semua" (Ctrl+S). Kolom Pelaksanaan menunjukkan kelas yang sudah membahas materi itu.' }
  ] });
  define('page:pusat-soal', { roles: ['admin', 'guru'], page: 'pusat-soal', title: 'Pusat Soal', v: 1, steps: [
    { el: '.qh-stats', title: 'Semua sumber soal', text: 'Bank Soal, Soal Game, soal verifikasi login, kuis Course, dan kuis grup dalam satu daftar. Klik angka untuk menyaring sumber.' },
    { el: '.qh-head .qh-menu', title: 'Tambah soal', text: 'Tulis manual, buat massal, atau impor Excel, Word, dan PDF.' },
    { el: '.qh-bulk', title: 'Tindakan massal', text: 'Centang soal lalu salin ke Bank Soal, Soal Game, atau soal verifikasi login, ekspor, atau hapus.' },
    { el: '.tabs', title: 'Ganda & kualitas', text: 'Temukan soal ganda dan soal tanpa kunci, pembahasan, atau materi.' }
  ] });
  define('page:keamanan-login', { roles: ['admin'], page: 'keamanan-login', title: 'Keamanan & Mode Aman', v: 1, steps: [
    { el: '.lq-src-grid', title: 'Sumber soal gerbang login', text: 'Soal diambil otomatis dari sumber yang dicentang. Kunci tidak pernah dikirim ke peramban.' },
    { el: '#guardCard', title: 'Mode Aman', text: 'Layar penuh dan pencatatan pindah tab/menyalin untuk Game Battle, tantangan streak, dan tugas kelas, setara CBT.' }
  ] });
  define('page:bank-soal', { roles: ['admin', 'guru'], page: ['bank-soal', 'admin-bank-soal'], title: 'Bank Soal', v: 3, steps: [
    { el: '.tgt-grid', title: 'Kategori subtest', text: 'Klik kartu subtest untuk membuka soalnya. Varian seperti LBI Saintek & Soshum tampil di bawah induknya.' },
    { el: '#bsAddBtn', title: 'Tambah soal', text: 'Editor soal mendukung 9 format, rumus, tabel, gambar, dan teks bacaan.' },
    { el: '#bsPsgBtn', title: 'Teks Bacaan', text: 'Tulis teks bacaan dulu, lalu soal-soal di bawahnya (mis. teks untuk soal 1–3). Teks yang dipilih admin menjadi Reading Text di streak mentee.' },
    { el: '#bsImportBtn', title: 'Impor massal', text: 'Masukkan banyak soal dari Excel/CSV, atau dari PDF/Word dibantu AI lewat tombol di sebelahnya.' },
    { el: '#bsSubBtn', title: 'Kelola subtest', text: 'Tambahkan subtest baru atau varian dari subtest bawaan, mis. memecah Literasi Bahasa Indonesia menjadi Saintek dan Soshum.', tap: true },
    { el: '#bsOpenBtn', title: 'Telusuri soal', text: 'Buka halaman penuh untuk mencari, memfilter materi, dan melihat berapa kali soal dipakai di ujian.' }
  ] });
  define('page:admin-cbt', { roles: ['admin'], page: 'admin-cbt', title: 'CBT & Tryout', v: 3, steps: [
    { el: '#tryoutPanel', title: 'CBT Tryout', text: 'Tryout untuk semua mentee. Simpan sebagai draf, kumpulkan soal dari tutor, lalu terbitkan sekarang atau terjadwal.' },
    { el: '[data-to-new]', title: 'Buat tryout', text: 'Pilih subtest beserta target soal & durasi. Untuk subtest yang punya varian, aktifkan "Mentee memilih salah satu".', tap: true },
    { el: '#newCbtBtn', title: 'Ujian kelas', text: 'Wizard 6 langkah untuk ujian kelas: target, mode subtest, soal, keamanan, dan peninjauan.' },
    { el: '#cbtSearch', title: 'Daftar ujian', text: 'Pantau peserta secara langsung, buka hasil per subtest, atau ubah jadwal.' },
    { el: '[data-catchup]', title: 'Susulan & tambah waktu', text: 'Lihat siapa yang belum mengerjakan atau belum mengirim, beri ujian susulan, tambah waktu bagi yang terputus, atau kirim jawaban tersimpannya.', tap: true }
  ] });
  define('page:cbt-guru', { roles: ['guru'], page: 'cbt', title: 'CBT Tutor', v: 1, steps: [
    { el: '#tryoutPanel', title: 'Setor soal tryout', text: 'Tryout draf dari admin muncul di sini. Setor soal sesuai subtest yang Anda ampu; admin meninjaunya.' },
    { el: '#newCbtBtn', title: 'Buat ujian kelas', text: 'Ujian untuk kelas yang Anda ajar, lengkap dengan pengaturan keamanan.' },
    { el: '#openBankBtn', title: 'Soal tersedia', text: 'Telusuri Bank Soal sebelum menyusun ujian.' }
  ] });
  define('page:streak-admin', { roles: ['admin'], page: 'streak-admin', title: 'Streak & Gamifikasi', v: 3, steps: [
    { el: '.gm-ctl', title: 'Jeda, luncurkan, reset', text: 'Jeda Streak, Arena Belajar & Game Battle saat pembaruan, jadwalkan peluncuran, atau reset progres semua mentee agar mulai dari nol (perlu password admin).' },
    { el: '.tabs', title: 'Pengaturan streak', text: 'Ringkasan mentee, aturan streak, milestone, kampus, dan leaderboard dikelola dari tab ini.' },
    { el: '[data-sk-tab="vocab"]', title: 'Soal Kosakata', text: 'Tambah, ubah, impor, dan ekspor soal kartu Kata Baku & Vocab Inggris. Soal ini tidak berasal dari Bank Soal.', tap: true },
    { el: '#skRoster', title: 'Pantau mentee', text: 'Lihat siapa yang streak-nya berisiko putus dan beri Streak Freeze dengan alasan yang tercatat.' }
  ] });
  define('page:streak-siswa', { roles: ['guru'], page: 'streak-siswa', title: 'Streak & Soal Kosakata', v: 1, steps: [
    { el: '#skRoster', title: 'Streak mentee Anda', text: 'Mentee di kelas yang Anda ampu beserta streak dan aktivitasnya.' },
    { el: '[data-sk-tab="vocab"]', title: 'Soal Kosakata', text: 'Tambahkan dan sunting soal kartu Kata Baku & Vocab Inggris, impor massal dari Excel, PDF, atau Word, dan ekspor cadangannya.', tap: true }
  ] });
  define('feature:vocab-admin', { roles: ['admin', 'guru'], title: 'Mengelola Soal Kosakata', v: 1, steps: [
    { el: '.va .vc-tabs', title: 'Dua dek', text: 'Kata Baku (pilih bentuk baku) dan Vocab Inggris (flashcard & tebak arti).' },
    { el: '[data-va-add]', title: 'Tambah kosakata', text: 'Isi kata, contoh kalimat, dan kaidah/terjemahan. Pratinjau kartu tampil langsung di formulir.' },
    { el: '[data-va-import]', title: 'Impor massal', text: 'Dari Excel/CSV, cadangan LMS, PDF, Word, atau tempel teks. Hasilnya ditinjau dulu sebelum disimpan, dan teks bebas bisa dirapikan dengan AI.', tap: true },
    { el: '.va-acts details', title: 'Ekspor & template', text: 'Unduh Excel, CSV, atau cadangan LMS (.json) yang dapat diimpor kembali.' },
    { el: '.va-table', title: 'Kosakata bawaan pun dapat disunting', text: 'Suntingan bawaan tetap tersambung dengan progres mentee dan dapat dikembalikan kapan saja.' }
  ] });
  define('feature:subtests', { roles: ['admin', 'guru'], title: 'Kelola Subtest', v: 1, steps: [
    { el: '.sbm-preset', title: 'Pecah Literasi Bahasa Indonesia', text: 'Satu klik membuat varian LBI Saintek & LBI Soshum. Di tryout, mentee memilih salah satu.', tap: true },
    { el: '.sbm-list', title: 'Daftar subtest', text: 'Subtest bawaan terkunci. Varian tampil di bawah induknya; subtest yang sudah dipakai diarsipkan, bukan dihapus.' },
    { el: '[data-sbm-new]', title: 'Subtest baru', text: 'Buat subtest mandiri atau varian dengan kode, singkatan, ikon, dan durasi bawaan.' }
  ] });
  define('page:attendance', { roles: ['admin'], page: 'attendance', title: 'Presensi', v: 1, steps: [
    { el: '.subtabs', title: 'Bagian presensi', text: 'Ambil presensi, rekap mentee/tutor, log perubahan, dan Batas & Sanksi ketidakhadiran.' },
    { el: '[data-take-course]', title: 'Pilih kelas', text: 'Lembar presensi mengikuti pertemuan kelas pada tanggal yang dipilih.' },
    { el: '[data-bulk="hadir"]', title: 'Isi cepat', text: 'Tandai semua sekaligus, lalu ubah yang berbeda satu per satu.', tap: true },
    { el: '#attDone', title: 'Selesai', text: 'Menyimpan dan mengirim notifikasi Alfa sekali ke mentee & orang tua.' }
  ] });
  define('page:absensi-guru', { roles: ['guru'], page: 'absensi', title: 'Presensi Kelas', v: 1, steps: [
    { el: '#guruClassChips', title: 'Pilih kelas', text: 'Hanya pertemuan yang Anda ajar yang dapat diisi presensinya.' },
    { el: '[data-bulk="hadir"]', title: 'Isi cepat', text: 'Tandai semua hadir, lalu ubah yang izin/sakit/alfa.', tap: true },
    { el: '#attDone', title: 'Selesai', text: 'Presensi tersimpan dan notifikasi Alfa terkirim.' }
  ] });
  define('page:users-accounts', { roles: ['admin'], page: ['siswa', 'guru', 'orangtua'], title: 'Akun massal & password', v: 1, steps: [
    { el: '#bulkUserBtn || #bulkParentBtn', title: 'Tambah massal', text: 'Tempel daftar nama & nomor HP atau unggah Excel/Word/PDF. Username = kata pertama nama + 4 digit awal HP; password = kata terakhir nama + 4 digit akhir HP.', tap: true },
    { el: '#pwViewBtn || #pwViewParentBtn', title: 'Lihat password', text: 'Masukkan ulang password admin untuk melihat, menyalin, atau mengirim password akun lewat WhatsApp.' }
  ] });
  define('page:courses-admin', { roles: ['admin'], page: 'courses', title: 'Semua Kelas', v: 1, steps: [
    { el: '#adminAddCourseBtn', title: 'Buat kelas subtest', text: 'Tentukan subtest, kelas utama, tutor, dan jadwal rutin. Mentee kelas utama otomatis terdaftar.' },
    { el: '#courseSearch', title: 'Cari & saring', text: 'Temukan kelas berdasarkan nama, subtest, tutor, atau kelas utama.' },
    { el: '[data-open-course]', title: 'Ruang kelas', text: 'Isi materi, modul, tugas, whiteboard, presensi, dan Rencana Materi kelas ada di dalamnya.', tap: true }
  ] });
  define('page:courses-guru', { roles: ['guru'], page: 'courses', title: 'Kelas Saya', v: 1, steps: [
    { el: '[data-open]', title: 'Buka ruang kelas', text: 'Tambah materi, modul, tugas, rekaman, CBT, whiteboard, dan isi presensi. Judul konten dapat dipilih dari Rencana Materi.', tap: true },
    { el: '#newCourseBtn', title: 'Kelas baru', text: 'Buat kelas yang Anda ampu.' }
  ] });
  define('feature:course-syllabus', { roles: ['admin', 'guru'], title: 'Rencana Materi di ruang kelas', v: 1, steps: [
    { el: '.syc-item.is-now || .syc-item', title: 'Minggu kelas ini', text: 'Materi minggu berjalan disorot. Status menunjukkan apakah sudah dijadwalkan atau terlaksana.' },
    { el: '.syc-acts details', title: 'Buat konten dari rencana', text: 'Satu klik membuka form Materi/Modul/Tugas/Rekaman dengan judul dan Materi sudah terisi.', tap: true }
  ] });

  /* --- Mentee --- */
  define('page:overview-siswa', { roles: ['siswa'], page: 'overview', title: 'Beranda Mentee', v: 2, steps: [
    { el: '.rv-prompt', title: 'Beri bintang untuk kelasmu', text: 'Setelah kelas selesai, beri 1–5 bintang dan kritik. Tutor & admin tidak dapat melihat siapa pengirimnya.', tap: true },
    { el: '.quick-actions', title: 'Aksi cepat', text: 'Pintasan ke tantangan harian, tugas, tryout, jadwal, dan course.' },
    { el: '[data-sk-open="streak"]', title: 'Streak belajar', text: 'Belajar setiap hari agar streak dan Kampus Danau-mu terus tumbuh.', tap: true },
    { el: '.stats-grid', title: 'Ringkasan', text: 'Kelas, tugas, dan nilai terbarumu.' }
  ] });
  define('page:arena', { roles: ['siswa'], page: 'arena', title: 'Arena Belajar', v: 3, steps: [
    { el: '.sk-widget', title: 'Target harian', text: 'Setiap aktivitas di Arena menambah XP dan menjaga streak-mu.' },
    { el: '[data-ar-tab="adaptive"]', title: 'Mode Adaptif', text: 'Soal otomatis diarahkan ke subtest terlemahmu berdasarkan hasil tryout.', tap: true },
    { el: '[data-ar-tab="katabaku"]', title: 'Kata Baku', text: 'Pilih bentuk yang baku, pelajari contoh kalimatnya, lalu nilai dirimu: Lupa, Ragu, atau Ingat.' },
    { el: '[data-ar-tab="vocab"]', title: 'Vocab Inggris', text: 'Flashcard kosakata UTBK dengan contoh kalimat dan pelafalan.' },
    { el: '[data-ar-tab="practice"]', title: 'Latihan Soal', text: 'Pilih subtest atau materi. Soal yang sudah benar tidak muncul lagi sampai semua dikuasai.' },
    { el: '[data-ar-tab="eyd"]', title: 'Tantangan EYD V', text: '10 soal ejaan per sesi: huruf, penulisan kata, tanda baca, dan unsur serapan. Sub materi yang sering salah didahulukan.' }
  ] });
  define('page:bank-salah', { roles: ['siswa'], page: 'bank-salah', title: 'Bank Salah', v: 1, steps: [
    { el: '.wrb-stats', title: 'Soal yang perlu dipelajari', text: 'Semua soal yang pernah kamu jawab salah di Arena, Game Battle, CBT, tugas, kuis grup, dan Course. Soal hilang otomatis setelah masa simpan dari admin.' },
    { el: '[data-wb="drill"]', title: 'Latih ulang', text: 'Kerjakan ulang hingga 10 soal sekaligus. Yang benar ditandai sudah diperbaiki.' },
    { el: '.wrb-reveal', title: 'Kunci & pembahasan', text: 'Buka kunci dan pembahasan, lalu tekan Coba lagi.' }
  ] });
  define('feature:katabaku', { roles: ['siswa'], title: 'Cara latihan Kata Baku', v: 1, steps: [
    { el: '.vc-hero h3', title: 'Kartu hari ini', text: 'Kartu yang jatuh tempo diulang dulu, lalu kata baru.' },
    { el: '.vc-grades-legend', title: 'Lupa, Ragu, Ingat', text: 'Lupa diulang besok, Ragu 2 hari lagi, Ingat tidak diulang sampai semua kata selesai.' },
    { el: '[data-vc-start]', title: 'Mulai sesi', text: 'Pilih penulisan yang baku. Tombol Ingat terkunci bila pilihanmu salah.', tap: true }
  ] });
  define('page:game-battle', { roles: ['siswa'], page: 'game-battle', title: 'Game Battle', v: 1, steps: [
    { el: '.gb-tabs', title: 'Mode bermain', text: 'Main sendiri, battle dengan teman, Main Bareng Kelas, peringkat, dan riwayat.' },
    { el: '#gbScope', title: 'Kategori latihan', text: 'Pilih semua subtest, beberapa subtest, atau satu materi. Soal yang sudah kamu jawab benar disisihkan.' },
    { el: '[data-solo]:not([disabled])', title: 'Mulai main', text: 'Pilih game lalu "Main Sendiri", atau tantang teman lewat "Battle".', tap: true }
  ] });
  define('page:cbt-siswa', { roles: ['siswa'], page: 'cbt', title: 'Ujian & Tryout', v: 1, steps: [
    { el: '#cbtSearch', title: 'Daftar ujian', text: 'Ujian dan tryout yang dapat kamu kerjakan, lengkap dengan jadwalnya.' },
    { el: '[data-start]', title: 'Mulai ujian', text: 'Bila tryout punya pilihan jenis (mis. LBI Saintek/Soshum), pilih sebelum mulai; pilihan tidak dapat diubah.', tap: true }
  ] });
  define('page:streak-siswa-page', { roles: ['siswa'], page: 'streak', title: 'Streak Belajar', v: 1, steps: [
    { el: '#lkStage', title: 'Kampus Danau', text: 'Kampusmu bertambah indah setiap milestone streak tercapai.' },
    { el: '.sk-goal', title: 'Target harian', text: 'Tombol "Mulai" langsung membuka aktivitas yang dihitung.', tap: true },
    { el: '#skHistory', title: 'Riwayat', text: 'Semua aktivitas yang tercatat ke streak.' }
  ] });
  define('page:ruang-belajar', { roles: ['siswa'], page: 'ruang-belajar', title: 'Ruang Belajar', v: 1, steps: [
    { el: '[data-rb-tab]', title: 'Bagian Ruang Belajar', text: 'Timer fokus, ruang kelas bersama, statistik, dan peringkat jam belajar.' },
    { el: '[data-rb-quick="25"]', title: 'Mulai fokus', text: 'Pilih durasi lalu tekan Mulai. Waktu tetap berjalan saat kamu membuka halaman lain.', tap: true }
  ] });
  define('feature:exam-choice', { roles: ['siswa'], title: 'Memilih jenis subtest', v: 1, steps: [
    { el: '#exChoice', title: 'Pilih jenismu', text: 'Tryout ini memintamu memilih satu jenis (mis. LBI Saintek atau Soshum). Hanya jenis itu yang dikerjakan dan dinilai.', tap: true }
  ] });

  /* --- Orang tua --- */
  define('page:overview-ortu', { roles: ['orangtua'], page: 'overview', title: 'Beranda Orang Tua', v: 1, steps: [
    { el: '.child-switch', title: 'Pilih anak', text: 'Bila memantau lebih dari satu anak, pilih anak di sini.' },
    { el: '.quick-actions', title: 'Aksi cepat', text: 'Nilai, kehadiran, tugas, jadwal, pembayaran, dan chat dengan tutor.' },
    { el: '#ortuTimeline', title: 'Aktivitas terbaru', text: 'Perkembangan belajar anak terbaru.' }
  ] });
  define('page:overview-staff', { roles: ['admin', 'guru'], page: 'overview', title: 'Beranda', v: 1, steps: [
    { el: '.quick-actions', title: 'Aksi cepat', text: 'Pintasan pekerjaan yang paling sering: presensi, jadwal, ujian, dan lainnya.' },
    { el: '.stats-grid', title: 'Ringkasan', text: 'Angka penting hari ini. Klik kartu untuk membuka rinciannya.' }
  ] });

  /* ---------------- status per pengguna ---------------- */
  let me = null, hooks = {};
  function store() { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function mine() { const s = store(); return (me && s[me.id]) || {}; }
  function putMine(patch) {
    if (!me) return;
    const s = store();
    s[me.id] = Object.assign({}, s[me.id] || {}, patch);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch (e) { /* penuh */ }
  }
  const seen = (id) => { const t = T[id]; const v = mine()[id]; return v != null && (!t || v >= t.v); };
  const autoOn = () => {
    try { if (localStorage.getItem('lms_tour_off') === '1') return false; } catch (e) { /* noop */ }
    return mine().__off !== true && DB.getSettings().toursEnabled !== false;
  };
  const forRole = (t) => !t.roles || (me && t.roles.includes(me.role));
  function pageTour(key) {
    return Object.values(T).find(t => t.page && forRole(t) && (Array.isArray(t.page) ? t.page.includes(key) : t.page === key)) || null;
  }

  /* ---------------- panduan otomatis untuk halaman tanpa panduan khusus ---------------- */
  function genericTour(key) {
    const nav = global.Dashboard && Dashboard.navMeta ? Dashboard.navMeta(key) : null;
    const label = nav ? nav.label : (document.getElementById('pageTitle') || {}).textContent || 'Halaman ini';
    const steps = [{ el: '#pageTitle', title: label, text: nav && nav.group ? `Bagian dari kelompok menu "${nav.group}". Panduan ringkas ini menunjukkan bagian penting halaman.` : 'Panduan ringkas ini menunjukkan bagian penting halaman.' }];
    // Isi utama: kartu/judul pertama di halaman, dengan judulnya sebagai keterangan.
    const head = [...document.querySelectorAll('#content .card-header h3, #content .card h3, #content h2, #content h3')].find(visible);
    const card = head ? (head.closest('.card') || head) : null;
    if (card) steps.push({ el: () => card, title: 'Isi utama', text: `"${String(head.textContent).replace(/\s+/g, ' ').trim().slice(0, 70)}" — bagian utama halaman ini. Gulir untuk melihat bagian lainnya.` });
    else {
      const first = [...document.querySelectorAll('#content > *')].find(visible);
      if (first) steps.push({ el: () => first, title: 'Isi utama', text: 'Area kerja utama halaman ini. Gulir untuk melihat bagian lainnya.' });
    }
    steps.push({ el: '#content .subtabs, #content .tabs, #content [role="tablist"]', title: 'Bagian halaman', text: 'Pindah antar bagian halaman lewat tab ini.' });
    steps.push({ el: '#content .card-header .btn-primary, #content .btn-primary', title: 'Tombol utama', text: 'Aksi utama halaman ini, mis. menambah data baru.', tap: true });
    steps.push({ el: '#content .ds-search input, #content input[type="search"]', title: 'Cari & saring', text: 'Ketik kata kunci; filter dan urutan ada di sebelahnya.' });
    return { id: 'auto:' + key, title: 'Panduan ' + label, v: 1, steps, auto: true };
  }

  /* ---------------- mesin tur ---------------- */
  let run = null;
  const qs = (sel) => {
    if (typeof sel === 'function') { try { return sel(); } catch (e) { return null; } }
    for (const one of String(sel).split('||').map(x => x.trim()).filter(Boolean)) {
      const list = [...document.querySelectorAll(one)];
      const el = list.find(visible);
      if (el) return el;
    }
    return null;
  };
  function visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
    if (r.right > 0 && r.left < innerWidth) return true;
    // Di luar layar secara horizontal: boleh bila berada di wadah yang dapat digulir ke samping (mis. deretan tab),
    // tidak boleh bila tersembunyi di luar layar (mis. sidebar tertutup di ponsel).
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const ox = getComputedStyle(a).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth + 1) return true;
    }
    return false;
  }
  function blocked() {
    return document.body.classList.contains('exam-mode') || document.getElementById('loginQuizGate')
      || (global.UI && UI.modal && UI.modal.isOpen()) || document.querySelector('.qe-dialog-back, .ce-workspace, .qe-workspace');
  }

  function start(def, opts) {
    const o = opts || {};
    if (!def || (run && !o.force)) return false;
    stop(false);
    const steps = def.steps.map(st => Object.assign({}, st, { node: qs(st.el) })).filter(st => st.node);
    if (!steps.length) return false;
    const root = document.createElement('div');
    root.className = 'tour' + (reduced() ? ' is-still' : '');
    root.innerHTML = `
      <div class="tour-spot" aria-hidden="true"><span class="tour-ring"></span></div>
      <div class="tour-hand" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10l3.2.6a2 2 0 0 1 1.6 2.3l-.7 4.1A3 3 0 0 1 13.2 19H11a3 3 0 0 1-2.4-1.2L6 14.4a1.4 1.4 0 0 1 2-2L9 13.4" fill="#fff" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/></svg></div>
      <div class="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tourTitle" tabindex="-1">
        <div class="tour-prog" aria-hidden="true"><i></i></div>
        <div class="tour-meta"><span class="tour-count"></span><span class="tour-name">${esc(def.title || 'Panduan')}</span></div>
        <h4 id="tourTitle" class="tour-title"></h4>
        <p class="tour-text"></p>
        <div class="tour-acts">
          <button type="button" class="tour-skip" data-tour="skip">Lewati</button>
          <span class="tour-sp"></span>
          <button type="button" class="btn btn-sm btn-secondary" data-tour="back">Kembali</button>
          <button type="button" class="btn btn-sm btn-primary" data-tour="next">Lanjut</button>
        </div>
        ${def.id === 'welcome' || def.auto ? '<label class="tour-off"><input type="checkbox" data-tour-off /> Jangan tampilkan panduan otomatis lagi</label>' : ''}
      </div>`;
    document.body.appendChild(root);
    run = { def, steps, i: 0, root, prevFocus: document.activeElement, after: o.after || null };
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tour]');
      if (!b) return;
      const a = b.dataset.tour;
      if (a === 'next') go(run.i + 1); else if (a === 'back') go(run.i - 1); else finish(true);
    });
    const off = root.querySelector('[data-tour-off]');
    if (off) off.addEventListener('change', () => putMine({ __off: off.checked }));
    document.addEventListener('keydown', onKey, true);
    addEventListener('resize', place, { passive: true });
    addEventListener('scroll', place, { passive: true, capture: true });
    requestAnimationFrame(() => { root.classList.add('is-on'); go(0); });
    return true;
  }
  function onKey(e) {
    if (!run) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(true); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest('button, input'))) { e.preventDefault(); go(run.i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(run.i - 1); }
    else if (e.key === 'Tab') {
      // Fokus tetap di gelembung panduan.
      const f = [...run.root.querySelectorAll('.tour-pop button, .tour-pop input')].filter(x => !x.disabled);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }
  function go(i) {
    if (!run) return;
    if (i >= run.steps.length) { finish(false); return; }
    if (i < 0) return;
    const dir = i >= run.i ? 1 : -1;
    run.i = i;
    const st = run.steps[i];
    if (!visible(st.node)) st.node = qs(st.el);
    if (!st.node) { if (i + dir < 0) return; go(i + dir); return; }
    st.node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    const pop = run.root.querySelector('.tour-pop');
    pop.classList.remove('is-in');
    run.root.querySelector('.tour-title').textContent = st.title;
    run.root.querySelector('.tour-text').textContent = st.text;
    run.root.querySelector('.tour-count').textContent = `${i + 1}/${run.steps.length}`;
    run.root.querySelector('.tour-prog i').style.width = ((i + 1) / run.steps.length * 100) + '%';
    run.root.querySelector('[data-tour="back"]').disabled = i === 0;
    run.root.querySelector('[data-tour="next"]').textContent = i === run.steps.length - 1 ? 'Selesai' : 'Lanjut';
    run.root.querySelector('.tour-hand').classList.toggle('is-on', !!st.tap);
    place();
    requestAnimationFrame(() => { if (run) { pop.classList.add('is-in'); pop.focus({ preventScroll: true }); } });
  }
  let raf = 0;
  function place() {
    if (!run || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!run) return;
      const st = run.steps[run.i];
      const r = st.node.getBoundingClientRect();
      const pad = 6;
      const box = { x: Math.max(4, r.left - pad), y: Math.max(4, r.top - pad) };
      box.w = Math.min(innerWidth - 8, r.right + pad) - box.x;
      box.h = Math.min(innerHeight - 8, r.bottom + pad) - box.y;
      const spot = run.root.querySelector('.tour-spot');
      Object.assign(spot.style, { left: box.x + 'px', top: box.y + 'px', width: Math.max(24, box.w) + 'px', height: Math.max(24, box.h) + 'px' });
      const hand = run.root.querySelector('.tour-hand');
      hand.style.left = (box.x + Math.min(box.w - 12, Math.max(12, box.w * 0.62))) + 'px';
      hand.style.top = (box.y + Math.min(box.h - 6, Math.max(10, box.h * 0.55))) + 'px';
      const pop = run.root.querySelector('.tour-pop');
      pop.classList.remove('is-top', 'is-bottom', 'is-sheet');
      if (narrow()) {
        // Ponsel: gelembung menjadi lembar bawah (atau atas bila sorotan berada di bawah).
        pop.classList.add('is-sheet');
        const lower = box.y + box.h / 2 > innerHeight * 0.55;
        Object.assign(pop.style, { left: '10px', right: '10px', width: 'auto', top: lower ? '10px' : 'auto', bottom: lower ? 'auto' : 'calc(10px + env(safe-area-inset-bottom, 0px))' });
        return;
      }
      const pw = Math.min(360, innerWidth - 24);
      pop.style.width = pw + 'px';
      pop.style.right = 'auto'; pop.style.bottom = 'auto';
      const ph = pop.offsetHeight || 180;
      const below = box.y + box.h + 14;
      const above = box.y - 14 - ph;
      let top, side;
      if (below + ph <= innerHeight - 10) { top = below; side = 'is-bottom'; }
      else if (above >= 10) { top = above; side = 'is-top'; }
      else { top = Math.max(10, Math.min(innerHeight - ph - 10, box.y + box.h / 2 - ph / 2)); side = ''; }
      let left = box.x + box.w / 2 - pw / 2;
      if (!side) left = box.x + box.w + 14 + pw <= innerWidth - 10 ? box.x + box.w + 14 : Math.max(10, box.x - pw - 14);
      left = Math.max(10, Math.min(innerWidth - pw - 10, left));
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
      if (side) pop.classList.add(side);
      pop.style.setProperty('--arrow-x', Math.max(18, Math.min(pw - 18, box.x + box.w / 2 - left)) + 'px');
    });
  }
  function finish(skipped) {
    if (!run) return;
    const r = run;
    putMine({ [r.def.id]: r.def.v });
    stop(true);
    // Tur pengenalan dilewati: panduan halaman ditawarkan pada kunjungan berikutnya.
    if (!skipped && typeof r.after === 'function') setTimeout(r.after, 250);
  }
  function stop(restore) {
    if (!run) return;
    const r = run;
    run = null;
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('resize', place);
    removeEventListener('scroll', place, { capture: true });
    r.root.classList.remove('is-on');
    setTimeout(() => r.root.remove(), reduced() ? 0 : 220);
    if (restore && r.prevFocus && r.prevFocus.focus && r.prevFocus.isConnected) { try { r.prevFocus.focus({ preventScroll: true }); } catch (e) { /* noop */ } }
  }

  /* ---------------- pemicu ---------------- */
  let pending = null;
  /** Dipanggil dashboard setiap kali halaman selesai digambar. */
  function onNavigate(key, content, user) {
    me = user || me;
    clearTimeout(pending);
    if (run) stop(false);
    if (!me || !autoOn()) return;
    pending = setTimeout(() => {
      if (!content.isConnected || blocked()) return;
      const page = pageTour(key) || genericTour(key);
      const pageWanted = !seen(page.id);
      if (!seen('welcome')) {
        start(T.welcome, { after: pageWanted ? () => { if (!blocked() && hooks.currentKey && hooks.currentKey() === key) start(page); } : null });
        return;
      }
      if (pageWanted) start(page);
    }, 900);
  }
  /** Panduan fitur (mis. pengelola kosakata) saat pertama kali tampil. */
  function feature(id, delay) {
    const def = T['feature:' + id];
    if (!def || !me || !forRole(def) || seen(def.id) || !autoOn()) return;
    setTimeout(() => { if (!run && !document.body.classList.contains('exam-mode')) start(def); }, delay == null ? 500 : delay);
  }

  /* ---------------- tombol bantuan ---------------- */
  function init(user, h) {
    me = user;
    hooks = h || {};
    if (document.getElementById('tourHelp')) return;
    const slot = document.querySelector('.topbar-right');
    if (!slot) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'tourHelp';
    btn.className = 'tour-help';
    btn.setAttribute('aria-label', 'Panduan & bantuan');
    btn.setAttribute('aria-haspopup', 'menu');
    btn.title = 'Panduan';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.2-2.4 3.6"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/></svg>';
    const badge = document.getElementById('roleBadge');
    slot.insertBefore(btn, badge || null);
    btn.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(btn); });
  }
  let menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; document.removeEventListener('pointerdown', outside, true); } }
  function outside(e) { if (menu && !menu.contains(e.target) && e.target.id !== 'tourHelp' && !e.target.closest('#tourHelp')) closeMenu(); }
  function toggleMenu(btn) {
    if (menu) { closeMenu(); return; }
    const key = hooks.currentKey ? hooks.currentKey() : '';
    const page = pageTour(key);
    const features = Object.values(T).filter(t => t.page && forRole(t) && t !== page);
    menu = document.createElement('div');
    menu.className = 'tour-menu';
    menu.setAttribute('role', 'menu');
    const pages = (t) => (Array.isArray(t.page) ? t.page : [t.page]);
    menu.innerHTML = `
      <button type="button" role="menuitem" class="tour-mi is-main" data-tm="page"><strong>Panduan halaman ini</strong><small>${esc(page ? page.title : 'panduan ringkas otomatis')}</small></button>
      <button type="button" role="menuitem" class="tour-mi" data-tm="welcome"><strong>Tur pengenalan dashboard</strong><small>menu, notifikasi, tema</small></button>
      ${features.length ? `<div class="tour-mh">Panduan halaman lain</div>${features.filter(t => pages(t).some(p => global.Dashboard && Dashboard.hasSection && Dashboard.hasSection(p))).map(t => `<button type="button" role="menuitem" class="tour-mi" data-tm-go="${esc(t.id)}">${esc(t.title)}${seen(t.id) ? '' : ' <span class="tour-new">baru</span>'}</button>`).join('')}` : ''}
      <label class="tour-mt"><input type="checkbox" data-tm-auto ${mine().__off ? '' : 'checked'} /> Tampilkan panduan otomatis</label>
      ${me && me.role === 'admin' ? `<label class="tour-mt"><input type="checkbox" data-tm-all ${DB.getSettings().toursEnabled === false ? '' : 'checked'} /> Panduan otomatis untuk semua pengguna</label>` : ''}`;
    document.body.appendChild(menu);
    const r = btn.getBoundingClientRect();
    const w = Math.min(300, innerWidth - 16);
    menu.style.width = w + 'px';
    menu.style.top = (r.bottom + 8) + 'px';
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    menu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tm], [data-tm-go]');
      if (!b) return;
      closeMenu();
      if (b.dataset.tm === 'welcome') start(T.welcome, { force: true });
      else if (b.dataset.tm === 'page') { if (!start(page || genericTour(key), { force: true })) UI.toast('Belum ada bagian yang dapat dipandu di halaman ini.', 'info'); }
      else {
        const t = T[b.dataset.tmGo];
        const target = pages(t).find(p => Dashboard.hasSection(p));
        if (hooks.navigate && target) hooks.navigate(target);
        setTimeout(() => start(t, { force: true }), 950);
      }
    });
    menu.querySelector('[data-tm-auto]').addEventListener('change', (e) => putMine({ __off: !e.target.checked }));
    const all = menu.querySelector('[data-tm-all]');
    if (all) all.addEventListener('change', () => { DB.setSetting('toursEnabled', all.checked); UI.toast(all.checked ? 'Panduan otomatis aktif untuk semua pengguna.' : 'Panduan otomatis dimatikan untuk semua pengguna.'); });
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); btn.focus(); } });
    setTimeout(() => { document.addEventListener('pointerdown', outside, true); const f = menu && menu.querySelector('.tour-mi'); if (f) f.focus(); }, 0);
  }

  global.Tour = { init, onNavigate, feature, start: (id, o) => start(T[id], Object.assign({ force: true }, o)), stop: () => stop(true), define };
})(window);
