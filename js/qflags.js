/* =====================================================================
 * js/qflags.js — Ragu-ragu • Kurang paham • Laporkan soal
 * ---------------------------------------------------------------------
 * Tiga tombol di bawah setiap soal (ujian, tugas, latihan, game):
 *   Ragu-ragu    : tandai untuk ditinjau lagi. Di ujian tandanya milik
 *                  percobaan itu (palet soal kuning); di luar ujian soalnya
 *                  muncul di Bank Salah → Ditandai.
 *   Kurang paham : memberi tahu tutor materi mana yang belum dipahami
 *                  (Pusat Soal → Dari Mentee) + masuk Bank Salah.
 *   Laporkan soal: soalnya bermasalah; masuk antrean tutor & admin, pelapor
 *                  diberi tahu saat ditindaklanjuti.
 * Semua klik ditangani di satu tempat, jadi layar cukup memanggil bar().
 * Ref soal sama dengan Bank Salah: b:<id> bank, g:<id> game,
 * h:<course>:<pelajaran>:<id> course, p:<kiriman>:<id> kuis grup,
 * v:<dek>:<id> kartu kosakata (diulang dari halaman deknya, bukan Bank Salah).
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const REASONS = {
    key: 'Kunci jawaban salah', typo: 'Soal/pilihan salah ketik atau membingungkan', media: 'Gambar, rumus, atau audio tidak tampil',
    noanswer: 'Tidak ada jawaban yang benar', other: 'Lainnya'
  };
  const svg = (d) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    unsure: svg('<path d="M5 21V4h11l-2 4 2 4H5"/>'),
    confused: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.8 1c0 1.7-2.3 2-2.3 3.5M12 17h.01"/>'),
    report: svg('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>')
  };
  const meta = new Map();   // ref → { text, subject, context }

  const me = () => (global.Auth ? Auth.getSession() : null);
  const plain = (h) => (global.RichText ? RichText.plain(h, 160) : String(h || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 160);
  const flagOf = (ref) => { const u = me(); return u ? DB.getQuestionFlag(u.id, ref) : null; };
  const reported = (ref) => { const u = me(); return !!u && DB.getQuestionReports().some(r => r.ref === ref && r.reporterId === u.id && r.status === 'open'); };

  /**
   * Bilah tiga tombol. o = { text, subject, context, unsure?: boolean, compact? }.
   * o.unsure (boolean) = tanda ragu dikelola layar pemanggil (ujian).
   */
  function bar(ref, o) {
    const u = me();
    if (!u || u.role !== 'siswa' || !ref) return '';
    const opt = o || {};
    meta.set(ref, { text: plain(opt.text), subject: String(opt.subject || '').slice(0, 120), context: String(opt.context || '').slice(0, 120) });
    const f = flagOf(ref) || {};
    const local = typeof opt.unsure === 'boolean';
    const unsure = local ? opt.unsure : !!f.unsure;
    const sent = reported(ref);
    const btn = (kind, label, on, title) => `<button type="button" class="qf-btn qf-${kind}${on ? ' is-on' : ''}" data-qf-act="${kind}"${kind === 'report' ? '' : ` aria-pressed="${on}"`} title="${esc(title)}">${ICON[kind]}<span>${label}</span></button>`;
    return `<div class="qf${opt.compact ? ' is-compact' : ''}" data-qf="${esc(ref)}"${local ? ' data-qf-local="1"' : ''}>
      <div class="qf-row">
        ${btn('unsure', 'Ragu-ragu', unsure, 'Tandai untuk ditinjau lagi')}
        ${btn('confused', 'Kurang paham', !!f.confused, 'Beri tahu tutor kamu belum paham materi ini')}
        ${btn('report', sent ? 'Sudah dilaporkan' : 'Laporkan soal', sent, 'Soal ini bermasalah')}
      </div>
      <div class="qf-pop" hidden></div>
    </div>`;
  }

  function reportForm(el) {
    const pop = el.querySelector('.qf-pop');
    if (!pop.hidden) { pop.hidden = true; pop.innerHTML = ''; return; }
    const name = 'qfr' + Math.random().toString(36).slice(2, 7);
    pop.hidden = false;
    pop.innerHTML = `<fieldset><legend>Apa yang salah dengan soal ini?</legend>
      ${Object.entries(REASONS).map(([k, l], i) => `<label class="qf-reason"><input type="radio" name="${name}" value="${k}"${i === 0 ? ' checked' : ''} /> <span>${esc(l)}</span></label>`).join('')}
      </fieldset>
      <input type="text" class="qf-note" maxlength="200" placeholder="Keterangan tambahan (opsional)" aria-label="Keterangan tambahan" />
      <div class="qf-pop-acts"><button type="button" class="btn btn-sm btn-primary" data-qf-act="send">Kirim laporan</button>
        <button type="button" class="btn btn-sm btn-ghost" data-qf-act="close">Batal</button></div>`;
    const first = pop.querySelector('input');
    if (first) first.focus({ preventScroll: true });
  }

  function send(el) {
    const u = me();
    const ref = el.dataset.qf;
    const pop = el.querySelector('.qf-pop');
    const m = meta.get(ref) || {};
    if (reported(ref)) { UI.toast('Laporanmu untuk soal ini masih diproses.', 'info'); pop.hidden = true; return; }
    const reason = (pop.querySelector('input[type="radio"]:checked') || {}).value || 'other';
    const note = pop.querySelector('.qf-note').value.replace(/[<>]/g, '').trim();
    if (reason === 'other' && note.length < 5) { UI.toast('Tuliskan masalahnya di kolom keterangan.', 'error'); pop.querySelector('.qf-note').focus(); return; }
    DB.addQuestionReport({ ref, reporterId: u.id, reason, note: note.slice(0, 200), text: m.text || '', subject: m.subject || '', context: m.context || '', status: 'open' });
    notifyStaff(u, ref, reason, m);
    pop.hidden = true;
    pop.innerHTML = '';
    const b = el.querySelector('.qf-report');
    b.classList.add('is-on');
    b.querySelector('span').textContent = 'Sudah dilaporkan';
    UI.toast('Laporan terkirim. Terima kasih, tutor akan memeriksanya.', 'success');
  }

  function notifyStaff(u, ref, reason, m) {
    const ids = new Set(DB.getUsers().filter(x => x.role === 'admin' && x.status !== 'Nonaktif').map(x => x.id));
    const bank = /^b:(.+)$/.exec(ref);
    const q = bank ? DB.getQuestion(bank[1]) : null;
    if (q && q.authorId) ids.add(q.authorId);
    DB.notifyUsers([...ids], { type: 'soal', icon: '⚠', title: `Soal dilaporkan: ${REASONS[reason] || 'Lainnya'}`,
      body: `${u.name}${m.context ? ' • ' + m.context : ''}: ${m.text || ref}`, link: 'pusat-soal' });
  }

  function toggle(el, kind, btn) {
    const u = me();
    const ref = el.dataset.qf;
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-on', on);
    if (kind === 'unsure' && el.dataset.qfLocal) {
      el.dispatchEvent(new CustomEvent('qf:unsure', { bubbles: true, detail: { ref, on } }));
      return;
    }
    const m = meta.get(ref) || {};
    DB.setQuestionFlag(u.id, ref, { [kind]: on, text: m.text || '', subject: m.subject || '', context: m.context || '' });
    el.dispatchEvent(new CustomEvent('qf:change', { bubbles: true, detail: { ref, kind, on } }));
    if (!on) return;
    const where = ref.startsWith('v:') ? 'Ulangi lewat tombol "Kartu ditandai" di halaman dek.' : 'Setelah dijawab, tinjau lagi di Bank Salah.';
    UI.toast(`${kind === 'confused' ? 'Ditandai kurang paham. Tutor dapat melihatnya.' : 'Ditandai ragu-ragu.'} ${where}`, 'info');
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.qf [data-qf-act]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const el = b.closest('.qf');
    const act = b.dataset.qfAct;
    if (act === 'unsure' || act === 'confused') toggle(el, act, b);
    else if (act === 'report') { if (reported(el.dataset.qf)) UI.toast('Laporanmu untuk soal ini masih diproses.', 'info'); else reportForm(el); }
    else if (act === 'send') send(el);
    else if (act === 'close') { const pop = el.querySelector('.qf-pop'); pop.hidden = true; pop.innerHTML = ''; }
  }, true);
  // Mengetik di kolom laporan tidak boleh dibaca sebagai tombol jawaban/kendali game.
  global.addEventListener('keydown', (e) => {
    const t = e.target;
    if (!t || !t.closest || !t.closest('.qf')) return;
    e.stopPropagation();
    if (e.key === 'Enter' && t.classList.contains('qf-note')) { e.preventDefault(); send(t.closest('.qf')); }
    if (e.key === 'Escape') { const pop = t.closest('.qf').querySelector('.qf-pop'); pop.hidden = true; pop.innerHTML = ''; }
  }, true);

  /** Rujukan soal dari objek soal (hasil bank, soal game, atau yang sudah membawa _ref). */
  const refOf = (q) => (q && (q._ref || (q.id ? (DB.getQuestion(q.id) ? 'b:' : 'g:') + q.id : ''))) || '';
  /** Pasang bilah tepat sesudah `host` (menggantikan bilah soal sebelumnya). */
  function after(host, q, o) {
    const next = host.nextElementSibling;
    if (next && next.classList.contains('qf')) next.remove();
    const html = bar(refOf(q), Object.assign({ text: q.text || q.question, subject: q.subject }, o || {}));
    if (html) host.insertAdjacentHTML('afterend', html);
  }

  global.QFlags = { bar, after, refOf, REASONS };
})(window);
