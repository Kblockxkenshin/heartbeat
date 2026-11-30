// Quiet motion: slow fades, count-ups and a gentle poster tilt.
// Anime.js (MIT) and Apache ECharts (Apache-2.0) load from jsDelivr only when a page needs them.
// Everything still works without them (offline, blocked, or "reduce motion" turned on).
import { reduced } from './ui.js';

// Phones and tablets get a lighter version: no nonstop effects, no big live blurs, no full-page snapshots.
export const LITE = matchMedia('(pointer: coarse)').matches || innerWidth < 768;
if (LITE) document.documentElement.classList.add('lite');

export const ANIME_URL = 'https://cdn.jsdelivr.net/npm/animejs@4.5.0/dist/bundles/anime.esm.min.js';
export const ECHARTS_URL = 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.esm.min.mjs';
let animeP = null, chartsP = null;
const load = url => import(url);
export const anime = () => (animeP ||= load(ANIME_URL).catch(() => { animeP = null; return null; }));
export const echarts = () => (chartsP ||= load(ECHARTS_URL).catch(() => { chartsP = null; return null; }));

/** Fade and lift items in, one after another (like a page settling). */
export async function reveal(items) {
  const els = [...items].filter(Boolean);
  if (!els.length || reduced() || !els[0].animate) return;
  // Native animations: they never write inline styles, so nothing can be left stuck invisible.
  const anims = els.map((e, i) => e.animate([{ opacity: 0, transform: 'translate3d(0,12px,0)' }, { opacity: 1, transform: 'none' }],
    { duration: 650, delay: 40 + i * 50, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
  setTimeout(() => anims.forEach(a => { try { a.finish(); } catch (e) { /* already gone */ } }), 2000 + els.length * 50);
}

/** Count a number up from zero. fmt turns the number into text. */
export async function countUp(el, value, fmt) {
  if (!el || value == null || isNaN(value)) return;
  if (reduced() || document.hidden) { el.textContent = fmt(value); return; }
  const A = await anime();
  if (!A) { el.textContent = fmt(value); return; }
  const o = { v: 0 };
  A.animate(o, { v: value, duration: 1100, ease: 'outExpo', onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = fmt(value); } });
}

/* ---------- gentle tilt on posters (mouse only, never on touch) ---------- */
const MAX = 6;
let tilted = null;
function onMove(e) {
  const card = e.target.closest?.('.pcard .poster, .upc-p .poster, .bopost .poster');
  if (tilted && tilted !== card) { tilted.style.transform = ''; tilted.classList.remove('tilting'); tilted = null; }
  if (!card) return;
  const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  card.classList.add('tilting'); tilted = card;
  card.style.transform = `perspective(700px) rotateX(${(-y * MAX).toFixed(2)}deg) rotateY(${(x * MAX).toFixed(2)}deg) scale(1.02)`;
}
export function startTilt() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || reduced()) return;
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', () => { if (tilted) { tilted.style.transform = ''; tilted = null; } });
}

/* ---------- a living UI: screens slide in, things rise into view, taps ripple ---------- */

/**
 * Changing pages. Where the browser supports it (View Transitions), the old page slides
 * out while the new one springs in from the side of the tab you tapped. The top bar,
 * bottom bar and heart button stay still. Other browsers get a simple spring slide.
 */
let lastTabAt = -1, vt = false;
const dirFor = tabAt => tabAt < 0 ? 'up' : lastTabAt < 0 || tabAt === lastTabAt ? 'fade' : tabAt > lastTabAt ? 'r' : 'l';
export function pageSwap(update, tabAt) {
  const html = document.documentElement;
  if (LITE || !document.startViewTransition || reduced() || document.hidden) { update(); return; }
  html.dataset.vt = dirFor(tabAt); vt = true;
  let t;
  try { t = document.startViewTransition(() => update()); } catch (e) { vt = false; delete html.dataset.vt; update(); return; }
  t.finished.catch(() => {}).finally(() => { vt = false; delete html.dataset.vt; });
}
export function screenIn(tabAt, quiet = false) {
  const app = document.getElementById('app'); if (!app) return;
  if (quiet) quietSplit();
  if (quiet || vt) {
    // Inside a page transition the whole page moves as one piece, so cards don't animate on their own.
    app.dataset.dir = 'keep'; calmUntil = performance.now() + (vt ? 700 : 500);
  } else app.dataset.dir = dirFor(tabAt) === 'fade' ? 'up' : dirFor(tabAt);
  if (tabAt >= 0) lastTabAt = tabAt;
}

// What rises into view while you scroll. Graphs, Quick Rate, chat and the box office lists have their own motion.
const SEL = '.bohero, .card, .linkcard, .pcard, .stat3 > *, .screen h2, .screen h3, .me-head, .journey-sum, .dres, .pick, .uprow > h3';
const SKIP = '#askp, .room, .qcard, .tour, #gdrop, #bom, #bolist, .chartcard, #hb, .tcards, [data-norv]';
let io = null, mo = null, queued = false, calmUntil = 0;

/** Count a plain number (like 42 or 7.5) up from zero. */
function countText(b) {
  const raw = (b.textContent || '').trim(), m = raw.match(/^(\d{1,3}(?:,\d{3})*|\d+)(\.\d+)?$/);
  if (!m || b.dataset.counted) return;
  b.dataset.counted = 1;
  const dec = m[2] ? m[2].length - 1 : 0, end = parseFloat(raw.replace(/,/g, '')), t0 = performance.now(), D = 900;
  if (!end) return;
  b.style.minWidth = b.offsetWidth + 'px';   // stop the row jumping while digits change
  const step = now => {
    const p = Math.min(1, (now - t0) / D), v = end * (1 - Math.pow(1 - p, 3));
    b.textContent = dec ? v.toFixed(dec) : Math.round(v).toLocaleString();
    if (p < 1) requestAnimationFrame(step); else { b.textContent = raw; b.style.minWidth = ''; }
  };
  requestAnimationFrame(step);
}
function settle(el) { el.classList.remove('rv', 'rvin'); el.style.removeProperty('--rd'); }
function scan() {
  queued = false;
  aweScan();
  const app = document.getElementById('app'); if (!app) return;
  app.querySelectorAll(SEL).forEach(el => {
    if (el.dataset.rv || el.closest(SKIP) || el.style.opacity === '0') return;
    el.dataset.rv = 1; if (performance.now() < calmUntil) return; el.classList.add('rv'); io.observe(el);
  });
}
export function startLife() {
  if (reduced() || !('IntersectionObserver' in window)) return;
  io = new IntersectionObserver(entries => {
    let n = 0;
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target; io.unobserve(el);
      el.style.setProperty('--rd', `${Math.min(n++, 9) * 45}ms`);
      el.classList.add('rvin');
      const b = el.matches('.stat3 > *') ? el.querySelector('b') : null; if (b) setTimeout(() => countText(b), Math.min(n, 9) * 45);
      el.addEventListener('transitionend', function f(ev) { if (ev.target === el && ev.propertyName === 'transform') { el.removeEventListener('transitionend', f); settle(el); } });
      setTimeout(() => settle(el), 1600);   // never leave anything half-faded
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.01 });
  const app = document.getElementById('app');
  mo = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } });
  if (app) { mo.observe(app, { childList: true, subtree: true }); scan(); }
  const modal = document.getElementById('modal'); if (modal) mo.observe(modal, { childList: true, subtree: true });

  // Tap ripple on buttons, chips, cards and the bottom bar.
  document.addEventListener('pointerdown', e => {
    const host = e.target.closest?.('.btn, .chip, .icon-btn, .linkcard, .pillbar a, .tnav a, .aacts button, .see');
    if (!host || host.disabled) return;
    const r = host.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const w = document.createElement('span'); w.className = 'rip'; w.setAttribute('aria-hidden', 'true');
    w.innerHTML = `<i style="left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${s}px;height:${s}px"></i>`;
    host.appendChild(w); setTimeout(() => w.remove(), 650);
  }, { passive: true });
}

/* ---------- the "wow" layer: a few effects that react to you ---------- */
const HEART = 'M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z';
/** A little burst of hearts from a point on the screen. */
export function burst(x, y, n = 9, size = 1) {
  if (reduced()) return;
  const box = document.createElement('div'); box.className = 'hburst'; box.setAttribute('aria-hidden', 'true');
  box.style.left = x + 'px'; box.style.top = y + 'px';
  let html = '<b class="hb-ring"></b>';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = (46 + Math.random() * 40) * size, s = (0.5 + Math.random() * 0.6) * size;
    html += `<i style="--x:${(Math.cos(a) * d).toFixed(1)}px;--y:${(Math.sin(a) * d - 18 * size).toFixed(1)}px;--s:${s.toFixed(2)};--r:${(Math.random() * 60 - 30).toFixed(0)}deg;--t:${(560 + Math.random() * 260).toFixed(0)}ms"><svg viewBox="0 0 64 64"><path d="${HEART}"/></svg></i>`;
  }
  box.innerHTML = html; document.body.appendChild(box); setTimeout(() => box.remove(), 1000);
}

/** Split a headline into words that rise in one after another. */
function splitWords(h) {
  if (h.dataset.split) return; h.dataset.split = 1;
  let i = 0;
  const walk = node => {
    [...node.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const frag = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const w = document.createElement('span'); w.className = 'w';
          const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
          w.appendChild(inner); frag.appendChild(w);
        });
        c.replaceWith(frag);
      } else if (c.nodeType === 1) walk(c);
    });
  };
  walk(h);
  if (performance.now() < quietUntil) h.classList.add('still');
}
let quietUntil = 0;
export function quietSplit() { quietUntil = performance.now() + 500; }

/** Home page: a soft glow taken from today's pick, breathing behind everything. */
function ambient() {
  let amb = document.getElementById('amb');
  const home = document.querySelector('#app .screen.home'), src = home?.querySelector('.pick .poster img')?.getAttribute('src');
  if (!home || !src) { amb?.classList.remove('on'); return; }
  if (!amb) { amb = document.createElement('div'); amb.id = 'amb'; amb.setAttribute('aria-hidden', 'true'); document.body.prepend(amb); }
  if (amb.dataset.src !== src) {
    amb.dataset.src = src;
    const img = new Image(); img.decoding = 'async'; img.alt = ''; img.src = src;
    img.onload = () => {
      amb.innerHTML = '';
      if (LITE) {
        const c = document.createElement('canvas'); c.width = 18; c.height = 27;
        try { c.getContext('2d').drawImage(img, 0, 0, 18, 27); amb.appendChild(c); } catch (e) { return; }
      } else amb.appendChild(img);
      requestAnimationFrame(() => amb.classList.add('on'));
    };
  } else amb.classList.add('on');
}
export function aweScan() {
  document.querySelectorAll('#app .screen h1.display, #app .screen > header h1, #app .screen .hhead h1, #dtitle').forEach(splitWords);
  ambient();
}

export function startAwe() {
  if (reduced()) return;
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  let raf = 0, ev = null;
  // Cards light up under your cursor; today's pick tilts in 3D and catches the light.
  const move = () => {
    raf = 0; const e = ev; if (!e) return;
    const card = e.target.closest?.('.card');
    if (card && !card.closest('.room, #askp, .qcard')) {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`);
      card.classList.add('lit');
      if (card.classList.contains('pick') && (fine || e.type === 'pointerdown' || e.pressure > 0)) {
        const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--rx', `${(-py * 9).toFixed(2)}deg`); card.style.setProperty('--ry', `${(px * 12).toFixed(2)}deg`);
        card.style.setProperty('--px', (px * -10).toFixed(1)); card.style.setProperty('--py', (py * -8).toFixed(1));
        card.classList.add('tilt');
      }
    }
  };
  const on = e => { ev = e; if (!raf) raf = requestAnimationFrame(move); };
  document.addEventListener('pointermove', on, { passive: true });
  document.addEventListener('pointerdown', on, { passive: true });
  const reset = card => { card.classList.remove('lit', 'tilt'); ['--rx', '--ry', '--px', '--py'].forEach(k => card.style.removeProperty(k)); };
  document.addEventListener('pointerout', e => { const c = e.target.closest?.('.card'); if (c && !c.contains(e.relatedTarget)) reset(c); }, { passive: true });
  document.addEventListener('pointerup', e => { const c = e.target.closest?.('.card.pick'); if (c && e.pointerType !== 'mouse') reset(c); }, { passive: true });
  document.addEventListener('pointercancel', e => { const c = e.target.closest?.('.card'); if (c) reset(c); }, { passive: true });
  // Heartbeat graph: slide across it and a guide line + label follows you.
  const scrub = e => {
    const rect = e.target.closest?.('#hb rect[data-pt]'); const hb = e.target.closest?.('#hb');
    if (!hb) return;
    const svg = hb.querySelector('svg.hbg'), g = svg?.querySelector('.hbscrub'); if (!g) return;
    let tip = hb.querySelector('.hbtip');
    if (!rect) { g.setAttribute('opacity', 0); tip?.classList.remove('on'); return; }
    const x = +rect.dataset.x, y = +rect.dataset.y, vb = svg.viewBox.baseVal, r = svg.getBoundingClientRect(), k = r.width / vb.width;
    g.querySelector('line').setAttribute('x1', x); g.querySelector('line').setAttribute('x2', x);
    const c = g.querySelector('circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); g.setAttribute('opacity', 1);
    if (!tip) { tip = document.createElement('div'); tip.className = 'hbtip'; hb.style.position = 'relative'; hb.appendChild(tip); }
    if (tip.dataset.i !== rect.dataset.pt) { tip.dataset.i = rect.dataset.pt; tip.textContent = rect.dataset.l; }
    const left = Math.min(Math.max(x * k, 70), r.width - 70);
    tip.style.transform = `translate3d(${left}px,${(y * k - 44).toFixed(0)}px,0) translateX(-50%)`; tip.classList.add('on');
  };
  document.addEventListener('pointermove', scrub, { passive: true });
  document.addEventListener('pointerdown', scrub, { passive: true });
  document.addEventListener('pointerleave', e => { if (e.target.id === 'hb') scrub({ target: e.target }); }, { capture: true, passive: true });
  // Computer only: a soft ring follows the mouse and swells over anything clickable; main buttons lean toward it.
  if (fine) {
    const ring = document.createElement('div'); ring.id = 'cring'; ring.setAttribute('aria-hidden', 'true'); document.body.appendChild(ring);
    let tx = -100, ty = -100, x = -100, y = -100, mag = null, run = false;
    const tick = () => {
      x += (tx - x) * 0.22; y += (ty - y) * 0.22;
      ring.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.3) requestAnimationFrame(tick); else run = false;
    };
    document.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX; ty = e.clientY; if (!run) { run = true; requestAnimationFrame(tick); }
      const t = e.target.closest?.('a, button, [role=button], input, select, textarea, label');
      ring.classList.toggle('big', !!t && !t.matches('input, textarea')); ring.classList.toggle('txt', !!t && t.matches('input, textarea'));
      const m = e.target.closest?.('.bh-cta, .btn:not(.ghost):not(.sm), .sendbtn, #askbtn');
      if (mag && mag !== m) { mag.style.translate = ''; mag = null; }
      if (m) { const r = m.getBoundingClientRect(); m.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.25).toFixed(1)}px`; mag = m; }
    }, { passive: true });
    document.addEventListener('pointerdown', () => ring.classList.add('press'), { passive: true });
    document.addEventListener('pointerup', () => ring.classList.remove('press'), { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { ring.style.opacity = 0; });
    document.documentElement.addEventListener('mouseenter', () => { ring.style.opacity = ''; });
  }
  // Phones that support it: a tiny tap feel on the bottom bar and the box office card.
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && e.target.closest?.('.pillbar a, .bohero, .qbtns button')) navigator.vibrate?.(8); }, { passive: true });
  // Rating hearts on a title page pop with a small burst.
  document.addEventListener('click', e => {
    const b = e.target.closest?.('.hearts button'); if (!b) return;
    const r = b.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 6, 0.6);
  });
  aweScan();
}
