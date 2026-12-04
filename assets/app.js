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
