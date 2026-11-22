/* ===== LMS Rubela - Responsive Enhancements =====
 * Penyempurnaan responsif yang tidak memerlukan perubahan markup di modul lain.
 *
 *  1. Tabel: menyalin judul kolom <th> ke atribut data-label pada setiap <td>
 *     sehingga CSS dapat mengubah tabel menjadi kartu di layar sempit.
 *  2. Menandai .table-wrap yang isinya melebihi lebar (petunjuk gulir).
 *  3. Menyisipkan jam ke dalam drawer saat topbar terlalu sempit.
 *  4. Menutup drawer otomatis saat layar kembali lebar / orientasi berubah.
 *  5. Memperbaiki tinggi viewport pada browser mobile (--vh) untuk elemen 100vh.
 *
 * Semua bersifat progressive enhancement: bila gagal, tampilan tetap berfungsi.
 */
(function (global) {
  const MOBILE_TABLE_BP = 760;   // selaras dengan responsive.css
  const NARROW_TOPBAR_BP = 560;

  /* =====================================================================
   * 1 & 2. Tabel responsif
   * ===================================================================*/
  /** Salin header kolom ke data-label tiap sel + tandai tabel siap kartu. */
  function labelTables(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('table.table').forEach(table => {
      // Ambil label dari baris header pertama
      const headRow = table.querySelector('thead tr');
      const labels = headRow
        ? [...headRow.children].map(th => (th.textContent || '').trim())
        : [];

      // Tabel "kunci-nilai" (tanpa thead, kolom pertama adalah <th>) tidak diubah
      const isKeyValue = !headRow && table.querySelector('tbody th');
      if (isKeyValue) { table.classList.remove('as-cards'); return; }

      if (labels.length) table.classList.add('as-cards');

      table.querySelectorAll('tbody tr').forEach(tr => {
        let colIndex = 0;
        [...tr.children].forEach(cell => {
          if (cell.tagName !== 'TD') { colIndex += cell.colSpan || 1; return; }
          if (!cell.hasAttribute('data-label')) {
            const raw = labels[colIndex] != null ? labels[colIndex] : '';
            // Kolom aksi tidak perlu label
            const isAction = cell.classList.contains('actions') || /^aksi$/i.test(raw);
            cell.setAttribute('data-label', isAction ? '' : raw);
            if (isAction) cell.classList.add('no-label');
          }
          colIndex += cell.colSpan || 1;
        });
      });
    });
  }

  /** Tandai wrapper yang isinya lebih lebar dari area tampil. */
  function markOverflow(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('.table-wrap').forEach(wrap => {
      const overflowing = wrap.scrollWidth > wrap.clientWidth + 2;
      wrap.classList.toggle('has-overflow', overflowing);
      if (overflowing && !wrap.__edge) {
        // Bayangan tepi kanan ikut bergeser bersama gulir dan hilang di ujung tabel
        // (dulu bayangan tetap di posisi awal dan menutupi isi kolom, mis. lencana "Aktif").
        let raf = 0;
        wrap.__edge = () => {
          raf = 0;
          wrap.style.setProperty('--sl', wrap.scrollLeft + 'px');
          wrap.classList.toggle('is-end', wrap.scrollLeft + wrap.clientWidth >= wrap.scrollWidth - 2);
        };
        wrap.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(wrap.__edge); }, { passive: true });
      }
      if (wrap.__edge) wrap.__edge();
      // Sisipkan petunjuk tekstual sekali saja
      if (overflowing && window.innerWidth > MOBILE_TABLE_BP) {
        if (!wrap.nextElementSibling || !wrap.nextElementSibling.classList.contains('table-scroll-hint')) {
          const hint = document.createElement('div');
          hint.className = 'table-scroll-hint';
          hint.textContent = '← geser tabel untuk melihat kolom lainnya →';
          wrap.insertAdjacentElement('afterend', hint);
        }
      }
    });
  }

  /* =====================================================================
   * 3. Jam di dalam drawer saat topbar sempit
   * ===================================================================*/
  let sideClockTimer = null;
  function syncSideClock() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar || !global.UI || !UI.nowInTz) return;
    const narrow = window.innerWidth <= NARROW_TOPBAR_BP;
    let box = document.getElementById('sideClock');

    if (!narrow) {
      if (box) box.remove();
      if (sideClockTimer) { clearInterval(sideClockTimer); sideClockTimer = null; }
      return;
    }
    if (!box) {
      box = document.createElement('div');
      box.className = 'side-clock';
      box.id = 'sideClock';
      box.innerHTML = '<div class="sc-time" id="scTime">--:--:--</div><div class="sc-date" id="scDate">-</div>';
      const brand = sidebar.querySelector('.brand');
      if (brand) brand.insertAdjacentElement('afterend', box);
      else sidebar.prepend(box);
    }
    const tick = () => {
      const t = document.getElementById('scTime');
      const d = document.getElementById('scDate');
      if (!t || !d) return;
      const now = UI.nowInTz();
      t.textContent = UI.fmtClock(now) + ' ' + UI.getTimezone();
      d.textContent = UI.fmtFullDateTime(now);
    };
    tick();
    if (sideClockTimer) clearInterval(sideClockTimer);
    sideClockTimer = setInterval(tick, 1000);
  }

  /* =====================================================================
   * 4. Drawer: tutup saat kembali ke layar lebar
   * ===================================================================*/
  function closeDrawerIfWide() {
    if (window.innerWidth >= 1024) {
      const sidebar = document.getElementById('sidebar');
      if (sidebar && sidebar.classList.contains('open')) sidebar.classList.remove('open');
      const scrim = document.querySelector('.sidebar-scrim');
      if (scrim) scrim.remove();
    }
  }

  /* =====================================================================
   * 5. Tinggi viewport nyata (--vh) untuk browser mobile
   * ===================================================================*/
  function setVhUnit() {
    document.documentElement.style.setProperty('--vh', (window.innerHeight * 0.01) + 'px');
  }

  /* =====================================================================
   * Orkestrasi
   * ===================================================================*/
  /** Deret tab yang dapat digeser: tab aktif digeser ke area tampil setelah digambar ulang. */
  function revealActiveTabs(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('.tabs, .subtabs').forEach(bar => {
      if (bar.scrollWidth <= bar.clientWidth + 2) return;
      const act = bar.querySelector('.active, [aria-selected="true"]');
      if (!act) return;
      const left = act.getBoundingClientRect().left - bar.getBoundingClientRect().left + bar.scrollLeft;
      if (left < bar.scrollLeft || left + act.offsetWidth > bar.scrollLeft + bar.clientWidth) {
        bar.scrollLeft = Math.max(0, left - (bar.clientWidth - act.offsetWidth) / 2);
      }
    });
  }

  function apply(root) {
    try {
      labelTables(root);
      markOverflow(root);
      revealActiveTabs(root);
      syncSideClock();
    } catch (e) {
      // Penyempurnaan gagal tidak boleh mematikan aplikasi
      console.warn('[Responsive] gagal menerapkan penyempurnaan:', e);
    }
  }

  let resizeRaf = null;
  function onResize() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      setVhUnit();
      kbSchedule();
      markOverflow(document);
      syncSideClock();
      closeDrawerIfWide();
    });
  }

  /* Amati perubahan DOM di area konten agar tabel baru ikut diproses.
   * Dibatasi ke #content + overlay agar ringan. */
  function observe() {
    if (!('MutationObserver' in global)) return;
    const observer = new MutationObserver((mutations) => {
      let touched = false;
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches && (node.matches('table.table, .table-wrap, .tabs, .subtabs') ||
              node.querySelector && node.querySelector('table.table, .tabs, .subtabs'))) {
            touched = true;
            break;
          }
        }
        if (touched) break;
      }
      if (touched) apply(document);
    });
    const content = document.getElementById('content');
    if (content) observer.observe(content, { childList: true, subtree: true });
    observer.observe(document.body, { childList: true });
  }

  /* =====================================================================
   * 6. Keyboard ponsel
   * ---------------------------------------------------------------------
   * Di iOS Safari & Chrome Android (mode bawaan), keyboard hanya mengecilkan
   * visual viewport: dialog/ruang kerja `position: fixed` tetap setinggi layar
   * penuh, jadi bagian bawahnya (tempat mengetik) tertutup keyboard dan tidak
   * dapat digulir ke atas. Area yang benar-benar terlihat dipublikasikan sebagai
   * CSS var (--vvt, --vvh, --kb) + kelas html.kb-open; CSS menempatkan dialog &
   * ruang kerja tepat di area itu. Kursor ketik juga digeser agar selalu terlihat.
   * ===================================================================*/
  const EDITABLE = 'textarea, [contenteditable="true"], [contenteditable=""], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="file"]):not([type="range"]):not([type="color"])';
  let baseH = window.innerHeight, baseW = window.innerWidth, kbRaf = 0;
  const editableFocused = () => { const a = document.activeElement; return !!(a && a !== document.body && a.matches && a.matches(EDITABLE)); };
  function kbUpdate() {
    kbRaf = 0;
    const vv = global.visualViewport;
    const root = document.documentElement;
    if (window.innerWidth !== baseW) { baseW = window.innerWidth; baseH = window.innerHeight; }
    if (!editableFocused()) baseH = window.innerHeight;        // keyboard tertutup: tinggi acuan
    const layoutH = root.clientHeight || window.innerHeight;
    const vh = vv ? vv.height : window.innerHeight;
    const top = vv ? Math.max(0, vv.offsetTop) : 0;
    const kb = Math.max(0, Math.round(layoutH - vh - top));
    // Chrome Android dengan interactive-widget=resizes-content: layout ikut mengecil (kb = 0); tetap dikenali dari tinggi awal.
    const open = editableFocused() && (kb > 120 || window.innerHeight < baseH - 150);
    root.style.setProperty('--vvt', top + 'px');
    root.style.setProperty('--vvh', Math.round(vh) + 'px');
    root.style.setProperty('--kb', kb + 'px');
    root.classList.toggle('kb-open', open);
    if (open) ensureCaretVisible();
  }
  const kbSchedule = () => { if (!kbRaf) kbRaf = requestAnimationFrame(kbUpdate); };

  /** Wadah gulir terdekat (dialog, ruang kerja, atau halaman). */
  function scrollParent(el) {
    for (let n = el && el.parentElement; n && n !== document.body; n = n.parentElement) {
      const st = getComputedStyle(n);
      if (/(auto|scroll)/.test(st.overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  /** Posisi kursor ketik (contenteditable) atau kolom isian. */
  function caretRect(el) {
    if (el.isContentEditable) {
      const sel = global.getSelection && getSelection();
      if (sel && sel.rangeCount && el.contains(sel.anchorNode)) {
        const r = sel.getRangeAt(0).cloneRange();
        r.collapse(false);
        const rects = r.getClientRects();
        const rect = rects.length ? rects[rects.length - 1] : null;
        if (rect && (rect.height || rect.top)) return rect;
      }
    }
    const box = el.getBoundingClientRect();
    if (el.tagName === 'TEXTAREA' && box.height > 120) {
      // Perkiraan baris kursor di textarea tinggi: proporsional terhadap posisi kursor dalam teks.
      const frac = el.value ? (el.selectionEnd || 0) / el.value.length : 0;
      const y = box.top + Math.min(box.height - 24, Math.max(0, (el.scrollHeight * frac) - el.scrollTop));
      return { top: y, bottom: y + 24 };
    }
    return box;
  }
  function ensureCaretVisible() {
    const el = document.activeElement;
    if (!el || !el.matches || !el.matches(EDITABLE)) return;
    const vv = global.visualViewport;
    const viewTop = vv ? vv.offsetTop : 0;
    const viewBottom = viewTop + (vv ? vv.height : window.innerHeight);
    const r = caretRect(el);
    const margin = 24;
    const sp = scrollParent(el);
    const spTop = sp === document.scrollingElement || sp === document.documentElement ? viewTop : Math.max(viewTop, sp.getBoundingClientRect().top);
    if (r.bottom > viewBottom - margin) sp.scrollTop += r.bottom - (viewBottom - margin);
    else if (r.top < spTop + margin) sp.scrollTop -= (spTop + margin) - r.top;
  }

  if (global.visualViewport) {
    global.visualViewport.addEventListener('resize', kbSchedule, { passive: true });
    global.visualViewport.addEventListener('scroll', kbSchedule, { passive: true });
  }
  document.addEventListener('focusin', (e) => {
    if (!e.target.matches || !e.target.matches(EDITABLE)) return;
    kbSchedule();
    // Keyboard muncul dengan animasi ±250 ms: periksa lagi setelahnya.
    setTimeout(kbSchedule, 320);
    setTimeout(kbSchedule, 650);
  });
  document.addEventListener('focusout', () => setTimeout(kbSchedule, 60));
  /** Kolom esai (tugas & CBT) tumbuh mengikuti isi: satu area gulir saja, kursor tidak tersembunyi di kotak kecil. */
  function growEssay(el) {
    if (!el || el.tagName !== 'TEXTAREA' || !el.hasAttribute('data-essay')) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight + 2, Math.max(window.innerHeight * 3, 1200)) + 'px';
  }
  // Mengetik di akhir teks panjang: kursor tetap di atas keyboard.
  document.addEventListener('input', (e) => {
    growEssay(e.target);
    if (document.documentElement.classList.contains('kb-open') && e.target.matches && e.target.matches(EDITABLE)) requestAnimationFrame(ensureCaretVisible);
  });
  document.addEventListener('focusin', (e) => growEssay(e.target));

  setVhUnit();
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onResize, { passive: true });
  document.addEventListener('DOMContentLoaded', () => {
    apply(document);
    observe();
  });

  global.Responsive = { apply, labelTables, markOverflow, revealActiveTabs, syncSideClock };
})(window);
