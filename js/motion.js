// Quiet motion: slow fades, count-ups and a gentle poster tilt.
// Anime.js (MIT) and Apache ECharts (Apache-2.0) load from jsDelivr only when a page needs them.
// Everything still works without them (offline, blocked, or "reduce motion" turned on).
import { reduced } from './ui.js';

export const ANIME_URL = 'https://cdn.jsdelivr.net/npm/animejs@4.5.0/dist/bundles/anime.esm.min.js';
export const ECHARTS_URL = 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.esm.min.mjs';
let animeP = null, chartsP = null;
const load = url => import(url);
export const anime = () => (animeP ||= load(ANIME_URL).catch(() => { animeP = null; return null; }));
export const echarts = () => (chartsP ||= load(ECHARTS_URL).catch(() => { chartsP = null; return null; }));

/** Fade and lift items in, one after another (like a page settling). */
export async function reveal(items) {
  const els = [...items].filter(Boolean);
  if (!els.length || reduced()) return;
  els.forEach(e => { e.style.opacity = '0'; });
  const A = await anime();
  if (!A) { els.forEach(e => { e.style.opacity = ''; }); return; }
  const done = () => els.forEach(e => { e.style.opacity = ''; e.style.transform = ''; });
  A.animate(els, { opacity: [0, 1], translateY: [10, 0], duration: 620, delay: A.stagger(45, { start: 40 }), ease: 'outQuad', onComplete: done });
  // Safety: background tabs pause animations, so never leave content hidden.
  setTimeout(done, 700 + els.length * 45 + 400);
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
  if (!document.startViewTransition || reduced() || document.hidden) { update(); return; }
  html.dataset.vt = dirFor(tabAt); vt = true;
  let t;
  try { t = document.startViewTransition(() => update()); } catch (e) { vt = false; delete html.dataset.vt; update(); return; }
  t.finished.catch(() => {}).finally(() => { vt = false; delete html.dataset.vt; });
}
export function screenIn(tabAt, quiet = false) {
  const app = document.getElementById('app'); if (!app) return;
  if (quiet || vt) {
    // Inside a page transition the whole page moves as one piece, so cards don't animate on their own.
    app.dataset.dir = 'keep'; calmUntil = performance.now() + (vt ? 700 : 500);
  } else app.dataset.dir = dirFor(tabAt) === 'fade' ? 'up' : dirFor(tabAt);
  if (tabAt >= 0) lastTabAt = tabAt;
}

// What rises into view while you scroll. Graphs, Quick Rate, chat and the box office lists have their own motion.
const SEL = '.card, .linkcard, .pcard, .stat3 > *, .screen h2, .screen h3, .me-head, .journey-sum, .dres, .pick, .uprow > h3';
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
