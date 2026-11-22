# LMS Rubela

Website Learning Management System lengkap berbasis HTML, CSS, dan JavaScript murni (tanpa framework). Di hosting Vercel, data disimpan di **database server (Turso)** melalui satu Vercel Function (`/api/rubela`), sehingga perubahan dari satu perangkat langsung terlihat di semua perangkat lain. Semua entitas saling terhubung lewat ID dan otomatis tersinkronisasi. Bila server belum dikonfigurasi, aplikasi berjalan dalam **mode lokal** (data hanya di browser itu).

> Detail arsitektur server, aturan akses, dan cara pemulihan akun admin: [`docs/BACKEND-SYNC.md`](docs/BACKEND-SYNC.md).

Antarmuka dilengkapi **layer animasi & micro-interaction** (ripple pada tombol, transisi halaman berjenjang, count-up angka statistik, reveal saat scroll) serta **mode terang/gelap** yang tersimpan per browser.

## Fitur Utama

### Tampilan & Interaksi
- **Animasi tombol**: efek ripple mengikuti titik klik, umpan balik tekan (scale), kilau geser pada aksi utama.
- **Transisi halaman**: setiap perpindahan menu memunculkan konten secara berjenjang (stagger).
- **Angka statistik** menghitung naik (count-up), progress bar & donut meter teranimasi.
- **Toast** bergaya kartu dengan ikon, warna per jenis, dan progress auto-dismiss.
- **Modal** membuka/menutup dengan animasi pop + latar blur, fokus otomatis ke field pertama.
- **Mode Gelap / Terang** via tombol di topbar (juga tersedia di halaman login), tersimpan otomatis.
- **Responsif**: sidebar menjadi drawer dengan tombol hamburger di layar kecil.
- Menghormati `prefers-reduced-motion` untuk pengguna yang menonaktifkan animasi.

### Login
- Empat peran: **Admin**, **Guru**, **Siswa**, dan **Orang Tua** dengan tab pemilih peran.
- Registrasi mandiri khusus Siswa (sekaligus mengisi **universitas & jurusan impian**).
- Mode server: username & password diperiksa di server (password disimpan sebagai hash scrypt, tidak pernah dikirim ke browser), sesi berupa token 30 hari, percobaan gagal dibatasi, dan soal verifikasi login dinilai di server.
- Pesan error spesifik bila peran tidak cocok, dengan animasi shake.

### CBT / Ujian — Halaman Khusus (dirombak total)
Menu **CBT / Ujian** kini membuka *workspace* layar penuh dengan sub-halaman sendiri, dipakai bersama oleh Admin dan Guru.
- **Daftar ujian**: status berlangsung/akan datang/selesai, jumlah peserta, dan ikon pengaturan keamanan tiap ujian.
- **Wizard 6 langkah** untuk membuat/menyunting ujian:
  1. **Informasi & Deskripsi** — judul, petunjuk pengerjaan (tampil di halaman pembuka peserta), jadwal.
  2. **Kelas Tujuan** — centang **beberapa kelas tingkat sekaligus** (X-A, XI-B, …) atau pilih **“Untuk Semua Kelas”**. Kelas di sini adalah kelas tingkat, bukan kelas mata pelajaran; kelas mata pelajaran tetap bisa dikaitkan secara opsional.
  3. **Metode Subtest** — *Per 1 Subtest*, *Gabungan 7 Subtest (Full UTBK)*, atau *Custom*. Memilih mode **tidak** otomatis mencentang soal apa pun.
  4. **Pilih Soal** — halaman “Soal Tersedia” dengan panel kategori subtest di samping, filter format & tingkat kesulitan, pencarian, serta kartu soal responsif.
  5. **Keamanan & Pemantauan** — wajib kamera, wajib mikrofon, paksa layar penuh, deteksi pindah tab, dan batas pelanggaran.
  6. **Tinjau & Simpan** — ringkasan lengkap + urutan pengerjaan.
- **Soal Tersedia (Bank Soal)**: halaman khusus per kategori subtest. Setiap soal menampilkan **jenis subtest**, **format soal** (Pilihan Ganda, Pilihan Lebih dari Satu, Esai, Benar/Salah, Majemuk Kompleks), **tingkat kesulitan**, dan jumlah opsi.
- **Pemantauan Langsung**: status tiap peserta (belum mulai / mengerjakan / selesai), jumlah dan rincian pelanggaran, auto-refresh 5 detik.
- **Hasil & Analisis**: skor keseluruhan + **rata-rata per subtest** untuk melihat subtest terlemah.

### Pengalaman Ujian Peserta
- **Halaman pembuka** berisi judul, **deskripsi/petunjuk**, ringkasan (jumlah soal, durasi, jumlah bagian), urutan pengerjaan, dan ketentuan keamanan.
- **Pemeriksaan perangkat**: bila ujian mewajibkannya, peserta harus mengizinkan **kamera** dan **mikrofon** — lengkap dengan pratinjau kamera dan indikator level suara. Ujian tidak dapat dimulai bila izin ditolak.
- **Pengerjaan berurutan per subtest**: untuk mode Gabungan 7 Subtest, peserta mengerjakan **PU → PPU → PBM → PK → Literasi Indonesia → Literasi Inggris → Penalaran Matematika**, masing-masing dengan timer sendiri dan tidak dapat diulang.
- **Pemantauan selama ujian**: pratinjau kamera menempel di sudut layar, pelanggaran (pindah tab, keluar layar penuh) dicatat dan diberi peringatan; melewati batas otomatis memberi tahu pengawas.
- **Hasil**: skor akhir, rincian skor per subtest, dan pembahasan tiap soal. Soal esai ditandai untuk dinilai manual.

> **Catatan privasi:** kamera dan mikrofon hanya dipakai secara lokal di perangkat peserta untuk pratinjau dan indikator suara. Tidak ada rekaman video/audio yang dikirim atau disimpan — sistem hanya mencatat *kejadian* pelanggaran.

### Skor CBT Cohort-Weighted / IRT (200–800)
- Poin dasar: jawaban benar = **1**, salah/kosong = **0**, tanpa pengurangan nilai.
- Kesulitan item dihitung setelah peserta mengumpulkan ujian yang sama; soal yang lebih jarang benar memiliki bobot lebih besar (dibatasi agar satu soal tidak mendominasi).
- Estimasi kemampuan memakai model **1PL/Rasch-like** dan ditransformasikan ke skala **200–800** per subtest; setiap attempt baru merekalibrasi cohort.
- Skor esai-only tetap **menunggu nilai tutor**, bukan diberi angka tengah palsu. Esai pada ujian campuran tidak masuk kalibrasi objektif.
- Karena LMS belum mempunyai data peserta nasional, UI menyebut hasil sebagai **skor cohort LMS / sementara**, bukan kalibrasi nasional resmi. Cohort di bawah 30 peserta ditandai sementara.

### Whiteboard & Autosave
- Setiap detail kelas mempunyai **Whiteboard** vector: pena, penghapus, warna, ketebalan, undo/redo, serta hapus semua.
- Admin dan tutor kelas dapat menggambar; siswa dan orang tua melihat mode read-only.
- Autosave maksimal setiap 1 detik, tahan refresh, dan sinkron antar-tab dengan conflict merge/tombstone. Di mode server, coretan tutor ikut tersinkron ke perangkat siswa.
- Deadline setiap bagian CBT tersimpan pada attempt sehingga refresh tidak mengulang waktu; draft tugas juga tersimpan setiap detik.

### Status Online & Papan Berjalan
- **Sedang Online** (admin & tutor): status Aktif/Menjauh, halaman aktif, browser, sistem operasi, dan jenis perangkat. Tutor hanya melihat pengguna pada kelas yang dia ampu. Sistem memakai heartbeat 15 detik, TTL, deduplikasi beberapa tab, serta pemulihan BFCache.
- LMS **tidak menampilkan IP**. Di mode server, status dikirim ke server setiap ±25 detik sehingga pengguna di perangkat lain ikut terlihat; di mode lokal hanya antar-tab pada browser yang sama.
- **Papan berjalan** permanen di bawah topbar pada semua panel, mengikuti sasaran Pengumuman, bisa dijeda, aman untuk `prefers-reduced-motion`, dan membuka halaman Pengumuman saat diklik.

### Pusat Notifikasi (semua peran)
- Ikon bel di topbar dengan penghitung yang belum dibaca.
- Notifikasi otomatis terkirim saat: tugas dinilai, submission masuk, siswa bergabung kelas, presensi **Alfa** tersimpan, dan akun orang tua dihubungkan.
- Klik notifikasi langsung membuka halaman terkait; tersedia "Tandai dibaca" & "Bersihkan".

### Papan Peringkat & Lencana (Admin / Guru / Siswa)
- **Papan Peringkat**: poin dihitung dari data nyata (kehadiran, jumlah tugas, nilai, jumlah & skor CBT), filter per kelas lewat kotak pilihan.
- **Level & progres** ditampilkan pada Overview siswa.
- **9 lencana pencapaian** yang terbuka otomatis mengikuti aktivitas belajar.

### Panel Admin
- **Overview**: statistik lengkap (guru, siswa, kelas, pembayaran, pemasukan, pengeluaran, laba bersih, CBT, tugas, modul, rekaman, bank soal).
- **Kelola Guru** (dengan tarif gaji) & **Kelola Siswa**.
- **Kelola Orang Tua**: buat akun wali, hubungkan ke satu atau beberapa siswa (daftar centang rapi dengan **pencarian langsung**), lihat siswa yang belum punya wali, serta **Export / Import Excel**.
- **Semua Kelas**: daftar dengan rekap materi/tugas/siswa + kolom **Password Kelas** beserta tombol atur cepat, plus **Export / Import Excel**. Judul kelas dipilih dari **7 subtest UTBK** atau ditulis manual lewat opsi *Lainnya*.
- **Sedang Online**: seluruh pengguna aktif, status aktivitas, halaman, browser, OS, dan perangkat (tanpa mengambil IP).
- **Pemeriksa otomatis**: buat saran nilai esai/uraian dengan AI, tinjau, lalu terapkan secara massal tanpa menimpa keputusan manual.
- **Whiteboard kelas**: edit papan tulis pada setiap detail kelas dengan autosave dan sinkronisasi.
- **Presensi**: tab **Ambil Presensi** (pilih kelas lewat kotak berbaris, tandai status dengan satu klik **tanpa animasi** agar cepat), plus rekap siswa, rekap guru, dan log lengkap.
- **Papan Peringkat**: peringkat poin seluruh siswa.
- **Rekapan**: ringkasan aktivitas per kelas (siswa, materi, modul, rekaman, tugas, CBT, rata-rata nilai, kehadiran) dan per siswa (submission, rata tugas, CBT selesai, kehadiran, total pembayaran).
- **Keuangan**: kelola pemasukan siswa (SPP), pengeluaran operasional, dan gaji/honor guru (otomatis mengisi dari tarif guru). Laba bersih terhitung real-time.
- **Pengaturan**: reset seluruh data.

### Panel Guru
- **Overview**: statistik kelas saya, siswa, tugas, submission yang perlu dinilai.
- **Kelas Saya**: buat / edit / hapus kelas (dengan harga/SPP) dan **atur password kelas**.
- **Detail Kelas** (8 tab): Materi, **Modul**, **Rekaman Kelas**, Tugas, **CBT/Ujian**, **Whiteboard**, **Absensi**, Siswa.
- **Sedang Online**: co-tutor dan siswa pada kelas yang diampu, lengkap dengan status/perangkat.
- **Penilaian Tugas**: grading terpusat, saran AI berbasis rubrik, batch apply dengan audit trail; nilai manual tidak dapat ditimpa AI.
- **Profil**: ubah data diri/password dan (mode lokal) konfigurasi kunci AI khusus perangkat tutor.
- **Modul** (global): kumpulan modul dari seluruh kelas saya.
- **Rekaman Kelas** (global): agregat rekaman video dengan filter kelas.
- **Bank Soal**: kelola bank soal multiple-choice (mapel, tingkat kesulitan, 4 pilihan, pembahasan). Digunakan di CBT.
- **CBT/Ujian**: buat ujian berbasis bank soal, tentukan durasi & jadwal. Lihat hasil semua siswa + rata-rata.
- **Penilaian Tugas**: grading terpusat untuk semua submission.
- **Presensi**: pilih kelas lewat **kotak berbaris ke samping**, lalu tandai **Hadir / Izin / Sakit / Alfa** dengan tombol sejajar (tanpa dropdown, **tanpa animasi centang**). Tersimpan otomatis tiap klik, ada tombol "Tandai Semua", ringkasan hidup, dan catatan per siswa. Tab lain: rekap siswa & riwayat presensi sendiri.
- **Honor Saya**: riwayat gaji (total diterima, pending, tarif per bulan).
- **Profil**: ubah data diri & password.

### Panel Siswa
- **Overview**: sambutan **"Selamat Datang (Nama) — Calon Mahasiswa (Universitas Impian)"** lengkap dengan target jurusan, level & poin, lencana pencapaian, statistik, tugas mendatang, dan kelas saya.
- **Kelas Saya**: lihat kelas yang diikuti, detail 7 tab (Materi, Modul, Rekaman, Tugas, CBT, **Whiteboard**, Absensi). Whiteboard siswa bersifat baca-saja.
- **Autosave Tugas**: jawaban tersimpan maksimal setiap detik dan dipulihkan setelah refresh/menutup modal.
- **Jelajah Kelas**: cari & gabung kelas. Penempatan kelas utama tetap diatur Admin, dan setiap kelas dapat **dilindungi password** (diatur Admin maupun guru pengajar) — kelas terkunci menampilkan gerbang password sebelum bergabung, kelas terbuka bisa langsung digabung.
- **Modul** (global): semua modul dari kelas yang diikuti.
- **Rekaman Kelas** (global): semua rekaman, filter per kelas, embed video.
- **CBT/Ujian**: daftar ujian, kerjakan dengan timer & navigasi soal, otomatis simpan jawaban, hasil + pembahasan setiap soal.
- **Tugas**: daftar semua tugas + status (Belum/Terlambat/Menunggu/Nilai).
- **Nilai**: riwayat nilai + rata-rata + nilai terbaik.
- **Absensi Saya**: statistik hadir/izin/sakit/alfa, rekap per kelas, riwayat lengkap.
- **Pembayaran**: riwayat transaksi SPP (total terbayar, belum lunas).
- **Papan Peringkat**: posisi sendiri disorot di antara seluruh siswa.
- **Profil**: ubah data diri, **universitas & jurusan impian**, password, serta lihat akun orang tua yang terhubung.

### Panel Orang Tua (baru)
Akun khusus pemantauan (hanya-baca) yang dibuat Admin dan dihubungkan ke satu atau beberapa anak. Bila memantau lebih dari satu anak, tersedia pemilih anak di bagian atas setiap halaman.
- **Overview Anak**: sambutan, sorotan "Perlu Perhatian" otomatis (kehadiran rendah, tugas lewat deadline, nilai rendah, tagihan belum lunas), 4 donut meter capaian, dan **timeline aktivitas** terbaru.
- **Nilai & Ujian**: seluruh nilai tugas beserta catatan guru + hasil setiap CBT.
- **Kehadiran**: rekap hadir/izin/sakit/alfa, persentase per kelas, dan riwayat lengkap.
- **Tugas**: progres pengumpulan dan status tiap tugas.
- **Kelas & Guru**: kelas yang diikuti, kehadiran per kelas, kontak guru, dan **Whiteboard read-only** setiap kelas.
- **Perkembangan**: grafik batang skor CBT & nilai tugas, indikator tren (naik/turun/stabil), lencana anak, dan saran terarah untuk orang tua.
- **Pembayaran**: riwayat dan status tagihan anak.
- **Chat Guru**, **Kalender**, **Pengumuman**, **Kritik & Saran**, **Profil**.

### Atribusi Tutor per Konten & per Pertemuan
Satu kelas subtest bisa diampu **dua tutor atau lebih**, tetapi satu pertemuan hanya diajar satu tutor.
- Setiap **materi, modul, rekaman, tugas, CBT, dan presensi** menyimpan `createdBy` (tutor penanggung jawab) dan `enteredBy` (akun yang mengetiknya). Kartu konten menampilkan keterangan "Dibuat oleh …" — bila admin yang mengetik, tertulis "… (dicatat admin)".
- Saat **admin** membuat konten, tersedia pemilih **Tutor Penanggung Jawab** (termasuk wizard CBT **di dalam kelas**) agar rekap keaktifan tutor tetap akurat.
- **Halaman Kelas**, **Jadwal Kelas**, dan **War Jadwal** menampilkan tutor yang mengajar pada pertemuan tersebut, diambil dari rencana pertemuan (`classPlans`) — bukan dari daftar tutor kelas.
- **Presensi** kelas multi-tutor menampilkan **semua** tutor pada lembar presensi, dan tutor pertemuan berganti otomatis mengikuti tanggal yang dipilih.
- **Kepemilikan tugas**: hanya tutor pembuat (atau admin) yang boleh mengedit, mengoreksi, dan menilai tugas tersebut. Validasi/konfirmasi rencana kelas juga hanya bisa dilakukan admin dan tutor yang bersangkutan — dijaga di sisi handler, bukan hanya disembunyikan di tampilan.

### Editor Kaya (rasa Word & Excel)
Satu mesin editor bersama (`js/editor.js`) dipakai di **Bank Soal, Materi, Modul, dan Tugas** sehingga fiturnya identik di panel admin maupun tutor.
- Format teks lengkap: heading, tebal/miring/garis bawah/coret, superscript & subscript, warna teks & sorotan, perataan, daftar berpoin/bernomor, **checklist**, indentasi, garis pemisah, kode, dan **kutipan yang benar-benar bisa dimatikan lagi** (toggle).
- **Tabel** ala spreadsheet: sisipkan tabel N×M, tambah/hapus baris & kolom, baris header.
- **Rumus & simbol**: dialog LaTeX dengan pratinjau, plus palet simbol **matematika, fisika, kimia, dan Yunani**.
- **Media**: unggah gambar (otomatis dikompres), tautan **video YouTube/Vimeo** dan audio dengan **pratinjau langsung di editor**, serta tempel-dari-Word yang membersihkan format sampah.

### Halaman Khusus Materi / Modul / Rekaman / Tugas
Tombol **Tambah** kini membuka *workspace* satu halaman penuh (bukan modal sempit), sama untuk admin dan tutor: editor kaya penuh lebar, lampiran, pratinjau video, pemilih tutor penanggung jawab, dan tombol kembali yang aman.
- **Tugas** punya dua mode: **uraian** (jawaban teks/berkas) atau **berbasis soal** — mengambil soal langsung dari **Bank Soal pusat** sehingga mendukung **8 format soal** dan LaTeX tanpa duplikasi data. Jawaban siswa dinilai otomatis untuk semua format objektif; esai tetap dinilai manual.

### Bank Soal: Massal, Impor & Ekspor
- **Buat Soal Massal**: satu halaman untuk mengetik/menempel banyak soal sekaligus (tanpa membuka form berulang), lengkap dengan pratinjau baris dan deteksi format otomatis dari kunci jawaban (mis. kunci `A,C` dikenali sebagai *Pilihan Lebih dari Satu*).
- **Impor / Ekspor** `.xlsx` dan `.csv` dengan kolom seragam: `Subtest | Format | Tingkat | Pertanyaan | A | B | C | D | E | Kunci | Pembahasan`, plus unduhan **template**.
- Memilih kategori subtest lalu menekan **Tambah Soal** membuat pilihan subtest **otomatis tersinkronisasi**.

### Jadwal, Kalender & Pengumuman
- Jadwal kelas tersinkronisasi ke **halaman kelas** (agenda pertemuan hari itu beserta materi/modul yang sudah tersedia) dan ke **Kalender utama** semua peran: admin, tutor, siswa, dan orang tua.
- **Pengumuman** kini punya sasaran peran **Orang Tua**, tautan `http(s)` otomatis menjadi biru/aman, upload gambar terkompresi, dan opsi tampil pada papan berjalan.

### Integrasi AI (Gemini, Groq, Mistral, OpenRouter + Agent API)
Seluruh fitur AI memakai **data asli LMS**, bukan angka contoh, dan dipakai bersama semua panel.
Admin memilih **penyedia utama** dan boleh mengisi beberapa kunci sekaligus; bila penyedia utama
gagal (kuota habis, kunci salah, server bermasalah) LMS otomatis mencoba penyedia lain yang kuncinya
terisi. Penerjemahan format permintaan ada di `js/ai-providers.js` (dipakai browser & server).
- **AI Guru** (siswa): percakapan sungguhan dengan AI. Konteks kelas yang diikuti dan subtest terlemah siswa dikirim otomatis agar jawabannya terarah.
- **Rencana Belajar Mingguan** (siswa): disusun dari **jadwal kelas yang sebenarnya**; hari tanpa kelas diisi belajar mandiri pada subtest terlemah. Tersedia tombol agar AI merapikannya.
- **Rekomendasi Materi** (siswa): prioritas belajar dihitung dari rata-rata skor CBT per subtest, dilengkapi materi & modul nyata yang tersedia di kelasnya.
- **Kesiapan PTN** (siswa): kesiapan terukur per subtest berdasarkan skor CBT dan target kampus siswa sendiri, dengan keterangan tegas bahwa ini bukan prediksi resmi SNBT.
- **Deteksi Dini Siswa** (admin & tutor): kehadiran, keterlambatan tugas, dan tren nilai. Tutor hanya melihat siswa pada kelas yang dia ampu.
- **Integritas Ujian** (admin & tutor): hanya menampilkan pelanggaran yang **benar-benar tercatat** sistem (pindah tab, keluar layar penuh), durasi pengerjaan tidak wajar, dan skor sempurna berwaktu singkat — disertai keterangan bahwa daftar ini bukan tuduhan.
- **Buat Soal dengan AI** (Bank Soal): menghasilkan beberapa soal sekaligus beserta pembahasan, lalu **wajib diperiksa** lewat pratinjau sebelum disimpan.
- **Tulis dengan AI** (editor): tombol 🤖 pada toolbar Materi/Modul/Tugas/Bank Soal untuk menulis, merapikan, meringkas, atau menambah contoh soal.
- **Pemeriksa Esai AI** (admin & tutor): rubrik, saran skor/confidence/alasan/feedback, pemeriksaan batch, konfirmasi manusia, dan riwayat audit. Isian singkat memakai normalisasi deterministik serta toleransi numerik.
- **Agent Web** (admin): kirim URL + tujuan, terima data terstruktur yang bisa diunduh sebagai CSV.

> **Keamanan kunci API.** Kunci **tidak disertakan di repositori**. Admin mengisinya
> di **Pengaturan → Integrasi AI** (tutor juga bisa lewat **Profil → Integrasi AI**). Di mode server
> kunci disimpan di database server, hanya admin yang dapat melihatnya, dan semua panggilan AI
> diteruskan oleh `/api/rubela` sehingga siswa tidak pernah menerima kuncinya. Di mode lokal kunci
> hanya disimpan pada `localStorage` browser tersebut.
> Bila kunci belum diisi, halaman AI tetap menampilkan analisis dari data asli LMS — hanya ulasan
> naratif AI yang dinonaktifkan, lengkap dengan petunjuk cara mengaktifkannya.

Hasil audit lengkap 23 poin permintaan beserta buktinya ada di
[`docs/AUDIT-23-POIN.md`](docs/AUDIT-23-POIN.md). Dokumentasi dan pengujian fitur ronde ini ada di
[`docs/AUDIT-FITUR-RONDE-6.md`](docs/AUDIT-FITUR-RONDE-6.md).

### Keuangan & Branding
- **Pemasukan** dibedakan per jenis: pembayaran SPP **dan denda siswa** (mis. pelanggaran atau keluar kelas) dengan daftar alasan denda siap pakai.
- **Pengaturan → Branding**: unggah **logo Rubela** dan atur nama lembaga; logo langsung dipakai di halaman login, topbar dashboard, judul halaman, dan favicon.

### Fitur Ronde 7 (detail: `docs/AUDIT-FITUR-RONDE-7.md`)
- **Whiteboard profesional**: layar penuh, minimalkan, ukuran papan (16:9, 4:3, persegi, A4) + perluas ke bawah/kanan,
  zoom/geser/muat ke layar, toolbar dapat dipindah/ditempel; 10 alat (pena, pena halus, kuas, spidol, stabilo,
  kaligrafi, pensil, penghapus goresan/objek, laser pointer, bentuk) + teks, gambar, tabel, pilih/pindah/ubah ukuran;
  warna, palet kustom, ketebalan, opasitas, tekanan stylus, garis solid/putus/titik, bold; template kotak/titik/garis/milimeter,
  garis bantu; undo/redo semua objek; ekspor PNG/PDF; autosave, riwayat versi, simpan & buka papan.
- **Pencarian global** di semua daftar besar: pencarian isi & atribut (parsial, tanpa beda huruf besar/kecil & aksen),
  filter, rentang tanggal, urutan, tombol hapus, debounce 220 ms, dan pagination atas hasil pencarian.
- **Persentase kehadiran**: rumus tunggal (hadir + terlambat) ÷ sesi terlaksana × 100%; sesi dibatalkan tidak dihitung;
  kebijakan izin/sakit & ambang standar diatur admin; ring, bar, grafik bulanan/semester, statistik per kelas, peringatan.
- **Ulang tahun**: deteksi otomatis, banner + confetti, Birthday Wall, kartu ucapan/stiker/templat, Birthday Badge,
  bingkai foto, poin hadiah (diatur admin), animasi membuka kado, moderasi & laporan pesan.
- **Admin & Staff**, **Notifikasi & Riwayat Aktivitas**, tanggal lahir & foto profil di semua form akun.

### Fitur Ronde 8 (detail: `docs/AUDIT-FITUR-RONDE-8.md`)
- **Streak & gamifikasi**: 11 jenis aktivitas dengan kriteria jelas (login dipisahkan dari belajar), current/longest streak,
  hari aktif, weekly/monthly streak, daily goal, XP & level, milestone 3–365 hari + batch (174 hari, dapat diperpanjang admin),
  Streak Freeze dengan aturan admin, pengingat sebelum streak putus, riwayat terverifikasi (rantai hash), leaderboard & perbandingan teman (opt-in).
- **Kampus Danau Rubela**: ilustrasi SVG danau dengan lima gedung rektorat (nama & sumber peringkat dapat diubah admin),
  suasana waktu & cuaca, elemen yang terbuka sesuai milestone, hotspot interaktif.
- **Arena Belajar**: tantangan harian, mini quiz, latihan soal, Reading Text + soal pemahaman (dikelola admin), Games Area.
- **Mesin Waktu**: surat untuk diri sendiri, terenkripsi AES-GCM di perangkat dengan kode F2 (PBKDF2 600.000 iterasi),
  Recovery Key, pembatasan percobaan, countdown, animasi amplop, kartu kenangan. Admin hanya melihat data operasional.
- **Musik latar global**: unggah MP3/WAV/OGG tervalidasi (signature, ukuran, durasi, kuota, lisensi), playlist & suasana,
  pemutar mini yang tidak restart saat berpindah menu, otomatis berhenti saat ujian.
- **Ayat Harian** sesuai agama mentee (dikelola admin, berganti tiap hari).
- **Course Mandiri** tanpa tutor: katalog, halaman course, kurikulum, pemutar pelajaran, kuis, catatan, sertifikat.
  Sejak ronde 9: urutan wajib per pelajaran/bab, waktu belajar minimal per pelajaran (boleh 0 detik),
  kuis 8 jenis soal CBT + ambil dari Bank Soal, editor pelajaran layar penuh, dan pengeluaran otomatis
  peserta yang tidak aktif (bawaan 7 hari, progres tetap tersimpan saat bergabung kembali).
- **Aktifkan / Matikan / Aktifkan ulang** untuk kelas, materi, modul, rekaman, tugas, tryout/CBT, course & pelajaran,
  serta kebijakan "siswa baru hanya melihat konten baru" untuk kelas dan course.
- **Chat** kini selalu menampilkan kotak ketik di semua ukuran layar (satu panel di ponsel/tablet).

### Fitur Ronde 12 — AI gabungan, Asisten AI, riwayat 7 hari
- **Perbaikan Gemini**: model Gemini terbaru adalah model "berpikir" yang menghabiskan kuota token sebelum menjawab sehingga jawaban
  kosong/terpotong. Kini batas berpikir diatur otomatis (`thinkingLevel`/`thinkingBudget`), bagian "pikiran" dibuang, nama model
  `models/…` diterima, dan pesan galat jelas (kunci salah, model tidak ada, wilayah tidak didukung, API belum aktif, kuota, saldo).
  Tutor tidak lagi dapat menimpa kunci/model AI milik admin di server. `vercel.json` memberi fungsi server waktu 60 detik.
- **Penyedia baru**: DeepSeek, Kimi (Moonshot), SiliconFlow, Meta Muse, serta gateway kompatibel OpenAI: FreeAIAPIKey,
  IteraCompute, Pateway, RadoxAI, Kitsora, dan endpoint kustom. Admin cukup menempel kunci; tombol **Ambil daftar model**
  menampilkan model yang tersedia untuk kunci tersebut.
- **Mode jawaban**: *Satu AI utama + cadangan* atau *Gabungan beberapa AI* (2–5 AI menjawab bersamaan, lalu penyedia utama
  memeriksa dan menyusun satu jawaban terbaik). Fitur berformat data (pembuat soal, penilai otomatis) tetap satu AI.
- **Asisten AI** (admin & tutor): chat yang membaca data LMS terkini sesuai hak akses (tutor hanya kelasnya), memisahkan
  "Dari data LMS" dan "Pengetahuan umum", serta menyamarkan nama mentee sebelum dikirim ke penyedia AI.
- **AI Guru** (mentee) kini memakai data belajar mentee dan riwayatnya tersimpan.
- **Pembahasan CBT dengan AI**: tombol "Tanya AI tentang soal ini" pada halaman hasil (hanya setelah ujian dikirim).
- **Riwayat chat** tersinkron antar-perangkat, hanya dapat dibaca pemiliknya, dan terhapus otomatis 7 hari setelah pesan terakhir.

### Fitur Ronde 10 — angkatan, transfer, jadwal bentrok, format soal
- **Rilis bertahap per angkatan**: angkatan baru di *Tahun Akademik* dapat memakai "Rilis bertahap". Konten yang dibuat
  sebelum tanggal batas (bawaan: tanggal mulai angkatan) menjadi arsip dan tersembunyi bagi mentee angkatan itu sampai
  admin/tutor merilisnya di **Pusat Konten**: satu atau beberapa sekaligus, langsung atau terjadwal, dan dapat ditarik kembali.
  Angkatan lama tanpa pengaturan ini tetap melihat semua konten. Riwayat yang sudah dikerjakan mentee tetap terlihat.
- **Pusat Konten** (admin & tutor): filter jenis/kelas/status/pembuat, pilih massal, rilis, transfer, dan ganti pembuat.
- **Transfer konten**: salin (ke satu atau beberapa kelas) atau pindahkan materi, modul, rekaman, tugas, dan ujian.
  Salinan langsung terlihat, pengumpulan/hasil ujian tidak ikut, tenggat/jadwal yang sudah lewat digeser otomatis.
  Tugas yang sudah dikumpulkan dan ujian yang sudah dikerjakan hanya dapat disalin. Admin juga dapat menyalin ke Course Mandiri.
- **Pembuat konten**: saat tutor dihapus, admin memilih pembuat baru (Admin Rubela atau tutor lain). Kelas tidak ikut terhapus;
  tutor pengganti mengambil posisinya di kelas dan sesi mendatang. Konten lama yang pembuatnya sudah terhapus tetap dapat dikelola.
- **Jadwal bentrok**: sesi pada tanggal sama dengan jam bertabrakan di kelas utama yang sama, kelas subtest yang sama,
  atau tutor yang sama ditolak (dengan saran jam kosong). Satu kelas boleh punya beberapa sesi per hari.
  War Jadwal dikelompokkan per kelas utama (baris ringkasan PU/PPU per hari), baris "Jadwal Saya" untuk tutor,
  panel bentrok, detail per hari, dan isi otomatis yang melewati tanggal bentrok.
- **Jadwal murid & orang tua**: dua halaman, "Jadwal Kelasku" dan "Kelas Utama Lain" (baca-saja, tanpa tautan kelas).
- **Whiteboard**: banyak halaman (maks. 30) dan ekspor PNG/PDF semua halaman dengan watermark "Aset RUBELA Indonesia",
  logo (diunggah di Pengaturan), dan nomor halaman.
- **Format soal baru** di semua fitur soal (CBT, tugas, Bank Soal + impor/ekspor Excel, kuis Course Mandiri):
  *Benar/Salah Majemuk* dan *Majemuk Kompleks* dengan 2–8 kolom jawaban yang dapat diubah namanya
  (mis. Benar / Salah / Tidak dapat ditentukan). Soal Majemuk lama otomatis dibaca sebagai kolom Benar/Salah.

### Poin Manual, Notifikasi Perangkat & Game Battle
- **Sistem penilaian per ujian** (`docs/PENILAIAN-POIN.md`): IRT UTBK 200–800, **Poin Manual** (poin per soal dari Bank Soal
  yang dapat diubah per ujian, atau poin per paket dibagi rata, opsional minus untuk jawaban salah), atau Poin + IRT.
  Esai diberi poin oleh tutor lewat ✍️ Nilai Esai. Kolom `Poin` di impor/ekspor Bank Soal.
- **Notifikasi perangkat / Web Push** (`docs/NOTIFIKASI-PERANGKAT.md`): setelah satu kali "Aktifkan" + izin peramban,
  semua notifikasi LMS muncul di HP/laptop walau situs ditutup. Enkripsi RFC 8291 + VAPID tanpa dependensi.
- **Game Battle** (`docs/GAME-BATTLE.md`): 18 game edukasi dari Bank Soal & Soal Game, main sendiri atau battle 1 lawan 1
  dengan siswa online (pilih manual, Cari Otomatis oleh bot matchmaking, atau Lawan Bot). Kelola soal game dengan editor
  soal LMS, salin dari Bank Soal, atau buat dengan AI; tersedia paket 47 soal contoh.

### Rumus, Chat, Video Pembahasan & Course Berbayar (uji: `docs/UJI-FITUR-RONDE-13.md`)
- **Editor Rumus** (tombol rumus di editor soal/pembahasan dan di chat): toolbar 8 kategori (pecahan & akar, pangkat &
  indeks, kalkulus, matriks, huruf Yunani, operator, himpunan & logika, fungsi), autocomplete perintah, pintasan
  Alt+1…8 dan Ctrl+Enter, 14 template, riwayat, salin LaTeX, pratinjau langsung dengan pesan galat. Tab **Visual**
  memakai MathLive (CDN). Rumus dirender KaTeX (CDN + SRI); bila CDN gagal, renderer bawaan tetap menampilkan rumus.
  Rumus panjang bisa digulir horizontal di ponsel.
- **Chat**: balas lewat geser kanan (ponsel), tombol/klik kanan (desktop), atau tekan lama; kutipan bisa diklik untuk
  lompat ke pesan asal; **teruskan** ke banyak kontak dengan pencarian (ditandai "Diteruskan"); hapus pesan sendiri.
  Rumus `$...$` dan tautan tampil di pesan. Isi pesan divalidasi server.
- **Video pembahasan YouTube** per soal (link watch/youtu.be/shorts/embed): thumbnail dulu, diputar lewat
  youtube-nocookie, kontrol sendiri tanpa opsi kecepatan (dikunci 1x), opsi **cegah loncat maju**. Pembatasan ini
  berjalan di peramban, jadi menyulitkan, bukan menjamin.
- **Course Mandiri gratis/berbayar**: harga rupiah, rekening & QRIS, siswa mengunggah bukti transfer, admin
  memverifikasi di menu **Pembayaran Course** (setujui/tolak dengan alasan/cabut/akses manual). Pembayaran
  **manual** (tidak ada verifikasi otomatis). Isi pelajaran course berbayar dikunci di server sampai disetujui.
- **Arsitektur penyimpanan**: `docs/ARSITEKTUR-PENYIMPANAN.md`.

### Materi, Remedial, Berita, Tools & Grup Belajar (uji: `docs/UJI-FITUR-RONDE-14.md`)
- **Materi & Sub Materi** per subtest (mis. PU → Logika umum → Logika Alam sadar umum dasar) di soal, materi kelas,
  dan modul; filter Bank Soal & wizard CBT, kolom impor/ekspor, analisis penguasaan per materi.
- **Remedial ujian**: sakelar & nilai bawaan admin, KKM dan kebijakan nilai akhir per ujian, peserta otomatis
  (di bawah KKM / tidak ikut) atau manual, jadwal per putaran, beberapa putaran. Server menolak peserta di luar daftar/jadwal.
- **Berita**: tampil di halaman depan dan `berita.html` tanpa login; admin mengelola di menu **Berita** (draf, terbit,
  jadwal, berita utama, sampul, pratinjau). Editor ala Word & Excel: **Impor Word** (.docx), **Lembar Data** dengan
  rumus dan impor Excel/CSV (berjalan tanpa internet untuk .xlsx/.csv), gabung/pisah/urutkan sel tabel.
- **Tools** untuk semua peran: **Kalkulator UTBK** (pilih kampus → fakultas → jurusan, peluang, rata-rata & skor
  minimum diterima, total skor, selisih per subtest, keketatan, jurusan serupa, analisis AI) dan **Kalender Seleksi**
  (SNBP, SNBT, Mandiri; pengingat, .ics). Data diisi admin di **Data PTN** (impor/ekspor Excel/CSV). Tidak ada data
  bawaan, dan peluang adalah perkiraan, bukan prediksi resmi SNPMB.
- **Grup Belajar**: obrolan grup mentee; admin & tutor grup mengirim kuis dari Bank Soal (dinilai otomatis), bahan
  diskusi dengan utas balasan, materi, dan pengumuman. Hanya anggota yang menerima data grup.

### Ruang Belajar, Avatar, Ruang Perhatian, Offline, Impor PDF/Word & 8 Game Baru (uji: `docs/UJI-FITUR-RONDE-15.md`)
- **Ruang Belajar** ala YPT (menu semua peran): tujuan belajar + timer fokus/istirahat yang tetap berjalan saat pindah
  halaman, pemeriksaan "masih belajar?" tiap 45 menit, Ruang Kelas berisi avatar teman, peringkat hari/minggu/bulan,
  statistik pribadi, rekap admin & tutor, pantauan orang tua.
- **Avatar Almamater**: 12 kampus, cowok & cewek, 6 gaya (2 berhijab), digambar SVG; dipakai di topbar, chat,
  peringkat, status online, ujian, game, presensi.
- **Ruang Perhatian** di Notifikasi admin & tutor: daftar pekerjaan yang perlu ditindaklanjuti, dihitung langsung dari data.
- **Jawaban aman saat sinyal putus**: jurnal per detik untuk ujian CBT, kuis course, dan kuis grup; antrean kirim di
  IndexedDB; halaman tetap terbuka tanpa sinyal (service worker, jaringan dulu).
- **Impor PDF/Word dibantu AI** di Bank Soal & CBT: PDF, .docx, teks, atau tempel; pembacaan pola penomoran tanpa AI dan
  Analisis AI untuk dokumen tidak rapi; halaman tinjau sebelum disimpan.
- **8 game arkade**: Petualangan Peta, Pertarungan Monster, Balapan Mobil (8 sirkuit, item Turbo/Perisai/Oli, jawab
  dengan suara), Lari-Lompat, Tarik Tambang, Tangkap Jawaban, Rebut Wilayah, Ludo Edukasi.
- **Main Bareng Kelas** dengan kode ruang: **Monster Co-op** (peran & jurus di HP, pertarungan di layar kelas, Goblin →
  Orc → Golem raksasa dengan darah sesuai jumlah siswa) dan **Balap Kelas** (setiap siswa menyetir dari HP, layar kelas
  menampilkan seluruh balapan).
- **Halaman masuk** kini menjelaskan bila server di domain hosting belum tersambung ke database (env Turso Production).

### Teks Bacaan, Data Ganda, Whiteboard per Pertemuan & istilah Tutor/Mentee (uji: `docs/UJI-FITUR-RONDE-16.md`)
- **Teks bacaan** dipakai bersama beberapa soal; saat ujian teks menempel di samping soalnya. Dapat dibuat di editor
  soal, soal massal (`TEKS: Judul` … `---`), Excel (kolom "Judul Teks" & "Teks Bacaan"), dan impor PDF/Word.
- **Cek Data Ganda** (menu Pengguna) dan peringatan langsung saat menambah akun, kelas, atau soal yang sudah ada.
- **Whiteboard per materi/pertemuan**: daftar papan berjudul (materi, pertemuan, pembuat), layar penuh sungguhan,
  impor PDF/gambar sebagai halaman (berkas ≤ 900 KB per halaman, 8 MB per kelas).
- Tutor dapat mengampu **beberapa subtest**; daftar **mentee belum punya kelas** dan **tutor belum mengajar**.
- Istilah antarmuka: **Guru → Tutor**, **Siswa/Murid → Mentee** (nilai peran di data tetap `guru`/`siswa`).

### Jadwal 90 Menit, Rencana Materi, Presensi per Sesi & Tutor Course (uji: `docs/UJI-FITUR-RONDE-17.md`)
- **Simpan otomatis tanpa notifikasi**: lencana menampilkan waktu simpan ("Menyimpan 0.8 detik"); perubahan dari
  perangkat lain dimuat diam-diam.
- **Jadwal Kelas**: setiap pertemuan 90 menit, boleh diajar beberapa tutor, pindah otomatis ke **Selesai**
  (batalkan/pulihkan, hapus/urungkan); War Jadwal tampilan tabel atau per hari; tab **Rencana Materi** per minggu.
- **Presensi per sesi**: baris kosong sampai ditandai, dapat dikosongkan, hanya tutor sesi itu (atau admin) yang dapat
  mengubah — dijaga juga di server.
- **Whiteboard**: blok & kelompok objek, gambar dapat diseret, latar penuh tanpa kotak putih, halaman PDF ukuran asli.
- **Tutor Course Mandiri**: menyusun isi course dan menilai esai peserta.
- Mentee otomatis masuk kelas subtest dari kelas utamanya.

### CBT Tryout, Status Pendidikan, Kritik & Saran Privat (uji: `docs/UJI-FITUR-RONDE-18.md`)
- **CBT Tryout** (halaman CBT admin): tryout untuk semua mentee, tidak terikat kelas. Admin mengisi nama, deskripsi,
  jadwal, serta subtest beserta target soal & durasi; tryout tersimpan sebagai **draf**. Tutor melihat draf di halaman
  CBT-nya dan **menyetor soal** sesuai subtest yang diampu, lewat pemilih soal halaman penuh atau membuat soal baru
  (editor, buat massal, Excel/CSV, PDF/Word/teks dibantu AI). Admin menerima/menolak setoran, dapat menambah soal sendiri,
  lalu **menerbitkan** sekarang atau pada waktu tertentu. Draf tidak pernah sampai ke perangkat mentee (dijaga server).
- **Pemilih soal halaman penuh** (`js/qpicker.js`): kategori subtest, kelompok Materi › Sub Materi, pencarian di satu
  atau semua subtest, centang semua per kelompok/kategori/seluruh soal, tinjau & batalkan pilihan. Dipakai juga oleh
  **Game Battle → Ambil dari Bank Soal**.
- **Status pendidikan mentee** (Kelas 12, Gap year, Gap year sambil bekerja, Semi gap year) dan **batas ketidakhadiran**
  per status (Pengaturan → Kebijakan Kehadiran). Pelanggaran terdeteksi otomatis (Presensi → Batas & Sanksi, AI Analytics,
  halaman kehadiran) dan dapat ditagih sebagai **denda** di Keuangan. Gap year sambil bekerja tanpa batas & sanksi.
- **Kritik & saran** ke admin (hanya admin), ke tutor tertentu dari daftar akun (hanya tutor itu), atau umum; anonim
  benar-benar menyembunyikan pengirim; penerima dapat membalas.
- **AI Analytics**: peringatan dari jumlah Alfa (3× = Warning), tab **Mentee Tidak Hadir** dan **Jadwal Tutor**.
- **Layar penuh** saat bermain game (Game Battle, Main Bareng mentee, Games Area) dan perbaikan skor game.

### Riwayat Soal, Kategori Latihan, Mode Adaptif & Kosakata (uji: `docs/UJI-FITUR-RONDE-19.md`)
- **Pemakaian soal**: di wizard CBT, Bank Soal, pemilih soal halaman penuh, dan studio Tryout setiap soal diberi
  keterangan *Belum dipakai* atau *N× dipakai · N tryout* (judul ujian di tooltip). Soal yang belum pernah dipakai
  diurutkan paling atas, tersedia filter **Pemakaian**, dan "acak soal" mendahulukan soal yang belum dipakai.
- **Riwayat jawaban mentee** (`lms_q_history`) dipakai bersama Game Battle dan Arena Belajar. Soal yang sudah dijawab
  benar tidak ditampilkan lagi, soal yang salah muncul lagi, dan bila semua soal dalam satu kategori sudah dikuasai,
  kategori itu diulang dari awal (putaran baru). Panel kategori menampilkan jumlah soal baru, perlu diulang, dan dikuasai.
- **Kategori latihan** (`js/qscope.js`) di Game Battle (Main, Battle, lawan bot) dan Arena → Latihan Soal: semua
  subtest, satu atau beberapa subtest, atau per materi dan sub bab.
- **Mode Adaptif** (Arena): 10 soal dibagi 6/3/1 ke tiga subtest fokus, dihitung dari 10 tryout/ujian terakhir
  (hasil terbaru berbobot lebih besar). Subtest yang belum pernah diukur ikut diprioritaskan, dan materi dengan nilai di bawah 70% didahulukan.
- **Kata Baku** (512 kata bawaan, rujukan KBBI Daring & EYD V): pilih bentuk baku dari 2 pilihan, lihat contoh kalimat dan kaidahnya, lalu nilai
  diri: **Lupa** (ulang besok), **Ragu** (ulang 2 hari lagi), **Ingat** (tidak diulang sampai semua kata selesai, lalu
  putaran baru). Tombol Ingat dikunci bila pilihan salah.
- **Vocab Inggris** (525 kata dari Academic Word List & Oxford 3000/5000): flashcard yang dibalik atau mode tebak arti (4 pilihan), pelafalan
  (speech synthesis), definisi, contoh kalimat dan terjemahannya, sinonim. Sistem Lupa/Ragu/Ingat sama dengan Kata Baku.
- Dek kosakata memiliki aktivitas 14 hari, penguasaan per kategori, pintasan keyboard,
  dan tercatat di streak. Soalnya dikelola admin & tutor di Streak → Soal Kosakata (lihat ronde 20);
  jumlah kartu per sesi diatur admin.
- **Layar pemuatan baru** saat masuk (`js/boot-splash.js`): sapaan sesuai waktu, kalimat penyemangat per peran,
  tahapan pemuatan, jumlah data, dan tombol coba lagi bila server tidak terjangkau.

### Rencana Materi, Kelas Terlaksana, Subtest Tambahan, Soal Kosakata & Panduan (uji: `docs/UJI-FITUR-RONDE-20.md`)
- **Rencana Materi** (menu admin & tutor, `js/syllabus.js`): tabel per subtest yang disunting langsung — minggu, materi,
  sub materi, tutor, berlaku untuk semua kelas atau satu kelas, catatan, dan status pelaksanaan per kelas. Perubahan
  disimpan sekaligus (Ctrl+S), bisa diisi dari Materi & Sub Materi, diimpor/diekspor Excel. Daftarnya menjadi pilihan
  materi di Jadwal Kelas, Materi, Modul, Tugas, Rekaman, Whiteboard, dan tab Rencana Materi di ruang kelas.
- **Catat kelas terlaksana** (khusus admin): pertemuan yang berlangsung tetapi belum masuk jadwal dicatat pada tanggal
  lampau, lalu presensinya langsung diisi. Tutor tidak dapat membuat pertemuan di tanggal lampau (dijaga server).
- **Kelola Subtest** (Bank Soal): subtest baru atau varian subtest bawaan, mis. LBI Saintek & LBI Soshum. Di CBT Tryout,
  varian dapat dijadikan pilihan; mentee memilih satu jenis sebelum mulai dan hanya jenis itu yang dinilai.
- **Soal Kosakata** (Streak admin & tutor): tambah/sunting Kata Baku & Vocab Inggris (termasuk kosakata bawaan),
  impor massal dari Excel/CSV, JSON cadangan, PDF, Word, teks (+ dirapikan AI), dan ekspor Excel/CSV/JSON.
- **Panduan interaktif** (`js/tour.js`): tur beranimasi saat pengguna pertama kali membuka dashboard, halaman, atau
  fitur; tombol **?** di topbar untuk mengulang panduan dan mengatur panduan otomatis.

### Urutan Konten, Akun Massal, Password, Ulasan Anonim & Susulan (uji: `docs/UJI-FITUR-RONDE-21.md`)
- **Waktu pertemuan konten**: Materi, Modul, dan Rekaman memakai tanggal + jam pertemuan (bisa diambil dari jadwal kelas).
  Urutan kelas bawaan = paling awal di atas, dengan tombol naik/turun untuk admin & tutor kelas.
- **Mentee dikeluarkan** otomatis lepas dari semua kelas utama, kelas subtest, grup, dan orang tua; dapat dipulihkan.
- **AI Analytics → Tutor & Pertemuan**: dihitung dari tutor yang tercantum di pertemuan, termasuk jadwal buatan admin.
- **Akun massal** (`js/accounts.js`): tempel/unggah daftar → username `kata pertama + 4 digit awal HP`, password
  `kata terakhir + 4 digit akhir HP`; hasil dapat diunduh atau dikirim lewat WhatsApp.
- **Lihat password** (admin, konfirmasi password admin): brankas `auth_vault` AES-256-GCM; atur env `PASSWORD_VAULT_KEY`.
- **Ulasan sesi anonim** (`js/reviews.js`): bintang & kritik mentee per pertemuan; tutor & admin tidak menerima pengirimnya.
- **Susulan & tambah waktu CBT** (`js/cbt-catchup.js`): deteksi belum mengerjakan/belum terkirim, jadwal susulan,
  tambahan menit, kirim jawaban tersimpan, tautan Remedial.
- **Ubah kelas subtest** pertemuan yang sudah selesai beserta presensinya.

### Jeda & Reset Gamifikasi, Teks Bacaan, Indeks Rekap & 2 Game Literasi (uji: `docs/UJI-FITUR-RONDE-22.md`)
- **Kendali program** (Streak & Gamifikasi admin): **Jeda**, **Jadwalkan**, dan **Luncurkan** Streak, Arena Belajar &
  Game Battle sekaligus. Saat tidak berjalan, mentee & orang tua melihat layar "sedang disiapkan" (hitung mundur bila
  terjadwal) dan server menolak aktivitas baru; materi, tugas, CBT, dan jadwal tetap berjalan.
- **Reset progres** (password admin, aksi server `gami_reset`, satu transaksi): streak/XP, riwayat Arena & kosakata,
  skor & battle. Aktivitas sebelum reset (termasuk tugas/CBT/kehadiran) tidak lagi menyalakan streak.
- **Perbaikan streak**: hari dihitung ulang dari waktu catatan, freeze hanya dipakai bila seluruh celah tertutup,
  pemeriksaan catatan tidak lagi memutus streak multi-perangkat, server memvalidasi jenis, waktu, hari, dan XP catatan.
- **Tantangan harian**: "membaca materi" & "mini quiz" dihapus; Tryout/Tugas tampil bila ada yang aktif, "Mengikuti
  kelas" hanya pada hari ada jadwal. Daftar kosakata tidak lagi tampil di dashboard mentee.
- **Teks Bacaan** (Bank Soal, `js/passage-studio.js`): tulis teks dulu, lalu soal-soalnya di bawah teks (mis. soal 1–3).
  Teks yang dipilih admin menjadi **Reading Text** streak.
- **Rekap 5 Mentee Terbaik**: indeks 40% kehadiran + 30% tugas & CBT + 30% streak & game battle.
- **Pena Merah** & **READ//MISSION** (`js/games-literasi.js`, konten di Kelola Game Battle → Konten Literasi,
  `js/literasi-studio.js`, paket contoh `js/literasi-pack.js`).

### Tantangan EYD, Pusat Soal, Bank Salah & Mode Aman (uji: `docs/UJI-FITUR-RONDE-23.md`)
- **Tantangan EYD V** (`js/eyd.js`, tab Arena "✍️ EYD", jenis streak `eyd`): 4 materi & 35 sub materi (huruf, penulisan
  kata, tanda baca, unsur serapan) dipasang sebagai Materi & Sub Materi, paket awal 162 soal (`js/eyd-pack.js`,
  dimuat saat dipasang). Sesi 10 soal mendahulukan sub materi yang sering salah; peta penguasaan per sub materi.
  Admin menambah soal dari Pusat Soal, buat massal, Excel, atau Word/PDF.
- **Pusat Soal** (`js/question-hub.js`, admin & tutor): semua soal LMS dalam satu daftar dengan keterangan pemakaian,
  deteksi ganda & kualitas, salin massal ke Bank Soal/Soal Game/verifikasi login, ekspor, hapus; pemilih soal
  yang dipakai Game Battle dan EYD. Soal Game: pilih & hapus massal, tombol "+ Tambah soal".
- **Bank Salah** (`js/wrong-bank.js`, mentee): soal yang pernah salah dari Arena, Game Battle, CBT, tugas, kuis grup,
  dan Course; hilang otomatis setelah masa simpan yang diatur admin; coba lagi & latih ulang.
- **Mode Aman** (`js/exam-guard.js`): layar penuh & pencatatan pindah tab/menyalin seperti CBT untuk Game Battle,
  tantangan streak/Arena, dan tugas kelas (Keamanan & Mode Aman). CBT memakai mesin yang sama.
- **Gerbang login** mengambil soal otomatis dari Bank Soal, Soal Game, Course, dan kuis grup (`js/question-core.js`);
  kunci tidak pernah dikirim ke peramban.
- **Ayat & kata motivasi**: 500 ayat (`js/verses-data.js`) dan 503 kata motivasi (`js/motivations-data.js`) bergilir
  lalu diulang dari awal; impor massal Excel/Word/PDF + AI (`js/bulk-import.js`); riwayat 7 hari & tombol
  "Kutipan Lain" dihapus.
- **Musik**: pemutar dapat digeser, diperkecil, atau disembunyikan (musik tetap berjalan) lewat tombol ♪ di topbar.
- **Perbaikan**: chat urut pesan terbaru untuk semua peran, nama semua tutor kelas, badge tabel tidak terpotong,
  huruf pilihan A–D tidak tertutup lingkaran radio.

### Kelas Otomatis per Subtest, Kehadiran, Impor Pembahasan, Sekali Sehari & Target UTBK (uji: `docs/UJI-FITUR-RONDE-24.md`)
- **Kelas subtest otomatis**: subtest yang dipilih di data mentee menentukan kelas subtest yang diikuti (kelas untuk kelas
  utamanya, atau kelas umum bila belum ada). Pratinjau di form menampilkan kelas yang dimasuki, yang dilepas, dan
  saran kelas lain; kelas tambahan tetap dapat ditambah manual. "Kelola Mentee di Kelas" juga dapat menambah mentee
  perorangan. Kolom "Subtest" di Excel mentee & akun massal.
- **Rencana Materi** ditata ulang: daftar subtest di kiri, linimasa per minggu, panel sunting yang langsung tersimpan,
  hapus dengan Urungkan.
- **Kehadiran**: Izin, Sakit, dan Alfa dihitung bersama sebagai **Tidak hadir** di presensi, rekap, AI Analytics,
  peringatan absen, poin, dan dashboard orang tua (rinciannya tetap tampil).
- **Impor PDF/Word** (`js/doc-import.js`): pembahasan terbaca di bawah soal, sebaris dengan kunci ("Jawaban: A karena …"),
  di baris/sel yang sama dengan soal & pilihan, atau di bagian "Pembahasan" akhir dokumen per nomor; tabel soal Word;
  judul/kolom Materi & Sub Materi, atau diketik (bawaan, per soal, soal terpilih). **Validasi semua** memeriksa
  kelengkapan seluruh soal sekaligus; validasi per soal dan editor tetap ada. Berlaku untuk Bank Soal, CBT, Soal Game,
  EYD, dan Pusat Soal.
- **Pusat Soal**: "Perlu dirapikan" membuka daftar soal bermasalah beserta alasannya (mis. "Kunci: kunci tidak menunjuk
  pilihan yang ada"), saringan per masalah, dan "Atur materi" massal. Soal ganda memakai mesin yang sama dengan Cek Data
  Ganda; kelompok lintas sumber (Soal Game, Soal Login, kuis) dijelaskan dan "Bukan ganda" berlaku di kedua halaman.
- **Sekali sehari** untuk Tantangan harian, Latihan soal/Mode Adaptif, Reading Text, dan Tantangan EYD (ditegakkan
  server); set soal hari itu tetap; besok lanjut dengan soal berikutnya. Akhir sesi Arena, EYD, dan Game Battle
  menampilkan jawaban benar & salah beserta pembahasan (`js/session-review.js`).
- **Target skor UTBK** (`js/utbk-target.js`): target rata-rata & per subtest (200–1000) diisi mentee atau admin, dipakai
  di dashboard mentee & orang tua, rekap, AI Analytics, Mode Adaptif, dan Kalkulator UTBK.

### Riwayat Aktivitas Otomatis, Literasi Ilmu Pengetahuan, Tidak Hadir, Status Pendidikan, Data PTN & Keyboard Ponsel (uji: `docs/UJI-FITUR-RONDE-25.md`)
- **Riwayat Aktivitas lengkap**: setiap perubahan data oleh admin, tutor, mentee, dan orang tua dicatat otomatis oleh
  server di transaksi sinkronisasi (`api/_lib/audit.js`, bahasa catatan di `js/audit-catalog.js`, mode lokal
  `js/audit.js`), termasuk masuk, keluar, dan gagal masuk. Perubahan sejenis dalam 10 menit digabung; saringan, CSV,
  dan masa simpan 90–730 hari di Notifikasi & Aktivitas → Riwayat Aktivitas.
- **Literasi Ilmu Pengetahuan** menggantikan Literasi dalam Bahasa Indonesia: bagian **Saintek** dan **Soshum** wajib
  dikerjakan semua mentee, nilai tampil per bagian. Fitur memilih salah satu varian dihapus. Hasil ujian, CBT, tryout,
  dan latihan menampilkan rata-rata semua subtest dan nilai per subtest.
- **Presensi → Tidak Hadir**: nama mentee izin/sakit/alfa per sesi kelas; ringkasannya langsung tampil setelah Selesai.
- **Status pendidikan** berupa pilihan: Kelas 10, Kelas 11, Kelas 12, Gap Year + Kerja, Gap Year (tidak kerja),
  Semi Gap Year; batas ketidakhadiran tiap status diatur di Batas & Sanksi.
- **Data PTN Indonesia** (`js/ptn-data.js`, 149 kampus negeri) dapat dipasang di Data PTN; pemilih kampus tujuan
  (`js/ptn-picker.js`) di profil mentee, form mentee, pendaftaran, dan target UTBK.
- **Keyboard ponsel**: dialog & ruang kerja ditempatkan di atas keyboard dan kursor ketik selalu terlihat
  (`js/responsive.js`); kolom esai tumbuh mengikuti isi.

### Fitur Seru, Tenggat & Susulan Tugas, Ujian Satu Soal, Tanda Soal & Persetujuan Hapus (uji: `docs/UJI-FITUR-RONDE-26.md`)
- **Fitur Seru** di Main Bareng (guncang, kabut, bekukan, penghapus, serangan ganda, perisai, semangat): tutor/admin
  menyalakan per ruang; syarat (min. 2 pemain, energi, jeda) & teks aturan diatur admin; ditegakkan server.
- **Tugas** punya batas tanggal & jam; setelah lewat terkunci, susulan dibuka per mentee; **Rekap & susulan** per tugas
  (belum mengumpulkan, nilai, ingatkan, salin, CSV). Layar menulis baru dengan bilah alat ringkas.
- **Latihan**: bolak-balik antar soal, soal terlewat tetap bisa dijawab, sesi bisa dilanjutkan.
- **Ragu-ragu • Kurang paham • Laporkan soal** di semua layar soal, termasuk kartu kosakata; laporan masuk Pusat Soal → Dari Mentee.
- **Ujian/tryout**: satu soal per layar dengan daftar soal di samping.
- **Tanpa refresh otomatis**: halaman tidak digambar ulang sendiri; muncul penanda "Ada data baru".
- **Persetujuan Hapus**: tutor mengajukan penghapusan soal, tugas, ujian, dan kelas; admin yang memutuskan.

### Tema Hari Besar Nasional (detail: `docs/TEMA-HARI-BESAR.md`)
- Menu admin **Operasional → Tema Hari Besar**: 13 tema yang diaktifkan manual. Tersedia Tahun Baru, Imlek, Nyepi,
  Idulfitri, Hardiknas, Kenaikan Yesus Kristus, Waisak, Iduladha, Hari Lahir Pancasila, Hari Anak Nasional,
  17 Agustus, Hari Guru Nasional, dan Natal.
- Setiap tema punya warna, ilustrasi, untaian, pola, partikel animasi, dan ucapan yang mencerminkan hari besarnya.
  Teks ucapan menyesuaikan tahun (HUT RI ke-…, tahun Saka, Hijriah, Kongzili, BE).
- Berlaku untuk semua peran dan perangkat, termasuk halaman masuk. Mendukung mode terang/gelap dan tampil tanpa kedipan.
  Tersedia pratinjau lokal, ucapan kustom per tema, dan sakelar animasi/ucapan. Animasi mati saat ujian dan bila perangkat meminta "kurangi gerakan".

### Desain v4 — Modern Gen Z EdTech (detail: `docs/DESIGN-SYSTEM.md`)
- Design system tunggal di `css/design-system.css`: token warna, tipografi (Plus Jakarta Sans), spasi, radius, bayangan, kontrol.
- Sidebar berkelompok per kategori + mode ringkas, navigasi bawah di ponsel, aksi cepat di Overview tiap peran.
- Tombol, input, checkbox/radio, tabel, badge, tabs, modal, toast, dan empty state seragam di keempat panel.
- Responsif 320 px – 1920 px+, fokus keyboard jelas, skip link, dan dukungan *reduced motion*.

## Arsitektur Data (semua tersinkronisasi)

Semua entitas direlasikan via ID, jadi update/hapus satu entitas otomatis konsisten di seluruh panel:

```
users ─── guru ───▶ courses ───▶ materials
  │        │          │   ├───▶ modules (berisi sections[])
  │        │          │   ├───▶ recordings (video URL)
  │        │          │   ├───▶ assignments ───▶ submissions ◀── siswa
  │        │          │   ├───▶ cbts ───▶ cbtAttempts ◀── siswa
  │        │          │   │       ├─ questionIds[] ──▶ questions (bank soal)
  │        │          │   │       └─ (tryout) cbt_contribs ◀── setoran soal tutor (pending/accepted/rejected)
  │        │          │   ├───▶ enrollments ◀── siswa
  │        │          │   ├───▶ attendance ◀── siswa & guru
  │        │          │   ├───▶ whiteboards (objek vektor v2 per kelas) + whiteboard_boards (versi & papan tersimpan)
  │        │          │   └───▶ payments ◀── siswa
  │        └─▶ salaries (gaji guru)
  │        └─▶ attendance (kehadiran guru)
  │        └─▶ questions (bank soal author)
  └── siswa ───▶ payments, enrollments, submissions, cbtAttempts, attendance
  └── orangtua ──childIds[]──▶ siswa (pemantauan hanya-baca)
admin ── kelola semua + expenses (pengeluaran operasional)
notifications ──userId──▶ users (dikirim otomatis oleh aksi lintas peran)
birthday_wishes ──recipientId/authorId──▶ users   birthday_rewards (buku besar poin, 1×/tahun)
activity_log (audit ringan: akun, pengaturan, moderasi)   schema_version (migrasi aman bertahap)
q_history ──userId──▶ siswa (riwayat jawaban Bank Soal & soal game)   vocab_progress ──userId──▶ siswa   vocab_items (kosakata tambahan & suntingan bawaan)
subtests (subtest tambahan/varian)   material_plans ──subtest/courseId──▶ rencana materi per minggu
```

Contoh sinkronisasi otomatis:
- Guru tambah **bank soal** → muncul di **CBT** guru → siswa terdaftar langsung bisa **mengerjakan** → hasil langsung tampil di **CBT results** guru & **Rekapan** admin.
- Guru isi **absensi siswa** → langsung tampil di **Absensi Saya** siswa dan **Absensi admin** + **Rekapan**.
- Admin tambah **pembayaran** siswa → tampil di **Pembayaran** siswa dan **Overview/Keuangan** admin.
- Guru set **tarif gaji** → admin **Catat Gaji** otomatis terisi sesuai tarif.
- Guru/Admin **menilai tugas** → notifikasi otomatis ke **siswa** dan **semua orang tuanya**; nilai langsung muncul di panel siswa dan **Nilai & Ujian** orang tua.
- Guru/Admin menyimpan presensi **Alfa** → notifikasi ke siswa & orang tua, langsung terlihat di **Kehadiran** orang tua dan rekap admin.
- Siswa **mengumpulkan tugas** → notifikasi ke guru pengajar dan orang tua.
- Siswa **bergabung kelas** (dengan password bila terkunci) → notifikasi ke guru & orang tua, enrollment langsung terhitung di semua rekap.
- Admin **menghubungkan orang tua** ke siswa → siswa mendapat notifikasi, dan orang tua langsung dapat memantau seluruh data anak.
- Password kelas diubah Admin **atau** guru pengajar → langsung berlaku pada gerbang **Jelajah Kelas** siswa.
- Hapus **kelas** → semua materi, modul, rekaman, tugas, submission, CBT, attempt, enrollment, attendance, dan payment terkait ikut terhapus (cascade).
- Hapus **siswa** → tautan ke akun orang tua, notifikasi, dan pesan chat terkait ikut dibersihkan.

## Import / Export Excel

Tersedia pada **Kelola Guru**, **Kelola Siswa**, **Kelola Orang Tua**, dan **Semua Kelas**.
Tekan *Export Excel* untuk mengunduh template berisi kolom lengkap (termasuk data yang sudah ada), lalu gunakan file tersebut sebagai acuan import.

| Data | Kolom |
|------|-------|
| Guru | Nama, Username, **Password**, Email, WhatsApp, Subtest, Tarif Gaji, Tanggal Lahir, Status |
| Siswa | Nama, Username, **Password**, Email, Telepon, Kelas, Universitas Tujuan, Jurusan Tujuan, Status Pendidikan, Tanggal Lahir, Agama, Status |
| Orang Tua | Nama, Username, **Password**, Email, Telepon, Hubungan, **Username Anak** (pisahkan koma), Status |
| Kelas | Judul Kelas, Subtest, Kelas Utama, Username Guru (boleh beberapa), Hari, Jam Mulai, Jam Selesai, Tanggal Mulai, Jumlah Pertemuan, Tautan Kelas, Kategori, Deskripsi, Biaya, Password |
| Bank Soal | Subtest, Format, Tingkat, Pertanyaan, A, B, C, D, E, Kunci, Pembahasan |

- Kolom **Password** dipakai langsung sebagai password akun baru. Bila dikosongkan, akun memakai `password123` — minta pemilik akun segera menggantinya.
- Di mode server, file **Export** tidak berisi password (kolomnya kosong) karena password disimpan sebagai hash di server.
- Baris dengan username/judul yang sudah ada otomatis dilewati agar tidak duplikat.
- Pada import orang tua, kolom *Username Anak* langsung menghubungkan akun wali ke siswa dan mengirim notifikasi ke siswa tersebut.

## Cara Menjalankan

### Produksi (Vercel + Turso)
1. Hubungkan repositori ke project Vercel (tanpa build command; output = root).
2. Vercel → **Storage/Integrations → Turso → Connect Project** ke project ini. Vercel akan membuat
   env `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN`. **Redeploy** setelah menghubungkan.
3. Buka `https://<domain>/api/rubela?action=health` → harus `"configured": true, "ready": true`.
4. **Wajib bila repositori publik:** isi env `ADMIN_PASSWORD` di Vercel (password bawaan di bawah terlihat publik)
   atau ganti password admin lewat menu profil setelah login pertama.
5. Masuk sebagai **admin** dengan password bawaan **`rubela2026`** (ditetapkan di `api/_lib/store.js`,
   konstanta `ADMIN_PASSWORD`). Server otomatis menyesuaikan hash-nya saat deploy — jika database sudah
   dibuat sebelumnya dengan password lain, cukup **Redeploy** sekali, lalu login kembali dengan
   `rubela2026`. Untuk mengganti password, ubah `ADMIN_PASSWORD` lalu redeploy, atau ganti dari menu
   **Admin & Staff** (lihat `docs/BACKEND-SYNC.md`).

Tabel database dibuat otomatis pada permintaan pertama. Database baru hanya berisi akun admin dan
data dasar (pengaturan, bank soal verifikasi login, kata motivasi, ayat, reading text, course contoh).
Sinyal realtime memakai Supabase Realtime (publishable key di `js/sync-config.js`); tanpa sinyal itu
aplikasi tetap tersinkron lewat pembaruan berkala.

### Pengembangan lokal
```bash
git clone https://github.com/<owner>/LMS-RUBELA.git
cd LMS-RUBELA

# Mode server dengan database tiruan (Node.js >= 22.5, tanpa npm install):
node scripts/dev-server.js            # http://localhost:8777
DB_FILE=.dev/rubela.db node scripts/dev-server.js   # data disimpan ke file

# Mode lokal (tanpa backend, data contoh di browser):
node scripts/dev-server.js --local    # atau: python3 -m http.server 8080
```
Data dasar server dibangun dari `js/data.js` dengan `node scripts/build-seed.js` (menghasilkan
`api/_lib/seed-base.json`).

Uji API end-to-end (database tiruan, tanpa dependensi): `node scripts/test-api.js`.

## Akun Demo (khusus mode lokal)

Akun di bawah hanya ada di **mode lokal** (server belum dikonfigurasi atau `--local`). Di server
produksi akun demo **tidak dibuat**; semua akun dibuat oleh admin atau lewat registrasi siswa.

| Peran | Username | Password |
|-------|----------|----------|
| Admin | `admin`  | `admin123` |
| Guru  | `guru1`  | `guru123` (Bu Maria Simbolon — PK 11-A & PU 12-A) |
| Guru  | `guru2`  | `guru123` (Bu Irana Dewi — PK 11-B) |
| Guru  | `guru3`  | `guru123` (Pak Budi Santoso — PU 12-A) |
| Guru  | `guru4`  | `guru123` (Bu Sari Wulandari — Literasi B. Indonesia 10-A) |
| Siswa | `siswa1` … `siswa6` | `siswa123` |
| Orang Tua | `ortu1` | `ortu123` (memantau Andi Pratama) |
| Orang Tua | `ortu2` | `ortu123` (memantau Dewi & Rendy) |

Kelas **12-A • Penalaran Umum** diampu **dua tutor** (`guru3` + `guru1`) — pakai kelas ini untuk mencoba
atribusi tutor per pertemuan, presensi multi-tutor, dan pembatasan hak edit/nilai antar tutor.

Login sebagai `siswa1` sudah otomatis terdaftar di 2 kelas + sudah punya data tugas, submission, CBT attempt, pembayaran, dan absensi — cocok untuk eksplorasi cepat.
Login sebagai `ortu2` untuk mencoba pemantauan **dua anak** sekaligus lewat pemilih anak.

### Password Kelas Demo

| Kelas | Password |
|-------|----------|
| Kelas 11-A • Pengetahuan Kuantitatif (PK) | `pk2026` |
| Kelas lainnya | *(kosong — kelas terbuka)* |

Ubah kapan saja lewat Admin → Semua Kelas → **Atur**, atau Guru → Kelas Saya → tombol 🔒.

## Struktur Proyek

```
LMS-RUBELA/
├── index.html           # Halaman login + registrasi + berita terbaru
├── berita.html          # Halaman berita publik (daftar & artikel, tanpa login)
├── dashboard.html       # Shell dashboard
├── api/
│   ├── rubela.js        # Satu-satunya Vercel Function: login, kuis, registrasi, sync, berkas, proxy AI
│   └── _lib/            # Klien Turso (HTTP, tanpa dependensi), skema, aturan akses, hash password
├── scripts/             # dev-server.js, mock-turso.js (database tiruan), build-seed.js
├── docs/BACKEND-SYNC.md # Arsitektur server & sinkronisasi
├── css/
│   ├── style.css        # Styling lengkap (auth, dashboard, CBT, editor, keuangan, modul, presensi)
│   ├── responsive.css   # Penyesuaian layout tablet/ponsel + area scroll (chat, sidebar, tabel)
│   ├── design-system.css # Token & komponen inti
│   ├── news.css         # Berita: kartu, artikel, pengelola admin
│   ├── tools.css        # Kalkulator UTBK, Kalender Seleksi, Data PTN
│   ├── groups.css       # Grup Belajar
│   ├── study-room.css   # Ruang Belajar
│   ├── doc-import.css   # Impor PDF/Word
│   ├── tryout.css       # CBT Tryout & pemilih soal halaman penuh
│   ├── practice.css     # Arena: kategori latihan, Mode Adaptif, Kata Baku & Vocab Inggris, Soal Kosakata
│   ├── syllabus.css     # Rencana Materi, pemilih materi, catat kelas terlaksana
│   ├── tour.css         # Panduan interaktif
│   ├── games.css        # Game Battle (10 game dasar, battle)
│   └── games-arcade.css # 8 game arkade, balapan, jawab suara, Main Bareng Kelas
└── js/
    ├── sync-config.js   # Konfigurasi publik: alamat API & Supabase Realtime (publishable key)
    ├── sync-catalog.js  # Daftar data yang disinkronkan (dipakai browser & server)
    ├── sync.js          # Mesin sinkronisasi: cache IndexedDB, kirim/tarik per record, realtime, mode lokal
    ├── audit-catalog.js # Bahasa & aturan Riwayat Aktivitas otomatis (dipakai browser & server)
    ├── audit.js         # Riwayat Aktivitas otomatis untuk mode lokal (mode server: api/_lib/audit.js)
    ├── delete-requests.js # Persetujuan hapus: tutor mengajukan, admin memutuskan
    ├── qflags.js        # Ragu-ragu • Kurang paham • Laporkan soal di semua layar soal
    ├── question-feedback.js # Pusat Soal → Dari Mentee (laporan & soal membingungkan)
    ├── assignment-recap.js # Rekap per tugas, susulan, pengingat, ekspor
    ├── fun-powers.js    # Katalog & syarat fitur seru (dipakai browser & server)
    ├── game-powers.js   # Fitur seru di layar Main Bareng
    ├── data.js          # Data store (API localStorage) + seed mode lokal + helper atribusi tutor, pertemuan, denda/branding
    ├── auth.js          # Session + login (4 peran) + register
    ├── presence.js      # Heartbeat/status online, scope tutor, BroadcastChannel/storage
    ├── login.js         # Controller halaman login
    ├── loginquiz.js     # Kuis penyemangat sebelum masuk dashboard
    ├── ui.js            # Helper format (Rp, tanggal, durasi), modal, toast, progress, meter, greeting
    ├── effects.js       # Layer animasi: ripple, reveal, count-up, transisi halaman, tema gelap/terang
    ├── responsive.js    # Pembungkus tabel, penyesuaian layar kecil, dialog & kursor di atas keyboard ponsel
    ├── branding.js      # Logo & nama lembaga (login, topbar, judul halaman, favicon)
    ├── ai.js            # Integrasi AI multi-penyedia & Agent API: pemanggilan, cadangan otomatis,
    │                    #   penanganan galat, render markdown aman, status "belum dikonfigurasi"
    ├── ai-providers.js  # Daftar penyedia AI + terjemahan format Gemini ↔ OpenAI (browser & server)
    ├── richtext.js      # Sanitasi & ringkasan teks kaya (plain text, potong aman)
    ├── editor.js        # Mesin editor bersama: toolbar, tabel, LaTeX, palet simbol, media
    ├── qeditor.js       # Editor khusus form soal (mendelegasikan ke editor.js)
    ├── content.js       # Workspace halaman penuh: Materi, Modul, Rekaman, Tugas
    ├── bank.js          # Bank Soal massal + impor/ekspor Excel & CSV + template
    ├── jadwal.js        # Jadwal kelas, War Jadwal, rencana pertemuan & tutor per pertemuan
    ├── rekap.js         # Rekapan aktivitas per kelas, tutor, dan siswa
    ├── shared.js        # Modul bersama: video embed, kalender, chat, pengumuman, password kelas,
    │                    #   lembar presensi (pill), papan peringkat, lencana
    ├── cbt.js           # Workspace CBT: daftar ujian, wizard 6 langkah, bank soal per subtest,
    │                    #   pemantauan langsung, hasil & analisis per subtest
    ├── tryout.js        # CBT Tryout: draf admin, setoran soal tutor, tinjauan, terbit terjadwal, kartu mentee
    ├── qpicker.js       # Pemilih soal Bank Soal halaman penuh (tryout & Game Battle)
    ├── exam.js          # Runner ujian peserta: autosave jawaban/deadline, keamanan, hasil
    ├── exam-guard.js    # Mode aman bersama: layar penuh, pindah tab, salin, kunci layar (CBT, game, Arena, tugas)
    ├── question-core.js # Aturan soal bersama browser & server (sumber gerbang login, deteksi ganda)
    ├── question-hub.js  # Pusat Soal + pemilih soal lintas sumber
    ├── wrong-bank.js    # Bank Salah mentee
    ├── session-review.js # Ringkasan jawaban benar/salah + pembahasan di akhir sesi (Arena, EYD, Game)
    ├── utbk-target.js   # Kartu & form target skor UTBK (mentee, admin, orang tua)
    ├── scoring.js       # Raw 1/0, kesulitan empiris, bobot cohort, Rasch-like 200–800
    ├── autograder.js    # Saran nilai esai AI, batch apply, confidence & audit trail
    ├── whiteboard.js    # Whiteboard pro: 10 alat, objek, zoom/pan, versi, ekspor, sinkron & role guards
    ├── data-search.js   # Pencarian/filter/sort/pagination bersama untuk semua daftar
    ├── attendance-insights.js # Ring, grafik, rekap & riwayat persentase kehadiran
    ├── birthday.js      # Banner ulang tahun, Birthday Wall, hadiah, moderasi
    ├── idb.js           # Penyimpanan berkas besar (IndexedDB): audio musik & lampiran terenkripsi
    ├── visibility.js    # Kontrol Aktifkan / Matikan / Aktifkan ulang + rilis angkatan
    ├── content-center.js # Pusat Konten: rilis bertahap, transfer, ganti pembuat
    ├── ai-context.js    # Konteks data LMS untuk AI + penyamaran nama mentee
    ├── ai-chat.js       # Komponen chat AI (Asisten AI, AI Guru, pembahasan CBT) + riwayat 7 hari
    ├── streak.js        # Streak API, Kampus Danau, statistik, leaderboard, pengaturan admin
    ├── arena.js         # Arena Belajar: tantangan, latihan, Mode Adaptif, Reading Text, EYD, games
    ├── eyd.js           # Tantangan EYD V: kerangka materi, sesi, peta penguasaan, kartu admin
    ├── eyd-pack.js      # Paket awal 162 soal EYD V (dimuat saat admin memasang)
    ├── qscope.js        # Kategori latihan bersama (subtest / beberapa subtest / materi) + status riwayat soal
    ├── vocab.js         # Kata Baku & Vocab Inggris: sesi Lupa/Ragu/Ingat, daftar kata, pengelola admin
    ├── vocab-data.js    # Kosakata bawaan (dimuat saat dibutuhkan)
    ├── vocab-admin.js   # Soal Kosakata streak: kelola, impor massal, ekspor (admin & tutor)
    ├── syllabus.js      # Rencana Materi per subtest + pemilih materi + tab ruang kelas
    ├── subtests.js      # Kelola Subtest (subtest tambahan & varian, mis. LBI Saintek/Soshum)
    ├── tour.js          # Panduan interaktif per halaman & fitur
    ├── accounts.js      # Akun massal (pengurai pintar + AI) & Lihat Password
    ├── reviews.js       # Ulasan sesi anonim (mentee) & rangkuman staf
    ├── cbt-catchup.js   # Susulan, tambah waktu, kirim jawaban tersimpan
    ├── boot-splash.js   # Layar pemuatan saat masuk & sinkron awal
    ├── verses.js        # Ayat Harian sesuai agama (bergilir, impor massal)
    ├── verses-data.js   # 500 ayat bawaan (6 agama)
    ├── motivations-data.js # 503 kata motivasi bawaan (mentee, tutor, orang tua)
    ├── bulk-import.js   # Impor massal umum: Excel/CSV/Word/PDF/teks + rapikan dengan AI
    ├── course-hub.js    # Course mandiri (admin, tanpa tutor) + pemutar pelajaran
    ├── hub-pay.js       # Course berbayar: checkout manual (rekening/QRIS + bukti), verifikasi admin
    ├── mathpad.js       # Editor rumus LaTeX (toolbar, autocomplete, template, riwayat, MathLive opsional)
    ├── yt-player.js     # Pemutar YouTube lazy (nocookie), mode pembahasan terkunci 1x & cegah loncat maju
    ├── topics.js        # Materi & Sub Materi per subtest (pengelola, pemilih, filter, penguasaan)
    ├── remedial.js      # Remedial ujian: pengaturan, peserta, jadwal, nilai akhir
    ├── office.js        # Pembaca .docx → HTML dan .xlsx → baris tanpa pustaka luar
    ├── sheet.js         # Lembar Data ala Excel (rumus, tempel & impor) untuk editor
    ├── news-public.js   # Tampilan berita (halaman depan, berita.html, menu Berita)
    ├── news-admin.js    # Pengelola berita admin
    ├── ptn.js           # Data PTN, model peluang, jadwal seleksi, rencana UTBK pengguna
    ├── ptn-admin.js     # Data PTN admin + impor/ekspor + pasang data PTN Indonesia
    ├── ptn-data.js      # 149 kampus negeri Indonesia (PTN-BH, PTN, politeknik negeri, PTKIN)
    ├── ptn-picker.js    # Pemilih kampus tujuan (combobox) di profil, form mentee, pendaftaran, target UTBK
    ├── utbk-calc.js     # Kalkulator UTBK + analisis AI
    ├── admission-cal.js # Kalender Seleksi + pengingat
    ├── groups.js        # Grup Belajar
    ├── study-room.js    # Ruang Belajar (timer, Ruang Kelas, peringkat, statistik)
    ├── avatars.js       # Avatar Almamater (SVG) + pemilih
    ├── attention.js     # Ruang Perhatian admin & tutor
    ├── safe-save.js     # Jurnal jawaban per detik & antrean offline
    ├── doc-import.js    # Impor soal dari PDF/Word/teks (+ AI)
    ├── games.js         # Mesin Game Battle, 10 game dasar, battle 1 lawan 1
    ├── games-arcade.js  # 8 game arkade
    ├── games-literasi.js # Pena Merah & READ//MISSION (teks panjang)
    ├── literasi-studio.js # penyusun konten literasi (pratinjau langsung, draf AI)
    ├── literasi-pack.js # paket konten literasi contoh
    ├── passage-studio.js # Teks Bacaan: teks lalu soal-soalnya
    ├── game-art.js      # Gambar SVG game (ikon, monster, peran, mobil)
    ├── race-engine.js   # Mesin balapan: 8 sirkuit, fisika, jalan (kanvas), peta
    ├── voice-answer.js  # Jawab soal dengan suara (Web Speech API, id-ID)
    ├── game-room.js     # Main Bareng Kelas: Monster Co-op & Balap Kelas
    ├── timecapsule.js   # Mesin Waktu + enkripsi F2 & Recovery Key
    ├── music.js         # Musik latar global + pengelola admin
    ├── dashboard.js     # Router role-based + sidebar + pusat notifikasi + tema + drawer mobile
    ├── admin.js         # Panel Admin (33 menu)
    ├── guru.js          # Panel Guru (22 menu)
    ├── siswa.js         # Panel Siswa (25 menu)
    └── orangtua.js      # Panel Orang Tua (17 menu pemantauan)
```

## Tips
- Mode server: Admin → Pengaturan → **Server & Sinkronisasi** menampilkan status, tombol sinkron manual, dan
  **Bersihkan cache perangkat ini** (data server tidak terhapus). Data lama yang pernah dibuat di browser
  sebelum server aktif dicadangkan otomatis dan bisa dipindahkan ke server dari kartu yang sama.
- Mode lokal: Admin → Pengaturan → Reset Semua Data mengembalikan browser itu ke data contoh.
- Embed video mendukung YouTube (watch/embed/short url) dan Vimeo.
- Sambutan siswa mengambil data dari **Universitas Impian** di Profil; bila kosong akan muncul tombol pintas untuk mengisinya.
- Agar animasi tetap ringan, semua efek berbasis CSS transform/opacity dan otomatis dimatikan bila sistem mengaktifkan *reduce motion*.
- Mode gelap/terang bisa diganti kapan saja lewat tombol di topbar (atau di halaman login).
