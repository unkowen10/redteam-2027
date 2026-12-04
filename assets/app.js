/* ===================================================================
   00 · BUS — shared state, clock, small helpers
   =================================================================== */
(function () {
  'use strict';

  window.RT = window.RT || {};

  var listeners = {};
  RT.bus = {
    on: function (name, fn) {
      (listeners[name] = listeners[name] || []).push(fn);
      return function () { RT.bus.off(name, fn); };
    },
    off: function (name, fn) {
      var a = listeners[name];
      if (!a) return;
      var i = a.indexOf(fn);
      if (i > -1) a.splice(i, 1);
    },
    emit: function (name, detail) {
      var a = listeners[name];
      if (!a) return;
      for (var i = 0; i < a.length; i++) {
        try { a[i](detail); } catch (e) { if (window.console) console.warn('[rt] ' + name, e); }
      }
    }
  };

  RT.lang = function () { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; };
  RT.L = function (en, ar) { return RT.lang() === 'ar' ? ar : en; };
  RT.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  RT.coarse = window.matchMedia('(hover: none)').matches;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  RT.clock = {
    t0: 0,
    running: false,
    start: function () {
      if (this.running) return;
      this.t0 = Date.now();
      this.running = true;
      RT.bus.emit('clock:start', { at: Date.now() });
    },
    ms: function () { return this.t0 ? Date.now() - this.t0 : 0; },
    stamp: function (ms) {
      var s = Math.floor((typeof ms === 'number' ? ms : this.ms()) / 1000);
      return 't+' + pad(Math.floor(s / 60)) + ':' + pad(s % 60);
    },
    reset: function () { this.t0 = 0; this.running = false; }
  };

  RT.fmtDuration = function (ms) {
    if (!ms || ms < 0) return '--';
    var s = Math.round(ms / 1000);
    return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  };

  var toastEl = null, toastTimer = 0;
  RT.toast = function (msg, ms) {
    toastEl = toastEl || document.getElementById('toast');
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, ms || 2600);
  };

  RT.store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  };

  RT.sound = { enabled: false, ready: false, tick: function () {}, alarm: function () {}, ok: function () {}, amb: function () {}, toggle: function () {} };

  /* bridge: the i18n module dispatches on document, the rest of the page listens on the bus */
  document.addEventListener('rt:lang', function () {
    RT.bus.emit('rt:lang', { lang: RT.lang() });
  });

  /* small math */
  RT.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  RT.lerp = function (a, b, t) { return a + (b - a) * t; };
})();

/* ===================================================================
   01 · MOTION — background, progress, reveals, pinned lifecycle, radar
   =================================================================== */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = window.matchMedia('(hover: none)').matches;

  window.RT = window.RT || {};
  window.RT.reduced = reduced;

  /* ---------- pointer glow ---------- */
  (function () {
    var glow = $('#pointer-glow');
    if (!glow || coarse || reduced) return;
    var x = window.innerWidth / 2, y = window.innerHeight / 2, tx = x, ty = y;
    window.addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; }, { passive: true });
    (function loop() {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      glow.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      requestAnimationFrame(loop);
    })();
  })();

  /* ---------- background particle net ---------- */
  (function () {
    var c = $('#bg-canvas');
    if (!c || reduced) return;
    var ctx = c.getContext('2d');
    var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pts = [], n = 0;
    function size() {
      W = c.clientWidth; H = c.clientHeight;
      c.width = Math.floor(W * dpr); c.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      n = W < 760 ? 26 : W < 1200 ? 42 : 64;
      pts = [];
      for (var i = 0; i < n; i++) {
        pts.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: (Math.random() - 0.5) * 0.16, vy: (Math.random() - 0.5) * 0.16,
          r: Math.random() * 1.4 + 0.4, hot: Math.random() < 0.16
        });
      }
    }
    size();
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 180); });

    var running = true;
    document.addEventListener('visibilitychange', function () { running = !document.hidden; });

    function draw() {
      if (!running) { requestAnimationFrame(draw); return; }
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        p.x += p.vx; p.y += p.vy;
        if (p.x < -20) p.x = W + 20; if (p.x > W + 20) p.x = -20;
        if (p.y < -20) p.y = H + 20; if (p.y > H + 20) p.y = -20;
        for (var j = i + 1; j < pts.length; j++) {
          var q = pts[j], dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
          if (d2 < 20000) {
            var a = (1 - d2 / 20000) * 0.1;
            ctx.strokeStyle = 'rgba(255,90,110,' + a.toFixed(3) + ')';
            ctx.lineWidth = 0.6;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
        ctx.fillStyle = p.hot ? 'rgba(255,59,78,.5)' : 'rgba(220,220,235,.22)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      }
      requestAnimationFrame(draw);
    }
    draw();
  })();

  /* ---------- progress + rail ---------- */
  var bar = $('#progress-bar'), railFill = $('#rail-fill');
  var railItems = $$('.rail__list li');
  var ids = ['top', 'doctrine', 'lifecycle', 'recon', 'killchain', 'tooling', 'ops', 'blue', 'report', 'ethics'];

  function progress() {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    var p = h > 0 ? clamp(window.scrollY / h, 0, 1) : 0;
    if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
    if (railFill) railFill.style.height = (p * 100).toFixed(2) + '%';
  }

  /* ---------- section tracking ---------- */
  function trackSections() {
    var mid = window.innerHeight * 0.42;
    var current = null;
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) current = id;
    });
    railItems.forEach(function (li) {
      li.classList.toggle('is-on', li.getAttribute('data-rail') === current);
    });
    $$('.nav__links a').forEach(function (a) {
      a.classList.toggle('is-current', a.getAttribute('href') === '#' + current);
    });
  }

  /* ---------- reveal ---------- */
  var revealEls = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduced) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- hero parallax ---------- */
  var glow = $('.hero__glow'), floor = $('.hero__floor');
  function heroParallax() {
    if (reduced) return;
    var y = window.scrollY;
    if (y > window.innerHeight * 1.2) return;
    if (glow) glow.style.transform = 'translate3d(0,' + (y * 0.12).toFixed(1) + 'px,0)';
    if (floor) floor.style.transform = 'perspective(520px) rotateX(68deg) translate3d(0,' + (y * 0.05).toFixed(1) + 'px,0)';
  }

  /* ---------- pinned lifecycle ---------- */
  var PHASES = [
    {
      en: { title: 'Scoping', desc: 'Define what is in, what is out, and who has the authority to stop the operation. A red team without a scope is a crime with extra steps.', v1: 'Business objective, asset inventory', v2: 'Scope document, named signatory', v3: 'Scope signed by both sides', note: 'Blue team note: the SOC is told the window, never the techniques.', week: '01', win: 'Window: agreed' },
      ar: { title: 'تحديد النطاق', desc: 'اتفق على اللي داخل واللي برا، ومين اللي عنده سلطة يوقف العملية. ريد تيم من غير نطاق مكتوب هو جريمة بخطوات زيادة.', v1: 'هدف العمل، حصر الأصول', v2: 'مستند نطاق واسم الموقّع', v3: 'توقيع الطرفين على النطاق', note: 'ملاحظة للبلو تيم: بنقول وقت العملية، مش التقنيات.', week: '01', win: 'الوقت: متفق عليه' }
    },
    {
      en: { title: 'Rules of Engagement', desc: 'The contract that makes the operation legal and survivable: hours, forbidden systems, emergency contacts, and the exact words that stop everything.', v1: 'Legal review, production calendar', v2: 'ROE annex, emergency call tree', v3: 'Both sides sign the stop conditions', note: 'Blue team note: out-of-hours testing is agreed, never assumed.', week: '02', win: 'Window: 22:00 to 04:00' },
      ar: { title: 'قواعد الاشتباك', desc: 'العقد اللي بيخلي العملية قانونية وقابلة للتنفيذ: مواعيد، أنظمة ممنوعة، أرقام طوارئ، والجملة اللي بتوقف كل حاجة فوراً.', v1: 'مراجعة قانونية، خطة الإنتاج', v2: 'ملحق ROE، شجرة اتصال الطوارئ', v3: 'توقيع شروط الإيقاف', note: 'ملاحظة للبلو تيم: العمل بعد ساعات العمل بيتفق عليه، مش بيتفترض.', week: '02', win: 'الوقت: 22:00 إلى 04:00' }
    },
    {
      en: { title: 'Threat Modeling', desc: 'Model the adversary that actually targets this business, not the one in the brochure. Who has motive, access, and patience?', v1: 'Sector intel, past incidents', v2: 'Adversary profile, attack paths', v3: 'Objective agreed with the client', note: 'Blue team note: the objective decides which detections matter.', week: '03', win: 'Window: planning' },
      ar: { title: 'نمذجة التهديد', desc: 'ارسم الخصم اللي بيستهدف البيزنس ده فعلاً، مش اللي في البروشور. مين عنده دافع، وصول، وصبر؟', v1: 'معلومات القطاع، حوادث سابقة', v2: 'ملف الخصم، مسارات الهجوم', v3: 'اتفاق على الهدف مع العميل', note: 'ملاحظة للبلو تيم: الهدف هو اللي بيحدد الكشف المهم.', week: '03', win: 'الوقت: تخطيط' }
    },
    {
      en: { title: 'Recon & OSINT', desc: 'Collect the public footprint: subdomains, certificates, code, people, suppliers. Passive first, always.', v1: 'Public sources only', v2: 'Attack surface map', v3: 'Entry paths ranked by plausibility', note: 'Blue team note: an external surface review should already own this list.', week: '04', win: 'Window: passive' },
      ar: { title: 'جمع المعلومات', desc: 'اجمع البصمة العلنية: سيرفرات فرعية، شهادات، كود، ناس، موردين. سلبي الأول، دايماً.', v1: 'مصادر علنية فقط', v2: 'خريطة سطح الهجوم', v3: 'ترتيب مسارات الدخول بالاحتمال', note: 'ملاحظة للبلو تيم: مراجعة السطح الخارجي المفروض بتملك القايمة دي.', week: '04', win: 'الوقت: سلبي' }
    },
    {
      en: { title: 'Initial Access', desc: 'Take the first inch of ground through the most plausible path: a phish, an exposed service, a supplier link.', v1: 'Ranked entry paths', v2: 'Foothold, evidence pack', v3: 'Foothold confirmed and documented', note: 'Blue team note: the first hour is the detection test.', week: '05', win: 'Window: live' },
      ar: { title: 'الدخول الأول', desc: 'خد أول شبر أرض من أقرب طريق منطقي: phish، خدمة مكشوفة، أو لينك مورد.', v1: 'مسارات دخول مرتبة', v2: 'موطئ قدم وحزمة أدلة', v3: 'تأكيد وتوثيق الموطئ', note: 'ملاحظة للبلو تيم: أول ساعة هي اختبار الكشف.', week: '05', win: 'الوقت: تنفيذ' }
    },
    {
      en: { title: 'Privilege Escalation', desc: 'From a normal user to the permission the objective needs, using misconfiguration rather than exploits wherever possible.', v1: 'Foothold', v2: 'Elevation path, technique log', v3: 'Required permission held', note: 'Blue team note: tiering is what makes this step expensive.', week: '06', win: 'Window: live' },
      ar: { title: 'تصعيد الصلاحيات', desc: 'من يوزر عادي للصلاحية اللي الهدف محتاجها، وبإعدادات غلط بدل exploits كل ما يقدر.', v1: 'موطئ قدم', v2: 'مسار التصعيد وسجل التقنيات', v3: 'الصلاحية المطلوبة', note: 'ملاحظة للبلو تيم: فصل الطبقات هو اللي بيغلي الخطوة دي.', week: '06', win: 'الوقت: تنفيذ' }
    },
    {
      en: { title: 'Lateral Movement', desc: 'Move toward the objective while staying inside normal traffic. Every hop is a detection opportunity for the defender.', v1: 'Elevated access', v2: 'Path to the objective', v3: 'Objective reachable', note: 'Blue team note: east-west visibility is the whole game.', week: '07', win: 'Window: live' },
      ar: { title: 'التحرك الجانبي', desc: 'اتحرك ناحية الهدف وانت جوه الترافيك الطبيعي. كل خطوة فرصة كشف للدفاع.', v1: 'صلاحيات أعلى', v2: 'المسار لحد الهدف', v3: 'الهدف بقى في المتناول', note: 'ملاحظة للبلو تيم: الرؤية بين الأجهزة هي اللعبة كلها.', week: '07', win: 'الوقت: تنفيذ' }
    },
    {
      en: { title: 'Actions on Objective', desc: 'Prove the impact, then stop cleanly: collect evidence, remove the tooling, hand back the environment, debrief.', v1: 'Objective access', v2: 'Impact proof, timeline', v3: 'Cleanup verified, report delivered', note: 'Blue team note: cleanup is checked by the defenders, not by us.', week: '08', win: 'Window: closing' },
      ar: { title: 'تنفيذ الهدف', desc: 'أثبت الأثر، وبعدين اقفل نضيف: اجمع الأدلة، اشيل الأدوات، سلّم البيئة، واعمل debrief.', v1: 'وصول للهدف', v2: 'إثبات الأثر والخط الزمني', v3: 'تحقق من التنظيف وتسليم التقرير', note: 'ملاحظة للبلو تيم: الدفاع هو اللي بيتأكد من التنظيف، مش احنا.', week: '08', win: 'الوقت: إغلاق' }
    }
  ];

  var life = $('#life');
  var lifeNum = $('#life-num'), lifeTitle = $('#life-title'), lifeDesc = $('#life-desc');
  var lifeV1 = $('#life-v1'), lifeV2 = $('#life-v2'), lifeV3 = $('#life-v3'), lifeNote = $('#life-note');
  var lifeWeek = $('#life-week'), lifeWindow = $('#life-window');
  var orbitNum = $('#orbit-num'), orbitName = $('#orbit-name'), orbitMarker = $('#orbit-marker');
  var lifeSteps = $$('#life-steps li');
  var lifeIdx = -1;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function renderPhase(i) {
    if (i === lifeIdx || !lifeTitle) return;
    lifeIdx = i;
    var lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
    var d = PHASES[i][lang] || PHASES[i].en;
    lifeNum.textContent = pad(i + 1);
    lifeTitle.textContent = d.title;
    lifeDesc.textContent = d.desc;
    lifeV1.textContent = d.v1; lifeV2.textContent = d.v2; lifeV3.textContent = d.v3;
    lifeNote.textContent = d.note;
    if (lifeWeek) lifeWeek.textContent = d.week;
    if (lifeWindow) lifeWindow.textContent = d.win;
    if (orbitNum) orbitNum.textContent = pad(i + 1);
    if (orbitName) orbitName.textContent = d.title.toUpperCase();
    if (orbitMarker) orbitMarker.style.setProperty('--rot', (i * 45) + 'deg');
    lifeSteps.forEach(function (li, k) {
      li.classList.toggle('is-active', k === i);
      li.classList.toggle('is-done', k < i);
    });
    if (!reduced) {
      lifeTitle.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' });
      lifeDesc.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease-out' });
    }
  }

  function lifeScrub() {
    if (!life) return;
    var r = life.getBoundingClientRect();
    var total = life.offsetHeight - window.innerHeight;
    if (total <= 0) return;
    var p = clamp(-r.top / total, 0, 1);
    var idx = clamp(Math.floor(p * PHASES.length), 0, PHASES.length - 1);
    renderPhase(idx);
  }

  /* ---------- radar ---------- */
  var recon = $('#recon'), sweep = $('#recon-sweep'), blips = $$('.recon__blips .blip'), reconCount = $('#recon-count');
  var seen = 0;
  function radarScrub() {
    if (!recon || !sweep) return;
    var r = recon.getBoundingClientRect();
    var p = clamp(1 - (r.top + r.height * 0.4 - window.innerHeight * 0.5) / (window.innerHeight * 0.9), 0, 1);
    sweep.style.setProperty('--rot', (p * 360).toFixed(1) + 'deg');
    var target = Math.round(p * blips.length);
    if (target !== seen) {
      seen = target;
      blips.forEach(function (b, i) { b.classList.toggle('is-seen', i < target); });
      if (reconCount) reconCount.textContent = target + ' / ' + blips.length + ' sources';
    }
  }

  /* ---------- scroll loop ---------- */
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      progress(); trackSections(); heroParallax(); lifeScrub(); radarScrub();
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { onScroll(); }, { passive: true });
  onScroll();
  renderPhase(0);

  document.addEventListener('rt:lang', function () { lifeIdx = -1; lifeScrub(); });

  /* ---------- nav drawer ---------- */
  var burger = $('#nav-burger'), drawer = $('#nav-drawer');
  if (burger && drawer) {
    burger.addEventListener('click', function () {
      var open = burger.getAttribute('aria-expanded') === 'true';
      burger.setAttribute('aria-expanded', String(!open));
      drawer.hidden = open;
    });
    drawer.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') { burger.setAttribute('aria-expanded', 'false'); drawer.hidden = true; }
    });
  }
})();

/* ===================================================================
   02 · LANGUAGE — English default, Arabic RTL on toggle
   =================================================================== */
(function () {
  'use strict';
  var btns = Array.prototype.slice.call(document.querySelectorAll('.lang__btn'));
  if (!btns.length) return;

  function apply(lang) {
    var root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    Array.prototype.forEach.call(document.querySelectorAll('[data-ar]'), function (el) {
      if (el.dataset.en === undefined) el.dataset.en = el.textContent;
      el.textContent = lang === 'ar' ? el.dataset.ar : el.dataset.en;
    });
    btns.forEach(function (b) {
      var on = b.getAttribute('data-lang') === lang;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    try { sessionStorage.setItem('rt-lang', lang); } catch (e) {}
    document.dispatchEvent(new CustomEvent('rt:lang', { detail: { lang: lang } }));
  }

  btns.forEach(function (b) {
    b.addEventListener('click', function () { apply(b.getAttribute('data-lang')); });
  });

  var saved = null;
  try { saved = sessionStorage.getItem('rt-lang'); } catch (e) {}
  if (saved === 'ar') apply('ar');
})();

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

/* ===================================================================
   04 · HERO GLOBE — raw WebGL, no libraries, no network
   =================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('hero-globe');
  if (!canvas) return;

  var reduced = window.RT && window.RT.reduced;
  var gl = null;
  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: 'low-power' }) ||
         canvas.getContext('experimental-webgl', { alpha: true, antialias: true });
  } catch (e) { gl = null; }
  if (!gl) { canvas.style.display = 'none'; return; }

  var VS = [
    'attribute vec3 aPos;',
    'attribute float aHot;',
    'uniform mat4 uProj;',
    'uniform mat4 uView;',
    'uniform float uDpr;',
    'uniform float uSize;',
    'varying float vHot;',
    'varying float vDepth;',
    'void main(){',
    '  vec4 mv = uView * vec4(aPos, 1.0);',
    '  gl_Position = uProj * mv;',
    '  vDepth = clamp((-mv.z - 1.6) / 2.4, 0.0, 1.0);',
    '  float s = (1.0 + aHot * 2.2) * uSize * uDpr * (1.0 - vDepth * 0.42);',
    '  gl_PointSize = max(s, 1.0);',
    '  vHot = aHot;',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'varying float vHot;',
    'varying float vDepth;',
    'uniform float uMode;',
    'void main(){',
    '  float a = 1.0;',
    '  if (uMode < 0.5) {',
    '    vec2 c = gl_PointCoord - vec2(0.5);',
    '    float d = length(c);',
    '    if (d > 0.5) discard;',
    '    a = smoothstep(0.5, 0.02, d);',
    '  }',
    '  vec3 base = mix(vec3(0.55, 0.58, 0.70), vec3(1.0, 0.23, 0.31), vHot);',
    '  vec3 cool = mix(base, vec3(0.49, 0.30, 1.0), step(0.88, vHot));',
    '  float fade = 1.0 - vDepth * 0.62;',
    '  gl_FragColor = vec4(cool, a * (0.34 + vHot * 0.66) * fade);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      if (window.console) console.warn('[globe] shader', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  var vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) { canvas.style.display = 'none'; return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.style.display = 'none'; return; }
  gl.useProgram(prog);

  var aPos = gl.getAttribLocation(prog, 'aPos');
  var aHot = gl.getAttribLocation(prog, 'aHot');
  var uProj = gl.getUniformLocation(prog, 'uProj');
  var uView = gl.getUniformLocation(prog, 'uView');
  var uDpr = gl.getUniformLocation(prog, 'uDpr');
  var uSize = gl.getUniformLocation(prog, 'uSize');
  var uMode = gl.getUniformLocation(prog, 'uMode');

  /* ---------- geometry: point sphere + grid lines ---------- */
  var pts = [], linePts = [];

  function buildSphere(n, radius) {
    var ga = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < n; i++) {
      var y = 1 - (i / (n - 1)) * 2;
      var r = Math.sqrt(Math.max(0, 1 - y * y));
      var th = ga * i;
      var hot = Math.random() < 0.14 ? 1 : (Math.random() < 0.34 ? 0.45 : 0.12);
      pts.push([Math.cos(th) * r * radius, y * radius, Math.sin(th) * r * radius, hot]);
    }
  }

  function pushLine(a, b, hot) {
    linePts.push([a[0], a[1], a[2], hot], [b[0], b[1], b[2], hot]);
  }

  function ring(axis, angle, radius, segs, hot) {
    var prev = null;
    for (var i = 0; i <= segs; i++) {
      var t = (i / segs) * Math.PI * 2;
      var p;
      if (axis === 'y') p = [Math.cos(t) * Math.cos(angle) * radius, Math.sin(angle) * radius, Math.sin(t) * Math.cos(angle) * radius];
      else if (axis === 'x') p = [Math.sin(angle) * radius, Math.cos(t) * Math.cos(angle) * radius, Math.sin(t) * Math.cos(angle) * radius];
      else p = [Math.cos(t) * Math.cos(angle) * radius, Math.sin(t) * Math.cos(angle) * radius, Math.sin(angle) * radius];
      if (prev) pushLine(prev, p, hot);
      prev = p;
    }
  }

  function slerp(a, b, t) {
    var dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    dot = Math.max(-1, Math.min(1, dot));
    var th = Math.acos(dot), s = Math.sin(th) || 1e-6;
    var w1 = Math.sin((1 - t) * th) / s, w2 = Math.sin(t * th) / s;
    return [a[0] * w1 + b[0] * w2, a[1] * w1 + b[1] * w2, a[2] * w1 + b[2] * w2];
  }

  function buildArc(a, b, radius, steps, hot) {
    var pa = [a[0] * radius, a[1] * radius, a[2] * radius];
    var pb = [b[0] * radius, b[1] * radius, b[2] * radius];
    var prev = null;
    for (var i = 0; i <= steps; i++) {
      var p = slerp(pa, pb, i / steps);
      var lift = 1 + 0.11 * Math.sin(Math.PI * (i / steps));
      var v = [p[0] * lift, p[1] * lift, p[2] * lift];
      if (prev) pushLine(prev, v, hot);
      prev = v;
    }
  }

  function randDir() {
    var u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    return [Math.cos(th) * r, u, Math.sin(th) * r];
  }

  var wide = window.innerWidth > 900;
  buildSphere(wide ? 900 : 420, 1);

  var gridHot = 0.42;
  [-60, -30, 0, 30, 60].forEach(function (lat) { ring('y', lat * Math.PI / 180, 1, wide ? 84 : 48, gridHot); });
  [0, 30, 60, 90, 120, 150].forEach(function (lon) { ring('z', lon * Math.PI / 180, 1, wide ? 84 : 48, gridHot); });
  for (var k = 0; k < (wide ? 7 : 4); k++) buildArc(randDir(), randDir(), 1.004, wide ? 54 : 34, 0.95);

  function toArray(list) {
    var a = new Float32Array(list.length * 4);
    for (var i = 0; i < list.length; i++) {
      a[i * 4] = list[i][0]; a[i * 4 + 1] = list[i][1];
      a[i * 4 + 2] = list[i][2]; a[i * 4 + 3] = list[i][3];
    }
    return a;
  }

  var data = toArray(pts);
  var ldata = toArray(linePts);

  function bindBuf(arr) {
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aHot);
    gl.vertexAttribPointer(aHot, 1, gl.FLOAT, false, 16, 12);
    return buf;
  }

  var pointBuf = bindBuf(data);
  var lineBuf = bindBuf(ldata);

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  /* ---------- matrices ---------- */
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); }
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); }
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        var s = 0;
        for (var n = 0; n < 4; n++) s += a[n * 4 + j] * b[i * 4 + n];
        o[i * 4 + j] = s;
      }
    }
    return o;
  }
  function translateZ(z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, z, 1]); }

  /* ---------- sizing + state ---------- */
  var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  var W = 1, H = 1, visible = true, running = true;

  function size() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  size();
  var rz;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(size, 160); });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0.02 }).observe(canvas);
  }
  document.addEventListener('visibilitychange', function () { running = !document.hidden; });

  var yaw = 0.4, pitch = -0.18, tYaw = 0, tPitch = 0, scrollBoost = 0;
  window.addEventListener('pointermove', function (e) {
    if (window.RT && window.RT.coarse) return;
    tYaw = (e.clientX / window.innerWidth - 0.5) * 0.55;
    tPitch = (e.clientY / window.innerHeight - 0.5) * 0.32;
  }, { passive: true });

  var lastScroll = window.scrollY;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    scrollBoost += (y - lastScroll) * 0.0022;
    lastScroll = y;
  }, { passive: true });

  var started = false;

  function draw(now) {
    now = now || 0;
    if (visible && running) {
      yaw += 0.0016 + scrollBoost * 0.02;
      scrollBoost *= 0.9;
      pitch += ((tPitch - pitch) * 0.045);
      var view = mul(rotX(pitch), mul(rotY(yaw + tYaw), translateZ(-2.85)));
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix4fv(uProj, false, perspective(0.95, W / H, 0.1, 12));
      gl.uniformMatrix4fv(uView, false, view);
      gl.uniform1f(uDpr, dpr);
      gl.uniform1f(uSize, W < 520 ? 2.4 : 3.2);
      gl.uniform1f(uMode, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(aHot, 1, gl.FLOAT, false, 16, 12);
      gl.drawArrays(gl.POINTS, 0, data.length / 4);
      gl.uniform1f(uMode, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(aHot, 1, gl.FLOAT, false, 16, 12);
      gl.drawArrays(gl.LINES, 0, ldata.length / 4);
      if (!started) { started = true; canvas.classList.add('is-on'); }
    }
    requestAnimationFrame(draw);
  }

  if (reduced) {
    draw(0);
    canvas.classList.add('is-on');
    return;
  }
  requestAnimationFrame(draw);
})();

/* ===================================================================
   05 · CAMPAIGN — four hosts, four stages, one decision at a time
   =================================================================== */
(function () {
  'use strict';

  var root = document.getElementById('campaign');
  if (!root) return;

  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  var L = function (en, ar) { return window.RT.L(en, ar); };
  var reduced = window.RT.reduced;

  var HOSTS = {
    portal: { name: 'portal', ip: '10.10.1.20', zone: { en: 'DMZ', ar: 'DMZ' } },
    api: { name: 'admin-api', ip: '10.10.4.11', zone: { en: 'internal', ar: 'شبكة داخلية' } },
    share: { name: 'fileshare', ip: '10.10.6.30', zone: { en: 'internal', ar: 'شبكة داخلية' } },
    dc: { name: 'dc-01', ip: '10.10.9.5', zone: { en: 'crown jewels', ar: 'الأصول الحرجة' } }
  };

  var STAGES = [
    {
      host: 'portal',
      title: { en: 'Foothold on the portal', ar: 'موطئ قدم على الـ portal' },
      desc: {
        en: 'The login form pastes the email field straight into its query. One crafted string returns every row in the users table, and the first row belongs to an administrator.',
        ar: 'فورم الدخول بيحط الإيميل جوه الاستعلام على طول. نص واحد بيرجّع كل صفوف جدول المستخدمين، وأول صف بيبقى حساب أدمن.'
      },
      action: { en: 'Exploit the login', ar: 'استغل صفحة الدخول' },
      tech: 'T1190 · Exploit Public-Facing Application',
      tactic: { en: 'TA0001 · Initial Access', ar: 'TA0001 · Initial Access' },
      sev: 'CRITICAL',
      atk: [
        ['POST', '/login · 1 request', '/login · طلب واحد'],
        ['rows', '1,284 accounts readable', '1,284 حساب مقروء'],
        ['session', 'role = admin', 'role = admin']
      ],
      def: [
        ['rule', 'WEB-SQLI-01 fired', 'WEB-SQLI-01 اشتغلت'],
        ['sensor', 'WAF at the edge', 'WAF على الحافة'],
        ['gap', 'alert queued, nobody assigned', 'الإنذار اتسجل، مفيش حد مسؤول']
      ],
      detected: true,
      rule: 'WEB-SQLI-01',
      sevClass: 'is-crit',
      records: 1284
    },
    {
      host: 'api',
      title: { en: 'Pivot to the admin API', ar: 'التحرك لـ admin API' },
      desc: {
        en: 'The portal config holds a service token for the internal admin API. The token never expires, and the API never checks where the request came from.',
        ar: 'إعدادات الـ portal فيها service token للـ admin API الداخلي. التوكن مش بينتهي، والـ API مش بيتأكد الطلب جاي منين.'
      },
      action: { en: 'Reuse the service token', ar: 'أعد استخدام التوكن' },
      tech: 'T1078 · Valid Accounts',
      tactic: { en: 'TA0008 · Lateral Movement', ar: 'TA0008 · Lateral Movement' },
      sev: 'HIGH',
      atk: [
        ['token', 'svc-portal · scope admin', 'svc-portal · صلاحية admin'],
        ['GET', '/internal/users?limit=all', '/internal/users?limit=all'],
        ['result', '200 OK · full export', '200 OK · تصدير كامل']
      ],
      def: [
        ['rule', 'no rule matched', 'مفيش قاعدة اتطابقت'],
        ['sensor', 'no east-west telemetry', 'مفيش رصد للحركة الداخلية'],
        ['gap', 'API audit log never shipped to the SIEM', 'سجل الـ API عمره ما اتبعت للـ SIEM']
      ],
      detected: false,
      rule: null,
      sevClass: 'is-miss',
      records: 1284
    },
    {
      host: 'share',
      title: { en: 'Collect from the file share', ar: 'جمع الملفات من الـ share' },
      desc: {
        en: 'The API host can read the finance share. Nine months of invoices and a payroll extract leave the network as one archive, over the same protocol the business uses every day.',
        ar: 'جهاز الـ API بيقرا share المالية. تسع شهور فواتير وملف رواتب بيخرجوا من الشبكة في أرشيف واحد، على نفس البروتوكول اللي البيزنس بيستخدمه كل يوم.'
      },
      action: { en: 'Pull the finance share', ar: 'اسحب share المالية' },
      tech: 'T1135 · Network Share Discovery',
      tactic: { en: 'TA0009 · Collection', ar: 'TA0009 · Collection' },
      sev: 'HIGH',
      atk: [
        ['SMB', '//fileshare/finance', '//fileshare/finance'],
        ['files', '2,140 documents read', '2,140 ملف اتقروا'],
        ['egress', '480 MB archive', 'أرشيف 480 MB']
      ],
      def: [
        ['rule', 'EDR-FILE-07 fired', 'EDR-FILE-07 اشتغلت'],
        ['sensor', 'EDR agent on fileshare', 'EDR على fileshare'],
        ['note', 'mass read plus archive in 90 s', 'قراءة جماعية وأرشيف في 90 ثانية']
      ],
      detected: true,
      rule: 'EDR-FILE-07',
      sevClass: 'is-crit',
      records: 2140
    },
    {
      host: 'dc',
      title: { en: 'Domain admin on dc-01', ar: 'Domain admin على dc-01' },
      desc: {
        en: 'Cached domain credentials on the file server open the domain controller. Every account, every workstation and the backup catalogue are now inside the blast radius.',
        ar: 'بيانات الدومين المخزنة مؤقتاً على الـ file server بتفتح الـ domain controller. كل حساب، كل جهاز، وفهرس الباكاب بقوا جوه نطاق الضرر.'
      },
      action: { en: 'Dump cached credentials', ar: 'اسحب بيانات الدومين' },
      tech: 'T1003.003 · OS Credential Dumping',
      tactic: { en: 'TA0006 · Credential Access', ar: 'TA0006 · Credential Access' },
      sev: 'CRITICAL',
      atk: [
        ['lsass', 'dump accepted', 'تم سحب الذاكرة'],
        ['dc-01', 'DA session', 'جلسة domain admin'],
        ['impact', 'domain-wide reach', 'وصول لكل الدومين']
      ],
      def: [
        ['rule', 'DC-AUDIT-11 (delayed)', 'DC-AUDIT-11 (متأخر)'],
        ['sensor', 'domain controller event log, 15 min lag', 'سجل الـ DC، تأخير 15 دقيقة'],
        ['note', 'detected after the fact', 'الكشف جه بعد ما حصل']
      ],
      detected: true,
      rule: 'DC-AUDIT-11',
      sevClass: 'is-crit',
      records: 12400
    }
  ];

  var st = {
    i: 0,
    hosts: { portal: 'clean', api: 'clean', share: 'clean', dc: 'clean' },
    done: false,
    blocked: false,
    blockedHost: null,
    detections: 0,
    events: [],
    quarantined: [],
    firstDetectionAt: null,
    firstQuarantineAt: null,
    records: 0,
    ran: 0
  };
  window.RT.campaign = { state: st, stages: STAGES, hosts: HOSTS };

  var el = {
    title: $('#stage-title'), desc: $('#stage-desc'), kicker: $('#stage-kicker'),
    host: $('#stage-host'), tech: $('#stage-tech'), tactic: $('#stage-tactic'),
    det: $('#stage-det'), sev: $('#stage-sev'), run: $('#stage-run'), reset: $('#stage-reset'),
    result: $('#stage-result'), atk: $('#ev-attacker'), def: $('#ev-defender'),
    chain: $('#chain-list'), verdict: $('#camp-verdict'), vStamp: $('#verdict-stamp'),
    vLine: $('#verdict-line'), vFacts: $('#verdict-facts'),
    clock: $('#sc-clock'), hosts: $('#sc-hosts'), detc: $('#sc-det'), mttr: $('#sc-mttr'),
    vScore: $('#sc-verdict'), count: $('#map-count'), mapState: $('#map-state'),
    hint: $('#map-hint'), purpleChip: $('#purple-chip'), report: $('#verdict-report')
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function stampNow() { return window.RT.clock.stamp(); }

  /* ---------- rendering ---------- */
  function renderHosts() {
    $$('.hnode').forEach(function (n) {
      var key = n.getAttribute('data-host');
      var s = st.hosts[key];
      n.classList.toggle('is-compromised', s === 'compromised');
      n.classList.toggle('is-quarantined', s === 'quarantined');
      var lab = n.querySelector('[data-nodestate]');
      if (lab) lab.textContent = s === 'compromised' ? L('compromised', 'مخترق')
        : s === 'quarantined' ? L('isolated', 'معزول')
        : L('clean', 'سليم');
    });
    var n = Object.keys(st.hosts).filter(function (k) { return st.hosts[k] === 'compromised'; }).length;
    if (el.count) el.count.textContent = '\u2066' + n + ' / 4\u2069 ' + L('compromised', 'مخترق');
  }

  function renderLinks() {
    var links = [$('#lnk-1'), $('#lnk-2'), $('#lnk-3')];
    links.forEach(function (p, idx) {
      if (!p) return;
      var done = st.ran > idx + 1;
      var active = st.ran === idx + 1 && !st.done && !st.blocked;
      p.classList.toggle('is-done', done);
      p.classList.toggle('is-active', active);
    });
    var activeLink = links[st.ran - 1];
    movePacket(activeLink && !st.done && !st.blocked ? activeLink : null);
  }

  var pkt = $('#pkt'), pktT = 0, pktRaf = 0;
  function movePacket(path) {
    if (!pkt) return;
    if (!path) { pkt.setAttribute('opacity', '0'); if (pktRaf) cancelAnimationFrame(pktRaf); pktRaf = 0; return; }
    var len = 0;
    try { len = path.getTotalLength(); } catch (e) { len = 0; }
    if (!len) return;
    pkt.setAttribute('opacity', '1');
    if (reduced) {
      var p0 = path.getPointAtLength(len * 0.55);
      pkt.setAttribute('cx', p0.x); pkt.setAttribute('cy', p0.y);
      return;
    }
    if (pktRaf) return;
    (function loop() {
      pktT = (pktT + 0.0055) % 1;
      var p = path.getPointAtLength(len * pktT);
      pkt.setAttribute('cx', p.x); pkt.setAttribute('cy', p.y);
      pktRaf = requestAnimationFrame(loop);
    })();
  }

  function renderStage() {
    if (el.mapState) {
      el.mapState.textContent = st.done ? L('chain complete', 'السلسلة اكتملت')
        : st.blocked ? L('contained', 'اتحاصرت')
        : st.ran ? L('chain advancing', 'السلسلة شغالة')
        : L('attacker idle', 'المهاجم مستني');
      el.mapState.classList.toggle('is-hot', st.ran > 0 && !st.blocked && !st.done);
    }
    var finished = st.i >= STAGES.length;
    var s = STAGES[finished ? STAGES.length - 1 : st.i];
    if (finished) {
      el.run.disabled = true;
      el.run.textContent = st.blocked ? L('Chain contained', 'السلسلة اتحاصرت') : L('Chain complete', 'السلسلة اكتملت');
      $$('.hnode').forEach(function (n) { n.classList.remove('is-target'); });
    }
    el.kicker.textContent = L('STAGE ', 'المرحلة ') + '\u2066' + pad(Math.min(st.i + 1, 4)) + ' / 04\u2069';
    el.title.textContent = L(s.title.en, s.title.ar);
    el.desc.textContent = L(s.desc.en, s.desc.ar);
    el.host.textContent = '\u2066' + HOSTS[s.host].name + ' · ' + HOSTS[s.host].ip + '\u2069';
    el.tech.textContent = s.tech;
    el.tactic.textContent = L(s.tactic.en, s.tactic.ar);
    el.sev.textContent = s.sev;
    el.sev.className = 'chip ' + (s.sev === 'CRITICAL' ? 'chip--crit' : 'chip--high');
    el.det.textContent = st.i === 0 && !st.ran ? L('no telemetry yet', 'مفيش رصد لسه') : (s.detected ? L('yes · ' + s.rule, 'أيوه · ' + s.rule) : L('missed · no rule', 'فات · مفيش قاعدة'));
    el.run.textContent = L(s.action.en, s.action.ar);
    el.run.disabled = false;
    $$('.hnode').forEach(function (n) {
      n.classList.toggle('is-target', n.getAttribute('data-host') === s.host && !st.done && !st.blocked);
    });
  }

  function renderChain() {
    if (!el.chain) return;
    el.chain.innerHTML = '';
    STAGES.forEach(function (s, idx) {
      var li = document.createElement('li');
      var done = idx < st.ran;
      var now = idx === st.i && !st.done;
      li.className = done ? 'is-done' : now ? 'is-now' : '';
      if (st.blocked && idx === st.i) li.className = 'is-blocked';
      var b = document.createElement('i');
      li.appendChild(b);
      var span = document.createElement('span');
      var label = L(s.title.en, s.title.ar);
      span.textContent = '\u2066' + pad(idx + 1) + ' · ' + HOSTS[s.host].name + '\u2069 · ' + label;
      li.appendChild(span);
      el.chain.appendChild(li);
    });
  }

  function renderScore() {
    var n = Object.keys(st.hosts).filter(function (k) { return st.hosts[k] === 'compromised'; }).length;
    if (el.hosts) el.hosts.innerHTML = n + '<i>/4</i>';
    if (el.detc) el.detc.innerHTML = st.detections + '<i>/4</i>';
    if (el.mttr) {
      var m = '—';
      if (st.firstDetectionAt !== null && st.firstQuarantineAt !== null) {
        m = window.RT.fmtDuration(st.firstQuarantineAt - st.firstDetectionAt);
      } else if (st.firstDetectionAt !== null) {
        m = L('open', 'مفتوح');
      }
      el.mttr.textContent = m;
    }
    var verdict, cls;
    if (st.blocked) { verdict = L('contained', 'اتحاصرت'); cls = 'is-good'; }
    else if (st.done) { verdict = L('total compromise', 'اختراق كامل'); cls = 'is-bad'; }
    else if (st.ran) { verdict = L('in progress', 'جارية'); cls = 'is-mid'; }
    else { verdict = L('not started', 'لم تبدأ'); cls = ''; }
    if (el.vScore) { el.vScore.textContent = verdict; el.vScore.className = 'score__verdict ' + cls; }
  }

  function renderVerdict() {
    if (!el.verdict) return;
    if (!st.done && !st.blocked) { el.verdict.hidden = true; return; }
    el.verdict.hidden = false;
    var n = Object.keys(st.hosts).filter(function (k) { return st.hosts[k] === 'compromised'; }).length;
    el.verdict.classList.toggle('is-good', st.blocked);
    el.vStamp.textContent = st.blocked ? L('CONTAINED', 'اتحاصرت') : L('TOTAL COMPROMISE', 'اختراق كامل');
    el.vLine.textContent = st.blocked
      ? L('The chain stopped at ' + HOSTS[st.blockedHost].name + '. Isolation cut the path before the next host was reachable, and the domain stayed out of reach.',
          'السلسلة وقفت عند ' + HOSTS[st.blockedHost].name + '. العزل قطع الطريق قبل ما الجهاز اللي بعده يبقى متاح، والدومين فضل بعيد.')
      : L('All four hosts fell. The engagement ended with domain admin, no containment action, and ' + st.records.toLocaleString('en-US') + ' records reachable from one login form.',
          'الأربع أجهزة وقعت. العملية خلصت بـ domain admin، من غير أي إجراء احتواء، و' + st.records.toLocaleString('en-US') + ' سجل متاح من فورم دخول واحد.');
    el.vFacts.innerHTML = '';
    [
      [L('hosts compromised', 'أجهزة مخترقة'), n + ' / 4'],
      [L('detections raised', 'إنذارات'), st.detections + ' / 4'],
      [L('time to respond', 'زمن الاستجابة'), (st.firstQuarantineAt !== null && st.firstDetectionAt !== null) ? window.RT.fmtDuration(st.firstQuarantineAt - st.firstDetectionAt) : L('never', 'أبداً')],
      [L('engagement time', 'مدة العملية'), window.RT.clock.stamp()],
      [L('records reachable', 'سجلات متاحة'), st.records.toLocaleString('en-US')]
    ].forEach(function (row) {
      var li = document.createElement('li');
      var a = document.createElement('span'); a.textContent = row[0];
      var b = document.createElement('b'); b.textContent = row[1];
      li.appendChild(a); li.appendChild(b);
      el.vFacts.appendChild(li);
    });
  }

  function renderAll() { renderHosts(); renderLinks(); renderStage(); renderChain(); renderScore(); renderVerdict(); }

  /* ---------- stage execution ---------- */
  function blockedBy(host) {
    return st.hosts[host] === 'quarantined';
  }

  function runStage() {
    if (st.done || st.blocked) return;
    var s = STAGES[st.i];
    if (!window.RT.clock.running) window.RT.clock.start();

    if (blockedBy(s.host) || (st.i > 0 && blockedBy(STAGES[st.i - 1].host))) {
      var h = blockedBy(s.host) ? s.host : STAGES[st.i - 1].host;
      st.blocked = true;
      st.blockedHost = h;
      st.done = true;
      window.RT.bus.emit('campaign:blocked', { host: h, stamp: stampNow(), stage: st.i });
      window.RT.bus.emit('campaign:end', { verdict: 'contained', stamp: stampNow() });
      renderAll();
      window.RT.sound.ok();
      return;
    }

    st.ran = st.i + 1;
    st.hosts[s.host] = 'compromised';
    st.records += s.records;
    if (s.detected) {
      st.detections++;
      if (!st.firstDetectionAt) st.firstDetectionAt = window.RT.clock.ms();
    }

    el.result.hidden = false;
    el.atk.innerHTML = '';
    el.def.innerHTML = '';
    s.atk.forEach(function (r) { addRow(el.atk, r[0], L(r[1], r[2])); });
    s.def.forEach(function (r) { addRow(el.def, r[0], L(r[1], r[2])); });

    st.events.push({
      stamp: stampNow(),
      stage: st.i + 1,
      host: s.host,
      label: L(s.title.en, s.title.ar),
      detected: s.detected,
      rule: s.rule
    });

    window.RT.bus.emit('campaign:stage', {
      index: st.i, host: s.host, stage: s, stamp: stampNow(),
      detected: s.detected, rule: s.rule, sevClass: s.sevClass
    });
    window.RT.sound.alarm();

    st.i++;
    if (st.i >= STAGES.length) {
      st.done = true;
      window.RT.bus.emit('campaign:end', { verdict: 'compromise', stamp: stampNow() });
      window.RT.sound.alarm();
    }
    renderAll();
  }

  function addRow(ul, k, v) {
    var li = document.createElement('li');
    var a = document.createElement('span'); a.textContent = k;
    var b = document.createElement('span'); b.textContent = v;
    li.appendChild(a); li.appendChild(b);
    ul.appendChild(li);
  }

  /* ---------- events ---------- */
  el.run.addEventListener('click', runStage);

  if (el.reset) {
    el.reset.hidden = false;
    el.reset.addEventListener('click', function () { resetCampaign(true); });
  }

  window.RT.bus.on('blue:quarantine', function (d) {
    if (!d || !d.host) return;
    st.hosts[d.host] = 'quarantined';
    if (st.firstQuarantineAt === null) st.firstQuarantineAt = window.RT.clock.ms();
    if (!st.done && !st.blocked) {
      var next = STAGES[st.i];
      var prev = st.i > 0 ? STAGES[st.i - 1] : null;
      if (next && (next.host === d.host || (prev && prev.host === d.host))) {
        st.blocked = true;
        st.blockedHost = d.host;
        st.done = true;
        window.RT.bus.emit('campaign:blocked', { host: d.host, stamp: stampNow(), stage: st.i });
        window.RT.bus.emit('campaign:end', { verdict: 'contained', stamp: stampNow() });
      }
    }
    renderAll();
  });

  window.RT.bus.on('rt:lang', function () { renderAll(); });

  function resetCampaign(notify) {
    st.i = 0; st.done = false; st.blocked = false; st.blockedHost = null;
    st.hosts = { portal: 'clean', api: 'clean', share: 'clean', dc: 'clean' };
    st.detections = 0; st.events = []; st.quarantined = [];
    st.firstDetectionAt = null; st.firstQuarantineAt = null; st.records = 0; st.ran = 0;
    window.RT.clock.reset();
    el.result.hidden = true;
    if (el.clock) el.clock.textContent = 't+00:00';
    renderAll();
    window.RT.bus.emit('campaign:reset', {});
    if (notify) window.RT.toast(L('Campaign reset', 'تم تصفير الـ campaign'));
  }
  window.RT.campaign.reset = resetCampaign;

  /* ---------- host inspection ---------- */
  $$('.hnode').forEach(function (n) {
    n.addEventListener('click', function () {
      var key = n.getAttribute('data-host');
      var h = HOSTS[key], s = st.hosts[key];
      window.RT.toast(h.name + ' · ' + h.ip + ' · ' + L(h.zone.en, h.zone.ar) + ' · ' + (
        s === 'compromised' ? L('compromised', 'مخترق') : s === 'quarantined' ? L('isolated by EDR', 'معزول بـ EDR') : L('clean', 'سليم')));
      window.RT.sound.tick();
    });
  });

  /* ---------- clock ---------- */
  setInterval(function () {
    if (!window.RT.clock.running) return;
    if (el.clock) el.clock.textContent = window.RT.clock.stamp();
  }, 1000);

  /* ---------- purple ---------- */
  function syncPurple() {
    var on = document.documentElement.getAttribute('data-purple') === 'on';
    if (el.purpleChip) el.purpleChip.hidden = !on;
  }
  window.RT.bus.on('purple:change', syncPurple);
  syncPurple();

  renderAll();
})();

/* ===================================================================
   06 · BLUE OPS — SIEM feed, EDR isolation, containment timeline
   =================================================================== */
(function () {
  'use strict';

  var soc = document.getElementById('soc');
  if (!soc) return;

  var $ = function (s, r) { return (r || soc).querySelector(s); };
  var L = function (en, ar) { return window.RT.L(en, ar); };

  var feed = $('#soc-feed'), hostsUl = $('#soc-hosts'), tl = $('#soc-timeline');
  var note = $('#soc-note'), tag = $('#soc-tag');
  var camp = window.RT.campaign;
  if (!camp) return;
  var HOSTS = camp.hosts, STAGES = camp.stages;

  var alerts = 0, isoCount = 0, hostState = { portal: 'clean', api: 'clean', share: 'clean', dc: 'clean' };

  function stampNow() { return window.RT.clock.stamp(); }
  function clearIdle(list, keepFirst) {
    var idle = list.querySelector('.soc__idle');
    if (idle) idle.remove();
  }

  function renderHosts() {
    hostsUl.innerHTML = '';
    Object.keys(HOSTS).forEach(function (key) {
      var h = HOSTS[key], s = hostState[key];
      var li = document.createElement('li');
      li.className = 'soc__host' + (s === 'compromised' ? ' is-compromised' : s === 'quarantined' ? ' is-quarantined' : '');
      li.setAttribute('data-host', key);

      var name = document.createElement('span');
      name.className = 'soc__host-name';
      var dot = document.createElement('i');
      name.appendChild(dot);
      name.appendChild(document.createTextNode(h.name));

      var sub = document.createElement('span');
      sub.className = 'soc__host-sub';
      sub.textContent = h.ip + ' · ' + (s === 'compromised' ? L('compromised', 'مخترق')
        : s === 'quarantined' ? L('network isolated', 'معزول عن الشبكة')
        : L('agent healthy', 'الوكيل سليم'));

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'soc__iso';
      btn.setAttribute('data-iso', key);
      if (s === 'quarantined') { btn.textContent = L('isolated', 'معزول'); btn.disabled = true; }
      else btn.textContent = L('isolate', 'اعزل');

      li.appendChild(name); li.appendChild(sub); li.appendChild(btn);
      hostsUl.appendChild(li);
    });
  }

  function addAlert(d) {
    clearIdle(feed);
    var li = document.createElement('li');
    var detected = d.detected;
    li.className = 'soc__alert ' + (detected ? (d.sevClass || 'is-high') : 'is-miss');
    var t = document.createElement('i'); t.textContent = d.stamp;
    var tagEl = document.createElement('span');
    tagEl.className = 'tag';
    tagEl.textContent = detected ? (d.rule || 'alert') : L('no alert', 'مفيش إنذار');
    var body = document.createElement('b');
    body.textContent = detected
      ? HOSTS[d.host].name + ' · ' + L(d.stage.title.en, d.stage.title.ar)
      : HOSTS[d.host].name + ' · ' + L('activity not covered by any rule', 'نشاط مفيش قاعدة بتغطيه');
    li.appendChild(t); li.appendChild(tagEl); li.appendChild(body);
    feed.appendChild(li);
    feed.scrollTop = feed.scrollHeight;
    if (detected) alerts++;
  }

  function addTimeline(who, text) {
    clearIdle(tl);
    var li = document.createElement('li');
    var t = document.createElement('i'); t.textContent = stampNow();
    var w = document.createElement('span'); w.className = 'who ' + (who === 'red' ? 'who--red' : 'who--blue');
    w.textContent = who === 'red' ? L('attacker', 'المهاجم') : L('defender', 'الدفاع');
    var b = document.createElement('b'); b.textContent = text;
    li.appendChild(t); li.appendChild(w); li.appendChild(b);
    tl.appendChild(li);
    tl.scrollTop = tl.scrollHeight;
  }

  function updateNote() {
    if (!note) return;
    var compromised = Object.keys(hostState).filter(function (k) { return hostState[k] === 'compromised'; }).length;
    var isolated = Object.keys(hostState).filter(function (k) { return hostState[k] === 'quarantined'; }).length;
    if (tag) {
      tag.textContent = L('listening', 'بيسمع') + ' · ' + L('4 sensors', '4 حساسات') + ' · ' + alerts + ' ' + L('alerts', 'إنذار');
    }
    if (compromised && !isolated) {
      note.classList.add('is-warn');
      note.textContent = L(
        compromised + ' host' + (compromised > 1 ? 's' : '') + ' compromised and nothing isolated. The chain keeps moving while the clock runs: an alert that nobody acts on is just a log line.',
        compromised + ' جهاز مخترق ومفيش حاجة معزولة. السلسلة بتكمل والوقت بيمشي: إنذار محدش اتحرك عليه هو مجرد سطر في اللوج.'
      );
    } else if (isolated) {
      note.classList.remove('is-warn');
      note.textContent = L(
        'Isolation applied to ' + isolated + ' host' + (isolated > 1 ? 's' : '') + '. Every host behind an isolated one becomes unreachable to the attacker, which is how a chain gets cut instead of reported.',
        'تم عزل ' + isolated + ' جهاز. أي جهاز ورا المعزول بيبقى بعيد عن المهاجم، وده اللي بيقطع السلسلة بدل ما يكتب عنها تقرير.'
      );
    } else {
      note.classList.remove('is-warn');
      note.textContent = L(
        'If the host that was detected is never isolated, the chain keeps moving and the clock keeps running. That is the difference between an incident that was handled and one that was accepted.',
        'لو مقفلتش الجهاز اللي اتكشف، السلسلة بتكمل والوقت بيكبر. ده الفرق بين حادثة اتحلت وحادثة اتقررت.'
      );
    }
  }

  function isolate(key) {
    if (hostState[key] === 'quarantined') return;
    hostState[key] = 'quarantined';
    isoCount++;
    renderHosts();
    addTimeline('blue', L('EDR isolation applied to ', 'تم عزل ') + HOSTS[key].name);
    window.RT.bus.emit('blue:quarantine', { host: key, stamp: stampNow() });
    window.RT.sound.ok();
    window.RT.toast(L('Isolated ', 'تم عزل ') + HOSTS[key].name);
    updateNote();
  }

  hostsUl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-iso]');
    if (!b || b.disabled) return;
    isolate(b.getAttribute('data-iso'));
  });

  window.RT.bus.on('campaign:stage', function (d) {
    if (!d) return;
    hostState[d.host] = 'compromised';
    renderHosts();
    addAlert(d);
    addTimeline('red', L('compromise on ', 'اختراق ') + HOSTS[d.host].name + ' · ' + L(d.stage.title.en, d.stage.title.ar));
    updateNote();
  });

  window.RT.bus.on('campaign:blocked', function (d) {
    if (!d) return;
    addTimeline('blue', L('pivot blocked at ', 'التحرك اتمنع عند ') + HOSTS[d.host].name);
    updateNote();
  });

  window.RT.bus.on('campaign:end', function (d) {
    if (!d) return;
    addTimeline('red', d.verdict === 'contained'
      ? L('engagement contained', 'العملية اتحاصرت')
      : L('engagement ended in full compromise', 'العملية خلصت باختراق كامل'));
    updateNote();
  });

  window.RT.bus.on('campaign:reset', function () {
    alerts = 0; isoCount = 0;
    hostState = { portal: 'clean', api: 'clean', share: 'clean', dc: 'clean' };
    renderHosts();
    feed.innerHTML = '<li class="soc__idle" id="soc-idle">' + L('no alerts · attacker idle', 'مفيش إنذارات · المهاجم مستني') + '</li>';
    tl.innerHTML = '<li class="soc__idle">' + L('t+00:00 · engagement not started', 't+00:00 · العملية لسه ما بدأتش') + '</li>';
    updateNote();
  });

  window.RT.bus.on('rt:lang', function () {
    renderHosts();
    // re-render timeline text is not stored per language; keep history, translate future rows
    updateNote();
  });

  renderHosts();
  updateNote();
})();

/* ===================================================================
   07 · REPORT — a real PDF built in the browser, no server, no library
   =================================================================== */
(function () {
  'use strict';

  var btn = document.getElementById('gen-pdf');
  if (!btn) return;

  var note = document.getElementById('gen-note');

  var fmtEl = document.getElementById('gen-format');
  var hashEl = document.getElementById('gen-hash');
  var srcEl = document.getElementById('gen-source');
  var sheetStamp = document.getElementById('sheet-stamp');
  var sheetRef = document.getElementById('sheet-ref');
  var fillBtn = document.getElementById('gen-fill');
  var L = function (en, ar) { return window.RT.L(en, ar); };

  /* ---------- text helpers ---------- */
  function ascii(s) {
    return String(s == null ? '' : s)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u00b7/g, '/')
      .replace(/\u00a3/g, 'GBP ')
      .replace(/\u2192/g, '->')
      .replace(/\u2026/g, '...')
      .replace(/[^\x20-\x7E\n]/g, '');
  }
  function esc(s) { return ascii(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  var PAGE_W = 612, PAGE_H = 792, M = 48, BODY_W = PAGE_W - M * 2;

  var INK = '0.10 0.10 0.12';
  var MUTE = '0.42 0.42 0.47';
  var ACCENT = '0.80 0.13 0.19';
  var RULE = '0.80 0.80 0.82';

  function Pdf() {
    this.pages = [];
    this.y = 0;
    this.newPage();
  }
  Pdf.prototype.newPage = function () {
    this.pages.push([]);
    this.y = M;
    return this;
  };
  Pdf.prototype.ops = function () { return this.pages[this.pages.length - 1]; };
  Pdf.prototype.text = function (x, y, size, font, str, color) {
    this.ops().push('q ' + (color || INK) + ' rg BT /' + font + ' ' + size + ' Tf 1 0 0 1 ' +
      x.toFixed(2) + ' ' + (PAGE_H - y).toFixed(2) + ' Tm (' + esc(str) + ') Tj ET Q');
  };
  Pdf.prototype.rect = function (x, y, w, h, color) {
    this.ops().push('q ' + color + ' rg ' + x.toFixed(2) + ' ' + (PAGE_H - y - h).toFixed(2) + ' ' +
      w.toFixed(2) + ' ' + h.toFixed(2) + ' re f Q');
  };
  Pdf.prototype.rule = function (x, y, w, color, thickness) {
    this.ops().push('q ' + (color || RULE) + ' RG ' + (thickness || 0.7) + ' w ' +
      x.toFixed(2) + ' ' + (PAGE_H - y).toFixed(2) + ' m ' + (x + w).toFixed(2) + ' ' +
      (PAGE_H - y).toFixed(2) + ' l S Q');
  };
  Pdf.prototype.space = function (h) { this.y += h; };
  Pdf.prototype.need = function (h) {
    if (this.y + h > PAGE_H - M - 26) this.newPage();
  };

  function wrap(str, chars) {
    var words = ascii(str).split(/\s+/), lines = [], line = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!line.length) line = w;
      else if ((line + ' ' + w).length <= chars) line += ' ' + w;
      else { lines.push(line); line = w; }
    }
    if (line.length) lines.push(line);
    return lines;
  }

  /* ---------- document content ---------- */
  function collect() {
    var camp = window.RT.campaign;
    var st = camp ? camp.state : null;
    var patches = [];
    Array.prototype.forEach.call(document.querySelectorAll('.patch'), function (p) {
      var state = p.querySelector('[data-patchstate]');
      patches.push({
        key: p.getAttribute('data-patch'),
        name: (p.querySelector('.patch__name') || {}).textContent || p.getAttribute('data-patch'),
        state: state ? state.textContent.trim().toUpperCase() : 'OPEN'
      });
    });
    var harden = document.getElementById('harden-score');
    var now = new Date();
    return {
      st: st,
      patches: patches,
      harden: harden ? harden.textContent.trim() : '42',
      date: now,
      ref: 'RT-2027-' + pad2(now.getDate()) + pad2(now.getMonth() + 1),
      clock: window.RT.clock.running ? window.RT.clock.stamp() : 't+00:00'
    };
  }

  var FINDINGS = [
    { id: 'VULN-01', name: 'SQL injection / login', sev: 'Critical', impact: 'Full user table, administrator session', fix: 'Parameterized queries, least-privilege DB user', key: 'sqli' },
    { id: 'VULN-02', name: 'Stored XSS / feedback', sev: 'High', impact: 'Script executes for every reader', fix: 'Output encoding, strict CSP, input allowlist', key: 'xss' },
    { id: 'VULN-03', name: 'IDOR / orders', sev: 'High', impact: 'Addresses, phone numbers, card fragments', fix: 'Server-side ownership check per object', key: 'idor' }
  ];

  function build(data) {
    var p = new Pdf();
    var st = data.st || { hosts: {}, detections: 0, records: 0, events: [], done: false, blocked: false };
    var compromised = Object.keys(st.hosts || {}).filter(function (k) { return st.hosts[k] === 'compromised'; }).length;
    var isolated = Object.keys(st.hosts || {}).filter(function (k) { return st.hosts[k] === 'quarantined'; }).length;
    var verdict = st.blocked ? 'CONTAINED' : (st.done ? 'TOTAL COMPROMISE' : (st.ran ? 'IN PROGRESS' : 'NOT RUN'));
    var body = [];

    /* ---- page 1 ---- */
    p.rect(0, 0, PAGE_W, 92, '0.06 0.06 0.07');
    p.text(M, 40, 8.5, 'F3', 'NILECART  /  SECURITY ENGAGEMENT REPORT', '0.85 0.85 0.88');
    p.text(M, 58, 20, 'F2', 'Adversary simulation, findings and remediation', '1 1 1');
    p.text(M, 76, 8.5, 'F3', 'REF ' + data.ref + '   ·   ' + data.date.toISOString().slice(0, 10) + '   ·   CLASSIFICATION: INTERNAL', '0.70 0.70 0.75');

    p.y = 122;
    p.text(M, p.y, 9, 'F2', 'PREPARED BY');
    p.text(M + 92, p.y, 9, 'F3', 'Youssef Mostafa / Cybersecurity Engineering, Cairo 2027');
    p.y += 14;
    p.text(M, p.y, 9, 'F2', 'SUBJECT');
    p.text(M + 92, p.y, 9, 'F3', 'portal.nilecart.test  (simulated retail portal, 4-host network)');
    p.y += 14;
    p.text(M, p.y, 9, 'F2', 'SCOPE');
    p.text(M + 92, p.y, 9, 'F3', 'Authorized lab exercise. No production systems were touched.');
    p.y += 22;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 20;

    p.text(M, p.y, 11, 'F2', '1.  Executive summary');
    p.y += 16;
    var ran = st.ran || 0;
    var det = st.detections || 0;
    var records = (st.records || 0).toLocaleString('en-US');
    var summary;
    if (!ran) {
      summary = 'The campaign was not run in this session, so this report records the pre-engagement posture rather than an intrusion narrative. '
        + 'Three vulnerability classes are open in a simulated retail portal: SQL injection in the login form, stored cross-site scripting in product feedback, '
        + 'and an object-reference flaw in order retrieval. Behind the portal, four hosts sit on one flat network segment, none of them tested in this session. '
        + 'Nothing here was run against production; the register below is the baseline the lab is designed to demonstrate.';
    } else {
      summary = 'This engagement exercised three vulnerability classes against a simulated retail portal. '
        + 'The visitor drove ' + ran + ' of 4 stages' + (ran === 4 ? ', from the login form through to the domain controller' : ' before the run ended') + '. ';
      if (ran >= 1) summary += 'It began with a SQL injection in the login form. ';
      if (ran >= 2) summary += 'A non-expiring service token carried it to the internal admin API. ';
      if (ran >= 3) summary += 'It then read ' + records + ' records from a file share. ';
      if (ran >= 4) summary += 'It ended with cached domain credentials on the domain controller. ';
      summary += 'Of the ' + ran + ' stage' + (ran === 1 ? '' : 's') + ' reached, ' + det + ' produced a usable detection and ' + isolated + ' '
        + (isolated === 1 ? 'host was' : 'hosts were') + ' isolated by the defending team. '
        + (st.blocked ? 'The chain was contained before it reached the crown jewels.' : 'No containment action stopped the chain.');
    }
    wrap(summary, 96).forEach(function (line) {
      p.need(14);
      p.text(M, p.y, 10, 'F1', line);
      p.y += 13.5;
    });
    p.y += 10;

    p.text(M, p.y, 11, 'F2', '2.  Engagement metrics');
    p.y += 16;
    var metrics = [
      ['Verdict', verdict],
      ['Hosts compromised', compromised + ' of 4'],
      ['Detections raised', (st.detections || 0) + ' of 4'],
      ['Hosts isolated', String(isolated)],
      ['Time to respond', (st.firstQuarantineAt !== null && st.firstDetectionAt !== null) ? window.RT.fmtDuration(st.firstQuarantineAt - st.firstDetectionAt) : 'not measured'],
      ['Engagement clock', data.clock],
      ['Records reachable', String(st.records || 0)],
      ['Hardening score after remediation', data.harden + ' / 100']
    ];
    metrics.forEach(function (m, i) {
      p.need(16);
      if (i % 2 === 0) p.rect(M, p.y - 9, BODY_W, 16, '0.96 0.96 0.97');
      p.text(M + 6, p.y, 9, 'F3', m[0]);
      p.text(M + 250, p.y, 9, 'F2', m[1]);
      p.y += 16;
    });
    p.y += 14;

    p.text(M, p.y, 11, 'F2', '3.  Findings register');
    p.y += 14;
    p.rule(M, p.y, BODY_W, INK, 0.9);
    p.y += 12;
    p.text(M, p.y, 8, 'F3', 'ID', MUTE);
    p.text(M + 62, p.y, 8, 'F3', 'FINDING', MUTE);
    p.text(M + 210, p.y, 8, 'F3', 'SEVERITY', MUTE);
    p.text(M + 286, p.y, 8, 'F3', 'IMPACT', MUTE);
    p.text(M + 430, p.y, 8, 'F3', 'STATUS', MUTE);
    p.y += 6;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 12;
    FINDINGS.forEach(function (f) {
      var patch = data.patches.filter(function (x) { return x.key === f.key; })[0];
      var status = patch && /PATCH|FIX|CLOSED/.test(patch.state) ? 'REMEDIATED' : 'OPEN';
      p.need(30);
      p.text(M, p.y, 9, 'F3', f.id);
      p.text(M + 62, p.y, 9, 'F2', f.name);
      p.text(M + 210, p.y, 9, 'F3', f.sev, f.sev === 'Critical' ? ACCENT : INK);
      wrap(f.impact, 26).forEach(function (line, i) {
        p.text(M + 286, p.y + i * 11, 8.5, 'F1', line);
      });
      p.text(M + 430, p.y, 9, 'F3', status, status === 'OPEN' ? ACCENT : INK);
      p.y += 30;
      p.rule(M, p.y - 12, BODY_W, '0.90 0.90 0.91');
    });

    /* ---- page 2 : rules of engagement, then the timeline ---- */
    p.newPage();
    p.y += 6;
    p.text(M, p.y, 11, 'F2', '4.  Rules of engagement');
    p.y += 16;
    [
      'Written authorization named the four simulated hosts, the test window and the emergency contact before any request was sent.',
      'Testing was limited to the mock application and its in-page network model. No traffic left the browser and no third-party system was addressed.',
      'Payload strings were abstracted on purpose: they demonstrate the class of defect without being reusable against a production system.',
      'Any real engagement stops the moment the agreed stop condition is met, and the client is told before the report is written.'
    ].forEach(function (line, i) {
      p.need(36);
      p.text(M, p.y, 8.5, 'F3', 'ROE-' + pad2(i + 1), ACCENT);
      wrap(line, 88).forEach(function (l) {
        p.text(M + 48, p.y, 9, 'F1', l);
        p.y += 11.5;
      });
      p.y += 5;
    });


    p.text(M, p.y, 11, 'F2', '5.  Evidence timeline');
    p.y += 8;
    p.text(M, p.y + 8, 8.5, 'F3', 'Reconstructed from the actions taken in the browser session. All times are relative to the first action.', MUTE);
    p.y += 30;

    var events = (st.events || []).slice();
    if (!events.length) {
      p.text(M, p.y, 9, 'F1', 'The campaign was not run in this session. Run the four stages to populate the timeline.');
      p.y += 18;
    } else {
      events.forEach(function (e) {
        p.need(34);
        p.text(M, p.y, 9, 'F3', e.stamp, ACCENT);
        p.text(M + 58, p.y, 9, 'F2', 'STAGE ' + pad2(e.stage) + '  ·  ' + (e.host || ''));
        p.y += 12;
        wrap(e.label, 92).forEach(function (line) {
          p.need(12);
          p.text(M + 58, p.y, 9, 'F1', line);
          p.y += 11.5;
        });
        p.text(M + 58, p.y, 8, 'F3', e.detected ? ('detected by ' + (e.rule || 'rule')) : 'no detection matched', e.detected ? MUTE : ACCENT);
        p.y += 18;
      });
    }

    p.y += 10;
    p.text(M, p.y, 11, 'F2', '6.  Detection coverage');
    p.y += 16;
    p.rule(M, p.y, BODY_W, INK, 0.9);
    p.y += 12;
    p.text(M, p.y, 8, 'F3', 'STAGE', MUTE);
    p.text(M + 92, p.y, 8, 'F3', 'HOST', MUTE);
    p.text(M + 190, p.y, 8, 'F3', 'RULE', MUTE);
    p.text(M + 300, p.y, 8, 'F3', 'OUTCOME', MUTE);
    p.y += 6;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 12;
    var stages = (window.RT.campaign && window.RT.campaign.stages) || [];
    stages.forEach(function (s, i) {
      p.need(20);
      p.text(M, p.y, 9, 'F3', 'STAGE ' + pad2(i + 1));
      p.text(M + 92, p.y, 9, 'F3', s.host);
      p.text(M + 190, p.y, 9, 'F3', s.rule || 'none');
      p.text(M + 300, p.y, 9, 'F3', s.detected ? 'alert raised' : 'blind spot', s.detected ? INK : ACCENT);
      p.y += 16;
    });
    p.y += 8;
    wrap('A blind spot is a finding in its own right. The stage marked "none" moved through the network without a single rule matching, and that gap is what made the chain cheap.', 96).forEach(function (line) {
      p.need(12);
      p.text(M, p.y, 9, 'F1', line, MUTE);
      p.y += 11.5;
    });

    /* ---- page 3 : remediation + hash ---- */
    p.newPage();
    p.text(M, p.y, 11, 'F2', '7.  Remediation');
    p.y += 16;
    FINDINGS.forEach(function (f, i) {
      p.need(66);
      p.text(M, p.y, 9.5, 'F2', f.id + '  ·  ' + f.name);
      p.y += 13;
      wrap('Fix: ' + f.fix + '. Verify by replaying the original request: it must fail closed, and the attempt must appear in the audit log.', 94).forEach(function (line) {
        p.text(M + 12, p.y, 9, 'F1', line);
        p.y += 11.5;
      });
      p.y += 6;
    });

    p.y += 6;
    p.text(M, p.y, 11, 'F2', '8.  Retest and closure');
    p.y += 16;
    wrap('A finding is closed only when the original request has been replayed against the fixed build and the result is recorded. '
      + 'Severity does not close a ticket; evidence does. Retest dates are agreed with the system owner and attached to the register.', 96).forEach(function (line) {
      p.need(12);
      p.text(M, p.y, 9.5, 'F1', line);
      p.y += 12;
    });

    p.y += 22;
    p.rule(M, p.y, BODY_W, RULE);
    p.y += 18;
    p.text(M, p.y, 8, 'F3', 'DOCUMENT INTEGRITY', MUTE);
    p.y += 14;
    var hashLine = data.hash ? ('SHA-256 of the body text: ' + data.hash) : 'SHA-256: computing';
    wrap(hashLine, 110).forEach(function (line) {
      p.text(M, p.y, 8, 'F3', line);
      p.y += 11;
    });
    p.y += 6;
    wrap('Generated in the browser at ' + data.date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC. No server was contacted and no data left the device.', 110).forEach(function (line) {
      p.text(M, p.y, 8, 'F3', line, MUTE);
      p.y += 11;
    });

    p.y += 26;
    p.text(M, p.y, 9, 'F2', 'Prepared by');
    p.text(M + 220, p.y, 9, 'F2', 'Reviewed by');
    p.y += 26;
    p.rule(M, p.y, 170, INK, 0.7);
    p.rule(M + 220, p.y, 170, INK, 0.7);
    p.y += 12;
    p.text(M, p.y, 8.5, 'F3', 'Youssef Mostafa', MUTE);
    p.text(M + 220, p.y, 8.5, 'F3', 'System owner (signature)', MUTE);

    /* footers */
    p.pages.forEach(function (ops, i) {
      var n = i + 1;
      ops.push('q ' + MUTE + ' rg BT /F3 7.5 Tf 1 0 0 1 ' + M + ' ' + (PAGE_H - 26).toFixed(2) + ' Tm (' +
        esc('NileCart engagement ' + data.ref + '  /  page ' + n + ' of ' + p.pages.length) + ') Tj ET Q');
    });

    return p;
  }

  /* ---------- assemble the PDF bytes ---------- */
  function assemble(pages) {
    var head = '%PDF-1.4\n';
    var body = '';
    var off = {};
    var num = 0;

    function add(str) {
      num++;
      off[num] = body.length;
      body += num + ' 0 obj\n' + str + '\nendobj\n';
    }

    // 1 catalog, 2 page tree, 3-5 fonts
    add('<< /Type /Catalog /Pages 2 0 R >>');
    var pagesNum = 2;
    add('');                       // placeholder, rewritten below once kids are known
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');

    var kids = [];
    pages.forEach(function (ops) {
      var stream = ops.join('\n');
      add('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      var contentNum = num;
      add('<< /Type /Page /Parent ' + pagesNum + ' 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H + '] ' +
          '/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + contentNum + ' 0 R >>');
      kids.push(num);
    });

    var pagesBody = '<< /Type /Pages /Kids [' + kids.map(function (n) { return n + ' 0 R'; }).join(' ') + '] /Count ' + kids.length + ' >>';
    var rebuilt = '';
    var off2 = {};
    for (var i = 1; i <= num; i++) {
      off2[i] = rebuilt.length;
      var chunk = i === 2 ? pagesBody : null;
      if (chunk === null) {
        // re-extract this object body from the first pass
        var startTag = i + ' 0 obj\n';
        var from = body.indexOf(startTag);
        var to = body.indexOf('\nendobj\n', from);
        chunk = body.slice(from + startTag.length, to);
      }
      rebuilt += i + ' 0 obj\n' + chunk + '\nendobj\n';
    }

    var file = head + rebuilt;
    var xrefPos = file.length;
    var xref = 'xref\n0 ' + (num + 1) + '\n0000000000 65535 f \n';
    for (var j = 1; j <= num; j++) {
      xref += ('0000000000' + (off2[j] + head.length)).slice(-10) + ' 00000 n \n';
    }
    file += xref + 'trailer\n<< /Size ' + (num + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n';
    return file;
  }

  /* ---------- hash ---------- */
  function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      var bytes = new TextEncoder().encode(text);
      return window.crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) {
          return ('0' + b.toString(16)).slice(-2);
        }).join('');
      });
    }
    return Promise.resolve(null);
  }

  /* ---------- export ---------- */
  var busy = false;
  function generate() {
    if (busy) return;
    busy = true;
    var data = collect();
    var probe = build(data);
    var bodyText = probe.pages.map(function (ops) {
      return ops.join('\n').replace(/\(([^)]*)\) Tj/g, '$1');
    }).join('\n');

    sha256Hex(bodyText).then(function (hex) {
      data.hash = hex ? hex.slice(0, 64) : null;
      var doc = build(data);
      var file = assemble(doc.pages);
      var bytes = new Uint8Array(file.length);
      for (var i = 0; i < file.length; i++) bytes[i] = file.charCodeAt(i) & 0xff;

      var blob = new Blob([bytes], { type: 'application/pdf' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'NileCart-Engagement-' + data.ref + '.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);

      if (note) {
        note.className = 'gen__note is-good';
        note.textContent = L('Generated ' + doc.pages.length + ' pages · ' + Math.round(bytes.length / 1024) + ' KB · hash ' + (hex ? hex.slice(0, 16) : 'n/a') + '…',
          'اتولّد ' + doc.pages.length + ' صفحات · ' + Math.round(bytes.length / 1024) + ' كيلو · بصمة ' + (hex ? hex.slice(0, 16) : 'n/a') + '…');
      }
      if (fmtEl) fmtEl.textContent = 'PDF 1.4 · ' + doc.pages.length + ' pages · letter';
      if (hashEl) hashEl.textContent = hex ? ('SHA-256 · ' + hex.slice(0, 12) + '…') : 'SHA-256 unavailable';
      if (srcEl) srcEl.textContent = data.st.done || data.st.blocked ? L('campaign + lab state', 'الـ campaign والمختبر') : L('lab state only', 'المختبر فقط');
      if (sheetStamp) { sheetStamp.textContent = 'SIGNED · ' + data.ref; sheetStamp.classList.add('is-signed'); }
      if (sheetRef) sheetRef.textContent = data.ref;
      window.RT.toast(L('Report generated', 'التقرير اتولّد'));
      window.RT.sound.ok();
      busy = false;
    }).catch(function () {
      busy = false;
      if (note) { note.className = 'gen__note is-warn'; note.textContent = L('Could not generate the report in this browser.', 'مش قادر أولّد التقرير في المتصفح ده.'); }
    });
  }

  btn.addEventListener('click', generate);
  if (fillBtn) fillBtn.addEventListener('click', function () {
    var c = document.getElementById('campaign');
    if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var run = document.getElementById('stage-run');
    if (run) setTimeout(function () { run.focus({ preventScroll: true }); }, 600);
  });
  var vBtn = document.getElementById('verdict-report');
  if (vBtn) vBtn.addEventListener('click', function () {
    var gen = document.getElementById('gen');
    if (gen) gen.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(generate, 500);
  });

  window.RT.report = { generate: generate };
})();

/* ===================================================================
   08 · SHELL — sound, command palette, shortcuts, rail state, depth
   =================================================================== */
(function () {
  'use strict';

  var L = function (en, ar) { return window.RT.L(en, ar); };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.RT.reduced;

  /* ---------------- sound ---------------- */
  var actx = null, master = null, ambGain = null, ambNodes = [], soundOn = false;

  function audio() {
    if (actx) return actx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.55;
      master.connect(actx.destination);
    } catch (e) { actx = null; }
    return actx;
  }

  function tone(freq, dur, type, gain, glideTo) {
    if (!soundOn) return;
    var c = audio();
    if (!c) return;
    if (c.state === 'suspended') c.resume();
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, c.currentTime + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(gain, c.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }

  function startAmbient() {
    var c = audio();
    if (!c || ambGain) return;
    ambGain = c.createGain();
    ambGain.gain.value = 0.0001;
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    [55, 82.4, 110].forEach(function (f, i) {
      var o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      var g = c.createGain();
      g.gain.value = i === 2 ? 0.25 : 0.6;
      o.connect(g); g.connect(lp);
      o.start();
      ambNodes.push(o);
    });
    lp.connect(ambGain);
    ambGain.connect(master);
    ambGain.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 2.2);
  }

  function stopAmbient() {
    if (!ambGain || !actx) return;
    try {
      ambGain.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.4);
    } catch (e) {}
    var nodes = ambNodes.slice();
    ambNodes = [];
    setTimeout(function () {
      nodes.forEach(function (o) { try { o.stop(); } catch (e) {} });
    }, 500);
    ambGain = null;
  }

  var soundBtn = $('#btn-sound');
  function setSound(on, quiet) {
    soundOn = !!on;
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', String(soundOn));
      soundBtn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off');
    }
    window.RT.store.set('rt-sound', soundOn ? '1' : '0');
    if (soundOn) { audio(); startAmbient(); tone(660, 0.12, 'sine', 0.06, 880); }
    else stopAmbient();
    if (!quiet) window.RT.toast(soundOn ? L('Sound on', 'الصوت شغال') : L('Sound off', 'الصوت مقفول'));
    window.RT.bus.emit('sound:change', { on: soundOn });
  }

  window.RT.sound = {
    tick: function () { tone(1180, 0.035, 'square', 0.03); },
    alarm: function () { tone(392, 0.42, 'sawtooth', 0.07, 168); setTimeout(function () { tone(300, 0.3, 'sawtooth', 0.05, 140); }, 130); },
    ok: function () { tone(587, 0.14, 'sine', 0.06, 880); setTimeout(function () { tone(880, 0.18, 'sine', 0.05); }, 120); },
    toggle: function () { setSound(!soundOn); },
    get on() { return soundOn; }
  };

  if (soundBtn) soundBtn.addEventListener('click', function () { setSound(!soundOn); });
  if (window.RT.store.get('rt-sound') === '1') setSound(true, true);

  /* ---------------- purple ---------------- */
  var purpleBtn = $('#btn-purple');
  function setPurple(on, quiet) {
    document.documentElement.setAttribute('data-purple', on ? 'on' : 'off');
    if (purpleBtn) purpleBtn.setAttribute('aria-pressed', String(on));
    window.RT.bus.emit('purple:change', { on: on });
    if (!quiet) window.RT.toast(on ? L('Purple team mode: attacker and defender side by side', 'وضع Purple team: المهاجم والدفاع جنب بعض') : L('Purple team mode off', 'وضع Purple team مقفول'));
  }
  if (purpleBtn) purpleBtn.addEventListener('click', function () {
    setPurple(document.documentElement.getAttribute('data-purple') !== 'on');
  });
  window.RT.setPurple = setPurple;
  setPurple(false, true);

  /* ---------------- sections ---------------- */
  var SECTIONS = [
    { id: 'doctrine', n: '01', label: { en: 'Doctrine', ar: 'الدوكترين' } },
    { id: 'lifecycle', n: '02', label: { en: 'Engagement lifecycle', ar: 'دورة العملية' } },
    { id: 'recon', n: '03', label: { en: 'Recon and OSINT', ar: 'الاستطلاع' } },
    { id: 'killchain', n: '04', label: { en: 'Kill chain and ATT&CK', ar: 'Kill chain' } },
    { id: 'tooling', n: '05', label: { en: 'Tooling families', ar: 'أدوات' } },
    { id: 'campaign', n: '06', label: { en: 'The campaign', ar: 'الـ campaign' } },
    { id: 'ops', n: '07', label: { en: 'The lab', ar: 'المختبر' } },
    { id: 'blue', n: '08', label: { en: 'Blue team ops', ar: 'الدفاع' } },
    { id: 'report', n: '09', label: { en: 'Reporting', ar: 'التقرير' } },
    { id: 'cases', n: '10', label: { en: 'Field notes', ar: 'حالات حقيقية' } },
    { id: 'ethics', n: '11', label: { en: 'Legal and ethics', ar: 'القانون والأخلاق' } }
  ];

  function go(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  function nextSection(dir) {
    var mid = window.innerHeight * 0.35, best = null;
    for (var i = 0; i < SECTIONS.length; i++) {
      var el = document.getElementById(SECTIONS[i].id);
      if (!el) continue;
      var r = el.getBoundingClientRect();
      if (dir > 0 && r.top > mid + 8) { best = SECTIONS[i].id; break; }
      if (dir < 0 && r.top < mid - 8) best = SECTIONS[i].id;
    }
    if (best) go(best);
  }

  /* ---------------- command palette ---------------- */
  var pal = $('#palette'), palInput = $('#palette-input'), palList = $('#palette-list'), palBtn = $('#btn-palette');
  var palIndex = 0, palItems = [];

  var COMMANDS = [
    { id: 'cmd-purple', n: 'P', label: { en: 'Toggle purple team mode', ar: 'شغّل/اقفل وضع purple' }, hint: 'P', run: function () { setPurple(document.documentElement.getAttribute('data-purple') !== 'on'); } },
    { id: 'cmd-sound', n: 'M', label: { en: 'Toggle sound', ar: 'شغّل/اقفل الصوت' }, hint: 'M', run: function () { setSound(!soundOn); } },
    { id: 'cmd-report', n: 'G', label: { en: 'Generate the findings report', ar: 'ولّد تقرير النتائج' }, hint: 'G', run: function () { if (window.RT.report) window.RT.report.generate(); } },
    { id: 'cmd-reset', n: 'R', label: { en: 'Reset the campaign', ar: 'صفّر الـ campaign' }, hint: 'R', run: function () { if (window.RT.campaign && window.RT.campaign.reset) window.RT.campaign.reset(true); } },
    { id: 'cmd-keys', n: '?', label: { en: 'Keyboard shortcuts', ar: 'اختصارات الكيبورد' }, hint: '?', run: function () { openKeys(); } }
  ];

  function buildPalette(query) {
    var q = (query || '').toLowerCase().trim();
    var items = [];
    SECTIONS.forEach(function (s) {
      items.push({
        key: 'sec-' + s.id, n: s.n, label: L(s.label.en, s.label.ar),
        hint: L('section', 'قسم'), run: function () { go(s.id); }
      });
    });
    COMMANDS.forEach(function (c) {
      items.push({ key: c.id, n: c.n, label: L(c.label.en, c.label.ar), hint: c.hint, run: c.run });
    });
    if (q) items = items.filter(function (it) { return (it.label + ' ' + it.hint).toLowerCase().indexOf(q) > -1; });
    palItems = items;
    palIndex = 0;
    palList.innerHTML = '';
    if (!items.length) {
      palList.innerHTML = '<li class="palette__empty">' + L('nothing matches', 'مفيش نتائج') + '</li>';
      return;
    }
    items.forEach(function (it, i) {
      var li = document.createElement('li');
      li.className = 'palette__item' + (i === 0 ? ' is-sel' : '');
      li.setAttribute('role', 'option');
      li.setAttribute('data-i', String(i));
      var n = document.createElement('i'); n.textContent = it.n;
      var b = document.createElement('b'); b.textContent = it.label;
      var h = document.createElement('span'); h.textContent = it.hint;
      li.appendChild(n); li.appendChild(b); li.appendChild(h);
      li.addEventListener('click', function () { runItem(i); });
      li.addEventListener('pointermove', function () { select(i); });
      palList.appendChild(li);
    });
  }

  function select(i) {
    var lis = $$('.palette__item', palList);
    if (!lis.length) return;
    palIndex = (i + lis.length) % lis.length;
    lis.forEach(function (li, j) { li.classList.toggle('is-sel', j === palIndex); });
    var sel = lis[palIndex];
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }

  function runItem(i) {
    var it = palItems[i];
    closePalette();
    if (it) setTimeout(function () { it.run(); }, 40);
  }

  function openPalette() {
    if (!pal) return;
    pal.hidden = false;
    buildPalette('');
    if (palInput) { palInput.value = ''; palInput.focus(); }
    window.RT.sound.tick();
  }
  function closePalette() {
    if (!pal) return;
    pal.hidden = true;
    if (palBtn) palBtn.focus();
  }
  if (palBtn) palBtn.addEventListener('click', openPalette);
  if (palInput) {
    palInput.addEventListener('input', function () { buildPalette(palInput.value); });
    palInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); select(palIndex + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); select(palIndex - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); runItem(palIndex); }
      else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    });
  }
  if (pal) $$('[data-close]', pal).forEach(function (b) { b.addEventListener('click', closePalette); });

  /* ---------------- shortcuts panel ---------------- */
  var keys = $('#keys');
  function openKeys() { if (keys) { keys.hidden = false; } }
  function closeKeys() { if (keys) keys.hidden = true; }
  if (keys) $$('[data-close]', keys).forEach(function (b) { b.addEventListener('click', closeKeys); });

  /* ---------------- keys ---------------- */
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);

    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (pal && !pal.hidden) closePalette(); else openPalette();
      return;
    }
    if (e.key === 'Escape') {
      if (pal && !pal.hidden) { closePalette(); return; }
      if (keys && !keys.hidden) { closeKeys(); return; }
    }
    if (typing) return;

    var k = e.key.toLowerCase();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (k === '?') { e.preventDefault(); openKeys(); }
    else if (k === 'p') { setPurple(document.documentElement.getAttribute('data-purple') !== 'on'); }
    else if (k === 'm') { setSound(!soundOn); }
    else if (k === 'r') { if (window.RT.campaign && window.RT.campaign.reset) window.RT.campaign.reset(true); }
    else if (k === 'g') { if (window.RT.report) window.RT.report.generate(); }
    else if (k === 'j') { nextSection(1); }
    else if (k === 'k') { nextSection(-1); }
  });

  /* ---------------- rail read state ---------------- */
  var readSet = {};
  try { readSet = JSON.parse(sessionStorage.getItem('rt-read') || '{}') || {}; } catch (e) { readSet = {}; }
  var railItems = $$('.rail__list li');
  var navLinks = $$('.nav__links a');

  function paintRead() {
    railItems.forEach(function (li) {
      li.classList.toggle('is-read', !!readSet[li.getAttribute('data-rail')]);
    });
    navLinks.forEach(function (a) {
      var id = (a.getAttribute('href') || '').replace('#', '');
      a.classList.toggle('is-read', !!readSet[id]);
    });
  }

  var readRaf = 0;
  function trackRead() {
    if (readRaf) return;
    readRaf = requestAnimationFrame(function () {
      readRaf = 0;
      var changed = false;
      SECTIONS.forEach(function (s) {
        if (readSet[s.id]) return;
        var el = document.getElementById(s.id);
        if (!el) return;
        var r = el.getBoundingClientRect();
        var seen = Math.min(window.innerHeight, r.bottom) - Math.max(0, r.top);
        if (seen > window.innerHeight * 0.45) { readSet[s.id] = 1; changed = true; }
      });
      if (changed) {
        paintRead();
        try { sessionStorage.setItem('rt-read', JSON.stringify(readSet)); } catch (e) {}
      }
    });
  }
  window.addEventListener('scroll', trackRead, { passive: true });
  paintRead();
  trackRead();

  /* ---------------- cursor depth ---------------- */
  if (!window.RT.coarse && !reduced) {
    $$('[data-depth]').forEach(function (box) {
      box.addEventListener('pointermove', function (e) {
        var r = box.getBoundingClientRect();
        box.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        box.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      }, { passive: true });
      box.addEventListener('pointerleave', function () {
        box.style.setProperty('--px', '0');
        box.style.setProperty('--py', '0');
      });
    });
  }

  /* ---------------- scroll scrub ---------------- */
  var scrub = [];
  function initScrub() {
    if (reduced) return;
    $$('.sect__title, .map, .gen__preview, .sheet, .case').forEach(function (el, i) {
      scrub.push({ el: el, range: i % 2 ? 14 : 22 });
    });
  }
  var scrubRaf = 0;
  function runScrub() {
    if (scrubRaf || !scrub.length) return;
    scrubRaf = requestAnimationFrame(function () {
      scrubRaf = 0;
      var vh = window.innerHeight;
      scrub.forEach(function (s) {
        var r = s.el.getBoundingClientRect();
        if (r.bottom < -80 || r.top > vh + 80) return;
        var p = (vh - r.top) / (vh + r.height);
        var t = (0.5 - Math.max(0, Math.min(1, p))) * s.range;
        s.el.style.setProperty('--scrub', t.toFixed(2) + 'px');
        s.el.style.translate = '0 ' + t.toFixed(2) + 'px';
      });
    });
  }
  initScrub();
  if (!reduced) window.addEventListener('scroll', runScrub, { passive: true });

  window.RT.bus.on('rt:lang', function () {
    if (pal && !pal.hidden) buildPalette(palInput ? palInput.value : '');
  });
})();
