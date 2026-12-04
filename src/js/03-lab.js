/* ===================================================================
   03 · LAB — contained exploit simulation + blue team response
   =================================================================== */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var browser = $('#browser');
  if (!browser) return;

  var app = $('#app');
  var urlPath = $('#url-path');
  var appStatus = $('#app-status');
  var integrityBar = $('#integrity-bar'), integrityVal = $('#integrity-val');
  var stageStatus = $('#stage-status'), stageFindings = $('#stage-findings');
  var findingCount = $('#finding-count');
  var loginPanel = $('#login-panel'), adminPanel = $('#admin-panel');
  var loginEmail = $('#login-email'), loginErr = $('#login-err'), loginErrInput = $('#login-err-input');
  var orderVictim = $('#order-victim'), ordersHint = $('#orders-hint');
  var comments = $('#comments'), deface = $('#deface'), toastEl = $('#app-toast');
  var redLog = $('#red-log'), blueLog = $('#blue-log');
  var patches = $$('.patch');
  var hardenList = $$('#harden-list li');
  var hardenScore = $('#harden-score'), hardenHeaders = $('#harden-headers');
  var auditLog = $('#audit-log'), verifyBtn = $('#verify-all');
  var badgeWaf = $('#badge-waf'), badgeCsp = $('#badge-csp');
  var targetPatch = $('#target-patch'), targetBar = $('#target-bar');
  var resetBtn = $('#reset-lab');
  var mods = $$('.module');

  var KEYS = ['sqli', 'xss', 'idor'];
  var RULES = { sqli: 'SQLI-01', xss: 'XSS-02', idor: 'AUTHZ-03' };
  var NAMES = {
    sqli: { en: 'Parameterized queries', ar: 'Parameterized queries' },
    xss: { en: 'Output encoding + CSP', ar: 'Output encoding + CSP' },
    idor: { en: 'Ownership checks', ar: 'Ownership checks' }
  };

  var state = {
    vuln: {
      sqli: { exploited: false, patched: false },
      xss: { exploited: false, patched: false },
      idor: { exploited: false, patched: false }
    },
    hardened: false,
    busy: false,
    results: { sqli: null, xss: null, idor: null }
  };
  var logs = { red: [], blue: [] };
  var start = Date.now();

  function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }
  function L(en, ar) { return lang() === 'ar' ? ar : en; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function stamp() {
    var s = Math.floor((Date.now() - start) / 1000);
    return 't+' + pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  }
  function isMobile() { return window.matchMedia('(max-width:1024px)').matches; }

  /* ---------- log ---------- */
  function log(which, entries) {
    entries.forEach(function (e) { e.t = e.t || stamp(); logs[which].push(e); });
    renderLog(which);
  }
  function renderLog(which) {
    var el = which === 'red' ? redLog : blueLog;
    if (!el) return;
    el.innerHTML = '';
    logs[which].forEach(function (e) {
      var d = document.createElement('div');
      d.className = 'logline' + (e.k ? ' logline--' + e.k : '');
      var t = document.createElement('span');
      t.className = 'logline__t';
      t.textContent = e.t;
      var m = document.createElement('span');
      m.textContent = lang() === 'ar' ? e.ar : e.en;
      d.appendChild(t); d.appendChild(m);
      el.appendChild(d);
    });
    el.scrollTop = el.scrollHeight;
  }

  /* ---------- ui helpers ---------- */
  function setView(v) {
    if (deface && !deface.hidden) deface.hidden = true;
    $$('.app__tab').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-view') === v); });
    $$('.app__view').forEach(function (s) { s.classList.toggle('is-active', s.getAttribute('data-view') === v); });
    if (urlPath) {
      if (v === 'login') urlPath.textContent = '/login';
      else if (v === 'feedback') urlPath.textContent = '/feedback';
      else if (v === 'orders' && !(state.vuln.idor.exploited && !state.vuln.idor.patched)) urlPath.textContent = '/orders/1042';
    }
  }
  function toast(msg, bad) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle('is-bad', !!bad);
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.hidden = true; }, 3200);
  }
  function glitch() {
    browser.classList.add('is-glitching');
    setTimeout(function () { browser.classList.remove('is-glitching'); }, 600);
  }
  function scrollStage() {
    if (!isMobile()) return;
    var stage = $('#stage');
    if (!stage) return;
    var r = stage.getBoundingClientRect();
    if (r.top < 40 || r.bottom > window.innerHeight) {
      var y = window.scrollY + r.top - 78;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }

  /* ---------- core refresh ---------- */
  function refresh() {
    var open = KEYS.filter(function (k) { return state.vuln[k].exploited && !state.vuln[k].patched; });
    var patched = KEYS.filter(function (k) { return state.vuln[k].patched; });
    var allPatched = patched.length === KEYS.length;
    var integrity = allPatched ? 100 : 100 - open.length * 26;
    if (integrity < 8) integrity = 8;

    if (integrityBar) {
      integrityBar.style.width = integrity + '%';
      integrityBar.style.background = integrity > 70 ? 'var(--success)' : integrity > 40 ? 'var(--warn)' : 'var(--danger)';
    }
    if (integrityVal) integrityVal.textContent = integrity;

    browser.dataset.state = allPatched ? 'hardened' : open.length ? 'compromised' : 'clean';

    var status = allPatched ? L('hardened', 'محمي') : open.length ? L('compromised', 'مخترق') : L('operational', 'يعمل');
    if (appStatus) {
      var span = appStatus.querySelector('span');
      if (span) span.textContent = status;
      appStatus.classList.toggle('is-bad', !allPatched && open.length > 0);
      appStatus.classList.toggle('is-good', allPatched);
    }
    if (stageStatus) {
      stageStatus.textContent = L('Site status: ', 'حالة الموقع: ') + status;
      stageStatus.className = !allPatched && open.length ? 'is-bad' : allPatched ? 'is-good' : '';
    }
    if (stageFindings) stageFindings.textContent = L(open.length + ' findings open', open.length + ' نتائج مفتوحة');
    if (findingCount) findingCount.textContent = open.length;

    if (badgeWaf) { badgeWaf.textContent = allPatched ? 'WAF ON' : 'WAF OFF'; badgeWaf.className = 'badge ' + (allPatched ? 'badge--on' : 'badge--off'); }
    if (badgeCsp) { badgeCsp.textContent = allPatched ? 'CSP ON' : 'CSP OFF'; badgeCsp.className = 'badge ' + (allPatched ? 'badge--on' : 'badge--off'); }

    hardenList.forEach(function (li) {
      var h = li.getAttribute('data-h');
      var on = h === 'waf' || h === 'audit' || h === 'rate' ? allPatched : !!state.vuln[h] && state.vuln[h].patched;
      li.classList.toggle('is-on', on);
    });
    if (hardenScore) hardenScore.textContent = String(42 + patched.length * 18 + (allPatched ? 2 : 0));
    if (hardenHeaders) {
      hardenHeaders.textContent = allPatched
        ? 'HTTP/1.1 200 OK\nserver: nilecart-edge\ncontent-type: text/html\nstrict-transport-security: max-age=31536000\ncontent-security-policy: default-src \'self\'; script-src \'self\'\nx-frame-options: DENY\nx-content-type-options: nosniff\nreferrer-policy: same-origin\npermissions-policy: geolocation=()\nset-cookie: sid=…; HttpOnly; Secure; SameSite=Lax'
        : 'HTTP/1.1 200 OK\nserver: nilecart-edge\ncontent-type: text/html\nx-frame-options: DENY\nreferrer-policy: same-origin';
    }
    if (verifyBtn) verifyBtn.disabled = !allPatched;
    var secops = $('#app-secops');
    if (secops) secops.hidden = !allPatched;
    if (targetPatch) targetPatch.textContent = patched.length ? L(patched.length + ' of 3 patched', patched.length + ' من 3 تم إصلاحها') : L('none applied', 'لا شيء');
    if (targetBar) targetBar.style.width = integrity + '%';

    if (allPatched && !state.hardened) {
      state.hardened = true;
      log('blue', [
        { en: 'all findings closed · target hardened', ar: 'كل النتائج اتقفلت · الهدف بقى محمي', k: 'ok' },
        { en: 'replay the attacks to prove it', ar: 'أعد الهجمات عشان تثبت', k: 'dim' }
      ]);
      toast(L('All findings closed. The site is hardened.', 'كل النتائج اتقفلت. الموقع بقى محمي.'), false);
    }
    if (!allPatched) state.hardened = false;
  }

  /* ---------- results ---------- */
  function setResult(kind, en, ar, ok) {
    state.results[kind] = { en: en, ar: ar, ok: !!ok };
    var el = $('#res-' + kind);
    if (!el) return;
    el.hidden = false;
    el.textContent = lang() === 'ar' ? ar : en;
    el.style.color = ok ? '#8FE9BC' : '';
    el.style.borderColor = ok ? 'rgba(53,208,127,.35)' : '';
  }
  function renderResults() {
    KEYS.forEach(function (k) {
      var r = state.results[k];
      var el = $('#res-' + k);
      if (!r || !el) return;
      el.textContent = lang() === 'ar' ? r.ar : r.en;
    });
  }

  /* ---------- attacks ---------- */
  async function attack(kind) {
    if (state.busy) return;
    var v = state.vuln[kind];
    if (v.patched) { blocked(kind); return; }

    state.busy = true;
    if (deface && !deface.hidden) deface.hidden = true;
    scrollStage();
    var mod = $('.module[data-attack="' + kind + '"]');
    var btn = mod ? mod.querySelector('[data-run]') : null;
    if (mod) mod.classList.add('is-running');
    if (btn) { btn.classList.add('is-busy'); btn.dataset.label = btn.textContent; btn.textContent = L('Running', 'جاري التنفيذ'); }

    if (kind === 'sqli') await runSqli();
    if (kind === 'xss') await runXss();
    if (kind === 'idor') await runIdor();

    if (mod) { mod.classList.remove('is-running'); mod.classList.add('is-exploited'); }
    if (btn) { btn.classList.remove('is-busy'); btn.textContent = L('Run again', 'أعد الهجوم'); }
    state.busy = false;
  }

  async function runSqli() {
    setView('login');
    log('red', [
      { en: 'target  POST /login', ar: 'target  POST /login', k: 'dim' },
      { en: "input   email = ' OR <injected-condition> --", ar: "input   email = ' OR <injected-condition> --", k: 'crit' },
      { en: "query   SELECT * FROM users WHERE email = '$email' AND pass = '$pass'", ar: "query   SELECT * FROM users WHERE email = '$email' AND pass = '$pass'", k: 'dim' }
    ]);
    await sleep(520);
    if (loginEmail) {
      loginEmail.textContent = "' OR ▓▓▓▓▓ --";
      var box = loginEmail.parentElement;
      if (box) box.classList.add('is-injected');
    }
    if (loginErr) loginErr.hidden = false;
    if (loginErrInput) loginErrInput.textContent = "' OR ▓▓▓▓▓ --";
    await sleep(620);
    if (loginPanel) loginPanel.hidden = true;
    if (adminPanel) adminPanel.hidden = false;
    state.vuln.sqli.exploited = true;
    log('red', [
      { en: 'parse   the email field became part of the SQL statement', ar: 'parse   خانة الإيميل بقت جزء من استعلام SQL', k: 'warn' },
      { en: 'result  authenticated as administrator · 1,284 rows', ar: 'result  دخل كـ administrator · 1,284 صف', k: 'crit' }
    ]);
    setResult('sqli', 'AUTH BYPASSED\nrole = admin · rows = 1284\nowner: anonymous', 'تم تجاوز الدخول\nrole = admin · rows = 1284\nowner: anonymous');
    glitch();
    toast(L('Signed in as administrator without a password.', 'دخل كـ administrator من غير كلمة سر.'), true);
    refresh();
  }

  async function runXss() {
    setView('feedback');
    log('red', [
      { en: 'target  POST /feedback', ar: 'target  POST /feedback', k: 'dim' },
      { en: 'input   <script>[ payload ]</script>', ar: 'input   <script>[ payload ]</script>', k: 'crit' },
      { en: 'store   comment saved exactly as typed', ar: 'store   التعليق اتخزن زي ما هو', k: 'dim' }
    ]);
    await sleep(560);
    if (comments) {
      var c = document.createElement('article');
      c.className = 'comment comment--xss';
      var b = document.createElement('b');
      b.textContent = 'guest';
      var p = document.createElement('p');
      var code = document.createElement('code');
      code.textContent = '<script>[ payload ]</script>';
      p.appendChild(code);
      c.appendChild(b); c.appendChild(p);
      comments.appendChild(c);
      comments.scrollTop = comments.scrollHeight;
    }
    await sleep(620);
    if (deface) deface.hidden = false;
    state.vuln.xss.exploited = true;
    log('red', [
      { en: 'render  stored text executed as markup for every visitor', ar: 'render  النص المتخزن اتنفذ كـ markup عند كل زائر', k: 'warn' },
      { en: 'result  document.cookie copied to attacker host', ar: 'result  document.cookie اتنقل لسيرفر المهاجم', k: 'crit' }
    ]);
    setResult('xss', 'SCRIPT EXECUTED\nscope = every visitor\nexfil: session cookie', 'تم تنفيذ السكربت\nscope = كل زائر\nexfil: session cookie');
    glitch();
    toast(L('Stored script is now running for every visitor.', 'السكربت المتخزن شغال عند كل زائر.'), true);
    refresh();
  }

  async function runIdor() {
    setView('orders');
    log('red', [
      { en: 'target  GET /orders/1042', ar: 'target  GET /orders/1042', k: 'dim' },
      { en: 'change  id 1042 -> 1044', ar: 'change  id 1042 -> 1044', k: 'crit' },
      { en: 'server  authenticated: yes · ownership check: none', ar: 'server  authenticated: yes · ownership check: none', k: 'dim' }
    ]);
    await sleep(600);
    if (urlPath) urlPath.textContent = '/orders/1044';
    if (orderVictim) orderVictim.hidden = false;
    if (ordersHint) ordersHint.textContent = L('GET /orders/1044 · 200 OK · record belongs to another customer', 'GET /orders/1044 · 200 OK · السجل بتاع عميل تاني');
    state.vuln.idor.exploited = true;
    log('red', [
      { en: 'result  200 OK · address, phone and card fragment of another customer', ar: 'result  200 OK · عنوان وتليفون وجزء من كارت عميل تاني', k: 'crit' }
    ]);
    setResult('idor', 'BROKEN ACCESS CONTROL\nobject owner: Mona Adel\nfields: address, phone, card', 'كسر في التحقق من الصلاحية\nصاحب السجل: Mona Adel\nالحقول: عنوان، تليفون، كارت');
    glitch();
    toast(L('Another customer\'s order returned with no ownership check.', 'طلب عميل تاني رجع من غير أي تحقق ملكية.'), true);
    refresh();
  }

  function blocked(kind) {
    scrollStage();
    var rule = RULES[kind];
    var mod = $('.module[data-attack="' + kind + '"]');
    log('red', [
      { en: 'target  ' + kind + ' · replay after patch', ar: 'target  ' + kind + ' · إعادة بعد الإصلاح', k: 'dim' },
      { en: 'input   rejected before it reached the database or the browser', ar: 'input   اترفض قبل ما يوصل للداتابيز أو المتصفح', k: 'ok' },
      { en: 'result  403 · rule ' + rule + ' · attempt logged', ar: 'result  403 · قاعدة ' + rule + ' · المحاولة اتسجلت', k: 'ok' }
    ]);
    setResult(kind, 'BLOCKED · 403\nrule ' + rule + '\nattempt logged, no impact', 'تم الحجب · 403\nقاعدة ' + rule + '\nالمحاولة مسجلة بدون أثر', true);
    toast(L('Request blocked. The same input no longer works.', 'الطلب اتحجب. نفس الإدخال مبقاش ينفع.'), false);
    if (mod) mod.classList.add('is-exploited');
  }

  /* ---------- patches ---------- */
  async function patch(kind) {
    var card = $('.patch[data-patch="' + kind + '"]');
    if (!card || state.vuln[kind].patched) return;
    var btn = card.querySelector('[data-fix]');
    if (btn) { btn.classList.add('is-busy'); btn.textContent = L('Deploying', 'جاري التطبيق'); }
    log('blue', [{ en: 'deploy  ' + NAMES[kind].en, ar: 'deploy  ' + NAMES[kind].en, k: 'dim' }]);
    await sleep(780);

    state.vuln[kind].patched = true;
    state.vuln[kind].exploited = false;
    card.classList.add('is-fixed');
    var st = card.querySelector('[data-patchstate]');
    if (st) st.textContent = L('MITIGATED', 'تم الإصلاح');
    var pl = card.querySelector('[data-patchlog]');
    if (pl) pl.textContent = L('Applied and verified with a replay.', 'اتطبق واتحقق منه بإعادة الاختبار.');
    if (btn) { btn.classList.remove('is-busy'); btn.textContent = L('Patched', 'تم الإصلاح'); }

    if (kind === 'sqli') {
      if (adminPanel) adminPanel.hidden = true;
      if (loginPanel) loginPanel.hidden = false;
      if (loginEmail) {
        loginEmail.textContent = 'customer@nilecart.test';
        var box = loginEmail.parentElement;
        if (box) box.classList.remove('is-injected');
      }
      if (loginErr) loginErr.hidden = true;
      setResult('sqli', 'REPLAY BLOCKED\n0 rows returned\nattempt logged', 'الإعادة اتحجبت\n0 صف رجع\nالمحاولة اتسجلت', true);
    }
    if (kind === 'xss') {
      if (deface) deface.hidden = true;
      $$('.comment--xss').forEach(function (c) { c.classList.remove('comment--xss'); });
      setResult('xss', 'REPLAY BLOCKED\nrendered as text · CSP enforced\nviolation reported', 'الإعادة اتحجبت\nاتعرض كنص · CSP مطبق\nالانتهاك اتبلغ', true);
    }
    if (kind === 'idor') {
      if (orderVictim) orderVictim.hidden = true;
      if (urlPath) urlPath.textContent = '/orders/1042';
      if (ordersHint) ordersHint.textContent = L('GET /orders/1042 · authorised for this session', 'GET /orders/1042 · مصرح للجلسة دي');
      setResult('idor', 'REPLAY BLOCKED\n404 for foreign objects\nattempt logged', 'الإعادة اتحجبت\n404 لأي سجل مش بتاعك\nالمحاولة اتسجلت', true);
    }

    log('blue', [
      { en: 'test    replay of the same input: no effect, attempt recorded', ar: 'test    إعادة نفس الإدخال: بدون أثر، والمحاولة مسجلة', k: 'ok' }
    ]);
    audit(kind, 'patch');
    refresh();
  }

  function audit(kind, type) {
    if (!auditLog) return;
    var idle = auditLog.querySelector('.audit--idle');
    if (idle) idle.remove();
    var li = document.createElement('li');
    var d = new Date();
    var t = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    li.textContent = t + '  ' + (type === 'patch' ? 'patch ' + RULES[kind] + ' deployed · verified' : 'blocked ' + RULES[kind] + ' · 403');
    auditLog.insertBefore(li, auditLog.firstChild);
    while (auditLog.children.length > 6) auditLog.removeChild(auditLog.lastChild);
  }

  /* ---------- verify all ---------- */
  async function verifyAll() {
    if (state.busy || !verifyBtn || verifyBtn.disabled) return;
    state.busy = true;
    verifyBtn.textContent = L('Running…', 'جاري التنفيذ…');
    log('blue', [{ en: 'verify  replaying all three attacks against the patched target', ar: 'verify  إعادة التلات هجمات على الهدف بعد الإصلاح', k: 'dim' }]);
    for (var i = 0; i < KEYS.length; i++) {
      await sleep(620);
      blocked(KEYS[i]);
    }
    await sleep(300);
    log('blue', [{ en: 'result  3 attacks · 0 successful · 3 logged', ar: 'result  3 هجمات · 0 ناجحة · 3 مسجلة', k: 'ok' }]);
    verifyBtn.textContent = L('Re-run all three attacks', 'أعد التلات هجمات');
    state.busy = false;
    refresh();
  }

  /* ---------- reset ---------- */
  function reset() {
    if (state.busy) return;
    KEYS.forEach(function (k) { state.vuln[k].exploited = false; state.vuln[k].patched = false; state.results[k] = null; });
    state.hardened = false;
    logs.red = []; logs.blue = [];
    renderLog('red'); renderLog('blue');
    KEYS.forEach(function (k) { var el = $('#res-' + k); if (el) { el.hidden = true; el.textContent = ''; el.style.color = ''; el.style.borderColor = ''; } });
    mods.forEach(function (m) { m.classList.remove('is-exploited', 'is-running'); });
    $$('[data-run]').forEach(function (b) { b.classList.remove('is-busy'); b.textContent = L('Run attack', 'نفّذ الهجوم'); });
    patches.forEach(function (c) {
      c.classList.remove('is-fixed');
      var st = c.querySelector('[data-patchstate]'); if (st) st.textContent = 'OPEN';
      var pl = c.querySelector('[data-patchlog]');
      if (pl) pl.textContent = L('Not applied. The finding is still open.', 'لم يتم التطبيق. النتيجة لسه مفتوحة.');
      var b = c.querySelector('[data-fix]'); if (b) { b.classList.remove('is-busy'); b.textContent = L('Deploy patch', 'طبّق الإصلاح'); }
    });
    if (adminPanel) adminPanel.hidden = true;
    if (loginPanel) loginPanel.hidden = false;
    if (loginEmail) { loginEmail.textContent = 'customer@nilecart.test'; var box = loginEmail.parentElement; if (box) box.classList.remove('is-injected'); }
    if (loginErr) loginErr.hidden = true;
    if (deface) deface.hidden = true;
    $$('.comment--xss').forEach(function (c) { c.remove(); });
    if (orderVictim) orderVictim.hidden = true;
    if (urlPath) urlPath.textContent = '/orders/1042';
    if (ordersHint) ordersHint.textContent = L('GET /orders/1042 · authorised for this session', 'GET /orders/1042 · مصرح للجلسة دي');
    if (toastEl) toastEl.hidden = true;
    var secopsEl = $('#app-secops'); if (secopsEl) secopsEl.hidden = true;
    if (auditLog) auditLog.innerHTML = '<li class="audit--idle">' + L('no events · target unpatched', 'لا أحداث · الهدف غير مُصلح') + '</li>';
    setView('login');
    refresh();
  }

  /* ---------- wiring ---------- */
  $$('[data-run]').forEach(function (b) {
    b.addEventListener('click', function () { attack(b.getAttribute('data-run')); });
  });
  $$('[data-fix]').forEach(function (b) {
    b.addEventListener('click', function () { patch(b.getAttribute('data-fix')); });
  });
  $$('.app__tab').forEach(function (b) {
    b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
  });
  if (verifyBtn) verifyBtn.addEventListener('click', verifyAll);
  if (resetBtn) resetBtn.addEventListener('click', reset);

  document.addEventListener('rt:lang', function () {
    renderLog('red'); renderLog('blue');
    renderResults();
    refresh();
    if (verifyBtn && !verifyBtn.disabled) verifyBtn.textContent = L('Re-run all three attacks', 'أعد التلات هجمات');
  });

  refresh();
  window.RT = window.RT || {};
  window.RT.lab = { attack: attack, patch: patch, reset: reset, verifyAll: verifyAll };
})();
