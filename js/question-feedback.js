/* =====================================================================
 * js/question-feedback.js — Pusat Soal → Dari Mentee
 * ---------------------------------------------------------------------
 * Laporan soal (antrean ditindaklanjuti) dan soal yang paling banyak
 * ditandai "Kurang paham" (bahan untuk mengulang materi). Data ditulis
 * js/qflags.js.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const STATUS = { open: ['Menunggu', 'badge-warning'], fixed: ['Diperbaiki', 'badge-success'], dismissed: ['Tidak diubah', 'badge-gray'] };
  const view = { show: 'open', mine: false };

  /** Soal di balik rujukan: { q, authorId } bila soal Bank Soal atau Soal Game. */
  function questionOf(ref) {
    const m = /^([bg]):(.+)$/.exec(ref || '');
    if (!m) return null;
    const q = m[1] === 'b' ? DB.getQuestion(m[2]) : (global.Games ? Games.getGameQuestions().find(x => x.id === m[2]) : null);
    return q ? { q, src: m[1], id: m[2], authorId: q.authorId || null } : { q: null, src: m[1], id: m[2], authorId: null };
  }
  const isMine = (user, ref) => { const x = questionOf(ref); return !!(x && x.authorId === user.id); };
  const openReports = (user) => DB.getQuestionReports().filter(r => r.status === 'open' && (user.role === 'admin' || !questionOf(r.ref) || !questionOf(r.ref).authorId || isMine(user, r.ref)));
  /** Jumlah laporan yang menunggu tindakan pengguna ini (untuk lencana menu). */
  const pendingCount = (user) => openReports(user).length;

  function confusedRows() {
    const by = new Map();
    DB.getQuestionFlags().filter(f => f.confused).forEach(f => {
      const row = by.get(f.ref) || { ref: f.ref, users: new Set(), text: f.text, subject: f.subject, context: f.context, at: 0 };
      row.users.add(f.userId);
      row.at = Math.max(row.at, Number(f.at) || 0);
      by.set(f.ref, row);
    });
    return [...by.values()].sort((a, b) => b.users.size - a.users.size || b.at - a.at);
  }

  function preview(ref) {
    const x = questionOf(ref);
    if (!x || !x.q) return '';
    const q = x.q;
    const opts = Array.isArray(q.options) ? q.options : [];
    const html = (h) => (global.RichText ? RichText.render(h || '') : esc(h));
    return `<details class="qfb-prev"><summary>Lihat soal & kunci</summary>
      <div class="rt-content">${html(q.text || q.question)}</div>
      ${opts.length ? `<ol class="qfb-opts" type="A">${opts.map((o, i) => `<li class="${i === q.correctIndex ? 'is-key' : ''}">${html(typeof o === 'string' ? o : (o && o.text) || '')}</li>`).join('')}</ol>` : ''}
      <div class="small"><b>Kunci:</b> ${esc(global.Games ? Games.keyText(q) : DB.qKeyText(q))}</div></details>`;
  }

  function reportCard(r, user) {
    const st = STATUS[r.status] || STATUS.open;
    const who = DB.getUser(r.reporterId);
    const x = questionOf(r.ref);
    const editable = x && x.q && (user.role === 'admin' || x.authorId === user.id);
    return `<li class="qfb-item" data-qfb="${esc(r.id)}">
      <div class="qfb-main">
        <div class="qfb-top"><span class="badge ${st[1]}">${st[0]}</span><strong>${esc(QFlags.REASONS[r.reason] || r.reason)}</strong></div>
        <p class="qfb-text">${esc(r.text || '(teks soal tidak tersedia)')}</p>
        ${r.note ? `<p class="qfb-note">“${esc(r.note)}”</p>` : ''}
        <div class="muted small">${esc(who ? who.name : 'Mentee')} • ${esc(UI.fmtDateTime(r.createdAt))}${r.context ? ' • ' + esc(r.context) : ''}${x && !x.q ? ' • soal sudah dihapus' : ''}${r.handledBy ? ` • ditangani ${esc((DB.getUser(r.handledBy) || {}).name || 'staf')}${r.reply ? ': ' + esc(r.reply) : ''}` : ''}</div>
        ${preview(r.ref)}
      </div>
      <div class="qfb-acts">
        ${r.status === 'open' ? `${editable ? `<button type="button" class="btn btn-sm btn-primary" data-qfb-edit="${esc(r.id)}">Sunting soal</button>` : ''}
          <button type="button" class="btn btn-sm btn-success" data-qfb-done="${esc(r.id)}" data-st="fixed">Sudah diperbaiki</button>
          <button type="button" class="btn btn-sm btn-ghost" data-qfb-done="${esc(r.id)}" data-st="dismissed">Soal sudah benar</button>`
          : `<button type="button" class="btn btn-sm btn-ghost" data-qfb-reopen="${esc(r.id)}">Buka lagi</button>`}
      </div></li>`;
  }

  function render(body, user, opts) {
    const o = opts || {};
    const all = DB.getQuestionReports().filter(r => !view.mine || isMine(user, r.ref)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const list = all.filter(r => (view.show === 'open' ? r.status === 'open' : r.status !== 'open'));
    const confused = confusedRows().filter(c => !view.mine || isMine(user, c.ref)).slice(0, 30);
    body.innerHTML = `
      <div class="qfb-bar">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" class="tab-btn ${view.show === 'open' ? 'active' : ''}" aria-selected="${view.show === 'open'}" data-qfb-show="open">Menunggu (${all.filter(r => r.status === 'open').length})</button>
          <button type="button" role="tab" class="tab-btn ${view.show === 'done' ? 'active' : ''}" aria-selected="${view.show === 'done'}" data-qfb-show="done">Selesai</button></div>
        <label class="qfb-mine"><input type="checkbox" data-qfb-mine ${view.mine ? 'checked' : ''} /> Hanya soal buatan saya</label>
      </div>
      <h3 class="qfb-h">Laporan soal</h3>
      ${list.length ? `<ul class="qfb-list">${list.slice(0, 100).map(r => reportCard(r, user)).join('')}</ul>`
        : `<div class="empty"><div class="empty-icon">✅</div>${view.show === 'open' ? 'Tidak ada laporan yang menunggu.' : 'Belum ada laporan yang selesai.'}</div>`}
      <h3 class="qfb-h">Paling banyak "Kurang paham"</h3>
      ${confused.length ? `<ol class="qfb-conf">${confused.map(c => `<li>
          <b class="qfb-n" title="${c.users.size} mentee">${c.users.size}</b>
          <div><p class="qfb-text">${esc(c.text || '(teks soal tidak tersedia)')}</p>
            <div class="muted small">${esc([c.subject, c.context].filter(Boolean).join(' • '))} • ${esc([...c.users].slice(0, 4).map(id => (DB.getUser(id) || {}).name || 'Mentee').join(', '))}${c.users.size > 4 ? ` dan ${c.users.size - 4} lainnya` : ''}</div>
            ${preview(c.ref)}</div></li>`).join('')}</ol>`
        : '<div class="empty"><div class="empty-icon">💡</div>Belum ada mentee yang menandai kurang paham.</div>'}`;
    const again = () => render(body, user, o);
    body.querySelectorAll('[data-qfb-show]').forEach(b => b.addEventListener('click', () => { view.show = b.dataset.qfbShow; again(); }));
    const mine = body.querySelector('[data-qfb-mine]');
    mine.addEventListener('change', () => { view.mine = mine.checked; again(); });
    const get = (id) => DB.getQuestionReports().find(r => r.id === id);
    const handle = (id, status, reply) => {
      const r = get(id);
      if (!r) return;
      DB.updateQuestionReport(id, { status, reply: reply || '', handledBy: user.id, handledAt: Date.now() });
      if (status !== 'open') DB.addNotification({ userId: r.reporterId, type: 'soal', icon: status === 'fixed' ? '✅' : 'ℹ',
        title: status === 'fixed' ? 'Soal yang kamu laporkan sudah diperbaiki' : 'Laporan soalmu sudah diperiksa',
        body: (status === 'fixed' ? 'Terima kasih. ' : 'Soal dinilai sudah benar. ') + (r.text || '').slice(0, 120), link: 'overview' });
      if (o.onChange) o.onChange();
      again();
    };
    body.querySelectorAll('[data-qfb-done]').forEach(b => b.addEventListener('click', () => handle(b.dataset.qfbDone, b.dataset.st)));
    body.querySelectorAll('[data-qfb-reopen]').forEach(b => b.addEventListener('click', () => handle(b.dataset.qfbReopen, 'open')));
    body.querySelectorAll('[data-qfb-edit]').forEach(b => b.addEventListener('click', () => {
      const r = get(b.dataset.qfbEdit);
      const x = r && questionOf(r.ref);
      if (x && x.q && o.onEdit) o.onEdit(x.src, x.id, again);
    }));
  }

  global.QuestionFeedback = { render, pendingCount };
})(window);
