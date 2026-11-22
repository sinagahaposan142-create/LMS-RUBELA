/* =====================================================================
 * js/game-powers.js — Fitur seru di layar Main Bareng
 * ---------------------------------------------------------------------
 * HP mentee: tombol "Seru" di bilah atas → daftar jurus, pilih teman,
 * efek yang diterima (guncang, kabut, beku, semangat). Layar tuan rumah:
 * umpan kejadian. Syarat & katalog: js/fun-powers.js (ditegakkan server).
 * ===================================================================*/
(function (global) {
  'use strict';
  const FP = global.FunPowers;
  const esc = (s) => UI.esc(s);
  const config = () => FP.config(DB.getSettings().funPowers);
  const clock = () => (global.Sync && Sync.serverNow && Sync.isServer && Sync.isServer() ? Sync.serverNow() : Date.now());
  const nameOf = (id) => { const u = DB.getUser(id); return u ? u.name.split(' ')[0] : 'Teman'; };
  const reduced = () => !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const HIT_TEXT = { shake: 'mengguncang layarmu', fog: 'mengirim kabut ke soalmu', freeze: 'membekukan tombolmu', cheer: 'mengirim semangat' };

  /**
   * Pasang fitur seru ke sesi pemain. h = { s, room(), me(), players(), save(rec) }.
   * s = sesi game-room (s.el, s.every, s.onDispose).
   */
  function player(h) {
    const s = h.s;
    const startedAt = clock();
    const seen = new Set();
    const usedShields = new Set();
    let lastHit = 0, sheet = null, target = null, frozenTimer = null;

    const shell = () => s.el.querySelector('.mbk-phone');
    const abilities = () => FP.roomAbilities(config(), h.room());

    function banner(text, tone) {
      const host = shell();
      if (!host) return;
      const b = document.createElement('div');
      b.className = 'pw-banner' + (tone ? ' is-' + tone : '');
      b.setAttribute('role', 'status');
      b.textContent = text;
      host.appendChild(b);
      setTimeout(() => b.remove(), 2600);
    }

    function apply(kind, from) {
      const host = shell();
      if (!host) return;
      if (kind === 'cheer') { banner(`👏 ${nameOf(from)} ${HIT_TEXT.cheer}!`, 'good'); return; }
      const cfg = config();
      const me = h.me();
      const now = clock();
      const shield = ((me && me.pw) || []).filter(e => e.k === 'shield' && now - e.at < FP.SHIELD_MS && !usedShields.has(e.n)).pop();
      if (shield) { usedShields.add(shield.n); banner(`🛡 Perisaimu menahan gangguan ${nameOf(from)}.`, 'good'); return; }
      if (now - lastHit < cfg.protectSec * 1000) return;           // baru saja diganggu: terlindungi
      lastHit = now;
      banner(`${FP.byKey(kind).icon} ${nameOf(from)} ${HIT_TEXT[kind]}!`, 'hit');
      if (global.navigator && navigator.vibrate) { try { navigator.vibrate(kind === 'shake' ? [200, 80, 200] : 120); } catch (e) { /* noop */ } }
      if (kind === 'shake') { const cls = reduced() ? 'pw-flash' : 'pw-shake'; host.classList.add(cls); setTimeout(() => host.classList.remove(cls), 4000); }
      if (kind === 'fog') { host.classList.add('pw-fog'); setTimeout(() => host.classList.remove('pw-fog'), 4000); }
      if (kind === 'freeze') {
        const stage = s.el.querySelector('#mbkStage');
        s.frozenUntil = performance.now() + 3000;
        if (stage) stage.inert = true;
        host.classList.add('pw-frozen');
        clearTimeout(frozenTimer);
        frozenTimer = setTimeout(() => { const st = s.el.querySelector('#mbkStage'); if (st) st.inert = false; const hs = shell(); if (hs) hs.classList.remove('pw-frozen'); }, 3000);
      }
    }

    function receive() {
      const me = h.me();
      if (!me) return;
      const now = clock();
      h.players().forEach(p => (p.pw || []).forEach(e => {
        const key = p.userId + ':' + e.n;
        if (seen.has(key)) return;
        seen.add(key);
        if (e.to !== me.userId || e.at < startedAt - 2000 || now - e.at > 20000) return;
        apply(e.k, p.userId);
      }));
    }

    /** Pilihan salah yang bisa dihapus pada soal yang sedang tampil. */
    const erasable = () => {
      const opts = [...s.el.querySelectorAll('#mbkStage .gb-ans:not(.is-locked) .gb-opts:not(.is-bs) .gb-opt:not(.is-gone)')];
      if (opts.length < 3) return [];
      return opts.filter(b => b.dataset.key === '0' && !b.classList.contains('is-picked'));
    };

    /** Alasan khusus layar (di luar syarat umum). */
    function localReason(key) {
      const room = h.room(), me = h.me();
      if (room.status !== 'playing' && key !== 'cheer') return 'Bisa dipakai setelah permainan dimulai.';
      if (key === 'eraser' && !erasable().length) return 'Hanya saat ada soal pilihan ganda yang belum dijawab.';
      if (key === 'double') {
        if (room.phase !== 'question' || (me.ans && me.ans[room.round])) return 'Pakai sebelum menjawab soal ronde ini.';
        if ((me.pw || []).some(e => e.k === 'double' && e.r === room.round)) return 'Sudah aktif untuk ronde ini.';
      }
      if (key === 'shield' && (me.pw || []).some(e => e.k === 'shield' && clock() - e.at < FP.SHIELD_MS && !usedShields.has(e.n))) return 'Perisai masih aktif.';
      return '';
    }
    const reasonFor = (key) => FP.blockReason({ cfg: config(), room: h.room(), player: h.me(), players: h.players().length, key, now: clock() }) || localReason(key);

    function use(key, to) {
      const why = reasonFor(key);
      if (why) { UI.toast(why, 'info'); return; }
      const me = h.me(), room = h.room();
      const list = (me.pw || []).slice();
      const ev = { n: list.length + 1, k: key, to: to || null, r: room.round || 0, at: clock() };
      list.push(ev);
      if (key === 'eraser') {
        const opts = erasable();
        const b = opts[Math.floor(Math.random() * opts.length)];
        b.disabled = true;
        b.classList.add('is-gone');
      }
      h.save(Object.assign({}, me, { pw: list }));
      closeSheet();
      banner(to ? `${FP.byKey(key).icon} ${FP.byKey(key).name} dikirim ke ${nameOf(to)}` : `${FP.byKey(key).icon} ${FP.byKey(key).name} aktif`, 'good');
      paintButton();
    }

    function closeSheet() { if (sheet) { sheet.remove(); sheet = null; target = null; } }

    function paintSheet() {
      if (!sheet) return;
      const cfg = config();
      const me = h.me(), room = h.room();
      const list = abilities();
      const players = h.players();
      const box = sheet.querySelector('.pw-box');
      if (!me.agreed) {
        box.innerHTML = `<div class="pw-head"><strong>Aturan Fitur Seru</strong><button type="button" class="pw-x" data-pw="close" aria-label="Tutup">×</button></div>
          <ul class="pw-terms">${cfg.terms.split('\n').filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('')}</ul>
          <p class="muted small">Aktif bila minimal ${cfg.minPlayers} mentee. 1 energi tiap ${cfg.tokenEvery} jawaban benar.</p>
          <button type="button" class="btn btn-primary" data-pw="agree">Saya setuju, aktifkan</button>`;
      } else if (target) {
        const a = FP.byKey(target);
        const friends = players.filter(p => p.userId !== me.userId);
        box.innerHTML = `<div class="pw-head"><button type="button" class="pw-x" data-pw="back" aria-label="Kembali">‹</button><strong>${a.icon} ${esc(a.name)}: pilih teman</strong><button type="button" class="pw-x" data-pw="close" aria-label="Tutup">×</button></div>
          <div class="pw-friends">${friends.map(p => `<button type="button" class="pw-friend" data-pw-to="${esc(p.userId)}">${esc(nameOf(p.userId))}</button>`).join('') || '<p class="muted small">Belum ada teman lain.</p>'}</div>`;
      } else {
        box.innerHTML = `<div class="pw-head"><strong>Fitur Seru</strong><span class="pw-energy" aria-label="Energi">${'⚡'.repeat(FP.energy(cfg, me)) || '—'}</span><button type="button" class="pw-x" data-pw="close" aria-label="Tutup">×</button></div>
          ${players.length < cfg.minPlayers ? `<p class="pw-note">Menunggu teman: aktif bila minimal ${cfg.minPlayers} mentee.</p>` : ''}
          <div class="pw-list">${list.map(a => {
            const why = reasonFor(a.key);
            return `<button type="button" class="pw-item" data-pw-use="${a.key}" ${why ? 'aria-disabled="true"' : ''}>
              <span class="pw-ic" aria-hidden="true">${a.icon}</span><span class="pw-txt"><strong>${esc(a.name)}</strong><small>${esc(why || a.desc)}</small></span>
              <span class="pw-cost">${cfg.abilities[a.key].cost ? cfg.abilities[a.key].cost + '⚡' : 'gratis'}</span></button>`;
          }).join('')}</div>
          <p class="muted small">Terpakai ${FP.usedCount(me)}/${cfg.maxUses} • 1 energi tiap ${cfg.tokenEvery} jawaban benar${room.kind === 'race' ? ' (gerbang soal)' : ''}.</p>`;
      }
    }

    function openSheet() {
      if (sheet) { closeSheet(); return; }
      sheet = document.createElement('div');
      sheet.className = 'pw-sheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-label', 'Fitur seru');
      sheet.innerHTML = '<div class="pw-box"></div>';
      sheet.addEventListener('click', (e) => {
        if (e.target === sheet) { closeSheet(); return; }
        const act = e.target.closest('[data-pw]');
        if (act) {
          if (act.dataset.pw === 'close') closeSheet();
          else if (act.dataset.pw === 'back') { target = null; paintSheet(); }
          else if (act.dataset.pw === 'agree') { h.save(Object.assign({}, h.me(), { agreed: true })); paintSheet(); paintButton(); }
          return;
        }
        const u = e.target.closest('[data-pw-use]');
        if (u) {
          const key = u.dataset.pwUse;
          const why = reasonFor(key);
          if (why) { UI.toast(why, 'info'); return; }
          if (FP.byKey(key).target === 'friend') { target = key; paintSheet(); } else use(key, null);
          return;
        }
        const to = e.target.closest('[data-pw-to]');
        if (to && target) use(target, to.dataset.pwTo);
      });
      shell().appendChild(sheet);
      paintSheet();
    }

    function paintButton() {
      const host = shell();
      if (!host) return;
      const list = abilities();
      let btn = host.querySelector('[data-pw-open]');
      if (!list.length) { if (btn) btn.remove(); closeSheet(); return; }
      const bar = host.querySelector('.mbk-bar');
      if (!btn && bar) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pw-open';
        btn.setAttribute('data-pw-open', '');
        btn.addEventListener('click', openSheet);
        const fs = bar.querySelector('.mbk-me');
        bar.insertBefore(btn, fs || null);
      }
      if (!btn) return;
      const me = h.me();
      const label = me && me.agreed ? `🎉 <span>Seru</span> <b>⚡${FP.energy(config(), me)}</b>` : '🎉 <span>Seru</span>';
      if (btn.innerHTML !== label) btn.innerHTML = label;
      btn.setAttribute('aria-label', me && me.agreed ? `Fitur seru, energi ${FP.energy(config(), me)}` : 'Fitur seru, baca aturan');
    }

    let sig = '';
    s.every(500, () => {
      const room = h.room(), me = h.me();
      if (!room || !me || !shell()) return;
      if (room.status !== 'lobby' && room.status !== 'playing') { closeSheet(); const b = shell().querySelector('[data-pw-open]'); if (b) b.remove(); return; }
      paintButton();
      receive();
      const nextSig = [room.status, room.phase, room.round, h.players().length, (me.pw || []).length, Object.keys(me.ans || {}).length, abilities().map(a => a.key).join()].join('|');
      if (sheet && nextSig !== sig) paintSheet();
      sig = nextSig;
    });
    s.onDispose(() => { clearTimeout(frozenTimer); closeSheet(); });
  }

  /** Umpan kejadian di layar tuan rumah (proyektor). h = { s, players(), stageHost() }. */
  function hostFeed(h) {
    const s = h.s;
    const startedAt = clock();
    const seen = new Set();
    s.every(700, () => {
      const host = s.el.querySelector('.mbk-host');
      if (!host) return;
      h.players().forEach(p => (p.pw || []).forEach(e => {
        const key = p.userId + ':' + e.n;
        if (seen.has(key)) return;
        seen.add(key);
        if (e.at < startedAt - 2000 || clock() - e.at > 20000) return;
        const a = FP.byKey(e.k);
        if (!a) return;
        let feed = host.querySelector('.pw-feed');
        if (!feed) { feed = document.createElement('ol'); feed.className = 'pw-feed'; feed.setAttribute('aria-live', 'polite'); host.appendChild(feed); }
        const li = document.createElement('li');
        li.textContent = e.to ? `${nameOf(p.userId)} ${a.icon} ${nameOf(e.to)} • ${a.name}` : `${nameOf(p.userId)} ${a.icon} ${a.name}`;
        feed.appendChild(li);
        while (feed.children.length > 4) feed.firstChild.remove();
        setTimeout(() => li.remove(), 5000);
      }));
    });
  }

  global.GamePowers = { player, hostFeed, config };
})(window);
