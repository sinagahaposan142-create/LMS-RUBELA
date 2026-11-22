/* =====================================================================
 * js/reviews.js — Ulasan Sesi (bintang & kritik anonim per pertemuan)
 * ---------------------------------------------------------------------
 * Mentee memberi 1–5 bintang, tag singkat, dan kritik/saran untuk setiap
 * pertemuan yang ia ikuti (paling lambat 7 hari setelah kelas selesai).
 *
 * ANONIM: server tidak pernah mengirim pengirim (`by`) maupun waktu kirim ke
 * tutor & admin (api/_lib/rules.js → presentReview). Ulasan dikirim sendirian
 * lewat aksi `review` agar urutan versinya tidak berdampingan dengan data lain
 * milik pengirim. Di layar staf, pertemuan dengan kurang dari 2 ulasan tidak
 * ditampilkan per sesi; ulasannya digabung tanpa tanggal/kelas supaya
 * pemberinya tidak bisa ditebak dari daftar hadir.
 * ===================================================================*/
(function (global) {
  'use strict';

  const KEY = 'lms_session_reviews';
  const WINDOW_MS = 7 * 86400000;
  const MIN_GROUP = 2;              // ulasan minimal agar satu sesi boleh ditampilkan tersendiri
  const TAGS_GOOD = ['Penjelasan jelas', 'Contoh soal membantu', 'Interaktif', 'Tepat waktu'];
  const TAGS_FIX = ['Tempo terlalu cepat', 'Kurang contoh soal', 'Materi sulit dipahami', 'Gangguan teknis'];
  const STAR_LABEL = ['', 'Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
  const esc = (s) => UI.esc(s);

  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const saveAll = (list) => localStorage.setItem(KEY, JSON.stringify(list));
  function randomId() {
    const b = new Uint8Array(12);
    (global.crypto || global.msCrypto).getRandomValues(b);
    return 'rv_' + Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  }
  const starsText = (n) => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));
  const fmtAvg = (n) => (Math.round(n * 10) / 10).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  /* ============================ mentee ============================ */
  const mineFor = (planId, userId) => load().find(r => r.planId === planId && r.by === userId) || null;
  /** Status ulasan sebuah pertemuan bagi mentee: 'open' | 'done' | 'closed' | null (tidak berhak). */
  function stateFor(plan, user) {
    if (!plan || !user || user.role !== 'siswa' || plan.status === 'cancelled' || !DB.planEnded(plan)) return null;
    if (!DB.isEnrolled(plan.courseId, user.id)) return null;
    const att = DB.getAttendanceRecord(plan.courseId, user.id, plan.date, plan.id);
    if (att && !['hadir', 'terlambat'].includes(att.status)) return null;
    const mine = mineFor(plan.id, user.id);
    const open = Date.now() <= DB.planEndTs(plan) + WINDOW_MS;
    if (mine) return open ? 'done' : 'locked';
    return open ? 'open' : 'closed';
  }
  /** Pertemuan selesai 7 hari terakhir yang belum diulas (terbaru dulu). */
  function pendingFor(user) {
    return DB.getClassPlansForStudent(user.id).filter(p => stateFor(p, user) === 'open')
      .sort((a, b) => DB.planEndTs(b) - DB.planEndTs(a));
  }
  /** Tombol/label ulasan untuk satu baris riwayat kelas mentee. */
  function rowActionHtml(plan, user) {
    const st = stateFor(plan, user);
    if (!st) return '';
    const mine = mineFor(plan.id, user.id);
    if (st === 'open') return `<button type="button" class="btn btn-sm btn-primary" data-review="${esc(plan.id)}">⭐ Beri ulasan</button>`;
    if (st === 'done') return `<button type="button" class="btn btn-sm btn-secondary" data-review="${esc(plan.id)}" title="Ubah ulasan">${esc(starsText(mine.stars))} Ubah</button>`;
    if (st === 'locked') return `<span class="rv-mine" title="Ulasanmu">${esc(starsText(mine.stars))}</span>`;
    return '';
  }
  /** Kartu ajakan di atas jadwal mentee (paling banyak 3 pertemuan). */
  function promptCardHtml(user) {
    const list = pendingFor(user);
    if (!list.length) return '';
    return `<div class="card rv-prompt">
      <div class="rv-prompt-head"><span class="rv-prompt-ic" aria-hidden="true">⭐</span>
        <div><strong>Bagaimana kelasmu?</strong><div class="muted small">${list.length} pertemuan menunggu ulasanmu. Ulasan anonim: tutor & admin tidak melihat namamu.</div></div></div>
      <div class="rv-prompt-list">${list.slice(0, 3).map(p => {
        const c = DB.getCourse(p.courseId);
        return `<button type="button" class="rv-prompt-item" data-review="${esc(p.id)}">
          <span><strong>${esc(c ? DB.courseTitle(c) : 'Kelas')}</strong><span class="muted small">${esc(UI.fmtYMD(p.date))} • ${esc(Jadwal.planTimeLabel(p))} • ${esc(Jadwal.tutorLabel(p))}</span></span>
          <span class="rv-prompt-go">Beri bintang →</span></button>`;
      }).join('')}</div>
    </div>`;
  }
  function bind(root, user, onDone) {
    root.querySelectorAll('[data-review]').forEach(b => b.addEventListener('click', () => openForm(b.dataset.review, user, onDone)));
  }

  function openForm(planId, user, onDone) {
    const plan = DB.getClassPlan(planId);
    const st = stateFor(plan, user);
    if (st !== 'open' && st !== 'done') { UI.toast('Pertemuan ini sudah tidak dapat diulas.', 'info'); return; }
    const course = DB.getCourse(plan.courseId);
    const mine = mineFor(plan.id, user.id);
    const sel = { stars: mine ? mine.stars : 0, tags: new Set(mine ? mine.tags || [] : []) };
    const chip = (t) => `<label class="rv-tag"><input type="checkbox" value="${esc(t)}" ${sel.tags.has(t) ? 'checked' : ''} /><span>${esc(t)}</span></label>`;
    UI.modal.open(mine ? 'Ubah Ulasan Kelas' : 'Ulasan Kelas', `
      <form id="rvForm" class="form rv-form">
        <div class="pf-course"><span><strong>${esc(course ? DB.courseTitle(course) : 'Kelas')}</strong>
          <span class="pf-course-sched">${esc(UI.fmtYMD(plan.date))} • ${esc(Jadwal.planTimeLabel(plan))} • ${esc(Jadwal.tutorLabel(plan))}${plan.topic ? ' • ' + esc(plan.topic) : ''}</span></span></div>
        <fieldset class="rv-stars-fs">
          <legend>Seberapa puas kamu dengan kelas ini?</legend>
          <div class="rv-stars" role="radiogroup" aria-label="Bintang">
            ${[1, 2, 3, 4, 5].map(n => `<label class="rv-star" title="${STAR_LABEL[n]}"><input type="radio" name="stars" value="${n}" ${sel.stars === n ? 'checked' : ''} aria-label="${n} bintang — ${STAR_LABEL[n]}" /><svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.83 5.74 6.33.92-4.58 4.47 1.08 6.31L12 17.27l-5.66 2.97 1.08-6.31L2.84 9.46l6.33-.92z"/></svg></label>`).join('')}
          </div>
          <div class="rv-star-label" id="rvStarLabel" aria-live="polite">${sel.stars ? STAR_LABEL[sel.stars] : 'Pilih 1–5 bintang'}</div>
        </fieldset>
        <div class="form-group"><label>Yang menonjol <span class="muted small">(opsional)</span></label>
          <div class="rv-tags">${TAGS_GOOD.map(chip).join('')}</div>
          <div class="rv-tags">${TAGS_FIX.map(chip).join('')}</div></div>
        <div class="form-group"><label for="rvText">Kritik & saran untuk pertemuan ini <span class="muted small">(opsional)</span></label>
          <textarea id="rvText" rows="4" maxlength="1000" placeholder="mis. contoh soal di akhir sangat membantu, tapi pembahasan nomor 3 terlalu cepat">${esc(mine ? mine.text || '' : '')}</textarea>
          <div class="muted small rv-count" id="rvCount"></div></div>
        <div class="rv-anon">🔒 <span><strong>Anonim.</strong> Tutor dan admin hanya melihat bintang dan isi ulasan, tanpa nama dan waktu kirim.
          Pertemuan dengan kurang dari ${MIN_GROUP} ulasan tidak ditampilkan per tanggal agar kamu tidak dapat ditebak.</span></div>
        <div class="pf-actions"><div class="pf-actions-l">${mine ? '<button type="button" class="btn btn-ghost pf-danger" id="rvDel">Hapus ulasan</button>' : ''}</div>
          <div class="pf-actions-r"><button type="button" class="btn btn-secondary" id="rvBack">Batal</button>
          <button type="submit" class="btn btn-primary">Kirim ulasan</button></div></div>
      </form>`);
    const form = document.getElementById('rvForm');
    const text = form.querySelector('#rvText');
    const count = () => { form.querySelector('#rvCount').textContent = `${text.value.length}/1000`; };
    text.addEventListener('input', count);
    count();
    const starEls = [...form.querySelectorAll('.rv-star')];
    const light = (n) => starEls.forEach((el, i) => el.classList.toggle('is-lit', i < n));
    const chosen = () => Number((form.querySelector('input[name="stars"]:checked') || {}).value) || 0;
    starEls.forEach((el, i) => {
      el.addEventListener('mouseenter', () => light(i + 1));
      el.addEventListener('mouseleave', () => light(chosen()));
    });
    form.querySelectorAll('input[name="stars"]').forEach(r => r.addEventListener('change', () => {
      form.querySelector('#rvStarLabel').textContent = STAR_LABEL[Number(r.value)];
      light(Number(r.value));
    }));
    light(sel.stars);
    form.querySelector('#rvBack').addEventListener('click', () => UI.modal.close());
    const del = form.querySelector('#rvDel');
    if (del) del.addEventListener('click', async () => {
      if (!UI.confirmDialog('Hapus ulasanmu untuk pertemuan ini?')) return;
      try { await remove(mine); UI.modal.close(); UI.toast('Ulasan dihapus.'); if (typeof onDone === 'function') onDone(); }
      catch (err) { UI.toast(err.message || 'Ulasan gagal dihapus.', 'error'); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const picked = form.querySelector('input[name="stars"]:checked');
      if (!picked) { UI.toast('Pilih jumlah bintang terlebih dahulu.', 'error'); return; }
      const rec = {
        id: mine ? mine.id : randomId(), planId: plan.id, courseId: plan.courseId, date: plan.date, by: user.id,
        stars: Number(picked.value), tags: [...form.querySelectorAll('.rv-tag input:checked')].map(x => x.value),
        text: text.value.replace(/[<>]/g, '').trim().slice(0, 1000), tutorIds: DB.planTeacherIds(plan),
        createdAt: mine ? mine.createdAt : Date.now(), updatedAt: Date.now()
      };
      const btn = form.querySelector('[type=submit]');
      UI.setBusy(btn, true);
      try {
        await put(rec);
        UI.modal.close();
        UI.toast('Terima kasih! Ulasanmu terkirim tanpa nama.', 'success');
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        UI.toast(err.message || 'Ulasan gagal dikirim.', 'error');
      } finally { UI.setBusy(btn, false); }
    });
  }

  /** Simpan ulasan. Mode server: dikirim sendirian lewat aksi `review`, lalu disalin ke perangkat. */
  async function put(rec) {
    if (global.Auth && Auth.isServer() && global.Sync) {
      const r = await Sync.api('review', { change: { k: KEY, id: rec.id, op: 'put', v: rec } });
      const rej = (r.rejected || [])[0];
      if (rej) throw new Error(rej.reason || 'Ulasan ditolak server.');
      Sync.applyItems(r.applied);
      return;
    }
    const list = load().filter(x => x.id !== rec.id);
    list.push(rec);
    saveAll(list);
  }
  async function remove(rec) {
    if (global.Auth && Auth.isServer() && global.Sync && rec.by) {
      const r = await Sync.api('review', { change: { k: KEY, id: rec.id, op: 'del' } });
      const rej = (r.rejected || [])[0];
      if (rej) throw new Error(rej.reason || 'Ulasan gagal dihapus.');
      Sync.applyItems((r.applied || []).map(a => Object.assign({}, a, { v: null })));
      return;
    }
    saveAll(load().filter(x => x.id !== rec.id));
  }

  /* ============================ staf (tutor & admin) ============================ */
  /** Ulasan yang boleh dilihat staf, tanpa identitas (mode lokal disaring di sini). */
  function visibleTo(user) {
    const list = load().map(r => ({ id: r.id, planId: r.planId, courseId: r.courseId, date: r.date, stars: Number(r.stars) || 0,
      tags: Array.isArray(r.tags) ? r.tags : [], text: r.text || '', tutorIds: Array.isArray(r.tutorIds) ? r.tutorIds : [] }))
      .filter(r => r.stars >= 1 && r.stars <= 5);
    if (user.role === 'admin') return list;
    if (user.role === 'guru') return list.filter(r => r.tutorIds.includes(user.id));
    return [];
  }
  function summary(list) {
    const n = list.length;
    const dist = [0, 0, 0, 0, 0, 0];
    list.forEach(r => { dist[r.stars]++; });
    const avg = n ? list.reduce((s, r) => s + r.stars, 0) / n : 0;
    const tags = new Map();
    list.forEach(r => r.tags.forEach(t => tags.set(t, (tags.get(t) || 0) + 1)));
    return { n, avg, dist, good: n ? (dist[4] + dist[5]) / n : 0, tags: [...tags.entries()].sort((a, b) => b[1] - a[1]) };
  }
  /** Rangkuman per pertemuan (untuk lencana di kartu Selesai). null bila ulasan < MIN_GROUP. */
  function planBadgeHtml(plan, user) {
    if (!user || !['admin', 'guru'].includes(user.role)) return '';
    const list = visibleTo(user).filter(r => r.planId === plan.id);
    if (list.length < MIN_GROUP) return '';
    const s = summary(list);
    return `<span class="rv-badge" title="${s.n} ulasan anonim mentee">★ ${fmtAvg(s.avg)} <small>(${s.n})</small></span>`;
  }
  const distBar = (s) => `<div class="rv-dist" aria-hidden="true">${[5, 4, 3, 2, 1].map(k => `<span class="rv-d rv-d${k}" style="flex:${s.dist[k] || 0}"></span>`).join('')}</div>`;

  const staffState = {};
  function renderStaff(container, user) {
    const st = staffState[user.id] || (staffState[user.id] = { days: '90', tutor: '', course: '' });
    const all = visibleTo(user);
    const plans = new Map(DB.getClassPlans().map(p => [p.id, p]));
    const courseOf = (r) => { const p = plans.get(r.planId); return (p && p.courseId) || r.courseId; };
    const cutoff = st.days === 'all' ? '' : DB.ymdOf(Date.now() - Number(st.days) * 86400000);
    let list = all.filter(r => !cutoff || String(r.date || '') >= cutoff);
    if (st.tutor) list = list.filter(r => r.tutorIds.includes(st.tutor));
    if (st.course) list = list.filter(r => courseOf(r) === st.course);
    const s = summary(list);
    const tutorIds = [...new Set(all.flatMap(r => r.tutorIds))];
    const courseIds = [...new Set(all.map(courseOf))];
    // Kelompok per pertemuan
    const byPlan = new Map();
    list.forEach(r => { if (!byPlan.has(r.planId)) byPlan.set(r.planId, []); byPlan.get(r.planId).push(r); });
    const groups = [...byPlan.entries()].map(([pid, rs]) => ({ plan: plans.get(pid) || null, list: rs, date: rs[0].date || '' }));
    const shown = groups.filter(g => g.list.length >= MIN_GROUP).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const pooled = groups.filter(g => g.list.length < MIN_GROUP).flatMap(g => g.list).sort((a, b) => a.id.localeCompare(b.id));

    const tutorRows = user.role === 'admin' ? tutorIds.map(id => ({ id, u: DB.getUser(id), s: summary(list.filter(r => r.tutorIds.includes(id))) }))
      .filter(x => x.s.n).sort((a, b) => b.s.avg - a.s.avg || b.s.n - a.s.n) : [];
    const cardOf = (r) => `<li class="rv-item"><span class="rv-item-stars" aria-label="${r.stars} bintang">${esc(starsText(r.stars))}</span>
      ${r.tags.length ? `<span class="rv-item-tags">${r.tags.map(t => `<span class="rv-chip ${TAGS_FIX.includes(t) ? 'is-fix' : ''}">${esc(t)}</span>`).join('')}</span>` : ''}
      ${r.text ? `<p>${esc(r.text)}</p>` : ''}</li>`;

    container.innerHTML = `
      <div class="card">
        <div class="card-header">${UI.secHead('⭐', 'Ulasan Mentee per Pertemuan', 'anonim: tanpa nama dan waktu kirim')}
          <div class="rv-filters">
            <select class="input" id="rvDays" aria-label="Periode">${[['30', '30 hari'], ['90', '90 hari'], ['365', '1 tahun'], ['all', 'Semua']].map(([v, l]) => `<option value="${v}" ${st.days === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            ${user.role === 'admin' && tutorIds.length > 1 ? `<select class="input" id="rvTutor" aria-label="Tutor"><option value="">Semua tutor</option>${tutorIds.map(id => DB.getUser(id)).filter(Boolean)
              .sort((a, b) => a.name.localeCompare(b.name, 'id')).map(u => `<option value="${esc(u.id)}" ${st.tutor === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}
            ${courseIds.length > 1 ? `<select class="input" id="rvCourse" aria-label="Kelas"><option value="">Semua kelas</option>${courseIds.map(id => DB.getCourse(id)).filter(Boolean)
              .map(c => `<option value="${esc(c.id)}" ${st.course === c.id ? 'selected' : ''}>${esc(DB.courseTitle(c))}</option>`).join('')}</select>` : ''}
          </div></div>
        ${!s.n ? `<div class="empty"><div class="empty-icon">⭐</div>${all.length ? 'Tidak ada ulasan pada filter ini.' : 'Belum ada ulasan. Mentee dapat memberi bintang setelah setiap kelas selesai.'}</div>` : `
        <div class="rv-sum">
          <div class="rv-sum-main"><div class="rv-big">${fmtAvg(s.avg)}</div><div class="rv-big-stars" aria-hidden="true">${esc(starsText(s.avg))}</div>
            <div class="muted small">${s.n} ulasan • ${groups.length} pertemuan</div></div>
          <div class="rv-sum-dist">${[5, 4, 3, 2, 1].map(k => `<div class="rv-row"><span>${k}★</span><span class="rv-track"><i style="width:${s.n ? Math.round(s.dist[k] / s.n * 100) : 0}%"></i></span><span class="muted small">${s.dist[k]}</span></div>`).join('')}</div>
          <div class="rv-sum-tags">${s.tags.slice(0, 6).map(([t, n]) => `<span class="rv-chip ${TAGS_FIX.includes(t) ? 'is-fix' : ''}">${esc(t)} <b>${n}</b></span>`).join('') || '<span class="muted small">Belum ada tag.</span>'}</div>
        </div>`}
      </div>
      ${tutorRows.length ? `<div class="card"><div class="card-header">${UI.secHead('🧑‍🏫', 'Per Tutor', 'rata-rata bintang dari pertemuan yang diajar')}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Tutor</th><th>Rata-rata</th><th>Ulasan</th><th>Sebaran</th><th>Puas (4–5★)</th><th>Tag teratas</th></tr></thead>
        <tbody>${tutorRows.map(x => `<tr><td><strong>${esc(x.u ? x.u.name : 'Tutor dihapus')}</strong></td><td>★ ${fmtAvg(x.s.avg)}</td><td>${x.s.n}</td><td>${distBar(x.s)}</td>
          <td>${Math.round(x.s.good * 100)}%</td><td class="small">${x.s.tags.slice(0, 2).map(([t]) => esc(t)).join(', ') || '-'}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
      ${shown.length ? `<div class="card"><div class="card-header">${UI.secHead('🗓️', `Per Pertemuan (${shown.length})`, `hanya pertemuan dengan minimal ${MIN_GROUP} ulasan`)}</div>
        <div class="rv-groups">${shown.map(g => {
          const c = DB.getCourse(g.plan ? g.plan.courseId : g.list[0].courseId);
          const gs = summary(g.list);
          return `<details class="rv-group"><summary><span class="rv-g-title"><strong>${esc(c ? DB.courseTitle(c) : 'Kelas')}</strong>
            <span class="muted small">${esc(UI.fmtYMD(g.date))}${g.plan ? ' • ' + esc(Jadwal.planTimeLabel(g.plan)) + ' • ' + esc(Jadwal.tutorLabel(g.plan)) : ''}${g.plan && g.plan.topic ? ' • ' + esc(g.plan.topic) : ''}</span></span>
            <span class="rv-badge">★ ${fmtAvg(gs.avg)} <small>(${gs.n})</small></span></summary>
            <ul class="rv-list">${g.list.slice().sort((a, b) => a.id.localeCompare(b.id)).map(cardOf).join('')}</ul></details>`;
        }).join('')}</div></div>` : ''}
      ${pooled.length ? `<div class="card"><div class="card-header">${UI.secHead('🔒', `Ulasan Digabung (${pooled.length})`, `dari pertemuan dengan kurang dari ${MIN_GROUP} ulasan — tanggal & kelas disembunyikan agar pemberinya tidak dapat ditebak`)}</div>
        ${user.role === 'admin'
          ? [...new Set(pooled.flatMap(r => r.tutorIds))].map(tid => {
            const rs = pooled.filter(r => r.tutorIds.includes(tid));
            const u = DB.getUser(tid);
            return `<div class="rv-pool"><div class="rv-pool-head"><strong>${esc(u ? u.name : 'Tutor dihapus')}</strong> <span class="muted small">${rs.length} ulasan • ★ ${fmtAvg(summary(rs).avg)}</span></div>
              <ul class="rv-list">${rs.map(cardOf).join('')}</ul></div>`;
          }).join('')
          : `<ul class="rv-list">${pooled.map(cardOf).join('')}</ul>`}</div>` : ''}`;
    const on = (id, key) => { const el = container.querySelector(id); if (el) el.addEventListener('change', () => { st[key] = el.value; renderStaff(container, user); }); };
    on('#rvDays', 'days'); on('#rvTutor', 'tutor'); on('#rvCourse', 'course');
    if (global.Responsive) Responsive.apply(container);
  }

  global.SessionReviews = { stateFor, pendingFor, rowActionHtml, promptCardHtml, bind, openForm, renderStaff, planBadgeHtml, visibleTo, summary, TAGS: TAGS_GOOD.concat(TAGS_FIX), MIN_GROUP };
})(window);
