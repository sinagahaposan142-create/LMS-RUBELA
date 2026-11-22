# Uji Fitur Ronde 26

Semua perubahan ronde 26 digabung ke commit ronde 15–25 di cabang `feature/lms-website`
(cadangan sebelum ronde ini: tag `backup-ronde25-7245b07`). Pengujian memakai `scripts/dev-server.js`
(mode lokal dan mode server dengan Turso tiruan), `node scripts/test-api.js` (464 uji, 42 di antaranya baru),
dan Playwright pada lebar 1366 px dan 390 px, termasuk skenario tiga perangkat untuk fitur seru dan skenario sinyal putus.
Audit 270 halaman semua peran: 0 galat, 0 luberan.

## Hasil per tugas

| # | Permintaan | Perubahan | Hasil uji |
|---|---|---|---|
| 1 | Fitur seru ala Quizizz (guncang teman, dll.), dinyalakan/dimatikan tutor & admin, hanya bila bermain > 1 orang, syarat bisa diubah admin | **Fitur Seru** di Main Bareng Kelas: 📳 Guncang Teman, 🌫 Kabut, 🧊 Bekukan, 🩹 Penghapus (buang satu pilihan salah), ⚡ Serangan Ganda (Monster Co-op), 🛡 Perisai, 👏 Kirim Semangat. Katalog & syarat dipakai bersama browser dan server (`js/fun-powers.js`). Tutor/admin memilih jurus saat membuat ruang dan bisa mematikan/menyalakan dari layar proyektor. Syarat bawaan: minimal 2 pemain, 1 energi tiap 2 jawaban benar (simpan maks. 3), maks. 6 jurus per mentee, jeda 15 detik, korban terlindungi 10 detik; mentee menyetujui aturan dulu. Admin mengubah semua angka, jurus aktif, harga energi, dan teks aturan di **Kelola Game Battle → Fitur Seru**. Server membuang jurus yang tidak memenuhi syarat tanpa menghilangkan jawaban. Layar proyektor menampilkan umpan "Andi 📳 Dewi". | Tiga perangkat: Andi menjawab benar → ⚡1 → Guncang Dewi → HP Dewi bergetar + pesan, proyektor menampilkan kejadian, tersimpan di server; tutor mematikan → tombol Seru hilang. 12 uji API (satu pemain, jurus dimatikan, sasaran luar ruang, jeda, patch, admin mematikan, tutor tidak bisa ubah syarat) |
| 2 | Tugas kelas: tanggal **dan jam** batas, setelah lewat tidak bisa mengerjakan, susulan, rekap tiap tugas & siapa yang belum | Form tugas memakai tanggal & jam (zona waktu LMS); data lama tanpa jam berlaku sampai 23.59 WIB. Lewat batas: tombol jadi **Lihat**, mentee bisa meminta susulan; server menolak jawaban terlambat (toleransi 30 menit hanya untuk kiriman yang dibuat sebelum batas saat sinyal putus). **Rekap & susulan** (tab Tugas kelas dan halaman Penilaian): terkumpul/belum, tepat waktu/susulan, nilai rata/tertinggi/terendah, saring, cari, **buka/tutup susulan** per mentee dengan batas & catatan, **ingatkan yang belum**, salin nama, ekspor CSV. Nilai dan umpan balik kiriman mentee ditolak server; mengubah jawaban membatalkan nilai lama. Catatan susulan mentee lain tidak dikirim ke mentee. | Form → daftar → ditutup → minta susulan → tutor membuka susulan → mentee lain bisa mengirim; mengirim saat offline lalu batas lewat → ditolak, draf tetap tersimpan & terlihat; 10 uji API |
| 3 | Tampilan mengetik tugas jelek; bilah alat Word jangan penuh (bisa dibuka "^") | Layar menulis baru: judul + hitung mundur batas, instruksi bisa dilipat, "kertas" lebar, **bilah alat ringkas** (undo, B I U, daftar) dengan tombol **Alat lainnya ⌄ / Sembunyikan ⌃**, jumlah kata, status draf, tombol kirim menempel di bawah. | Ponsel: 8 tombol tampil, dibuka 39; simulasi keyboard 390 × 500: kursor tetap terlihat setelah 18 baris |
| 4 | Latihan tidak bisa kembali ke soal sebelumnya; soal terlewat tidak bisa dijawab lagi padahal minimal 5 | Daftar nomor soal (bisa diketuk), **Sebelumnya / Lewati / Berikutnya**, tombol ke soal yang belum dijawab, penghitung "jawab N soal lagi agar tercatat", soal yang sudah diperiksa bisa dibuka lagi lengkap dengan kunci. Sesi yang tertutup bisa **dilanjutkan**. Reading Text & EYD: lihat soal sebelumnya lalu kembali. | Lewati soal 1 → jawab 5 → kembali ke soal 1 → tutup halaman → Lanjutkan → Selesaikan |
| 5 | Di bawah semua soal: Ragu-ragu, Kurang paham, Laporkan soal | Bilah tiga tombol (`js/qflags.js`) di ujian/tryout (termasuk pembahasan), tugas soal, latihan/streak, EYD, game (termasuk Pena Merah, READ//MISSION, Main Bareng), kuis grup & course, Bank Salah, kartu Kata Baku & Vocab Inggris. **Ragu-ragu**: tanda kuning di daftar soal ujian & diingatkan sebelum kirim; di luar ujian masuk Bank Salah → Ditandai (kartu kosakata: tombol **Kartu ditandai** di halaman deknya). **Kurang paham**: tutor melihat soal yang paling membingungkan. **Laporkan**: alasan + keterangan → antrean **Pusat Soal → Dari Mentee** (sunting soal, sudah diperbaiki, soal sudah benar), pelapor diberi tahu. Kunci soal ujian/tugas yang masih berjalan atau soal yang belum dijawab tidak bisa dibuka lewat tanda. | Latihan: tandai & lapor → admin melihat lencana dan antrean → diperbaiki; kartu kosakata ditandai, dilaporkan, diulang (desktop & 375 px); 10 uji API |
| 6 | Tampilan soal tryout terlalu ramai | Layar ujian baru: **satu soal per layar**, kepala ringkas (subtest, sisa waktu, garis progres subtest), tanpa deretan chip, daftar soal di samping (ponsel: lembar bawah), Sebelumnya/Berikutnya (panah ← → di keyboard), teks bacaan di samping soalnya. | 1366 & 390 px: navigasi, ragu-ragu, lembar daftar soal, konfirmasi "2 belum dijawab dan 1 ragu-ragu", Saintek/Soshum, hasil rata-rata |
| 7 | Refresh otomatis menutup bagian yang sedang dibuka; animasinya mengganggu | Halaman yang sedang dibuka **tidak lagi digambar ulang otomatis**. Data tetap tersinkron & tersimpan; muncul penanda kecil "Ada data baru — Perbarui". Perbarui tanpa animasi. Simpan profil tidak lagi memuat ulang seluruh halaman. Indikator simpan hanya muncul bila penyimpanan > 1 detik. | Dua perangkat: pengumuman baru → halaman tetap, penanda muncul → Perbarui menampilkan; simpan profil tetap di Profil |
| 8 | Tutor menghapus soal/tugas harus disetujui admin | Tutor menekan **Ajukan hapus** (wajib alasan): soal Bank Soal, soal game, teks bacaan, tugas, CBT/remedial, kelas, dan penggabungan duplikat. Data tetap ada dengan tanda "Menunggu persetujuan hapus" (bisa dibatalkan). Admin: menu **Persetujuan Hapus** (lencana), Ruang Perhatian, notifikasi; setujui/tolak satu atau banyak; tutor diberi tahu. Server menolak penghapusan langsung oleh selain admin. | Tutor mengajukan soal & tugas → admin setujui satu, tolak satu; gabung duplikat → kartu menunjukkan soal yang dipertahankan; 10 uji API |

## Perbaikan dari tinjauan independen

Sebelum commit, seorang peninjau (agen terpisah) menemukan 8 masalah yang semuanya sudah diperbaiki: draf tugas hilang bila
kiriman offline ditolak; penggabungan duplikat tutor di Pusat Soal melewati persetujuan; tombol tanda soal mati di tugas
yang ditutup; tanda soal bisa membuka kunci sebelum dijawab; hitung mundur tidak membaca susulan baru; nilai dari rekap
tidak kembali ke rekap; admin tidak melihat tujuan gabung; catatan susulan mentee lain ikut terkirim.

## Keamanan

- Tenggat, susulan, nilai, syarat fitur seru, persetujuan hapus, tanda & laporan soal ditegakkan server
  (`api/_lib/rules.js`), termasuk untuk perubahan sebagian (`patch`). Lihat `docs/BACKEND-SYNC.md`.
- Ekspor CSV rekap menetralkan sel berawalan `= + - @` (rumus Excel).

## Kode yang dihapus

`Shared.startCbt` & `showCbtResult` (mesin ujian lama yang tidak dipakai), muat-ulang halaman otomatis
(`interactionBusy`, `scheduleLiveRefresh`), `UI.reloadAfterSync`, gaya layar ujian lama (`.cbt-timer*`, `.exam-shell`,
status `.esb.is-now/.is-done`) dan titik latihan `.ar-dots` benar/salah.
