/* =====================================================================
 * js/games-literasi.js — 2 game literasi berbasis teks panjang
 * ---------------------------------------------------------------------
 *  19 Pena Merah        : paragraf bahasa Indonesia berisi kesalahan kata
 *                         tidak baku, imbuhan, kata sambung, dan tanda baca.
 *                         Klik kata → pilih stempel jenis kesalahan (atau
 *                         pasang stempel dulu lalu klik). Tinta terbatas.
 *  20 READ//MISSION     : The Reading Detective — teks bahasa Inggris sebagai
 *                         satu kasus dengan 8 jenis misi (A–H): klik kata,
 *                         tandai kalimat bukti, tarik benang merah rujukan,
 *                         susun garis waktu, pilah fakta/opini, dll.
 *
 * Konten disimpan sebagai Soal Game (lms_game_questions) dengan gameKind
 * 'koreksi' | 'misi' dan body berupa teks bertanda (lihat FORMAT di bawah),
 * sehingga battle (qids 'g:<id>'), riwayat jawaban, dan sinkron tetap sama
 * dengan game lain. Semua teks pengguna di-escape sebelum ditampilkan.
 * Penyusun konten: js/literasi-studio.js.
 * ===================================================================*/
(function (global) {
  'use strict';
  if (!global.Games || !Games.kit) return;
  const { beep, shuffle, gainHtml, esc, fmt, reducedMotion } = Games.kit;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const SUBJECT_ID = 'Kemampuan Memahami Bacaan dan Menulis (PBM)';   // Pena Merah: ejaan & kebakuan
  const SUBJECT_EN = 'Literasi dalam Bahasa Inggris';

  /* =================================================================
   * Pena Merah — format: {salah|benar|jenis|alasan opsional}
   * jenis: baku | imbuhan | sambung | tanda. "benar" boleh kosong (dihapus).
   * Baris kosong = paragraf baru.
   * ===============================================================*/
  const KINDS = {
    baku: { label: 'Kata tidak baku', short: 'Baku', glyph: 'Aa', color: '#dc2626', hint: 'ejaan kata tidak sesuai KBBI' },
    imbuhan: { label: 'Imbuhan salah', short: 'Imbuhan', glyph: 'me-', color: '#7c3aed', hint: 'awalan, akhiran, atau peluluhan keliru' },
    sambung: { label: 'Kata sambung', short: 'Sambung', glyph: '&', color: '#0891b2', hint: 'konjungsi tidak tepat atau berlebihan' },
    tanda: { label: 'Tanda baca', short: 'Tanda', glyph: ',;', color: '#d97706', hint: 'koma, titik, titik dua, tanda hubung' }
  };
  const KIND_KEYS = Object.keys(KINDS);
  const KOREKSI_MAX = 4000;

  function parseKoreksi(src) {
    const text = String(src || '').replace(/\r/g, '');
    const problems = [];
    if (text.length > KOREKSI_MAX) problems.push(`Teks terlalu panjang (${text.length} karakter, maks. ${KOREKSI_MAX}).`);
    const tokens = [], errors = [];
    let prevEnd = 0;
    const push = (tk, start) => {
      if (tokens.length && /\n[ \t]*\n/.test(text.slice(prevEnd, start))) tokens.push({ br: true });
      tk.gap = start > 0 && /\s/.test(text[start - 1]);
      tokens.push(tk);
    };
    const plain = (from, to) => {
      const re = /\S+/g;
      const seg = text.slice(from, to);
      let m;
      while ((m = re.exec(seg))) { push({ t: m[0] }, from + m.index); prevEnd = from + m.index + m[0].length; }
    };
    const RX = /\{([^{}]*)\}/g;
    let last = 0, m;
    while ((m = RX.exec(text))) {
      plain(last, m.index);
      last = RX.lastIndex;
      const f = m[1].split('|').map(x => x.trim());
      const [wrong, right = '', kind = '', why = ''] = f;
      if (f.length < 3 || !wrong || !KINDS[kind]) {
        problems.push(`Penanda "{${m[1].slice(0, 40)}}" tidak valid — gunakan {salah|benar|${KIND_KEYS.join('/')}}.`);
        push({ t: wrong || m[1] }, m.index);
      } else if (wrong === right) {
        problems.push(`Penanda "${wrong}": bentuk salah dan benar sama.`);
        push({ t: wrong }, m.index);
      } else if (wrong.length > 80 || right.length > 80 || why.length > 240) {
        problems.push(`Penanda "${wrong.slice(0, 30)}" terlalu panjang.`);
        push({ t: wrong }, m.index);
      } else {
        errors.push({ wrong, right, kind, why });
        push({ t: wrong, err: errors.length - 1 }, m.index);
      }
      prevEnd = m.index + m[0].length;
    }
    plain(last, text.length);
    if (/[{}]/.test(text.replace(RX, ''))) problems.push('Ada kurung kurawal { } yang tidak berpasangan.');
    const words = tokens.filter(t => t.t).length;
    if (words < 25) problems.push(`Teks minimal 25 kata (sekarang ${words}).`);
    if (errors.length < 3) problems.push(`Tandai minimal 3 kesalahan (sekarang ${errors.length}).`);
    if (errors.length > 25) problems.push('Maksimal 25 kesalahan per teks.');
    return { tokens, errors, words, problems };
  }

  /* =================================================================
   * READ//MISSION — format:
   *   teks bahasa Inggris (baris kosong = paragraf baru)
   *   ---
   *   HIDDEN: word | correct meaning | wrong 1; wrong 2; wrong 3 | clue 1; clue 2
   *   EVIDENCE: claim | exact excerpt of the proving sentence
   *   INTENT: question | correct answer | wrong 1; wrong 2; wrong 3
   *   HEADLINE: best headline | wrong 1; wrong 2; wrong 3
   *   TIMELINE: first event; second event; third event; ...
   *   LINK: pronoun/phrase | the phrase it refers to
   *   FACTOP: F: fact statement; O: opinion statement; ...
   *   VERDICT: statement | TRUE / FALSE / NOT GIVEN   (baris berurutan = satu misi)
   * ===============================================================*/
  const MISSIONS = {
    hidden: { letter: 'A', name: 'The Hidden Meaning', id: 'Makna Tersembunyi', icon: '🔎' },
    evidence: { letter: 'B', name: 'Evidence Hunter', id: 'Pemburu Bukti', icon: '🧾' },
    intent: { letter: 'C', name: 'Motive Check', id: 'Motif Penulis', icon: '🎭' },
    headline: { letter: 'D', name: 'Headline Desk', id: 'Meja Redaksi', icon: '📰' },
    timeline: { letter: 'E', name: 'Case Timeline', id: 'Garis Waktu', icon: '🕰️' },
    link: { letter: 'F', name: 'Red String', id: 'Benang Merah Rujukan', icon: '🧵' },
    factop: { letter: 'G', name: 'Fact or Opinion', id: 'Fakta atau Opini', icon: '⚖️' },
    verdict: { letter: 'H', name: 'Final Verdict', id: 'Putusan Akhir', icon: '🔨' }
  };
  const MISI_MAX = 8000;
  const norm = (w) => String(w || '').toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
  const listOf = (s) => String(s || '').split(';').map(x => x.trim()).filter(Boolean);

  function tokenizeEnglish(text) {
    const tokens = [], sentences = [];
    String(text).split(/\n[ \t]*\n/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach((para, pi) => {
      (para.match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)/g) || [para]).map(s => s.trim()).filter(Boolean).forEach(sent => {
        const si = sentences.length;
        const from = tokens.length;
        sent.split(' ').filter(Boolean).forEach(w => tokens.push({ t: w, n: norm(w), s: si, p: pi }));
        sentences.push({ p: pi, from, to: tokens.length - 1, text: sent });
      });
    });
    return { tokens, sentences };
  }
  /** Posisi frasa [awal, akhir] pada token (cocok per kata, abaikan tanda baca/kapital). */
  function findPhrase(tokens, phrase, from) {
    const ws = String(phrase || '').split(/\s+/).map(norm).filter(Boolean);
    if (!ws.length) return null;
    for (let i = from || 0; i <= tokens.length - ws.length; i++) {
      let ok = true;
      for (let k = 0; k < ws.length; k++) if (tokens[i + k].n !== ws[k]) { ok = false; break; }
      if (ok) return [i, i + ws.length - 1];
    }
    return null;
  }

  function parseMisi(src) {
    const raw = String(src || '').replace(/\r/g, '');
    const problems = [];
    if (raw.length > MISI_MAX) problems.push(`Kasus terlalu panjang (${raw.length} karakter, maks. ${MISI_MAX}).`);
    const lines = raw.split('\n');
    const cut = lines.findIndex(l => l.trim() === '---');
    if (cut < 0) problems.push('Pisahkan teks dan daftar misi dengan satu baris berisi "---".');
    const textPart = (cut < 0 ? lines : lines.slice(0, cut)).join('\n');
    const { tokens, sentences } = tokenizeEnglish(textPart);
    if (tokens.length < 60) problems.push(`Teks minimal 60 kata (sekarang ${tokens.length}).`);
    if (tokens.length > 1200) problems.push('Teks maksimal 1.200 kata.');
    const missions = [];
    const bad = (no, msg) => problems.push(`Baris ${no}: ${msg}`);
    const opts = (no, answer, wrong) => {
      if (!answer) { bad(no, 'jawaban benar kosong.'); return false; }
      if (wrong.length < 2 || wrong.length > 3) { bad(no, 'tulis 2–3 pengecoh dipisah titik koma (;).'); return false; }
      if (wrong.some(w => norm(w) === norm(answer))) { bad(no, 'pengecoh sama dengan jawaban benar.'); return false; }
      return true;
    };
    let verdict = null;
    (cut < 0 ? [] : lines.slice(cut + 1)).forEach((line, k) => {
      const no = cut + 2 + k;
      const l = line.trim();
      if (!l || l.startsWith('#') || l.startsWith('//')) return;
      const m = /^([A-Za-z]+)\s*:\s*(.*)$/.exec(l);
      const type = m ? m[1].toLowerCase() : '';
      if (!m || !MISSIONS[type]) { bad(no, `jenis misi tidak dikenal. Pakai salah satu: ${Object.keys(MISSIONS).map(x => x.toUpperCase()).join(', ')}.`); return; }
      const f = m[2].split('|').map(x => x.trim());
      if (f.some(x => x.length > 400)) { bad(no, 'isian terlalu panjang (maks. 400 karakter per bagian).'); return; }
      if (type !== 'verdict') verdict = null;
      if (type === 'hidden') {
        const [word, answer, wrong, clues] = [f[0], f[1], listOf(f[2]), listOf(f[3])];
        const at = findPhrase(tokens, word);
        if (!word || !at) return bad(no, `kata target "${word || ''}" tidak ditemukan di teks.`);
        if (!opts(no, answer, wrong)) return;
        const clueAt = [];
        for (const c of clues) {
          const p = findPhrase(tokens, c);
          if (!p) return bad(no, `petunjuk konteks "${c}" tidak ditemukan di teks.`);
          clueAt.push(p);
        }
        missions.push({ type, word, answer, wrong, clues, at, clueAt, line: no });
      } else if (type === 'evidence') {
        const [claim, excerpt] = f;
        const at = findPhrase(tokens, excerpt);
        if (!claim) return bad(no, 'klaim kosong.');
        if (!at) return bad(no, `kutipan bukti "${(excerpt || '').slice(0, 40)}" tidak ditemukan di teks.`);
        if (tokens[at[0]].s !== tokens[at[1]].s) return bad(no, 'kutipan bukti harus berada dalam satu kalimat.');
        missions.push({ type, claim, excerpt, sent: tokens[at[0]].s, line: no });
      } else if (type === 'intent') {
        const [q, answer, wrong] = [f[0], f[1], listOf(f[2])];
        if (!q) return bad(no, 'pertanyaan kosong.');
        if (!opts(no, answer, wrong)) return;
        missions.push({ type, q, answer, wrong, line: no });
      } else if (type === 'headline') {
        const [answer, wrong] = [f[0], listOf(f[1])];
        if (!opts(no, answer, wrong)) return;
        missions.push({ type, answer, wrong, line: no });
      } else if (type === 'timeline') {
        const items = listOf(f.join(' '));
        if (items.length < 3 || items.length > 6) return bad(no, 'garis waktu berisi 3–6 peristiwa dipisah titik koma.');
        if (new Set(items.map(norm)).size !== items.length) return bad(no, 'ada peristiwa yang sama persis.');
        missions.push({ type, items, line: no });
      } else if (type === 'link') {
        const [pron, ref] = f;
        const rAt = findPhrase(tokens, ref);
        if (!pron || !ref) return bad(no, 'format: kata rujukan | frasa yang dirujuk.');
        if (!rAt) return bad(no, `frasa yang dirujuk "${ref}" tidak ditemukan di teks.`);
        const pAt = findPhrase(tokens, pron, rAt[1] + 1);
        if (!pAt) return bad(no, `kata rujukan "${pron}" harus muncul setelah "${ref}".`);
        // Kemunculan frasa rujukan mana pun sebelum kata rujukan dianggap benar.
        const refs = [];
        for (let p = rAt; p && p[1] < pAt[0]; p = findPhrase(tokens, ref, p[0] + 1)) refs.push(p);
        missions.push({ type, pron, ref, pAt, refs, line: no });
      } else if (type === 'factop') {
        const items = listOf(f.join(' ')).map(x => {
          const mm = /^([FO])\s*:\s*(.+)$/i.exec(x);
          return mm ? { t: mm[2].trim(), f: mm[1].toUpperCase() === 'F' } : null;
        });
        if (items.some(x => !x)) return bad(no, 'awali setiap pernyataan dengan "F:" (fakta) atau "O:" (opini).');
        if (items.length < 3 || items.length > 8) return bad(no, 'tulis 3–8 pernyataan.');
        if (!items.some(x => x.f) || items.every(x => x.f)) return bad(no, 'harus ada fakta dan opini.');
        missions.push({ type, items, line: no });
      } else if (type === 'verdict') {
        const v = { 'TRUE': 'T', 'T': 'T', 'FALSE': 'F', 'F': 'F', 'NOT GIVEN': 'NG', 'NG': 'NG' }[String(f[1] || '').toUpperCase().replace(/\s+/g, ' ')];
        if (!f[0] || !v) return bad(no, 'format: pernyataan | TRUE / FALSE / NOT GIVEN.');
        if (verdict && verdict.items.length < 5) { verdict.items.push({ t: f[0], v }); return; }
        verdict = { type, items: [{ t: f[0], v }], line: no };
        missions.push(verdict);
      }
    });
    if (missions.length < 3) problems.push(`Buat minimal 3 misi (sekarang ${missions.length}).`);
    if (missions.length > 10) problems.push('Maksimal 10 misi per kasus.');
    return { tokens, sentences, missions, problems };
  }

  /* ---------- validitas (di-cache per versi konten) ---------- */
  const parseCache = new Map();
  function parsed(q) {
    const key = q.id + '@' + (q.updatedAt || 0) + '#' + String(q.body || '').length;
    const hit = parseCache.get(q.id);
    if (hit && hit.key === key) return hit.v;
    const v = q.gameKind === 'koreksi' ? parseKoreksi(q.body) : parseMisi(q.body);
    parseCache.set(q.id, { key, v });
    return v;
  }
  const validOf = (kind) => (q) => !!q && q.gameKind === kind && !!q.text && typeof q.body === 'string' && !parsed(q).problems.length;

  /* ---------- keyboard: kursor aktif pada daftar elemen (aria-activedescendant) ---------- */
  function rovingCursor(host, selector, onPick) {
    let cur = -1, pointer = false;
    const items = () => [...host.querySelectorAll(selector)];
    const set = (i, scroll) => {
      const all = items();
      if (!all.length) return;
      cur = clamp(i, 0, all.length - 1);
      host.querySelectorAll('.is-cursor').forEach(el => el.classList.remove('is-cursor'));
      const el = all[cur];
      el.classList.add('is-cursor');
      host.setAttribute('aria-activedescendant', el.id);
      if (scroll !== false && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    // Klik/ketuk: kursor pindah ke kata yang diklik tanpa menggulir (menggulir saat fokus dulu
    // memindahkan teks di antara tekan & lepas sehingga klik tidak mengenai kata mana pun).
    host.addEventListener('pointerdown', (e) => {
      pointer = true;
      const el = e.target.closest(selector);
      const idx = el ? items().indexOf(el) : -1;
      if (idx >= 0) set(idx, false);
    });
    host.addEventListener('keydown', (e) => {
      if (['ArrowRight', 'ArrowDown'].includes(e.key)) { e.preventDefault(); set(cur + 1); }
      else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); set(cur - 1); }
      else if (e.key === 'Home') { e.preventDefault(); set(0); }
      else if (e.key === 'End') { e.preventDefault(); set(items().length - 1); }
      else if ((e.key === 'Enter' || e.key === ' ') && cur >= 0) { e.preventDefault(); const el = items()[cur]; if (el) onPick(el); }
    });
    host.addEventListener('focus', () => { if (cur < 0 && !pointer) set(0, false); pointer = false; });
    return { reset() { cur = -1; host.removeAttribute('aria-activedescendant'); host.querySelectorAll('.is-cursor').forEach(el => el.classList.remove('is-cursor')); } };
  }

  /* =================================================================
   * 19 — Pena Merah
   * ===============================================================*/
  const INK = 3;
  const PM = { ok: 150, half: 60, miss: -40, combo: 25, comboMax: 100, clean: 120, inkBonus: 30 };
  const penaMerah = {
    id: 'koreksi', content: 'koreksi', name: 'Pena Merah', icon: '🖍️', color: '#dc2626', tag: 'Penyunting naskah',
    art: '<svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true"><rect x="10" y="8" width="38" height="48" rx="4" fill="#fff7ed" stroke="#fdba74" stroke-width="2"/><path d="M17 20h24M17 28h24M17 36h16" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/><path d="M18 27c6-3 10 3 16-1" stroke="#dc2626" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M44 52l12-30 5 2-12 30-6 3z" fill="#dc2626"/><path d="M43 55l1-3 5 2z" fill="#7f1d1d"/></svg>',
    desc: 'Kamu editor naskah. Temukan kata tidak baku, imbuhan salah, kata sambung keliru, dan tanda baca yang salah di paragraf panjang. Klik kata lalu pilih stempel kesalahannya — atau pasang stempel dulu lalu klik beruntun. Tinta hanya 3 tetes per paragraf!',
    formats: ['Teks Pena Merah'],
    accepts: validOf('koreksi'),
    units: (pool) => pool.length, unitLabel: 'teks',
    min: 2, limitSec: 270 + 30,
    pick: (pool, rng) => shuffle(pool, rng).slice(0, 3),
    bot: { units: 16, sec: 11, per: 150, wrong: -40, timeSec: 270 },
    play(ctx) {
      const texts = ctx.qs.map(q => ({ q, d: parsed(q) })).filter(x => !x.d.problems.length);
      const byKind = {};
      KIND_KEYS.forEach(k => { byKind[k] = { found: 0, total: 0 }; });
      let idx = -1, over = false, combo = 0, tool = '';
      let st = null;
      ctx.stage.innerHTML = `<div class="pm">
        <div class="pm-tools" role="toolbar" aria-label="Stempel kesalahan">
          <span class="pm-tools-l">Stempel:</span>
          ${KIND_KEYS.map(k => `<button type="button" class="pm-tool" data-tool="${k}" style="--k:${KINDS[k].color}" aria-pressed="false" title="${esc(KINDS[k].label)} — ${esc(KINDS[k].hint)}"><b>${esc(KINDS[k].glyph)}</b>${esc(KINDS[k].short)}</button>`).join('')}
          <span class="pm-tools-h muted small">Pilih stempel lalu klik beruntun, atau klik kata saja.</span>
        </div>
        <div class="pm-head"><strong class="pm-title"></strong><span class="pm-ink" aria-label="Sisa tinta"></span><span class="pm-found"></span></div>
        <div class="pm-sheet-wrap"><div class="pm-sheet" tabindex="0" role="group" aria-label="Naskah yang diperiksa — gunakan panah untuk berpindah kata, Enter untuk menandai"></div></div>
        <div class="pm-foot"><div class="pm-fb" aria-live="polite"></div><button type="button" class="btn btn-secondary btn-sm" data-pm="done">Selesai memeriksa →</button></div>
      </div>`;
      const $ = (s) => ctx.stage.querySelector(s);
      const sheet = $('.pm-sheet'), fb = $('.pm-fb');
      const cursor = rovingCursor(sheet, '.pm-w:not(.is-off)', (el) => pickWord(el));
      const setTool = (k) => {
        tool = tool === k ? '' : k;
        ctx.stage.querySelectorAll('[data-tool]').forEach(b => { const on = b.dataset.tool === tool; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
        sheet.classList.toggle('has-tool', !!tool);
        sheet.style.setProperty('--k', tool ? KINDS[tool].color : '');
      };
      ctx.stage.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
      const paintHead = () => {
        $('.pm-ink').innerHTML = Array.from({ length: INK }, (_, i) => `<i class="${i < st.ink ? 'is-full' : ''}"></i>`).join('');
        $('.pm-found').textContent = `${st.done.size}/${st.d.errors.length} kesalahan`;
        ctx.info(`Teks ${idx + 1}/${texts.length}${combo >= 2 ? ` • Kombo ×${combo}` : ''}`);
      };
      const closePop = () => { const p = ctx.stage.querySelector('.pm-pop'); if (p) p.remove(); };
      function fixedHtml(e, cls) {
        const k = KINDS[e.kind];
        return `<span class="pm-fix ${cls}" style="--k:${k.color}"><s>${esc(e.wrong)}</s>${e.right ? `<ins>${esc(e.right)}</ins>` : '<ins class="is-del">hapus</ins>'}<b class="pm-tag">${esc(k.short)}</b></span>`;
      }
      function load() {
        if (over) return;
        idx++;
        closePop();
        if (idx >= texts.length) return summary();
        st = { q: texts[idx].q, d: texts[idx].d, ink: INK, done: new Set(), perfect: true, t0: performance.now() };
        st.d.errors.forEach(e => { byKind[e.kind].total++; });
        $('.pm-title').textContent = st.q.text;
        if (global.QFlags) QFlags.after($('.pm-head'), st.q, { context: 'Pena Merah', compact: true });
        let html = '<p>';
        st.d.tokens.forEach((tk, i) => {
          if (tk.br) { html += '</p><p>'; return; }
          html += `${tk.gap ? ' ' : ''}<span class="pm-w" id="pmw-${i}" data-i="${i}">${esc(tk.t)}</span>`;
        });
        sheet.innerHTML = html + '</p>';
        sheet.scrollTop = 0;
        cursor.reset();
        fb.innerHTML = `<span class="muted">Ada <b>${st.d.errors.length}</b> kesalahan tersembunyi. Kata yang benar jangan dicoret — tinta berkurang.</span>`;
        $('[data-pm="done"]').disabled = false;
        paintHead();
      }
      function pickWord(el) {
        if (over || !st || el.classList.contains('is-off')) return;
        if (tool) return apply(el, tool);
        openPop(el);
      }
      function openPop(el) {
        closePop();
        el.classList.add('is-picked');
        const pop = document.createElement('div');
        pop.className = 'pm-pop';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', 'Jenis kesalahan untuk "' + el.textContent + '"');
        pop.innerHTML = `<div class="pm-pop-w">“${esc(el.textContent)}” salah karena…</div>
          <div class="pm-pop-g">${KIND_KEYS.map(k => `<button type="button" data-k="${k}" style="--k:${KINDS[k].color}"><b>${esc(KINDS[k].glyph)}</b><span>${esc(KINDS[k].label)}</span></button>`).join('')}</div>
          <button type="button" class="pm-pop-x" data-k="">Batal</button>`;
        const wrap = $('.pm-sheet-wrap');
        wrap.appendChild(pop);
        const wr = wrap.getBoundingClientRect(), r = el.getBoundingClientRect();
        const w = pop.offsetWidth;
        pop.style.left = clamp(r.left - wr.left + r.width / 2 - w / 2, 4, Math.max(4, wr.width - w - 4)) + 'px';
        const below = r.bottom - wr.top + 8;
        pop.style.top = (below + pop.offsetHeight > wr.height + 40 && r.top - wr.top > pop.offsetHeight + 8 ? r.top - wr.top - pop.offsetHeight - 8 : below) + 'px';
        const done = (k) => { el.classList.remove('is-picked'); closePop(); if (k) apply(el, k); sheet.focus({ preventScroll: true }); };
        pop.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); done(b.dataset.k); }));
        pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); done(''); } });
        pop.querySelector('[data-k]').focus({ preventScroll: true });
      }
      function apply(el, kind) {
        const i = Number(el.dataset.i);
        const tk = st.d.tokens[i];
        if (!tk || el.classList.contains('is-off')) return;
        if (tk.err != null && !st.done.has(tk.err)) {
          const e = st.d.errors[tk.err];
          st.done.add(tk.err);
          const right = e.kind === kind;
          el.classList.add('is-off');
          el.innerHTML = fixedHtml(e, right ? 'is-ok' : 'is-half');
          ctx.mark(right);
          ctx.flash(right);
          if (right) {
            byKind[e.kind].found++;
            combo++;
            const bonus = Math.min(PM.comboMax, (combo - 1) * PM.combo);
            ctx.add(PM.ok + bonus);
            fb.innerHTML = `<div class="gb-good">Tepat! ${esc(KINDS[e.kind].label)}${combo >= 2 ? ` • kombo ×${combo}` : ''}</div>${gainHtml(PM.ok + bonus)}${e.why ? `<div class="pm-why">${esc(e.why)}</div>` : ''}`;
          } else {
            st.perfect = false; combo = 0;
            ctx.add(PM.half);
            fb.innerHTML = `<div class="gb-badfb">Lokasinya benar, jenisnya bukan ${esc(KINDS[kind].short)} — ini <b>${esc(KINDS[e.kind].label)}</b>.</div>${gainHtml(PM.half)}${e.why ? `<div class="pm-why">${esc(e.why)}</div>` : ''}`;
          }
          paintHead();
          if (st.done.size === st.d.errors.length) return endText(true);
        } else {
          st.ink--; st.perfect = false; combo = 0;
          el.classList.add('is-off', 'is-miss');
          ctx.mark(false); ctx.flash(false); ctx.add(PM.miss);
          fb.innerHTML = `<div class="gb-badfb">“${esc(tk.t)}” sudah benar. Tinta −1</div>${gainHtml(PM.miss)}`;
          paintHead();
          if (st.ink <= 0) return endText(false, 'Tinta habis!');
        }
      }
      function endText(all, why) {
        if (!st || st.ended) return;
        st.ended = true;
        closePop();
        $('[data-pm="done"]').disabled = true;
        let missed = 0;
        st.d.tokens.forEach((tk, i) => {
          if (tk.err == null || st.done.has(tk.err)) return;
          missed++;
          ctx.mark(false);
          const el = sheet.querySelector(`[data-i="${i}"]`);
          if (el) { el.classList.add('is-off'); el.innerHTML = fixedHtml(st.d.errors[tk.err], 'is-missed'); }
        });
        sheet.querySelectorAll('.pm-w:not(.is-off)').forEach(el => el.classList.add('is-off'));
        const clean = all && st.perfect;
        ctx.seen(st.q, clean);
        let bonus = 0;
        if (all) { bonus = PM.clean + st.ink * PM.inkBonus; ctx.add(bonus); beep('win'); }
        fb.innerHTML = `<div class="${all ? 'gb-good' : 'gb-badfb'}">${esc(why || (all ? (clean ? 'Naskah bersih sempurna!' : 'Semua kesalahan ditemukan!') : `${missed} kesalahan terlewat — lihat coretan biru.`))}</div>${bonus ? gainHtml(bonus) : ''}`;
        combo = 0;
        paintHead();
        ctx.after(all ? 1800 : 3200, load);
      }
      function summary() {
        if (over) return;
        over = true;
        t.stop();
        const rows = KIND_KEYS.filter(k => byKind[k].total).map(k => {
          const x = byKind[k], pct = Math.round(x.found / x.total * 100);
          return `<li style="--k:${KINDS[k].color}"><span><b>${esc(KINDS[k].glyph)}</b>${esc(KINDS[k].label)}</span><span class="pm-bar"><i style="width:${pct}%"></i></span><em>${x.found}/${x.total}</em></li>`;
        }).join('');
        sheet.innerHTML = `<div class="pm-sum"><h3>Naskah selesai diperiksa</h3><p class="muted small">Ketepatan per jenis kesalahan — latih yang paling rendah.</p><ul>${rows}</ul></div>`;
        fb.innerHTML = '';
        $('[data-pm="done"]').hidden = true;
        ctx.after(3800, () => ctx.finish());
      }
      $('[data-pm="done"]').addEventListener('click', () => { if (!over && st && !st.ended) endText(false); });
      sheet.addEventListener('click', (e) => {
        const el = e.target.closest('.pm-w');
        if (el && sheet.contains(el)) pickWord(el);
      });
      ctx.stage.addEventListener('click', (e) => { if (!e.target.closest('.pm-pop, .pm-w')) { closePop(); sheet.querySelectorAll('.is-picked').forEach(x => x.classList.remove('is-picked')); } });
      const t = ctx.timer(270, () => {
        idx = texts.length - 1;              // tidak ada teks baru setelah waktu habis
        if (st && !st.ended) endText(false, 'Waktu habis!'); else ctx.after(800, summary);
      });
      sheet.addEventListener('scroll', () => { if (ctx.stage.querySelector('.pm-pop')) { closePop(); sheet.querySelectorAll('.is-picked').forEach(x => x.classList.remove('is-picked')); } }, { passive: true });
      ctx.onDispose(closePop);
      load();
    }
  };

  /* =================================================================
   * 20 — READ//MISSION: The Reading Detective
   * ===============================================================*/
  const RM = { hidden: 150, scan: 40, findMiss: 10, evidence: 160, evidence2: 80, choice: 120, timeline: 160, link: 140, link2: 70, factop: 35, verdict: 45, speed: 40 };
  const RANKS = [[0.9, 'Chief Inspector', '🕵️'], [0.7, 'Detective', '🔍'], [0.45, 'Junior Agent', '🪪'], [0, 'Rookie', '📎']];
  /** Seret-urut daftar dengan pointer (mouse/sentuh); tombol ▲▼ tetap tersedia untuk keyboard. */
  function sortable(list, onChange) {
    let drag = null;
    list.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('[data-drag]');
      const li = h && h.closest('li');
      if (!li || !list.contains(li)) return;
      e.preventDefault();
      drag = { li, y: e.clientY };
      li.classList.add('is-drag');
      li.setPointerCapture(e.pointerId);
    });
    list.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const sibs = [...list.children].filter(x => x !== drag.li);
      const after = sibs.find(x => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (after) { if (drag.li.nextElementSibling !== after) list.insertBefore(drag.li, after); } else if (list.lastElementChild !== drag.li) list.appendChild(drag.li);
    });
    const end = () => { if (!drag) return; drag.li.classList.remove('is-drag'); drag = null; onChange(); };
    list.addEventListener('pointerup', end);
    list.addEventListener('pointercancel', end);
    list.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mv]');
      if (!b) return;
      const li = b.closest('li');
      if (b.dataset.mv === 'up' && li.previousElementSibling) list.insertBefore(li, li.previousElementSibling);
      else if (b.dataset.mv === 'down' && li.nextElementSibling) list.insertBefore(li.nextElementSibling, li);
      b.focus();
      onChange();
    });
  }
  /** Seret kartu ke kotak tujuan; ketuk kartu lalu ketuk kotak juga bisa. */
  function dropper(root, onDrop) {
    let sel = null, drag = null;
    const select = (chip) => {
      root.querySelectorAll('.rm-chip.is-sel').forEach(c => { c.classList.remove('is-sel'); c.setAttribute('aria-pressed', 'false'); });
      sel = chip && chip !== sel ? chip : null;
      if (sel) { sel.classList.add('is-sel'); sel.setAttribute('aria-pressed', 'true'); }
      root.classList.toggle('has-sel', !!sel);
    };
    root.addEventListener('pointerdown', (e) => {
      const chip = e.target.closest('.rm-chip');
      if (!chip || chip.disabled) return;
      drag = { chip, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
    });
    root.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 8) return;
      if (!drag.moved) { drag.moved = true; drag.chip.setPointerCapture(drag.id); drag.chip.classList.add('is-drag'); }
      drag.chip.style.transform = `translate(${dx}px, ${dy}px)`;
      const over = document.elementFromPoint(e.clientX, e.clientY);
      root.querySelectorAll('.rm-bin').forEach(b => b.classList.toggle('is-over', !!over && b.contains(over)));
    });
    const up = (e) => {
      if (!drag) return;
      const d = drag; drag = null;
      root.querySelectorAll('.rm-bin.is-over').forEach(b => b.classList.remove('is-over'));
      if (!d.moved) return;
      d.chip.classList.remove('is-drag');
      d.chip.style.transform = '';
      d.chip.dataset.dragged = '1';
      setTimeout(() => { delete d.chip.dataset.dragged; }, 60);
      d.chip.style.visibility = 'hidden';
      const over = document.elementFromPoint(e.clientX, e.clientY);
      d.chip.style.visibility = '';
      const bin = over && over.closest('.rm-bin');
      if (bin && root.contains(bin)) onDrop(d.chip, bin);
    };
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', () => { if (drag) { drag.chip.classList.remove('is-drag'); drag.chip.style.transform = ''; drag = null; } });
    root.addEventListener('click', (e) => {
      const chip = e.target.closest('.rm-chip');
      if (chip) { if (chip.dataset.dragged) { delete chip.dataset.dragged; return; } select(chip); return; }
      const bin = e.target.closest('.rm-bin');
      if (bin && sel) { const c = sel; select(null); onDrop(c, bin); }
    });
  }

  const readMission = {
    id: 'misi', content: 'misi', name: 'READ//MISSION', icon: '🕵️', color: '#1e3a8a', tag: 'The Reading Detective',
    art: '<svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true"><path d="M8 16h18l4 5h26v31a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#d6b97b"/><rect x="14" y="24" width="36" height="26" rx="2" fill="#fffbeb"/><path d="M19 31h22M19 37h18M19 43h12" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round"/><circle cx="43" cy="40" r="8" fill="none" stroke="#1e3a8a" stroke-width="3.5"/><path d="M49 46l7 7" stroke="#1e3a8a" stroke-width="4" stroke-linecap="round"/><path d="M19 31c8 5 14 2 22 6" stroke="#dc2626" stroke-width="1.6" fill="none"/></svg>',
    desc: 'Setiap teks bahasa Inggris adalah satu kasus. Selesaikan misi detektif: temukan kata dan ungkap maknanya lewat Context Clue Scanner, tandai kalimat bukti, tarik benang merah rujukan, susun garis waktu, pilah fakta dan opini, lalu jatuhkan putusan TRUE/FALSE/NOT GIVEN.',
    formats: ['Kasus READ//MISSION'],
    accepts: validOf('misi'),
    units: (pool) => pool.length, unitLabel: 'kasus',
    min: 1, limitSec: 480 + 30,
    pick: (pool, rng) => shuffle(pool, rng).slice(0, 2),
    bot: { units: 9, sec: 38, per: 140, wrong: 0, timeSec: 480 },
    play(ctx) {
      const cases = ctx.qs.map(q => ({ q, d: parsed(q) })).filter(x => !x.d.problems.length);
      let ci = -1, mi = -1, over = false;
      let C = null;                 // kasus aktif
      let mode = '', onWord = null, onSent = null;
      ctx.stage.innerHTML = `<div class="rm">
        <header class="rm-top"><div class="rm-brand"><b>READ//MISSION</b><span>The Reading Detective</span></div>
          <div class="rm-case"><span class="rm-case-no"></span><strong class="rm-case-t"></strong></div>
          <ol class="rm-steps" aria-label="Misi"></ol></header>
        <div class="rm-body">
          <section class="rm-file" aria-label="Berkas kasus"><div class="rm-file-tab">CASE FILE</div>
            <div class="rm-text" tabindex="0" role="group" aria-label="Teks kasus"></div></section>
          <section class="rm-board" aria-live="polite"></section>
        </div></div>`;
      const $ = (s) => ctx.stage.querySelector(s);
      const textEl = $('.rm-text'), board = $('.rm-board');
      const cursor = rovingCursor(textEl, '.rm-w', (el) => pickEl(el));
      const setMode = (m, word, sent) => {
        mode = m; onWord = word || null; onSent = sent || null;
        textEl.classList.toggle('is-word', m === 'word');
        textEl.classList.toggle('is-sent', m === 'sent');
        cursor.reset();
      };
      function pickEl(el) {
        if (over) return;
        if (mode === 'word' && onWord) onWord(Number(el.dataset.w), el);
        else if (mode === 'sent' && onSent) onSent(Number(el.dataset.s));
      }
      textEl.addEventListener('click', (e) => { const el = e.target.closest('.rm-w'); if (el && textEl.contains(el)) pickEl(el); });
      const W = (i) => textEl.querySelector(`[data-w="${i}"]`);
      const span = (a, b, cls) => { for (let i = a; i <= b; i++) { const el = W(i); if (el) el.classList.add(cls); } };
      const clearMarks = () => {
        textEl.querySelectorAll('.is-target, .is-clue, .is-pron, .is-ref, .is-bad, .is-good, .is-hint').forEach(el => { el.classList.remove('is-target', 'is-clue', 'is-pron', 'is-ref', 'is-bad', 'is-good', 'is-hint'); el.style.removeProperty('--d'); });
        textEl.querySelectorAll('.rm-sent.is-bad, .rm-sent.is-good').forEach(el => el.classList.remove('is-bad', 'is-good'));
        const svg = textEl.querySelector('.rm-string'); if (svg) svg.remove();
        textEl.classList.remove('is-scanning');
      };
      function paintSteps() {
        $('.rm-steps').innerHTML = C.d.missions.map((m, i) => {
          const r = C.res[i];
          const cls = r ? (r.ok ? 'is-ok' : 'is-bad') : (i === mi ? 'is-cur' : '');
          return `<li class="${cls}" title="${esc(MISSIONS[m.type].name)}"><span>${MISSIONS[m.type].letter}</span></li>`;
        }).join('');
        ctx.info(`Kasus ${ci + 1}/${cases.length} • Misi ${Math.min(mi + 1, C.d.missions.length)}/${C.d.missions.length}`);
      }
      function loadCase() {
        ci++; mi = -1;
        if (ci >= cases.length) return finishAll();
        C = { q: cases[ci].q, d: cases[ci].d, res: [], got: 0, max: 0 };
        $('.rm-case-no').textContent = 'CASE #' + String(ci + 1).padStart(2, '0');
        $('.rm-case-t').textContent = C.q.text;
        if (global.QFlags) QFlags.after($('.rm-top'), C.q, { context: 'READ//MISSION', compact: true });
        let html = '', lastP = -1;
        C.d.sentences.forEach((s, si) => {
          if (s.p !== lastP) { html += (lastP >= 0 ? '</p>' : '') + '<p>'; lastP = s.p; }
          html += `<span class="rm-sent" data-sent="${si}">`;
          for (let i = s.from; i <= s.to; i++) html += `<span class="rm-w" id="rmw-${ci}-${i}" data-w="${i}" data-s="${si}">${esc(C.d.tokens[i].t)}</span> `;
          html += '</span>';
        });
        textEl.innerHTML = html + '</p>';
        textEl.scrollTop = 0;
        board.innerHTML = `<div class="rm-brief"><span class="rm-stamp is-blue">NEW CASE</span><h3>${esc(C.q.text)}</h3>
          <p>Baca berkas kasus di samping dengan teliti. Ada <b>${C.d.missions.length} misi</b> yang harus diselesaikan — teks tetap bisa dibaca kapan saja.</p>
          <button type="button" class="btn btn-primary" data-rm="go">Mulai investigasi →</button></div>`;
        setMode('');
        paintSteps();
        board.querySelector('[data-rm="go"]').addEventListener('click', next);
        if (ci > 0) next();
      }
      function next() {
        if (over) return;
        mi++;
        clearMarks();
        if (mi >= C.d.missions.length) return closeCase();
        const m = C.d.missions[mi];
        const def = MISSIONS[m.type];
        C.t0 = performance.now();
        paintSteps();
        board.innerHTML = `<div class="rm-m"><div class="rm-m-head"><span class="rm-m-l">MISSION ${def.letter}</span><strong>${def.icon} ${esc(def.name)}</strong><em>${esc(def.id)}</em></div><div class="rm-m-body"></div><div class="rm-m-fb"></div></div>`;
        const body = board.querySelector('.rm-m-body');
        ({ hidden: mHidden, evidence: mEvidence, intent: mChoice, headline: mChoice, timeline: mTimeline, link: mLink, factop: mFactop, verdict: mVerdict })[m.type](m, body);
      }
      const fbEl = () => board.querySelector('.rm-m-fb');
      const speed = () => Math.round(RM.speed * clamp(1 - (performance.now() - C.t0) / 45000, 0, 1));
      /** Akhiri misi: catat skor & lanjut. */
      function settle(ok, gain, max, note) {
        const bonus = ok ? speed() : 0;
        const total = gain + bonus;
        if (total) ctx.add(total);
        C.got += Math.max(0, total); C.max += max + RM.speed;
        C.res[mi] = { ok, gain: total };
        ctx.flash(ok);
        setMode('');
        fbEl().innerHTML = `<div class="rm-verdict ${ok ? 'is-ok' : 'is-bad'}"><span class="rm-stamp ${ok ? 'is-green' : 'is-red'}">${ok ? 'SOLVED' : 'MISSED'}</span>
          <div>${note || ''}${total ? gainHtml(total) : ''}</div></div>
          <button type="button" class="btn btn-primary btn-sm" data-rm="next">${mi + 1 >= C.d.missions.length ? 'Tutup kasus →' : 'Misi berikutnya →'}</button>`;
        paintSteps();
        const nb = fbEl().querySelector('[data-rm="next"]');
        nb.addEventListener('click', next);
        nb.focus({ preventScroll: true });
      }
      const optionsHtml = (answer, wrong, cls) => {
        const all = shuffle([answer].concat(wrong), ctx.rng);
        return { all, html: `<div class="rm-opts ${cls || ''}">${all.map((o, i) => `<button type="button" class="rm-opt" data-o="${i}"><b>${'ABCD'[i]}</b><span>${esc(o)}</span></button>`).join('')}</div>` };
      };
      function lockOpts(root, all, answer, picked) {
        root.querySelectorAll('.rm-opt').forEach(b => {
          b.disabled = true;
          const v = all[Number(b.dataset.o)];
          if (v === answer) b.classList.add('is-ok');
          else if (Number(b.dataset.o) === picked) b.classList.add('is-bad');
        });
      }

      /* --- A: The Hidden Meaning --- */
      function mHidden(m, body) {
        let misses = 0, scanned = false;
        // Kata target boleh diklik pada kemunculan mana pun di teks.
        const len = m.at[1] - m.at[0];
        const hits = [];
        for (let p = findPhrase(C.d.tokens, m.word); p; p = findPhrase(C.d.tokens, m.word, p[0] + 1)) hits.push(p);
        body.innerHTML = `<p class="rm-ins">Temukan kata <mark class="rm-tw">${esc(m.word)}</mark> di berkas kasus lalu klik kata itu.</p><div class="rm-slot"></div>`;
        setMode('word', (i) => {
          const hit = hits.find(p => i >= p[0] && i <= p[1]);
          if (hit) {
            setMode('');
            textEl.querySelectorAll('.is-hint').forEach(el => el.classList.remove('is-hint'));
            span(hit[0], hit[0] + len, 'is-target');
            ask();
          } else {
            misses++;
            const el = W(i); if (el) { el.classList.add('is-bad'); setTimeout(() => el.classList.remove('is-bad'), 600); }
            ctx.add(-RM.findMiss); beep('bad');
            if (misses >= 2) span(m.at[0], m.at[1], 'is-hint');
          }
        });
        const scan = () => {
          textEl.style.setProperty('--scan-top', textEl.scrollTop + 'px');
          textEl.style.setProperty('--scan-h', Math.max(120, textEl.clientHeight - 60) + 'px');
          textEl.classList.remove('is-scanning'); void textEl.offsetWidth; textEl.classList.add('is-scanning');
          m.clueAt.forEach(([a, b], k) => { for (let i = a; i <= b; i++) { const el = W(i); if (el) { el.style.setProperty('--d', (k * 0.25 + 0.3) + 's'); el.classList.add('is-clue'); } } });
          const first = W(m.clueAt.length ? m.clueAt[0][0] : m.at[0]);
          if (first && first.scrollIntoView) first.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
        };
        function ask() {
          const o = optionsHtml(m.answer, m.wrong);
          body.querySelector('.rm-slot').innerHTML = `<p class="rm-q">In this case file, <b>“${esc(m.word)}”</b> most likely means…</p>${o.html}
            ${m.clueAt.length ? `<button type="button" class="btn btn-ghost btn-sm rm-scan-btn" data-rm="scan">📡 Context Clue Scanner <span class="muted">(−${RM.scan})</span></button>` : ''}`;
          const sb = body.querySelector('[data-rm="scan"]');
          if (sb) sb.addEventListener('click', () => { if (scanned) return; scanned = true; sb.disabled = true; ctx.add(-RM.scan); scan(); });
          body.querySelectorAll('.rm-opt').forEach(b => b.addEventListener('click', () => {
            const picked = Number(b.dataset.o);
            const ok = o.all[picked] === m.answer;
            lockOpts(body, o.all, m.answer, picked);
            if (sb) sb.disabled = true;
            ctx.mark(ok);
            if (!scanned) scan();
            settle(ok, ok ? RM.hidden : 0, RM.hidden, `<b>${esc(m.word)}</b> = ${esc(m.answer)}.${m.clues.length ? ` Petunjuk konteks: ${m.clues.map(c => `“${esc(c)}”`).join(', ')}.` : ''}`);
          }));
        }
      }
      /* --- B: Evidence Hunter --- */
      function mEvidence(m, body) {
        let tries = 0;
        body.innerHTML = `<div class="rm-claim"><span>CLAIM</span>${esc(m.claim)}</div><p class="rm-ins">Klik <b>kalimat</b> di berkas kasus yang membuktikan klaim ini. Kesempatan: 2.</p>`;
        setMode('sent', null, (si) => {
          const el = textEl.querySelector(`[data-sent="${si}"]`);
          if (si === m.sent) {
            el.classList.add('is-good');
            ctx.mark(true);
            settle(true, tries ? RM.evidence2 : RM.evidence, RM.evidence, 'Bukti ditemukan dan ditandai hijau.');
            return;
          }
          tries++;
          el.classList.add('is-bad');
          beep('bad');
          if (tries >= 2) {
            const good = textEl.querySelector(`[data-sent="${m.sent}"]`);
            if (good) { good.classList.add('is-good'); good.scrollIntoView({ block: 'nearest' }); }
            ctx.mark(false);
            settle(false, 0, RM.evidence, 'Kalimat bukti yang benar ditandai hijau.');
          } else fbEl().innerHTML = '<div class="gb-badfb">Kalimat itu tidak membuktikan klaim. Satu kesempatan lagi.</div>';
        });
      }
      /* --- C & D: Motive Check / Headline Desk --- */
      function mChoice(m, body) {
        const head = m.type === 'headline';
        const o = optionsHtml(m.answer, m.wrong, head ? 'is-news' : 'is-suspect');
        body.innerHTML = head
          ? `<p class="rm-ins">Redaksi butuh judul utama. Pilih judul yang paling mewakili <b>gagasan pokok seluruh teks</b>.</p>${o.html}`
          : `<p class="rm-q">${esc(m.q)}</p><p class="rm-ins">Tuduh satu motif yang paling didukung teks.</p>${o.html}`;
        body.querySelectorAll('.rm-opt').forEach(b => b.addEventListener('click', () => {
          const picked = Number(b.dataset.o);
          const ok = o.all[picked] === m.answer;
          lockOpts(body, o.all, m.answer, picked);
          ctx.mark(ok);
          settle(ok, ok ? RM.choice : 0, RM.choice, ok ? '' : `Jawaban kasus: “${esc(m.answer)}”.`);
        }));
      }
      /* --- E: Case Timeline --- */
      function mTimeline(m, body) {
        let order = shuffle(m.items.map((t, i) => i), ctx.rng);
        if (order.every((v, i) => v === i)) order = order.slice().reverse();
        body.innerHTML = `<p class="rm-ins">Seret kartu peristiwa (atau pakai ▲▼) sampai urutannya sesuai teks, lalu kunci garis waktu.</p>
          <ol class="rm-tl">${order.map(k => `<li data-k="${k}"><span class="rm-tl-h" data-drag aria-hidden="true">⋮⋮</span><span class="rm-tl-t">${esc(m.items[k])}</span>
            <span class="rm-tl-mv"><button type="button" class="icon-btn" data-mv="up" aria-label="Naikkan">▲</button><button type="button" class="icon-btn" data-mv="down" aria-label="Turunkan">▼</button></span></li>`).join('')}</ol>
          <button type="button" class="btn btn-primary" data-rm="lock">🔒 Kunci garis waktu</button>`;
        const list = body.querySelector('.rm-tl');
        sortable(list, () => {});
        body.querySelector('[data-rm="lock"]').addEventListener('click', (e) => {
          e.currentTarget.disabled = true;
          const got = [...list.children].map(li => Number(li.dataset.k));
          let right = 0;
          [...list.children].forEach((li, i) => { const ok = got[i] === i; if (ok) right++; li.classList.add(ok ? 'is-ok' : 'is-bad'); li.querySelectorAll('button').forEach(b => { b.disabled = true; }); li.querySelector('[data-drag]').removeAttribute('data-drag'); });
          const ok = right === m.items.length;
          ctx.mark(ok);
          settle(ok, Math.round(RM.timeline * right / m.items.length), RM.timeline, ok ? '' : `Urutan benar: ${m.items.map((t, i) => `${i + 1}. ${esc(t)}`).join(' → ')}`);
        });
      }
      /* --- F: Red String --- */
      function mLink(m, body) {
        let tries = 0;
        span(m.pAt[0], m.pAt[1], 'is-pron');
        const p0 = W(m.pAt[0]);
        if (p0 && p0.scrollIntoView) p0.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
        body.innerHTML = `<p class="rm-ins">Kata <mark class="rm-pw">${esc(m.pron)}</mark> (berbingkai merah di teks) merujuk ke apa? Klik kata yang dirujuk untuk menarik benang merahnya. Kesempatan: 2.</p>`;
        const near = m.refs[m.refs.length - 1];
        const string = (to) => {
          const a = W(m.pAt[0]), b = W(to[0]);
          if (!a || !b) return;
          const host = textEl.getBoundingClientRect();
          const pt = (el) => { const r = el.getBoundingClientRect(); return [r.left - host.left + r.width / 2 + textEl.scrollLeft, r.top - host.top + r.height / 2 + textEl.scrollTop]; };
          const [x1, y1] = pt(a), [x2, y2] = pt(b);
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('class', 'rm-string');
          svg.setAttribute('aria-hidden', 'true');
          svg.setAttribute('width', textEl.scrollWidth); svg.setAttribute('height', textEl.scrollHeight);
          const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 30;
          svg.innerHTML = `<path d="M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}" pathLength="1"/><circle cx="${x1}" cy="${y1}" r="5"/><circle cx="${x2}" cy="${y2}" r="5"/>`;
          textEl.appendChild(svg);
        };
        setMode('word', (i) => {
          const hit = m.refs.find(p => i >= p[0] && i <= p[1]);
          if (hit) {
            span(hit[0], hit[1], 'is-ref');
            string(hit);
            ctx.mark(true);
            settle(true, tries ? RM.link2 : RM.link, RM.link, `“${esc(m.pron)}” → “${esc(m.ref)}”.`);
            return;
          }
          if (i >= m.pAt[0] && i <= m.pAt[1]) return;
          tries++;
          const el = W(i); if (el) { el.classList.add('is-bad'); setTimeout(() => el.classList.remove('is-bad'), 700); }
          beep('bad');
          if (tries >= 2) {
            span(near[0], near[1], 'is-ref');
            string(near);
            ctx.mark(false);
            settle(false, 0, RM.link, `“${esc(m.pron)}” merujuk ke “${esc(m.ref)}”.`);
          } else fbEl().innerHTML = '<div class="gb-badfb">Benang belum tersambung. Satu kesempatan lagi.</div>';
        });
      }
      /* --- G: Fact or Opinion --- */
      function mFactop(m, body) {
        const items = shuffle(m.items.map((x, i) => Object.assign({ i }, x)), ctx.rng);
        body.innerHTML = `<p class="rm-ins">Pilah setiap pernyataan: seret ke kotak <b>FACT</b> atau <b>OPINION</b> (atau ketuk kartu lalu ketuk kotaknya).</p>
          <div class="rm-fo">
            <div class="rm-tray">${items.map(x => `<button type="button" class="rm-chip" data-i="${x.i}" aria-pressed="false">${esc(x.t)}</button>`).join('')}</div>
            <div class="rm-bins"><div class="rm-bin" data-bin="F" role="button" tabindex="0" aria-label="Kotak FACT"><b>FACT</b><small>dapat dibuktikan</small><div class="rm-bin-in"></div></div>
              <div class="rm-bin" data-bin="O" role="button" tabindex="0" aria-label="Kotak OPINION"><b>OPINION</b><small>penilaian/perasaan</small><div class="rm-bin-in"></div></div></div>
          </div><button type="button" class="btn btn-primary" data-rm="check" disabled>⚖️ Periksa</button>`;
        const fo = body.querySelector('.rm-fo'), tray = body.querySelector('.rm-tray'), check = body.querySelector('[data-rm="check"]');
        const placed = () => body.querySelectorAll('.rm-bin .rm-chip').length;
        dropper(fo, (chip, bin) => {
          bin.querySelector('.rm-bin-in').appendChild(chip);
          check.disabled = placed() !== items.length;
        });
        // Kartu di kotak dapat dikembalikan ke baki dengan klik ganda.
        fo.addEventListener('dblclick', (e) => { const c = e.target.closest('.rm-bin .rm-chip'); if (c) { tray.appendChild(c); check.disabled = true; } });
        fo.querySelectorAll('.rm-bin').forEach(b => b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); } }));
        check.addEventListener('click', () => {
          check.disabled = true;
          let right = 0;
          fo.querySelectorAll('.rm-bin').forEach(bin => bin.querySelectorAll('.rm-chip').forEach(c => {
            const it = m.items[Number(c.dataset.i)];
            const ok = it.f === (bin.dataset.bin === 'F');
            if (ok) right++;
            ctx.mark(ok);
            c.disabled = true;
            c.classList.add(ok ? 'is-ok' : 'is-bad');
          }));
          const all = right === m.items.length;
          settle(all, right * RM.factop, m.items.length * RM.factop, `${right}/${m.items.length} pernyataan tepat.`);
        });
      }
      /* --- H: Final Verdict --- */
      function mVerdict(m, body) {
        const L = { T: 'TRUE', F: 'FALSE', NG: 'NOT GIVEN' };
        const pick = {};
        body.innerHTML = `<p class="rm-ins">Jatuhkan putusan untuk setiap pernyataan. <b>NOT GIVEN</b> = teks tidak menyebutkannya sama sekali.</p>
          <div class="rm-vd">${m.items.map((x, k) => `<div class="rm-vd-row" data-k="${k}"><p>${esc(x.t)}</p><div class="rm-vd-b" role="radiogroup" aria-label="Putusan">${Object.keys(L).map(v => `<button type="button" data-v="${v}" role="radio" aria-checked="false">${L[v]}</button>`).join('')}</div></div>`).join('')}</div>
          <button type="button" class="btn btn-primary" data-rm="rule" disabled>🔨 Ketuk palu</button>`;
        const rule = body.querySelector('[data-rm="rule"]');
        body.querySelectorAll('.rm-vd-row').forEach(row => row.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => {
          pick[row.dataset.k] = b.dataset.v;
          row.querySelectorAll('[data-v]').forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); });
          rule.disabled = Object.keys(pick).length !== m.items.length;
        })));
        rule.addEventListener('click', () => {
          rule.disabled = true;
          let right = 0;
          m.items.forEach((x, k) => {
            const ok = pick[k] === x.v;
            if (ok) right++;
            ctx.mark(ok);
            const row = body.querySelector(`.rm-vd-row[data-k="${k}"]`);
            row.classList.add(ok ? 'is-ok' : 'is-bad');
            row.querySelectorAll('[data-v]').forEach(b => { b.disabled = true; if (b.dataset.v === x.v) b.classList.add('is-key'); });
          });
          settle(right === m.items.length, right * RM.verdict, m.items.length * RM.verdict, `${right}/${m.items.length} putusan tepat.`);
        });
      }
      function closeCase() {
        setMode('');
        const ratio = C.max ? C.got / C.max : 0;
        const rank = RANKS.find(r => ratio >= r[0]);
        const solved = C.res.filter(r => r && r.ok).length;
        ctx.seen(C.q, solved === C.d.missions.length);
        const bonus = solved === C.d.missions.length ? 200 : 0;
        if (bonus) { ctx.add(bonus); beep('win'); }
        board.innerHTML = `<div class="rm-close"><span class="rm-stamp is-red is-big">CASE CLOSED</span>
          <div class="rm-rank"><span>${rank[2]}</span><div><small>Peringkat agen</small><strong>${rank[1]}</strong></div></div>
          <p>${solved}/${C.d.missions.length} misi terpecahkan${bonus ? ' — bonus kasus sempurna ' + gainHtml(bonus) : ''}.</p>
          <ul class="rm-close-l">${C.d.missions.map((m, i) => `<li class="${C.res[i] && C.res[i].ok ? 'is-ok' : 'is-bad'}"><b>${MISSIONS[m.type].letter}</b>${esc(MISSIONS[m.type].name)}<em>${fmt((C.res[i] || {}).gain || 0)}</em></li>`).join('')}</ul>
          ${ci + 1 < cases.length && t.left() > 60 ? '<button type="button" class="btn btn-primary" data-rm="case">Kasus berikutnya →</button>' : ''}</div>`;
        const nb = board.querySelector('[data-rm="case"]');
        if (nb) nb.addEventListener('click', loadCase);
        else ctx.after(4200, finishAll);
      }
      function finishAll() {
        if (over) return;
        over = true;
        t.stop();
        setMode('');
        ctx.after(300, () => ctx.finish());
      }
      const t = ctx.timer(480, () => {
        if (over) return;
        setMode('');
        board.insertAdjacentHTML('afterbegin', '<div class="alert alert-warning small">⏱️ Waktu investigasi habis.</div>');
        board.querySelectorAll('button').forEach(b => { b.disabled = true; });
        over = true;
        ctx.after(1800, () => ctx.finish());
      });
      loadCase();
    }
  };

  Games.register(penaMerah);
  Games.register(readMission);

  global.Literasi = {
    KINDS, MISSIONS, SUBJECT_ID, SUBJECT_EN, KOREKSI_MAX, MISI_MAX,
    parseKoreksi, parseMisi, parsed, findPhrase, tokenizeEnglish,
    isValid: (q) => validOf(q && q.gameKind)(q)
  };
})(window);
