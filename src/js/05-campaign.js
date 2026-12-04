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
