/* =====================================================================
 * js/question-core.js — aturan soal bersama (browser & server)
 * ---------------------------------------------------------------------
 * Dipakai Pusat Soal (js/question-hub.js), Bank Salah, dan verifikasi
 * login (api/_lib/handlers.js + js/loginquiz.js) agar semua tempat menilai
 * kelayakan soal dengan aturan yang sama.
 *
 * Sumber soal LMS:
 *   bank     lms_questions            (juga dipakai CBT, tugas kelas, tantangan streak, EYD)
 *   game     lms_game_questions       (Soal Game Battle; bukan konten literasi gameKind)
 *   security lms_security_questions   (bank khusus verifikasi login)
 *   hub      lms_hub_courses → kuis   (Course Mandiri; hanya course gratis untuk login)
 *   group    lms_group_posts → kuis   (Grup Belajar; hanya kuis yang sudah ditutup untuk login)
 * ===================================================================*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SOURCES = {
    bank: { label: 'Bank Soal', icon: '🗂️' },
    game: { label: 'Soal Game Battle', icon: '🎮' },
    security: { label: 'Soal Verifikasi Login', icon: '🔐' },
    hub: { label: 'Kuis Course Mandiri', icon: '🎓' },
    group: { label: 'Kuis Grup Belajar', icon: '👥' }
  };
  const LOGIN_SOURCES = ['security', 'bank', 'game', 'hub', 'group'];
  const ENT = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };

  /** HTML soal → teks polos (rumus $…$ tetap). Aman dipakai di server tanpa DOM. */
  function plainText(html, max) {
    let t = String(html == null ? '' : html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/g, (m) => ENT[m] || m)
      .replace(/[ \t\u00a0]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .trim();
    if (max && t.length > max) t = t.slice(0, max - 1).trimEnd() + '…';
    return t;
  }
  const heavy = (html) => /<(img|table|video|iframe|audio|svg)\b/i.test(String(html || ''));
  const typeOf = (q) => (q && q.questionType) || 'Pilihan Ganda';

  /**
   * Bentuk soal untuk gerbang verifikasi login: hanya Pilihan Ganda / Benar–Salah
   * berteks singkat tanpa gambar/tabel dan tanpa teks bacaan. null bila tidak layak.
   * → { text, options[], key, subtest, difficulty }
   */
  function loginForm(q) {
    if (!q || typeof q !== 'object' || q.gameKind || q.passageId || q.active === false) return null;
    const type = typeOf(q);
    if (type !== 'Pilihan Ganda' && type !== 'Benar/Salah') return null;
    if (heavy(q.text)) return null;
    const text = plainText(q.text);
    if (text.length < 6 || text.length > 420) return null;
    let options;
    if (type === 'Benar/Salah') {
      const o = (Array.isArray(q.options) ? q.options : []).map(x => plainText(x, 60));
      options = o.length === 2 && o[0] && o[1] ? o : ['Benar', 'Salah'];
    } else {
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 || q.options.some(heavy)) return null;
      options = q.options.map(x => plainText(x));
      if (options.some(o => !o || o.length > 180)) return null;
      if (new Set(options.map(o => o.toLowerCase())).size !== options.length) return null;
    }
    const key = Number(q.correctIndex);
    if (!Number.isInteger(key) || key < 0 || key >= options.length) return null;
    return { text, options, key, subtest: String(q.subtest || q.subject || ''), difficulty: String(q.difficulty || 'sedang') };
  }

  /** Soal kuis dari satu record Course Mandiri (lms_hub_courses). */
  function hubQuestions(course) {
    const out = [];
    (Array.isArray(course && course.sections) ? course.sections : []).forEach(sec => (Array.isArray(sec && sec.lessons) ? sec.lessons : []).forEach(l => {
      if (!l || l.type !== 'quiz' || !Array.isArray(l.questions)) return;
      l.questions.forEach((q, i) => { if (q && typeof q === 'object') out.push({ q, ref: `h:${course.id}:${l.id}:${q.id || i}`, where: `${course.title || 'Course'} › ${l.title || 'Kuis'}` }); });
    }));
    return out;
  }
  /** Soal kuis dari satu pesan grup (lms_group_posts kind 'quiz'). */
  function groupQuestions(post) {
    const qs = post && post.kind === 'quiz' && post.quiz && Array.isArray(post.quiz.questions) ? post.quiz.questions : [];
    return qs.filter(q => q && typeof q === 'object').map((q, i) => ({ q, ref: `p:${post.id}:${q.id || i}`, where: post.title || 'Kuis grup' }));
  }
  const groupQuizClosed = (post, now) => !!(post && post.quiz && post.quiz.dueAt && Number(post.quiz.dueAt) < (now || Date.now()));
  const hubFree = (course) => !!course && course.active !== false && !(Number(course.price) > 0);

  /** Kunci pembanding untuk deteksi soal ganda lintas sumber. */
  function dupKey(q) {
    return plainText(q && q.text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 160) + '|' + typeOf(q);
  }

  return { SOURCES, LOGIN_SOURCES, plainText, loginForm, hubQuestions, groupQuestions, groupQuizClosed, hubFree, dupKey, typeOf, heavy };
});
