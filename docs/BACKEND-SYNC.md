# Server & Sinkronisasi Lintas Perangkat

Dokumen ini menjelaskan cara LMS Rubela menyimpan data di server sehingga perubahan dari satu
perangkat terlihat di perangkat lain, beserta aturan akses dan cara perawatannya.

## Ringkasan

| Bagian | Teknologi | Peran |
|---|---|---|
| Hosting halaman | Vercel (statis, tanpa build) | `index.html`, `dashboard.html`, `css/`, `js/` |
| API | 1 Vercel Function: `api/rubela.js` (Node.js, tanpa dependensi npm) | login, kuis login, registrasi, sinkronisasi, berkas, proxy AI |
| Database | Turso (libSQL) lewat protokol HTTP resmi (`/v2/pipeline`) | semua data LMS, hash password, sesi |
| Sinyal realtime (opsional) | Supabase Realtime Broadcast (publishable key) | memberi tahu perangkat lain agar segera menarik data |
| Cache perangkat | IndexedDB (`lms_rubela_sync`) | data tetap terbuka cepat & bisa dipakai saat offline |

Tidak ada password, token database, atau service key di repositori. Kunci Supabase di
`js/sync-config.js` adalah *publishable key* yang memang untuk browser dan hanya dipakai untuk sinyal
"ada perubahan" (tanpa isi data).

## Konfigurasi Vercel

| Env | Wajib | Keterangan |
|---|---|---|
| `TURSO_DATABASE_URL` | ya | dibuat otomatis saat database Turso di-*Connect Project* (prefiks kustom juga dikenali, mis. `STORAGE_TURSO_DATABASE_URL`) |
| `TURSO_AUTH_TOKEN` | ya | token database Turso |
| `ADMIN_PASSWORD` | tidak | menimpa password admin bawaan. Bila kosong, dipakai nilai `ADMIN_PASSWORD` di `api/_lib/store.js` (lihat **Password admin** di bawah). Tidak perlu diisi untuk pemakaian normal |
| `ADMIN_PASSWORD_LOCK` | tidak | set `1` untuk mematikan penyelarasan password admin otomatis (mis. bila password hanya ingin dikelola dari UI) |
| `PASSWORD_VAULT_KEY` | dianjurkan | kunci (≥16 karakter acak) brankas password yang dapat dilihat admin (`auth_vault`, AES-256-GCM). Bila kosong, kunci acak disimpan di tabel `meta`. Mengganti nilai ini membuat password lama di brankas tidak terbaca (atur ulang dari menu Lihat Password) |

Setelah env diubah, lakukan **Redeploy** (env hanya berlaku untuk deployment baru).
Cek status: `GET /api/rubela?action=health` → `configured`, `ready`, region database & fungsi.

## Password admin (sederhana)

Password admin bawaan ditulis langsung di `api/_lib/store.js` pada konstanta `ADMIN_PASSWORD`
(nilai saat ini: `rubela2026`, username `admin`). Tidak perlu mengatur apa pun di Turso atau Vercel.

- Server **membuat sendiri** hash scrypt dari nilai itu di runtime, jadi yang tersimpan di database
  tetap hash (bukan teks), dan tidak pernah ada masalah beda parameter antar lingkungan.
- Setiap boot, server memastikan akun `admin` bisa masuk dengan `ADMIN_PASSWORD`. Bila database
  sudah terlanjur berisi hash yang salah, server **memperbaikinya otomatis** saat redeploy — tanpa
  perlu menghapus database.
- Untuk **mengganti** password admin: ubah nilai `ADMIN_PASSWORD` di `api/_lib/store.js`, commit,
  lalu redeploy. Password baru langsung berlaku.
- Bila admin mengganti passwordnya sendiri lewat **UI** (menu Admin & Staff), server mencatatnya dan
  **berhenti** menyelaraskan ke nilai di kode, sehingga pilihan admin tidak tertimpa saat redeploy
  berikutnya. (Mengubah `ADMIN_PASSWORD` ke nilai baru akan mengaktifkan kembali penyelarasan.)

Untuk performa, samakan *Function Region* Vercel dengan region database (mis. Turso
`aws-ap-northeast-1` → Vercel `hnd1`). Kartu **Pengaturan → Server & Sinkronisasi** menampilkan
saran ini bila keduanya berbeda.

## Data awal

Saat tabel kosong, server membuat:
- akun `admin` (id `u_admin`) — password diberikan terpisah kepada pemilik, bukan di repositori;
- data dasar dari `api/_lib/seed-base.json`: pengaturan bawaan, 116 soal verifikasi login, kata
  motivasi, ayat harian, 2 reading text, 1 course mandiri contoh.

Akun/kelas/nilai demo **tidak** dibuat di server. Data yang dulu dibuat di browser (mode lokal)
dicadangkan otomatis ke IndexedDB perangkat itu; admin dapat mengunduhnya (.json) atau
memindahkannya ke server lewat **Pengaturan → Server & Sinkronisasi** (opsi melewati data contoh;
akun berpassword contoh seperti `guru123` diberi password acak baru).

## Cara kerja sinkronisasi

- Kode aplikasi tetap memakai `localStorage.getItem/setItem`. `js/sync.js` menyadap kunci yang
  terdaftar di `js/sync-catalog.js`: nilainya disimpan di memori + IndexedDB, bukan localStorage,
  sehingga tidak terkena batas 5 MB.
- Setiap kunci dipecah per record (`records` = array ber-id, `map` = per properti, `doc` = utuh).
  Perubahan lokal dihitung per record lalu dikirim sebagai `put` / `patch` (hanya field yang
  berubah) / `del`. Server menggabungkan patch ke versi terbaru di dalam transaksi Turso, jadi dua
  orang yang mengubah field berbeda pada record yang sama tidak saling menimpa.
- Setiap baris server punya `ver` (urutan perubahan global) dan `seq` (urutan pembuatan). Perangkat
  menyimpan `cursor` dan hanya menarik baris dengan `ver > cursor`. Perangkat baru menarik penuh
  per halaman (maks. ±3 MB per respons).
- Jadwal tarik: segera setelah ada perubahan lokal (±0,5 dtk), saat ada sinyal realtime, saat tab
  kembali aktif/online, dan berkala: 7 dtk (tanpa realtime), 25 dtk (dengan realtime), 60 dtk (tab
  tersembunyi). Status tampil di topbar: *Tersinkron / Menyimpan / Offline / Gagal sinkron*.
- Saat offline, perubahan disimpan di IndexedDB dan dikirim ketika koneksi kembali.
- Halaman ringkasan (Overview, Notifikasi, Pengumuman, Kalender, Online) diperbarui otomatis;
  halaman lain menampilkan tombol **Muat ulang** agar isian yang sedang diketik tidak hilang. Chat
  dan whiteboard memperbarui isinya sendiri secara langsung.
- Berkas besar (audio musik latar, lampiran terenkripsi Mesin Waktu) diunggah per bagian ±768 KB ke
  tabel `blobs` dan disimpan juga di IndexedDB sebagai cache.

## Aturan akses (ditegakkan server)

| Data | Admin | Guru | Siswa | Orang tua |
|---|---|---|---|---|
| Akun (`lms_users`) | semua | ubah profil sendiri* | ubah profil sendiri* | ubah profil sendiri* |
| Pengaturan | semua | hanya kunci/model AI | — | — |
| Konten kelas, soal, CBT, presensi, jadwal, whiteboard, pengumuman, kalender | semua | ya (hapus soal/tugas/ujian/kelas lewat persetujuan admin) | baca | baca |
| Keuangan (pembayaran) | semua | baca siswa binaan | baca milik sendiri | baca milik anak |
| Pengeluaran, log aktivitas | semua | — | — | — |
| Gaji | semua | baca milik sendiri | — | — |
| Pesan chat | hanya percakapan sendiri | sendiri | sendiri | sendiri |
| Notifikasi | buat untuk siapa pun; baca/ubah milik sendiri | sama | sama | sama |
| Pengumpulan tugas | semua | semua | milik sendiri (isi tugas siswa lain disamarkan) | milik anak |
| Hasil CBT | semua | semua | milik sendiri + memperbarui skor cohort | memperbarui skor cohort |
| Mesin Waktu (terenkripsi) | statistik & hapus | — | milik sendiri | — |
| Streak, Arena, Game Battle (catatan belajar, riwayat soal, skor, battle) | semua + reset (`gami_reset`) | konten game | milik sendiri, hanya saat program berjalan | baca milik anak |

\* Field `role`, `username`, `status`, `childIds`, `salaryRate`, `kelas`, `subtests` (subtest yang diikuti mentee,
menentukan kelas subtest otomatis), `eduStatus`, dan `exit` tidak dapat diubah selain oleh admin; nilai kiriman
pengguna lain untuk field itu diganti nilai lama. `subtests` dari admin harus daftar teks (maks. 30 × 120 karakter).
**Target skor UTBK** (`utbkTarget`, `rules.utbkTargetProblem`) boleh diisi mentee sendiri atau admin dengan bentuk
`{ total, subtests: { PU, PPU, PBM, PK, LBIND, LBING, PM }, at, by }`: setiap skor bilangan bulat 200–1000, kode subtest
hanya ketujuh kode itu, tanpa bidang lain; `null` menghapus target.
Password yang diisi di form mana pun dikirim sekali ke server, di-hash (scrypt), lalu dihapus dari
data. Mengganti password mengeluarkan sesi lain akun tersebut. Akun berstatus *Dikeluarkan* tidak
dapat masuk dan sesinya diakhiri. Server menolak menghapus/menurunkan admin aktif terakhir.

Pembatas percobaan: 8 kali gagal per username / 15 menit, 40 per IP / 15 menit, registrasi 10 per IP /
jam, verifikasi password 5 kali / 10 menit. Kuis login memilih soal dan memeriksa jawaban di server.

**Gerbang login multi-sumber** (`handlers.loginQuestionPool`): soal diambil acak langsung dari database
(`ORDER BY random() LIMIT`) dari sumber yang dicentang admin (`loginQuizSources`: bank verifikasi, Bank Soal,
Soal Game, kuis Course Mandiri gratis, kuis grup yang sudah ditutup) dan tingkat kesulitan `loginQuizLevels`.
Hanya Pilihan Ganda/Benar–Salah singkat tanpa gambar, tabel, atau teks bacaan (`js/question-core.js`, dipakai
bersama klien & server). Pilihan diacak per tantangan (`crypto.randomInt`), kunci hanya disimpan di baris
`challenges`; respons salah jawab tidak memuat kunci, dan tantangan tanpa kunci tersimpan tidak meloloskan masuk.
Bank soal verifikasi (`lms_security_questions`) hanya dikirim ke admin.

**Mode aman tugas**: mentee boleh menambah catatan `violations` pada pengumpulan tugasnya (maks. 200, bentuk
`{at, type}`), tetapi tidak dapat menghapus atau mengubah catatan yang sudah tersimpan.

**Program gamifikasi** (`rules.gamiProblem`): pengaturan `gamiStatus` (`live`/`paused`/`scheduled` +
`gamiLaunchAt`). Selain `live`, tulisan mentee ke catatan belajar, riwayat soal & kosakata, skor, battle, dan
Main Bareng ditolak (kecuali membatalkan/menolak undangan battle). Jadwal yang sudah tiba langsung berlaku tanpa
admin membuka LMS. Aksi `gami_reset` (admin, konfirmasi password, dibatasi 5 kali / 10 menit) menandai semua baris
cakupan terpilih sebagai terhapus dalam satu transaksi dan menulis `gamiResetAt`; data baru bertanggal sebelum
batas itu ditolak, entri riwayat soal & kartu kosakata yang lebih lama dibuang. Catatan belajar baru
divalidasi: jenis yang dikenal (termasuk `eyd`, Tantangan EYD V), waktu ≤ 36 jam ke belakang dan ≤ 5 menit ke depan, hari cocok dengan waktunya
(WIB–WIT), XP 0–60.

**Sekali sehari** (`rules.ONCE_A_DAY`: Tantangan harian `tantangan`, Latihan soal & Mode Adaptif `latihan`, Reading Text
`reading`, Tantangan EYD `eyd`): server membaca catatan mentee 3 hari terakhir dalam transaksi yang sama, lalu menolak
catatan kedua dengan jenis & hari yang sama ("Aktivitas ini sudah dikerjakan hari ini. Lanjutkan besok."), termasuk dua
catatan dalam satu kiriman. Game Battle, Kata Baku, dan Vocab tidak dibatasi harian.

**Rencana materi** (`lms_material_plans`): tutor hanya menulis rencana umum subtest yang diampunya atau rencana khusus
kelas yang diampunya; pada baris khusus kelas, semua `teacherIds` harus tutor kelas itu.

**Riwayat Aktivitas otomatis** (`api/_lib/audit.js`, bahasa catatan `js/audit-catalog.js`): setiap perubahan yang
diterima sinkronisasi dicatat ke `lms_activity_log` di transaksi yang sama atas nama pelaku dari sesi. Perubahan sejenis
dari pelaku yang sama dalam 10 menit digabung ke satu entri ber-id tetap (`au_<hash>`; aktivitas belajar per hari WIB),
jumlahnya dihitung dari id record yang unik. Nilai rahasia (password, kunci API) tidak ditulis. Tidak dicatat: chat,
kritik & saran, ulasan anonim, chat AI, Mesin Waktu, notifikasi, riwayat jawaban & kosakata, jawaban sementara ujian.
Masuk (`auth.login`), keluar (`auth.logout`), dan gagal masuk (`auth.fail`, hanya akun yang ada, digabung "n×") juga
dicatat. Catatan kiriman klien (`DB.logActivity`): pelaku & waktu diisi server, rincian tanpa HTML (maks. 300
karakter), nama aksi harus `[a-z][a-z0-9_.-]`, dan aksi `auth.*` ditolak. Masa simpan `activityRetentionDays`
(30–730 hari, bawaan 180): entri yang lebih tua dihapus saat housekeeping (`audit.prune`). Riwayat hanya dibaca admin.

**Literasi Ilmu Pengetahuan** (kode `LBIND`): migrasi sekali `mig_lip_v1` (`store.migrateSubtestNames`) mengganti
"Literasi dalam Bahasa Indonesia" di semua baris kv kecuali riwayat aktivitas (nilai JSON yang persis sama), soal game
Pena Merah (`gameKind: koreksi`) pindah ke PBM, dan setiap baris yang berubah mendapat versi baru berurutan agar semua
perangkat menariknya. Soal boleh punya `part` hanya `saintek`/`soshum` (`rules.QUESTION_PARTS`). Hasil CBT:
`sectionChoice` baru dibuang; nilai lama hanya dipertahankan.

**Status pendidikan** (`eduStatus`, hanya admin): `kelas10`, `kelas11`, `sma12` (label "Kelas 12"), `gapyear_kerja`,
`gapyear`, `semi_gapyear` (`rules.EDU_STATUSES`).

**Persetujuan hapus** (`rules.APPROVAL_DELETE`): hanya admin yang boleh menghapus soal (bank & game), teks bacaan,
tugas, kelas, ujian, jawaban tugas, dan hasil CBT. Tutor membuat `lms_delete_requests` (atas namanya sendiri, status
`pending`, alasan 5–300 karakter); keputusan (`approved`/`rejected`) hanya admin, pengaju hanya dapat membatalkan.

**Jawaban tugas mentee** (`rules.studentSubmission`): batas = `dueDate` (tanpa `dueHasTime`: 23.59 WIB) atau susulan
`extensions[idMentee].until`. Lewat batas, jawaban ditolak kecuali dibuat sebelum batas dan tiba ≤ 30 menit sesudahnya.
Nilai, umpan balik, dan riwayat penilaian kiriman mentee dibuang (kecuali nilai otomatis tugas berbasis soal);
mengubah jawaban membatalkan nilai. Catatan susulan mentee lain tidak dikirim.

**Tanda & laporan soal**: `lms_question_flags` (id `<mentee>|<ref>`, hanya milik sendiri) dan `lms_question_reports`
(dibuat dengan status `open`; hanya staf yang mengubah status & balasan).

**Fitur seru Main Bareng** (`rules.funPowerProblem`, katalog `js/fun-powers.js`): jurus baru pada `lms_game_players.pw`
diperiksa terhadap ruang (`fun.on`, jurus terpilih, sedang bermain), syarat admin (`funPowers`), jumlah pemain, energi,
jeda, dan sasaran di ruang itu. Jurus yang tidak sah dibuang tanpa menolak jawaban di kiriman yang sama. Riwayat jurus
hanya bertambah.

## Keterbatasan yang perlu diketahui

- Jawaban & kunci soal CBT masih dimuat ke browser (penilaian & skor cohort dihitung di perangkat).
  Siswa yang paham DevTools dapat melihat kunci jawaban; untuk ujian berisiko tinggi perlu penilaian
  di server.
- Password kelas (Jelajah Kelas) masih terlihat oleh pengguna yang masuk.
- Notifikasi ulang tahun dapat terkirim dua kali bila dua perangkat membuka dashboard pada detik yang
  sama.
- Vercel Hobby ditujukan untuk penggunaan non-komersial dan punya kuota pemanggilan fungsi; tiap tab
  aktif melakukan ±2–9 permintaan per menit. Supabase gratis menjeda proyek yang tidak aktif 7 hari
  (sinyal realtime berhenti; sinkronisasi berkala tetap jalan).

## Pengembangan & pengujian lokal

```bash
node scripts/dev-server.js                 # mode server + database tiruan (node:sqlite), port 8777
DB_FILE=.dev/rubela.db node scripts/dev-server.js
RT_URL=http://127.0.0.1:8791 node scripts/dev-server.js   # sinyal realtime ke server Phoenix lokal
node scripts/dev-server.js --local         # mode lokal (tanpa backend)
node scripts/build-seed.js                 # bangun ulang api/_lib/seed-base.json dari js/data.js
```

`scripts/mock-turso.js` meniru protokol Turso (`/v2/pipeline`: execute, batch berkondisi, baton
transaksi) di atas `node:sqlite`, sehingga kode server yang sama dengan produksi dapat diuji tanpa
koneksi internet.
