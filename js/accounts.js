/* =====================================================================
 * js/accounts.js — Akun Massal & Lihat Password (admin)
 * ---------------------------------------------------------------------
 * 1. AKUN MASSAL (Kelola Mentee / Tutor / Orang Tua → "Tambah Massal")
 *    Tempel daftar dari WhatsApp/Excel/Word, atau unggah berkas (.xlsx, .csv,
 *    .docx, .pdf, .txt). Pengurai pintar mengenali nama, nomor HP, email,
 *    kelas utama, subtest, dan nama anak (orang tua) dari teks bebas maupun
 *    tabel berkepala kolom. Opsional: "Rapikan dengan AI" untuk teks berantakan.
 *    Rumus akun (huruf kecil, tanpa spasi/tanda baca):
 *      username = kata pertama nama + 4 digit pertama HP   → andi0812
 *      password = kata terakhir nama + 4 digit terakhir HP → pratama7890
 *    Username bentrok (banyak nomor berawalan 0812) → digit HP ditambah satu per
 *    satu: andi08123, andi081234, … sehingga tetap bisa ditebak dari nomornya.
 *
 * 2. LIHAT PASSWORD — admin memasukkan ulang passwordnya, lalu password akun
 *    tutor/mentee/orang tua ditampilkan. Mode server: dibuka dari brankas
 *    terenkripsi (aksi pw_vault). Akun lama yang passwordnya belum pernah
 *    tersimpan di brankas dapat diatur ulang memakai rumus di atas.
 * ===================================================================*/
(function (global) {
  'use strict';

  const esc = (s) => UI.esc(s);
  const ROLE = {
    siswa: { label: 'Mentee', plural: 'mentee', phone: 'phone', icon: '🎒' },
    guru: { label: 'Tutor', plural: 'tutor', phone: 'whatsapp', icon: '🧑‍🏫' },
    orangtua: { label: 'Orang Tua', plural: 'orang tua', phone: 'phone', icon: '👪' }
  };
  const CHUNK = 25;                 // akun per kiriman ke server (hash password ±50 ms/akun)
  const MAX_ROWS = 500;

  /* ============================ rumus akun ============================ */
  /** Nomor HP Indonesia → format lokal 08…; '' bila tidak valid. */
  function normPhone(raw) {
    let d = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (d.startsWith('620')) d = d.slice(2);
    else if (d.startsWith('62')) d = '0' + d.slice(2);
    else if (d.startsWith('8')) d = '0' + d;
    return /^08\d{7,12}$/.test(d) ? d : '';
  }
  const fold = (s) => String(s == null ? '' : s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const HONORIFIC = /^(bapak|bpk|pak|ibu|bu|bunda|mama|mami|papa|papi|ayah|sdr|sdri|saudara|saudari|kak|mas|mbak|dr|drs|dra|ir|prof|hj|h)\.?$/i;
  /** Kata nama untuk rumus: tanpa sapaan (Bapak/Ibu), gelar (S.Pd, M.T), dan tanda baca. */
  function nameWords(name) {
    let words = String(name || '').split(',')[0].split(/\s+/).filter(Boolean);
    while (words.length > 1 && HONORIFIC.test(words[0])) words = words.slice(1);
    return words.filter(w => !/\w\.\w/.test(w)).map(w => fold(w).replace(/[^a-z0-9]/g, '')).filter(Boolean);
  }
  /**
   * Username & password dari nama + HP. `taken` = Set username (huruf kecil) yang sudah dipakai.
   * @returns {{username, password, phone, extended}|null}
   */
  function credentialsFor(name, phone, taken) {
    const words = nameWords(name);
    const p = normPhone(phone);
    if (!words.length || !p) return null;
    const first = words[0], last = words[words.length - 1];
    const used = taken || new Set();
    let username = '';
    for (let n = 4; n <= p.length && !username; n++) if (!used.has(first + p.slice(0, n))) username = first + p.slice(0, n);
    for (let k = 2; k < 1000 && !username; k++) if (!used.has(first + p + k)) username = first + p + k;
    let password = last + p.slice(-4);
    if (password.length < 6) password = last + p.slice(-Math.max(4, 6 - last.length));
    return { username, password, phone: p, extended: username !== first + p.slice(0, 4) };
  }
  const takenUsernames = () => new Set(DB.getUsers().map(u => String(u.username || '').toLowerCase()));

  /* ============================ pengurai pintar ============================ */
  const PHONE_RE = /(?:\+?\s*62|0)[\s.-]*8(?:[\s.-]*\d){7,12}/;
  const EMAIL_RE = /[^\s@,;<>()"']+@[^\s@,;<>()"']+\.[a-z]{2,}/i;
  const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const titleCase = (s) => s.replace(/\S+/g, w => (w.length <= 2 && /^[A-Z]+$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
  function cleanName(t) {
    const s = String(t || '').replace(/[^\p{L}\p{M}'.,\s-]/gu, ' ').replace(/\s*-\s*/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.,'-]+|[\s.,'-]+$/g, '').trim().slice(0, 80);
    if (!s) return '';
    return s === s.toUpperCase() || s === s.toLowerCase() ? titleCase(s) : s;
  }
  /** "Ibu Sari Wulandari" → "Sari Wulandari" (sapaan dipindah ke kolom hubungan). */
  function stripHonorific(name) {
    let w = String(name || '').split(/\s+/).filter(Boolean);
    while (w.length > 1 && HONORIFIC.test(w[0])) w = w.slice(1);
    return w.join(' ');
  }
  function relationOf(t) {
    const w = fold(String(t || '').trim().split(/\s+/)[0]);
    if (/^(ayah|bapak|bpk|pak|papa|papi)$/.test(w)) return 'Ayah';
    if (/^(ibu|bu|bunda|mama|mami)$/.test(w)) return 'Ibu';
    if (/^wali$/.test(w)) return 'Wali';
    return '';
  }
  function findClass(t) {
    const opts = (DB.getClassOptions() || []).slice().sort((a, b) => String(b).length - String(a).length);
    for (const k of opts) {
      const re = new RegExp('(^|[^\\p{L}\\p{N}])(?:kelas\\s*)?' + reEsc(k) + '(?=$|[^\\p{L}\\p{N}])', 'iu');
      const m = re.exec(t);
      if (m) return { kelas: k, hit: m[0] };
    }
    return null;
  }
  function findSubjects(t) {
    const out = [];
    let rest = t;
    DB.SUBTESTS.forEach(st => {
      const keys = [st.name, st.short, st.code].filter(Boolean).sort((a, b) => b.length - a.length);
      for (const k of keys) {
        const ci = k.length > 4;
        const re = new RegExp('(^|[^\\p{L}\\p{N}])' + reEsc(k) + '(?=$|[^\\p{L}\\p{N}])', ci ? 'iu' : 'u');
        if (re.test(rest)) { out.push(st.name); rest = rest.replace(re, '$1 '); break; }
      }
    });
    return { subjects: out, rest };
  }
  /** Satu baris teks bebas → data akun. */
  function parseFree(raw, role) {
    let t = String(raw == null ? '' : raw).replace(/\t/g, ' ').replace(/\u00a0/g, ' ').trim();
    if (!t) return null;
    t = t.replace(/^\s*(?:\d{1,4}\s*[.)]|[-•*–·])\s*/, '');
    const row = { name: '', phone: '', email: '', kelas: '', subjects: [], child: '', relation: '' };
    const em = EMAIL_RE.exec(t);
    if (em) { row.email = em[0].toLowerCase(); t = t.replace(em[0], ' '); }
    const ph = PHONE_RE.exec(t);
    if (ph) { row.phone = normPhone(ph[0]); t = t.replace(ph[0], ' '); }
    if (role === 'orangtua') {
      const m = /(?:^|[\s,;(|-])(?:nama\s+anak|anak(?:nya)?|ortu\s+dari|orang\s*tua\s+dari|wali\s+dari|mentee|siswa)\s*[:=-]?\s*([\p{L}'. ]{2,60})/iu.exec(t);
      if (m) { row.child = cleanName(m[1]); t = t.replace(m[0], ' '); }
    }
    if (role === 'siswa') {
      const k = findClass(t);
      if (k) { row.kelas = k.kelas; t = t.replace(k.hit, ' '); }
    }
    if (role === 'guru' || role === 'siswa') {
      const s = findSubjects(t);
      row.subjects = s.subjects; t = s.rest;
    }
    t = t.replace(/\b(?:nama(?:\s+lengkap)?|name|no\.?\s*(?:hp|wa|telp)|hp|telp|telepon|wa|whatsapp|email|e-mail|kelas|subtest|mapel)\s*[:=]/giu, ' ');
    if (role === 'orangtua') row.relation = relationOf(t);
    row.name = stripHonorific(cleanName(t.replace(/[|;:/()[\]{}<>"#@+=_*~^]/g, ' ')));
    return row.name || row.phone ? row : null;
  }
  const HEAD = {
    name: /^(nama(\s*(lengkap|tutor|mentee|siswa|orang\s*tua|ortu|wali))?|name|full\s*name)$/i,
    phone: /(^|\s)(no\.?\s*)?(hp|wa|whatsapp|telp|telepon|phone|ponsel|handphone|nomor(\s*hp|\s*wa)?)(\s|$)/i,
    email: /e-?mail/i,
    kelas: /^kelas(\s*utama)?$/i,
    subjects: /(subtest|mapel|mata\s*pelajaran|bidang)/i,
    child: /(nama\s*anak|^anak$|nama\s*(mentee|siswa)$|^(mentee|siswa)$|username\s*anak)/i,
    relation: /(hubungan|relasi)/i,
    eduStatus: /(status\s*pendidikan|jenjang|status\s*sekolah)/i
  };
  /** Tabel (baris pertama berisi kepala kolom) → data akun. null bila kepala tidak dikenali. */
  function parseTable(rows, role) {
    const top = rows.slice(0, 5);
    for (let h = 0; h < top.length; h++) {
      const head = top[h].map(c => String(c || '').trim());
      const col = {};
      head.forEach((c, i) => {
        if (!c) return;
        if (role === 'orangtua' && HEAD.child.test(c) && col.child == null) { col.child = i; return; }
        Object.keys(HEAD).forEach(k => { if (k !== 'child' && col[k] == null && HEAD[k].test(c)) col[k] = i; });
      });
      if (col.name == null) continue;
      return rows.slice(h + 1).map(r => {
        const g = (k) => (col[k] == null ? '' : String(r[col[k]] == null ? '' : r[col[k]]).trim());
        if (!r.some(c => String(c || '').trim())) return null;
        const row = { name: stripHonorific(cleanName(g('name'))), phone: normPhone(g('phone')), email: (EMAIL_RE.exec(g('email')) || [''])[0].toLowerCase(),
          kelas: '', subjects: [], child: g('child'), relation: '' };
        if (role === 'siswa' && g('kelas')) { const k = findClass(g('kelas')) || findClass('kelas ' + g('kelas')); row.kelas = k ? k.kelas : ''; }
        if ((role === 'guru' || role === 'siswa') && g('subjects')) row.subjects = DB.resolveSubjectNames(g('subjects'));
        if (role === 'siswa' && g('eduStatus')) row.eduStatus = DB.parseEduStatus(g('eduStatus'));
        if (role === 'orangtua') row.relation = ['Ayah', 'Ibu', 'Wali', 'Kakak', 'Lainnya'].find(x => fold(x) === fold(g('relation'))) || relationOf(g('relation')) || relationOf(g('name'));
        // Nomor HP di kolom lain (mis. kolom tanpa judul)
        if (!row.phone) { const any = r.map(String).find(c => PHONE_RE.test(c)); if (any) row.phone = normPhone(PHONE_RE.exec(any)[0]); }
        return row.name || row.phone ? row : null;
      }).filter(Boolean);
    }
    return null;
  }
  function parseText(text, role) {
    const lines = String(text || '').split(/\r?\n/);
    // Tempelan dari Excel/Sheets: kolom dipisah tab → coba sebagai tabel berkepala.
    if (lines.filter(l => l.includes('\t')).length >= 2) {
      const t = parseTable(lines.map(l => l.split('\t')), role);
      if (t) return t;
    }
    return lines.map(l => parseFree(l, role)).filter(Boolean);
  }
  async function readFileRows(file, role) {
    const name = String(file.name || '').toLowerCase();
    if (/\.(xlsx|xls|csv|tsv)$/.test(name)) {
      const rows = await Office.readTableFile(file);
      return parseTable(rows, role) || rows.map(r => parseFree(r.join(' '), role)).filter(Boolean);
    }
    if (/\.(docx|pdf|txt|md)$/.test(name)) {
      const res = await DocImport.readFile(file);
      return parseText((res.lines || []).map(l => l.text || '').join('\n'), role);
    }
    throw new Error('Gunakan berkas Excel (.xlsx/.csv), Word (.docx), PDF, atau teks (.txt).');
  }
  async function aiTidy(text, role) {
    const extra = role === 'siswa' ? `"kelas" (kelas utama; pilihan: ${DB.getClassOptions().join(', ') || '-'}) dan "subjects" (array subtest yang diikuti bila disebut; pilihan: ${DB.SUBTESTS.map(s => s.short).join(', ')})`
      : role === 'guru' ? `"subjects" (array subtest; pilihan: ${DB.SUBTESTS.map(s => s.short).join(', ')})`
        : '"child" (nama anak/mentee yang dipantau) dan "relation" (Ayah/Ibu/Wali)';
    const prompt = `Ubah daftar berikut menjadi JSON array objek {"name","phone","email",${role === 'orangtua' ? '"child","relation"' : role === 'siswa' ? '"kelas","subjects"' : '"subjects"'}}.
Aturan: name = nama lengkap orang itu tanpa sapaan (Bapak/Ibu/Kak) dan tanpa gelar; phone = nomor HP apa adanya; email boleh kosong; ${extra}.
Jangan mengarang data yang tidak ada. Satu orang = satu objek. Abaikan baris judul atau keterangan.
DAFTAR:
${String(text).slice(0, 12000)}`;
    const data = await AI.askJson(prompt, { system: 'Kamu asisten admin bimbel yang teliti. Jawab hanya JSON valid.', temperature: 0.1, maxTokens: 6000 });
    const list = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : (data && Array.isArray(data.rows) ? data.rows : []));
    return list.map(x => {
      if (!x || typeof x !== 'object') return null;
      const row = { name: stripHonorific(cleanName(x.name)), phone: normPhone(x.phone), email: (EMAIL_RE.exec(String(x.email || '')) || [''])[0].toLowerCase(),
        kelas: '', subjects: [], child: cleanName(x.child), relation: '' };
      if (role === 'siswa' && x.kelas) { const k = findClass(String(x.kelas)) || findClass('kelas ' + x.kelas); row.kelas = k ? k.kelas : ''; }
      if (role === 'guru' || role === 'siswa') row.subjects = DB.resolveSubjectNames((Array.isArray(x.subjects) ? x.subjects : [x.subjects]).filter(Boolean).join(','))
        .filter(n => DB.SUBTESTS.some(s => s.name === n));
      if (role === 'orangtua') row.relation = ['Ayah', 'Ibu', 'Wali'].find(r => fold(r) === fold(x.relation)) || '';
      return row.name || row.phone ? row : null;
    }).filter(Boolean);
  }

  /** Cocokkan nama anak dengan mentee aktif → { id, candidates }. */
  function matchChild(text, students) {
    const q = fold(text).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return { id: '', candidates: [] };
    const byUser = students.filter(s => fold(s.username) === q);
    if (byUser.length === 1) return { id: byUser[0].id, candidates: byUser };
    const nm = (s) => fold(s.name).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    let hit = students.filter(s => nm(s) === q);
    if (!hit.length) hit = students.filter(s => nm(s).startsWith(q + ' ') || q.startsWith(nm(s) + ' '));
    if (!hit.length) { const words = q.split(' '); hit = students.filter(s => words.every(w => nm(s).split(' ').includes(w))); }
    return { id: hit.length === 1 ? hit[0].id : '', candidates: hit.slice(0, 8) };
  }

  /* ============================ ruang kerja Akun Massal ============================ */
  function openBulk(role, opts) {
    const o = opts || {};
    const meta = ROLE[role];
    if (!meta) return;
    const admin = (global.Dashboard && Dashboard.currentUser) || null;
    if (!admin || admin.role !== 'admin') { UI.toast('Hanya admin yang dapat membuat akun massal.', 'error'); return; }
    const students = DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') !== 'Dikeluarkan')
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'id'));
    const phoneOwners = new Map();
    DB.getUsers().forEach(u => { const p = normPhone(u.phone || u.whatsapp); if (p && !phoneOwners.has(p + '|' + u.role)) phoneOwners.set(p + '|' + u.role, u); });
    const state = { rows: [], defKelas: '', defSubject: '', defEdu: '', busy: false, created: null };
    let dirty = false;

    const ws = ContentEditor.openWorkspace(`Tambah ${meta.label} Massal`,
      `Tempel daftar atau unggah berkas • username = kata pertama nama + 4 digit awal HP • password = kata terakhir nama + 4 digit akhir HP`,
      '<button type="button" class="btn btn-primary" id="baCreate" disabled>✅ Buat Akun</button>');
    ws.classList.add('ba-ws');
    const main = ws.querySelector('#ceMain');
    const side = ws.querySelector('#ceSide');
    const close = () => { ContentEditor.closeWorkspace(); if (typeof o.onDone === 'function') o.onDone(); };
    ws.querySelector('#ceBack').textContent = '← Tutup';
    ws.querySelector('#ceBack').addEventListener('click', () => {
      if (state.busy) return;
      if (dirty && !state.created && !UI.confirmDialog('Tutup tanpa membuat akun? Daftar yang sudah dirapikan akan hilang.')) return;
      close();
    });

    main.innerHTML = `
      <div class="form ce-form">
        <div class="ce-card">
          <h3 class="ce-h">1. Masukkan daftar ${esc(meta.plural)}</h3>
          <div class="form-group">
            <label for="baText">Tempel di sini (satu orang per baris)</label>
            <textarea id="baText" rows="8" class="ba-text" placeholder="${esc(role === 'orangtua'
              ? 'Contoh:\n1. Ibu Sari Wulandari 0812-3456-7890 anak: Andi Pratama\nBapak Budi, 081398765432, ortu dari Siti Aminah'
              : role === 'guru' ? 'Contoh:\nMaria Simanjuntak 081234567890 PK, PM\nBudi Hartono - +62 813 9876 5432 - budi@mail.com - PU'
                : 'Contoh:\n1. Andi Pratama 081234567890 Kelas 12-A\nSiti Aminah, +62 813-9876-5432, siti@gmail.com')}"></textarea>
          </div>
          <div class="ba-src">
            <label class="btn btn-secondary btn-sm ba-file">📎 Unggah berkas
              <input type="file" id="baFile" accept=".xlsx,.xls,.csv,.tsv,.docx,.pdf,.txt" hidden />
            </label>
            <span class="muted small">Excel, CSV, Word, PDF, atau teks. Tabel berkepala kolom (Nama, No HP, …) dikenali otomatis.</span>
          </div>
          <div class="flex-gap mt-1">
            <button type="button" class="btn btn-primary btn-sm" id="baParse">🔎 Rapikan otomatis</button>
            <button type="button" class="btn btn-secondary btn-sm" id="baAi" ${AI.ready() ? '' : 'disabled title="Aktifkan AI di Pengaturan terlebih dahulu"'}>✨ Rapikan dengan AI</button>
            <span class="muted small" id="baParseNote" aria-live="polite"></span>
          </div>
        </div>
        <div class="ce-card">
          <div class="flex-between ba-head">
            <h3 class="ce-h">2. Periksa & sunting</h3>
            <div class="flex-gap">
              ${role === 'siswa' ? `<label class="ba-def">Kelas utama bawaan
                <select id="baDefKelas"><option value="">— tidak ada —</option>${DB.getClassOptions().map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('')}</select></label>` : ''}
              ${role === 'guru' || role === 'siswa' ? `<label class="ba-def">Subtest bawaan
                <select id="baDefSub"><option value="">— tidak ada —</option>${DB.SUBTESTS.map(s => `<option value="${esc(s.name)}">${esc(s.short)}</option>`).join('')}</select></label>` : ''}
              ${role === 'siswa' ? `<label class="ba-def">Status pendidikan bawaan
                <select id="baDefEdu"><option value="">— tidak ada —</option>${DB.EDU_STATUSES.map(s => `<option value="${esc(s.key)}">${esc(s.label)}</option>`).join('')}</select></label>` : ''}
            </div>
          </div>
          <div id="baTable"><div class="empty"><div class="empty-icon">📋</div>Belum ada data. Tempel daftar lalu klik "Rapikan otomatis".</div></div>
        </div>
      </div>`;

    const note = main.querySelector('#baParseNote');
    const textEl = main.querySelector('#baText');
    textEl.addEventListener('input', () => { dirty = true; });

    function load(list, how) {
      const rows = list.slice(0, MAX_ROWS).map(r => {
        const m = role === 'orangtua' ? matchChild(r.child, students) : { id: '', candidates: [] };
        return Object.assign({ on: true }, r, { childId: m.id, candidates: m.candidates });
      });
      state.rows = rows;
      dirty = true;
      note.textContent = `${rows.length} baris terbaca${how ? ' ' + how : ''}${list.length > MAX_ROWS ? ` (dibatasi ${MAX_ROWS})` : ''}.`;
      paintTable();
    }
    main.querySelector('#baParse').addEventListener('click', () => {
      const rows = parseText(textEl.value, role);
      if (!rows.length) { UI.toast('Tidak ada nama atau nomor HP yang terbaca.', 'error'); return; }
      load(rows, 'dengan sistem pintar');
    });
    main.querySelector('#baAi').addEventListener('click', async (e) => {
      if (!textEl.value.trim()) { UI.toast('Tempel daftarnya terlebih dahulu.', 'error'); return; }
      const btn = e.currentTarget;
      UI.setBusy(btn, true);
      note.textContent = 'AI sedang merapikan daftar…';
      try {
        const rows = await aiTidy(textEl.value, role);
        if (!rows.length) throw new Error('AI tidak menemukan data akun di teks ini.');
        load(rows, `oleh ${AI.providerLabel('last')}`);
      } catch (err) {
        note.textContent = '';
        UI.toast(err.message || 'AI gagal merapikan daftar.', 'error');
      } finally { UI.setBusy(btn, false); }
    });
    main.querySelector('#baFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      note.textContent = 'Membaca ' + file.name + '…';
      try {
        const rows = await readFileRows(file, role);
        if (!rows.length) throw new Error('Tidak ada nama atau nomor HP yang terbaca dari berkas ini.');
        load(rows, 'dari ' + file.name);
      } catch (err) { note.textContent = ''; UI.toast(err.message || 'Berkas tidak dapat dibaca.', 'error'); }
    });
    const defK = main.querySelector('#baDefKelas');
    if (defK) defK.addEventListener('change', () => { state.defKelas = defK.value; paintTable(); });
    const defS = main.querySelector('#baDefSub');
    if (defS) defS.addEventListener('change', () => { state.defSubject = defS.value; paintTable(); });
    const defE = main.querySelector('#baDefEdu');
    if (defE) defE.addEventListener('change', () => { state.defEdu = defE.value; paintTable(); });

    /** Hitung kredensial & peringatan seluruh baris (urutan baris menentukan siapa yang dapat username pendek). */
    function evaluate() {
      const taken = takenUsernames();
      const seenPhone = new Map();
      return state.rows.map((r, i) => {
        const out = { i, problems: [], notes: [] };
        const words = nameWords(r.name);
        const phone = normPhone(r.phone);
        if (!words.length) out.problems.push('Nama belum diisi');
        if (!phone) out.problems.push(r.phone ? 'Nomor HP tidak valid' : 'Nomor HP wajib diisi');
        if (role === 'orangtua' && !r.childId) out.problems.push(r.candidates && r.candidates.length > 1 ? 'Pilih anak yang dimaksud' : 'Anak belum dipilih');
        if (phone) {
          const owner = phoneOwners.get(phone + '|' + role);
          if (owner) out.notes.push(`Nomor ini sudah dipakai ${owner.name} (@${owner.username})`);
          if (seenPhone.has(phone)) out.notes.push(`Nomor sama dengan baris ${seenPhone.get(phone) + 1}`);
          else seenPhone.set(phone, i);
        }
        if (r.on && !out.problems.length) {
          const cred = credentialsFor(r.name, phone, taken);
          out.cred = cred;
          if (cred) { taken.add(cred.username); if (cred.extended) out.notes.push('Username diperpanjang karena sudah dipakai'); }
        } else if (!out.problems.length) {
          out.cred = credentialsFor(r.name, phone, new Set());
        }
        return out;
      });
    }

    function paintTable() {
      const box = main.querySelector('#baTable');
      if (!state.rows.length) { box.innerHTML = '<div class="empty"><div class="empty-icon">📋</div>Belum ada data.</div>'; paintSide([]); return; }
      const ev = evaluate();
      const kelasOpts = DB.getClassOptions();
      box.innerHTML = `
        <div class="table-wrap ba-tablewrap"><table class="table ba-table">
          <thead><tr>
            <th><input type="checkbox" id="baAll" aria-label="Pilih semua" ${state.rows.every(r => r.on) ? 'checked' : ''} /></th>
            <th>#</th><th>Nama</th><th>No HP</th><th>Email</th>
            ${role === 'siswa' ? '<th>Kelas Utama</th><th>Status Pendidikan</th>' : ''}${role === 'guru' || role === 'siswa' ? '<th>Subtest</th>' : ''}${role === 'orangtua' ? '<th>Anak</th><th>Hubungan</th>' : ''}
            <th>Username</th><th>Password</th><th>Keterangan</th><th></th>
          </tr></thead>
          <tbody>${state.rows.map((r, i) => {
            const e = ev[i];
            const bad = e.problems.length > 0;
            const kelas = r.kelas || state.defKelas;
            const subs = r.subjects && r.subjects.length ? r.subjects : (state.defSubject ? [state.defSubject] : []);
            return `<tr class="${bad ? 'ba-bad' : ''} ${r.on ? '' : 'ba-off'}" data-i="${i}">
              <td><input type="checkbox" data-f="on" ${r.on ? 'checked' : ''} aria-label="Sertakan baris ${i + 1}" /></td>
              <td class="muted small">${i + 1}</td>
              <td><input class="ba-in" data-f="name" value="${esc(r.name)}" aria-label="Nama baris ${i + 1}" /></td>
              <td><input class="ba-in ba-phone" data-f="phone" inputmode="tel" value="${esc(r.phone)}" aria-label="Nomor HP baris ${i + 1}" /></td>
              <td><input class="ba-in" data-f="email" type="email" value="${esc(r.email)}" aria-label="Email baris ${i + 1}" /></td>
              ${role === 'siswa' ? `<td><select class="ba-in" data-f="kelas" aria-label="Kelas utama baris ${i + 1}"><option value="">—</option>${kelasOpts.map(k => `<option value="${esc(k)}" ${kelas === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></td>
                <td><select class="ba-in" data-f="eduStatus" aria-label="Status pendidikan baris ${i + 1}"><option value="">—</option>${DB.EDU_STATUSES.map(st => `<option value="${esc(st.key)}" ${(r.eduStatus || state.defEdu) === st.key ? 'selected' : ''}>${esc(st.label)}</option>`).join('')}</select></td>` : ''}
              ${role === 'guru' || role === 'siswa' ? `<td><input class="ba-in" data-f="subjects" value="${esc(subs.map(n => (DB.subtestByName(n) || {}).short || n).join(', '))}" placeholder="${role === 'siswa' ? 'kosong = semua' : 'PK, PM'}" aria-label="Subtest baris ${i + 1}" /></td>` : ''}
              ${role === 'orangtua' ? `<td><select class="ba-in" data-f="childId" aria-label="Anak baris ${i + 1}">
                  <option value="">${r.child ? esc('“' + r.child + '” — pilih') : '— pilih mentee —'}</option>
                  ${(r.candidates && r.candidates.length > 1 ? r.candidates : students).map(s => `<option value="${esc(s.id)}" ${r.childId === s.id ? 'selected' : ''}>${esc(s.name)}${s.kelas ? ' • ' + esc(s.kelas) : ''}</option>`).join('')}
                </select></td>
                <td><select class="ba-in" data-f="relation" aria-label="Hubungan baris ${i + 1}">${['', 'Ayah', 'Ibu', 'Wali', 'Kakak', 'Lainnya'].map(x => `<option value="${x}" ${(r.relation || '') === x ? 'selected' : ''}>${x || '—'}</option>`).join('')}</select></td>` : ''}
              <td class="mono">${e.cred ? esc(e.cred.username) : '<span class="muted">—</span>'}</td>
              <td class="mono">${e.cred ? esc(e.cred.password) : '<span class="muted">—</span>'}</td>
              <td class="small">${e.problems.map(p => `<div class="ba-err">⚠️ ${esc(p)}</div>`).join('')}${e.notes.map(n => `<div class="ba-note">ℹ️ ${esc(n)}</div>`).join('')}${!e.problems.length && !e.notes.length ? '<span class="ba-ok">✓ Siap</span>' : ''}</td>
              <td><button type="button" class="btn btn-sm btn-secondary" data-del="${i}" aria-label="Hapus baris ${i + 1}" title="Hapus baris">✕</button></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>
        <button type="button" class="btn btn-sm btn-secondary mt-1" id="baAdd">+ Tambah baris</button>`;
      box.querySelector('#baAll').addEventListener('change', (e) => { state.rows.forEach(r => { r.on = e.target.checked; }); paintTable(); });
      box.querySelector('#baAdd').addEventListener('click', () => {
        state.rows.push({ on: true, name: '', phone: '', email: '', kelas: '', subjects: [], child: '', relation: '', childId: '', candidates: [] });
        paintTable();
        const last = box.querySelector('tbody tr:last-child [data-f="name"]');
        if (last) last.focus();
      });
      box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { state.rows.splice(Number(b.dataset.del), 1); paintTable(); }));
      box.querySelectorAll('tr[data-i] [data-f]').forEach(el => {
        const i = Number(el.closest('tr').dataset.i);
        const f = el.dataset.f;
        const apply = () => {
          const r = state.rows[i];
          if (f === 'on') r.on = el.checked;
          else if (f === 'subjects') r.subjects = DB.resolveSubjectNames(el.value);
          else r[f] = el.value;
          dirty = true;
        };
        // Ketikan nama/HP: hitung ulang saat keluar kolom agar kursor tidak meloncat.
        if (el.tagName === 'INPUT' && el.type !== 'checkbox') el.addEventListener('change', () => { apply(); paintTable(); });
        else el.addEventListener('change', () => { apply(); paintTable(); });
      });
      if (global.Responsive) Responsive.apply(box);
      paintSide(ev);
    }

    function paintSide(ev) {
      const ready = ev.filter(e => state.rows[e.i].on && !e.problems.length && e.cred);
      const bad = ev.filter(e => state.rows[e.i].on && e.problems.length);
      const btn = ws.querySelector('#baCreate');
      btn.disabled = !ready.length || state.busy;
      btn.textContent = ready.length ? `✅ Buat ${ready.length} Akun` : '✅ Buat Akun';
      side.innerHTML = `
        <div class="ce-side-head"><h3>${meta.icon} Ringkasan</h3><p class="muted small">Akun ${esc(meta.plural)} yang akan dibuat</p></div>
        <div class="ce-preview">
          <div class="ba-stats">
            <div><strong>${ready.length}</strong><span>siap dibuat</span></div>
            <div class="${bad.length ? 'is-warn' : ''}"><strong>${bad.length}</strong><span>perlu diperbaiki</span></div>
            <div><strong>${state.rows.filter(r => !r.on).length}</strong><span>tidak dipilih</span></div>
          </div>
          <div class="ba-rule">
            <div class="ba-rule-h">Rumus akun</div>
            <div><span class="muted small">Username</span> <code>kata pertama nama + 4 digit awal HP</code></div>
            <div><span class="muted small">Password</span> <code>kata terakhir nama + 4 digit akhir HP</code></div>
            <div class="muted small mt-1">Contoh: Andi Pratama, 0812-3456-7890 → <code>andi0812</code> / <code>pratama7890</code>.
              Bila username sudah dipakai, digit HP ditambah: <code>andi08123</code>.</div>
          </div>
          ${Auth.isServer() ? '<p class="muted small">🔐 Password tersimpan terenkripsi sehingga admin tetap bisa melihatnya lewat tombol <strong>Lihat Password</strong>.</p>' : ''}
          ${role === 'siswa' ? '<p class="muted small">Mentee otomatis masuk kelas subtest dari kelas utama dan subtest yang diisi. Subtest kosong = semua subtest kelas utama.</p>' : ''}
        </div>`;
    }
    paintSide([]);

    ws.querySelector('#baCreate').addEventListener('click', async () => {
      const ev = evaluate();
      const todo = ev.filter(e => state.rows[e.i].on && !e.problems.length && e.cred);
      if (!todo.length) return;
      const warn = todo.filter(e => e.notes.some(n => /sudah dipakai .*@|Nomor sama/.test(n))).length;
      if (!UI.confirmDialog(`Buat ${todo.length} akun ${meta.plural}?${warn ? `\n\n${warn} baris memakai nomor HP yang sudah terdaftar/kembar.` : ''}`)) return;
      state.busy = true;
      const btn = ws.querySelector('#baCreate');
      UI.setBusy(btn, true);
      btn.textContent = 'Membuat akun…';
      const made = [];
      const failed = [];
      try {
        for (let n = 0; n < todo.length; n += CHUNK) {
          const part = todo.slice(n, n + CHUNK);
          const batch = [];
          part.forEach(e => {
            const r = state.rows[e.i];
            const c = e.cred;
            if (DB.findUserByUsername(c.username)) { failed.push({ name: r.name, reason: 'Username sudah dipakai' }); return; }
            const rec = { id: DB.uid('u'), role, name: r.name.trim(), username: c.username, email: (r.email || '').trim(), password: c.password,
              status: 'Aktif', birthDate: '', photo: '', religion: '', createdAt: Date.now() };
            if (role === 'siswa') Object.assign(rec, { kelas: r.kelas || state.defKelas || '', subtests: r.subjects && r.subjects.length ? r.subjects : (state.defSubject ? [state.defSubject] : []),
              phone: c.phone, targetUniv: '', targetMajor: '', eduStatus: DB.eduStatusMeta(r.eduStatus || state.defEdu) ? (r.eduStatus || state.defEdu) : '' });
            if (role === 'guru') {
              const subs = r.subjects && r.subjects.length ? r.subjects : (state.defSubject ? [state.defSubject] : []);
              Object.assign(rec, { subjects: subs, subject: subs[0] || '', whatsapp: c.phone, salaryRate: 0 });
            }
            if (role === 'orangtua') Object.assign(rec, { phone: c.phone, relation: r.relation || 'Wali', childIds: r.childId ? [r.childId] : [] });
            DB.addUser(rec);
            batch.push({ rec, password: c.password, row: r });
          });
          if (Auth.isServer() && global.Sync && Sync.flush) await Sync.flush();
          batch.forEach(b => {
            if (DB.getUser(b.rec.id)) made.push(b);
            else failed.push({ name: b.rec.name, reason: 'Ditolak server' });
          });
          btn.textContent = `Membuat akun… ${Math.min(n + CHUNK, todo.length)}/${todo.length}`;
        }
        if (role === 'orangtua') {
          made.forEach(b => { if (b.rec.childIds.length) DB.notifyUsers(b.rec.childIds, { type: 'info', icon: '👨‍👩‍👦', title: 'Akun orang tua terhubung', body: `${b.rec.name} kini dapat memantau perkembangan belajar Anda.`, link: 'profile' }); });
        }
      } catch (err) {
        UI.toast('Sebagian akun gagal dibuat: ' + (err.message || err), 'error');
      } finally {
        state.busy = false;
        UI.setBusy(btn, false);
      }
      state.created = made;
      showResult(made, failed);
    });

    function showResult(made, failed) {
      ws.querySelector('#baCreate').remove();
      const list = made.map(b => ({ name: b.rec.name, username: b.rec.username, password: b.password, phone: b.rec.phone || b.rec.whatsapp || '', kelas: b.rec.kelas || '',
        child: role === 'orangtua' && b.rec.childIds[0] ? (DB.getUser(b.rec.childIds[0]) || {}).name || '' : '' }));
      main.innerHTML = `
        <div class="form ce-form">
          <div class="ce-card">
            <h3 class="ce-h">✅ ${made.length} akun ${esc(meta.plural)} dibuat${failed.length ? ` • ${failed.length} gagal` : ''}</h3>
            ${failed.length ? `<div class="alert alert-warning small">${failed.map(f => `${esc(f.name)}: ${esc(f.reason)}`).join('<br>')}</div>` : ''}
            <p class="muted small">Bagikan username & password ke pemilik akun. Sarankan mereka mengganti password setelah masuk pertama kali.</p>
            <div class="flex-gap mb-2">
              <button type="button" class="btn btn-primary btn-sm" id="baXlsx">⬇️ Unduh Excel</button>
              <button type="button" class="btn btn-secondary btn-sm" id="baCopy">📋 Salin semua</button>
            </div>
            ${credentialTable(list, { wa: true })}
          </div>
        </div>`;
      bindCredentialTable(main, list, `akun_${role}_${UI.todayYMD()}`);
    }
  }

  /* ============================ tabel kredensial bersama ============================ */
  function waText(r) {
    const first = String(r.name || '').split(/\s+/)[0] || '';
    const url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'index.html';
    return `Halo ${first}, berikut akun LMS Rubela:\nUsername: ${r.username}\nPassword: ${r.password}\nMasuk di: ${url}\nDemi keamanan, ganti password setelah masuk.`;
  }
  function waLink(r) {
    const p = normPhone(r.phone);
    return p ? 'https://wa.me/62' + p.slice(1) + '?text=' + encodeURIComponent(waText(r)) : '';
  }
  function credentialTable(list, opts) {
    const o = opts || {};
    return `<div class="table-wrap"><table class="table ba-cred">
      <thead><tr><th>Nama</th><th>Username</th><th>Password</th><th>No HP</th>${list.some(r => r.kelas) ? '<th>Kelas</th>' : ''}${list.some(r => r.child) ? '<th>Anak</th>' : ''}<th></th></tr></thead>
      <tbody>${list.map((r, i) => `<tr>
        <td><strong>${esc(r.name)}</strong></td>
        <td class="mono">${esc(r.username)}</td>
        <td class="mono">${r.password ? esc(r.password) : `<span class="muted small">${esc(r.missing || '—')}</span>`}</td>
        <td>${esc(r.phone || '-')}</td>
        ${list.some(x => x.kelas) ? `<td>${esc(r.kelas || '-')}</td>` : ''}${list.some(x => x.child) ? `<td>${esc(r.child || '-')}</td>` : ''}
        <td class="actions">
          ${r.password ? `<button type="button" class="btn btn-sm btn-secondary" data-copy="${i}" title="Salin username & password">📋</button>` : ''}
          ${o.wa && r.password && waLink(r) ? `<a class="btn btn-sm btn-secondary" href="${esc(waLink(r))}" target="_blank" rel="noopener" title="Kirim lewat WhatsApp">💬</a>` : ''}
          ${o.reset && !r.password ? `<button type="button" class="btn btn-sm btn-primary" data-reset="${i}">Atur ulang</button>` : ''}
        </td></tr>`).join('')}</tbody></table></div>`;
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); UI.toast('Disalin.', 'success'); }
    catch (e) { UI.toast('Browser menolak menyalin. Pilih teksnya lalu salin manual.', 'error'); }
  }
  function bindCredentialTable(root, list, fileBase) {
    bindCredentialRows(root, list);
    bindCredentialTools(root, list, fileBase);
  }
  function bindCredentialRows(root, list) {
    root.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => {
      const r = list[Number(b.dataset.copy)];
      copyText(`${r.name}\nUsername: ${r.username}\nPassword: ${r.password}`);
    }));
  }
  function bindCredentialTools(root, list, fileBase) {
    const all = () => list.filter(r => r.password).map(r => `${r.name} — ${r.username} / ${r.password}`).join('\n');
    const cp = root.querySelector('#baCopy');
    if (cp) cp.addEventListener('click', () => copyText(all()));
    const xl = root.querySelector('#baXlsx');
    if (xl) xl.addEventListener('click', () => {
      const rows = list.map(r => Object.assign({ Nama: r.name, Username: r.username, Password: r.password || '', 'No HP': r.phone || '' },
        r.kelas ? { Kelas: r.kelas } : {}, r.child ? { Anak: r.child } : {}));
      if (typeof XLSX !== 'undefined') {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Akun');
        XLSX.writeFile(wb, fileBase + '.xlsx');
      } else {
        const head = Object.keys(rows[0] || { Nama: '' });
        const csv = [head.join(',')].concat(rows.map(r => head.map(h => '"' + String(r[h] == null ? '' : r[h]).replace(/"/g, '""') + '"').join(','))).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv' }));
        a.download = fileBase + '.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    });
  }

  /* ============================ Lihat Password ============================ */
  const REVEAL_MS = 3 * 60 * 1000;      // daftar password ditutup otomatis setelah 3 menit
  /** Status brankas (tanpa membuka isinya) untuk daftar akun. Mode lokal: semua tersimpan. */
  async function vaultStatus(ids) {
    if (!Auth.isServer()) return { stored: new Set(ids), source: 'local' };
    const r = await Sync.api('pw_vault', { mode: 'status', ids });
    if (!r.ok) throw new Error(r.error || 'Status password tidak dapat dibaca.');
    return { stored: new Set(r.stored || []), source: r.source };
  }
  async function reveal(ids, adminPassword) {
    if (!Auth.isServer()) {
      const ok = await Auth.matchesAccountPassword(adminPassword);
      if (!ok) return { ok: false, error: 'Password admin salah.' };
      const out = {};
      ids.forEach(id => { const u = DB.getUser(id); if (u && u.password && u.role !== 'admin') out[id] = u.password; });
      return { ok: true, passwords: out, source: 'local' };
    }
    return Sync.api('pw_vault', { mode: 'reveal', ids, password: adminPassword });
  }

  function openPasswords(role, opts) {
    const o = opts || {};
    const meta = ROLE[role];
    const admin = (global.Dashboard && Dashboard.currentUser) || null;
    if (!meta || !admin || admin.role !== 'admin') { UI.toast('Hanya admin yang dapat melihat password akun.', 'error'); return; }
    const users = (o.users || DB.getUsers().filter(u => u.role === role)).filter(u => u.role !== 'admin')
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'id'));
    if (!users.length) { UI.toast(`Belum ada akun ${meta.plural}.`, 'info'); return; }
    UI.modal.open(`🔑 Password Akun ${meta.label}`, `
      <form id="pwvForm" class="form">
        <p class="muted small">Untuk melihat password ${users.length} akun ${esc(meta.plural)}, masukkan ulang password admin Anda.
          Daftar ditutup otomatis setelah 3 menit dan setiap pembukaan dicatat di Riwayat Aktivitas.</p>
        <div class="form-group"><label for="pwvPass">Password admin</label>
          <input id="pwvPass" type="password" autocomplete="current-password" required /></div>
        <div id="pwvErr" class="alert alert-error hidden"></div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="pwvCancel">Batal</button>
          <button type="submit" class="btn btn-primary">Tampilkan</button>
        </div>
      </form>`);
    document.getElementById('pwvCancel').addEventListener('click', () => UI.modal.close());
    document.getElementById('pwvForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('[type=submit]');
      const errEl = document.getElementById('pwvErr');
      errEl.classList.add('hidden');
      UI.setBusy(btn, true);
      let res;
      try { res = await reveal(users.map(u => u.id), document.getElementById('pwvPass').value); }
      catch (err) { res = { ok: false, error: err.message }; }
      UI.setBusy(btn, false);
      if (!res || !res.ok) { errEl.textContent = (res && res.error) || 'Gagal membuka password.'; errEl.classList.remove('hidden'); return; }
      DB.logActivity('user.password_view', `Melihat password ${Object.keys(res.passwords || {}).length} akun ${meta.plural}`, null);
      showPasswords(role, users, res);
    });
  }

  function showPasswords(role, users, res) {
    const meta = ROLE[role];
    const pw = res.passwords || {};
    const broken = new Set(res.broken || []);
    const list = users.map(u => ({ id: u.id, name: u.name, username: u.username, password: pw[u.id] || '',
      phone: u.phone || u.whatsapp || '', kelas: role === 'siswa' ? (u.kelas || '') : '',
      missing: broken.has(u.id) ? 'Kunci brankas berubah — atur ulang' : 'Belum tersimpan — atur ulang' }));
    const missing = list.filter(r => !r.password).length;
    UI.modal.open(`🔑 Password Akun ${meta.label}`, `
      <div class="pwv">
        ${res.source === 'db' ? `<div class="alert alert-warning small">Kunci enkripsi password masih disimpan di database. Untuk keamanan lebih baik,
          atur env <code>PASSWORD_VAULT_KEY</code> (minimal 16 karakter acak) di Vercel lalu atur ulang password akun.</div>` : ''}
        ${missing ? `<div class="alert alert-info small">${missing} akun dibuat sebelum fitur ini ada, jadi passwordnya tidak pernah tersimpan dan tidak dapat dibaca
          (hanya hash). Klik <strong>Atur ulang</strong> untuk memberi password baru dengan rumus nama + nomor HP.</div>` : ''}
        <div class="flex-gap mb-2">
          <input type="search" id="pwvQ" class="input" placeholder="Cari nama atau username…" aria-label="Cari akun" style="flex:1;min-width:180px;" />
          <button type="button" class="btn btn-secondary btn-sm" id="baXlsx">⬇️ Unduh Excel</button>
          <button type="button" class="btn btn-secondary btn-sm" id="baCopy">📋 Salin semua</button>
        </div>
        <div id="pwvList"></div>
        <p class="muted small mt-1" id="pwvTimer" aria-live="polite"></p>
      </div>`, { fullscreenToggle: true, fullKey: 'pw-vault' });
    const paint = (q) => {
      const box = document.getElementById('pwvList');
      if (!box) return;
      const f = fold(q || '');
      const shown = list.filter(r => !f || fold(r.name).includes(f) || fold(r.username).includes(f));
      box.innerHTML = credentialTable(shown, { wa: true, reset: true });
      bindCredentialRows(box, shown);
      box.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', () => resetOne(shown[Number(b.dataset.reset)], () => paint(document.getElementById('pwvQ').value))));
    };
    paint('');
    bindCredentialTools(document.querySelector('.pwv'), list, `password_${role}_${UI.todayYMD()}`);
    document.getElementById('pwvQ').addEventListener('input', (e) => paint(e.target.value));
    const until = Date.now() + REVEAL_MS;
    const timer = setInterval(() => {
      const el = document.getElementById('pwvTimer');
      if (!el) { clearInterval(timer); return; }
      const left = Math.max(0, until - Date.now());
      el.textContent = `Ditutup otomatis dalam ${Math.ceil(left / 1000)} detik.`;
      if (!left) { clearInterval(timer); UI.modal.close(); }
    }, 1000);

    function resetOne(r, done) {
      const u = DB.getUser(r.id);
      if (!u) return;
      const cred = credentialsFor(u.name, u.phone || u.whatsapp, new Set());
      let next = cred ? cred.password : '';
      if (!next) {
        const typed = global.prompt(`${u.name} belum punya nomor HP yang valid. Ketik password baru (minimal 6 karakter):`, '');
        if (typed == null) return;
        next = String(typed).trim();
      } else if (!UI.confirmDialog(`Atur ulang password ${u.name} menjadi "${next}"?\nSesi login lamanya akan dikeluarkan.`)) return;
      if (next.length < 6) { UI.toast('Password minimal 6 karakter.', 'error'); return; }
      DB.updateUser(u.id, { password: next });
      r.password = next;
      UI.toast(`Password ${u.name} diatur ulang.`, 'success');
      done();
    }
  }

  global.Accounts = {
    openBulk, openPasswords, vaultStatus,
    normPhone, nameWords, credentialsFor, parseFree, parseText, parseTable, matchChild, waLink
  };
})(window);
