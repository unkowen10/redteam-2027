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
