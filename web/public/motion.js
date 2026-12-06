/* Veyora motion: scroll-driven animation for the marketing pages.
   Loaded on every page with the footer (components/home/footer.tsx). Each module does nothing
   when its elements are absent. Scroll positions are read once per frame and smoothed with a
   lerp, so motion glides instead of stepping. prefers-reduced-motion shows every end state. */
(() => {
'use strict';
if (window.__vyMotion) return;
window.__vyMotion = true;

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const outCubic = t => 1 - Math.pow(1 - t, 3);
const outQuart = t => 1 - Math.pow(1 - t, 4);
const inOutCubic = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outBack = (t, s = 1.45) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const seeded = seed => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/* one rAF loop for every module; a module returns true while it still needs frames */
const tasks = new Set();
let frame = 0;
const tick = time => {
  frame = 0;
  let again = false;
  for (const task of tasks) if (task(time)) again = true;
  if (again) frame = requestAnimationFrame(tick);
};
const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', wake);

/* ================= pipeline story: one request, four stations, scrolled sideways ================= */
const story = $('[data-pipeline]');
if (story && !reduced) {
  const N = 4, HOLD = .6;              // each station holds for 60% of its scroll, then slides on
  const track = $('.pl-track', story);
  const panels = $$('.pl-panel', story);
  const stepBtns = $$('[data-pl-step]', story);
  const packet = $('[data-pl-packet]', story);
  const packetBox = $('.pl-packet', story);
  const blocks = $$('.pl-block', story);
  const gate = $('.pl-gate', story);
  const bladeA = $('.g-a', story), bladeB = $('.g-b', story), flash = $('.g-flash', story);
  const ccs = $$('.pl-cc', story);
  const exit = $('[data-pl-exit]', story), ip = $('[data-pl-ip]', story);
  const lines = $$('.pl-line', story), html = $('.pl-html', story);
  const rows = $$('.pl-tr:not(.head)', story), dests = $$('.pl-dest', story), count = $('[data-pl-count]', story);
  // the exit card always describes the highlighted country (illustrative cities and prefixes)
  const CITY = { FR: 'Paris', DE: 'Berlin', US: 'Dallas', GB: 'Leeds', ES: 'Madrid', IT: 'Milan', NL: 'Utrecht', PL: 'Kraków', TN: 'Tunis', MA: 'Rabat', BR: 'Recife', JP: 'Osaka',
    CA: 'Toronto', AU: 'Perth', IN: 'Pune', MX: 'Puebla', TR: 'Izmir', SE: 'Malmö', CH: 'Basel', BE: 'Ghent', PT: 'Porto', RO: 'Cluj', ZA: 'Durban', AE: 'Dubai' };
  const PACKET = ['raw HTML · blocked', 'request · exit ', '200 OK · page', 'JSON → your stack'];
  const nf = new Intl.NumberFormat('en');
  let shown = 0, travel = 0, lastLabel = '';

  story.classList.add('pl-live');
  const layout = () => {
    travel = innerHeight * 2.2;
    story.style.setProperty('--pl-travel', `${Math.round(travel)}px`);
  };
  layout();
  addEventListener('resize', () => { layout(); wake(); });

  const progress = () => clamp(-story.getBoundingClientRect().top / (travel || 1));
  const local = (p, i) => clamp((p * N - i) / HOLD);   // 0→1 while station i holds

  // initial positions of the error blocks, relative to the gate, measured once per layout
  let blockFrom = [];
  const measureBlocks = () => {
    blocks.forEach(b => { b.style.transform = ''; });
    const g = gate.getBoundingClientRect();
    const gx = g.left + g.width * .2, gy = g.top + g.height * .78;
    blockFrom = blocks.map(b => { const r = b.getBoundingClientRect(); return [gx - (r.left + r.width / 2), gy - (r.top + r.height / 2)]; });
  };

  const draw = p => {
    const seg = Math.min(N - 1, Math.floor(p * N));
    const within = p * N - seg;
    const slide = seg < N - 1 ? inOutCubic(clamp((within - HOLD) / (1 - HOLD))) : 0;
    const pos = seg + slide;
    track.style.setProperty('--pl-x', `${(-pos * 25).toFixed(3)}%`);
    story.style.setProperty('--pl-p', p.toFixed(4));
    packetBox.style.setProperty('--pl-px', `${(12 + p * 76).toFixed(2)}%`);
    const active = Math.round(pos);
    stepBtns.forEach((b, i) => { b.classList.toggle('is-on', i === active); b.style.setProperty('--fill', clamp(p * N - i).toFixed(3)); });

    // 01: the blocks are pulled into the Veyora gate, which opens to take them and snaps shut
    const a = local(p, 0);
    if (!blockFrom.length) measureBlocks();
    blocks.forEach((b, i) => {
      const t = outCubic(clamp((a - i * .055) / .42));
      const [dx, dy] = blockFrom[i] || [0, 0];
      b.style.transform = `translate3d(${(dx * t).toFixed(1)}px, ${(dy * t).toFixed(1)}px, 0) rotate(${(t * (i % 2 ? 24 : -24)).toFixed(1)}deg) scale(${(1 - t * .8).toFixed(3)})`;
      b.style.opacity = (1 - clamp((t - .75) / .25)).toFixed(3);
    });
    const open = Math.sin(clamp((a - .05) / .85) * Math.PI);
    bladeA.style.transform = `rotate(${(-open * 16).toFixed(2)}deg)`;
    bladeB.style.transform = `rotate(${(open * 22).toFixed(2)}deg) translateX(${(open * 18).toFixed(1)}%)`;
    const f = clamp((a - .88) / .12);
    flash.style.opacity = (f > 0 && f < 1 ? Math.sin(f * Math.PI) : 0).toFixed(3);
    flash.style.scale = `${(1 + f * 3).toFixed(2)}`;

    // 02: the request hops across exit countries
    const b = local(p, 1);
    const hop = Math.min(ccs.length - 1, Math.floor(b * ccs.length));
    ccs.forEach((c, i) => { c.classList.toggle('is-on', b > 0 && i === hop); c.classList.toggle('is-trail', b > 0 && i < hop && i > hop - 5); });
    const code = ccs[hop].textContent.trim();
    const label = `${code} · ${CITY[code] || ''} · residential`;
    if (exit.textContent !== label) { exit.textContent = label; ip.textContent = `${60 + hop * 7}.${(hop * 37) % 220 + 11}.•••.•••`; }
    const tag = PACKET[active] + (active === 1 ? code : '');
    if (tag !== lastLabel) { lastLabel = tag; packet.textContent = tag; }

    // 03: blocked, retried, unlocked
    const c = local(p, 2);
    lines.forEach((line, i) => { const t = clamp((c - i * .2) / .14); line.style.opacity = (.12 + t * .88).toFixed(3); line.style.transform = `translateX(${((1 - t) * 18).toFixed(1)}px)`; });
    const h = clamp((c - .82) / .14); html.style.opacity = h.toFixed(3);

    // 04: the page becomes rows, the rows are delivered, the counter runs
    const d = local(p, 3);
    rows.forEach((row, i) => { const t = clamp((d - i * .11) / .16); row.style.opacity = (.08 + t * .92).toFixed(3); row.style.transform = `translateY(${((1 - t) * 10).toFixed(1)}px)`; });
    dests.forEach((dest, i) => dest.classList.toggle('is-on', d > .5 + i * .1));
    count.textContent = nf.format(Math.round((+count.dataset.plCount || 0) * outQuart(clamp((d - .35) / .65))));
  };

  tasks.add(() => {
    const r = story.getBoundingClientRect();
    if (r.bottom < -100 || r.top > innerHeight + 100) return false;
    const target = progress();
    shown = mix(shown, target, .14);
    if (Math.abs(target - shown) < .0003) shown = target;
    draw(shown);
    return shown !== target;
  });

  addEventListener('resize', () => { blockFrom = []; });
  stepBtns.forEach((btn, i) => btn.addEventListener('click', () => {
    const top = story.getBoundingClientRect().top + scrollY + ((i + HOLD * .85) / N) * travel;
    const lenis = window.__lenis;
    if (lenis) lenis.scrollTo(top, { duration: 1.6 }); else scrollTo({ top, behavior: 'smooth' });
  }));
  // blocks are measured with the track at its start, before anything has moved
  draw(0); measureBlocks(); shown = progress(); draw(shown);
}

/* ================= live-sources ticker: speeds up with scroll velocity ================= */
const tickers = $$('.vy-ticker__track');
if (tickers.length && !reduced && document.getAnimations) {
  let lastY = scrollY, rate = 1;
  tasks.add(() => {
    const v = Math.abs(scrollY - lastY);
    lastY = scrollY;
    rate = mix(rate, 1 + Math.min(v / 6, 7), v ? .25 : .06);
    if (rate < 1.01) rate = 1;
    for (const anim of document.getAnimations()) {
      const t = anim.effect && anim.effect.target;
      if (t && tickers.includes(t)) anim.playbackRate = rate;
    }
    return rate > 1;
  });
}
wake();
})();
