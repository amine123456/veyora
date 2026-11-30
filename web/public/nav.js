// Mobile and tablet menu for the marketing header (#navToggle opens #sheet). Loaded by the
// header itself on every page. Safe to load more than once, and alongside app.js: whichever
// script runs first binds the menu and marks the button, the others leave it alone.
(function () {
  var toggle = document.getElementById('navToggle');
  var sheet = document.getElementById('sheet');
  if (!toggle || !sheet || toggle.dataset.menuBound) return;
  toggle.dataset.menuBound = '1';

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    sheet.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  }

  toggle.addEventListener('click', function () {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true');
  });
  sheet.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () { setMenu(false); });
  });
  addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !sheet.hidden) { setMenu(false); toggle.focus(); }
  });
  matchMedia('(min-width: 1024px)').addEventListener('change', function (e) {
    if (e.matches) setMenu(false);
  });
})();
