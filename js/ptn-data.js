/* =====================================================================
 * js/ptn-data.js — Daftar perguruan tinggi negeri Indonesia (data bawaan)
 * ---------------------------------------------------------------------
 * Universitas, institut, dan politeknik negeri di bawah Kemdiktisaintek,
 * serta universitas Islam negeri (PTKIN) yang menerima mahasiswa lewat
 * SNBP/SNBT. Disusun dari daftar PTN Kemdiktisaintek, SNPMB, dan PTKIN
 * Kementerian Agama; status (mis. PTN-BH) dan nama dapat berubah, jadi
 * admin dapat menyunting setiap kampus di Tools → Data PTN.
 *
 * Bentuk baris: [nama, singkatan, kota/kabupaten, provinsi, jenis, domain situs]
 * Dipakai: pilihan kampus tujuan (data diri mentee, pendaftaran, target UTBK)
 * dan tombol "Tambahkan data PTN Indonesia" di halaman Data PTN.
 * ===================================================================*/
(function (global) {
  'use strict';
  const BH = 'PTN-BH', N = 'PTN', P = 'Politeknik Negeri', K = 'PTKIN';
  const ROWS = [
    // Aceh
    ['Universitas Syiah Kuala', 'USK', 'Banda Aceh', 'Aceh', BH, 'usk.ac.id'],
    ['Universitas Malikussaleh', 'UNIMAL', 'Lhokseumawe', 'Aceh', N, 'unimal.ac.id'],
    ['Universitas Teuku Umar', 'UTU', 'Aceh Barat', 'Aceh', N, 'utu.ac.id'],
    ['Universitas Samudra', 'UNSAM', 'Langsa', 'Aceh', N, 'unsam.ac.id'],
    ['Institut Seni Budaya Indonesia Aceh', 'ISBI Aceh', 'Aceh Besar', 'Aceh', N, 'isbiaceh.ac.id'],
    ['Politeknik Negeri Lhokseumawe', 'PNL', 'Lhokseumawe', 'Aceh', P, 'pnl.ac.id'],
    ['Universitas Islam Negeri Ar-Raniry', 'UIN Ar-Raniry', 'Banda Aceh', 'Aceh', K, 'ar-raniry.ac.id'],
    // Sumatera Utara
    ['Universitas Sumatera Utara', 'USU', 'Medan', 'Sumatera Utara', BH, 'usu.ac.id'],
    ['Universitas Negeri Medan', 'UNIMED', 'Medan', 'Sumatera Utara', N, 'unimed.ac.id'],
    ['Politeknik Negeri Medan', 'POLMED', 'Medan', 'Sumatera Utara', P, 'polmed.ac.id'],
    ['Universitas Islam Negeri Sumatera Utara', 'UINSU', 'Medan', 'Sumatera Utara', K, 'uinsu.ac.id'],
    ['Universitas Islam Negeri Syekh Ali Hasan Ahmad Addary Padangsidimpuan', 'UIN SYAHADA', 'Padangsidimpuan', 'Sumatera Utara', K, 'uinsyahada.ac.id'],
    // Sumatera Barat
    ['Universitas Andalas', 'UNAND', 'Padang', 'Sumatera Barat', BH, 'unand.ac.id'],
    ['Universitas Negeri Padang', 'UNP', 'Padang', 'Sumatera Barat', BH, 'unp.ac.id'],
    ['Institut Seni Indonesia Padangpanjang', 'ISI Padangpanjang', 'Padang Panjang', 'Sumatera Barat', N, 'isi-padangpanjang.ac.id'],
    ['Politeknik Negeri Padang', 'PNP', 'Padang', 'Sumatera Barat', P, 'pnp.ac.id'],
    ['Politeknik Pertanian Negeri Payakumbuh', 'Politani Payakumbuh', 'Lima Puluh Kota', 'Sumatera Barat', P, 'politanipyk.ac.id'],
    ['Universitas Islam Negeri Imam Bonjol Padang', 'UIN Imam Bonjol', 'Padang', 'Sumatera Barat', K, 'uinib.ac.id'],
    ['Universitas Islam Negeri Mahmud Yunus Batusangkar', 'UIN Mahmud Yunus', 'Tanah Datar', 'Sumatera Barat', K, 'uinmybatusangkar.ac.id'],
    ['Universitas Islam Negeri Sjech M. Djamil Djambek Bukittinggi', 'UIN Bukittinggi', 'Bukittinggi', 'Sumatera Barat', K, 'uinbukittinggi.ac.id'],
    // Riau & Kepulauan Riau
    ['Universitas Riau', 'UNRI', 'Pekanbaru', 'Riau', N, 'unri.ac.id'],
    ['Politeknik Negeri Bengkalis', 'POLBENG', 'Bengkalis', 'Riau', P, 'polbeng.ac.id'],
    ['Universitas Islam Negeri Sultan Syarif Kasim Riau', 'UIN Suska', 'Pekanbaru', 'Riau', K, 'uin-suska.ac.id'],
    ['Universitas Maritim Raja Ali Haji', 'UMRAH', 'Tanjungpinang', 'Kepulauan Riau', N, 'umrah.ac.id'],
    ['Politeknik Negeri Batam', 'POLIBATAM', 'Batam', 'Kepulauan Riau', P, 'polibatam.ac.id'],
    // Jambi
    ['Universitas Jambi', 'UNJA', 'Muaro Jambi', 'Jambi', N, 'unja.ac.id'],
    ['Universitas Islam Negeri Sulthan Thaha Saifuddin Jambi', 'UIN STS Jambi', 'Jambi', 'Jambi', K, 'uinjambi.ac.id'],
    // Sumatera Selatan & Bangka Belitung
    ['Universitas Sriwijaya', 'UNSRI', 'Ogan Ilir', 'Sumatera Selatan', N, 'unsri.ac.id'],
    ['Politeknik Negeri Sriwijaya', 'POLSRI', 'Palembang', 'Sumatera Selatan', P, 'polsri.ac.id'],
    ['Universitas Islam Negeri Raden Fatah Palembang', 'UIN Raden Fatah', 'Palembang', 'Sumatera Selatan', K, 'radenfatah.ac.id'],
    ['Universitas Bangka Belitung', 'UBB', 'Bangka', 'Kepulauan Bangka Belitung', N, 'ubb.ac.id'],
    ['Politeknik Manufaktur Negeri Bangka Belitung', 'POLMAN Babel', 'Bangka', 'Kepulauan Bangka Belitung', P, 'polman-babel.ac.id'],
    // Bengkulu & Lampung
    ['Universitas Bengkulu', 'UNIB', 'Bengkulu', 'Bengkulu', N, 'unib.ac.id'],
    ['Universitas Islam Negeri Fatmawati Sukarno Bengkulu', 'UIN FAS Bengkulu', 'Bengkulu', 'Bengkulu', K, 'uinfasbengkulu.ac.id'],
    ['Universitas Lampung', 'UNILA', 'Bandar Lampung', 'Lampung', N, 'unila.ac.id'],
    ['Institut Teknologi Sumatera', 'ITERA', 'Lampung Selatan', 'Lampung', N, 'itera.ac.id'],
    ['Politeknik Negeri Lampung', 'POLINELA', 'Bandar Lampung', 'Lampung', P, 'polinela.ac.id'],
    ['Universitas Islam Negeri Raden Intan Lampung', 'UIN Raden Intan', 'Bandar Lampung', 'Lampung', K, 'radenintan.ac.id'],
    // Banten & DKI Jakarta
    ['Universitas Sultan Ageng Tirtayasa', 'UNTIRTA', 'Serang', 'Banten', N, 'untirta.ac.id'],
    ['Universitas Terbuka', 'UT', 'Tangerang Selatan', 'Banten', N, 'ut.ac.id'],
    ['Universitas Islam Negeri Syarif Hidayatullah Jakarta', 'UIN Jakarta', 'Tangerang Selatan', 'Banten', K, 'uinjkt.ac.id'],
    ['Universitas Islam Negeri Sultan Maulana Hasanuddin Banten', 'UIN SMH Banten', 'Serang', 'Banten', K, 'uinbanten.ac.id'],
    ['Universitas Negeri Jakarta', 'UNJ', 'Jakarta Timur', 'DKI Jakarta', N, 'unj.ac.id'],
    ['Universitas Pembangunan Nasional Veteran Jakarta', 'UPNVJ', 'Jakarta Selatan', 'DKI Jakarta', N, 'upnvj.ac.id'],
    ['Politeknik Negeri Media Kreatif', 'POLIMEDIA', 'Jakarta Selatan', 'DKI Jakarta', P, 'polimedia.ac.id'],
    // Jawa Barat
    ['Universitas Indonesia', 'UI', 'Depok', 'Jawa Barat', BH, 'ui.ac.id'],
    ['Institut Teknologi Bandung', 'ITB', 'Bandung', 'Jawa Barat', BH, 'itb.ac.id'],
    ['Institut Pertanian Bogor', 'IPB', 'Bogor', 'Jawa Barat', BH, 'ipb.ac.id'],
    ['Universitas Padjadjaran', 'UNPAD', 'Sumedang', 'Jawa Barat', BH, 'unpad.ac.id'],
    ['Universitas Pendidikan Indonesia', 'UPI', 'Bandung', 'Jawa Barat', BH, 'upi.edu'],
    ['Universitas Siliwangi', 'UNSIL', 'Tasikmalaya', 'Jawa Barat', N, 'unsil.ac.id'],
    ['Institut Seni Budaya Indonesia Bandung', 'ISBI Bandung', 'Bandung', 'Jawa Barat', N, 'isbi.ac.id'],
    ['Politeknik Negeri Bandung', 'POLBAN', 'Bandung Barat', 'Jawa Barat', P, 'polban.ac.id'],
    ['Politeknik Negeri Jakarta', 'PNJ', 'Depok', 'Jawa Barat', P, 'pnj.ac.id'],
    ['Politeknik Manufaktur Bandung', 'POLMAN Bandung', 'Bandung', 'Jawa Barat', P, 'polman-bandung.ac.id'],
    ['Politeknik Negeri Indramayu', 'POLINDRA', 'Indramayu', 'Jawa Barat', P, 'polindra.ac.id'],
    ['Politeknik Negeri Subang', 'POLSUB', 'Subang', 'Jawa Barat', P, 'polsub.ac.id'],
    ['Universitas Islam Negeri Sunan Gunung Djati Bandung', 'UIN SGD Bandung', 'Bandung', 'Jawa Barat', K, 'uinsgd.ac.id'],
    ['Universitas Islam Negeri Siber Syekh Nurjati Cirebon', 'UIN SSC', 'Cirebon', 'Jawa Barat', K, 'uinssc.ac.id'],
    // Jawa Tengah
    ['Universitas Diponegoro', 'UNDIP', 'Semarang', 'Jawa Tengah', BH, 'undip.ac.id'],
    ['Universitas Negeri Semarang', 'UNNES', 'Semarang', 'Jawa Tengah', BH, 'unnes.ac.id'],
    ['Universitas Sebelas Maret', 'UNS', 'Surakarta', 'Jawa Tengah', BH, 'uns.ac.id'],
    ['Universitas Jenderal Soedirman', 'UNSOED', 'Banyumas', 'Jawa Tengah', N, 'unsoed.ac.id'],
    ['Universitas Tidar', 'UNTIDAR', 'Magelang', 'Jawa Tengah', N, 'untidar.ac.id'],
    ['Institut Seni Indonesia Surakarta', 'ISI Surakarta', 'Surakarta', 'Jawa Tengah', N, 'isi-ska.ac.id'],
    ['Politeknik Negeri Semarang', 'POLINES', 'Semarang', 'Jawa Tengah', P, 'polines.ac.id'],
    ['Politeknik Maritim Negeri Indonesia', 'POLIMARIN', 'Semarang', 'Jawa Tengah', P, 'polimarin.ac.id'],
    ['Politeknik Negeri Cilacap', 'PNC', 'Cilacap', 'Jawa Tengah', P, 'pnc.ac.id'],
    ['Universitas Islam Negeri Walisongo Semarang', 'UIN Walisongo', 'Semarang', 'Jawa Tengah', K, 'walisongo.ac.id'],
    ['Universitas Islam Negeri Raden Mas Said Surakarta', 'UIN RM Said', 'Sukoharjo', 'Jawa Tengah', K, 'uinsaid.ac.id'],
    ['Universitas Islam Negeri Prof. K.H. Saifuddin Zuhri Purwokerto', 'UIN Saizu', 'Banyumas', 'Jawa Tengah', K, 'uinsaizu.ac.id'],
    ['Universitas Islam Negeri Salatiga', 'UIN Salatiga', 'Salatiga', 'Jawa Tengah', K, 'uinsalatiga.ac.id'],
    ['Universitas Islam Negeri K.H. Abdurrahman Wahid Pekalongan', 'UIN Gus Dur', 'Pekalongan', 'Jawa Tengah', K, 'uingusdur.ac.id'],
    // DI Yogyakarta
    ['Universitas Gadjah Mada', 'UGM', 'Sleman', 'DI Yogyakarta', BH, 'ugm.ac.id'],
    ['Universitas Negeri Yogyakarta', 'UNY', 'Sleman', 'DI Yogyakarta', BH, 'uny.ac.id'],
    ['Universitas Pembangunan Nasional Veteran Yogyakarta', 'UPNVY', 'Sleman', 'DI Yogyakarta', N, 'upnyk.ac.id'],
    ['Institut Seni Indonesia Yogyakarta', 'ISI Yogyakarta', 'Bantul', 'DI Yogyakarta', N, 'isi.ac.id'],
    ['Universitas Islam Negeri Sunan Kalijaga Yogyakarta', 'UIN Suka', 'Yogyakarta', 'DI Yogyakarta', K, 'uin-suka.ac.id'],
    // Jawa Timur
    ['Universitas Airlangga', 'UNAIR', 'Surabaya', 'Jawa Timur', BH, 'unair.ac.id'],
    ['Institut Teknologi Sepuluh Nopember', 'ITS', 'Surabaya', 'Jawa Timur', BH, 'its.ac.id'],
    ['Universitas Brawijaya', 'UB', 'Malang', 'Jawa Timur', BH, 'ub.ac.id'],
    ['Universitas Negeri Malang', 'UM', 'Malang', 'Jawa Timur', BH, 'um.ac.id'],
    ['Universitas Negeri Surabaya', 'UNESA', 'Surabaya', 'Jawa Timur', BH, 'unesa.ac.id'],
    ['Universitas Jember', 'UNEJ', 'Jember', 'Jawa Timur', N, 'unej.ac.id'],
    ['Universitas Trunojoyo Madura', 'UTM', 'Bangkalan', 'Jawa Timur', N, 'trunojoyo.ac.id'],
    ['Universitas Pembangunan Nasional Veteran Jawa Timur', 'UPNVJT', 'Surabaya', 'Jawa Timur', N, 'upnjatim.ac.id'],
    ['Politeknik Negeri Malang', 'POLINEMA', 'Malang', 'Jawa Timur', P, 'polinema.ac.id'],
    ['Politeknik Elektronika Negeri Surabaya', 'PENS', 'Surabaya', 'Jawa Timur', P, 'pens.ac.id'],
    ['Politeknik Perkapalan Negeri Surabaya', 'PPNS', 'Surabaya', 'Jawa Timur', P, 'ppns.ac.id'],
    ['Politeknik Negeri Jember', 'POLIJE', 'Jember', 'Jawa Timur', P, 'polije.ac.id'],
    ['Politeknik Negeri Madiun', 'PNM', 'Madiun', 'Jawa Timur', P, 'pnm.ac.id'],
    ['Politeknik Negeri Banyuwangi', 'POLIWANGI', 'Banyuwangi', 'Jawa Timur', P, 'poliwangi.ac.id'],
    ['Politeknik Negeri Madura', 'POLTERA', 'Sampang', 'Jawa Timur', P, 'poltera.ac.id'],
    ['Universitas Islam Negeri Sunan Ampel Surabaya', 'UINSA', 'Surabaya', 'Jawa Timur', K, 'uinsa.ac.id'],
    ['Universitas Islam Negeri Maulana Malik Ibrahim Malang', 'UIN Malang', 'Malang', 'Jawa Timur', K, 'uin-malang.ac.id'],
    ['Universitas Islam Negeri Kiai Haji Achmad Siddiq Jember', 'UIN KHAS', 'Jember', 'Jawa Timur', K, 'uinkhas.ac.id'],
    ['Universitas Islam Negeri Sayyid Ali Rahmatullah Tulungagung', 'UIN SATU', 'Tulungagung', 'Jawa Timur', K, 'uinsatu.ac.id'],
    ['Universitas Islam Negeri Kiai Ageng Muhammad Besari Ponorogo', 'UIN Ponorogo', 'Ponorogo', 'Jawa Timur', K, 'uinponorogo.ac.id'],
    ['Universitas Islam Negeri Syekh Wasil Kediri', 'UIN Kediri', 'Kediri', 'Jawa Timur', K, 'uinkediri.ac.id'],
    // Bali, NTB, NTT
    ['Universitas Udayana', 'UNUD', 'Badung', 'Bali', N, 'unud.ac.id'],
    ['Universitas Pendidikan Ganesha', 'UNDIKSHA', 'Buleleng', 'Bali', N, 'undiksha.ac.id'],
    ['Institut Seni Indonesia Denpasar', 'ISI Denpasar', 'Denpasar', 'Bali', N, 'isi-dps.ac.id'],
    ['Politeknik Negeri Bali', 'PNB', 'Badung', 'Bali', P, 'pnb.ac.id'],
    ['Universitas Mataram', 'UNRAM', 'Mataram', 'Nusa Tenggara Barat', N, 'unram.ac.id'],
    ['Universitas Islam Negeri Mataram', 'UIN Mataram', 'Mataram', 'Nusa Tenggara Barat', K, 'uinmataram.ac.id'],
    ['Universitas Nusa Cendana', 'UNDANA', 'Kupang', 'Nusa Tenggara Timur', N, 'undana.ac.id'],
    ['Universitas Timor', 'UNIMOR', 'Timor Tengah Utara', 'Nusa Tenggara Timur', N, 'unimor.ac.id'],
    ['Politeknik Negeri Kupang', 'PNK', 'Kupang', 'Nusa Tenggara Timur', P, 'pnk.ac.id'],
    ['Politeknik Pertanian Negeri Kupang', 'Politani Kupang', 'Kupang', 'Nusa Tenggara Timur', P, 'politanikoe.ac.id'],
    // Kalimantan
    ['Universitas Tanjungpura', 'UNTAN', 'Pontianak', 'Kalimantan Barat', N, 'untan.ac.id'],
    ['Politeknik Negeri Pontianak', 'POLNEP', 'Pontianak', 'Kalimantan Barat', P, 'polnep.ac.id'],
    ['Politeknik Negeri Ketapang', 'POLITAP', 'Ketapang', 'Kalimantan Barat', P, 'politap.ac.id'],
    ['Politeknik Negeri Sambas', 'POLTESA', 'Sambas', 'Kalimantan Barat', P, 'poltesa.ac.id'],
    ['Universitas Palangka Raya', 'UPR', 'Palangka Raya', 'Kalimantan Tengah', N, 'upr.ac.id'],
    ['Universitas Lambung Mangkurat', 'ULM', 'Banjarmasin', 'Kalimantan Selatan', N, 'ulm.ac.id'],
    ['Politeknik Negeri Banjarmasin', 'POLIBAN', 'Banjarmasin', 'Kalimantan Selatan', P, 'poliban.ac.id'],
    ['Politeknik Negeri Tanah Laut', 'POLITALA', 'Tanah Laut', 'Kalimantan Selatan', P, 'politala.ac.id'],
    ['Universitas Islam Negeri Antasari Banjarmasin', 'UIN Antasari', 'Banjarmasin', 'Kalimantan Selatan', K, 'uin-antasari.ac.id'],
    ['Universitas Mulawarman', 'UNMUL', 'Samarinda', 'Kalimantan Timur', N, 'unmul.ac.id'],
    ['Institut Teknologi Kalimantan', 'ITK', 'Balikpapan', 'Kalimantan Timur', N, 'itk.ac.id'],
    ['Politeknik Negeri Samarinda', 'POLNES', 'Samarinda', 'Kalimantan Timur', P, 'polnes.ac.id'],
    ['Politeknik Negeri Balikpapan', 'POLTEKBA', 'Balikpapan', 'Kalimantan Timur', P, 'poltekba.ac.id'],
    ['Politeknik Pertanian Negeri Samarinda', 'Politani Samarinda', 'Samarinda', 'Kalimantan Timur', P, 'politanisamarinda.ac.id'],
    ['Universitas Islam Negeri Sultan Aji Muhammad Idris Samarinda', 'UINSI', 'Samarinda', 'Kalimantan Timur', K, 'uinsi.ac.id'],
    ['Universitas Borneo Tarakan', 'UBT', 'Tarakan', 'Kalimantan Utara', N, 'borneo.ac.id'],
    // Sulawesi
    ['Universitas Sam Ratulangi', 'UNSRAT', 'Manado', 'Sulawesi Utara', N, 'unsrat.ac.id'],
    ['Universitas Negeri Manado', 'UNIMA', 'Minahasa', 'Sulawesi Utara', N, 'unima.ac.id'],
    ['Politeknik Negeri Manado', 'POLIMDO', 'Manado', 'Sulawesi Utara', P, 'polimdo.ac.id'],
    ['Politeknik Negeri Nusa Utara', 'POLNUSTAR', 'Kepulauan Sangihe', 'Sulawesi Utara', P, 'polnustar.ac.id'],
    ['Universitas Negeri Gorontalo', 'UNG', 'Gorontalo', 'Gorontalo', N, 'ung.ac.id'],
    ['Universitas Tadulako', 'UNTAD', 'Palu', 'Sulawesi Tengah', N, 'untad.ac.id'],
    ['Universitas Islam Negeri Datokarama Palu', 'UIN Datokarama', 'Palu', 'Sulawesi Tengah', K, 'uindatokarama.ac.id'],
    ['Universitas Sulawesi Barat', 'UNSULBAR', 'Majene', 'Sulawesi Barat', N, 'unsulbar.ac.id'],
    ['Universitas Hasanuddin', 'UNHAS', 'Makassar', 'Sulawesi Selatan', BH, 'unhas.ac.id'],
    ['Universitas Negeri Makassar', 'UNM', 'Makassar', 'Sulawesi Selatan', N, 'unm.ac.id'],
    ['Institut Teknologi Bacharuddin Jusuf Habibie', 'ITH', 'Parepare', 'Sulawesi Selatan', N, 'ith.ac.id'],
    ['Politeknik Negeri Ujung Pandang', 'PNUP', 'Makassar', 'Sulawesi Selatan', P, 'poliupg.ac.id'],
    ['Politeknik Pertanian Negeri Pangkajene Kepulauan', 'Politani Pangkep', 'Pangkajene dan Kepulauan', 'Sulawesi Selatan', P, 'polipangkep.ac.id'],
    ['Universitas Islam Negeri Alauddin Makassar', 'UIN Alauddin', 'Gowa', 'Sulawesi Selatan', K, 'uin-alauddin.ac.id'],
    ['Universitas Halu Oleo', 'UHO', 'Kendari', 'Sulawesi Tenggara', N, 'uho.ac.id'],
    ['Universitas Sembilanbelas November Kolaka', 'USN', 'Kolaka', 'Sulawesi Tenggara', N, 'usn.ac.id'],
    // Maluku & Papua
    ['Universitas Pattimura', 'UNPATTI', 'Ambon', 'Maluku', N, 'unpatti.ac.id'],
    ['Politeknik Negeri Ambon', 'POLNAM', 'Ambon', 'Maluku', P, 'polnam.ac.id'],
    ['Universitas Khairun', 'UNKHAIR', 'Ternate', 'Maluku Utara', N, 'unkhair.ac.id'],
    ['Universitas Cenderawasih', 'UNCEN', 'Jayapura', 'Papua', N, 'uncen.ac.id'],
    ['Institut Seni Budaya Indonesia Tanah Papua', 'ISBI Tanah Papua', 'Jayapura', 'Papua', N, ''],
    ['Universitas Musamus', 'UNMUS', 'Merauke', 'Papua Selatan', N, 'unmus.ac.id'],
    ['Universitas Papua', 'UNIPA', 'Manokwari', 'Papua Barat', N, 'unipa.ac.id'],
    ['Politeknik Negeri Fakfak', 'POLINEF', 'Fakfak', 'Papua Barat', P, 'polinef.ac.id']
  ];
  global.PTN_CATALOG = Object.freeze(ROWS.map(r => Object.freeze({
    name: r[0], short: r[1], city: r[2], province: r[3], type: r[4], website: r[5] ? 'https://' + r[5] : ''
  })));
})(typeof window !== 'undefined' ? window : globalThis);
