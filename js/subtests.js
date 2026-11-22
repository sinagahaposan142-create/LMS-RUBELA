/* =====================================================================
 * js/subtests.js — Kelola Subtest (Bank Soal)
 * ---------------------------------------------------------------------
 * Admin menambah subtest di luar 7 subtest bawaan UTBK. Subtest dapat berdiri
 * sendiri atau menjadi VARIAN dari subtest bawaan, mis. Literasi Bahasa
 * Indonesia dipecah menjadi "LBI Saintek" dan "LBI Soshum". Di CBT Tryout,
 * varian satu keluarga dapat dijadikan pilihan: mentee memilih salah satu.
 * Data: lms_subtests (tersinkron, hanya admin yang menulis; lihat DB.saveSubtest).
 * Tutor dapat membuka daftar ini sebagai bacaan.
 * ===================================================================*/
(function (global) {
  'use strict';
  const esc = (s) => UI.esc(s);
  const ICONS = ['📘', '🧪', '🔬', '🌏', '⚖️', '🧭', '📰', '🗣️', '🧮', '🏛️', '💡', '🎯'];
  const GROUPS = ['TPS', 'Literasi', 'Penalaran', 'Lainnya'];
  const LBI_PRESET = [
    { code: 'LBISA', name: 'Literasi Bahasa Indonesia Saintek', short: 'LBI Saintek', icon: '🔬' },
    { code: 'LBISO', name: 'Literasi Bahasa Indonesia Soshum', short: 'LBI Soshum', icon: '🏛️' }
  ];

  const usageText = (u) => {
    const parts = [[u.questions, 'soal'], [u.topics, 'materi'], [u.courses, 'kelas'], [u.cbts, 'ujian/tryout'], [u.tutors, 'tutor'], [u.passages, 'teks bacaan'], [u.games, 'soal game'], [u.plans, 'rencana materi']]
      .filter(x => x[0]).map(x => `${x[0]} ${x[1]}`);
    return parts.length ? parts.join(' · ') : 'belum dipakai';
  };

  /**
   * Buka pengelola. onDone() dipanggil setelah ada perubahan (untuk menggambar ulang Bank Soal).
   */
  function openManager(user, onDone) {
    const admin = user && user.role === 'admin';
    let view = { mode: 'list', editId: null };
    let changed = false;
    Editor.openSubDialog('Kelola Subtest', '<div class="sbm" data-sbm></div>', (back, close) => {
      back.querySelector('.qe-dialog').classList.add('sbm-dialog');
      const host = back.querySelector('[data-sbm]');
      let notified = false;
      const done = () => { if (notified) return; notified = true; if (changed && typeof onDone === 'function') onDone(); };
      const paint = () => (view.mode === 'form' ? paintForm() : paintList());

      function paintList() {
        const recs = DB.getSubtestRecords();
        const qs = DB.getQuestions();
        const nQ = (name) => qs.filter(q => q.subject === name).length;
        const variantsOf = (code) => recs.filter(r => r.variantOf === code);
        const lbiVariants = variantsOf('LBIND');
        const row = (st, rec) => {
          const isCustom = !!rec;
          const off = rec && rec.active === false;
          const used = isCustom ? DB.subtestUsage(rec.name) : null;
          return `<li class="sbm-row ${rec && rec.variantOf ? 'is-variant' : ''} ${off ? 'is-off' : ''}">
            <span class="sbm-ic" aria-hidden="true">${esc(st.icon || '📘')}</span>
            <div class="sbm-main">
              <div class="sbm-name"><strong>${esc(st.short)}</strong> <span class="sbm-code">${esc(st.code)}</span>
                ${rec && rec.variantOf ? `<span class="sbm-tag">varian ${esc((DB.BASE_SUBTESTS.find(b => b.code === rec.variantOf) || {}).short || rec.variantOf)}</span>` : ''}
                ${!isCustom ? '<span class="sbm-tag is-base">bawaan</span>' : ''}${off ? '<span class="sbm-tag is-off">diarsipkan</span>' : ''}</div>
              <div class="sbm-sub">${esc(st.name)} · ${esc(st.group || '-')} · ${Number(st.defaultMinutes) || 30} menit · ${nQ(st.name)} soal${used ? ' · ' + esc(usageText(used)) : ''}</div>
            </div>
            ${admin && isCustom ? `<div class="sbm-acts">
              <button type="button" class="btn btn-sm btn-secondary" data-sbm-edit="${esc(rec.id)}">Ubah</button>
              <button type="button" class="btn btn-sm btn-ghost" data-sbm-toggle="${esc(rec.id)}">${off ? 'Aktifkan' : 'Arsipkan'}</button>
              ${used && !used.total ? `<button type="button" class="btn btn-sm btn-ghost pf-danger" data-sbm-del="${esc(rec.id)}">Hapus</button>` : ''}
            </div>` : ''}
          </li>`;
        };
        const recOf = (r) => Object.assign({}, r, { short: r.short || r.code });
        const standalone = recs.filter(r => !r.variantOf);
        host.innerHTML = `
          <p class="sbm-intro">Subtest bawaan UTBK tidak dapat diubah. Tambahkan subtest baru, atau buat <strong>varian</strong> dari subtest bawaan,
            mis. Literasi Bahasa Indonesia untuk Saintek dan Soshum. Di CBT Tryout, mentee dapat diminta memilih salah satu varian.</p>
          ${admin && !lbiVariants.length ? `<div class="sbm-preset">
            <div><strong>Pecah Literasi Bahasa Indonesia</strong><span>Buat varian LBI Saintek dan LBI Soshum sekaligus (durasi 42 menit, kelompok Literasi).</span></div>
            <button type="button" class="btn btn-sm btn-primary" data-sbm-preset>Buat 2 varian</button></div>` : ''}
          <ul class="sbm-list" aria-label="Daftar subtest">
            ${DB.BASE_SUBTESTS.map(b => row(b, null) + variantsOf(b.code).map(r => row(recOf(r), r)).join('')).join('')}
            ${standalone.map(r => row(recOf(r), r)).join('')}
          </ul>
          <div class="sbm-foot">
            ${admin ? '<button type="button" class="btn btn-primary" data-sbm-new>+ Subtest baru</button>' : '<span class="muted small">Hanya admin yang dapat menambah atau mengubah subtest.</span>'}
          </div>`;
        const nb = host.querySelector('[data-sbm-new]');
        if (nb) nb.addEventListener('click', () => { view = { mode: 'form', editId: null }; paint(); });
        const pb = host.querySelector('[data-sbm-preset]');
        if (pb) pb.addEventListener('click', () => {
          try {
            LBI_PRESET.forEach(p => DB.saveSubtest(Object.assign({ variantOf: 'LBIND', group: 'Literasi', defaultMinutes: 42 }, p), user));
            changed = true;
            UI.toast('Varian LBI Saintek & LBI Soshum dibuat. Tambahkan soalnya di Bank Soal.', 'success');
          } catch (e) { UI.toast(e.message, 'error'); }
          paint();
        });
        host.querySelectorAll('[data-sbm-edit]').forEach(b => b.addEventListener('click', () => { view = { mode: 'form', editId: b.dataset.sbmEdit }; paint(); }));
        host.querySelectorAll('[data-sbm-toggle]').forEach(b => b.addEventListener('click', () => {
          const rec = recs.find(r => r.id === b.dataset.sbmToggle);
          if (!rec) return;
          if (rec.active !== false && !UI.confirmDialog(`Arsipkan "${rec.name}"? Soal & hasil lama tetap tersimpan, tetapi subtest ini tidak muncul di pilihan baru.`)) return;
          try { DB.saveSubtest(Object.assign({}, rec, { active: rec.active === false }), user); changed = true; } catch (e) { UI.toast(e.message, 'error'); }
          paint();
        }));
        host.querySelectorAll('[data-sbm-del]').forEach(b => b.addEventListener('click', () => {
          const rec = recs.find(r => r.id === b.dataset.sbmDel);
          if (!rec || !UI.confirmDialog(`Hapus subtest "${rec.name}"?`)) return;
          try { DB.deleteSubtest(rec.id, user); changed = true; UI.toast('Subtest dihapus.'); } catch (e) { UI.toast(e.message, 'error'); }
          paint();
        }));
      }

      function paintForm() {
        const rec = view.editId ? DB.getSubtestRecords().find(r => r.id === view.editId) : null;
        const used = rec ? DB.subtestUsage(rec.name).total > 0 : false;
        const v = rec || { name: '', code: '', short: '', icon: '📘', group: 'Lainnya', defaultMinutes: 30, variantOf: '' };
        host.innerHTML = `
          <form class="sbm-form" data-sbm-form novalidate>
            <button type="button" class="btn btn-sm btn-ghost sbm-back" data-sbm-back>← Daftar subtest</button>
            <fieldset class="sbm-kind">
              <legend>Jenis</legend>
              <label class="sbm-opt"><input type="radio" name="kind" value="" ${!v.variantOf ? 'checked' : ''} ${used ? 'disabled' : ''} />
                <span><strong>Subtest mandiri</strong><small>Kategori baru di Bank Soal, CBT, dan tryout.</small></span></label>
              <label class="sbm-opt"><input type="radio" name="kind" value="variant" ${v.variantOf ? 'checked' : ''} ${used ? 'disabled' : ''} />
                <span><strong>Varian subtest bawaan</strong><small>Mis. LBI Saintek dari Literasi Bahasa Indonesia. Di tryout, mentee memilih salah satu varian.</small></span></label>
            </fieldset>
            <div class="form-group" data-sbm-parent ${v.variantOf ? '' : 'hidden'}><label for="sbmParent">Varian dari</label>
              <select id="sbmParent" name="variantOf" ${used ? 'disabled' : ''}>${DB.BASE_SUBTESTS.map(b => `<option value="${esc(b.code)}" ${(v.variantOf || 'LBIND') === b.code ? 'selected' : ''}>${b.icon} ${esc(b.name)}</option>`).join('')}</select></div>
            <div class="form-group"><label for="sbmName">Nama lengkap</label>
              <input id="sbmName" name="name" maxlength="120" required value="${esc(v.name)}" placeholder="mis. Literasi Bahasa Indonesia Saintek" ${used ? 'readonly' : ''} />
              ${used ? '<p class="muted small">Nama & kode dikunci karena sudah dipakai soal, materi, atau kelas.</p>' : ''}</div>
            <div class="form-row">
              <div class="form-group"><label for="sbmShort">Singkatan</label><input id="sbmShort" name="short" maxlength="24" required value="${esc(v.short)}" placeholder="LBI Saintek" /></div>
              <div class="form-group"><label for="sbmCode">Kode</label><input id="sbmCode" name="code" maxlength="10" required value="${esc(v.code)}" placeholder="LBISA" autocapitalize="characters" spellcheck="false" ${used ? 'readonly' : ''} /></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label for="sbmGroup">Kelompok</label><input id="sbmGroup" name="group" maxlength="30" list="sbmGroups" value="${esc(v.group)}" />
                <datalist id="sbmGroups">${GROUPS.map(g => `<option value="${g}"></option>`).join('')}</datalist></div>
              <div class="form-group"><label for="sbmMin">Durasi bawaan (menit)</label><input id="sbmMin" name="defaultMinutes" type="number" min="1" max="240" value="${esc(v.defaultMinutes)}" /></div>
            </div>
            <fieldset class="form-group sbm-icons"><legend>Ikon</legend>
              ${ICONS.map(ic => `<label class="sbm-icon"><input type="radio" name="icon" value="${ic}" ${v.icon === ic ? 'checked' : ''} /><span>${ic}</span></label>`).join('')}
              ${ICONS.includes(v.icon) ? '' : `<label class="sbm-icon"><input type="radio" name="icon" value="${esc(v.icon)}" checked /><span>${esc(v.icon)}</span></label>`}
            </fieldset>
            <div class="sbm-err" role="alert" data-sbm-err hidden></div>
            <div class="sbm-foot"><button type="button" class="btn btn-secondary" data-sbm-back>Batal</button>
              <button type="submit" class="btn btn-primary">${rec ? 'Simpan perubahan' : 'Tambah subtest'}</button></div>
          </form>`;
        const form = host.querySelector('[data-sbm-form]');
        const err = form.querySelector('[data-sbm-err]');
        form.querySelectorAll('[data-sbm-back]').forEach(b => b.addEventListener('click', () => { view = { mode: 'list' }; paint(); }));
        form.querySelectorAll('[name="kind"]').forEach(r => r.addEventListener('change', () => {
          const isVar = form.querySelector('[name="kind"]:checked').value === 'variant';
          form.querySelector('[data-sbm-parent]').hidden = !isVar;
          if (isVar) {
            const b = DB.BASE_SUBTESTS.find(x => x.code === form.querySelector('#sbmParent').value);
            if (b && (!form.querySelector('#sbmGroup').value || form.querySelector('#sbmGroup').value === 'Lainnya')) form.querySelector('#sbmGroup').value = b.group;
          }
        }));
        // Kode & singkatan disarankan dari nama selama belum diisi sendiri.
        let codeTouched = !!v.code, shortTouched = !!v.short;
        form.querySelector('#sbmCode').addEventListener('input', (e) => { codeTouched = true; e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
        form.querySelector('#sbmShort').addEventListener('input', () => { shortTouched = true; });
        form.querySelector('#sbmName').addEventListener('input', (e) => {
          const words = e.target.value.trim().split(/\s+/).filter(Boolean);
          if (!codeTouched) form.querySelector('#sbmCode').value = words.map(w => w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
          if (!shortTouched) form.querySelector('#sbmShort').value = e.target.value.trim().slice(0, 24);
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const isVar = (form.querySelector('[name="kind"]:checked') || {}).value === 'variant';
          try {
            const saved = DB.saveSubtest({
              id: rec ? rec.id : undefined, active: rec ? rec.active !== false : true,
              name: rec && used ? rec.name : fd.get('name'), code: rec && used ? rec.code : fd.get('code'),
              short: fd.get('short'), group: fd.get('group'), defaultMinutes: fd.get('defaultMinutes'), icon: fd.get('icon') || '📘',
              variantOf: rec && used ? rec.variantOf : (isVar ? form.querySelector('#sbmParent').value : null)
            }, user);
            changed = true;
            UI.toast(`Subtest "${saved.short}" disimpan.`, 'success');
            view = { mode: 'list' };
            paint();
          } catch (ex) { err.textContent = ex.message; err.hidden = false; }
        });
        setTimeout(() => { const f = form.querySelector(used ? '#sbmShort' : '#sbmName'); if (f) f.focus(); }, 30);
      }
      paint();
      if (global.Tour) Tour.feature('subtests', 350);
      // Tutup lewat tombol, Esc, atau klik di luar: beri tahu pemanggil sekali bila ada perubahan.
      const obs = new MutationObserver(() => { if (!back.isConnected) { obs.disconnect(); done(); } });
      obs.observe(document.body, { childList: true });
      return close;
    });
  }

  global.SubtestAdmin = { openManager, LBI_PRESET };
})(window);
