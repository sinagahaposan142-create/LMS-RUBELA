/* =====================================================================
 * js/wrong-bank.js — Bank Salah: soal yang pernah dijawab salah mentee
 * ---------------------------------------------------------------------
 * Dihimpun dari data yang sudah ada (tanpa penyimpanan baru):
 *   • riwayat jawaban Arena, tantangan streak & Game Battle (lms_q_history, ok = 0)
 *   • CBT / tryout yang sudah ditutup (lms_cbt_attempts, dinilai ulang)
 *   • tugas kelas berbentuk soal yang sudah dinilai / lewat tenggat (lms_submissions)
 *   • kuis Grup Belajar yang kuncinya sudah boleh dilihat (lms_group_answers)
 *   • kuis Course Mandiri (lms_hub_progress)
 * Soal tampil sampai batas hari yang diatur admin (Arena admin → Bank Salah),
 * dihitung dari saat terakhir dijawab salah. "Coba lagi" menilai jawaban baru;
 * soal dari Bank Soal/Game yang dijawab benar ditandai sudah diperbaiki.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const rich = (h) => `<span class="rt-content">${RichText.render(h || '')}</span>`;
  const lsLoad = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { return []; } };
  const SRC = {
    arena: { label: 'Arena & tantangan', icon: '🔥' }, game: { label: 'Game Battle', icon: '🎮' }, cbt: { label: 'CBT / Tryout', icon: '🖥️' },
    tugas: { label: 'Tugas kelas', icon: '📝' }, group: { label: 'Kuis grup', icon: '👥' }, hub: { label: 'Course Mandiri', icon: '🎓' }
  };

  function settings() {
    const st = DB.getSettings();
    return { on: st.wrongBankEnabled !== false, days: Math.max(1, Math.min(365, Math.round(Number(st.wrongBankDays) || 14))) };
  }

  /** Semua soal salah milik mentee yang masih dalam masa simpan. */
  function collect(userId, nowTs) {
    const now = nowTs || Date.now();
    const cut = now - settings().days * 86400000;
    const map = new Map();
    const hist = DB.qHistory(userId);
    const items = (hist && hist.items) || {};
    const fixedAt = (ref) => { const v = items[ref]; return v && v[0] === 1 ? (Number(v[2]) || 0) * 1000 : 0; };
    const add = (key, q, src, at, ans, where) => {
      if (!q || !at || at < cut) return;
      if ((q.questionType || '') === 'Esai') return;
      const cur = map.get(key);
      if (cur) {
        if (!cur.srcs.includes(src)) cur.srcs.push(src);
        if (at > cur.at) Object.assign(cur, { at, ans: ans !== undefined ? ans : cur.ans, where: where || cur.where });
        return;
      }
      map.set(key, { key, q, src, srcs: [src], at, ans, where: where || SRC[src].label });
    };
    // 1) Arena, tantangan, latihan, adaptif, Game Battle
    Object.keys(items).forEach(ref => {
      const v = items[ref];
      if (!Array.isArray(v) || v[0] !== 0) return;
      const m = /^([bg]):(.+)$/.exec(ref);
      if (!m) return;
      const q = m[1] === 'b' ? DB.getQuestion(m[2]) : (global.Games ? Games.getGameQuestions().find(x => x.id === m[2]) : null);
      add(ref, q, m[1] === 'b' ? 'arena' : 'game', (Number(v[2]) || 0) * 1000, undefined);
    });
    // 2) CBT & tryout yang jendelanya sudah ditutup
    DB.getCbtAttemptsByStudent(userId).filter(a => a.submittedAt).forEach(a => {
      const cbt = DB.getCbt(a.cbtId);
      if (!cbt || (Number(cbt.endAt) && Number(cbt.endAt) > now)) return;
      Object.keys(a.answers || {}).forEach(qid => {
        const q = DB.getQuestion(qid);
        if (!q) return;
        const g = Exam.gradeQuestion(q, a.answers[qid]);
        if (g.auto && !g.correct) add('b:' + qid, q, 'cbt', Number(a.submittedAt), a.answers[qid], cbt.title);
      });
    });
    // 3) Tugas kelas (soal) yang sudah dinilai atau lewat tenggat
    DB.getSubmissionsByStudent(userId).filter(sb => sb.submittedAt && sb.answers).forEach(sb => {
      const asg = DB.getAssignment(sb.assignmentId);
      if (!asg || asg.mode !== 'soal' || (sb.grade == null && !(Number(asg.dueDate) < now))) return;
      (asg.questionIds || []).forEach(qid => {
        const q = DB.getQuestion(qid);
        if (!q || sb.answers[qid] == null) return;
        const g = Exam.gradeQuestion(q, sb.answers[qid]);
        if (g.auto && !g.correct) add('b:' + qid, q, 'tugas', Number(sb.submittedAt), sb.answers[qid], asg.title);
      });
    });
    // 4) Kuis Grup Belajar (kunci boleh dilihat)
    const posts = new Map(lsLoad('lms_group_posts').map(p => [p.id, p]));
    lsLoad('lms_group_answers').filter(a => a && a.userId === userId && a.submittedAt).forEach(a => {
      const p = posts.get(a.postId);
      const quiz = p && !p.deleted && p.quiz;
      if (!quiz) return;
      const keyOpen = quiz.showKey === 'after-submit' || (Number(quiz.dueAt) && Number(quiz.dueAt) < now);
      if (!keyOpen) return;
      (quiz.questions || []).forEach((q, i) => {
        const id = q.id || String(i);
        const ans = (a.answers || {})[id];
        if (ans == null) return;
        const g = Exam.gradeQuestion(q, ans);
        if (g.auto && !g.correct) add('p:' + p.id + ':' + id, q, 'group', Number(a.submittedAt), ans, p.title || 'Kuis grup');
      });
    });
    // 5) Course Mandiri
    lsLoad('lms_hub_progress').filter(pr => pr && pr.studentId === userId && pr.quiz).forEach(pr => {
      const c = DB.getHubCourse(pr.courseId);
      if (!c) return;
      DB.hubLessons(c).filter(l => l.type === 'quiz').forEach(l => {
        const r = pr.quiz[l.id];
        if (!r || !Array.isArray(r.answers)) return;
        (l.questions || []).forEach((q, i) => {
          if (r.answers[i] == null) return;
          const g = Exam.gradeQuestion(q, r.answers[i]);
          if (g.auto && !g.correct) add('h:' + c.id + ':' + l.id + ':' + (q.id || i), q, 'hub', Number(r.at), r.answers[i], `${c.title} › ${l.title}`);
        });
      });
    });
    return [...map.values()].map(x => {
      const f = /^[bg]:/.test(x.key) ? fixedAt(x.key) : 0;
      return Object.assign(x, { fixed: f > x.at, expiresAt: x.at + settings().days * 86400000 });
    }).sort((a, b) => b.at - a.at);
  }

  function keyText(q) { return global.Games ? Games.keyText(q) : DB.qKeyText(q); }
  function leftText(ms) {
    const d = Math.ceil(ms / 86400000);
    return d <= 1 ? 'hilang hari ini' : `hilang ${d} hari lagi`;
  }

  /* ---------------- halaman mentee ---------------- */
  function render(container, user) {
    const cfg = settings();
    if (!cfg.on) { container.innerHTML = '<div class="empty"><div class="empty-icon">📕</div>Bank Salah sedang dinonaktifkan admin.</div>'; return; }
    const list = collect(user.id);
    const open = list.filter(x => !x.fixed);
    const bySub = {};
    list.forEach(x => { const k = x.q.subject || x.q.subtest || 'Lainnya'; bySub[k] = (bySub[k] || 0) + 1; });
    const weakest = Object.entries(bySub).sort((a, b) => b[1] - a[1])[0];
    container.innerHTML = `
      <section class="card wrb-head">
        <div><h2>Bank Salah</h2><p class="muted">Soal yang pernah kamu jawab salah, lengkap dengan kunci dan pembahasan. Setiap soal tersimpan <strong>${cfg.days} hari</strong> sejak terakhir dijawab salah, lalu hilang otomatis.</p></div>
        <div class="wrb-stats">
          <div><strong>${open.length}</strong><span>perlu dipelajari</span></div>
          <div><strong>${list.length - open.length}</strong><span>sudah diperbaiki</span></div>
          <div><strong>${weakest ? esc((DB.subtestByName(weakest[0]) || {}).short || weakest[0]) : '–'}</strong><span>subtest tersering salah</span></div>
        </div>
        ${open.length ? `<button type="button" class="btn btn-primary" data-wb="drill">🔁 Latih ulang ${Math.min(10, open.length)} soal</button>` : ''}
      </section>
      <div class="card" id="wbList"></div>`;
    const btn = container.querySelector('[data-wb="drill"]');
    if (btn) btn.addEventListener('click', () => drill(container, user, open.slice(0, 10)));
    const box = container.querySelector('#wbList');
    DataSearch.mount({
      container: box, items: list, stateKey: 'wrong-bank-' + user.id, placeholder: 'Cari teks soal…',
      fields: x => [RichText.plain(x.q.text || '', 500), x.where, x.q.subject],
      filters: [
        { key: 'st', label: 'Semua status', get: x => (x.fixed ? 'fixed' : 'open'), options: [{ value: 'open', label: 'Perlu dipelajari' }, { value: 'fixed', label: 'Sudah diperbaiki' }] },
        { key: 'src', label: 'Semua sumber', get: x => x.srcs, options: Object.keys(SRC).map(k => ({ value: k, label: `${SRC[k].icon} ${SRC[k].label}` })) },
        { key: 'sub', label: 'Semua subtest', get: x => x.q.subject || '', options: DB.SUBTESTS.map(s => ({ value: s.name, label: s.short })) }
      ],
      sorts: [{ key: 'new', label: 'Terbaru', cmp: (a, b) => b.at - a.at }, { key: 'exp', label: 'Segera hilang', cmp: (a, b) => a.expiresAt - b.expiresAt }],
      pageSize: 10, empty: 'Belum ada soal yang salah dijawab. Pertahankan! 💪',
      render: (rows) => `<div class="wrb-list">${rows.map(x => cardHtml(x)).join('')}</div>`,
      onPaint: (res) => bindCards(res, user, list, () => render(container, user))
    });
  }

  function cardHtml(x) {
    const q = x.q;
    const st = DB.subtestByName(q.subject || q.subtest);
    const you = x.ans !== undefined && x.ans !== null ? DB.qAnswerText(q, x.ans) : '';
    return `<article class="wrb-card ${x.fixed ? 'is-fixed' : ''}" data-wb-key="${esc(x.key)}">
      <div class="wrb-top">${x.srcs.map(s => `<span class="qh-use">${SRC[s].icon} ${esc(SRC[s].label)}</span>`).join('')}
        ${st ? `<span class="qc-chip sub">${st.icon} ${esc(st.short)}</span>` : ''}<span class="qc-chip type">${esc(q.questionType || 'Pilihan Ganda')}</span>
        ${x.fixed ? '<span class="badge badge-success">✓ Sudah diperbaiki</span>' : ''}<span class="wrb-left">${esc(leftText(x.expiresAt - Date.now()))}</span></div>
      <div class="wrb-q">${rich(q.text)}</div>
      <div class="wrb-where muted small">${esc(x.where)} • salah ${esc(UI.fmtRelative ? UI.fmtRelative(x.at) : UI.fmtDateTime(x.at))}</div>
      ${you ? `<div class="wrb-you"><span>Jawabanmu</span><strong>${esc(you)}</strong></div>` : ''}
      <details class="wrb-reveal"><summary>Lihat kunci & pembahasan</summary>
        <div class="wrb-key"><span>Kunci</span><strong>${esc(keyText(q))}</strong></div>
        ${q.explanation ? `<div class="ar-exp"><strong>Pembahasan:</strong> ${rich(q.explanation)}</div>` : '<p class="muted small">Belum ada pembahasan untuk soal ini.</p>'}</details>
      <div class="wrb-act"><button type="button" class="btn btn-sm ${x.fixed ? 'btn-secondary' : 'btn-primary'}" data-wb-retry>Coba lagi</button></div>
      <div class="wrb-try" hidden></div>
    </article>`;
  }

  /** Jawab ulang satu soal; hasil Bank Soal/Game dicatat ke riwayat (bila program gamifikasi berjalan). */
  function retry(el, x, user, onDone) {
    const host = el.querySelector('.wrb-try');
    host.hidden = false;
    host.innerHTML = '<div class="wrb-ans"></div><div class="wrb-fb" aria-live="polite"></div>';
    const ui = Games.AnswerUI.render(x.q, host.querySelector('.wrb-ans'), (ans) => {
      const ok = !!Exam.gradeQuestion(x.q, ans).correct;
      ui.reveal(ok);
      if (/^[bg]:/.test(x.key) && DB.gamiLive && DB.gamiLive()) { try { DB.qhRecord(user.id, [{ ref: x.key, ok }]); } catch (e) { /* riwayat opsional */ } }
      host.querySelector('.wrb-fb').innerHTML = `<div class="alert ${ok ? 'alert-success' : 'alert-info'}">${ok ? '🎉 Tepat! Soal ini ditandai sudah diperbaiki.' : `Belum tepat. Kunci: <strong>${esc(keyText(x.q))}</strong>`}</div>`;
      if (onDone) onDone(ok);
    }, { rng: Math.random });
  }
  function bindCards(res, user, list, rerender) {
    const map = new Map(list.map(x => [x.key, x]));
    res.querySelectorAll('[data-wb-retry]').forEach(b => b.addEventListener('click', () => {
      const card = b.closest('[data-wb-key]');
      const x = map.get(card.dataset.wbKey);
      if (!x) return;
      b.disabled = true;
      retry(card, x, user, (ok) => { if (ok && /^[bg]:/.test(x.key)) setTimeout(rerender, 1600); });
    }));
  }

  /** Latih ulang beberapa soal berurutan. */
  function drill(container, user, items) {
    let i = 0, right = 0;
    const paint = () => {
      if (i >= items.length) {
        container.innerHTML = `<div class="card wrb-done"><div class="empty-icon">🏁</div><h3>${right}/${items.length} benar</h3>
          <p class="muted">Soal yang benar ditandai sudah diperbaiki. Yang masih salah tetap di Bank Salah untuk dipelajari lagi.</p>
          <button type="button" class="btn btn-primary" data-wb="back">Kembali ke Bank Salah</button></div>`;
        container.querySelector('[data-wb="back"]').addEventListener('click', () => render(container, user));
        return;
      }
      const x = items[i];
      container.innerHTML = `<div class="card wrb-drill"><div class="flex-between"><strong>Latih ulang • soal ${i + 1}/${items.length}</strong>
        <button type="button" class="btn btn-ghost btn-sm" data-wb="back">Selesai</button></div>
        <div class="ar-dots">${items.map((_, k) => `<span class="${k === i ? 'is-cur' : ''}"></span>`).join('')}</div>
        <article class="wrb-card" data-wb-key="${esc(x.key)}"><div class="wrb-q">${rich(x.q.text)}</div><div class="wrb-try"></div></article>
        <div class="flex-gap" style="justify-content:flex-end;"><button type="button" class="btn btn-primary" data-wb="next" hidden>${i + 1 < items.length ? 'Berikutnya →' : 'Lihat hasil'}</button></div></div>`;
      container.querySelector('[data-wb="back"]').addEventListener('click', () => render(container, user));
      const nx = container.querySelector('[data-wb="next"]');
      nx.addEventListener('click', () => { i++; paint(); });
      retry(container.querySelector('.wrb-card'), x, user, (ok) => { if (ok) right++; nx.hidden = false; nx.focus(); });
    };
    paint();
  }

  global.WrongBank = { render, collect, settings, SRC };
})(window);
