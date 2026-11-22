/* =====================================================================
 * js/session-review.js — Hasil & pembahasan akhir sesi (bersama)
 * ---------------------------------------------------------------------
 * Satu tampilan hasil untuk semua sesi soal mentee: Latihan Soal, Mode Adaptif,
 * Reading Text, Tantangan EYD (Arena Belajar) dan ronde Game Battle.
 *   SessionReview.mount(host, items, opts)
 *     items: [{ q, ans, ok }]   ans = bentuk jawaban Exam.gradeQuestion (null = tidak dijawab)
 *     opts:  { title?, note?, open?: 'wrong'|'all' }
 * Ringkasan (benar / salah / tidak dijawab, ketepatan), saring Semua/Salah/Benar,
 * dan per soal: teks soal, jawaban mentee, kunci, serta pembahasan.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const rich = (h) => (global.RichText ? RichText.render(String(h == null ? '' : h)) : esc(h));
  const plain = (h, n) => (global.RichText ? RichText.plain(String(h == null ? '' : h), n || 160) : String(h || '')).trim();
  const L = (i) => String.fromCharCode(65 + i);
  const typeOf = (q) => (q && q.questionType) || 'Pilihan Ganda';

  const answered = (a) => !(a == null || a === '' || (Array.isArray(a) && !a.length));
  /** Jawaban mentee dalam kalimat yang mudah dibaca (pilihan ganda: huruf + isi pilihan). */
  function answerText(q, ans) {
    if (!answered(ans)) return '';
    const t = typeOf(q);
    if (t === 'Pilihan Ganda' && Number.isInteger(Number(ans)) && (q.options || [])[Number(ans)] != null) return `${L(Number(ans))}. ${plain(q.options[Number(ans)], 140)}`;
    if (t === 'Pilihan Lebih dari Satu' && Array.isArray(ans)) return ans.map(i => `${L(i)}. ${plain((q.options || [])[i], 60)}`).join(' • ');
    if (t === 'Menjodohkan' && Array.isArray(ans)) return (q.pairs || []).map((p, i) => `${plain(p.left, 40)} → ${plain(ans[i], 40) || '—'}`).join('; ');
    if (t === 'Urutan' && Array.isArray(ans)) return ans.map(x => plain(x, 40)).join(' → ');
    return global.DB && DB.qAnswerText ? DB.qAnswerText(q, ans) : String(ans);
  }
  const keyText = (q) => (global.Games && Games.keyText ? Games.keyText(q) : (global.DB ? DB.qKeyText(q) : ''));

  function summary(items) {
    const ok = items.filter(x => x.ok).length;
    const skip = items.filter(x => !x.ok && x.ans !== undefined && !answered(x.ans)).length;
    return { total: items.length, ok, wrong: items.length - ok - skip, skip, pct: items.length ? Math.round(ok / items.length * 100) : 0 };
  }

  function itemHtml(x, i) {
    const q = x.q || {};
    const skip = !x.ok && x.ans !== undefined && !answered(x.ans);
    const state = x.ok ? 'ok' : (skip ? 'skip' : 'bad');
    const you = x.ans === undefined ? '' : (answered(x.ans) ? answerText(q, x.ans) : 'Tidak dijawab');
    return `<li class="srv-item is-${state}" data-srv="${state}">
      <div class="srv-h"><span class="srv-n">${i + 1}</span><span class="srv-st">${x.ok ? 'Benar' : (skip ? 'Tidak dijawab' : 'Salah')}</span>
        ${q.subject ? `<span class="srv-sub">${esc((global.DB && DB.subtestByName(q.subject) || {}).short || q.subject)}</span>` : ''}${typeOf(q) !== 'Pilihan Ganda' ? `<span class="srv-sub">${esc(typeOf(q))}</span>` : ''}</div>
      <div class="srv-q rt-content">${rich(q.text)}</div>
      <dl class="srv-ans">
        ${you ? `<div class="srv-you"><dt>Jawabanmu</dt><dd>${esc(you)}</dd></div>` : ''}
        ${x.ok && you ? '' : `<div class="srv-key"><dt>Kunci</dt><dd>${esc(keyText(q)) || '—'}</dd></div>`}
      </dl>
      ${q.explanation ? `<details class="srv-exp" ${x.ok ? '' : 'open'}><summary>Pembahasan</summary><div class="rt-content">${rich(q.explanation)}</div></details>` : ''}
    </li>`;
  }

  /**
   * @param {HTMLElement} host
   * @param {Array<{q, ans, ok}>} items
   * @param {{ title?: string, note?: string, open?: 'wrong'|'all' }} [opts]
   */
  function mount(host, items, opts) {
    const o = opts || {};
    const list = (items || []).filter(x => x && x.q);
    if (!host) return;
    if (!list.length) { host.innerHTML = ''; return; }
    const s = summary(list);
    let filter = o.open === 'wrong' && s.wrong + s.skip ? 'wrong' : 'all';
    const tone = s.pct >= 80 ? 'is-good' : s.pct >= 50 ? 'is-mid' : 'is-low';
    host.innerHTML = `<section class="srv" aria-label="${esc(o.title || 'Hasil & pembahasan')}">
      <header class="srv-top">
        <div class="srv-score ${tone}" role="img" aria-label="Ketepatan ${s.pct}%"><strong>${s.pct}%</strong><span>tepat</span></div>
        <div class="srv-sum"><h3>${esc(o.title || 'Hasil & pembahasan')}</h3>
          <div class="srv-pills"><span class="is-ok">${s.ok} benar</span><span class="is-bad">${s.wrong} salah</span>${s.skip ? `<span class="is-skip">${s.skip} tidak dijawab</span>` : ''}<span>${s.total} soal</span></div>
          ${o.note ? `<p class="muted small">${esc(o.note)}</p>` : ''}</div>
      </header>
      <div class="srv-tabs" role="tablist" aria-label="Saring soal">
        <button type="button" role="tab" data-srv-f="all">Semua <b>${s.total}</b></button>
        <button type="button" role="tab" data-srv-f="wrong" ${s.wrong + s.skip ? '' : 'disabled'}>Perlu dipelajari <b>${s.wrong + s.skip}</b></button>
        <button type="button" role="tab" data-srv-f="ok" ${s.ok ? '' : 'disabled'}>Benar <b>${s.ok}</b></button>
      </div>
      <ol class="srv-list">${list.map(itemHtml).join('')}</ol>
    </section>`;
    const apply = () => {
      host.querySelectorAll('[data-srv-f]').forEach(b => { const on = b.dataset.srvF === filter; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
      host.querySelectorAll('.srv-item').forEach(li => { li.hidden = filter === 'all' ? false : (filter === 'ok' ? li.dataset.srv !== 'ok' : li.dataset.srv === 'ok'); });
    };
    host.querySelectorAll('[data-srv-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.srvF; apply(); }));
    apply();
  }

  /* Pembahasan sesi hari ini disimpan di perangkat (hanya rujukan soal + jawaban, bukan isi soal)
   * agar kartu "sudah dikerjakan hari ini" tetap bisa menampilkan pembahasannya setelah muat ulang. */
  const storeKey = (userId, type) => 'rubela_review:' + userId + ':' + type;
  const refOf = (q) => (q && (q._ref || (q.id ? 'b:' + q.id : ''))) || '';
  function save(userId, type, day, items) {
    try {
      const list = (items || []).map(x => ({ r: refOf(x.q), a: x.ans === undefined ? null : x.ans, ok: !!x.ok })).filter(x => /^[bg]:/.test(x.r)).slice(0, 60);
      localStorage.setItem(storeKey(userId, type), JSON.stringify({ day, list }));
    } catch (e) { /* penyimpanan penuh: pembahasan hanya tampil di sesi ini */ }
  }
  function load(userId, type, day) {
    let rec = null;
    try { rec = JSON.parse(localStorage.getItem(storeKey(userId, type)) || 'null'); } catch (e) { rec = null; }
    if (!rec || rec.day !== day || !Array.isArray(rec.list)) return [];
    const resolve = (r) => {
      const m = /^([bg]):(.+)$/.exec(r);
      if (!m) return null;
      if (m[1] === 'b') return global.DB ? DB.getQuestion(m[2]) : null;
      return global.Games ? Games.getGameQuestions().find(g => g.id === m[2]) || null : null;
    };
    return rec.list.map(x => ({ q: resolve(x.r), ans: x.a, ok: x.ok })).filter(x => x.q);
  }

  /**
   * Lihat kembali soal yang sudah dijawab selama sesi berjalan (Reading Text, EYD).
   * results = [[q, ok, ans]]; o = { total, onResume(), resumeLabel }.
   */
  function showPast(host, results, k, o) {
    const i = Math.min(results.length - 1, Math.max(0, k));
    const [q, ok, ans] = results[i];
    host.innerHTML = `<div class="srv-past">
      <ul class="srv-list">${itemHtml({ q, ok, ans }, i)}</ul>
      ${global.QFlags ? QFlags.bar(QFlags.refOf(q), { text: q.text, subject: q.subject, context: 'Arena Belajar', compact: true }) : ''}
      <div class="srv-past-nav">
        <button type="button" class="btn btn-secondary btn-sm" data-past="prev" ${i ? '' : 'disabled'}>← Sebelumnya</button>
        <span class="muted small">Soal ${i + 1} dari ${o.total} (sudah dijawab)</span>
        <button type="button" class="btn btn-secondary btn-sm" data-past="next" ${i < results.length - 1 ? '' : 'disabled'}>Berikutnya →</button>
      </div>
      <button type="button" class="btn btn-primary btn-sm srv-past-back" data-past="back">${esc(o.resumeLabel)}</button></div>`;
    host.querySelector('[data-past="prev"]').addEventListener('click', () => showPast(host, results, i - 1, o));
    host.querySelector('[data-past="next"]').addEventListener('click', () => showPast(host, results, i + 1, o));
    host.querySelector('[data-past="back"]').addEventListener('click', o.onResume);
  }

  global.SessionReview = { mount, answerText, summary, save, load, showPast };
})(window);
