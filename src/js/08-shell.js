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
