/* =====================================================================
 * js/ptn-picker.js — pilihan kampus tujuan yang dapat dicari
 * ---------------------------------------------------------------------
 * PtnPicker.attach(input, { majorInput }) mengubah kolom teks "kampus tujuan"
 * menjadi combobox: ketik nama, singkatan, kota, atau provinsi → pilih dari
 * daftar PTN (data bawaan js/ptn-data.js + kampus yang ditambahkan admin di
 * Data PTN). Teks bebas tetap diterima (mis. kampus swasta/luar negeri).
 * Bila admin sudah mengisi jurusan untuk kampus itu, kolom jurusan
 * mendapat saran jurusannya.
 * Aksesibel: role combobox/listbox, panah atas/bawah, Enter, Escape.
 * ===================================================================*/
(function (global) {
  'use strict';
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAX = 8;
  let seq = 0;

  function readRecords(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  /** Kampus dari Data PTN admin + data bawaan (tanpa ganda: nama atau singkatan sama). */
  function options() {
    const recs = readRecords('lms_ptn_campuses').filter(c => c && c.name);
    const seen = new Set();
    const out = [];
    recs.forEach(c => { seen.add(norm(c.name)); if (c.short) seen.add('s:' + norm(c.short)); out.push({ id: c.id, name: c.name, short: c.short || '', city: c.city || '', province: c.province || '', type: c.type || '' }); });
    (global.PTN_CATALOG || []).forEach(c => {
      if (seen.has(norm(c.name)) || (c.short && seen.has('s:' + norm(c.short)))) return;
      out.push({ id: null, name: c.name, short: c.short, city: c.city, province: c.province, type: c.type });
    });
    return out.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }
  function search(list, q) {
    const t = norm(q);
    if (!t) return list.slice(0, MAX);
    const words = t.split(' ');
    const scored = [];
    list.forEach(c => {
      const sh = norm(c.short), nm = norm(c.name);
      const hay = [nm, sh, norm(c.city), norm(c.province)].join(' ');
      if (!words.every(w => hay.includes(w))) return;
      const score = sh === t ? 0 : nm === t ? 1 : sh.startsWith(t) ? 2 : nm.startsWith(t) ? 3 : nm.includes(t) ? 4 : 5;
      scored.push({ c, score });
    });
    return scored.sort((a, b) => a.score - b.score || a.c.name.localeCompare(b.c.name, 'id')).slice(0, MAX).map(x => x.c);
  }
  /** Jurusan yang sudah diisi admin untuk sebuah kampus (berdasarkan nama/singkatan). */
  function majorsFor(campusName) {
    const t = norm(campusName);
    if (!t) return [];
    const camp = readRecords('lms_ptn_campuses').find(c => norm(c.name) === t || (c.short && norm(c.short) === t));
    if (!camp) return [];
    return [...new Set(readRecords('lms_ptn_majors').filter(m => m.campusId === camp.id).map(m => m.name))].sort((a, b) => a.localeCompare(b, 'id')).slice(0, 200);
  }

  function attach(input, opts) {
    if (!input || input.dataset.ptnPick) return null;
    const o = opts || {};
    const id = 'ptnl' + (++seq);
    input.dataset.ptnPick = '1';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', id);
    input.setAttribute('autocomplete', 'off');
    const wrap = document.createElement('div');
    wrap.className = 'ptn-pick';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const list = document.createElement('ul');
    list.className = 'ptn-list';
    list.id = id;
    list.setAttribute('role', 'listbox');
    list.hidden = true;
    wrap.appendChild(list);
    let all = null, shown = [], active = -1;
    const majorList = o.majorInput ? document.createElement('datalist') : null;
    if (majorList) {
      majorList.id = id + 'm';
      o.majorInput.setAttribute('list', majorList.id);
      o.majorInput.parentNode.appendChild(majorList);
    }
    const paintMajors = () => { if (majorList) majorList.innerHTML = majorsFor(input.value).map(n => `<option value="${esc(n)}"></option>`).join(''); };
    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
    function paint() {
      if (!all) all = options();
      shown = search(all, input.value);
      if (!shown.length) { list.innerHTML = '<li class="ptn-empty" role="presentation">Tidak ada di daftar PTN. Nama yang diketik tetap disimpan.</li>'; }
      else list.innerHTML = shown.map((c, i) => `<li role="option" id="${id}_${i}" aria-selected="${i === active}" class="${i === active ? 'is-active' : ''}" data-i="${i}">
          <strong>${esc(c.name)}</strong><span>${esc([c.short, c.city, c.province].filter(Boolean).join(' · '))}${c.type ? ` <em>${esc(c.type)}</em>` : ''}</span></li>`).join('');
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      if (active >= 0) input.setAttribute('aria-activedescendant', `${id}_${active}`); else input.removeAttribute('aria-activedescendant');
    }
    function pick(i) {
      const c = shown[i];
      if (!c) return;
      input.value = c.name;
      close();
      paintMajors();
      input.dispatchEvent(new Event('change', { bubbles: true }));
      if (typeof o.onPick === 'function') o.onPick(c);
    }
    input.addEventListener('focus', () => { active = -1; paint(); });
    input.addEventListener('input', () => { active = -1; paint(); paintMajors(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) { paint(); return; }
        const n = shown.length;
        if (!n) return;
        active = e.key === 'ArrowDown' ? (active + 1) % n : (active <= 0 ? n - 1 : active - 1);
        paint();
        const el = list.querySelector('.is-active');
        if (el) el.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && !list.hidden && active >= 0) { e.preventDefault(); pick(active); }
      else if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); close(); }
    });
    // pointerdown + preventDefault: kolom tidak kehilangan fokus sebelum pilihan terekam.
    list.addEventListener('pointerdown', (e) => { const li = e.target.closest('[data-i]'); if (!li) return; e.preventDefault(); pick(Number(li.dataset.i)); });
    input.addEventListener('blur', () => setTimeout(close, 120));
    paintMajors();
    return { close, refresh: () => { all = null; } };
  }

  global.PtnPicker = { attach, options, search, majorsFor };
})(window);
