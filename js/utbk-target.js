/* =====================================================================
 * js/utbk-target.js — Target skor UTBK mentee (tampilan & form bersama)
 * ---------------------------------------------------------------------
 *  UtbkTarget.cardHtml(user, opts)  kartu target vs rata-rata tryout (beranda & profil
 *                                   mentee, Perkembangan orang tua, detail rekap staf)
 *  UtbkTarget.openForm(user, onSaved) form "Target Kampus & Skor" (mentee & admin)
 *  UtbkTarget.fieldsHtml(target) / readFields(root)  isian target di form akun admin
 *  UtbkTarget.bind(root, user, onSaved) tombol [data-ut-edit]
 * Data: user.utbkTarget (DB.cleanUtbkTarget, DB.utbkProgress); server: rules.utbkTargetProblem.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const gapText = (g) => (g == null ? '–' : (g >= 0 ? `+${g}` : String(g)));
  const tone = (g) => (g == null ? 'is-none' : g >= 0 ? 'is-good' : g >= -50 ? 'is-mid' : 'is-low');

  /** Saran target dari jurusan pilihan pertama di Kalkulator UTBK (peluang ±80%). */
  function suggestion(user) {
    if (!global.PTN || !user) return null;
    const plan = PTN.plan(user.id);
    const m = plan && plan.choices && plan.choices[0] ? PTN.major(plan.choices[0]) : null;
    if (!m || (m.minScore == null && m.avgScore == null)) return null;
    const cutoff = m.minScore != null ? Number(m.minScore) : Number(m.avgScore) - 45;
    const spread = m.minScore != null ? 30 : 35;
    const total = Math.max(DB.UTBK_MIN, Math.min(DB.UTBK_MAX, Math.round(cutoff + 0.85 * spread)));
    const subtests = {};
    DB.UTBK_CODES.forEach(c => { if (m.subtests && m.subtests[c] != null) subtests[c] = Math.max(DB.UTBK_MIN, Math.min(DB.UTBK_MAX, Math.round(Number(m.subtests[c])))); });
    return { total, subtests, label: PTN.majorLabel(m) };
  }

  function cardHtml(user, opts) {
    const o = opts || {};
    const pr = DB.utbkProgress(user);
    const head = (sub) => `<div class="card-header">${UI.secHead('🎯', o.title || 'Target Skor UTBK', sub)}${o.editable ? `<button type="button" class="btn btn-sm btn-secondary" data-ut-edit>${pr ? 'Ubah target' : 'Tetapkan target'}</button>` : ''}</div>`;
    if (!pr) {
      return `<div class="card ut-card is-empty">${head(o.editable ? 'tetapkan skor yang ingin kamu capai' : 'belum ditetapkan')}
        <p class="muted small" style="margin:0;">${o.editable ? 'Target membantu tutor, orang tua, dan Mode Adaptif mengarahkan latihan ke subtest yang paling jauh dari targetmu.' : `${esc(user.name)} belum menetapkan target skor UTBK.`}</p></div>`;
    }
    const worst = pr.rows.filter(r => r.gap != null).sort((a, b) => a.gap - b.gap)[0];
    return `<div class="card ut-card">${head(pr.attempts ? `dibanding rata-rata ${pr.attempts} tryout/ujian terakhir` : 'belum ada hasil tryout untuk dibandingkan')}
      <div class="ut-top">
        <div class="ut-big"><span>Target</span><strong>${pr.target}</strong></div>
        <div class="ut-big"><span>Rata-rata tryout</span><strong>${pr.current == null ? '–' : pr.current}</strong></div>
        <div class="ut-big ${tone(pr.gap)}"><span>Selisih</span><strong>${gapText(pr.gap)}</strong></div>
        <div class="ut-bar ${tone(pr.gap)}" role="img" aria-label="Capaian ${pr.pct == null ? 0 : pr.pct}% dari target"><i style="width:${pr.pct == null ? 0 : pr.pct}%"></i></div>
      </div>
      ${o.compact ? (worst && worst.gap < 0 ? `<p class="muted small ut-hint">Paling jauh dari target: <strong>${esc(worst.short)}</strong> (${gapText(worst.gap)}).</p>` : '') : `
      <div class="ut-rows">${pr.rows.map(r => `<div class="ut-row ${tone(r.gap)}">
          <span class="ut-code">${esc(r.short)}</span>
          <span class="ut-track" aria-hidden="true"><i style="width:${r.current == null ? 0 : Math.min(100, Math.round(r.current / r.target * 100))}%"></i></span>
          <span class="ut-val">${r.current == null ? '–' : r.current} / ${r.target}</span><span class="ut-gap">${gapText(r.gap)}</span></div>`).join('')}</div>`}
      <p class="muted small ut-note">Skor tryout LMS memakai skala 200–800 sehingga hanya perkiraan terhadap skor UTBK resmi.</p>
    </div>`;
  }

  function fieldsHtml(target) {
    const t = target || {};
    const sub = t.subtests || {};
    return `<div class="ut-fields">
      <div class="form-group"><label for="utTotal">Target rata-rata skor UTBK</label>
        <input id="utTotal" name="utTotal" type="number" min="${DB.UTBK_MIN}" max="${DB.UTBK_MAX}" step="1" inputmode="numeric" placeholder="mis. 650" value="${t.total != null ? esc(t.total) : ''}" />
        <div class="muted small">${DB.UTBK_MIN}–${DB.UTBK_MAX}. Kosongkan bila belum ada target.</div></div>
      <details class="ut-subs" ${Object.keys(sub).length ? 'open' : ''}><summary>Target per subtest (opsional)</summary>
        <div class="ut-sub-grid">${DB.UTBK_CODES.map(c => { const st = DB.SUBTESTS.find(s => s.code === c) || { short: c, name: c };
          return `<label title="${esc(st.name)}"><span>${esc(st.short)}</span><input type="number" name="ut_${c}" min="${DB.UTBK_MIN}" max="${DB.UTBK_MAX}" step="1" inputmode="numeric" value="${sub[c] != null ? esc(sub[c]) : ''}" placeholder="—" /></label>`; }).join('')}</div>
        <div class="muted small">Subtest yang kosong memakai target rata-rata.</div></details>
    </div>`;
  }
  /** @returns {object|null} target bersih (melempar galat bila di luar rentang) */
  function readFields(root, actorId) {
    const v = (n) => { const el = root.querySelector(`[name="${n}"]`); return el ? el.value.trim() : ''; };
    const subtests = {};
    DB.UTBK_CODES.forEach(c => { subtests[c] = v('ut_' + c); });
    return DB.cleanUtbkTarget({ total: v('utTotal'), subtests }, actorId);
  }

  /** Form gabungan kampus impian + target skor. */
  function openForm(user, onSaved) {
    const me = global.Dashboard && Dashboard.currentUser ? Dashboard.currentUser : user;
    const t = DB.utbkTarget(user);
    const sug = me && me.id === user.id ? suggestion(user) : null;
    UI.modal.open('Target Kampus & Skor UTBK', `
      <form id="utForm" class="form">
        <div class="form-row">
          <div class="form-group"><label for="utUniv">Universitas impian</label>
            <input id="utUniv" name="targetUniv" maxlength="120" value="${esc(user.targetUniv || '')}" placeholder="Ketik nama atau singkatan, mis. UI" /></div>
          <div class="form-group"><label for="utMajor">Jurusan impian</label>
            <input id="utMajor" name="targetMajor" maxlength="120" value="${esc(user.targetMajor || '')}" placeholder="mis. Teknik Informatika" /></div>
        </div>
        ${sug ? `<div class="ut-sug"><div><strong>Saran dari Kalkulator UTBK</strong><span class="muted small">${esc(sug.label)}: rata-rata ±${sug.total} untuk peluang sekitar 80%.</span></div>
          <button type="button" class="btn btn-sm btn-secondary" data-ut-sug>Pakai saran</button></div>` : ''}
        ${fieldsHtml(t)}
        <div class="alert alert-error" data-ut-err hidden></div>
        <div class="flex-gap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" data-close>Batal</button>
          <button type="submit" class="btn btn-primary">Simpan</button>
        </div>
      </form>`);
    const f = document.getElementById('utForm');
    if (global.PtnPicker) PtnPicker.attach(f.querySelector('#utUniv'), { majorInput: f.querySelector('#utMajor') });
    f.querySelector('[data-close]').addEventListener('click', () => UI.modal.close());
    const useSug = f.querySelector('[data-ut-sug]');
    if (useSug) useSug.addEventListener('click', () => {
      f.querySelector('[name="utTotal"]').value = sug.total;
      DB.UTBK_CODES.forEach(c => { if (sug.subtests[c] != null) f.querySelector(`[name="ut_${c}"]`).value = sug.subtests[c]; });
      if (Object.keys(sug.subtests).length) f.querySelector('.ut-subs').open = true;
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = f.querySelector('[data-ut-err]');
      err.hidden = true;
      let target;
      try { target = readFields(f, me && me.id); } catch (e2) { err.textContent = e2.message; err.hidden = false; return; }
      DB.updateUser(user.id, { targetUniv: f.targetUniv.value.trim().slice(0, 120), targetMajor: f.targetMajor.value.trim().slice(0, 120), utbkTarget: target });
      UI.modal.close();
      UI.toast(target ? `Target tersimpan: rata-rata ${target.total}. Semangat! 🎯` : 'Target kampus tersimpan.', 'success');
      if (typeof onSaved === 'function') onSaved();
    });
  }

  function bind(root, user, onSaved) {
    (root || document).querySelectorAll('[data-ut-edit]').forEach(b => b.addEventListener('click', () => openForm(DB.getUser(user.id) || user, onSaved)));
  }

  global.UtbkTarget = { cardHtml, openForm, fieldsHtml, readFields, bind, suggestion };
})(window);
