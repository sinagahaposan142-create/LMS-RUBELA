# Uji Fitur Ronde 23

Semua perubahan ronde 23 digabung ke commit ronde 15–22 di cabang `feature/lms-website`
(cadangan sebelum ronde ini: tag `backup-ronde22-b61bd73`). Pengujian memakai `scripts/dev-server.js`
(mode lokal dan mode server dengan Turso tiruan), `node scripts/test-api.js` (387 uji, 15 di antaranya baru),
dan Playwright pada lebar 1366 px dan 390 px.

## Hasil per poin

| # | Permintaan | Perubahan | Hasil uji |
|---|---|---|---|
| 1 | Pemutar musik dapat digeser, disembunyikan (musik tetap jalan), atau diperkecil | Tiga tampilan: **Penuh**, **Mini** (pil kecil), **Sembunyi**. Pegangan ⠿ untuk menyeret (mouse/sentuh, panah papan ketik, Home = posisi awal); posisi disimpan sebagai pecahan layar sehingga tetap di dalam layar saat ukuran berubah. Tombol ♪ di topbar membuka kendali putar/jeda/lagu berikut/bisu, pilihan tampilan, dan kembalikan posisi. | Seret memindahkan pemutar dan tersimpan setelah muat ulang; seret ke luar layar tertahan di tepi; Mini 129 px; Sembunyi: pemutar tidak tampil, audio tetap ada; kembali ke Penuh (1366 & 390) |
| 2 | Ayat sampai 500, tanpa riwayat 7 hari, diulang dari awal, impor massal Excel/Word/PDF + AI | 500 ayat bawaan (Islam 110, Kristen Protestan 100, Katolik 100, Hindu 64, Buddha 71, Konghucu 55). Satu ayat per hari per agama secara berurutan; setelah semua tampil, putaran baru dimulai ("Ayat ke-x dari n • Putaran ke-r"). Ayat bawaan dapat disunting atau dinonaktifkan. Riwayat 7 hari dihapus. **Impor massal** (`js/bulk-import.js`): Excel/CSV, Word, PDF, teks tempel, opsi "Rapikan dengan AI", pratinjau yang dapat disunting, penanda ganda & tidak lengkap, templat Excel. | 500 ayat terbaca; tempel 4 baris → 2 siap, 1 perlu dilengkapi, baris tanpa pemisah diabaikan; tersimpan 502; halaman mentee tanpa "7 hari" |
| 3 | Hapus "Kutipan Lain"; kata motivasi sampai 500, bergilir; impor massal | Tombol dan kodenya dihapus dari dashboard mentee, tutor, dan orang tua. 503 kata motivasi bawaan (mentee 223, tutor 140, orang tua 140), bergilir per hari lalu diulang. Daftar admin dengan pencarian, label bawaan & "Hari ini"; impor massal memakai modul yang sama dengan ayat. | Tidak ada tombol "Kutipan Lain"; tempel 2 kata → tersimpan |
| 4 | Soal keamanan login diambil otomatis dari semua soal di web | Admin memilih sumber (bank verifikasi, Bank Soal termasuk soal tugas/CBT/tantangan/EYD, Soal Game, kuis Course gratis, kuis grup yang sudah ditutup) dan tingkat kesulitan. Server mengambil soal acak langsung dari database; hanya Pilihan Ganda/Benar–Salah singkat tanpa gambar/tabel/teks bacaan. Pilihan diacak per tantangan; kunci tidak pernah dikirim, termasuk saat jawaban salah. Bank verifikasi hanya dikirim ke admin. | 6 uji API: soal dari Bank Soal, tanpa kunci, salah → soal baru tanpa kunci, benar → masuk, tantangan tidak dapat diulang, soal verifikasi tidak terkirim ke mentee |
| 5 | Chat ortu/mentee/tutor tidak naik ke atas di admin; cek semua peran & grup | Daftar kontak diurutkan menurut pesan terbaru setiap kali ada pesan masuk/keluar, dengan penanda belum dibaca per perangkat dan label peran. Grup Belajar sudah benar. Audit menemukan galat urutan inisialisasi halaman chat dan sudah diperbaiki. | Pesan dari orang tua, mentee, tutor masing-masing langsung di urutan teratas admin dengan angka 1; dibuka → angka hilang; tutor & orang tua sama |
| 6 | Halaman Bank Salah untuk mentee, hilang setelah waktu yang diatur admin | Menu **Bank Salah**: soal yang pernah salah dari Arena, Game Battle, CBT (setelah jendela ujian ditutup), tugas (setelah dinilai/lewat tenggat), kuis grup (setelah kunci boleh dilihat), dan Course. Kunci, pembahasan, "Coba lagi", "Latih ulang 10 soal". Admin mengatur aktif/nonaktif dan masa simpan 1–365 hari (Arena Belajar admin). | Setelah sesi EYD dengan 5 jawaban salah: 5 soal perlu dipelajari dengan sisa hari; tampilan 1366 & 390 tanpa luberan |
| 7a | Soal Game: hapus massal | Centang per soal, "Pilih semua hasil filter", Aktifkan/Matikan/Hapus massal (soal tutor lain dilewati). | 4 soal ditambah, 2 dipilih → terhapus 2 |
| 7b | Tombol tambah soal (dari bank, tugas, dll.; manual; massal) | Menu "+ Tambah soal": tulis manual, ambil dari Pusat Soal, buat massal, Excel/CSV, PDF/Word (AI). | Pemilih Pusat Soal menyalin 4 soal ke Soal Game |
| 7c | Keamanan setara CBT untuk game battle, tantangan streak, tugas kelas | `js/exam-guard.js` dipakai CBT dan ketiga area: layar penuh, pindah tab/aplikasi, menyalin, klik kanan, Print Screen, pintasan alat pengembang dicatat; layar terkunci saat meninggalkan halaman. Batas tercapai: ronde game dihentikan tanpa skor (battle kalah), sesi streak tidak dicatat, tutor tugas mendapat laporan dan pelanggaran tersimpan di pengumpulan (server: hanya bertambah). Pengaturan per area di Keamanan & Mode Aman. | Tugas, CBT, game: pelanggaran tercatat & layar terkunci; CBT menyimpan pelanggaran ke hasil ujian; game dihentikan setelah 3 pelanggaran dan mode aman dilepas; Arena/EYD membuka bilah mode aman; 4 uji API pelanggaran tugas |
| 8 | Semua nama tutor kelas tampil | `DB.courseTutorNames` ("A, B & C") di kartu & detail kelas mentee, Jelajah Kelas, dashboard orang tua (tabel satu baris per tutor + tombol Hubungi), tabel admin, kartu tutor, gerbang password kelas; notifikasi bergabung ke semua tutor. | Kelas 3 tutor → "Bu Maria Simbolon, Bu Irana Dewi & Pak Budi Santoso" |
| 9 | Tantangan streak EYD V lengkap + ambil dari bank, massal, Excel/PDF/Word | Lihat bagian **Tantangan EYD V** di bawah. | Mode lokal & server: pasang → 39 materi/sub materi + 162 soal; sesi 10 soal tercatat ke streak & riwayat |
| 10 | Pusat soal terpadu untuk semua halaman | **Pusat Soal** (admin & tutor): 305 soal dari semua sumber, keterangan pemakaian (CBT, tryout, tugas, game, tantangan, Reading Text, EYD, gerbang login), tab Soal ganda & Kualitas (tanpa kunci/pembahasan/materi), salin massal, ekspor, hapus, tambah manual/massal/Excel/Word/PDF. `QHub.pick` menjadi pemilih soal untuk Soal Game dan EYD. | Daftar, tab, dan pemilih tampil di 1366 & 390 tanpa luberan; 164 soal berlabel EYD |
| 11 | Badge "AKTIF" terpotong; huruf A–D tertutup lingkaran radio | Bayangan tepi kanan tabel bergeser mengikuti gulir dan hilang di ujung; badge tabel tidak terlipat. Radio pada pilihan Arena disembunyikan juga saat dinonaktifkan (aturan `:disabled` design system menimpa sebelumnya). | Badge Aktif/Terbuka/Berpassword satu baris; huruf pilihan bersih di layar pembahasan |
| 12 | Satu commit, aman, kode tak terpakai dihapus | Dihapus: `Shared.bindMotivation` & tombol Kutipan Lain, riwayat ayat 7 hari, modal tempel motivasi lama, `refreshPreviews` chat, `activeQuestions`/`publicQuestion`/`pickQuestion` server, kode kunci layar lama di `exam.js`, variabel tak terpakai. Kelas CSS Bank Salah diberi awalan `wrb-` agar tidak bertabrakan dengan whiteboard. | Lint tanpa variabel tak terpakai; semua berkas lolos `node --check` |

## Tantangan EYD V

- **Kerangka**: 4 materi dan 35 sub materi di subtest pilihan admin (bawaan PBM), dibuat sebagai Materi & Sub Materi
  biasa sehingga dapat dipakai Bank Soal, CBT, dan filter lain.
  - Pemakaian Huruf: abjad, vokal, konsonan, gabungan huruf vokal, gabungan huruf konsonan, kapital, miring, tebal.
  - Penulisan Kata: kata dasar, kata turunan, pemenggalan, kata depan, partikel, singkatan & akronim, angka & bilangan,
    kata ganti ku-/kau-/-ku/-mu/-nya, kata sandang si & sang.
  - Pemakaian Tanda Baca: titik, koma, titik koma, titik dua, hubung, pisah, tanya, seru, elipsis, petik, petik tunggal,
    kurung, kurung siku, garis miring, apostrof.
  - Penulisan Unsur Serapan: pengantar, kaidah umum, kaidah khusus.
- **Paket awal 162 soal** (`js/eyd-pack.js`, dimuat hanya saat admin memasang): 113 pilihan ganda, 33 Benar/Salah
  Majemuk, 9 isian singkat (dinilai persis agar tanda hubung & spasi berpengaruh), 7 menjodohkan; setiap soal punya
  pembahasan kaidah. Posisi kunci pilihan ganda seimbang (A 28, B 29, C 28, D 28). Tidak ada soal bertubuh sama.
- **Mentee** (tab Arena ✍️ EYD): tantangan 10 soal yang mendahulukan sub materi yang sering salah (maks. 2 soal per sub
  materi), latihan per materi atau per sub materi, peta penguasaan 35 sub materi, pembahasan setelah setiap jawaban.
  Satu sesi tercatat sebagai aktivitas streak `eyd` (12 XP, 2 sesi ber-XP per hari, min. 5 soal & 40 detik) dan masuk
  daftar target harian bila sudah tersedia.
- **Admin** (Arena Belajar): pasang kerangka & paket, lengkapi paket bawaan tanpa menggandakan, pilih sub materi tujuan,
  ambil dari Pusat Soal (soal Bank Soal bersubtest sama dipindah materinya, lainnya disalin), buat massal, impor Excel,
  impor Word/PDF. Tutor dapat menambah soal EYD dari Bank Soal dengan memilih materi "EYD V · …".

## Pemeriksaan menyeluruh

- 4 peran × semua menu (266 halaman, 1366 px dan 390 px): **tanpa error JavaScript** dan tanpa halaman yang meluber.
- Mode server: pemasangan EYD tersinkron (162 soal, 39 materi/sub materi, `eydMap`); mentee baru melihat tab EYD,
  menyelesaikan sesi dalam mode aman, catatan `eyd` dan riwayat 10 soal diterima server; soal verifikasi tidak terkirim.
- Panduan interaktif ditambah untuk Pusat Soal, Bank Salah, Keamanan & Mode Aman, dan tab EYD.

## Catatan keamanan & batasan

- Ayat, kata motivasi, dan soal EYD bawaan ditulis mengacu sumber resmi (terjemahan kitab suci yang disebut di tiap
  ayat; EYD Edisi V di https://ejaan.kemendikdasmen.go.id/), tetapi belum ditinjau ahli. Admin sebaiknya memeriksa
  sebelum dipakai untuk penilaian resmi; semuanya dapat disunting atau dinonaktifkan.
- Mode aman berjalan di peramban: dapat mendeteksi dan mencatat, tetapi tidak dapat mencegah ponsel kedua atau
  kamera. Di perangkat tanpa dukungan layar penuh, pengawasan pindah aplikasi tetap berjalan.
- Kunci Bank Soal tetap ikut tersinkron ke perangkat staf dan mentee sesuai arsitektur lama (diperlukan Arena & game
  luring); gerbang login tidak mengirim kunci karena penilaian dilakukan server.
