// The "journey" model: heartbeat graph, where it gets good, where people quit.
// Sample numbers are generated from each title's shape until real users rate it.
import { TAGS, TAGC } from './data.js';
import { U } from './store.js';
import { esc } from './ui.js';

const hash = s => { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return h >>> 0; };
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const argmax = a => a.reduce((b, v, i) => v > a[b] ? i : b, 0);
const shapeAt = (sh, x) => { if (sh.length < 2) return sh[0] ?? .5; const p = x * (sh.length - 1), i = Math.floor(p), f = p - i; return i >= sh.length - 1 ? sh.at(-1) : sh[i] * (1 - f) + sh[i + 1] * f; };

export function timeline(t) {
  if (t.type === 'movie') { const n = Math.ceil((t.runtime || 110) / 15); return Array.from({ length: n }, (_, i) => ({ s: i * 15 + 'm', l: 'minute ' + i * 15 })); }
  const s = t.seasons || [8];
  if (s.length > 1) return s.map((_, i) => ({ s: 'S' + (i + 1), l: 'Season ' + (i + 1) }));
  return Array.from({ length: s[0] }, (_, i) => ({ s: 'E' + (i + 1), l: 'Episode ' + (i + 1) }));
}

const JC = {};
export function journey(t) {
  const k = t.id;
  if (!JC[k]) {
    const tl = timeline(t), n = tl.length, r = rng(hash(k));
    const pts = tl.map((lab, i) => {
      const x = n > 1 ? i / (n - 1) : 0, I = clamp(shapeAt(t.shape, x) + (r() - .5) * .22, 0, 1);
      const tw = (t.twists || []).some(f => Math.abs(f - x) < .5 / n), v = 20 + Math.round(r() * 40), f = t.flavor;
      const w = { 'Boring': (1 - I) ** 2 * 1.3, 'Amazing': I * I * 1.3, 'Funny': f.funny * (.3 + r() * .5), 'Scary': f.scary * (.3 + r() * .5) * (.5 + I), 'Sad': f.sad * (.2 + r() * .5) * (.4 + x), 'Plot twist': tw ? 1.4 : (I > .7 ? .15 * r() : .02) };
      const sum = Object.values(w).reduce((a, b) => a + b, 0), tags = {};
      TAGS.forEach(g => tags[g] = Math.round(w[g] / sum * v));
      return { ...lab, I, tags };
    });
    let g = pts.findIndex(p => p.I >= .62); if (g < 0) g = argmax(pts.map(p => p.I));
    const gotGood = pts.map((_, i) => Math.round(120 * Math.exp(-((i - g) ** 2) / (2 * (n > 6 ? 1.3 : .7))) * (.85 + r() * .3)));
    const quits = pts.map((p, i) => i === n - 1 ? 0 : Math.round((1 - p.I) * 34 * (1 - i / n * .65) * (.7 + r() * .6)));
    JC[k] = { pts, gotGood, quits };
  }
  const b = JC[k];
  const pts = b.pts.map(p => ({ ...p, tags: { ...p.tags } }));
  U.tags.filter(x => x.k === k).forEach(x => { if (pts[x.i]) pts[x.i].tags[x.tag]++; });
  const gotGood = b.gotGood.slice(), quits = b.quits.slice();
  if (U.gotGood[k] != null) gotGood[U.gotGood[k]]++;
  if (U.quit[k] != null) quits[U.quit[k]]++;
  return { pts, gotGood, quits, tl: timeline(t) };
}
export const beat = tg => { const tot = Object.values(tg).reduce((a, b) => a + b, 0) || 1; return (tg['Amazing'] + tg['Plot twist'] * 1.25 + tg['Funny'] * .7 + tg['Scary'] * .85 + tg['Sad'] * .65 - tg['Boring'] * 1.1) / tot; };
export const dom = tg => TAGS.reduce((b, g) => tg[g] > tg[b] ? g : b, TAGS[0]);

/** Smooth heartbeat line as SVG. Tappable columns carry data-pt. */
export function heartbeatSVG(t, J, sel) {
  const W = 360, H = 170, P = 18, top = 26, bot = H - 30, n = J.pts.length;
  const raw = J.pts.map(p => beat(p.tags)), vals = raw.map((v, i) => (raw[i - 1] ?? v) * .25 + v * .5 + (raw[i + 1] ?? v) * .25);
  const mn = Math.min(...vals) - .1, mx = Math.max(...vals) + .1;
  const xs = vals.map((_, i) => n > 1 ? P + i * (W - 2 * P) / (n - 1) : W / 2), ys = vals.map(v => bot - (v - mn) / (mx - mn) * (bot - top));
  let d = `M${xs[0]},${ys[0]}`;
  for (let i = 0; i < n - 1; i++) { const x0 = xs[i - 1] ?? xs[i], y0 = ys[i - 1] ?? ys[i], x3 = xs[i + 2] ?? xs[i + 1], y3 = ys[i + 2] ?? ys[i + 1]; d += ` C${xs[i] + (xs[i + 1] - x0) / 6},${ys[i] + (ys[i + 1] - y0) / 6} ${xs[i + 1] - (x3 - xs[i]) / 6},${ys[i + 1] - (y3 - ys[i]) / 6} ${xs[i + 1]},${ys[i + 1]}`; }
  const step = n > 1 ? (W - 2 * P) / (n - 1) : W, every = n > 12 ? 3 : n > 8 ? 2 : 1, pk = argmax(vals);
  // First time a title's graph is shown it draws itself; after that (e.g. tapping a point) it stays put.
  const fresh = !DRAWN.has(t.id); DRAWN.add(t.id);
  const LITE = document.documentElement.classList.contains('lite');
  const area = `${d} L${xs[n - 1]},${bot} L${xs[0]},${bot} Z`, uid = 'g' + String(t.id).replace(/\W/g, '');
  return `<svg class="hbg${fresh ? ' fresh' : ''}" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Heartbeat graph: how people felt across ${esc(t.name)}" style="display:block;font-family:Inter,system-ui,sans-serif;overflow:visible">
  <defs><linearGradient id="${uid}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6F432" stop-opacity=".32"/><stop offset="1" stop-color="#C6F432" stop-opacity="0"/></linearGradient>
  <filter id="${uid}f" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="4"/></filter></defs>
  <line x1="${P}" x2="${W - P}" y1="${bot}" y2="${bot}" stroke="#1F1F1F" stroke-width="1"/>
  <path class="hbarea" d="${area}" fill="url(#${uid}a)"/>
  <path class="hbglow" d="${d}" fill="none" stroke="#C6F432" stroke-width="${LITE ? 7 : 6}" stroke-linecap="round" ${LITE ? 'opacity=".16"' : `filter="url(#${uid}f)" opacity=".55"`} pathLength="1"/>
  <path class="hbline" d="${d}" fill="none" stroke="#C6F432" stroke-width="2.4" stroke-linecap="round" pathLength="1"/>
  ${LITE ? '' : `<circle class="hbcomet" r="3.2" fill="#fff"><animateMotion dur="3.4s" begin="${fresh ? '1.6s' : '0s'}" repeatCount="indefinite" path="${d}" keyPoints="0;1" keyTimes="0;1" calcMode="linear"/></circle>`}
  <g class="hbpeak" style="--d:${(pk / Math.max(1, n - 1) * 1.3 + 0.2).toFixed(2)}s"><circle class="pkring" cx="${xs[pk]}" cy="${ys[pk]}" r="7" fill="none" stroke="#C6F432" stroke-width="1.5"/><circle cx="${xs[pk]}" cy="${ys[pk]}" r="4" fill="#C6F432"/>
  <text x="${xs[pk]}" y="${ys[pk] - 14}" text-anchor="middle" font-size="10" font-weight="600" letter-spacing="1.5" fill="#C6F432">PEAK</text></g>
  ${xs.map((x, i) => `<circle class="hbpt" style="--d:${(i / Math.max(1, n - 1) * 1.3 + 0.15).toFixed(2)}s" cx="${x}" cy="${ys[i]}" r="${i === sel ? 6 : 3.5}" fill="${i === sel ? '#C6F432' : '#0A0A0A'}" stroke="${i === sel ? '#C6F432' : '#8A8A8A'}" stroke-width="1.5"/>`).join('')}
  ${J.tl.map((x, i) => i % every === 0 || i === n - 1 ? `<text x="${xs[i]}" y="${bot + 18}" fill="#8A8A8A" font-size="10" font-weight="500" text-anchor="middle">${esc(x.s)}</text>` : '').join('')}
  <g class="hbscrub" opacity="0"><line y1="${top - 14}" y2="${bot}" stroke="#C6F432" stroke-opacity=".5" stroke-dasharray="3 3"/><circle r="5" fill="#C6F432"/></g>
  ${xs.map((x, i) => `<rect data-pt="${i}" data-x="${x}" data-y="${ys[i]}" data-l="${esc(J.tl[i].l)}" x="${x - step / 2}" y="0" width="${step}" height="${H}" fill="transparent" style="cursor:pointer"><title>${esc(J.tl[i].l)}</title></rect>`).join('')}
  </svg>`;
}
const DRAWN = new Set();
