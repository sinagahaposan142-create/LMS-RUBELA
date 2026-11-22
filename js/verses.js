/* =====================================================================
 * js/verses.js — Ayat Harian sesuai agama mentee
 * ---------------------------------------------------------------------
 * Admin mengelola ayat per agama (rujukan, isi, sumber terjemahan,
 * jadwal tanggal opsional, status tinjauan) di atas 500 ayat bawaan
 * (js/verses-data.js), termasuk impor massal Excel/Word/PDF dibantu AI.
 * Mentee melihat ayat hari ini sesuai isian "Agama" di profilnya. Ayat
 * berganti setiap hari (zona waktu LMS) secara berurutan; setelah semua ayat
 * tampil, putaran diulang dari awal. Ayat bertanggal tampil tepat di tanggalnya.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const ICON = { 'Islam': '☪️', 'Kristen Protestan': '✝️', 'Katolik': '✝️', 'Hindu': '🕉️', 'Buddha': '☸️', 'Konghucu': '☯️' };
  const todayYmd = () => DB.ymdInTz(Date.now(), DB.getSettings().lmsTimezone || 'WIB');

  function verseBlock(v, big) {
    return `<blockquote class="vs-quote ${big ? 'is-big' : ''}"><p>${esc(v.text)}</p>
      <footer><strong>${esc(v.reference)}</strong>${v.source ? ` <span>• ${esc(v.source)}</span>` : ''}</footer></blockquote>`;
  }

  /** Kartu di Overview mentee. */
  function cardHtml(user) {
    if (DB.getSettings().verseEnabled === false) return '';
    const me = DB.getUser(user.id) || user;
    if (!me.religion) {
      return `<div class="card vs-card is-empty"><div class="vs-head">📖 Ayat Harian</div>
        <p class="muted small">Isi kolom <strong>Agama</strong> di Profil agar ayat harian sesuai keyakinanmu tampil di sini.</p>
        <button type="button" class="btn btn-sm btn-secondary" data-vs-go="profile">Isi di Profil</button></div>`;
    }
    const c = DB.verseCycle(me.religion, todayYmd());
    const v = c && c.verse;
    return `<div class="card vs-card"><div class="vs-head">${ICON[me.religion] || '📖'} Ayat Harian <span>${esc(me.religion)} • ${UI.fmtYMD(todayYmd())}</span></div>
      ${v ? verseBlock(v) : `<p class="muted small">Admin belum menambahkan ayat untuk agama ${esc(me.religion)}.</p>`}
      ${v ? `<button type="button" class="btn btn-sm btn-ghost" data-vs-go="ayat">Renungkan ayat hari ini →</button>` : ''}</div>`;
  }
  function bindCard(root) {
    root.querySelectorAll('[data-vs-go]').forEach(b => b.addEventListener('click', () => Dashboard.navigate(b.dataset.vsGo)));
  }

  function renderPage(container, user) {
    const me = DB.getUser(user.id) || user;
    if (DB.getSettings().verseEnabled === false) { container.innerHTML = '<div class="empty"><div class="empty-icon">📖</div>Ayat harian sedang dinonaktifkan admin.</div>'; return; }
    if (!me.religion) {
      container.innerHTML = `<div class="card"><div class="empty"><div class="empty-icon">📖</div>Pilih agamamu terlebih dahulu.
        <form id="vsRel" class="form mt-2" style="max-width:340px;margin-inline:auto;"><select name="r" class="input" required><option value="">— pilih agama —</option>${DB.RELIGIONS.map(r => `<option>${esc(r)}</option>`).join('')}</select>
        <button class="btn btn-primary btn-sm mt-1" type="submit">Simpan</button></form></div></div>`;
      container.querySelector('#vsRel').addEventListener('submit', (e) => {
        e.preventDefault();
        if (!DB.RELIGIONS.includes(e.target.r.value)) return;
        DB.updateUser(me.id, { religion: e.target.r.value }); UI.toast('Agama disimpan.'); renderPage(container, user);
      });
      return;
    }
    const t = todayYmd();
    const c = DB.verseCycle(me.religion, t);
    const today = c && c.verse;
    const pct = c && c.total ? Math.round((c.pos + 1) / c.total * 100) : 0;
    container.innerHTML = `
      <section class="card vs-hero"><div class="vs-hero-ic">${ICON[me.religion] || '📖'}</div>
        <div class="vs-eyebrow">Ayat hari ini • ${esc(me.religion)} • ${UI.fmtYMD(t)}</div>
        ${today ? verseBlock(today, true) : `<p class="muted">Admin belum menambahkan ayat untuk agama ${esc(me.religion)}.</p>`}
        ${c && c.total ? `<div class="vs-cycle" role="group" aria-label="Putaran ayat">
          <div class="vs-cycle-top"><span>${c.pinned ? 'Ayat khusus hari ini' : `Ayat ke-${c.pos + 1} dari ${c.total}`}</span><span>Putaran ke-${c.round}</span></div>
          <div class="vs-cycle-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
          <p class="muted small">Setiap hari tampil satu ayat baru. Setelah ${c.total} ayat selesai, putaran dimulai lagi dari awal.</p></div>` : ''}
        <p class="muted small">Ayat berganti otomatis setiap hari pukul 00.00 ${esc(DB.getSettings().lmsTimezone || 'WIB')}. Agama dapat diubah di menu Profil.</p></section>`;
  }

  function renderAdmin(container, admin) {
    const st = DB.getSettings();
    const verses = DB.allVerses();
    const t = todayYmd();
    const students = DB.getUsers().filter(u => u.role === 'siswa');
    container.innerHTML = `
      <div class="alert alert-info small">Pastikan teks ayat dan terjemahan berasal dari sumber resmi (mis. Terjemahan Kemenag RI, Alkitab LAI, atau kitab resmi tiap agama) dan sudah ditinjau. Ayat yang belum ditinjau ditandai <span class="badge badge-warning">Perlu ditinjau</span>.</div>
      <div class="vs-grid">${DB.RELIGIONS.map(r => { const v = DB.verseOfDay(r, t); const n = students.filter(s => s.religion === r).length;
        return `<div class="card vs-today"><div class="vs-head">${ICON[r]} ${esc(r)} <span>${n} mentee • ${verses.filter(x => x.religion === r && x.active !== false).length} ayat aktif</span></div>
          ${v ? `<p class="small">${esc(v.text.slice(0, 160))}${v.text.length > 160 ? '…' : ''}</p><div class="muted small"><strong>${esc(v.reference)}</strong></div>` : '<p class="muted small">Belum ada ayat aktif.</p>'}</div>`; }).join('')}</div>
      <div class="muted small mb-1">${students.filter(s => !s.religion).length} mentee belum mengisi agama.</div>
      <div class="card"><div class="card-header">${UI.secHead('📖', `Daftar Ayat (${verses.length})`, `${verses.filter(v => v.builtin).length} bawaan + ${verses.filter(v => !v.builtin).length} tambahan • tanpa tanggal dirotasi berurutan, bertanggal tampil tepat pada tanggalnya`)}
        <div class="flex-gap"><label class="check-row" style="margin:0;"><input type="checkbox" id="vsOn" ${st.verseEnabled !== false ? 'checked' : ''}/> Aktif</label>
          <button type="button" class="btn btn-secondary btn-sm" id="vsBulk">⬆ Impor massal</button>
          <button type="button" class="btn btn-primary btn-sm" id="vsAdd">+ Tambah Ayat</button></div></div><div id="vsList"></div></div>`;
    container.querySelector('#vsOn').addEventListener('change', (e) => { DB.setSetting('verseEnabled', e.target.checked); UI.toast('Pengaturan ayat harian disimpan.'); });
    container.querySelector('#vsAdd').addEventListener('click', () => openForm(container, admin));
    container.querySelector('#vsBulk').addEventListener('click', () => openBulk(container, admin));
    DataSearch.mount({
      container: container.querySelector('#vsList'), items: verses.slice().sort((a, b) => a.religion.localeCompare(b.religion) || a._order - b._order), stateKey: 'verses-admin',
      placeholder: 'Cari isi ayat, rujukan, atau sumber…', fields: v => [v.text, v.reference, v.source, v.religion],
      filters: [{ key: 'r', label: 'Semua agama', get: v => v.religion, options: DB.RELIGIONS.map(r => ({ value: r, label: r })) },
        { key: 'st', label: 'Semua status', get: v => [v.active !== false ? 'on' : 'off', v.reviewed ? 'rev' : 'unrev'],
          options: [{ value: 'on', label: 'Aktif' }, { value: 'off', label: 'Nonaktif' }, { value: 'rev', label: 'Sudah ditinjau' }, { value: 'unrev', label: 'Perlu ditinjau' }] },
        { key: 'src', label: 'Semua asal', get: v => (v.builtin ? 'b' : 'a'), options: [{ value: 'b', label: 'Bawaan' }, { value: 'a', label: 'Tambahan admin' }] }],
      pageSize: 15, empty: 'Belum ada ayat.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table"><thead><tr><th>Agama</th><th>Ayat</th><th>Jadwal</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${rows.map(v => `<tr><td>${ICON[v.religion] || ''} ${esc(v.religion)}</td>
          <td><strong>${ctx.highlight(v.reference)}</strong><div class="small">${ctx.highlight(v.text.slice(0, 180))}${v.text.length > 180 ? '…' : ''}</div><div class="muted small">${ctx.highlight(v.source || '')}</div></td>
          <td>${v.date ? UI.fmtYMD(v.date) : '<span class="muted small">rotasi harian</span>'}</td>
          <td>${v.active !== false ? '<span class="badge badge-success">Aktif</span>' : '<span class="badge badge-gray">Nonaktif</span>'} ${v.reviewed ? '<span class="badge badge-info">Ditinjau</span>' : '<span class="badge badge-warning">Perlu ditinjau</span>'}${v.builtin ? ' <span class="badge badge-gray">Bawaan</span>' : ''}</td>
          <td class="actions"><button type="button" class="btn btn-sm btn-secondary" data-vs-edit="${esc(v.id)}">Edit</button>${v.builtin
            ? (v.active !== false ? `<button type="button" class="btn btn-sm btn-ghost" data-vs-off="${esc(v.id)}">Nonaktifkan</button>` : `<button type="button" class="btn btn-sm btn-ghost" data-vs-on="${esc(v.id)}">Aktifkan</button>`)
            : `<button type="button" class="btn btn-sm btn-danger" data-vs-del="${esc(v.id)}">Hapus</button>`}</td></tr>`).join('')}</tbody></table></div>`,
      onPaint: (box) => {
        const find = (id) => DB.allVerses().find(v => v.id === id);
        box.querySelectorAll('[data-vs-edit]').forEach(b => b.addEventListener('click', () => openForm(container, admin, find(b.dataset.vsEdit))));
        box.querySelectorAll('[data-vs-off], [data-vs-on]').forEach(b => b.addEventListener('click', () => {
          const v = find(b.dataset.vsOff || b.dataset.vsOn);
          if (!v) return;
          try { DB.saveVerse(Object.assign({}, v, { active: !!b.dataset.vsOn }), admin); UI.toast(b.dataset.vsOn ? 'Ayat diaktifkan.' : 'Ayat bawaan dinonaktifkan.'); renderAdmin(container, admin); } catch (e) { UI.toast(e.message, 'error'); }
        }));
        box.querySelectorAll('[data-vs-del]').forEach(b => b.addEventListener('click', () => {
          if (!UI.confirmDialog('Hapus ayat ini?')) return;
          try { DB.deleteVerse(b.dataset.vsDel, admin); UI.toast('Ayat dihapus.'); renderAdmin(container, admin); } catch (e) { UI.toast(e.message, 'error'); }
        }));
      }
    });
  }

  function openForm(container, admin, v) {
    UI.modal.open(v ? 'Edit Ayat' : 'Tambah Ayat', `<form id="vsForm" class="form">
      <div class="form-row"><div class="form-group"><label>Agama</label><select name="religion" class="input" required>${DB.RELIGIONS.map(r => `<option ${v && v.religion === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
        <div class="form-group"><label>Rujukan</label><input name="reference" class="input" maxlength="120" required value="${esc(v ? v.reference : '')}" placeholder="mis. QS. Al-Insyirah [94]: 5–6" /></div></div>
      <div class="form-group"><label>Isi ayat / terjemahan</label><textarea name="text" rows="4" maxlength="1200" required>${esc(v ? v.text : '')}</textarea></div>
      <div class="form-row"><div class="form-group"><label>Sumber terjemahan</label><input name="source" class="input" maxlength="120" value="${esc(v ? v.source : '')}" placeholder="mis. Terjemahan Kemenag RI" /></div>
        <div class="form-group"><label>Tampilkan pada tanggal (opsional)</label><input type="date" name="date" class="input" value="${esc(v ? v.date : '')}" /></div></div>
      <label class="check-row"><input type="checkbox" name="active" ${!v || v.active !== false ? 'checked' : ''}/> Aktif</label>
      <label class="check-row"><input type="checkbox" name="reviewed" ${v && v.reviewed ? 'checked' : ''}/> Teks sudah ditinjau dari sumber resmi</label>
      <div id="vsErr" class="alert alert-error hidden"></div>
      <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-secondary" data-close>Batal</button><button class="btn btn-primary" type="submit">Simpan</button></div></form>`);
    const f = document.getElementById('vsForm');
    f.querySelector('[data-close]').addEventListener('click', () => UI.modal.close());
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        DB.saveVerse({ id: v ? v.id : null, religion: f.religion.value, reference: f.reference.value, text: f.text.value, source: f.source.value,
          date: f.date.value, active: f.active.checked, reviewed: f.reviewed.checked }, admin);
        UI.modal.close(); UI.toast('Ayat disimpan.'); renderAdmin(container, admin);
      } catch (ex) { const er = f.querySelector('#vsErr'); er.textContent = ex.message; er.classList.remove('hidden'); }
    });
  }

  /** Impor massal: Excel/CSV/Word/PDF/teks (+ rapikan dengan AI). Baris teks: "Agama | Rujukan | Isi | Sumber". */
  function openBulk(container, admin) {
    const keyOf = (v) => v.religion + '|' + String(v.reference || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const rel = (x) => { const n = String(x || '').toLowerCase(); return DB.RELIGIONS.find(r => r.toLowerCase() === n) || (/protestan|kristen/.test(n) ? 'Kristen Protestan' : /katolik/.test(n) ? 'Katolik' : /islam|muslim/.test(n) ? 'Islam' : /hindu/.test(n) ? 'Hindu' : /buddh|budha/.test(n) ? 'Buddha' : /kong|khong|confu/.test(n) ? 'Konghucu' : ''); };
    BulkImport.open({
      title: 'Impor Massal Ayat', subtitle: 'Excel, Word, PDF, atau teks — dapat dirapikan dengan AI', noun: 'ayat', templateName: 'templat-ayat-harian',
      fields: [
        { key: 'religion', label: 'Agama', required: true, options: DB.RELIGIONS, aliases: ['religion', 'keyakinan'] },
        { key: 'reference', label: 'Rujukan', required: true, max: 120, aliases: ['ref', 'ayat', 'kitab', 'surah', 'pasal'] },
        { key: 'text', label: 'Isi', required: true, max: 1200, wide: true, aliases: ['teks', 'terjemahan', 'isi ayat', 'bunyi'] },
        { key: 'source', label: 'Sumber', max: 120, aliases: ['sumber terjemahan', 'terjemahan oleh'] }
      ],
      template: [['Islam', 'QS. Al-Baqarah [2]: 286', 'Allah tidak membebani seseorang melainkan sesuai dengan kesanggupannya.', 'Terjemahan Kemenag RI'],
        ['Kristen Protestan', 'Filipi 4:13', 'Segala perkara dapat kutanggung di dalam Dia yang memberi kekuatan kepadaku.', 'Alkitab TB (LAI)']],
      pastePlaceholder: 'Satu ayat per baris:\nIslam | QS. Al-Baqarah [2]: 286 | Allah tidak membebani … | Terjemahan Kemenag RI',
      lineParser: (l) => { const p = l.split(/\s*[|\t]\s*/); return p.length >= 3 ? { religion: rel(p[0]), reference: p[1], text: p[2], source: p[3] || '' } : null; },
      aiSpec: '{"religion": "Islam | Kristen Protestan | Katolik | Hindu | Buddha | Konghucu", "reference": "rujukan kitab, mis. QS. Al-Baqarah [2]: 286 atau Filipi 4:13", "text": "isi ayat/terjemahan persis seperti di dokumen", "source": "sumber terjemahan bila disebut"}',
      aiRules: 'Bila agama tidak disebut, simpulkan dari nama kitab (Al-Qur\'an → Islam; Bhagavad Gita/Weda → Hindu; Dhammapada/Sutta → Buddha; Lunyu/Mengzi → Konghucu; Alkitab → Kristen Protestan kecuali dokumen menyebut Katolik/Deuterokanonika).',
      validate: (r) => { r.religion = rel(r.religion); if (!r.religion) return 'Agama tidak dikenal'; if (String(r.reference || '').length < 2) return 'Rujukan kosong'; if (String(r.text || '').length < 5) return 'Isi terlalu pendek'; return null; },
      dupKey: keyOf, existing: new Set(DB.allVerses().map(keyOf)),
      save: (rows) => DB.addVersesBulk(rows, admin),
      onDone: (n) => { if (n) renderAdmin(container, admin); }
    });
  }

  global.Verses = { cardHtml, bindCard, renderPage, renderAdmin, ICON };
})(window);
