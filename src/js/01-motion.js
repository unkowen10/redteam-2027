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
