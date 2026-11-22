/* =====================================================================
 * js/doc-import.js — Impor soal massal dari PDF / Word, dibantu AI
 * ---------------------------------------------------------------------
 * Alur (Bank Soal → "Impor PDF/Word"):
 *  1. Dokumen: Word (.docx, dibaca di perangkat lewat js/office.js; gambar &
 *     format ikut), PDF (teks dibaca dengan pdf.js dari CDN), .txt, atau
 *     tempel teks.
 *  2. Analisis:
 *     - Pola penomoran (tanpa AI): "1." / "1)" = soal, "A." / "a)" / "(A)" =
 *       pilihan, "Kunci: B" / "Jawaban: A, C" = kunci, "Pembahasan:" =
 *       pembahasan, judul subtest (mis. "Penalaran Umum") = subtest soal
 *       berikutnya, bagian "Kunci Jawaban" di akhir dokumen (1. A 2. C …),
 *       pilihan bertanda * dianggap kunci.
 *     - Pembahasan: di bawah soal, sebaris dengan kunci ("Jawaban: A karena …",
 *       "… D. 24 Kunci: B Pembahasan: …"), atau bagian "Pembahasan" terpisah
 *       di akhir dokumen yang dipasangkan per nomor soal.
 *     - Tabel soal Word (satu baris = satu soal; kolom No/Soal/A–E/Kunci/
 *       Pembahasan/Materi/Sub Materi), juga sel yang memuat soal utuh.
 *     - "Materi:" / "Sub Materi:" sebagai judul atau keterangan soal; dapat
 *       juga diketik manual (nilai bawaan, per soal, atau soal terpilih).
 *     - AI (bila admin mengaktifkannya): dokumen dipotong ±10 soal per
 *       permintaan, AI mengubahnya menjadi JSON terstruktur untuk semua
 *       format soal. AI tidak boleh mengarang kunci kecuali diizinkan;
 *       kunci usulan AI ditandai "perlu dicek".
 *  3. Tinjau: "Validasi semua" memeriksa kelengkapan seluruh soal sekaligus
 *     (kunci usulan AI diterima setelah konfirmasi); soal yang gagal didaftar
 *     beserta alasannya. Setiap soal tetap dapat divalidasi sendiri atau
 *     diperiksa & disunting dengan editor soal lengkap. Hanya soal yang
 *     dicentang & valid disimpan.
 * Soal tersimpan sebagai soal Bank Soal biasa (source 'impor-dokumen'),
 * jadi aturan server yang sama berlaku.
 * ===================================================================*/
(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const PDFJS_VERSION = '4.10.38';
  const PDFJS_BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/`;
  const MAX_FILE = 25 * 1024 * 1024;
  const MAX_PAGES = 80;
  const AI_CHUNK_Q = 10;
  const AI_CHUNK_CHARS = 9000;
  const esc = (s) => UI.esc(s);
  const svg = (d, s) => `<svg viewBox="0 0 24 24" width="${s || 18}" height="${s || 18}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    file: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>', 28),
    back: svg('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
    spark: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>', 16),
    edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', 16),
    trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', 16),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14),
    warn: svg('<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5h.01"/>', 14),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 16)
  };

  /* ------------------------------------------------------------------
   * 1. Membaca dokumen → baris { text, html, pre }
   * ----------------------------------------------------------------*/
  const plainOf = (html) => { const d = document.createElement('div'); d.innerHTML = html; return (d.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); };
  const escText = (t) => esc(String(t == null ? '' : t));

  /* Tabel soal (satu baris tabel = satu soal). Kolom dikenali dari judulnya; tanpa judul,
   * dari bentuknya: kolom pertama nomor, kolom kedua soal, kolom berisi huruf saja = kunci. */
  const HEAD_MAP = [
    ['no', /^(?:no|nomor|no soal|nomor soal|#)$/],
    ['q', /^(?:soal|pertanyaan|butir soal|teks soal|isi soal|question)$/],
    ['keyexpl', /^(?:kunci(?: jawaban)?|jawaban) ?(?:dan|&|\/|\+) ?(?:pembahasan|penjelasan)$/],
    ['key', /^(?:kunci(?: jawaban)?|jawaban(?: (?:yang )?benar)?|key|answer|jwb)$/],
    ['expl', /^(?:pembahasan|penjelasan|solusi|alasan|cara penyelesaian)$/],
    ['opts', /^(?:pilihan(?: jawaban)?|opsi(?: jawaban)?|options?)$/],
    ['subtopic', /^sub ?(?:materi|topik|bab)$/],
    ['part', /^(?:bagian|kelompok|rumpun)$/],
    ['topic', /^(?:materi|topik|bab|pokok bahasan)$/],
    ['subtest', /^(?:subtes|subtest|bagian)$/],
    ['diff', /^(?:tingkat(?: kesulitan)?|level|kesulitan)$/],
    ['fmt', /^(?:format|tipe(?: soal)?|jenis soal)$/]
  ];
  function headKey(t) {
    const v = String(t || '').toLowerCase().replace(/[^a-z0-9#&/+]+/g, ' ').replace(/\s+/g, ' ').trim();
    const opt = /^(?:pilihan|opsi|option)? ?([a-h])$/.exec(v);
    if (opt) return 'opt' + opt[1].toUpperCase();
    const hit = HEAD_MAP.find(([, re]) => re.test(v));
    return hit ? hit[0] : null;
  }
  /** Sel tabel per baris (rowspan/colspan diratakan: sel gabungan berlaku untuk tiap baris yang dicakupnya). */
  function tableGrid(table) {
    const grid = [];
    const hold = [];
    Array.from(table.rows).forEach(tr => {
      const out = [];
      let col = 0;
      const carry = () => { while (hold[col] && hold[col].left > 0) { out[col] = hold[col].cell; hold[col].left--; col++; } };
      Array.from(tr.cells).forEach(td => {
        carry();
        const span = Math.max(1, Math.min(20, td.colSpan || 1));
        const rs = Math.max(1, Math.min(500, td.rowSpan || 1));
        for (let k = 0; k < span; k++) {
          out[col + k] = k ? null : td;
          hold[col + k] = rs > 1 ? { cell: k ? null : td, left: rs - 1 } : null;
        }
        col += span;
      });
      for (; col < hold.length; col++) if (hold[col] && hold[col].left > 0) { out[col] = hold[col].cell; hold[col].left--; }
      grid.push(out);
    });
    return grid;
  }
  /** Isi sel → baris { pre, html } per paragraf. Daftar bernomor: huruf (pilihan) atau angka. */
  function cellLines(el, olLetters) {
    const out = [];
    let buf = '';
    const push = (pre, h) => { const s = String(h || '').trim(); if (plainOf(s) || /<img/i.test(s)) out.push({ pre, html: s }); };
    const flush = () => { buf.split(/<br\s*\/?>/i).forEach(h => push('', h)); buf = ''; };
    Array.from(el.childNodes).forEach(n => {
      if (n.nodeType === 1 && /^(P|DIV|H[1-6]|BLOCKQUOTE|SECTION)$/.test(n.tagName)) {
        flush();
        if (n.querySelector(':scope > p, :scope > div, :scope > ol, :scope > ul, :scope > table')) cellLines(n, olLetters).forEach(x => out.push(x));
        else { buf = n.innerHTML; flush(); }
      } else if (n.nodeType === 1 && (n.tagName === 'OL' || n.tagName === 'UL')) {
        flush();
        Array.from(n.children).filter(li => li.tagName === 'LI').forEach((li, i) => {
          const clone = li.cloneNode(true);
          Array.from(clone.querySelectorAll('ol, ul')).forEach(x => x.remove());
          push(n.tagName === 'UL' ? '' : olLetters ? `${LETTERS[i] || '?'}. ` : `${i + 1}. `, clone.innerHTML);
        });
      } else if (n.nodeType === 1 && n.tagName === 'TABLE') { flush(); out.push({ pre: '', html: n.outerHTML }); }
      else if (n.nodeType === 1) buf += n.outerHTML;
      else if (n.nodeType === 3) buf += escText(n.nodeValue);
    });
    flush();
    return out.map(x => Object.assign(x, { text: (x.pre + plainOf(x.html)).trim() }));
  }
  const RE_KEY_CELL = /^\(?[A-Ha-h]\)?(?:\s*[,;&]\s*\(?[A-Ha-h]\)?)*\.?$|^(?:benar|salah|b|s)(?:\s*[,;]\s*(?:benar|salah|b|s))*$/i;
  /** Peta kolom dari baris judul, atau tebakan bentuk untuk tabel tanpa judul. */
  function tableColumns(grid) {
    const txt = (td) => (td ? plainOf(td.innerHTML) : '');
    for (let r = 0; r < Math.min(2, grid.length); r++) {
      const keys = grid[r].map(td => (td ? headKey(txt(td)) : null));
      if (keys.includes('q') && keys.filter(Boolean).length >= 2) return { keys, start: r + 1 };
    }
    // Tanpa judul: ≥ 2 baris, kolom 1 nomor, ≥ 3 kolom, ada kolom kunci (huruf saja) pada sebagian besar baris.
    const body = grid.filter(row => row.some(td => txt(td)));
    if (body.length < 2) return null;
    const width = Math.max(...body.map(r => r.length));
    if (width < 3 || body.filter(r => /^\d{1,3}[.)]?$/.test(txt(r[0]))).length < body.length * 0.8) return null;
    let keyCol = -1;
    for (let c = 2; c < width; c++) if (body.filter(r => RE_KEY_CELL.test(txt(r[c]))).length >= body.length * 0.6) { keyCol = c; break; }
    if (keyCol < 0) return null;
    const keys = [];
    for (let c = 0; c < width; c++) keys.push(c === 0 ? 'no' : c === 1 ? 'q' : c < keyCol ? 'opt' + LETTERS[c - 2] : c === keyCol ? 'key' : c === keyCol + 1 ? 'expl' : null);
    if (keys.filter(k => k && k.startsWith('opt')).length > LETTERS.length) return null;
    return { keys, start: 0 };
  }
  /**
   * Tabel soal → baris bertanda `role` yang dibaca langsung oleh parseLines
   * (q = awal soal, opt/optc = pilihan, key, expl, topic, subtopic, subtest, diff, fmt).
   * Teks baris tetap berlabel ("Kunci: B") agar terbaca juga oleh Analisis AI.
   * @returns {Array|null} null bila tabel ini bukan tabel soal (mis. tabel data di dalam soal).
   */
  function tableRows(table, lastNo) {
    const grid = tableGrid(table);
    const map = tableColumns(grid);
    if (!map) return null;
    const colOf = {};
    map.keys.forEach((k, i) => { if (k && colOf[k] == null) colOf[k] = i; });
    const out = [];
    let no = lastNo || 0;
    const line = (role, x, label, extra) => out.push(Object.assign({ role, pre: x.pre || '', html: x.html, text: (label ? label + ' ' : '') + x.text, tbl: true }, extra || {}));
    grid.slice(map.start).forEach(row => {
      const td = (k) => (colOf[k] == null ? null : row[colOf[k]]);
      const val = (k) => (td(k) ? plainOf(td(k).innerHTML) : '');
      const qLines = td('q') ? cellLines(td('q'), true) : [];
      if (!qLines.length) return;
      const nm = /^\d{1,3}/.exec(val('no'));
      const own = !nm && !qLines[0].pre ? RE_Q.exec(qLines[0].text) : null;     // "5. …" ditulis di sel soal
      no = nm ? Number(nm[0]) : own ? Number(own[1]) : no + 1;
      if (val('subtest')) line('subtest', { html: escText(val('subtest')), text: val('subtest') }, 'Subtest:', { value: val('subtest') });
      qLines.forEach((x, i) => {
        if (i) { out.push(Object.assign(x, { tbl: true })); return; }
        const html = own ? stripLead(x, RE_Q) : x.html;
        line('q', { html, text: plainOf(html) }, `${no}.`, { num: no });
      });
      ['topic', 'subtopic', 'diff', 'fmt', 'part'].forEach(k => {
        const v = val(k).slice(0, 80);
        if (v) line(k, { html: escText(v), text: v }, { topic: 'Materi:', subtopic: 'Sub Materi:', diff: 'Tingkat:', fmt: 'Format:', part: 'Bagian:' }[k], { value: v });
      });
      let nOpt = 0;
      const opt = (x, L) => { nOpt++; line('opt', { html: stripLead(x, RE_OPT), text: plainOf(stripLead(x, RE_OPT)) }, `${/^\s*\*/.test(x.text) ? '*' : ''}${L}.`); };
      LETTERS.forEach(L => {
        if (!td('opt' + L)) return;
        cellLines(td('opt' + L), false).forEach((x, i) => { if (i) line('optc', x, ''); else opt(x, L); });
      });
      if (td('opts')) {
        const ls = cellLines(td('opts'), true);
        const lettered = ls.some(x => RE_OPT.test(x.text));
        ls.forEach(x => {
          const m = RE_OPT.exec(x.text);
          if (!lettered) { if (nOpt < LETTERS.length) opt(x, LETTERS[nOpt]); }
          else if (m) opt(x, m[1].toUpperCase());
          else line('optc', x, '');
        });
      }
      ['keyexpl', 'key'].forEach(k => {
        if (!td(k)) return;
        cellLines(td(k), false).forEach((x, i) => line(i ? 'expl' : 'key', x, i ? '' : 'Kunci:'));
      });
      if (td('expl')) cellLines(td('expl'), false).forEach((x, i) => line('expl', x, i ? '' : 'Pembahasan:'));
    });
    return out.length ? out : null;
  }

  /** HTML dokumen Word → baris. Penomoran otomatis Word dibentuk ulang: daftar bernomor
   *  tingkat atas = nomor soal (berlanjut di seluruh dokumen), tingkat dalam = huruf pilihan. */
  function htmlToLines(html) {
    const box = document.createElement('div');
    box.innerHTML = RichText.sanitize(html);
    const lines = [];
    let qNo = 0;                       // nomor soal terakhir (manual maupun otomatis)
    const add = (pre, h) => {
      const text = (pre + plainOf(h)).trim();
      if (!pre) { const m = /^(\d{1,3})\s*[.)]\s/.exec(text); if (m) qNo = Number(m[1]); }
      if (text || /<img/i.test(h)) lines.push({ pre, html: h.trim(), text });
    };
    function list(el, depth) {
      let i = 0;
      Array.from(el.children).forEach(li => {
        if (li.tagName !== 'LI') return;
        const clone = li.cloneNode(true);
        Array.from(clone.querySelectorAll('ol, ul')).forEach(x => x.remove());
        const ordered = el.tagName === 'OL';
        const pre = !ordered ? '' : depth === 0 ? `${++qNo}. ` : `${LETTERS[i] || '?'}. `;
        i++;
        add(pre, clone.innerHTML);
        Array.from(li.children).forEach(c => { if (c.tagName === 'OL' || c.tagName === 'UL') list(c, depth + 1); });
      });
    }
    function walk(node) {
      Array.from(node.children).forEach(el => {
        const tag = el.tagName;
        if (tag === 'OL' || tag === 'UL') list(el, 0);
        else if (tag === 'TABLE') {
          const rows = tableRows(el, qNo);
          if (rows) { rows.forEach(l => { lines.push(l); if (l.role === 'q') qNo = l.num; }); return; }
          // Tabel data (bukan tata letak soal): dipertahankan utuh sebagai bagian soal/teks bacaan.
          const cellTexts = Array.from(el.querySelectorAll('td, th')).map(td => cellLines(td, false).map(x => x.text)).flat();
          const layout = cellTexts.some(x => RE_Q.test(x) || RE_OPT.test(x) || RE_KEY.test(x) || RE_EXPL.test(x)) ||
            Array.from(el.rows).every(tr => tr.cells.length === 2 && /^[A-Ha-h][.)]?$/.test(plainOf(tr.cells[0].innerHTML)));
          if (!layout) {
            const text = Array.from(el.rows).map(tr => Array.from(tr.cells).map(td => plainOf(td.innerHTML)).join(' | ')).join(' / ');
            if (text.replace(/[\s|/]/g, '') || /<img/i.test(el.innerHTML)) lines.push({ pre: '', html: el.outerHTML, text });
            return;
          }
          Array.from(el.rows).forEach(tr => {
            const tds = Array.from(tr.cells).filter(td => plainOf(td.innerHTML) || /<img/i.test(td.innerHTML));
            if (!tds.length) return;
            // Baris tabel 2 kolom "A | teks" dibaca sebagai pilihan; selain itu tiap sel dibaca per paragraf.
            if (tds.length === 2 && /^[A-Ha-h1-9][.)]?$/.test(plainOf(tds[0].innerHTML))) add(plainOf(tds[0].innerHTML).replace(/[.)]$/, '') + '. ', tds[1].innerHTML.trim());
            else tds.forEach(td => { if (td.querySelector(':scope > p, :scope > div, :scope > ol, :scope > ul, :scope > table, :scope > h1, :scope > h2, :scope > h3, :scope > h4')) walk(td); else td.innerHTML.split(/<br\s*\/?>/i).forEach(p => add('', p)); });
          });
        } else if (/^(DIV|SECTION|BLOCKQUOTE)$/.test(tag)) walk(el);
        else {
          // Paragraf dengan <br>: tiap baris dipisah (pilihan sering ditulis dengan Shift+Enter).
          const parts = el.innerHTML.split(/<br\s*\/?>/i);
          parts.forEach(p => add('', p));
        }
      });
    }
    walk(box);
    return lines;
  }
  /** Teks datar (PDF/tempel/.txt) → baris. */
  const textToLines = (text) => String(text || '').replace(/\r\n?/g, '\n').split('\n')
    .map(t => t.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim()).filter(Boolean)
    .map(t => ({ pre: '', html: escText(t), text: t }));

  let pdfjsPromise = null;
  function loadPdfjs() {
    if (pdfjsPromise) return pdfjsPromise;
    pdfjsPromise = import(PDFJS_BASE + 'pdf.min.mjs').then(m => {
      m.GlobalWorkerOptions.workerSrc = PDFJS_BASE + 'pdf.worker.min.mjs';
      return m;
    }).catch(() => {
      pdfjsPromise = null;
      throw new Error('Pembaca PDF (pdf.js) tidak dapat dimuat dari internet. Periksa koneksi, atau simpan dokumen sebagai Word (.docx) lalu impor lagi.');
    });
    return pdfjsPromise;
  }
  async function pdfToLines(file, onProgress) {
    const pdfjs = await loadPdfjs();
    const data = new Uint8Array(await file.arrayBuffer());
    let doc;
    try { doc = await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true }).promise; }
    catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'PDF ini dikunci kata sandi. Buka kuncinya terlebih dahulu.' : 'Berkas PDF tidak dapat dibaca.'); }
    const pages = Math.min(doc.numPages, MAX_PAGES);
    let text = '';
    for (let p = 1; p <= pages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      // Kelompokkan potongan teks per baris berdasarkan posisi vertikal.
      const rows = [];
      tc.items.forEach(it => {
        if (!it.str) { if (it.hasEOL && rows.length) rows[rows.length - 1].eol = true; return; }
        const y = Math.round(it.transform[5]);
        let row = rows.find(r => Math.abs(r.y - y) <= 2.5);
        if (!row) { row = { y, parts: [] }; rows.push(row); }
        row.parts.push({ x: it.transform[4], s: it.str, w: it.width || 0 });
      });
      rows.sort((a, b) => b.y - a.y).forEach(r => {
        r.parts.sort((a, b) => a.x - b.x);
        let line = '', end = null;
        r.parts.forEach(pt => { if (end != null && pt.x - end > 1.5 && !/\s$/.test(line) && !/^\s/.test(pt.s)) line += ' '; line += pt.s; end = pt.x + pt.w; });
        text += line + '\n';
      });
      text += '\n';
      if (onProgress) onProgress(p, pages);
    }
    if (!text.replace(/\s/g, '')) throw new Error('PDF ini tidak memiliki lapisan teks (hasil pindai/foto). Gunakan PDF hasil ekspor Word, atau ketik ulang/OCR terlebih dahulu.');
    return { lines: textToLines(text), pages, totalPages: doc.numPages };
  }
  async function readFile(file, onProgress) {
    if (!file) throw new Error('Pilih berkas terlebih dahulu.');
    if (file.size > MAX_FILE) throw new Error('Berkas lebih dari 25 MB. Pecah dokumen menjadi beberapa bagian.');
    const name = String(file.name || '').toLowerCase();
    if (/\.pdf$/.test(name) || file.type === 'application/pdf') return Object.assign({ kind: 'PDF' }, await pdfToLines(file, onProgress));
    if (/\.docx$/.test(name)) {
      const res = await Office.docxToHtml(file, { image: (blob) => Editor.compressImage(blob, { maxW: 800 }) });
      return { kind: 'Word', lines: htmlToLines(res.html), warnings: res.warnings || [] };
    }
    if (/\.doc$/.test(name)) throw new Error('Format .doc lama belum didukung. Buka di Word lalu "Simpan sebagai" .docx.');
    if (/\.(txt|md)$/.test(name) || /^text\//.test(file.type)) return { kind: 'Teks', lines: textToLines(await file.text()) };
    throw new Error('Gunakan berkas PDF, Word (.docx), atau teks (.txt).');
  }

  /* ------------------------------------------------------------------
   * 2a. Analisis pola penomoran (tanpa AI)
   * ----------------------------------------------------------------*/
  const RE_Q = /^(?:soal\s*(?:no\.?|nomor)?\s*)?(\d{1,3})\s*[.)\]:]\s*/i;
  const RE_OPT = /^\*?\s*[([]?([A-Ha-h])\s*[.)\]:]\s+/;
  const RE_OPT_INLINE = /(?:^|\s)\(?([A-Ha-h])[.)]\s+/g;
  const RE_KEY = /^(?:kunci(?:\s*jawaban)?|jawaban(?:\s*(?:yang\s*)?benar)?|jwb|answer|ans)(?:\s*[:=.-]\s*|\s+|$)(.*)$/i;
  const RE_KEY_HEAD = /^(?:kunci\s*jawaban|answer\s*key|daftar\s*kunci(?:\s*jawaban)?)\s*:?\s*$/i;
  const isKeyHead = (t) => RE_KEY_HEAD.test(t) || /^KUNCI\s*:?$/.test(t);
  const RE_EXPL = /^(?:pembahasan|penjelasan|solusi|alasan|cara(?:\s*penyelesaian)?)\s*(?:[:=.\-–]\s*|$)(.*)$/i;
  const RE_DIFF = /^(?:tingkat(?:\s*kesulitan)?|level|kesulitan)\s*[:=]\s*(mudah|sedang|sulit|hots)\b/i;
  const RE_MARK = /^\s*\*\s*|\s*\*\s*$|\s*\((?:benar|kunci|jawaban)\)\s*$/i;
  /* Teks bacaan: "Bacalah teks berikut untuk menjawab soal nomor 1–3", "Teks 2", "Wacana I: Banjir". */
  const RE_PSG_HEAD = /^(?:bacalah|baca(?:lah)?|cermatilah|cermati|perhatikan(?:lah)?|simaklah|amatilah|amati)\b.{0,140}\b(?:teks|bacaan|wacana|paragraf|kutipan|cerita|cerpen|puisi|artikel|berita|grafik|tabel|diagram|gambar|informasi|data|ilustrasi|dialog|percakapan|iklan|surat)\b/i;
  const RE_PSG_TITLE = /^(?:teks|bacaan|wacana|stimulus)(?:\s+(?:\d{1,2}|[ivx]{1,4}|[a-e]))?\s*(?:[:.\-–—]\s*.{0,90})?$/i;
  const RE_PSG_RANGE = /(?:nomor|no\.?|soal)\s*(\d{1,3})\s*(?:[-–—]|s\.?\s?d\.?|sampai(?:\s+dengan)?|hingga|dan)\s*(?:nomor\s*|no\.?\s*)?(\d{1,3})/i;
  /* Bagian pembahasan terpisah: judul "Pembahasan" / "Kunci dan Pembahasan" lalu "1. …", "2. …". */
  const RE_EXPL_HEAD = /^(?:(?:kunci(?:\s*jawaban)?|jawaban)\s*(?:dan|&|\+|\/)\s*)?(?:pembahasan|penjelasan|solusi)(?:\s*(?:soal|jawaban|lengkap))?(?:\s*(?:dan|&|\+|\/)\s*kunci(?:\s*jawaban)?)?\s*:?$/i;
  /* "Pembahasan no. 3: …" / "Pembahasan soal 3 …" */
  const RE_EXPL_NUM = /^(?:pembahasan|penjelasan|solusi)\s*(?:(?:soal\s*)?(?:no\.?|nomor)\s*|soal\s+)(\d{1,3})\s*[:.)\-–]?\s*/i;
  /* Nomor entri di bagian pembahasan: "1.", "1)", "No. 1", "Nomor 1:", "Soal 1". */
  const RE_SEC_NUM = /^(?:(?:soal\s*)?(?:no\.?|nomor)\s*(\d{1,3})\s*[.)\]:\-–]?\s*|soal\s+(\d{1,3})\s*[.)\]:\-–]?\s*|(\d{1,3})\s*[.)\]:\-–]\s*)/i;
  const secNum = (t) => { const m = RE_SEC_NUM.exec(t); return m ? Number(m[1] || m[2] || m[3]) : null; };
  /* Kunci di awal entri pembahasan: "A. Karena …", "(B) …", "Jawaban: C …". */
  const RE_SEC_KEY = /^(?:(?:kunci|jawaban)(?:\s*(?:yang\s*)?benar)?\s*[:=]?\s*)?\(?([A-Ha-h])\)?(?:\s*[.):]\s*|\s*[-–—]\s*|\s+(?=(?:karena|sebab|jadi|maka)\b)|$)/i;
  /* Materi & Sub Materi: "Materi: Barisan", "Bab 2 – Fungsi", "Sub Materi: Deret Geometri". */
  const RE_SUBTOPIC = /^sub\s*-?\s*(?:materi|topik|bab)\s*[:\-–.]\s*(.{1,80})$/i;
  const RE_TOPIC = /^(?:materi(?:\s*pokok)?|topik|bab|pokok\s*bahasan)(?:\s+(?:\d{1,2}|[ivx]{1,4}))?\s*[:\-–.]\s*(.{1,80})$/i;
  /* Bagian wajib Literasi Ilmu Pengetahuan: judul "Saintek", "Bagian Soshum", "Bagian: Saintek". */
  const RE_PART = /^(?:bagian\s*[:\-–.]?\s*)?(saintek|soshum)(?:\s*\([^)]{0,40}\))?\s*:?$/i;
  /* Kunci/pembahasan di baris yang sama dengan soal atau pilihan ("… D. 24 Kunci: B Pembahasan: …"). */
  const RE_TAIL = /(?:^|\s)\(?\s*(kunci(?:\s*jawaban)?|jawaban(?:\s*(?:yang\s*)?benar)?|jwb|answer|pembahasan|penjelasan|solusi)\s*[:=]\s*/gi;
  const cleanName = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/[.:;,]+$/, '').trim().slice(0, 80);
  const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  /** Pisahkan "isi … Kunci: B Pembahasan: …" → { body, key, expl }; null bila tidak ada penanda. */
  function splitTail(s) {
    const marks = [];
    let m;
    RE_TAIL.lastIndex = 0;
    while ((m = RE_TAIL.exec(s))) marks.push({ i: m.index, end: m.index + m[0].length, expl: /^(?:pembahasan|penjelasan|solusi)/i.test(m[1]) });
    if (!marks.length) return null;
    const body = s.slice(0, marks[0].i).trim();
    if (!body) return null;
    const seg = (k) => s.slice(marks[k].end, k + 1 < marks.length ? marks[k + 1].i : undefined).trim();
    let key = null, expl = null;
    const e = marks.findIndex(x => x.expl);
    const k0 = marks.findIndex(x => !x.expl);
    if (k0 >= 0 && (e < 0 || k0 < e)) key = seg(k0);
    if (e >= 0) {
      expl = s.slice(marks[e].end).trim();
      // "Pembahasan: … Kunci: B" (kunci pendek di ujung) → pisahkan kuncinya.
      const last = marks[marks.length - 1];
      if (key == null && !last.expl && marks.length - 1 > e && s.slice(last.end).trim().length <= 20) {
        key = s.slice(last.end).trim();
        expl = s.slice(marks[e].end, last.i).trim();
      }
    }
    return { body, key, expl };
  }
  /**
   * Indeks baris judul bagian pembahasan terpisah. Sebuah judul "Pembahasan" dianggap bagian
   * tersendiri bila sesudahnya hanya ada entri bernomor milik soal yang sudah muncul (bukan soal
   * baru) dan entri itu mencakup sebagian berarti soalnya. Judul "Pembahasan" di dalam satu soal
   * (diikuti soal berikutnya yang bernomor lebih besar) tetap dibaca sebagai pembahasan soal itu.
   */
  function findExplHeads(lines) {
    const heads = new Set();
    const seen = new Set();
    let max = 0;
    lines.forEach((l, i) => {
      const t = l.text.trim();
      if (!l.tbl && seen.size && RE_EXPL_HEAD.test(t)) {
        const after = [];
        for (let j = i + 1; j < lines.length; j++) {
          const u = lines[j].text.trim();
          if (lines[j].role === 'q' || subtestFromHeading(u) || RE_EXPL_HEAD.test(u) || isKeyHead(u)) break;
          const n = secNum(u);
          if (n != null) after.push(n);
        }
        const hit = new Set(after.filter(n => seen.has(n)));
        if (after.length && after.every(n => n <= max) && (hit.size >= 2 || seen.size === 1) && hit.size >= seen.size * 0.2) heads.add(i);
      }
      const q = l.role === 'q' ? l.num : (RE_Q.exec(t) || [])[1];
      if (q != null) { seen.add(Number(q)); max = Math.max(max, Number(q)); }
    });
    return heads;
  }

  /** Hapus penanda di depan baris (nomor/huruf) dari HTML tanpa merusak format. */
  function stripLead(line, re) {
    const m = re.exec(line.text);
    if (!m) return line.html;
    if (line.pre && m[0].length <= line.pre.length) return line.html;
    const box = document.createElement('div');
    box.innerHTML = line.html;
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      const mm = re.exec(n.nodeValue.replace(/^\s+/, ''));
      if (mm) n.nodeValue = n.nodeValue.replace(/^\s+/, '').slice(mm[0].length);
      break;
    }
    return box.innerHTML.trim();
  }
  function subtestFromHeading(t) {
    if (t.length > 70 || RE_Q.test(t) || RE_OPT.test(t)) return null;
    const clean = t.toLowerCase().replace(/^(?:subtes(?:t)?|bagian|tes|materi)\s*[:\-.]?\s*/, '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    const hit = DB.SUBTESTS.find(s => {
      const names = [s.name.toLowerCase().replace(/\s*\(.*\)\s*$/, '').trim(), s.short.toLowerCase(), s.code.toLowerCase(), s.name.toLowerCase().replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()];
      return names.includes(clean);
    });
    return hit ? hit.name : null;
  }
  /** "1. A 2. C 3. B,D" / "1-A" / "1) Benar" → { 1: 'A', … } */
  function keyPairs(t) {
    const out = {};
    const re = /(\d{1,3})\s*[.)\-:=]?\s*((?:[A-Ha-h](?:\s*[,&]\s*[A-Ha-h])*)(?![A-Za-z])|benar|salah)/gi;
    let m, n = 0;
    while ((m = re.exec(t))) { out[Number(m[1])] = m[2].replace(/\s+/g, ''); n++; }
    return n ? out : null;
  }
  function splitInlineOptions(text) {
    const marks = [];
    let m;
    RE_OPT_INLINE.lastIndex = 0;
    while ((m = RE_OPT_INLINE.exec(text))) marks.push({ i: m.index + (m[0].match(/^\s/) ? 1 : 0), L: m[1].toUpperCase(), len: m[0].trim().length });
    // Harus berurutan A, B, C… minimal dua penanda.
    const seq = [];
    marks.forEach(mk => { if (mk.L === LETTERS[seq.length]) seq.push(mk); });
    if (seq.length < 2) return null;
    const head = text.slice(0, seq[0].i).trim();
    const opts = seq.map((mk, k) => text.slice(mk.i + mk.len, k + 1 < seq.length ? seq[k + 1].i : undefined).trim());
    return { head, opts };
  }

  /**
   * Baris → draf soal mentah. Selain pola soal biasa, dibaca juga:
   *  - tabel soal (baris bertanda `role`, lihat tableRows),
   *  - kunci & pembahasan sebaris dengan soal/pilihan ("D. 24 Kunci: B Pembahasan: …"),
   *  - "Jawaban: A karena …" → kunci A + pembahasan,
   *  - bagian pembahasan terpisah di akhir (per nomor), juga "Pembahasan no. 3: …",
   *  - judul/keterangan Materi & Sub Materi.
   */
  function parseLines(lines) {
    const items = [];
    const keyMap = {};
    const passages = [];
    const entries = [];                 // pembahasan terpisah { num, head, html, key }
    const sectionLines = new Set();     // baris bagian pembahasan (tidak dikirim ke AI sebagai soal)
    const explHeads = findExplHeads(lines);
    // "Materi:" sebelum soal pertama = judul untuk soal-soal sesudahnya; bila baru muncul
    // sesudah soal pertama = keterangan soal yang sedang dibaca.
    const isTopicLine = (t) => RE_SUBTOPIC.test(t) || RE_TOPIC.test(t);
    const firstQ = lines.findIndex(l => l.role === 'q' || RE_Q.test(l.text.trim()));
    const firstTp = lines.findIndex(l => !l.role && isTopicLine(l.text.trim()));
    const topicMeta = firstTp >= 0 && firstQ >= 0 && firstTp > firstQ;
    let cur = null, part = 'text', keySection = false, explSec = null;
    let subject = null, difficulty = null, topic = '', subtopic = '', secPart = '', maxNum = 0;
    let psg = null;          // teks bacaan yang sedang dibaca (sebelum soal pertamanya)
    let linkPsg = null;      // teks bacaan untuk soal-soal berikutnya
    const preamble = [];
    const appendHtml = (a, b) => (a ? a + '<br>' + b : b);
    const full = (line) => (line.pre ? escText(line.pre) : '') + line.html;
    const finish = () => { if (cur) items.push(cur); cur = null; };
    const isPsgTitle = (t) => t.length <= 100 && RE_PSG_TITLE.test(t) && !/[?]$/.test(t);
    const startItem = (num, lineNo) => {
      finish();
      psg = null;
      if (linkPsg && linkPsg.to && (num < linkPsg.from || num > linkPsg.to)) linkPsg = null;
      cur = { num, subject, difficulty, topic, subtopic, part: secPart, format: '', text: '', options: [], key: '', expl: '', marked: -1, line: lineNo, psg: linkPsg ? linkPsg.uid : null };
      if (linkPsg) linkPsg.nums.push(num);
      maxNum = Math.max(maxNum, num);
      part = 'text';
    };
    const addExpl = (html) => { if (html) cur.expl = appendHtml(cur.expl, html); part = 'expl'; };
    /** "B", "A, C", "A dan C", "B. 20 karena …", "Benar", "56 karena …" → kunci; sisanya pembahasan. */
    const setKey = (raw) => {
      let k = String(raw || '').trim();
      let rest = '';
      const lab = /\s*[.;,]?\s*(?:pembahasan|penjelasan|alasan|solusi)\s*[:=\-–]\s*/i.exec(k);
      if (lab && lab.index > 0) { rest = k.slice(lab.index + lab[0].length).trim(); k = k.slice(0, lab.index).trim(); }
      const lm = /^\(?([A-Ha-h](?:\s*(?:[,;&]|\bdan\b|\bserta\b)\s*[A-Ha-h])*)\)?(?=[.):\s]|$)/i.exec(k);
      if (lm) {
        const letters = lm[1].replace(/\s*(?:\bdan\b|\bserta\b|[;&])\s*/gi, ',').replace(/\s+/g, '');
        let after = k.slice(lm[0].length).replace(/^[\s.):\-–—,]+/, '').trim();
        // "B. 20" hanya mengulang isi pilihan B → bukan pembahasan.
        const oi = LETTERS.indexOf(letters.toUpperCase());
        const ot = oi >= 0 && cur.options[oi] ? plainOf(cur.options[oi]).toLowerCase() : '';
        if (after && ot) {
          const a = after.toLowerCase();
          if (a.startsWith(ot)) after = after.slice(ot.length).replace(/^[\s.,;:\-–—]+/, '').trim();
          else if (ot.startsWith(a)) after = '';
        }
        cur.key = letters;
        rest = [capFirst(after), rest].filter(Boolean).join(' ');
      } else {
        const why = /^(.{1,60}?)\s*[,.;]?\s+((?:karena|sebab)\s+.+)$/i.exec(k);
        if (why) { cur.key = why[1].trim(); rest = [capFirst(why[2].trim()), rest].filter(Boolean).join(' '); }
        else cur.key = k;
      }
      if (rest) addExpl(escText(rest));
      else part = cur.key ? 'after' : 'key';
    };
    const addOption = (html, text) => {
      if (/^\s*\*/.test(text)) cur.marked = cur.options.length;
      if (RE_MARK.test(plainOf(html))) { cur.marked = cur.options.length; html = html.replace(/^\s*\*\s*/, '').replace(/\s*\*\s*$/, '').replace(/\s*\((?:benar|kunci|jawaban)\)\s*$/i, ''); }
      cur.options.push(html);
      part = 'opt';
    };
    const applyTail = (tail) => { if (tail.key) setKey(tail.key); if (tail.expl) addExpl(escText(tail.expl)); };
    /** Isi baris awal soal (nomor sudah dibuang): pilihan, kunci, & pembahasan sebaris dipisahkan. */
    const fillStart = (html) => {
      const tail = /<img|<table/i.test(html) ? null : splitTail(plainOf(html));
      if (tail) html = escText(tail.body);
      const inl = splitInlineOptions(plainOf(html));
      if (inl && inl.opts.length >= 2) { html = escText(inl.head); cur.options = inl.opts.map(escText); part = 'opt'; }
      cur.text = html;
      if (tail) applyTail(tail);
    };
    const openSection = (lineNo) => { finish(); keySection = false; psg = null; linkPsg = null; explSec = { head: lineNo, max: maxNum, cur: null }; sectionLines.add(lineNo); };
    /** Entri bagian pembahasan: "1. A. Karena …" → kunci A + pembahasan. */
    const RE_BS_LEAD = /^(benar|salah)\b[\s.,:;\-–—]*/i;
    const sectionEntry = (num, line, re) => {
      const html0 = re ? stripLead(line, re) : line.html;
      const text = plainOf(html0);
      const e = { num, head: explSec.head, html: html0, key: '' };
      const km = RE_SEC_KEY.exec(text);
      const bs = km ? null : RE_BS_LEAD.exec(text);
      if (km) { e.key = km[1].toUpperCase(); e.html = stripLead({ text, html: html0 }, RE_SEC_KEY); }
      else if (bs) { e.key = capFirst(bs[1].toLowerCase()); e.html = stripLead({ text, html: html0 }, RE_BS_LEAD); }
      e.html = e.html.trim();
      if (!/^</.test(e.html)) e.html = capFirst(e.html);
      entries.push(e);
      explSec.cur = e;
    };
    function roleLine(line, lineNo) {
      keySection = false;
      explSec = null;
      const v = line.value != null ? String(line.value) : plainOf(line.html);
      if (line.role === 'subtest') {
        const s = resolveSubtestName(v, '') || (DB.subtestByName(v) ? v : '');
        if (s && s !== subject) { subject = s; topic = ''; subtopic = ''; secPart = ''; }
        return;
      }
      if (line.role === 'q') { startItem(line.num, lineNo); fillStart(line.html); return; }
      if (!cur) return;
      if (line.role === 'opt') addOption(line.html, line.text);
      else if (line.role === 'optc') { if (cur.options.length) cur.options[cur.options.length - 1] = appendHtml(cur.options[cur.options.length - 1], full(line)); else cur.text = appendHtml(cur.text, full(line)); }
      else if (line.role === 'key') setKey(plainOf(line.html));
      else if (line.role === 'expl') addExpl(full(line));
      else if (line.role === 'topic') cur.topic = cleanName(v);
      else if (line.role === 'subtopic') cur.subtopic = cleanName(v);
      else if (line.role === 'diff') { const d = /hots/i.test(v) ? 'sulit' : v.trim().toLowerCase(); if (DB.DIFFICULTIES.includes(d)) cur.difficulty = d; }
      else if (line.role === 'fmt') cur.format = v.trim();
      else if (line.role === 'part') cur.part = v.trim();
    }

    /** Baris bernomor ini punya pilihan/kunci sendiri (berarti soal), sebelum baris bernomor berikutnya.
     *  Baris kunci hanya dihitung bila soal yang sedang dibaca sudah berkunci (bila belum, kunci itu miliknya). */
    function ownAnswers(i, keyCounts) {
      const inl = splitInlineOptions(lines[i].text.replace(RE_Q, ''));
      if (inl && inl.opts.length >= 2) return true;
      for (let j = i + 1; j < Math.min(lines.length, i + 40); j++) {
        const u = lines[j].text.trim();
        if (lines[j].role || RE_Q.test(u)) return false;
        if (RE_OPT.test(u) || (keyCounts && RE_KEY.test(u))) return true;
      }
      return false;
    }
    function sameNumLater(i, num) {
      // Berhenti di bagian kunci/pembahasan terpisah & judul subtest: nomor di sana bukan soal.
      for (let j = i + 1; j < Math.min(lines.length, i + 80); j++) {
        const u = lines[j].text.trim();
        if (explHeads.has(j) || isKeyHead(u) || subtestFromHeading(u)) return false;
        const m = RE_Q.exec(u);
        if (m && Number(m[1]) === num) return true;
      }
      return false;
    }

    lines.forEach((line, lineNo) => {
      const t = line.text.trim();
      if (!t && !/<img/i.test(line.html)) { if (psg && psg.html) psg.html += '<p></p>'; return; }
      if (line.role) { roleLine(line, lineNo); return; }
      if (isKeyHead(t)) { keySection = true; explSec = null; psg = null; linkPsg = null; return; }
      if (keySection) {
        const pairs = keyPairs(t);
        if (pairs) {
          const nums = Object.keys(pairs);
          const qn = nums.length === 1 ? secNum(t) : null;
          // "1. A. Karena …" di bawah judul Kunci Jawaban → kunci sekaligus pembahasan.
          if (qn != null && String(qn) === nums[0] && plainOf(stripLead(line, RE_SEC_NUM)).length > String(pairs[qn]).length + 12) {
            openSection(lineNo);
            explSec.max = Math.max(explSec.max, qn);
            sectionEntry(qn, line, RE_SEC_NUM);
            return;
          }
          Object.assign(keyMap, pairs);
          return;
        }
        keySection = false;
      }
      const st = subtestFromHeading(t);
      if (st) { finish(); subject = st; topic = ''; subtopic = ''; secPart = ''; psg = null; linkPsg = null; explSec = null; return; }
      const pm = RE_PART.exec(t);
      if (pm) { finish(); secPart = pm[1].toLowerCase(); psg = null; linkPsg = null; return; }
      if (explHeads.has(lineNo)) { openSection(lineNo); return; }
      if (explSec) {
        const n = secNum(t);
        if (n != null && n > explSec.max) explSec = null;          // soal baru sesudah bagian pembahasan
        else {
          sectionLines.add(lineNo);
          const en = RE_EXPL_NUM.exec(t);
          const e = explSec.cur;
          if (en) sectionEntry(Number(en[1]), line, RE_EXPL_NUM);
          else if (n != null && (!e || n > e.num)) sectionEntry(n, line, RE_SEC_NUM);
          else if (e) {
            const km = RE_KEY.exec(t);
            const lm = km && !e.key ? /^\(?([A-Ha-h])\)?(?:[.):\s]+|$)(.*)$/.exec(km[1].trim()) : null;
            if (lm) { e.key = lm[1].toUpperCase(); if (lm[2].trim()) e.html = appendHtml(e.html, escText(capFirst(lm[2].trim()))); }
            else e.html = appendHtml(e.html, full(line));
          } else preamble.push(t);
          return;
        }
      }
      const en = RE_EXPL_NUM.exec(t);
      if (en && cur) {
        const n = Number(en[1]);
        if (n === cur.num) { addExpl(stripLead(line, RE_EXPL_NUM)); return; }
        if (n <= maxNum) { openSection(lineNo); sectionEntry(n, line, RE_EXPL_NUM); return; }
      }
      const tpSub = RE_SUBTOPIC.exec(t);
      const tpMain = tpSub ? null : RE_TOPIC.exec(t);
      if (tpSub || tpMain) {
        const v = cleanName((tpSub || tpMain)[1]);
        if (topicMeta && cur) { if (tpSub) cur.subtopic = v; else cur.topic = v; }
        else if (tpSub) subtopic = v;
        else { topic = v; subtopic = ''; }
        return;
      }
      const qm = RE_Q.exec(t);
      // Awal teks bacaan. Kalimat "Perhatikan … berikut" di tengah soal tetap bagian soal,
      // kecuali menyebut rentang nomor soal atau berupa judul "Teks 1".
      if (!qm && !(psg && psg.html)) {
        const range = RE_PSG_RANGE.exec(t);
        const cue = RE_PSG_HEAD.test(t) || (range && /\b(?:teks|bacaan|wacana|stimulus|grafik|tabel|diagram|informasi|kutipan)\b/i.test(t) && t.length <= 200);
        const head = cue && (range || !cur || part !== 'text' || cur.options.length);
        if (head || (isPsgTitle(t) && (!cur || part !== 'text' || cur.options.length || range))) {
          finish();
          if (psg && !psg.html && isPsgTitle(t)) { psg.title = t.replace(/[:.]\s*$/, ''); return; }
          psg = { uid: 'p' + (passages.length + 1), title: isPsgTitle(t) ? t.replace(/[:.]\s*$/, '') : '', intro: isPsgTitle(t) ? '' : t,
            html: '', from: range ? Number(range[1]) : null, to: range ? Number(range[2]) : null, subject, nums: [], line: lineNo };
          if (psg.from && psg.to && psg.to < psg.from) { const x = psg.from; psg.from = psg.to; psg.to = x; }
          passages.push(psg);
          linkPsg = psg;
          return;
        }
      }
      if (psg && !qm && !cur) {
        // Baris pendek tanpa tanda baca akhir tepat sesudah petunjuk ("Hutan Mangrove") = judul teks.
        const titleLike = isPsgTitle(t) || (psg.intro && t.length <= 70 && t.split(/\s+/).length <= 9 &&
          !/[.,;:!?…"')\]]$/.test(t) && /^[A-Z0-9"'“]/.test(t) && !RE_OPT.test(t));
        if (!psg.html && !psg.title && titleLike) { psg.title = t.replace(/[:.]\s*$/, ''); return; }
        psg.html = appendHtml(psg.html, full(line));
        return;
      }
      if (psg && qm && psg.from && Number(qm[1]) !== psg.from && !cur) {
        // Paragraf bernomor di dalam teks bacaan (bukan soal pertama rentangnya).
        psg.html = appendHtml(psg.html, full(line));
        return;
      }
      const dm = RE_DIFF.exec(t);
      if (dm) { const v = dm[1].toLowerCase() === 'hots' ? 'sulit' : dm[1].toLowerCase(); if (cur) cur.difficulty = v; else difficulty = v; return; }
      if (qm) {
        const num = Number(qm[1]);
        // Daftar bernomor di dalam soal (mis. pernyataan 1, 2, 3) bukan soal baru.
        const inner = cur && !cur.options.length && !cur.key && (num <= 1 || num < cur.num || num > cur.num + 3) && cur.num;
        // Langkah bernomor di dalam pembahasan ("1. Hitung …") bukan soal baru: tanpa pilihan/kunci sendiri,
        // dan nomornya tidak lebih besar dari soal ini atau soal bernomor itu baru muncul sesudahnya.
        if (cur && part === 'expl' && !ownAnswers(lineNo, !!cur.key) && (num <= cur.num || sameNumLater(lineNo, num))) { cur.expl = appendHtml(cur.expl, full(line)); return; }
        if (!inner) {
          startItem(num, lineNo);
          fillStart(stripLead(line, RE_Q));
          return;
        }
      }
      if (!cur) { preamble.push(t); return; }
      const om = RE_OPT.exec(t);
      if (om && (part !== 'expl' || LETTERS.indexOf(om[1].toUpperCase()) === cur.options.length)) {
        const tail = /<img|<table/i.test(line.html) ? null : splitTail(t);
        const src = tail ? { pre: '', text: tail.body, html: escText(tail.body) } : line;
        const inl = splitInlineOptions(src.text);
        if (inl && inl.opts.length >= 2 && !inl.head) inl.opts.forEach(o => cur.options.push(escText(o)));
        else addOption(stripLead(src, RE_OPT), src.text);
        part = 'opt';
        if (tail) applyTail(tail);
        return;
      }
      const km = RE_KEY.exec(t);
      if (km && !RE_EXPL_HEAD.test(t)) { setKey(km[1]); return; }
      const eh = RE_EXPL_HEAD.test(t);
      const em = eh ? null : RE_EXPL.exec(t);
      if (eh || em) { addExpl(em && em[1] ? escText(em[1]) : ''); return; }
      // Judul bagian lain berhuruf kapital ("BAGIAN B") sesudah kunci/pembahasan menutup soal ini.
      if ((part === 'expl' || part === 'after') && t.length <= 50 && /^[A-Z0-9 .:&\-–()/]+$/.test(t) && /[A-Z]{3}/.test(t) && !/[.!?]$/.test(t)) { finish(); preamble.push(t); return; }
      if (part === 'key') { setKey(t); return; }
      if (part === 'opt' && cur.options.length) cur.options[cur.options.length - 1] = appendHtml(cur.options[cur.options.length - 1], full(line));
      else if (part === 'expl' || part === 'after') { cur.expl = appendHtml(cur.expl, full(line)); part = 'expl'; }
      else cur.text = appendHtml(cur.text, full(line));
    });
    finish();
    // Pembahasan terpisah → soal bernomor sama yang muncul sebelum bagian itu; nomor yang berulang
    // (penomoran ulang per subtest) dipasangkan berurutan.
    const explMap = {};
    const secKeys = {};
    let explCount = 0;
    entries.forEach(e => {
      const it = items.find(x => x.num === e.num && x.line < e.head && !x.secDone);
      if (!it) return;
      it.secDone = true;
      const html = e.html.replace(/^(?:<br>)+|(?:<br>)+$/g, '');
      if (plainOf(html) || /<img/i.test(html)) {
        it.expl = it.expl ? it.expl + '<br>' + html : html;
        if (explMap[e.num] == null) explMap[e.num] = plainOf(html);
        explCount++;
      }
      if (e.key) { if (!it.key) it.key = e.key; if (secKeys[e.num] == null) secKeys[e.num] = e.key; }
    });
    items.forEach(it => {
      delete it.secDone;
      if (!it.key && keyMap[it.num]) it.key = keyMap[it.num];
      if (!it.key && it.marked >= 0) it.key = LETTERS[it.marked];
    });
    // Teks tanpa soal dibuang; judul bawaan dari kalimat pengantar atau nomor soalnya.
    const used = passages.filter(p => p.nums.length && (plainOf(p.html) || /<img|<table/i.test(p.html)));
    used.forEach((p, i) => {
      p.html = p.html.replace(/(<br>)+$/, '').replace(/^(<br>)+/, '');
      if (!p.title) p.title = `Teks ${i + 1}`;
      p.noRange = !p.from;
    });
    const ok = new Set(used.map(p => p.uid));
    items.forEach(it => { if (it.psg && !ok.has(it.psg)) it.psg = null; });
    // aiKeys: kunci untuk Analisis AI (daftar kunci + kunci di bagian pembahasan).
    return { items, keyMap, aiKeys: Object.assign({}, secKeys, keyMap), preamble, passages: used, explMap, explCount, sectionLines };
  }

  /* ------------------------------------------------------------------
   * 2b. Draf → soal Bank Soal
   * ----------------------------------------------------------------*/
  let seq = 0;
  /** Draf pola penomoran → { q, issues }. */
  function patternDraft(it, d) {
    const keyTokens = String(it.key || '').split(/[,;|/ ]+/).filter(Boolean);
    let format = BankTools.inferFormat(it.key, it.options.length);
    if (it.options.length >= 2 && keyTokens.length === it.options.length && keyTokens.every(k => /^(b|s|benar|salah)$/i.test(k))) format = 'Benar/Salah Majemuk';
    if (!it.options.length && !it.key) format = 'Esai';
    if (it.format) format = resolveFmt(it.format);          // kolom "Format" pada tabel soal
    const row = {
      Subtest: it.subject || d.subtest || '', Format: format, Tingkat: it.difficulty || d.difficulty || 'sedang',
      Materi: it.topic || d.topic || '', 'Sub Materi': it.topic ? (it.subtopic || '') : (it.subtopic || d.subtopic || ''),
      Bagian: it.part || '',
      Pertanyaan: it.text, Kunci: format === 'Benar/Salah Majemuk' ? keyTokens.join('; ') : it.key, Pembahasan: it.expl
    };
    it.options.slice(0, LETTERS.length).forEach((o, i) => { row[LETTERS[i]] = o; });
    const res = BankTools.rowToQuestion(row, { subtest: d.subtest });
    if (res.question && it.psg) res.question._psg = it.psg;
    const issues = [];
    if (it.options.length > LETTERS.length) issues.push(`Hanya ${LETTERS.length} pilihan pertama yang dipakai.`);
    const soft = format === 'Esai' && !it.options.length;
    if (soft) issues.push('Tidak ada pilihan & kunci, dibaca sebagai Esai. Buka "Periksa" untuk memastikan formatnya.');
    if (res.error) {
      issues.unshift(it.key ? res.error : (it.options.length ? 'Kunci jawaban tidak ditemukan.' : res.error));
      return { q: null, partial: partialFrom(row, format, it), issues };
    }
    return { q: res.question, issues, guessed: soft };
  }
  function partialFrom(row, format, it) {
    return {
      _psg: it.psg || null,
      subject: resolveSubtestName(row.Subtest, DB.SUBTESTS[0].name),
      questionType: format === 'Esai' ? 'Esai' : format, difficulty: row.Tingkat,
      text: wrap(it.text), options: it.options.length ? it.options.map(wrap) : ['', '', '', ''],
      explanation: it.expl ? wrap(it.expl) : '', correctIndex: null, correctIndices: [],
      _topic: cleanName(row.Materi) || undefined, _subtopic: cleanName(row.Materi) && cleanName(row['Sub Materi']) ? cleanName(row['Sub Materi']) : undefined
    };
  }
  const wrap = (h) => { const s = String(h || '').trim(); if (!s) return ''; return /^\s*</.test(s) ? RichText.sanitize(s) : '<p>' + RichText.sanitize(s) + '</p>'; };
  const para = (t) => { const s = String(t == null ? '' : t).trim(); return s ? '<p>' + escText(s).replace(/\n+/g, '<br>') + '</p>' : ''; };

  function resolveFmt(raw) {
    const all = (global.QEditor && QEditor.FORMATS) ? QEditor.FORMATS.map(f => f.key) : DB.QUESTION_TYPES;
    const v = String(raw || '').trim().toLowerCase();
    const hit = all.find(f => f.toLowerCase() === v);
    if (hit) return hit;
    if (/lebih dari satu|ganda\s*kompleks|multi/.test(v)) return 'Pilihan Lebih dari Satu';
    if (/benar.{0,3}salah.*majemuk|majemuk.*benar/.test(v)) return 'Benar/Salah Majemuk';
    if (/majemuk|matriks|matrix|tabel/.test(v)) return 'Majemuk Kompleks';
    if (/jodoh|pasang|match/.test(v)) return 'Menjodohkan';
    if (/urut|order|sequence/.test(v)) return 'Urutan';
    if (/benar|salah|true|false/.test(v)) return 'Benar/Salah';
    if (/isian|singkat|short/.test(v)) return 'Isian Singkat';
    if (/esai|essay|uraian/.test(v)) return 'Esai';
    return 'Pilihan Ganda';
  }
  /** Kode/singkatan/nama subtest → nama resmi; tidak dikenal → nilai bawaan. */
  function resolveSubtestName(raw, fallback) {
    const v = String(raw || '').trim().toLowerCase();
    if (!v) return fallback;
    const hit = DB.SUBTESTS.find(x => [x.name, x.short, x.code].some(n => n.toLowerCase() === v) || x.name.toLowerCase().replace(/\s*\(.*\)\s*$/, '') === v);
    return hit ? hit.name : fallback;
  }
  const letterIdx = (k, n) => { const s = String(k == null ? '' : k).trim().toUpperCase().replace(/[.)]$/, ''); const i = /^[A-H]$/.test(s) ? LETTERS.indexOf(s) : (/^\d+$/.test(s) ? Number(s) - 1 : -1); return i >= 0 && i < n ? i : -1; };

  /** Objek hasil AI → { q, partial, issues }. Kunci tidak ada di dokumen → "perlu dicek". */
  function aiDraft(o, d) {
    const issues = [];
    const format = resolveFmt(o.format) || 'Pilihan Ganda';
    const diff = /^(mudah|sedang|sulit)$/i.test(o.difficulty || '') ? o.difficulty.toLowerCase() : (d.difficulty || 'sedang');
    const q = { subject: resolveSubtestName(o.subtest, d.subtest || DB.SUBTESTS[0].name), questionType: format, difficulty: diff,
      text: para(o.text), explanation: o.explanation ? para(o.explanation) : '', options: [], correctIndex: null };
    if (o._psg) q._psg = o._psg;
    const pt = BankTools.resolvePart(o.part, q.subject);
    if (pt) q.part = pt;
    // Materi dari dokumen (judul "Materi:"/kolom Materi) diutamakan; selain itu nilai bawaan.
    const tn = cleanName(o.topic);
    if (tn) { q._topic = tn; const sn = cleanName(o.subtopic); if (sn) q._subtopic = sn; }
    else if (d.topic) { q._topic = d.topic; if (d.subtopic) q._subtopic = d.subtopic; }
    const ans = o.answer;
    const guessed = o.keyFound === false && ans != null && ans !== '' && !(Array.isArray(ans) && !ans.length);
    const fail = (msg) => { issues.unshift(msg); return { q: null, partial: Object.assign({}, q, { options: q.options.length ? q.options : ['', '', '', ''] }), issues }; };
    if (!plainOf(q.text)) return fail('Teks soal kosong.');
    const strs = (a) => (Array.isArray(a) ? a : []).map(x => String(x == null ? '' : x).trim()).filter(Boolean);
    switch (format) {
      case 'Pilihan Ganda': case 'Benar/Salah': case 'Pilihan Lebih dari Satu': {
        let opts = strs(o.options);
        if (format === 'Benar/Salah' && opts.length < 2) opts = ['Benar', 'Salah'];
        if (opts.length < 2) return fail('Minimal dua pilihan jawaban.');
        q.options = opts.slice(0, 8).map(para);
        if (format === 'Pilihan Lebih dari Satu') {
          const picks = [...new Set((Array.isArray(ans) ? ans : String(ans || '').split(/[,;|/ ]+/)).map(k => letterIdx(k, q.options.length)).filter(i => i >= 0))].sort((a, b) => a - b);
          if (!picks.length) return fail('Kunci jawaban tidak ditemukan.');
          q.correctIndices = picks; q.correctIndex = picks[0];
        } else {
          let i = letterIdx(Array.isArray(ans) ? ans[0] : ans, q.options.length);
          if (i < 0 && format === 'Benar/Salah') i = /^b|benar|true/i.test(String(ans || '')) ? 0 : /^s|salah|false/i.test(String(ans || '')) ? 1 : -1;
          if (i < 0) return fail('Kunci jawaban tidak ditemukan.');
          q.correctIndex = i;
        }
        break;
      }
      case 'Isian Singkat': {
        const list = (Array.isArray(ans) ? strs(ans) : String(ans || '').split('|').map(x => x.trim()).filter(Boolean)).slice(0, 10);
        if (!list.length) return fail('Jawaban isian tidak ditemukan.');
        q.answers = list;
        q.numeric = list.every(a => a !== '' && !isNaN(Number(a.replace(',', '.'))));
        break;
      }
      case 'Benar/Salah Majemuk': {
        const st = (Array.isArray(o.statements) ? o.statements : []).filter(s => s && String(s.text || '').trim());
        if (st.length < 2) return fail('Minimal dua pernyataan.');
        if (st.some(s => typeof s.value !== 'boolean')) return fail('Kunci Benar/Salah tiap pernyataan belum lengkap.');
        q.statements = st.slice(0, 8).map(s => ({ text: para(s.text), value: s.value }));
        break;
      }
      case 'Majemuk Kompleks': {
        const cols = strs(o.columns).slice(0, DB.MATRIX_MAX_COLS);
        const st = (Array.isArray(o.statements) ? o.statements : []).filter(s => s && String(s.text || '').trim());
        if (cols.length < 2) return fail('Kolom jawaban minimal dua.');
        if (st.length < 2) return fail('Minimal dua pernyataan.');
        if (st.some(s => !(Number.isInteger(s.correct) && s.correct >= 0 && s.correct < cols.length))) return fail('Kunci kolom tiap pernyataan belum lengkap.');
        q.columns = cols.map(c => c.replace(/[<>]/g, '').slice(0, 40));
        q.statements = st.slice(0, 8).map(s => ({ text: para(s.text), correct: s.correct }));
        break;
      }
      case 'Menjodohkan': {
        const pairs = (Array.isArray(o.pairs) ? o.pairs : []).filter(p => p && String(p.left || '').trim() && String(p.right || '').trim());
        if (pairs.length < 2) return fail('Minimal dua pasangan.');
        q.pairs = pairs.slice(0, 10).map(p => ({ left: para(p.left), right: para(p.right) }));
        break;
      }
      case 'Urutan': {
        const items = strs(o.order);
        if (items.length < 2) return fail('Minimal dua langkah urutan.');
        q.orderItems = items.slice(0, 10).map(para);
        break;
      }
      default: {     // Esai
        q.questionType = 'Esai';
        q.keywords = (Array.isArray(ans) ? strs(ans) : String(ans || '').split(/[,;|]/).map(x => x.trim()).filter(Boolean)).slice(0, 12);
      }
    }
    if (guessed && format !== 'Esai') issues.push('Kunci diusulkan AI karena tidak tertulis di dokumen. Periksa sebelum disimpan.');
    return { q, issues, guessed };
  }

  /* ------------------------------------------------------------------
   * 2c. Analisis dengan AI (per potongan)
   * ----------------------------------------------------------------*/
  function chunksOf(lines, items, passages, skip) {
    // Potong di awal soal (pola penomoran) agar satu soal tidak terbelah; cadangan per jumlah karakter.
    // Teks bacaan & soal-soalnya tidak dipisah: potongan boleh dimulai di judul teks atau soal tanpa teks.
    const starts = new Set();
    lines.forEach((l, i) => { if (RE_Q.test(l.text.trim())) starts.add(i); });
    const linked = new Set((items || []).filter(it => it.psg && it.line != null).map(it => it.line));
    const heads = new Set((passages || []).map(p => p.line));
    const out = [];
    let buf = [], qs = 0, size = 0;
    const flush = () => { if (buf.length) out.push(buf.join('\n')); buf = []; qs = 0; size = 0; };
    lines.forEach((l, i) => {
      if (skip && skip.has(i)) return;       // bagian pembahasan terpisah sudah dibaca tanpa AI
      const isStart = (starts.has(i) && !linked.has(i)) || heads.has(i);
      if (isStart && (qs >= AI_CHUNK_Q || size > AI_CHUNK_CHARS)) flush();
      if (!isStart && !linked.has(i) && size > AI_CHUNK_CHARS * 1.4) flush();
      if (starts.has(i)) qs++;
      buf.push(l.text);
      size += l.text.length + 1;
    });
    flush();
    return out;
  }
  function aiPrompt(chunk, keyMap, allowGuess, topicHint) {
    const subtests = DB.SUBTESTS.map(s => `${s.code} = ${s.name}`).join('; ');
    const keys = Object.keys(keyMap || {}).length ? Object.keys(keyMap).map(n => `${n}=${keyMap[n]}`).join(', ') : '(tidak ada)';
    return `Ubah potongan dokumen soal di bawah menjadi JSON dengan bentuk {"questions":[...]}.
Setiap soal: {"number":1,"format":"Pilihan Ganda|Pilihan Lebih dari Satu|Benar/Salah|Isian Singkat|Benar/Salah Majemuk|Majemuk Kompleks|Menjodohkan|Urutan|Esai",
"subtest":"kode subtest atau kosong","difficulty":"mudah|sedang|sulit atau kosong","text":"teks soal","options":["teks pilihan A","..."],
"answer":"A" | ["A","C"] | "Benar" | "jawaban isian (beberapa jawaban dipisah |)" | null,
"statements":[{"text":"...","value":true}] (Benar/Salah Majemuk) atau [{"text":"...","correct":0}] (Majemuk Kompleks, indeks kolom),
"columns":["Benar","Salah","Tidak diketahui"] (Majemuk Kompleks), "pairs":[{"left":"...","right":"..."}] (Menjodohkan, pasangan yang benar),
"order":["langkah pertama","..."] (Urutan, urutan yang benar), "explanation":"pembahasan atau kosong",
"topic":"materi atau kosong","subtopic":"sub materi atau kosong","part":"saintek|soshum atau kosong", "keyFound":true}
Aturan:
- Satu objek per soal sesuai urutan dokumen. Jangan menambah, menggabung, atau menghilangkan soal.
- Salin teks soal & pilihan apa adanya (rapikan spasi). Buang nomor soal dan huruf pilihan dari teks.
- Rumus matematika tulis dalam LaTeX di antara $...$.
- Kunci hanya dari dokumen (tulisan "Kunci", "Jawaban", tanda *, atau daftar kunci). ${allowGuess
    ? 'Bila tidak tertulis, boleh usulkan kunci yang paling tepat tetapi isi "keyFound": false.'
    : 'Bila tidak tertulis, isi "answer": null dan "keyFound": false. JANGAN menebak kunci.'}
- Soal tanpa pilihan & tanpa kunci kemungkinan Esai. Pilihan berupa pernyataan dengan kunci B/S per baris = Benar/Salah Majemuk.
- Teks bacaan/stimulus yang dipakai beberapa soal (mis. "Bacalah teks berikut untuk soal nomor 1–3", bacaan, puisi, tabel, grafik):
  tulis SEKALI di "passages":[{"id":"P1","title":"judul atau 'Teks 1'","text":"isi teks lengkap apa adanya"}] (di samping "questions"),
  lalu isi "passage":"P1" pada setiap soal yang memakainya. Jangan menyalin teks bacaan ke dalam "text" soal.
- Subtest yang dikenal: ${subtests}. Isi hanya bila dokumen menyebutkannya.
- "part" hanya untuk subtest Literasi Ilmu Pengetahuan: "saintek" bila dokumen menandai soal/bagian sebagai Saintek, "soshum" bila Soshum; selain itu kosong.
- Pembahasan bisa tertulis sesudah soal, sebaris dengan kunci ("Jawaban: B karena …" → answer "B", explanation "Karena …"), atau di kolom Pembahasan tabel. Salin apa adanya.
- "topic"/"subtopic" diisi hanya bila dokumen menyebut materi/sub materi soal (judul "Materi:", "Bab", "Sub Materi:", atau kolom Materi). Bila cocok, pakai nama yang sudah ada: ${topicHint || '(belum ada)'}.
Daftar kunci yang ditemukan terpisah di dokumen (nomor=kunci): ${keys}
Potongan dokumen:
"""
${chunk}
"""`;
  }
  async function aiParse(lines, items, keyMap, opts) {
    const o = opts || {};
    const chunks = chunksOf(lines, items, o.passages, o.skip);
    const out = [];
    const passages = [];
    for (let i = 0; i < chunks.length; i++) {
      if (o.cancelled && o.cancelled()) throw new Error('Analisis AI dihentikan.');
      if (o.onProgress) o.onProgress(i, chunks.length);
      const data = await AI.askJson(aiPrompt(chunks[i], keyMap, o.allowGuess, o.topicHint), {
        system: 'Kamu penyusun Bank Soal UTBK yang teliti. Jawab hanya dengan JSON valid sesuai bentuk yang diminta.',
        temperature: 0.1, maxTokens: 8000
      });
      const list = Array.isArray(data) ? data : (data && Array.isArray(data.questions) ? data.questions : AI.normalizeRows(data));
      const ids = new Map();
      (data && Array.isArray(data.passages) ? data.passages : []).forEach(pp => {
        if (!pp || !String(pp.text || '').trim()) return;
        const uid = `a${i}_${passages.length + 1}`;
        ids.set(String(pp.id || ''), uid);
        passages.push({ uid, title: String(pp.title || '').trim().slice(0, 120) || `Teks ${passages.length + 1}`, html: para(pp.text), nums: [] });
      });
      list.forEach(x => {
        if (!x || typeof x !== 'object') return;
        if (x.passage != null && ids.has(String(x.passage))) { x._psg = ids.get(String(x.passage)); const pp = passages.find(z => z.uid === x._psg); if (pp && x.number) pp.nums.push(Number(x.number)); }
        const num = Number(x.number);
        if ((x.answer == null || x.answer === '') && num && keyMap[num]) { x.answer = keyMap[num].includes(',') ? keyMap[num].split(',') : keyMap[num]; x.keyFound = true; }
        if (!String(x.explanation || '').trim() && num && o.explMap && o.explMap[num]) x.explanation = o.explMap[num];
        out.push(x);
      });
    }
    if (o.onProgress) o.onProgress(chunks.length, chunks.length);
    return { questions: out, passages: passages.filter(pp => out.some(x => x._psg === pp.uid)) };
  }

  /* ------------------------------------------------------------------
   * 2d. Materi & pemeriksaan kelengkapan
   * ----------------------------------------------------------------*/
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  /** Nama materi yang sudah ada (satu subtest, atau semua bila subtest kosong). */
  const topicNames = (subtest) => (global.Topics ? uniq(Topics.all().filter(t => !t.parentId && (!subtest || t.subtest === subtest)).map(t => t.name)).slice(0, 200) : []);
  function subNames(subtest, topicName) {
    if (!global.Topics || !topicName) return [];
    const low = String(topicName).toLowerCase();
    const parents = Topics.all().filter(t => !t.parentId && t.name.toLowerCase() === low && (!subtest || t.subtest === subtest)).map(t => t.id);
    return uniq(Topics.all().filter(t => parents.includes(t.parentId)).map(t => t.name)).slice(0, 200);
  }
  /** Daftar materi untuk petunjuk AI, dikelompokkan per kode subtest. */
  function topicHint(subtest) {
    if (!global.Topics) return '';
    const by = {};
    Topics.all().filter(t => !t.parentId && (!subtest || t.subtest === subtest)).forEach(t => {
      const code = (DB.subtestByName(t.subtest) || {}).code || t.subtest;
      (by[code] = by[code] || []).push(t.name);
    });
    return Object.keys(by).map(c => `${c}: ${by[c].slice(0, 25).join(', ')}`).join(' | ').slice(0, 1500);
  }
  /** Label materi draf: nama sementara dari impor, atau materi yang dipilih di editor soal. */
  function topicLabel(q) {
    if (!q) return '';
    if (q._topic) return q._topic + (q._subtopic ? ' › ' + q._subtopic : '');
    const l = global.Topics && q.topicId ? Topics.labelOf(q) : null;
    return l ? l.text : '';
  }
  function setTopic(q, t, s) {
    if (!q) return;
    delete q.topicId; delete q.subtopicId; delete q._subtopic;
    if (t) { q._topic = t; if (s) q._subtopic = s; } else delete q._topic;
  }
  /** Pemeriksaan kelengkapan (aturan sama dengan "Validasi & simpan" di editor soal). null = valid. */
  function problemOf(q) {
    if (!q) return 'Data soal belum lengkap.';
    const has = (h) => !!(plainOf(h || '') || /<img/i.test(h || ''));
    if (!has(q.text)) return 'Teks soal kosong.';
    const f = q.questionType;
    if (f === 'Pilihan Ganda' || f === 'Pilihan Lebih dari Satu' || f === 'Benar/Salah') {
      const opts = q.options || [];
      const n = opts.length;
      if (opts.filter(has).length < 2) return 'Minimal dua pilihan jawaban.';
      if (opts.some(o => !has(o))) return 'Masih ada pilihan jawaban yang kosong.';
      if (f === 'Pilihan Lebih dari Satu') {
        const ks = q.correctIndices || [];
        if (!ks.length || ks.some(i => !(i >= 0 && i < n))) return 'Kunci jawaban belum ditandai.';
      } else if (!(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < n)) return 'Kunci jawaban belum ditandai.';
    }
    if (f === 'Isian Singkat' && !(q.answers || []).some(a => String(a).trim())) return 'Jawaban isian belum diisi.';
    if (f === 'Benar/Salah Majemuk') {
      const sts = q.statements || [];
      if (sts.filter(x => has(x.text)).length < 2 || sts.some(x => typeof x.value !== 'boolean')) return 'Pernyataan atau kunci Benar/Salah belum lengkap.';
    }
    if (f === 'Majemuk Kompleks') {
      const c = (q.columns || []).length;
      const sts = q.statements || [];
      if (c < 2 || sts.length < 2 || sts.some(x => !(Number.isInteger(x.correct) && x.correct >= 0 && x.correct < c))) return 'Kolom atau kunci tiap pernyataan belum lengkap.';
    }
    if (f === 'Menjodohkan' && (q.pairs || []).filter(p => has(p.left) && has(p.right)).length < 2) return 'Minimal dua pasangan lengkap.';
    if (f === 'Urutan' && (q.orderItems || []).filter(has).length < 2) return 'Minimal dua item urutan.';
    return null;
  }
  const SOFT_ISSUE = /^(?:Kunci diusulkan AI|Tidak ada pilihan & kunci)/;

  /* ------------------------------------------------------------------
   * 3. Tampilan
   * ----------------------------------------------------------------*/
  let ws = null;
  function close() {
    if (ws) { ws.remove(); ws = null; }
    document.body.classList.remove('di-open');
  }

  function open(user, onDone, defaults) {
    close();
    if (global.BankTools && BankTools.useTarget) BankTools.useTarget(defaults && defaults.saveTo);
    const st = {
      defaults: { subtest: (defaults && defaults.subtest) || '', difficulty: '', topic: cleanName(defaults && defaults.topic), subtopic: cleanName(defaults && defaults.topic && defaults.subtopic) },
      source: null, lines: [], keyMap: {}, drafts: [], passages: [], filter: 'all', busy: false, cancel: false, allowGuess: false, method: 'pola', note: '', info: '',
      vres: null, topicEdit: null, bulkTopic: false
    };
    const saveLabel = () => (BankTools.targetLabel ? BankTools.targetLabel() : 'Bank Soal');
    ws = document.createElement('div');
    ws.className = 'di-ws';
    ws.setAttribute('role', 'dialog');
    ws.setAttribute('aria-modal', 'true');
    ws.setAttribute('aria-label', 'Impor soal dari dokumen');
    document.body.appendChild(ws);
    document.body.classList.add('di-open');
    ws.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || document.querySelector('.qe-workspace, .qe-dialog-back')) return;
      const btn = ws.querySelector('[data-di-close]');
      if (btn) btn.click();
    });
    const aiOn = !!(global.AI && AI.ready());

    const finishAll = (n) => { close(); if (typeof onDone === 'function') onDone(n); };

    function shell() {
      ws.innerHTML = `
        <header class="di-top">
          <button type="button" class="btn btn-secondary btn-sm" data-di-close>${IC.back} Kembali</button>
          <div class="di-title"><strong>Impor Soal dari PDF / Word</strong><span>Baca dokumen, rapikan formatnya, periksa, lalu simpan ke Bank Soal</span></div>
        </header>
        <div class="di-body">
          <aside class="di-side" aria-label="Dokumen & pengaturan">
            <section class="di-card">
              <h3>1. Dokumen</h3>
              <label class="di-drop" id="diDrop" tabindex="0">
                <input type="file" id="diFile" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" hidden />
                <span class="di-drop-ic">${IC.file}</span>
                <strong>${st.source ? esc(st.source.name) : 'Pilih atau seret berkas'}</strong>
                <span>${st.source ? esc(`${st.source.kind}${st.source.pages ? ` • ${st.source.pages} halaman` : ''} • ${st.lines.length} baris teks`) : 'PDF, Word (.docx), atau teks. Maks. 25 MB.'}</span>
              </label>
              <details class="di-paste" ${st.source && st.source.kind === 'Tempel' ? 'open' : ''}><summary>Atau tempel teks soal</summary>
                <textarea id="diPaste" rows="6" placeholder="1. Hasil dari 12 + 8 adalah …&#10;A. 18&#10;B. 20&#10;C. 22&#10;Kunci: B"></textarea>
                <button type="button" class="btn btn-sm btn-secondary" id="diPasteGo">Baca teks</button></details>
            </section>
            <section class="di-card">
              <h3>2. Nilai bawaan</h3>
              <p class="di-hint">Dipakai bila dokumen tidak menyebutkannya.</p>
              <label class="di-field"><span>Subtest</span><select id="diSub"><option value="">— pilih —</option>${DB.SUBTESTS.map(s => `<option value="${esc(s.name)}" ${st.defaults.subtest === s.name ? 'selected' : ''}>${esc(s.short)} — ${esc(s.name)}</option>`).join('')}</select></label>
              <label class="di-field"><span>Tingkat</span><select id="diDiff"><option value="">Sedang (bawaan)</option>${['mudah', 'sedang', 'sulit'].map(x => `<option value="${x}" ${st.defaults.difficulty === x ? 'selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>
              <label class="di-field"><span>Materi (opsional)</span><input id="diTopic" maxlength="80" list="diTopicList" autocomplete="off" value="${esc(st.defaults.topic)}" placeholder="Pilih atau ketik, mis. Barisan & Deret" /></label>
              <label class="di-field"><span>Sub Materi (opsional)</span><input id="diSubtopic" maxlength="80" list="diSubtopicList" autocomplete="off" value="${esc(st.defaults.subtopic)}" /></label>
              <datalist id="diTopicList">${topicNames(st.defaults.subtest).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
              <datalist id="diSubtopicList">${subNames(st.defaults.subtest, st.defaults.topic).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
              <p class="di-hint">Materi yang tertulis di dokumen (judul <q>Materi:</q> / <q>Sub Materi:</q> atau kolom tabel) diutamakan. Nama baru otomatis ditambahkan ke daftar Materi saat disimpan.</p>
            </section>
            <section class="di-card">
              <h3>3. Cara membaca</h3>
              <label class="di-radio"><input type="radio" name="diMethod" value="pola" ${st.method === 'pola' ? 'checked' : ''}/><span><strong>Pola penomoran</strong><small>Cepat & tanpa AI. Cocok untuk dokumen bernomor rapi (1. … A. … Kunci: …).</small></span></label>
              <label class="di-radio ${aiOn ? '' : 'is-off'}"><input type="radio" name="diMethod" value="ai" ${st.method === 'ai' ? 'checked' : ''} ${aiOn ? '' : 'disabled'}/><span><strong>${IC.spark} Analisis AI</strong><small>${aiOn ? 'Untuk dokumen tidak rapi atau format lain (majemuk, menjodohkan, urutan). Dibaca per ±10 soal.' : 'AI belum diaktifkan admin di Pengaturan.'}</small></span></label>
              ${aiOn ? `<label class="di-check"><input type="checkbox" id="diGuess" ${st.allowGuess ? 'checked' : ''}/><span>Izinkan AI mengusulkan kunci yang tidak tertulis (ditandai perlu dicek)</span></label>` : ''}
              <button type="button" class="btn btn-primary di-run" id="diRun" ${st.lines.length && !st.busy ? '' : 'disabled'}>${st.method === 'ai' ? IC.spark + ' Analisis dengan AI' : 'Baca soal'}</button>
              <details class="di-guide"><summary>Contoh dokumen yang terbaca rapi</summary>
                <p class="di-hint">Pembahasan boleh di bawah tiap soal, sebaris dengan kunci, atau dikumpulkan di akhir dokumen.</p>
                <pre>PENALARAN UMUM
Materi: Logika
Sub Materi: Silogisme
1. Semua siswa rajin. Andi siswa. Maka …
A. Andi rajin
B. Andi malas
C. Tidak dapat disimpulkan
Jawaban: A karena premis umum berlaku untuk Andi.

2. Hasil 7 × 8 = … A. 54 B. 56 C. 58 Kunci: B Pembahasan: 7 × 8 = 56.

3. Hasil 12 + 8 = …
A. 18
B. 20

PEMBAHASAN
1. A. Premis umum berlaku untuk Andi.
3. B. 12 + 8 = 20.</pre>
                <p class="di-hint">Tabel Word juga terbaca bila baris judulnya memakai nama kolom seperti <code>No</code>, <code>Soal</code>, <code>A</code>–<code>E</code> (atau <code>Pilihan</code>), <code>Kunci</code>, <code>Pembahasan</code>, <code>Materi</code>, <code>Sub Materi</code>.</p></details>
            </section>
          </aside>
          <main class="di-main" id="diMain" aria-live="polite"></main>
        </div>`;
      bind();
      paintMain();
      // Layar sempit: panel pengaturan di atas, jadi langsung tampilkan hasil pembacaan.
      if (st.drafts.length && global.matchMedia && matchMedia('(max-width: 900px)').matches) {
        const m = ws.querySelector('#diMain');
        if (m) m.scrollIntoView({ block: 'start' });
      }
    }

    function readDefaults() {
      st.defaults.subtest = ws.querySelector('#diSub').value;
      st.defaults.difficulty = ws.querySelector('#diDiff').value;
      st.defaults.topic = ws.querySelector('#diTopic').value.replace(/\s+/g, ' ').trim();
      st.defaults.subtopic = ws.querySelector('#diSubtopic').value.replace(/\s+/g, ' ').trim();
    }
    function bind() {
      ws.querySelector('[data-di-close]').addEventListener('click', () => {
        if (st.drafts.length && !UI.confirmDialog('Tutup impor? Soal yang belum disimpan akan hilang.')) return;
        close();
      });
      const file = ws.querySelector('#diFile');
      const drop = ws.querySelector('#diDrop');
      drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
      drop.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) load(f); });
      file.addEventListener('change', () => { if (file.files[0]) load(file.files[0]); });
      ws.querySelector('#diPasteGo').addEventListener('click', () => {
        const t = ws.querySelector('#diPaste').value;
        if (!t.trim()) { UI.toast('Tempel teks soal terlebih dahulu.', 'error'); return; }
        readDefaults();
        st.source = { name: 'Teks tempelan', kind: 'Tempel' };
        st.lines = textToLines(t);
        st.drafts = [];
        run();
      });
      ['#diSub', '#diDiff', '#diTopic', '#diSubtopic'].forEach(sel => ws.querySelector(sel).addEventListener('change', readDefaults));
      const refreshLists = () => {
        const opt = (n) => `<option value="${esc(n)}"></option>`;
        ws.querySelector('#diTopicList').innerHTML = topicNames(st.defaults.subtest).map(opt).join('');
        ws.querySelector('#diSubtopicList').innerHTML = subNames(st.defaults.subtest, st.defaults.topic).map(opt).join('');
      };
      ['#diSub', '#diTopic'].forEach(sel => ws.querySelector(sel).addEventListener('change', refreshLists));
      ws.querySelectorAll('[name=diMethod]').forEach(r => r.addEventListener('change', () => { st.method = r.value; readDefaults(); shell(); }));
      const g = ws.querySelector('#diGuess');
      if (g) g.addEventListener('change', () => { st.allowGuess = g.checked; });
      ws.querySelector('#diRun').addEventListener('click', () => { readDefaults(); run(); });
    }

    async function load(f) {
      readDefaults();
      st.busy = true; st.drafts = []; st.note = '';
      paintStatus('Membaca dokumen…');
      try {
        const res = await readFile(f, (p, n) => paintStatus(`Membaca halaman ${p} dari ${n}…`));
        st.source = { name: f.name, kind: res.kind, pages: res.pages || 0 };
        st.lines = res.lines;
        if (res.totalPages && res.totalPages > res.pages) st.note = `Hanya ${res.pages} dari ${res.totalPages} halaman pertama yang dibaca. Pecah dokumen untuk sisanya.`;
        if (res.warnings && res.warnings.length) st.note = (st.note ? st.note + ' ' : '') + res.warnings.join(' ');
        st.busy = false;
        shell();
        run();
      } catch (e) {
        st.busy = false;
        shell();
        paintStatus(null, e.message || 'Dokumen tidak dapat dibaca.');
      }
    }

    async function run() {
      if (!st.lines.length || st.busy) return;
      const base = parseLines(st.lines);
      st.keyMap = base.keyMap;
      st.vres = null; st.topicEdit = null;
      st.info = base.explCount ? `${base.explCount} pembahasan dibaca dari bagian Pembahasan terpisah dan dipasangkan menurut nomor soal.` : '';
      if (st.method === 'ai') {
        st.busy = true; st.cancel = false;
        paintStatus('Menyiapkan analisis AI…', null, true);
        try {
          const res = await aiParse(st.lines, base.items, base.aiKeys, {
            allowGuess: st.allowGuess, cancelled: () => st.cancel, passages: base.passages,
            skip: base.sectionLines, explMap: base.explMap, topicHint: topicHint(st.defaults.subtest),
            onProgress: (i, n) => paintStatus(i < n ? `AI membaca bagian ${i + 1} dari ${n}…` : 'Merapikan hasil…', null, true, n ? i / n : 0)
          });
          st.passages = res.passages;
          // Materi yang terbaca pola penomoran dipakai bila AI tidak menyebutkannya.
          const seenNum = {};
          base.items.forEach(it => { seenNum[it.num] = seenNum[it.num] ? 'dup' : it; });
          res.questions.forEach(o => { const it = seenNum[Number(o.number)]; if (it && it !== 'dup' && it.topic && !cleanName(o.topic)) { o.topic = it.topic; o.subtopic = it.subtopic; } });
          st.drafts = res.questions.map(o => Object.assign(makeDraft(aiDraft(o, st.defaults), 'ai', o.number), { fromDocSubtest: !!resolveSubtestName(o.subtest, '') }));
          if (!st.drafts.length) st.note = 'AI tidak menemukan soal pada dokumen ini.';
        } catch (e) {
          st.busy = false;
          shell();
          paintStatus(null, (e && e.message) || 'Analisis AI gagal.');
          return;
        }
        st.busy = false;
      } else {
        st.passages = base.passages;
        st.drafts = base.items.map(it => Object.assign(makeDraft(patternDraft(it, st.defaults), 'pola', it.num), { fromDocSubtest: !!it.subject }));
      }
      st.drafts.forEach(dr => { dr.selected = ready(dr); });
      markDocDuplicates();
      if (st.passages.some(pp => pp.noRange)) st.note = (st.note ? st.note + ' ' : '') + 'Sebagian teks bacaan tidak menyebut nomor soal, jadi ditautkan ke soal-soal sesudahnya sampai teks berikutnya. Periksa tautannya.';
      if (!st.defaults.subtest && st.drafts.some(dr => dr.q && !dr.fromDocSubtest)) {
        st.note = (st.note ? st.note + ' ' : '') + `Subtest tidak disebutkan untuk sebagian soal, jadi dipakai ${DB.SUBTESTS[0].short}. Ubah lewat "Subtest terpilih" sebelum menyimpan.`;
      }
      shell();
    }
    function makeDraft(res, source, num) {
      const q = res.q;
      if (q && st.defaults.topic && !q._topic) { q._topic = st.defaults.topic; if (st.defaults.subtopic) q._subtopic = st.defaults.subtopic; }
      const problem = q ? problemOf(q) : null;
      const issues = (res.issues || []).slice();
      if (problem) issues.unshift(problem);
      if (q && DB.subtestParts(q.subject).length && !DB.questionPart(q)) issues.push(`Bagian ${DB.subtestParts(q.subject).map(pt => pt.label).join('/')} belum ditandai. Pakai "Bagian terpilih" atau tandai nanti di Pusat Soal.`);
      return { uid: 'd' + (++seq), num: num || null, source, q, partial: res.partial || null, issues, selected: !!q && !problem, guessed: !!res.guessed, problem, validated: false };
    }
    const ready = (d) => !!d.q && !d.guessed && !d.problem;
    const psgOf = (uid) => st.passages.find(pp => pp.uid === uid) || null;
    const draftPsg = (d) => (d.q || d.partial || {})._psg || null;
    const plainKey = (h) => plainOf(h || '').toLowerCase();
    /** Tandai soal yang sama/mirip dengan Bank Soal atau sesama soal di dokumen ini (tidak dipilih otomatis). */
    function markDocDuplicates() {
      if (!global.Duplicates) return;
      const check = Duplicates.importChecker();
      st.drafts.forEach(d => {
        d.dup = null;
        if (!d.q) return;
        const pp = psgOf(d.q._psg);
        // Teks bacaan yang sudah ada di Bank Soal → bandingkan dalam lingkup teks itu.
        const known = pp ? DB.getPassages().find(x => plainKey(x.html) === plainKey(pp.html)) : null;
        if (pp && !known) return;              // teks baru: soal "Berdasarkan teks…" bukan soal ganda
        const hit = check(Object.assign({}, d.q, { passageId: known ? known.id : null, _num: d.num }));
        if (!hit) return;
        d.dup = hit;
        d.selected = false;
        d.issues = d.issues.concat(hit.where === 'bank' ? `${hit.sim === 1 ? 'Sama persis' : 'Sangat mirip'} dengan soal yang sudah ada di Bank Soal — tidak dipilih otomatis.` : `Sama dengan soal nomor ${hit.num} di dokumen ini.`);
      });
    }

    function paintStatus(text, error, cancellable, pct) {
      const main = ws && ws.querySelector('#diMain');
      if (!main) return;
      if (error) { main.innerHTML = `<div class="di-empty is-error">${IC.warn}<strong>${esc(error)}</strong><span>Coba berkas lain atau tempel teksnya.</span></div>`; return; }
      main.innerHTML = `<div class="di-empty"><span class="spinner"></span><strong>${esc(text)}</strong>
        ${pct != null ? `<span class="di-bar"><i style="width:${Math.round(pct * 100)}%"></i></span>` : ''}
        ${cancellable ? '<button type="button" class="btn btn-sm btn-secondary" id="diCancel">Hentikan</button>' : ''}</div>`;
      const c = main.querySelector('#diCancel');
      if (c) c.addEventListener('click', () => { st.cancel = true; c.disabled = true; c.textContent = 'Menghentikan…'; });
    }

    /** Terima satu draf sebagai valid tanpa membuka editor (kunci usulan AI / Esai ikut diterima). */
    function acceptDraft(d) {
      if (!d || !d.q) return false;
      const pr = problemOf(d.q);
      if (pr) { d.problem = pr; if (!d.issues.includes(pr)) d.issues.unshift(pr); return false; }
      const prev = d.problem;
      d.problem = null;
      d.guessed = false;
      d.validated = true;
      d.issues = d.issues.filter(x => !SOFT_ISSUE.test(x) && x !== prev);
      d.selected = !d.dup;
      return true;
    }
    /** "Validasi semua": periksa kelengkapan semua draf yang belum siap sekaligus. */
    function validateAll() {
      const pending = st.drafts.filter(d => !ready(d));
      if (!pending.length) { UI.toast('Semua soal sudah valid dan siap disimpan.', 'info'); return; }
      const soft = pending.filter(d => d.q && d.guessed && !problemOf(d.q));
      const acceptSoft = soft.length ? UI.confirmDialog(`${soft.length} soal memakai kunci usulan AI atau dibaca sebagai Esai karena tidak ada pilihan & kunci.\n\nOK = terima semuanya sebagai valid.\nBatal = validasi soal lain saja; soal-soal itu tetap bisa diterima satu per satu.`) : false;
      const fail = [];
      let ok = 0, dups = 0;
      pending.forEach(d => {
        if (!d.q) { fail.push({ uid: d.uid, num: d.num, why: d.issues[0] || 'Data soal belum lengkap.' }); return; }
        if (d.guessed && !acceptSoft && !problemOf(d.q)) { fail.push({ uid: d.uid, num: d.num, why: 'Kunci usulan AI / format Esai belum diterima.' }); return; }
        if (!acceptDraft(d)) { fail.push({ uid: d.uid, num: d.num, why: d.problem }); return; }
        ok++;
        if (d.dup) dups++;
      });
      st.vres = { ok, fail, dups };
      if (fail.length) st.filter = 'check';
      paintMain();
      UI.toast(ok ? `${ok} soal divalidasi.${fail.length ? ` ${fail.length} soal perlu diperiksa manual.` : ''}` : 'Belum ada soal yang lolos validasi otomatis.', ok ? 'success' : 'error');
    }

    function vresHtml() {
      const v = st.vres;
      if (!v) return '';
      const more = v.fail.length > 12 ? v.fail.length - 12 : 0;
      return `<section class="di-vres ${v.fail.length ? 'has-fail' : ''}" role="status" aria-label="Hasil validasi">
        <div class="di-vres-head">
          <strong>${IC.check} ${v.ok} soal divalidasi${v.dups ? ` • ${v.dups} terdeteksi ganda, tidak dicentang otomatis` : ''}</strong>
          <button type="button" class="icon-btn" id="diVresClose" aria-label="Tutup hasil validasi">${IC.close}</button>
        </div>
        ${v.fail.length ? `<p>${v.fail.length} soal belum bisa divalidasi otomatis. Buka <q>Periksa</q> untuk melengkapinya:</p>
          <ul>${v.fail.slice(0, 12).map(f => `<li><span class="di-num">${f.num != null ? esc(f.num) : '•'}</span><span>${esc(f.why)}</span>
            <button type="button" class="btn btn-sm btn-secondary" data-di-edit="${esc(f.uid)}">${IC.edit} Periksa</button></li>`).join('')}</ul>
          ${more ? `<p class="muted small">dan ${more} soal lain — lihat saringan <q>Perlu dicek</q>.</p>` : ''}` : ''}
      </section>`;
    }
    function bulkTopicHtml(chosen) {
      if (!st.bulkTopic) return '';
      const subs = uniq(st.drafts.filter(d => d.selected && d.q).map(d => d.q.subject));
      const names = subs.length === 1 ? topicNames(subs[0]) : topicNames('');
      return `<div class="di-bulktp" role="group" aria-label="Materi soal terpilih">
        <label class="di-field"><span>Materi</span><input id="diBtT" maxlength="80" list="diBtList" autocomplete="off" placeholder="Pilih atau ketik" /></label>
        <label class="di-field"><span>Sub Materi (opsional)</span><input id="diBtS" maxlength="80" autocomplete="off" /></label>
        <datalist id="diBtList">${names.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
        <div class="di-bulktp-acts">
          <button type="button" class="btn btn-sm btn-primary" id="diBtApply" ${chosen ? '' : 'disabled'}>Terapkan ke ${chosen} soal</button>
          <button type="button" class="btn btn-sm btn-ghost" id="diBtClear" ${chosen ? '' : 'disabled'}>Kosongkan materi</button>
        </div>
      </div>`;
    }

    function paintMain() {
      const main = ws.querySelector('#diMain');
      if (!st.drafts.length) {
        main.innerHTML = `<div class="di-empty">${IC.file}<strong>${st.lines.length ? 'Belum ada soal terbaca' : 'Unggah dokumen soal'}</strong>
          <span>${st.lines.length ? (st.note || 'Pola penomoran tidak menemukan soal. Pastikan soal diawali nomor (1. / 1)) dan pilihan diawali huruf (A. / a)), atau gunakan Analisis AI.') : 'Hasil pembacaan muncul di sini untuk diperiksa sebelum disimpan.'}</span></div>`;
        return;
      }
      const total = st.drafts.length;
      const ok = st.drafts.filter(ready).length;
      const check = total - ok;
      const withExpl = st.drafts.filter(d => { const q = d.q || d.partial || {}; return plainOf(q.explanation || '') || /<img/i.test(q.explanation || ''); }).length;
      const shown = st.drafts.filter(d => st.filter === 'all' || (st.filter === 'ok' ? ready(d) : !ready(d)));
      const chosen = st.drafts.filter(d => d.selected && d.q).length;
      const keyN = Object.keys(st.keyMap).length;
      main.innerHTML = `
        <div class="di-summary">
          <div><strong>${total}</strong><span>soal terbaca</span></div>
          <div class="is-ok"><strong>${ok}</strong><span>siap disimpan</span></div>
          <div class="is-warn"><strong>${check}</strong><span>perlu dicek</span></div>
          <div><strong>${withExpl}</strong><span>dengan pembahasan</span></div>
        </div>
        ${st.info || keyN ? `<p class="di-note is-info">${esc([st.info, keyN ? `${keyN} kunci dibaca dari daftar Kunci Jawaban.` : ''].filter(Boolean).join(' '))}</p>` : ''}
        ${st.note ? `<p class="di-note">${esc(st.note)}</p>` : ''}
        ${vresHtml()}
        <div class="di-tools">
          <div class="di-seg" role="radiogroup" aria-label="Saring">${[['all', 'Semua'], ['ok', 'Siap'], ['check', `Perlu dicek${check ? ` (${check})` : ''}`]].map(([k, l]) => `<button type="button" role="radio" aria-checked="${st.filter === k}" class="${st.filter === k ? 'is-on' : ''}" data-di-filter="${k}">${l}</button>`).join('')}</div>
          ${check ? `<button type="button" class="btn btn-sm btn-primary" id="diValidateAll" title="Periksa kelengkapan semua soal sekaligus tanpa membuka satu per satu">${IC.check} Validasi semua</button>` : ''}
          <label class="di-check"><input type="checkbox" id="diAll" ${chosen && chosen === st.drafts.filter(ready).length ? 'checked' : ''}/><span>Pilih semua yang valid</span></label>
          <label class="di-inline"><span>Subtest terpilih</span><select id="diBulkSub"><option value="">— ubah ke —</option>${DB.SUBTESTS.map(s => `<option value="${esc(s.name)}">${esc(s.short)}</option>`).join('')}</select></label>
          <label class="di-inline"><span>Tingkat terpilih</span><select id="diBulkDiff"><option value="">— ubah ke —</option><option value="mudah">Mudah</option><option value="sedang">Sedang</option><option value="sulit">Sulit</option></select></label>
          ${st.drafts.some(d => d.q && DB.subtestParts(d.q.subject).length) ? `<label class="di-inline"><span>Bagian terpilih</span><select id="diBulkPart"><option value="">— ubah ke —</option>${DB.subtestParts(DB.BASE_SUBTESTS[4].name).map(pt => `<option value="${esc(pt.key)}">${esc(pt.label)}</option>`).join('')}</select></label>` : ''}
          <button type="button" class="btn btn-sm btn-secondary" id="diBulkTopic" aria-expanded="${st.bulkTopic}">Materi terpilih</button>
          ${aiOn && st.method !== 'ai' ? `<button type="button" class="btn btn-sm btn-secondary" id="diRetryAi">${IC.spark} Baca ulang dengan AI</button>` : ''}
        </div>
        ${bulkTopicHtml(chosen)}
        <ol class="di-list">${shown.length ? listHtml(shown) : '<li class="di-empty-row">Tidak ada soal pada saringan ini.</li>'}</ol>
        <footer class="di-foot">
          <span>${chosen} soal dipilih${check ? ` • ${check} soal perlu dicek belum ikut tersimpan` : ''}</span>
          <button type="button" class="btn btn-primary" id="diSave" ${chosen ? '' : 'disabled'}>Simpan ${chosen} soal ke ${esc(saveLabel())}</button>
        </footer>`;
      main.querySelectorAll('[data-di-filter]').forEach(b => b.addEventListener('click', () => { st.filter = b.dataset.diFilter; paintMain(); }));
      main.querySelector('#diAll').addEventListener('change', (e) => { st.drafts.forEach(d => { d.selected = e.target.checked && ready(d); }); paintMain(); });
      main.querySelectorAll('[data-di-sel]').forEach(cb => cb.addEventListener('change', () => { const d = byId(cb.dataset.diSel); if (d) d.selected = cb.checked && ready(d); paintMain(); }));
      main.querySelectorAll('[data-di-edit]').forEach(b => b.addEventListener('click', () => editDraft(byId(b.dataset.diEdit))));
      main.querySelectorAll('[data-di-accept]').forEach(b => b.addEventListener('click', () => {
        const d = byId(b.dataset.diAccept);
        if (acceptDraft(d)) UI.toast(`Soal ${d.num || ''} divalidasi.`, 'success');
        else UI.toast((d && d.problem) || 'Soal belum lengkap. Buka Periksa.', 'error');
        paintMain();
      }));
      main.querySelectorAll('[data-di-del]').forEach(b => b.addEventListener('click', () => { st.drafts = st.drafts.filter(d => d.uid !== b.dataset.diDel); if (st.vres) st.vres.fail = st.vres.fail.filter(f => f.uid !== b.dataset.diDel); paintMain(); }));
      const va = main.querySelector('#diValidateAll');
      if (va) va.addEventListener('click', validateAll);
      const vc = main.querySelector('#diVresClose');
      if (vc) vc.addEventListener('click', () => { st.vres = null; paintMain(); });
      main.querySelector('#diBulkSub').addEventListener('change', (e) => { if (!e.target.value) return; st.drafts.forEach(d => { if (d.selected && d.q) d.q.subject = e.target.value; }); paintMain(); UI.toast('Subtest soal terpilih diubah.', 'success'); });
      main.querySelector('#diBulkDiff').addEventListener('change', (e) => { if (!e.target.value) return; st.drafts.forEach(d => { if (d.selected && d.q) d.q.difficulty = e.target.value; }); paintMain(); UI.toast('Tingkat soal terpilih diubah.', 'success'); });
      const bp = main.querySelector('#diBulkPart');
      if (bp) bp.addEventListener('change', (e) => {
        if (!e.target.value) return;
        let n = 0;
        st.drafts.forEach(d => {
          if (!d.selected || !d.q || !DB.subtestParts(d.q.subject).some(pt => pt.key === e.target.value)) return;
          d.q.part = e.target.value; n++;
          d.issues = d.issues.filter(x => !/^Bagian .* belum ditandai/.test(x));
        });
        paintMain();
        UI.toast(n ? `Bagian ${n} soal diubah.` : 'Tidak ada soal terpilih yang memakai bagian ini.', n ? 'success' : 'info');
      });
      main.querySelector('#diBulkTopic').addEventListener('click', () => { st.bulkTopic = !st.bulkTopic; paintMain(); const f = st.bulkTopic && main.querySelector('#diBtT'); if (f) f.focus(); });
      const bt = main.querySelector('#diBtApply');
      if (bt) {
        bt.addEventListener('click', () => {
          const t = cleanName(main.querySelector('#diBtT').value);
          const sTxt = cleanName(main.querySelector('#diBtS').value);
          if (!t) { UI.toast('Isi nama materi terlebih dahulu.', 'error'); return; }
          const list = st.drafts.filter(d => d.selected && d.q);
          list.forEach(d => setTopic(d.q, t, sTxt));
          st.bulkTopic = false;
          paintMain();
          UI.toast(`Materi ${list.length} soal diubah.`, 'success');
        });
        main.querySelector('#diBtClear').addEventListener('click', () => {
          const list = st.drafts.filter(d => d.selected && d.q);
          list.forEach(d => setTopic(d.q, '', ''));
          st.bulkTopic = false;
          paintMain();
          UI.toast(`Materi ${list.length} soal dikosongkan.`, 'info');
        });
      }
      main.querySelectorAll('[data-di-topic]').forEach(b => b.addEventListener('click', () => {
        st.topicEdit = st.topicEdit === b.dataset.diTopic ? null : b.dataset.diTopic;
        paintMain();
        const f = st.topicEdit && main.querySelector('[data-tp-t]');
        if (f) f.focus();
      }));
      const tpBox = main.querySelector('.di-tp-edit');
      if (tpBox) {
        const d = byId(tpBox.dataset.uid);
        const tIn = tpBox.querySelector('[data-tp-t]');
        const sIn = tpBox.querySelector('[data-tp-s]');
        const q = d && (d.q || d.partial);
        tIn.addEventListener('change', () => {
          const dl = tpBox.querySelector('#diTpSubList');
          if (dl) dl.innerHTML = subNames(q && q.subject, cleanName(tIn.value)).map(n => `<option value="${esc(n)}"></option>`).join('');
        });
        const commit = () => { if (q) setTopic(q, cleanName(tIn.value), cleanName(sIn.value)); st.topicEdit = null; paintMain(); };
        tpBox.querySelector('[data-tp-save]').addEventListener('click', commit);
        tpBox.querySelector('[data-tp-cancel]').addEventListener('click', () => { st.topicEdit = null; paintMain(); });
        tpBox.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); commit(); }
          if (e.key === 'Escape') { e.stopPropagation(); st.topicEdit = null; paintMain(); }
        });
      }
      const retry = main.querySelector('#diRetryAi');
      if (retry) retry.addEventListener('click', () => { st.method = 'ai'; shell(); run(); });
      main.querySelector('#diSave').addEventListener('click', save);
      main.querySelectorAll('[data-psg-title]').forEach(inp => inp.addEventListener('input', () => { const pp = psgOf(inp.dataset.psgTitle); if (pp) pp.title = inp.value.slice(0, 120); }));
      main.querySelectorAll('[data-psg-unlink]').forEach(b => b.addEventListener('click', () => {
        const uid = b.dataset.psgUnlink;
        st.drafts.forEach(d => { [d.q, d.partial].forEach(q => { if (q && q._psg === uid) delete q._psg; }); });
        st.passages = st.passages.filter(pp => pp.uid !== uid);
        paintMain();
        UI.toast('Teks bacaan dilepas; soal-soalnya tetap ada.', 'info');
      }));
      main.querySelectorAll('[data-di-psgoff]').forEach(b => b.addEventListener('click', () => {
        const d = byId(b.dataset.diPsgoff);
        if (!d) return;
        [d.q, d.partial].forEach(q => { if (q) delete q._psg; });
        paintMain();
      }));
    }
    /** Daftar tinjau: kartu teks bacaan di atas soal-soalnya. */
    function listHtml(shown) {
      const done = new Set();
      return shown.map(d => {
        const uid = draftPsg(d);
        const pp = uid ? psgOf(uid) : null;
        if (!pp) return cardHtml(d, false);
        let head = '';
        if (!done.has(uid)) {
          done.add(uid);
          const nums = st.drafts.filter(x => draftPsg(x) === uid).map(x => x.num).filter(n => n != null);
          head = `<li class="di-psg"><div class="di-psg-head">${global.Passages ? Passages.ICON : ''}
              <input data-psg-title="${esc(uid)}" value="${esc(pp.title)}" aria-label="Judul teks bacaan" maxlength="120" />
              <span class="muted small">${nums.length ? `untuk soal ${esc(nums.length > 1 ? nums[0] + '–' + nums[nums.length - 1] : nums[0])}` : ''}${pp.noRange ? ' • tanpa rentang nomor' : ''}</span>
              <button type="button" class="btn btn-sm btn-ghost" data-psg-unlink="${esc(uid)}">Lepas teks</button></div>
            <details ${nums.length <= 6 ? 'open' : ''}><summary class="small">Isi teks bacaan</summary><div class="psg-body rt-content">${RichText.render(pp.html)}</div></details></li>`;
        }
        return head + cardHtml(d, true);
      }).join('');
    }
    const byId = (uid) => st.drafts.find(d => d.uid === uid);

    function previewOf(q) {
      const f = q.questionType;
      if (f === 'Benar/Salah Majemuk') return `<ul class="di-opts">${(q.statements || []).map(s => `<li class="${s.value ? 'is-key' : ''}"><span class="di-k">${s.value ? 'B' : 'S'}</span><span class="rt-content">${RichText.render(s.text)}</span></li>`).join('')}</ul>`;
      if (f === 'Majemuk Kompleks') return `<ul class="di-opts">${(q.statements || []).map(s => `<li><span class="di-k">${esc((q.columns || [])[s.correct] || '?')}</span><span class="rt-content">${RichText.render(s.text)}</span></li>`).join('')}</ul>`;
      if (f === 'Menjodohkan') return `<ul class="di-opts">${(q.pairs || []).map(p => `<li><span class="rt-content">${RichText.render(p.left)}</span><span class="di-arrow">→</span><span class="rt-content">${RichText.render(p.right)}</span></li>`).join('')}</ul>`;
      if (f === 'Urutan') return `<ol class="di-opts is-num">${(q.orderItems || []).map(x => `<li><span class="rt-content">${RichText.render(x)}</span></li>`).join('')}</ol>`;
      if (f === 'Isian Singkat') return `<p class="di-ans">Jawaban: <strong>${esc((q.answers || []).join(' / '))}</strong></p>`;
      if (f === 'Esai') return `<p class="di-ans">${(q.keywords || []).length ? 'Kata kunci penilaian: ' + esc(q.keywords.join(', ')) : 'Esai dinilai manual oleh tutor.'}</p>`;
      const keys = f === 'Pilihan Lebih dari Satu' ? (q.correctIndices || []) : [q.correctIndex];
      return `<ul class="di-opts">${(q.options || []).map((o, i) => `<li class="${keys.includes(i) ? 'is-key' : ''}"><span class="di-k">${LETTERS[i]}</span><span class="rt-content">${RichText.render(o)}</span>${keys.includes(i) ? `<span class="di-key">${IC.check} kunci</span>` : ''}</li>`).join('')}</ul>`;
    }
    function topicEditHtml(d, q) {
      const subs = subNames(q.subject, q._topic || '');
      return `<div class="di-tp-edit" data-uid="${esc(d.uid)}" role="group" aria-label="Materi soal ${esc(d.num || '')}">
        <label class="di-field"><span>Materi</span><input data-tp-t maxlength="80" list="diTpList" autocomplete="off" value="${esc(q._topic || (topicLabel(q).split(' › ')[0] || ''))}" placeholder="Pilih atau ketik" /></label>
        <label class="di-field"><span>Sub Materi</span><input data-tp-s maxlength="80" list="diTpSubList" autocomplete="off" value="${esc(q._topic ? (q._subtopic || '') : (topicLabel(q).split(' › ')[1] || ''))}" /></label>
        <datalist id="diTpList">${topicNames(q.subject).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
        <datalist id="diTpSubList">${subs.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
        <div class="di-bulktp-acts"><button type="button" class="btn btn-sm btn-primary" data-tp-save>Simpan</button><button type="button" class="btn btn-sm btn-ghost" data-tp-cancel>Batal</button></div>
      </div>`;
    }
    function cardHtml(d, inPsg) {
      const q = d.q || d.partial || {};
      const ok = ready(d);
      const tl = topicLabel(q);
      const canAccept = !ok && d.q && d.guessed && !d.problem;
      const status = ok ? `${IC.check} ${d.validated ? 'Divalidasi' : 'Siap'}` : `${IC.warn} Perlu dicek`;
      const expl = q.explanation && (plainOf(q.explanation) || /<img/i.test(q.explanation)) ? q.explanation : '';
      return `<li class="di-item ${ok ? 'is-ok' : 'is-warn'} ${inPsg ? 'in-psg' : ''}">
        <div class="di-item-head">
          <label class="di-sel"><input type="checkbox" data-di-sel="${d.uid}" ${d.selected ? 'checked' : ''} ${ok ? '' : 'disabled'} aria-label="Pilih soal ${esc(d.num || '')}"/></label>
          <span class="di-num">${d.num != null ? esc(d.num) : '•'}</span>
          <span class="di-badge">${esc(q.questionType || '—')}</span>
          <span class="di-badge is-soft">${esc((DB.subtestByName(q.subject) || {}).short || q.subject || 'Subtest?')}</span>
          ${DB.questionPart(q) ? `<span class="di-badge is-soft">${esc((DB.subtestParts(q.subject).find(pt => pt.key === DB.questionPart(q)) || {}).label || '')}</span>` : ''}
          <span class="di-badge is-soft">${esc(q.difficulty || 'sedang')}</span>
          <button type="button" class="di-badge di-tp ${tl ? '' : 'is-empty'}" data-di-topic="${d.uid}" aria-expanded="${st.topicEdit === d.uid}" title="Ubah materi & sub materi">${tl ? esc(tl) : '+ Materi'}</button>
          <span class="di-src">${d.source === 'ai' ? 'dibaca AI' : 'pola penomoran'}</span>
          <span class="di-status">${status}</span>
          ${d.dup ? '<span class="di-badge is-soft">ganda</span>' : ''}
          <span class="di-acts">${inPsg ? `<button type="button" class="btn btn-sm btn-ghost" data-di-psgoff="${d.uid}" title="Lepas soal ini dari teks bacaan">Lepas teks</button>` : ''}${canAccept ? `<button type="button" class="btn btn-sm btn-primary" data-di-accept="${d.uid}" title="Terima kunci/format ini tanpa membuka editor">${IC.check} Validasi</button>` : ''}<button type="button" class="btn btn-sm btn-secondary" data-di-edit="${d.uid}">${IC.edit} ${ok ? 'Edit' : 'Periksa'}</button>
            <button type="button" class="icon-btn" data-di-del="${d.uid}" aria-label="Buang soal ${esc(d.num || '')}">${IC.trash}</button></span>
        </div>
        ${st.topicEdit === d.uid ? topicEditHtml(d, q) : ''}
        ${d.issues.length ? `<ul class="di-issues">${d.issues.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <div class="di-q rt-content">${RichText.render(q.text || '')}</div>
        ${d.q ? previewOf(d.q) : (q.options && q.options.some(o => plainOf(o)) ? `<ul class="di-opts">${q.options.map((o, i) => `<li><span class="di-k">${LETTERS[i]}</span><span class="rt-content">${RichText.render(o)}</span></li>`).join('')}</ul>` : '')}
        ${expl ? `<details class="di-expl"><summary>Pembahasan <span class="di-expl-peek">${esc(plainOf(expl).slice(0, 90))}${plainOf(expl).length > 90 ? '…' : ''}</span></summary><div class="rt-content">${RichText.render(expl)}</div></details>` : '<p class="di-noexpl">Belum ada pembahasan</p>'}
      </li>`;
    }

    function editDraft(d) {
      if (!d || !global.QEditor) return;
      const base = d.q || d.partial || {};
      QEditor.open(user, null, (payload) => {
        if (!payload) return;
        delete payload.id; delete payload.sourceId;
        if (base._topic && !payload.topicId) { payload._topic = base._topic; if (base._subtopic) payload._subtopic = base._subtopic; }
        if (base._psg && !payload.passageId) payload._psg = base._psg;
        d.q = payload; d.partial = null; d.issues = []; d.guessed = false; d.problem = problemOf(payload); d.validated = !d.problem; d.selected = !d.problem;
        if (st.vres) st.vres.fail = st.vres.fail.filter(f => f.uid !== d.uid);
        paintMain();
        UI.toast(`Soal ${d.num || ''} siap disimpan.`, 'success');
      }, { detached: true, question: base, subtest: base.subject || st.defaults.subtest, showPoints: true,
        heading: `Periksa soal ${d.num || ''}`, where: `Soal dari dokumen — masuk ${saveLabel()} setelah Anda menekan Simpan di halaman impor` });
    }

    function save() {
      const list = st.drafts.filter(d => d.selected && ready(d));
      if (!list.length) return;
      // Teks bacaan dibuat sekali (atau memakai teks yang isinya sama di Bank Soal), lalu ditautkan.
      const n = BankTools.saveQuestions(list.map(d => {
        const q = JSON.parse(JSON.stringify(d.q));
        const pp = psgOf(q._psg);
        delete q._psg;
        if (pp) q._passage = { title: pp.title, html: pp.html };
        return q;
      }), user, 'impor-dokumen');
      st.drafts = st.drafts.filter(d => !list.includes(d));
      UI.toast(`${n} soal tersimpan ke ${saveLabel()}.`, 'success');
      if (st.drafts.length) { paintMain(); if (typeof onDone === 'function') onDone(n); }
      else finishAll(n);
    }

    shell();
    setTimeout(() => { const d = ws && ws.querySelector('#diDrop'); if (d) d.focus(); }, 30);
  }

  global.DocImport = { open, close, readFile, htmlToLines, textToLines, parseLines, patternDraft, aiDraft, aiPrompt, chunksOf, loadPdfjs, problemOf, splitTail };
})(window);
