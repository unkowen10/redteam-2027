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
