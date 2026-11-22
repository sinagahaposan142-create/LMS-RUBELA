/* =====================================================================
 * js/vocab-admin.js — Soal Kosakata streak (Kata Baku & Vocab Inggris)
 * ---------------------------------------------------------------------
 * Halaman Streak admin & tutor → tab "Soal Kosakata":
 *  - tambah, ubah, nonaktifkan kosakata; kosakata bawaan dapat disunting
 *    (disimpan sebagai suntingan dengan id yang sama sehingga progres
 *    mentee tetap tersambung) dan dikembalikan ke versi bawaan;
 *  - impor massal dari Excel/CSV, JSON cadangan LMS, PDF, Word (.docx),
 *    teks, atau tempelan — dengan pratinjau yang dapat disunting, deteksi
 *    duplikat, dan opsi merapikan dengan AI;
 *  - ekspor ke Excel, CSV, atau JSON cadangan LMS (dapat diimpor kembali).
 * Pengaturan (aktif, kartu per sesi) hanya untuk admin; tutor menyunting soal.
 * Data: lms_vocab_items (staf; dibersihkan server lewat vocabItemClean).
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const FORMAT = 'lms-rubela-vocab';
  const COLS = {
    kb: ['Kata Baku', 'Tidak Baku', 'Contoh', 'Keterangan', 'Kategori'],
    en: ['Kata', 'Kelas Kata', 'Arti', 'Definisi', 'Contoh', 'Terjemahan', 'Sinonim', 'Kategori']
  };
  const FIELDS = { kb: ['baku', 'salah', 'contoh', 'ket', 'tag'], en: ['word', 'pos', 'arti', 'def', 'contoh', 'contohId', 'sin', 'tag'] };
  const HEAD = {
    baku: ['kata baku', 'baku', 'bentuk baku', 'kata'], salah: ['tidak baku', 'bentuk tidak baku', 'salah', 'tidakbaku', 'bentuk salah'],
    contoh: ['contoh', 'contoh kalimat', 'kalimat', 'example', 'example sentence'], ket: ['keterangan', 'kaidah', 'penjelasan', 'alasan'],
    tag: ['kategori', 'tag', 'jenis', 'topik', 'category'], word: ['kata', 'word', 'vocab', 'kosakata', 'vocabulary'],
    pos: ['kelas kata', 'pos', 'part of speech', 'jenis kata'], arti: ['arti', 'makna', 'meaning', 'arti kata'],
    def: ['definisi', 'definition'], contohId: ['terjemahan', 'terjemahan contoh', 'translation', 'arti contoh'], sin: ['sinonim', 'synonym', 'synonyms']
  };
  const SRC = { builtin: ['Bawaan', 'badge-gray'], edited: ['Bawaan disunting', 'badge-warning'], custom: ['Tambahan', 'badge-info'] };
  const keyOf = (kind, v) => String((kind === 'kb' ? v.baku : v.word) || '').trim().toLowerCase();
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const list = (v) => (Array.isArray(v) ? v : String(v || '').split(/\s*[,;/]\s*/)).map(norm).filter(Boolean);
  const isAdmin = (u) => u && u.role === 'admin';
  let kindNow = 'kb';

  /* =====================================================================
   * Halaman kelola
   * ===================================================================*/
  function render(host, user) {
    host.innerHTML = '<div class="card"><span class="spinner"></span> Memuat kosakata…</div>';
    Vocab.ensureData().then(() => { if (host.isConnected) { paint(host, user); if (global.Tour) Tour.feature('vocab-admin'); } })
      .catch(e => { host.innerHTML = `<div class="alert alert-error">${esc(e.message)}</div>`; });
  }

  function paint(host, user) {
    const kind = kindNow;
    const D = Vocab.DECK, T = Vocab.TAGS[kind];
    const st = Vocab.settings();
    const all = Vocab.catalog(kind);
    const count = (k) => Vocab.catalog(k).filter(v => v.active !== false).length;
    const by = (src) => all.filter(v => v.source === src).length;
    const off = all.filter(v => v.active === false).length;
    // Statistik mentee (data progres hanya sampai ke admin).
    let stats = '';
    if (isAdmin(user)) {
      const lapses = new Map();
      let learners = 0, mastered = 0;
      DB.getUsers().filter(u => u.role === 'siswa' && (u.status || 'Aktif') === 'Aktif').forEach(u => {
        const items = DB.vocabProgress(u.id).decks[kind].items;
        const ids = Object.keys(items);
        if (!ids.length) return;
        learners++;
        ids.forEach(id => { const e = items[id]; if (e[0] === 3) mastered++; if (e[3] > 0) lapses.set(id, (lapses.get(id) || 0) + e[3]); });
      });
      const hard = [...lapses].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, n]) => { const v = all.find(x => x.id === id); return v ? `${kind === 'kb' ? v.baku : v.word} (${n}×)` : null; }).filter(Boolean);
      stats = `<div><b>${learners}</b><span>mentee belajar</span></div>
        <div><b>${learners ? Math.round(mastered / learners) : 0}</b><span>rata-rata kata diingat</span></div>
        <div class="va-hard"><b>${hard.length ? esc(hard.join(', ')) : '—'}</b><span>paling sering lupa</span></div>`;
    }
    host.innerHTML = `<div class="card va">
      <div class="card-header">${UI.secHead('🔤', 'Soal Kosakata Streak', 'kartu Lupa/Ragu/Ingat di Arena Belajar • tidak memakai Bank Soal')}
        <div class="flex-gap va-acts">
          <button type="button" class="btn btn-sm btn-secondary" data-va-import>⬆ Impor massal</button>
          ${UI.actionMenu([
            { label: 'Ekspor Excel (.xlsx)', icon: '📊', attrs: 'data-va-export="xlsx"' },
            { label: 'Ekspor CSV', icon: '🧾', attrs: 'data-va-export="csv"' },
            { label: 'Cadangan LMS (.json)', icon: '💾', attrs: 'data-va-export="json"' },
            { label: 'Unduh template Excel', icon: '📄', attrs: 'data-va-export="tpl"' }
          ], 'Ekspor & template')}
          <button type="button" class="btn btn-sm btn-primary" data-va-add>+ Tambah</button>
        </div></div>
      <div class="vc-tabs" role="tablist" aria-label="Dek">${Object.keys(D).map(k => `<button type="button" role="tab" aria-selected="${kind === k}" class="vc-tab ${kind === k ? 'is-on' : ''}" data-va-kind="${k}">${D[k].icon} ${esc(D[k].label)} <small>${count(k)}</small></button>`).join('')}</div>
      <div class="va-stats">
        <div><b>${all.length - off}</b><span>aktif dari ${all.length}</span></div>
        <div><b>${by('custom')}</b><span>tambahan</span></div>
        <div><b>${by('edited')}</b><span>bawaan disunting</span></div>
        <div><b>${off}</b><span>nonaktif</span></div>
        ${stats}
      </div>
      ${isAdmin(user) ? `<form class="form vc-admin-set" data-va-set>
        <label class="check-row"><input type="checkbox" name="enabled" ${st.enabled ? 'checked' : ''} /> Latihan kosakata aktif untuk mentee</label>
        <label class="vc-inline">Kartu per sesi <input type="number" name="size" min="10" max="50" value="${st.size}" /></label>
        <button type="submit" class="btn btn-sm btn-secondary">Simpan pengaturan</button>
      </form>` : `<p class="muted small va-note">Latihan ${st.enabled ? 'aktif' : 'sedang dinonaktifkan admin'} • ${st.size} kartu per sesi. Pengaturan ini diubah admin.</p>`}
      <div data-va-list></div></div>`;

    host.querySelectorAll('[data-va-kind]').forEach(b => b.addEventListener('click', () => { kindNow = b.dataset.vaKind; paint(host, user); }));
    const setForm = host.querySelector('[data-va-set]');
    if (setForm) setForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const size = Math.round(Number(setForm.size.value));
      if (!(size >= 10 && size <= 50)) { UI.toast('Kartu per sesi 10–50.', 'error'); return; }
      DB.setSetting('vocabEnabled', setForm.enabled.checked);
      DB.setSetting('vocabSessionSize', size);
      UI.toast('Pengaturan kosakata disimpan.');
    });
    host.querySelector('[data-va-add]').addEventListener('click', () => openForm(host, user, kind, null));
    host.querySelector('[data-va-import]').addEventListener('click', () => openImport(user, kind, () => paint(host, user)));
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-va-export]');
      if (!b || !host.contains(b)) return;
      const d = b.closest('details'); if (d) d.open = false;
      const how = b.dataset.vaExport;
      if (how === 'tpl') downloadTemplate(kindNow); else exportDeck(kindNow, how);
    });
    DataSearch.mount({
      container: host.querySelector('[data-va-list]'), items: all, stateKey: 'vocab-admin-' + kind,
      placeholder: kind === 'kb' ? 'Cari kata baku, bentuk tidak baku, contoh…' : 'Cari kata, arti, definisi, contoh…',
      fields: v => kind === 'kb' ? [v.baku, (v.salah || []).join(' '), v.contoh, v.ket, T[v.tag]] : [v.word, v.arti, v.def, v.contoh, (v.sin || []).join(' '), T[v.tag]],
      filters: [
        { key: 'src', label: 'Semua sumber', get: v => v.source, options: Object.keys(SRC).map(k => ({ value: k, label: SRC[k][0] })) },
        { key: 'on', label: 'Aktif & nonaktif', get: v => (v.active !== false ? 'on' : 'off'), options: [{ value: 'on', label: 'Aktif' }, { value: 'off', label: 'Nonaktif' }] },
        { key: 'tag', label: 'Semua kategori', get: v => v.tag, options: Object.keys(T).map(k => ({ value: k, label: T[k] })) }
      ],
      sorts: [
        { key: 'az', label: 'A–Z', cmp: (a, b) => keyOf(kind, a).localeCompare(keyOf(kind, b), 'id') },
        { key: 'new', label: 'Terbaru diubah', cmp: (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0) }
      ],
      pageSize: 25, empty: 'Belum ada kosakata yang cocok.',
      render: (rows, ctx) => `<div class="table-wrap"><table class="table va-table">
        <thead><tr><th>${kind === 'kb' ? 'Baku / tidak baku' : 'Kata / arti'}</th><th>Contoh</th><th>Kategori</th><th>Sumber</th><th><span class="sr-only">Aksi</span></th></tr></thead>
        <tbody>${rows.map(v => `<tr class="${v.active === false ? 'is-off' : ''}">
          <td>${kind === 'kb' ? `<strong>${ctx.highlight(v.baku)}</strong><div class="muted small">${(v.salah || []).map(x => `<s>${esc(x)}</s>`).join(' ')}</div>`
            : `<strong>${ctx.highlight(v.word)}</strong> <em class="muted small">${esc(v.pos || '')}</em><div class="muted small">${ctx.highlight(v.arti)}</div>`}</td>
          <td class="small">${ctx.highlight(v.contoh)}</td>
          <td class="small">${esc(T[v.tag] || v.tag || '-')}</td>
          <td><span class="badge ${SRC[v.source][1]}">${SRC[v.source][0]}</span>${v.active === false ? ' <span class="badge badge-gray">nonaktif</span>' : ''}</td>
          <td class="actions">${UI.actionMenu([
            { label: v.source === 'builtin' ? 'Sunting (salinan bawaan)' : 'Sunting', icon: '✏️', attrs: `data-va-edit="${esc(v.id)}"` },
            { label: v.active === false ? 'Aktifkan' : 'Nonaktifkan', icon: v.active === false ? '▶' : '⏸', attrs: `data-va-toggle="${esc(v.id)}"` },
            v.source === 'edited' ? { label: 'Kembalikan ke bawaan', icon: '↺', attrs: `data-va-reset="${esc(v.id)}"` } : null,
            v.source === 'custom' ? { label: 'Hapus', icon: '🗑️', danger: true, attrs: `data-va-del="${esc(v.id)}"` } : null
          ], 'Aksi kosakata')}</td></tr>`).join('')}</tbody></table></div>`,
      onPaint: (res) => {
        const find = (id) => all.find(x => x.id === id);
        const strip = (v) => { const o = Object.assign({}, v); delete o.source; delete o.original; delete o.builtin; return o; };
        res.querySelectorAll('[data-va-edit]').forEach(b => b.addEventListener('click', () => openForm(host, user, kind, find(b.dataset.vaEdit))));
        res.querySelectorAll('[data-va-toggle]').forEach(b => b.addEventListener('click', () => {
          const v = find(b.dataset.vaToggle);
          if (!v) return;
          try { DB.saveVocabItem(Object.assign(strip(v), { kind, active: v.active === false }), user); } catch (e) { UI.toast(e.message, 'error'); return; }
          UI.toast(v.active === false ? 'Kosakata diaktifkan.' : 'Kosakata dinonaktifkan; tidak muncul di sesi mentee.');
          paint(host, user);
        }));
        res.querySelectorAll('[data-va-reset]').forEach(b => b.addEventListener('click', () => {
          if (!UI.confirmDialog('Kembalikan kosakata ini ke versi bawaan? Suntingan dibuang, progres mentee tetap.')) return;
          try { DB.deleteVocabItem(b.dataset.vaReset, user); } catch (e) { UI.toast(e.message, 'error'); return; }
          UI.toast('Dikembalikan ke versi bawaan.');
          paint(host, user);
        }));
        res.querySelectorAll('[data-va-del]').forEach(b => b.addEventListener('click', () => {
          if (!UI.confirmDialog('Hapus kosakata tambahan ini? Kartunya tidak muncul lagi di sesi mentee.')) return;
          try { DB.deleteVocabItem(b.dataset.vaDel, user); } catch (e) { UI.toast(e.message, 'error'); return; }
          UI.toast('Kosakata dihapus.');
          paint(host, user);
        }));
      }
    });
  }

  /* ---------- form satu kosakata (dengan pratinjau kartu) ---------- */
  function openForm(host, user, kind, ed) {
    const T = Vocab.TAGS[kind];
    const v = (k) => esc(ed ? (Array.isArray(ed[k]) ? ed[k].join(', ') : ed[k] || '') : '');
    const tagOpts = Object.keys(T).map(k => `<option value="${esc(k)}" ${ed && ed.tag === k ? 'selected' : ''}>${esc(T[k])}</option>`).join('');
    const title = !ed ? `Tambah ${Vocab.DECK[kind].label}` : (ed.source === 'builtin' ? 'Sunting Kosakata Bawaan' : 'Sunting Kosakata');
    UI.modal.open(title, `<form class="form va-form" id="vaForm" novalidate>
      ${ed && ed.source !== 'custom' ? '<p class="va-form-note">Kosakata bawaan disimpan sebagai suntingan. Progres mentee untuk kata ini tetap tersambung, dan Anda dapat mengembalikannya ke versi bawaan kapan saja.</p>' : ''}
      <div class="va-form-grid"><div>
      ${kind === 'kb' ? `<div class="form-row"><div class="form-group"><label for="vaBaku">Kata baku</label><input id="vaBaku" name="baku" maxlength="60" required value="${v('baku')}" /></div>
        <div class="form-group"><label for="vaSalah">Bentuk tidak baku <span class="muted small">(pisahkan koma, maks. 4)</span></label><input id="vaSalah" name="salah" maxlength="200" required value="${v('salah')}" /></div></div>
        <div class="form-group"><label for="vaKet">Kaidah / keterangan</label><input id="vaKet" name="ket" maxlength="240" value="${v('ket')}" placeholder="mis. Serapan dari analysis: -ysis menjadi -isis" /></div>`
      : `<div class="form-row"><div class="form-group"><label for="vaWord">Kata</label><input id="vaWord" name="word" maxlength="60" required value="${v('word')}" /></div>
        <div class="form-group"><label for="vaPos">Kelas kata</label><input id="vaPos" name="pos" maxlength="20" list="vaPosList" placeholder="noun, verb…" value="${v('pos')}" />
          <datalist id="vaPosList">${['noun', 'verb', 'adjective', 'adverb', 'conjunction', 'preposition', 'phrase'].map(x => `<option value="${x}"></option>`).join('')}</datalist></div></div>
        <div class="form-group"><label for="vaArti">Arti (Indonesia)</label><input id="vaArti" name="arti" maxlength="140" required value="${v('arti')}" /></div>
        <div class="form-group"><label for="vaDef">Definisi (Inggris)</label><input id="vaDef" name="def" maxlength="200" value="${v('def')}" /></div>`}
      <div class="form-group"><label for="vaContoh">Contoh kalimat</label><textarea id="vaContoh" name="contoh" rows="2" maxlength="300" required>${v('contoh')}</textarea></div>
      ${kind === 'en' ? `<div class="form-group"><label for="vaContohId">Terjemahan contoh</label><textarea id="vaContohId" name="contohId" rows="2" maxlength="300">${v('contohId')}</textarea></div>
        <div class="form-group"><label for="vaSin">Sinonim <span class="muted small">(pisahkan koma, maks. 5)</span></label><input id="vaSin" name="sin" maxlength="200" value="${v('sin')}" /></div>` : ''}
      <div class="form-group"><label for="vaTag">Kategori</label><select id="vaTag" name="tag">${tagOpts}</select></div>
      </div><aside class="va-preview" aria-label="Pratinjau kartu" data-va-preview></aside></div>
      <div class="va-err" role="alert" data-va-err hidden></div>
      <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-secondary" data-close>Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div>
    </form>`);
    const f = document.getElementById('vaForm');
    const err = f.querySelector('[data-va-err]');
    const read = () => { const o = {}; new FormData(f).forEach((val, k) => { o[k] = String(val); }); return o; };
    const preview = () => {
      const o = read();
      const box = f.querySelector('[data-va-preview]');
      const ex = esc(o.contoh || 'Contoh kalimat tampil di sini.');
      box.innerHTML = kind === 'kb'
        ? `<div class="va-pv-h">Pratinjau kartu</div><div class="va-pv-pair"><span class="is-key">${esc(o.baku || 'baku')}</span><span>${esc(list(o.salah)[0] || 'tidak baku')}</span></div><p class="va-pv-ex">${ex}</p>${o.ket ? `<p class="va-pv-rule">${esc(o.ket)}</p>` : ''}`
        : `<div class="va-pv-h">Pratinjau kartu</div><div class="va-pv-word">${esc(o.word || 'word')} <em>${esc(o.pos || '')}</em></div><div class="va-pv-arti">${esc(o.arti || 'arti')}</div><p class="va-pv-ex" lang="en">${ex}</p>${o.contohId ? `<p class="va-pv-rule">${esc(o.contohId)}</p>` : ''}`;
    };
    f.addEventListener('input', preview);
    preview();
    f.querySelector('[data-close]').addEventListener('click', () => UI.modal.close());
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const o = read();
      const dup = Vocab.catalog(kind).find(x => keyOf(kind, x) === keyOf(kind, kind === 'kb' ? { baku: o.baku } : { word: o.word }) && (!ed || x.id !== ed.id));
      if (dup && !UI.confirmDialog(`"${kind === 'kb' ? o.baku : o.word}" sudah ada di dek ini. Tetap simpan sebagai kartu terpisah?`)) return;
      const rec = Object.assign({ id: ed ? ed.id : null, kind, active: ed ? ed.active !== false : true }, o);
      try { DB.saveVocabItem(rec, user); } catch (ex) { err.textContent = ex.message; err.hidden = false; return; }
      UI.modal.close();
      UI.toast('Kosakata disimpan.', 'success');
      paint(host, user);
    });
  }

  /* =====================================================================
   * Ekspor
   * ===================================================================*/
  function rowOf(kind, v) {
    return kind === 'kb' ? [v.baku, (v.salah || []).join(', '), v.contoh, v.ket || '', v.tag || '']
      : [v.word, v.pos || '', v.arti, v.def || '', v.contoh, v.contohId || '', (v.sin || []).join(', '), v.tag || ''];
  }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function exportDeck(kind, how) {
    const items = Vocab.catalog(kind);
    const stamp = DB.nowParts().ymd;
    const base = kind === 'kb' ? 'kata_baku' : 'vocab_inggris';
    if (how === 'json') {
      const data = { format: FORMAT, version: 1, kind, exportedAt: new Date().toISOString(),
        items: items.map(v => { const o = {}; ['id'].concat(FIELDS[kind]).forEach(k => { o[k] = v[k] == null ? '' : v[k]; }); o.active = v.active !== false; o.source = v.source; return o; }) };
      download(`${base}_${stamp}.json`, new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    } else {
      const head = COLS[kind].concat(['Sumber', 'Status']);
      const rows = items.map(v => rowOf(kind, v).concat([SRC[v.source][0], v.active === false ? 'nonaktif' : 'aktif']));
      if (how === 'xlsx' && typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet([head].concat(rows));
        ws['!cols'] = head.map((h, i) => ({ wch: i === 2 || i === 4 ? 48 : 22 }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, Vocab.DECK[kind].label);
        XLSX.writeFile(wb, `${base}_${stamp}.xlsx`);
      } else {
        if (how === 'xlsx') UI.toast('Pustaka Excel belum termuat; diekspor sebagai CSV.', 'info');
        const csv = [head].concat(rows).map(r => r.map(x => `"${String(x == null ? '' : x).replace(/"/g, '""')}"`).join(',')).join('\r\n');
        download(`${base}_${stamp}.csv`, new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
      }
    }
    UI.toast(`${items.length} kosakata diekspor.`, 'success');
  }
  function downloadTemplate(kind) {
    const sample = kind === 'kb'
      ? ['sistem', 'sistim', 'Sistem itu memudahkan pendaftaran.', 'Serapan dari "system".', 'serapan']
      : ['reliable', 'adjective', 'dapat diandalkan', 'able to be trusted', 'We need reliable data.', 'Kita membutuhkan data yang dapat diandalkan.', 'dependable, trustworthy', 'akademik'];
    if (typeof XLSX !== 'undefined') {
      const ws = XLSX.utils.aoa_to_sheet([COLS[kind], sample]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, Vocab.DECK[kind].label);
      XLSX.writeFile(wb, `template_${kind === 'kb' ? 'kata_baku' : 'vocab_inggris'}.xlsx`);
      return;
    }
    const csv = [COLS[kind], sample].map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    download(`template_${kind === 'kb' ? 'kata_baku' : 'vocab_inggris'}.csv`, new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  }

  /* =====================================================================
   * Pembaca & pengurai impor
   * ===================================================================*/
  /** Tabel (baris pertama header bila dikenali; selain itu urutan kolom template). */
  function rowsFromTable(kind, table) {
    const rows = (table || []).map(r => (r || []).map(norm)).filter(r => r.some(Boolean));
    if (!rows.length) return [];
    const hk = (h) => DataSearch.norm(h);
    const map = {};
    rows[0].forEach((h, i) => {
      const n = hk(h);
      const f = FIELDS[kind].find(k => HEAD[k].includes(n) && map[k] == null);
      if (f) map[f] = i;
    });
    const hasHead = kind === 'kb' ? (map.baku != null) : (map.word != null);
    const body = hasHead ? rows.slice(1) : rows;
    return body.map(r => {
      const o = {};
      FIELDS[kind].forEach((k, i) => { const idx = hasHead ? map[k] : i; o[k] = idx == null ? '' : (r[idx] || ''); });
      if (!hasHead && kind === 'en' && r.length === 2) { o.arti = r[1]; o.pos = ''; }
      if (!hasHead && kind === 'en' && r.length === 3) { o.arti = r[1]; o.contoh = r[2]; o.pos = ''; o.def = ''; }
      return o;
    });
  }
  const BULLET = /^\s*(?:\d{1,4}[.)]|[-*•●▪◦]|[a-z][.)])\s+/i;
  /** Baris bebas (PDF/Word/teks/tempel) → kosakata. Baris "Contoh:/Example:" dll. melengkapi kosakata sebelumnya. */
  function rowsFromLines(kind, lines) {
    const out = [];
    const cells = (t) => {
      if (t.includes('\t')) return t.split('\t');
      if (t.includes('|')) return t.split('|');
      if ((t.match(/;/g) || []).length >= 2) return t.split(';');
      return null;
    };
    lines.map(l => norm(typeof l === 'string' ? l : l.text)).filter(Boolean).forEach(raw => {
      const t = raw.replace(BULLET, '').trim();
      const last = out[out.length - 1];
      const tagged = /^(contoh(?: kalimat)?|example|e\.g\.|kalimat)\s*[:：-]\s*(.+)$/i.exec(t);
      if (tagged && last) { last.contoh = tagged[2]; return; }
      const trans = /^(terjemahan|artinya|translation)\s*[:：-]\s*(.+)$/i.exec(t);
      if (trans && last) { last.contohId = trans[2]; return; }
      const syn = /^(sinonim|synonyms?)\s*[:：-]\s*(.+)$/i.exec(t);
      if (syn && last) { last.sin = syn[2]; return; }
      const ket = /^(kaidah|keterangan|catatan)\s*[:：-]\s*(.+)$/i.exec(t);
      if (ket && last && kind === 'kb') { last.ket = ket[2]; return; }
      if (/^(no\.?|kata baku|baku|kata|word)\b.*\b(tidak baku|arti|meaning)\b/i.test(t)) return;       // baris judul tabel
      const c = cells(t);
      if (c && c.filter(x => norm(x)).length >= 2) { const r = rowsFromTable(kind, [c.map(norm)])[0]; if (r) out.push(r); return; }
      if (kind === 'kb') {
        let m = /^(.+?)\s*(?:→|->|=>|⇒|➝)\s*(.+)$/.exec(t);
        if (m) { const [b, ...rest] = m[2].split(/\s+[—–]\s+|\.\s+(?=[A-Z])/); out.push({ salah: m[1], baku: b, contoh: rest.join(' ') }); return; }
        m = /^(.+?)\s*\(\s*(?:bukan|bkn|tidak baku\s*:?)\s+(.+?)\s*\)\s*[:—–-]?\s*(.*)$/i.exec(t);
        if (m) { out.push({ baku: m[1], salah: m[2], contoh: m[3] }); return; }
        m = /^(.+?)[,;]?\s+bukan\s+(.+?)(?:\s*[—–:]\s*(.+))?$/i.exec(t);
        if (m) { out.push({ baku: m[1], salah: m[2], contoh: m[3] || '' }); return; }
        m = /^([^\s—–=:]+(?: [^\s—–=:]+)?)\s*(?:[—–=:]|\s-\s)\s*([^\s—–=:]+(?: [^\s—–=:]+)?)(?:\s*[—–:]\s*(.+))?$/.exec(t);
        if (m) { out.push({ baku: m[1], salah: m[2], contoh: m[3] || '', _guess: true }); return; }
      } else {
        const m = /^([A-Za-z][A-Za-z'’ -]{0,58}?)\s*(?:\(([A-Za-z./ ]{1,20})\))?\s*(?::|—|–|=|\s-\s)\s*(.+)$/.exec(t);
        if (m) {
          const rest = m[3];
          const ex = /\s*(?:\(?\b(?:e\.g\.|example|contoh)\s*[:：]?\s*)(.+?)\)?$/i.exec(rest);
          out.push({ word: m[1], pos: m[2] || '', arti: ex ? rest.slice(0, ex.index).replace(/[.;,]\s*$/, '') : rest, contoh: ex ? ex[1] : '' });
        }
      }
    });
    return out;
  }
  /** Word (.docx): tabel dibaca per baris (bukan per sel), paragraf sebagai baris. */
  async function readDocx(kind, file) {
    const res = await Office.docxToHtml(file);
    const box = document.createElement('div');
    box.innerHTML = RichText.sanitize(res.html);
    const tables = [];
    box.querySelectorAll('table').forEach(tb => {
      tables.push([...tb.querySelectorAll('tr')].map(tr => [...tr.children].map(td => norm(td.textContent))));
      tb.remove();
    });
    const lines = [];
    box.querySelectorAll('p, li, h1, h2, h3, h4').forEach(el => el.innerHTML.split(/<br\s*\/?>/i).forEach(h => { const d = document.createElement('div'); d.innerHTML = h; const t = norm(d.textContent); if (t) lines.push(t); }));
    return { rows: tables.flatMap(t => rowsFromTable(kind, t)).concat(rowsFromLines(kind, lines)), lines };
  }
  function rowsFromJson(kind, text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('Berkas JSON tidak valid.'); }
    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
    if (!arr) throw new Error('JSON tidak berisi daftar kosakata.');
    if (data && data.format === FORMAT && data.kind && data.kind !== kind) throw new Error(`Cadangan ini untuk dek ${Vocab.DECK[data.kind] ? Vocab.DECK[data.kind].label : data.kind}. Pilih dek itu dulu.`);
    return arr.slice(0, 3000).map(v => { const o = { _id: /^[A-Za-z0-9_-]{1,80}$/.test(String(v.id || '')) ? v.id : '' }; FIELDS[kind].forEach(k => { o[k] = Array.isArray(v[k]) ? v[k].join(', ') : norm(v[k]); }); if (v.active === false) o._off = true; return o; });
  }
  async function readSource(kind, file) {
    const name = String(file.name || '').toLowerCase();
    if (/\.json$/.test(name)) return { rows: rowsFromJson(kind, await file.text()), lines: [], via: 'JSON' };
    if (/\.(xlsx|xls|csv|tsv)$/.test(name)) return { rows: rowsFromTable(kind, await Office.readTableFile(file)), lines: [], via: 'Tabel' };
    if (/\.docx$/.test(name)) return Object.assign({ via: 'Word' }, await readDocx(kind, file));
    if (/\.(pdf|txt|md)$/.test(name)) {
      const res = await DocImport.readFile(file);
      const lines = (res.lines || []).map(l => l.text);
      return { rows: rowsFromLines(kind, lines), lines, via: res.kind };
    }
    throw new Error('Gunakan Excel/CSV, JSON cadangan LMS, PDF, Word (.docx), atau teks (.txt).');
  }

  /** Rapikan teks bebas dengan AI → kosakata terstruktur. */
  async function aiParse(kind, lines, fillExamples) {
    const chunks = [];
    for (let i = 0; i < lines.length && chunks.length < 8; i += 120) chunks.push(lines.slice(i, i + 120).join('\n'));
    const spec = kind === 'kb'
      ? '{"baku":"kata baku (KBBI)","salah":["bentuk tidak baku"],"contoh":"kalimat contoh memakai kata baku","ket":"kaidah singkat","tag":"serapan|ejaan|gabungan|imbuhan|keagamaan|waktu"}'
      : '{"word":"english word","pos":"noun|verb|adjective|adverb|conjunction|phrase","arti":"arti bahasa Indonesia","def":"short English definition","contoh":"English example sentence","contohId":"terjemahan contoh","sin":["synonym"],"tag":"akademik|soal bacaan|sikap|penghubung|sains|sosial|ekonomi|lingkungan|kesehatan"}';
    const out = [];
    for (const text of chunks) {
      const prompt = `Ubah daftar kosakata berikut menjadi JSON array. Satu objek per kosakata dengan bentuk ${spec}.
${kind === 'kb' ? 'Pastikan "baku" sesuai KBBI/PUEBI dan "salah" berisi bentuk yang tidak baku.' : 'Kata harus kata bahasa Inggris; "arti" dalam bahasa Indonesia.'}
${fillExamples ? 'Bila contoh kalimat tidak ada, buat satu contoh kalimat singkat yang tepat.' : 'Jangan mengarang contoh; biarkan kosong bila tidak ada.'}
Abaikan judul, nomor halaman, dan teks yang bukan kosakata. Jawab hanya JSON array.

TEKS:
${text}`;
      const data = await AI.askJson(prompt, { temperature: 0.2, maxTokens: 4000 });
      const arr = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : []);
      arr.forEach(v => { const o = {}; FIELDS[kind].forEach(k => { o[k] = Array.isArray(v[k]) ? v[k].join(', ') : norm(v[k]); }); out.push(o); });
    }
    return out;
  }

  /* =====================================================================
   * Ruang impor massal (halaman penuh)
   * ===================================================================*/
  let wsEl = null;
  function close() { if (wsEl) { wsEl.remove(); wsEl = null; document.body.style.overflow = ''; } }
  function openImport(user, kind, onDone) {
    close();
    const T = Vocab.TAGS[kind];
    const tagKeys = Object.keys(T);
    const state = { rows: [], lines: [], via: '', dup: 'skip', tag: tagKeys[0], source: 'file', busy: false };
    wsEl = document.createElement('div');
    wsEl.className = 'cbt-workspace va-ws';
    wsEl.setAttribute('role', 'dialog');
    wsEl.setAttribute('aria-label', 'Impor kosakata');
    wsEl.innerHTML = `
      <div class="cbt-ws-top">
        <button type="button" class="btn btn-secondary btn-sm" data-va-back>← Kembali</button>
        <div><h3 class="ws-title">Impor ${esc(Vocab.DECK[kind].label)}</h3><div class="ws-sub">Excel/CSV, cadangan LMS (.json), PDF, Word, teks, atau tempel langsung</div></div>
        <div class="ws-spacer"></div>
        <div class="flex-gap"><button type="button" class="btn btn-primary btn-sm" data-va-save disabled>Simpan kosakata</button></div>
      </div>
      <div class="cbt-ws-body"><div class="cbt-ws-inner va-imp" data-va-body></div></div>`;
    document.body.appendChild(wsEl);
    document.body.style.overflow = 'hidden';
    const body = wsEl.querySelector('[data-va-body]');
    wsEl.querySelector('[data-va-back]').addEventListener('click', () => {
      if (state.rows.length && !UI.confirmDialog('Tutup tanpa menyimpan hasil impor?')) return;
      close();
    });
    wsEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !UI.modal.isOpen()) { e.preventDefault(); wsEl.querySelector('[data-va-back]').click(); } });
    const saveBtn = wsEl.querySelector('[data-va-save]');
    saveBtn.addEventListener('click', save);

    const existing = () => {
      const m = new Map();
      Vocab.catalog(kind).forEach(v => m.set(keyOf(kind, v), v));
      return m;
    };
    /** Status satu baris: ok | dup | bad (alasan). */
    function check(r, have, seen) {
      const k = keyOf(kind, r);
      if (kind === 'kb') {
        if (norm(r.baku).length < 2) return ['bad', 'Kata baku kosong'];
        if (!list(r.salah).length) return ['bad', 'Bentuk tidak baku kosong'];
        if (list(r.salah).some(x => x.toLowerCase() === k)) return ['bad', 'Tidak baku sama dengan baku'];
        if (list(r.salah).some(x => /^(tidak )?baku$/i.test(x))) return ['bad', 'Bentuk tidak baku belum jelas'];
      } else {
        if (norm(r.word).length < 2) return ['bad', 'Kata kosong'];
        if (norm(r.arti).length < 2) return ['bad', 'Arti kosong'];
      }
      if (norm(r.contoh).length < 5) return ['bad', 'Contoh kalimat kosong'];
      if (seen.has(k)) return ['dup', 'Ganda di berkas ini'];
      const cur = (r._id && Vocab.catalog(kind).find(v => v.id === r._id)) || have.get(k);
      if (cur) return sameAs(cur, r) ? ['same', 'Sama persis dengan yang ada'] : ['dup', 'Sudah ada'];
      return ['ok', r._guess ? 'Periksa urutan baku/tidak baku' : ''];
    }
    /** Isi baris impor sama dengan kosakata yang ada (tidak perlu disimpan ulang). */
    function sameAs(cur, r) {
      return FIELDS[kind].every(f => {
        const a = Array.isArray(cur[f]) ? cur[f].join(', ') : norm(cur[f]);
        const b = f === 'salah' || f === 'sin' ? list(r[f]).join(', ') : norm(r[f]);
        return f === 'tag' ? true : a.toLowerCase() === b.toLowerCase();
      }) && (!r._off) === (cur.active !== false);
    }
    function paint() {
      const have = existing();
      const seen = new Set();
      const stats = { ok: 0, dup: 0, bad: 0, same: 0 };
      const view = state.rows.map((r, i) => {
        const [s, why] = check(r, have, seen);
        seen.add(keyOf(kind, r));
        if (r._skip) return { r, i, s: 'skip', why: 'Tidak diikutkan' };
        stats[s]++;
        return { r, i, s, why };
      });
      const willSave = stats.ok + (state.dup === 'update' ? stats.dup : 0);
      saveBtn.disabled = !willSave || state.busy;
      saveBtn.textContent = willSave ? `Simpan ${willSave} kosakata` : 'Simpan kosakata';
      const aiOk = global.AI && AI.ready && AI.ready();
      body.innerHTML = `
        <section class="card va-src">
          <div class="va-src-tabs" role="tablist">
            <button type="button" role="tab" class="vc-tab ${state.source === 'file' ? 'is-on' : ''}" aria-selected="${state.source === 'file'}" data-va-src="file">📁 Berkas</button>
            <button type="button" role="tab" class="vc-tab ${state.source === 'paste' ? 'is-on' : ''}" aria-selected="${state.source === 'paste'}" data-va-src="paste">📋 Tempel teks</button>
          </div>
          ${state.source === 'file' ? `<label class="va-drop" data-va-drop>
              <input type="file" accept=".xlsx,.xls,.csv,.tsv,.json,.pdf,.docx,.txt,.md" data-va-file />
              <strong>Pilih atau seret berkas ke sini</strong>
              <span>Excel/CSV (kolom: ${esc(COLS[kind].join(', '))}) • JSON cadangan LMS • PDF • Word .docx • .txt</span>
            </label>`
          : `<textarea class="va-paste" data-va-paste rows="7" placeholder="${kind === 'kb'
              ? 'Satu kata per baris, mis.\nanalisa → analisis\napotek (bukan apotik): Ibu membeli obat di apotek.\nkualitas | kwalitas | Kualitas udara membaik. | kw menjadi ku | serapan'
              : 'Satu kata per baris, mis.\nreliable (adjective): dapat diandalkan. Example: We need reliable data.\nhence - karena itu\nclaim | noun | klaim | a statement | The main claim is clear.'}"></textarea>
            <div class="flex-gap"><button type="button" class="btn btn-sm btn-primary" data-va-parse>Baca teks</button></div>`}
          <div class="va-src-opts">
            <label>Kategori bawaan <select data-va-tag>${tagKeys.map(k => `<option value="${esc(k)}" ${state.tag === k ? 'selected' : ''}>${esc(T[k])}</option>`).join('')}</select></label>
            <label>Kosakata yang sudah ada <select data-va-dup><option value="skip" ${state.dup === 'skip' ? 'selected' : ''}>lewati</option><option value="update" ${state.dup === 'update' ? 'selected' : ''}>perbarui isinya</option></select></label>
            ${state.lines.length ? `<button type="button" class="btn btn-sm btn-secondary" data-va-ai ${aiOk && !state.busy ? '' : 'disabled'} title="${aiOk ? 'AI membaca teks dokumen dan menyusunnya menjadi kosakata' : 'AI belum dikonfigurasi admin'}">✨ Rapikan dengan AI</button>
              <label class="check-row va-ai-fill"><input type="checkbox" data-va-aifill /> buat contoh kalimat yang kosong</label>` : ''}
          </div>
          ${state.via ? `<p class="muted small va-src-info">Terbaca dari ${esc(state.via)}: ${state.rows.length} baris${state.lines.length ? ` dari ${state.lines.length} baris teks` : ''}.</p>` : ''}
        </section>
        ${state.busy ? `<div class="card">${global.AI && AI.loadingHtml ? AI.loadingHtml('Merapikan kosakata…') : '<span class="spinner"></span> Memproses…'}</div>` : ''}
        ${state.rows.length ? `<section class="card va-prev">
          <div class="va-prev-head">
            <strong>Pratinjau</strong>
            <span class="va-pill is-ok">${stats.ok} siap</span><span class="va-pill is-dup">${stats.dup} ${state.dup === 'update' ? 'diperbarui' : 'sudah ada'}</span>${stats.same ? `<span class="va-pill">${stats.same} sama persis</span>` : ''}<span class="va-pill is-bad">${stats.bad} perlu dilengkapi</span>
            <span class="muted small">Isian dapat diperbaiki langsung di tabel.</span>
          </div>
          <div class="table-wrap"><table class="table va-prev-table"><thead><tr><th><span class="sr-only">Ikut</span></th>
            ${kind === 'kb' ? '<th>Kata baku</th><th>Tidak baku</th><th>Contoh kalimat</th><th>Kaidah</th>' : '<th>Kata</th><th>Arti</th><th>Contoh kalimat</th><th>Kelas kata</th>'}<th>Status</th></tr></thead>
            <tbody>${view.slice(0, 500).map(x => {
              const f = kind === 'kb' ? ['baku', 'salah', 'contoh', 'ket'] : ['word', 'arti', 'contoh', 'pos'];
              return `<tr class="is-${x.s}" data-row="${x.i}">
                <td><input type="checkbox" data-va-inc ${x.r._skip ? '' : 'checked'} aria-label="Ikutkan baris ${x.i + 1}" /></td>
                ${f.map(k => `<td><input class="va-cell" data-k="${k}" value="${esc(x.r[k] || '')}" aria-label="${esc(k)}" /></td>`).join('')}
                <td class="va-st"><span class="va-pill is-${x.s}">${x.s === 'ok' ? 'siap' : (x.s === 'dup' ? (state.dup === 'update' ? 'diperbarui' : 'ada') : (x.s === 'same' ? 'sama' : (x.s === 'skip' ? 'dilewati' : 'kurang')))}</span>${x.why ? `<small>${esc(x.why)}</small>` : ''}</td>
              </tr>`;
            }).join('')}</tbody></table></div>
          ${view.length > 500 ? `<p class="muted small">Menampilkan 500 dari ${view.length} baris; semua baris tetap diproses saat disimpan.</p>` : ''}
        </section>` : ''}`;
      bind();
    }
    function bind() {
      body.querySelectorAll('[data-va-src]').forEach(b => b.addEventListener('click', () => { state.source = b.dataset.vaSrc; paint(); }));
      const file = body.querySelector('[data-va-file]');
      if (file) file.addEventListener('change', () => { const fl = file.files[0]; if (fl) load(fl); });
      const drop = body.querySelector('[data-va-drop]');
      if (drop) {
        ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
        ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('is-over')));
        drop.addEventListener('drop', (e) => { e.preventDefault(); const fl = e.dataTransfer.files[0]; if (fl) load(fl); });
      }
      const parse = body.querySelector('[data-va-parse]');
      if (parse) parse.addEventListener('click', () => {
        const text = body.querySelector('[data-va-paste]').value;
        const lines = text.replace(/\r\n?/g, '\n').split('\n').map(norm).filter(Boolean);
        if (!lines.length) { UI.toast('Tempel daftar kosakata dulu.', 'info'); return; }
        // Tempelan dari Excel/Sheets (ber-tab) dibaca per kolom oleh rowsFromLines.
        state.rows = rowsFromLines(kind, text.replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim()));
        state.lines = lines; state.via = 'teks tempelan';
        applyTag();
        if (!state.rows.length) UI.toast('Tidak ada pola kosakata yang dikenali. Coba "Rapikan dengan AI".', 'info');
        paint();
      });
      body.querySelector('[data-va-tag]').addEventListener('change', (e) => { state.tag = e.target.value; applyTag(); paint(); });
      body.querySelector('[data-va-dup]').addEventListener('change', (e) => { state.dup = e.target.value; paint(); });
      const ai = body.querySelector('[data-va-ai]');
      if (ai) ai.addEventListener('click', async () => {
        const fill = !!(body.querySelector('[data-va-aifill]') || {}).checked;
        state.busy = true; paint();
        try {
          const rows = await aiParse(kind, state.lines, fill);
          if (!rows.length) UI.toast('AI tidak menemukan kosakata pada teks ini.', 'info');
          else { state.rows = rows; state.via += ' + AI'; applyTag(); UI.toast(`AI menyusun ${rows.length} kosakata. Periksa sebelum menyimpan.`, 'success'); }
        } catch (e) { UI.toast(e.message || 'AI gagal merapikan teks.', 'error'); }
        state.busy = false;
        if (wsEl) paint();
      });
      const tb = body.querySelector('.va-prev-table');
      if (tb) {
        tb.addEventListener('change', (e) => {
          const tr = e.target.closest('[data-row]');
          if (!tr) return;
          const r = state.rows[Number(tr.dataset.row)];
          if (e.target.matches('[data-va-inc]')) r._skip = !e.target.checked;
          else if (e.target.matches('.va-cell')) { r[e.target.dataset.k] = e.target.value; delete r._guess; }
          paint();
        });
      }
    }
    /** Kategori dari berkas dipakai bila dikenali; baris lain memakai kategori bawaan pilihan. */
    function applyTag() {
      state.rows.forEach(r => {
        const k = DataSearch.norm(r.tag);
        const hit = !r._tagAuto && tagKeys.find(x => x === k || DataSearch.norm(T[x]) === k);
        if (hit) r.tag = hit; else { r.tag = state.tag; r._tagAuto = true; }
      });
    }
    async function load(file) {
      state.busy = true; paint();
      try {
        const res = await readSource(kind, file);
        state.rows = res.rows; state.lines = res.lines || []; state.via = `${res.via} "${file.name}"`;
        applyTag();
        if (!state.rows.length) UI.toast(state.lines.length ? 'Pola kosakata tidak dikenali. Coba "Rapikan dengan AI".' : 'Berkas tidak berisi kosakata.', 'info');
      } catch (e) { UI.toast(e.message || 'Berkas tidak dapat dibaca.', 'error'); }
      state.busy = false;
      if (wsEl) paint();
    }
    function save() {
      const have = existing();
      const seen = new Set();
      let added = 0, updated = 0, failed = 0;
      state.rows.forEach(r => {
        if (r._skip) return;
        const [s] = check(r, have, seen);
        const k = keyOf(kind, r);
        seen.add(k);
        if (s === 'bad' || s === 'same' || (s === 'dup' && state.dup !== 'update')) return;
        const cur = s === 'dup' ? (Vocab.catalog(kind).find(v => v.id === r._id) || have.get(k)) : null;
        const rec = { kind, id: cur ? cur.id : (r._id && !Vocab.catalog(kind).some(v => v.id === r._id) ? r._id : null), active: r._off ? false : (cur ? cur.active !== false : true) };
        FIELDS[kind].forEach(f => { rec[f] = r[f]; });
        try { DB.saveVocabItem(rec, user); if (cur) updated++; else added++; } catch (e) { failed++; }
      });
      UI.toast(`Impor selesai: ${added} ditambahkan${updated ? `, ${updated} diperbarui` : ''}${failed ? `, ${failed} gagal` : ''}.`, added + updated ? 'success' : 'info');
      close();
      if (typeof onDone === 'function') onDone();
    }
    paint();
  }

  global.VocabAdmin = { render, close };
})(window);
