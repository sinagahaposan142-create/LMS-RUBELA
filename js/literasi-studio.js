/* =====================================================================
 * js/literasi-studio.js — penyusun konten Pena Merah & READ//MISSION
 * ---------------------------------------------------------------------
 * Tab "Konten Literasi" di Kelola Game Battle (js/games-admin.js).
 * Konten = Soal Game (lms_game_questions) ber-gameKind 'koreksi' | 'misi'
 * dengan body teks bertanda; pratinjau langsung memakai parser yang sama
 * dengan game (js/games-literasi.js), sehingga yang lolos pratinjau pasti
 * dapat dimainkan. Draf AI opsional dan selalu ditinjau sebelum disimpan.
 * ===================================================================*/
(function (global) {
  'use strict';
  if (!global.Literasi || !global.Games) return;
  const L = global.Literasi;
  const esc = (s) => UI.esc(s);
  const KIND = {
    koreksi: { name: 'Pena Merah', icon: '🖍️', unit: 'teks', subject: L.SUBJECT_ID, max: L.KOREKSI_MAX },
    misi: { name: 'READ//MISSION', icon: '🕵️', unit: 'kasus', subject: L.SUBJECT_EN, max: L.MISI_MAX }
  };
  const TEMPLATE = {
    koreksi: 'Tulis paragraf panjang di sini. Tandai setiap kesalahan dengan {salah|benar|jenis|alasan singkat}, misalnya {merubah|mengubah|imbuhan|Kata dasarnya "ubah".}.\n\nBaris kosong memulai paragraf baru.',
    misi: 'Write the English case text here (at least 60 words). Leave a blank line between paragraphs.\n---\nHIDDEN: word | correct meaning | wrong 1; wrong 2; wrong 3 | clue phrase 1; clue phrase 2\nEVIDENCE: claim to prove | exact excerpt from the proving sentence\nINTENT: Why does the writer ...? | correct answer | wrong 1; wrong 2; wrong 3\nHEADLINE: best headline | wrong 1; wrong 2; wrong 3\nTIMELINE: first event; second event; third event; fourth event\nLINK: pronoun | the phrase it refers to\nFACTOP: F: a fact; O: an opinion; F: another fact; O: another opinion\nVERDICT: statement | TRUE\nVERDICT: statement | FALSE\nVERDICT: statement | NOT GIVEN'
  };
  const MISSION_HELP = {
    hidden: 'HIDDEN: kata | makna benar | 3 pengecoh dipisah ; | frasa petunjuk konteks dipisah ;',
    evidence: 'EVIDENCE: klaim | kutipan persis dari kalimat bukti',
    intent: 'INTENT: pertanyaan tujuan penulis | jawaban benar | 3 pengecoh',
    headline: 'HEADLINE: judul terbaik | 3 judul pengecoh',
    timeline: 'TIMELINE: 3–6 peristiwa sesuai urutan teks, dipisah ;',
    link: 'LINK: kata rujukan (it/they/this…) | frasa yang dirujuk (muncul sebelumnya)',
    factop: 'FACTOP: F: fakta; O: opini; … (3–8 pernyataan)',
    verdict: 'VERDICT: pernyataan | TRUE / FALSE / NOT GIVEN (baris berurutan = satu misi)'
  };
  let view = { kind: 'all', editing: null };

  const items = () => Games.getGameQuestions().filter(q => q.gameKind === 'koreksi' || q.gameKind === 'misi');
  const canManage = (user, q) => user.role === 'admin' || !q.authorId || q.authorId === user.id;
  const newId = () => 'gl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  function statsOf(q) {
    const d = L.parsed(q);
    if (q.gameKind === 'koreksi') return { d, line: `${d.errors.length} kesalahan • ${d.words} kata` };
    return { d, line: `${d.missions.length} misi • ${d.tokens.length} kata` };
  }

  /* ---------------- daftar ---------------- */
  function render(body, user, rerender) {
    if (view.editing) return renderEditor(body, user, rerender);
    const all = items();
    const pack = global.LiterasiPack ? LiterasiPack.ITEMS : [];
    const have = new Set(all.map(q => q.id));
    const left = pack.filter(p => !have.has(p.id)).length;
    const list = all.filter(q => view.kind === 'all' || q.gameKind === view.kind).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    const count = (k) => all.filter(q => q.gameKind === k && q.active !== false && L.isValid(q)).length;
    body.innerHTML = `
      <div class="card lt-head">
        <div class="card-header">${UI.secHead('📝', 'Konten Literasi', 'teks panjang untuk Pena Merah (bahasa Indonesia) & READ//MISSION (bahasa Inggris)')}
          <div class="flex-gap"><button type="button" class="btn btn-primary btn-sm" data-new="koreksi">🖍️ + Teks Pena Merah</button>
            <button type="button" class="btn btn-primary btn-sm" data-new="misi">🕵️ + Kasus READ//MISSION</button></div></div>
        <div class="lt-kinds">
          ${Object.keys(KIND).map(k => { const g = Games.GAME[k]; const n = count(k); return `<div class="lt-kind"><span>${KIND[k].icon}</span><div><strong>${esc(KIND[k].name)}</strong>
            <small>${n} ${KIND[k].unit} siap • butuh minimal ${g ? g.min : 1}</small></div>${n >= (g ? g.min : 1) ? '<span class="badge badge-success">Siap dimainkan</span>' : '<span class="badge badge-warning">Konten kurang</span>'}</div>`; }).join('')}
        </div>
        ${left ? `<div class="lt-pack"><div><strong>📦 Paket konten contoh</strong><span class="muted small">${pack.filter(p => p.gameKind === 'koreksi').length} teks Pena Merah (mengacu KBBI & EYD V) dan ${pack.filter(p => p.gameKind === 'misi').length} kasus READ//MISSION dengan 8 jenis misi. Dapat diedit setelah dipasang.</span></div>
          <button type="button" class="btn btn-secondary btn-sm" id="ltPack">Pasang ${left} konten</button></div>` : ''}
      </div>
      <div class="card">
        <div class="tabs lt-filter">${[['all', 'Semua'], ['koreksi', '🖍️ Pena Merah'], ['misi', '🕵️ READ//MISSION']].map(([k, l]) => `<button type="button" class="tab-btn ${view.kind === k ? 'active' : ''}" data-lk="${k}">${l}</button>`).join('')}</div>
        ${list.length ? `<div class="lt-list">${list.map(q => {
          const s = statsOf(q);
          const ok = !s.d.problems.length;
          const mine = canManage(user, q);
          return `<article class="lt-item ${q.active === false ? 'is-off' : ''}">
            <span class="lt-item-ic" aria-hidden="true">${KIND[q.gameKind].icon}</span>
            <div class="lt-item-main"><strong>${esc(q.text || '(tanpa judul)')}</strong>
              <div class="qc-tags"><span class="qc-chip">${esc(KIND[q.gameKind].name)}</span><span class="qc-chip">${esc(q.difficulty || 'sedang')}</span><span class="qc-chip">${esc(s.line)}</span>
                ${ok ? '' : `<span class="badge badge-danger" title="${esc(s.d.problems.slice(0, 3).join(' • '))}">Belum valid</span>`}
                ${q.active === false ? '<span class="badge badge-gray">nonaktif</span>' : ''}${q.source === 'contoh' ? '<span class="badge badge-success">paket contoh</span>' : q.source === 'ai' ? '<span class="badge badge-warning">draf AI</span>' : ''}</div>
              ${q.gameKind === 'misi' && ok ? `<div class="lt-letters">${s.d.missions.map(m => `<span title="${esc(L.MISSIONS[m.type].name)}">${L.MISSIONS[m.type].letter}</span>`).join('')}</div>` : ''}</div>
            <div class="lt-item-act">${mine ? `<button type="button" class="btn btn-sm btn-secondary" data-edit="${esc(q.id)}">Edit</button>
              <button type="button" class="btn btn-sm btn-secondary" data-toggle="${esc(q.id)}">${q.active === false ? 'Aktifkan' : 'Matikan'}</button>
              ${DeleteRequests.mark(user, 'game', q.id) || `<button type="button" class="btn btn-sm btn-danger" data-del="${esc(q.id)}">${DeleteRequests.verb(user)}</button>`}` : `<span class="muted small">oleh ${esc((DB.getUser(q.authorId) || {}).name || 'tutor lain')}</span>`}</div>
          </article>`;
        }).join('')}</div>` : `<div class="empty"><div class="empty-icon">📝</div>Belum ada konten${view.kind === 'all' ? '' : ' jenis ini'}. Pasang paket contoh atau buat konten baru.</div>`}
      </div>`;
    body.querySelectorAll('[data-lk]').forEach(b => b.addEventListener('click', () => { view.kind = b.dataset.lk; render(body, user, rerender); }));
    body.querySelectorAll('[data-new]').forEach(b => b.addEventListener('click', () => { view.editing = { kind: b.dataset.new, id: null }; render(body, user, rerender); }));
    const find = (id) => items().find(q => q.id === id);
    body.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => { const q = find(b.dataset.edit); if (q) { view.editing = { kind: q.gameKind, id: q.id }; render(body, user, rerender); } }));
    body.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => {
      const q = find(b.dataset.toggle);
      if (!q || !canManage(user, q)) return;
      Games.upsertQuestion(Object.assign({}, q, { active: q.active === false, updatedAt: Date.now() }));
      render(body, user, rerender);
    }));
    body.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      const q = find(b.dataset.del);
      if (!q || !canManage(user, q)) return;
      DeleteRequests.remove(user, 'game', q.id, {
        confirm: `Hapus "${q.text}"? Battle yang sedang berjalan tidak terpengaruh.`,
        done: () => { if (user.role === 'admin') UI.toast('Konten dihapus.', 'info'); render(body, user, rerender); }
      });
    }));
    const pb = body.querySelector('#ltPack');
    if (pb) pb.addEventListener('click', () => {
      const now = Date.now();
      let n = 0;
      pack.filter(p => !have.has(p.id)).forEach((p, i) => {
        Games.upsertQuestion(Object.assign({}, p, { active: true, source: 'contoh', authorId: user.id, createdAt: now + i, updatedAt: now + i }));
        n++;
      });
      UI.toast(`${n} konten literasi dipasang.`, 'success');
      render(body, user, rerender);
    });
  }

  /* ---------------- editor ---------------- */
  function previewKoreksi(d) {
    let html = '<p>';
    d.tokens.forEach(tk => {
      if (tk.br) { html += '</p><p>'; return; }
      const sp = tk.gap ? ' ' : '';
      if (tk.err == null) { html += sp + esc(tk.t); return; }
      const e = d.errors[tk.err], k = L.KINDS[e.kind];
      html += `${sp}<span class="pm-fix is-ok" style="--k:${k.color}" title="${esc(e.why || k.label)}"><s>${esc(e.wrong)}</s>${e.right ? `<ins>${esc(e.right)}</ins>` : '<ins class="is-del">hapus</ins>'}<b class="pm-tag">${esc(k.short)}</b></span>`;
    });
    const per = Object.keys(L.KINDS).map(k => `<span class="lt-pill" style="--k:${L.KINDS[k].color}">${esc(L.KINDS[k].short)} ${d.errors.filter(e => e.kind === k).length}</span>`).join('');
    return `<div class="lt-pv-meta">${d.errors.length} kesalahan • ${d.words} kata ${per}</div><div class="lt-pv-paper">${html}</p></div>`;
  }
  function previewMisi(d) {
    const sum = (m) => {
      if (m.type === 'hidden') return `“${esc(m.word)}” = ${esc(m.answer)}${m.clues.length ? ` • petunjuk: ${m.clues.map(esc).join(', ')}` : ''}`;
      if (m.type === 'evidence') return `${esc(m.claim)} → kalimat ${m.sent + 1}: “${esc(d.sentences[m.sent].text)}”`;
      if (m.type === 'intent') return `${esc(m.q)} → ${esc(m.answer)}`;
      if (m.type === 'headline') return esc(m.answer);
      if (m.type === 'timeline') return m.items.map((t, i) => `${i + 1}. ${esc(t)}`).join(' → ');
      if (m.type === 'link') return `“${esc(m.pron)}” (kalimat ${d.tokens[m.pAt[0]].s + 1}) → “${esc(m.ref)}”`;
      if (m.type === 'factop') return m.items.map(x => `<b>${x.f ? 'F' : 'O'}</b> ${esc(x.t)}`).join(' • ');
      return m.items.map(x => `${esc(x.t)} <b>${x.v === 'NG' ? 'NOT GIVEN' : x.v === 'T' ? 'TRUE' : 'FALSE'}</b>`).join(' • ');
    };
    return `<div class="lt-pv-meta">${d.missions.length} misi • ${d.tokens.length} kata • ${d.sentences.length} kalimat</div>
      <ol class="lt-pv-m">${d.missions.map(m => `<li><span class="lt-pv-l">${L.MISSIONS[m.type].letter}</span><div><strong>${esc(L.MISSIONS[m.type].name)}</strong><div class="small">${sum(m)}</div></div></li>`).join('')}</ol>`;
  }
  function renderEditor(body, user, rerender) {
    const ed = view.editing;
    const existing = ed.id ? items().find(q => q.id === ed.id) : null;
    if (ed.id && (!existing || !canManage(user, existing))) { view.editing = null; return render(body, user, rerender); }
    const k = ed.kind, K = KIND[k];
    const src = existing ? existing.body : '';
    const aiOk = !!(global.AI && AI.ready && AI.ready());
    body.innerHTML = `<form class="card form lt-ed" id="ltForm" novalidate>
      <div class="card-header">${UI.secHead(K.icon, `${existing ? 'Edit' : 'Buat'} ${K.unit} ${K.name}`, K.subject)}
        <button type="button" class="btn btn-ghost btn-sm" data-x="back">← Kembali ke daftar</button></div>
      <div class="form-row">
        <div class="form-group" style="flex:2 1 280px;"><label for="ltTitle">Judul</label><input id="ltTitle" class="input" maxlength="120" required value="${esc(existing ? existing.text : '')}" placeholder="${k === 'misi' ? 'mis. The Vanishing Bees' : 'mis. Pasar Tradisional di Era Digital'}" /></div>
        <div class="form-group"><label for="ltDiff">Tingkat</label><select id="ltDiff" class="input">${['mudah', 'sedang', 'sulit'].map(x => `<option ${(existing ? existing.difficulty : 'sedang') === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <label class="check-row" style="align-self:flex-end;"><input type="checkbox" id="ltActive" ${!existing || existing.active !== false ? 'checked' : ''}/> Aktif di game</label>
      </div>
      <div class="lt-ws">
        <div class="lt-src">
          <div class="lt-bar">${k === 'koreksi'
            ? `<span class="muted small">Blok kata di teks lalu tandai:</span>${Object.keys(L.KINDS).map(x => `<button type="button" class="pm-tool" data-mark="${x}" style="--k:${L.KINDS[x].color}"><b>${esc(L.KINDS[x].glyph)}</b>${esc(L.KINDS[x].short)}</button>`).join('')}`
            : `<label class="muted small" for="ltIns">Sisipkan misi:</label><select id="ltIns" class="input"><option value="">— pilih —</option>${Object.keys(L.MISSIONS).map(x => `<option value="${x}">${L.MISSIONS[x].letter} • ${esc(L.MISSIONS[x].name)}</option>`).join('')}</select>`}
            ${aiOk ? `<span class="lt-ai"><input id="ltTopic" class="input" maxlength="120" placeholder="${k === 'misi' ? 'Topik draf AI, mis. ocean plastic' : 'Topik draf AI, mis. bank sampah sekolah'}" aria-label="Topik draf AI" />
              <button type="button" class="btn btn-ghost btn-sm" data-x="ai">🤖 Buat draf</button></span>` : ''}</div>
          <textarea id="ltBody" class="input lt-code" rows="18" spellcheck="${k === 'koreksi' ? 'false' : 'true'}" maxlength="${K.max}" aria-describedby="ltCount" placeholder="${esc(TEMPLATE[k])}">${esc(src)}</textarea>
          <div class="lt-src-foot"><span id="ltCount" class="muted small"></span>${src ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-x="tpl">Pakai kerangka</button>'}</div>
          <details class="lt-help"><summary>Panduan format</summary>${k === 'koreksi'
            ? `<p class="small">Tulis <code>{salah|benar|jenis|alasan}</code> untuk tiap kesalahan. Jenis: ${Object.keys(L.KINDS).map(x => `<code>${x}</code> (${esc(L.KINDS[x].hint)})`).join(', ')}. Kosongkan bagian <i>benar</i> bila kata harus dihapus, mis. <code>{maka||sambung}</code>. Minimal 3 kesalahan dan 25 kata; acuan: KBBI Daring dan EYD V.</p>`
            : `<p class="small">Tulis teks bahasa Inggris, lalu satu baris <code>---</code>, lalu satu misi per baris:</p><ul class="small">${Object.keys(MISSION_HELP).map(x => `<li><b>${L.MISSIONS[x].letter}</b> ${esc(MISSION_HELP[x])}</li>`).join('')}</ul><p class="small">Kata, petunjuk, kutipan, dan rujukan harus persis ada di teks (huruf besar/kecil & tanda baca diabaikan). Hindari singkatan bertitik (Dr., e.g.) karena titik dibaca sebagai akhir kalimat.</p>`}</details>
        </div>
        <div class="lt-pv"><div class="lt-pv-h">Pratinjau langsung</div><div id="ltProblems"></div><div id="ltPreview"></div></div>
      </div>
      <div class="pf-actions"><span></span><div class="pf-actions-r"><button type="button" class="btn btn-secondary" data-x="back">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></div>
    </form>`;
    const f = body.querySelector('#ltForm');
    const ta = f.querySelector('#ltBody');
    let source = existing ? existing.source || 'manual' : 'manual';
    let timer = 0;
    const paint = () => {
      const d = k === 'koreksi' ? L.parseKoreksi(ta.value) : L.parseMisi(ta.value);
      f.querySelector('#ltCount').textContent = `${ta.value.length.toLocaleString('id-ID')}/${K.max.toLocaleString('id-ID')} karakter`;
      f.querySelector('#ltProblems').innerHTML = !ta.value.trim() ? ''
        : d.problems.length ? `<div class="alert alert-warning small"><strong>Belum dapat dimainkan:</strong><ul>${d.problems.slice(0, 8).map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>`
          : '<div class="alert alert-success small">✓ Konten valid dan siap dimainkan.</div>';
      f.querySelector('#ltPreview').innerHTML = !ta.value.trim() ? '<div class="empty small">Pratinjau muncul saat Anda mulai menulis.</div>' : (k === 'koreksi' ? previewKoreksi(d) : previewMisi(d));
      return d;
    };
    ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(paint, 200); });
    paint();
    const back = () => { view.editing = null; render(body, user, rerender); };
    f.querySelectorAll('[data-x="back"]').forEach(b => b.addEventListener('click', () => {
      if (ta.value !== src && !UI.confirmDialog('Tutup tanpa menyimpan perubahan?')) return;
      back();
    }));
    const tpl = f.querySelector('[data-x="tpl"]');
    if (tpl) tpl.addEventListener('click', () => { if (!ta.value.trim() || UI.confirmDialog('Ganti isi dengan kerangka?')) { ta.value = TEMPLATE[k]; paint(); ta.focus(); } });
    // Pena Merah: bungkus blok teks menjadi penanda kesalahan.
    f.querySelectorAll('[data-mark]').forEach(b => b.addEventListener('click', () => {
      const a = ta.selectionStart, z = ta.selectionEnd;
      const sel = ta.value.slice(a, z).trim();
      if (!sel || /[{}|\n]/.test(sel)) { UI.toast('Blok satu kata/frasa (tanpa { } | atau baris baru) lalu pilih jenisnya.', 'info'); ta.focus(); return; }
      const ins = `{${sel}||${b.dataset.mark}}`;
      ta.setRangeText(ins, a, z, 'end');
      const cur = a + sel.length + 2;
      ta.focus();
      ta.setSelectionRange(cur, cur);       // kursor di bagian "benar"
      paint();
    }));
    const insSel = f.querySelector('#ltIns');
    if (insSel) insSel.addEventListener('change', () => {
      const x = insSel.value;
      if (!x) return;
      const line = TEMPLATE.misi.split('\n').find(l => l.toUpperCase().startsWith(x.toUpperCase() + ':')) || (x.toUpperCase() + ': ');
      if (!/^\s*---\s*$/m.test(ta.value)) ta.value = ta.value.replace(/\s*$/, '') + '\n---';
      ta.value = ta.value.replace(/\s*$/, '') + '\n' + line;
      insSel.value = '';
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
      ta.scrollTop = ta.scrollHeight;
      paint();
    });
    const aiBtn = f.querySelector('[data-x="ai"]');
    if (aiBtn) f.querySelector('#ltTopic').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); aiBtn.click(); } });
    if (aiBtn) aiBtn.addEventListener('click', async () => {
      const topic = f.querySelector('#ltTopic').value.replace(/[<>{}|]/g, ' ').trim();
      if (!topic) { UI.toast('Tulis topik draf terlebih dahulu.', 'info'); f.querySelector('#ltTopic').focus(); return; }
      if (ta.value.trim() && !UI.confirmDialog('Ganti isi editor dengan draf AI?')) return;
      UI.setBusy(aiBtn, true);
      try {
        const prompt = k === 'koreksi'
          ? `Tulis dua paragraf bahasa Indonesia (90–130 kata) bertema "${topic}" untuk latihan penyuntingan siswa SMA. Sisipkan 8 kesalahan: kata tidak baku, imbuhan salah, kata sambung keliru, dan tanda baca salah (masing-masing minimal satu), mengacu pada KBBI dan EYD V. Tandai SETIAP kesalahan dengan format {salah|benar|jenis|alasan singkat}; jenis hanya boleh baku, imbuhan, sambung, atau tanda. Bagian di luar penanda harus benar sepenuhnya. Balas hanya dengan teks paragraf bertanda, tanpa judul atau penjelasan lain.`
          : `Write an original English reading text (220–300 words, 4 paragraphs, B1–B2 level) about "${topic}" for Indonesian high-school students. Avoid abbreviations with periods. Then write a line containing only --- and exactly these mission lines, one per line, using phrases copied EXACTLY from the text:\n${TEMPLATE.misi.split('\n').slice(2).join('\n')}\nRules: HIDDEN uses a single word from the text and 1–2 clue phrases from the text; EVIDENCE excerpt is copied from one sentence; LINK pronoun appears after the phrase it refers to; TIMELINE follows the text order. Reply with the text and mission lines only.`;
        const out = await AI.ask(prompt, { temperature: 0.5, maxTokens: 2500, mode: 'single' });
        ta.value = String(out || '').replace(/^```[a-z]*\s*|```\s*$/gi, '').trim().slice(0, K.max);
        source = 'ai';
        const d = paint();
        UI.toast(d.problems.length ? 'Draf AI perlu dirapikan — lihat daftar masalah di pratinjau.' : 'Draf AI valid. Periksa isinya sebelum disimpan.', d.problems.length ? 'warning' : 'success');
      } catch (e) { UI.toast((e && e.message) || 'AI gagal membuat draf.', 'error'); }
      finally { UI.setBusy(aiBtn, false); }
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = f.querySelector('#ltTitle').value.replace(/[<>]/g, '').trim().slice(0, 120);
      if (!title) { UI.toast('Isi judul terlebih dahulu.', 'error'); f.querySelector('#ltTitle').focus(); return; }
      const text = ta.value.replace(/\r/g, '').slice(0, K.max);
      if (!text.trim()) { UI.toast('Isi konten masih kosong.', 'error'); ta.focus(); return; }
      const d = paint();
      if (d.problems.length && !UI.confirmDialog('Konten belum valid sehingga belum muncul di game. Tetap simpan sebagai draf?')) return;
      const now = Date.now();
      const rec = Object.assign({}, existing || {}, {
        id: existing ? existing.id : newId(), gameKind: k, subject: K.subject, text: title, body: text,
        difficulty: f.querySelector('#ltDiff').value, active: f.querySelector('#ltActive').checked,
        source, authorId: (existing && existing.authorId) || user.id, createdAt: (existing && existing.createdAt) || now, updatedAt: now
      });
      Games.upsertQuestion(rec);
      UI.toast(d.problems.length ? 'Draf disimpan (belum dimainkan sampai valid).' : 'Konten literasi disimpan.', 'success');
      back();
    });
  }

  global.LiterasiStudio = { render, reset: () => { view = { kind: 'all', editing: null }; } };
})(window);
