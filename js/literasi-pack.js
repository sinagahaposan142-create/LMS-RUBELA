/* =====================================================================
 * js/literasi-pack.js — paket konten contoh untuk Pena Merah & READ//MISSION
 * ---------------------------------------------------------------------
 * Kesalahan pada teks Pena Merah mengacu pada KBBI Daring (Badan Bahasa)
 * dan Ejaan Bahasa Indonesia yang Disempurnakan (EYD V, 2022): bentuk baku,
 * peluluhan meN- (k, p, t, s luluh), penulisan di- serangkai, kata ulang,
 * koma sebelum tetapi/melainkan/sedangkan, dan konjungsi berpasangan.
 * Kasus READ//MISSION ditulis khusus untuk LMS (bukan kutipan sumber lain).
 * Dipasang lewat Kelola Game Battle → Konten Literasi.
 * ===================================================================*/
(function (global) {
  'use strict';
  const ID = 'Kemampuan Memahami Bacaan dan Menulis (PBM)';   // Pena Merah: ejaan & kebakuan
  const EN = 'Literasi dalam Bahasa Inggris';
  const K = (id, text, difficulty, body) => ({ id, gameKind: 'koreksi', subject: ID, text, difficulty, body: body.trim() });
  const M = (id, text, difficulty, body) => ({ id, gameKind: 'misi', subject: EN, text, difficulty, body: body.trim() });

  const ITEMS = [
    K('gl_k01', 'Belajar Mandiri Menjelang UTBK', 'sedang', `
Menjelang UTBK, banyak siswa {merubah|mengubah|imbuhan|Kata dasarnya "ubah", sehingga meN- + ubah menjadi mengubah.} pola belajar mereka. Ada yang belajar berkelompok di perpustakaan, ada pula yang memilih belajar sendiri di rumah. {Namun|Namun,|tanda|Kata penghubung antarkalimat di awal kalimat diikuti tanda koma.} keduanya sama-sama membutuhkan {jadual|jadwal|baku|Bentuk baku menurut KBBI adalah jadwal.} yang jelas. Para tutor menyarankan agar siswa membuat target harian yang {kongkrit|konkret|baku|Bentuk baku menurut KBBI adalah konkret.}, misalnya menyelesaikan dua puluh soal penalaran setiap pagi.

Meskipun waktunya singkat, {tetapi||sambung|"Meskipun" dan "tetapi" tidak dipakai bersamaan dalam satu kalimat.} latihan rutin terbukti meningkatkan {kwalitas|kualitas|baku|Bentuk baku menurut KBBI adalah kualitas.} jawaban. Siswa juga perlu {mentaati|menaati|imbuhan|Fonem /t/ luluh: meN- + taati menjadi menaati.} jam istirahat {sehingga|agar|sambung|Hubungan tujuan memakai "agar"; "sehingga" menyatakan akibat.} otak tidak kelelahan. Tutor {mengingatkan,|mengingatkan|tanda|Tanda koma tidak dipakai sebelum kata "bahwa".} bahwa bergadang semalaman sebelum ujian justru menambah {resiko|risiko|baku|Bentuk baku menurut KBBI adalah risiko.} salah hitung.`),

    K('gl_k02', 'Pasar Tradisional di Era Digital', 'sedang', `
Di {jaman|zaman|baku|Bentuk baku menurut KBBI adalah zaman.} serba daring, pasar tradisional masih bertahan. Para pedagang mulai {mensosialisasikan|menyosialisasikan|imbuhan|Fonem /s/ luluh menjadi /ny/: meN- + sosialisasikan.} pembayaran nontunai kepada pembeli. Sebagian pedagang awalnya {ragu,|ragu|tanda|Tanda koma tidak dipakai jika anak kalimat (karena ...) mengikuti induk kalimat.} karena takut biaya transaksinya tinggi. {Akan tetapi|Akan tetapi,|tanda|Ungkapan penghubung antarkalimat diikuti tanda koma.} setelah dicoba selama sebulan, mereka merasakan {efektifitas|efektivitas|baku|Bentuk baku menurut KBBI adalah efektivitas.} sistem ini.

Uang tunai tidak lagi menumpuk di laci dan pencatatan penjualan menjadi lebih rapi. Pemerintah daerah bahkan memberikan pelatihan bagi para {pengrajin|perajin|imbuhan|Bentuk baku dari peN- + rajin adalah perajin.} yang berjualan di pasar. {Sehingga|Akibatnya,|sambung|"Sehingga" adalah konjungsi intrakalimat, tidak dipakai di awal kalimat.} omzet mereka naik hampir dua kali lipat. Meski begitu, pedagang tetap memerlukan {ijin|izin|baku|Bentuk baku menurut KBBI adalah izin.} usaha yang diperbarui setiap tahun {agar supaya|agar|sambung|"Agar" dan "supaya" bermakna sama; cukup salah satu.} usaha mereka terlindungi.`),

    K('gl_k03', 'Menjaga Sungai Kampung', 'mudah', `
Warga Kampung Sukamaju rutin membersihkan sungai yang melintasi kampung mereka. Kegiatan ini {di prakarsai|diprakarsai|imbuhan|Awalan di- ditulis serangkai dengan kata dasarnya.} oleh karang taruna sejak tiga tahun lalu. Sampah plastik, ranting, dan lumpur diangkat {bersama sama|bersama-sama|tanda|Kata ulang ditulis dengan tanda hubung.}. Menurut ketua karang taruna, kegiatan itu bukan {sekedar|sekadar|baku|Bentuk baku menurut KBBI adalah sekadar.} kerja bakti.

Jika sungai bersih, {maka||sambung|Setelah anak kalimat "jika ...", kata "maka" tidak diperlukan.} warga terhindar dari banjir dan penyakit kulit. Anak-anak juga diajak mengenal tiga jenis sampah, yaitu {organik anorganik|organik, anorganik,|tanda|Tanda koma dipakai di antara unsur-unsur dalam suatu rincian.} dan bahan berbahaya. Sejak kegiatan itu berjalan, {frekwensi|frekuensi|baku|Bentuk baku menurut KBBI adalah frekuensi.} banjir di kampung ini menurun. Kini, warga berharap {aktifitas|aktivitas|baku|Bentuk baku menurut KBBI adalah aktivitas.} serupa dilakukan di seluruh kota.`),

    K('gl_k04', 'Gawai dan Kebiasaan Membaca', 'sulit', `
Survei terbaru menunjukkan bahwa gawai {mempengaruhi|memengaruhi|imbuhan|Kata dasar "pengaruh": fonem /p/ luluh sehingga menjadi memengaruhi.} kebiasaan membaca remaja. Mereka lebih sering membaca teks pendek daripada buku. Walaupun membaca di layar terasa praktis, {namun||sambung|"Walaupun" tidak dipasangkan dengan "namun" dalam satu kalimat.} pemahaman pembaca cenderung dangkal. Para peneliti {menganalisa|menganalisis|baku|Bentuk baku: analisis, sehingga menjadi menganalisis.} jawaban seratus responden dari lima kota.

Buku cetak dianggap memudahkan pembaca menandai bagian {penting|penting,|tanda|Tanda koma dipakai sebelum kata penghubung "sedangkan".} sedangkan layar membuat mata cepat lelah. Oleh karena itu, sekolah perlu mengajarkan {tehnik|teknik|baku|Bentuk baku menurut KBBI adalah teknik.} membaca yang tepat. Sekolah juga mendorong siswa {mengkonsumsi|mengonsumsi|imbuhan|Fonem /k/ luluh: meN- + konsumsi menjadi mengonsumsi.} bacaan bermutu setiap hari. {Dan|Selain itu,|sambung|Konjungsi intrakalimat "dan" tidak dipakai di awal kalimat.} guru diharapkan menjadi teladan dalam membaca. Hasil penelitian ini {di publikasikan|dipublikasikan|imbuhan|Awalan di- ditulis serangkai dengan kata dasarnya.} dalam jurnal pendidikan nasional.`),

    K('gl_k05', 'Atlet Muda dari Desa', 'mudah', `
Rani adalah {atlit|atlet|baku|Bentuk baku menurut KBBI adalah atlet.} bulu tangkis dari sebuah desa di Jawa Tengah. Setiap pagi ia berlari mengelilingi lapangan desa sebelum berangkat sekolah. Pelatihnya selalu memberi {nasehat|nasihat|baku|Bentuk baku menurut KBBI adalah nasihat.} agar Rani tidak mudah puas. Karena rajin berlatih, {maka||sambung|Setelah anak kalimat "karena ...", kata "maka" tidak dipakai.} Rani berhasil menjuarai turnamen tingkat provinsi.

Ia {diketemukan|ditemukan|imbuhan|Bentuk baku: ditemukan (di- + temu + -kan).} oleh pemandu bakat ketika bertanding di kota kabupaten. Kini Rani berlatih {berjam jam|berjam-jam|tanda|Kata ulang berimbuhan ditulis dengan tanda hubung.} di pusat pelatihan nasional. Ia ingin {mensukseskan|menyukseskan|imbuhan|Fonem /s/ luluh: meN- + sukseskan menjadi menyukseskan.} tim Indonesia di ajang internasional. Meski sering {cidera|cedera|baku|Bentuk baku menurut KBBI adalah cedera.}, Rani tidak pernah menyerah.`),

    K('gl_k06', 'Koperasi Sekolah Kami', 'sulit', `
Koperasi sekolah bukan hanya tempat membeli alat {tulis|tulis,|tanda|Tanda koma dipakai sebelum kata penghubung "melainkan".} melainkan juga sarana belajar berwirausaha. Pengurus koperasi {mempertanggung jawabkan|mempertanggungjawabkan|imbuhan|Gabungan kata yang mendapat awalan dan akhiran sekaligus ditulis serangkai.} laporan keuangan setiap bulan. Laporan itu memuat {analisa|analisis|baku|Bentuk baku menurut KBBI adalah analisis.} penjualan, daftar {hutang|utang|baku|Bentuk baku menurut KBBI adalah utang.} anggota, dan rencana belanja.

Apabila ada selisih {kas|kas,|tanda|Tanda koma dipakai di antara anak kalimat yang mendahului induk kalimat.} pengurus wajib menjelaskannya dalam rapat anggota. Para guru {menghimbau|mengimbau|baku|Kata dasar baku adalah "imbau", bukan "himbau".} siswa untuk ikut menjadi anggota. Baik siswa {dan|maupun|sambung|Pasangan konjungsi yang tepat adalah "baik ... maupun".} guru boleh menyimpan uangnya di koperasi. Keuntungan tahunan dibagikan kepada semua anggota secara adil.`),

    M('gl_m01', 'The Vanishing Bees of Orchard Valley', 'sedang', `
For three summers, the apple farmers of Orchard Valley noticed something strange. Their trees were covered in blossoms, yet fewer apples appeared each autumn. At first, the farmers blamed the weather. However, a young biologist named Lena Ortiz suspected a different culprit: the valley's bees were disappearing.

Ortiz spent the spring of 2021 counting bees in forty orchards. She found that hives near fields sprayed with a new pesticide had lost almost half of their workers. The chemical did not kill the bees immediately. Instead, it impaired their sense of direction, so many foragers could not find their way back to the hive. Without enough workers to carry pollen from flower to flower, the blossoms withered before they could become fruit.

The farmers were reluctant to believe her at first. The pesticide was cheap, and it protected their crops from beetles. Nevertheless, a group of twelve farmers agreed to stop using it for one season. They planted wildflowers along the edges of their orchards to give the bees extra food.

The results were remarkable. By the following autumn, the twelve orchards produced thirty percent more apples than before. Neighbouring farms soon copied the experiment. Today, Orchard Valley holds a Bee Festival every May, and many residents say it is the most delightful event of the year. Ortiz believes the lesson goes beyond apples: small creatures often hold entire ecosystems together.
---
HIDDEN: impaired | damaged or weakened | improved or sharpened; removed completely; tested carefully | did not kill the bees immediately; could not find their way back
EVIDENCE: The pesticide did not cause the bees to die right away. | The chemical did not kill the bees immediately
INTENT: Why does the writer mention that the pesticide "was cheap"? | To explain why the farmers hesitated to stop using it | To prove that the pesticide was harmless; To suggest that the farmers were careless with money; To compare the prices of different pesticides
HEADLINE: Saving the Harvest: How Protecting Bees Brought Back the Apples | Farmers Blame Bad Weather for Small Apple Harvest; New Pesticide Protects Apples from Beetles; Orchard Valley Opens Its First Spring Festival
TIMELINE: Farmers noticed fewer apples each autumn; Lena Ortiz counted bees in forty orchards; Twelve farmers stopped using the pesticide; The twelve orchards produced thirty percent more apples; The valley began holding a Bee Festival
LINK: They | a group of twelve farmers
FACTOP: F: Lena Ortiz counted bees in forty orchards; O: The Bee Festival is the most delightful event of the year; F: The twelve orchards produced thirty percent more apples; O: The pesticide was a terrible choice for any farmer; F: The farmers planted wildflowers along the edges of their orchards
VERDICT: Lena Ortiz studied bees in forty orchards. | TRUE
VERDICT: The pesticide killed the bees as soon as they touched it. | FALSE
VERDICT: The wildflowers were bought from another country. | NOT GIVEN`),

    M('gl_m02', "The Lighthouse Keeper's Logbook", 'sulit', `
In 1912, a storm struck the rocky coast of Wrenhaven. Ships were warned to stay in port, but the cargo ship Marigold had already left the harbour. That night, the lighthouse keeper, Thomas Hale, kept the lamp burning for eleven hours without rest.

For decades, people told the story differently. Some claimed that Hale had fallen asleep and that the Marigold sank because the light went out. The ship's captain never returned to defend him, and Hale left Wrenhaven the following year. His reputation was ruined.

In 2019, a museum volunteer named Aisha Grant was sorting boxes in an old storeroom when she discovered Hale's logbook. The pages were fragile and stained with salt, but the handwriting was still legible. Every hour of that night was recorded: the wind speed, the height of the waves, and the time he refilled the lamp's oil. On the last page, Hale wrote that he saw the ship's lights moving north, away from the rocks.

Grant compared the logbook with old newspaper reports. She learned that the Marigold had not sunk near Wrenhaven at all. It had reached a harbour further north, where it was damaged by a second storm two days later. The rumour about Hale was simply false.

Last spring, the town placed a bronze plaque beside the lighthouse in Hale's honour. Grant thinks the plaque is the finest monument on the whole coast. More importantly, the discovery reminded residents that a story repeated many times is not necessarily true.
---
HIDDEN: legible | clear enough to be read | too faded to read; written in a secret code; beautifully decorated | fragile and stained with salt; Every hour of that night was recorded
EVIDENCE: The Marigold was damaged far away from Wrenhaven. | where it was damaged by a second storm two days later
INTENT: Why does the writer list the details that Hale recorded in his logbook? | To show that Hale was awake and working all night | To prove that Hale was a talented artist; To explain how lighthouses use oil; To suggest that the logbook was a fake
HEADLINE: Old Logbook Clears the Name of a Forgotten Lighthouse Keeper | Cargo Ship Sinks Near Wrenhaven in Terrible Storm; Museum Volunteer Finds a Box of Old Newspapers; Wrenhaven Builds a New Lighthouse on the Rocks
TIMELINE: A storm struck the coast of Wrenhaven; Hale left Wrenhaven; Aisha Grant discovered the logbook; Grant compared the logbook with newspaper reports; The town placed a bronze plaque beside the lighthouse
LINK: It | the Marigold
FACTOP: F: Hale kept the lamp burning for eleven hours; O: The plaque is the finest monument on the whole coast; F: The logbook recorded the wind speed and the height of the waves; O: Hale was the bravest man in the history of Wrenhaven; F: The Marigold reached a harbour further north
VERDICT: Aisha Grant found the logbook in an old storeroom. | TRUE
VERDICT: The captain of the Marigold publicly defended Hale. | FALSE
VERDICT: Hale became a teacher after leaving Wrenhaven. | NOT GIVEN
VERDICT: Newspaper reports helped Grant learn what happened to the ship. | TRUE`),

    M('gl_m03', 'Can Cities Cool Themselves?', 'sedang', `
On a hot afternoon, the centre of a large city can be several degrees warmer than the countryside around it. Scientists call this effect an urban heat island. Concrete, asphalt, and dark rooftops absorb sunlight during the day and release the stored heat slowly at night. As a result, many city residents sleep poorly during heat waves, and hospitals receive more patients with heat-related illnesses.

Several cities are now testing ways to reduce this problem. In Singapore, planners have covered the walls and roofs of hundreds of buildings with plants. These green surfaces shade the buildings and cool the air through evaporation. In Los Angeles, workers have painted some streets with a light grey coating that reflects sunlight instead of absorbing it. Measurements showed that the coated streets were up to six degrees cooler than ordinary asphalt at midday.

Not every solution is simple. Green roofs are expensive to install, and they need regular watering and care. Reflective coatings can also create glare that bothers drivers and pedestrians. For this reason, experts recommend combining several methods rather than relying on just one.

Some people argue that planting trees is the most beautiful way to cool a city. Trees offer shade, absorb rainwater, and give birds a place to live. However, a young tree may need ten years or more to grow large enough to make a real difference. City leaders therefore face a difficult choice between quick results and long-term benefits.
---
HIDDEN: absorb | take in | give off; block completely; reflect back | release the stored heat slowly at night; reflects sunlight instead of absorbing it
EVIDENCE: Painting streets with a special coating can lower their temperature. | the coated streets were up to six degrees cooler
INTENT: Why does the writer mention the glare from reflective coatings? | To show that this solution also has disadvantages | To encourage cities to paint every street; To explain how sunlight is measured; To prove that drivers dislike all new roads
HEADLINE: Beating the Urban Heat: The Promise and Limits of Cooling Our Cities | Singapore Becomes the Greenest Country in the World; Hospitals Struggle With Too Many Patients; Why Trees Are Better Than Any Technology
TIMELINE: Dark surfaces absorb sunlight during the day; The stored heat is released slowly at night; The city stays warmer than the countryside; Residents sleep poorly during heat waves
LINK: they | Green roofs
FACTOP: F: Concrete and asphalt release stored heat at night; O: Planting trees is the most beautiful way to cool a city; F: Green roofs need regular watering and care; O: Every city should copy Singapore immediately; F: A young tree may need ten years to grow large enough
VERDICT: Singapore has covered hundreds of buildings with plants. | TRUE
VERDICT: Reflective coatings never cause any problems. | FALSE
VERDICT: Los Angeles plans to paint every street by next year. | NOT GIVEN`)
  ];

  global.LiterasiPack = { ITEMS, count: () => ITEMS.length };
})(window);
