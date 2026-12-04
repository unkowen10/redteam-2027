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
