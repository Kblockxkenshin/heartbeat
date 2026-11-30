// "Ask Heartbeat": a small helper in the corner. It understands plain questions about movies and the app,
// and answers from real data (TMDB + JustWatch through our /api/tmdb). No paid AI, nothing made up.
import { $, esc, buzz, reduced } from './ui.js';
import { CONFIG } from './config.js';

const img = p => p ? `${CONFIG.imageBase}w185${p}` : '';
const api = q => fetch(`/api/tmdb?${q}`).then(r => r.ok ? r.json() : Promise.reject(r.status));
const today = () => new Date().toISOString().slice(0, 10);
const KEY = 'hb_ask_log';
let open = false, busy = false, log = [];
try { log = JSON.parse(sessionStorage.getItem(KEY) || '[]').slice(-30); } catch (e) { log = []; }
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(log.slice(-30))); } catch (e) { /* ignore */ } };

const GENRES = { action: 28, adventure: 12, animated: 16, animation: 16, anime: 16, cartoon: 16, comedy: 35, funny: 35, laugh: 35, crime: 80, documentary: 99, docu: 99, drama: 18, sad: 18, emotional: 18, family: 10751, kids: 10751, fantasy: 14, history: 36, historical: 36, horror: 27, scary: 27, music: 10402, musical: 10402, mystery: 9648, romance: 10749, romantic: 10749, love: 10749, 'sci-fi': 878, scifi: 878, 'science fiction': 878, space: 878, thriller: 53, suspense: 53, war: 10752, western: 37 };
const TV_GENRES = { 28: 10759, 12: 10759, 878: 10765, 14: 10765, 10752: 10768, 27: 9648, 53: 80, 10749: 18, 36: 18 };
const SVC = { netflix: 'netflix', prime: 'prime', amazon: 'prime', disney: 'disney', 'disney+': 'disney', hbo: 'max', max: 'max', hulu: 'hulu', apple: 'apple', peacock: 'peacock', paramount: 'paramount', hotstar: 'hotstar', jiohotstar: 'hotstar', bollywood: 'indian', indian: 'indian', telugu: 'indian', tamil: 'indian', hindi: 'indian' };
const SUGGEST = ['Movies like Interstellar', 'Something scary on Netflix', 'Where can I watch Breaking Bad?', 'Is Pushpa 2 a hit?', 'What is the line graph?'];

/* ---------- understanding the question ---------- */
const clean = s => s.replace(/[?!.]+$/g, '').replace(/^(please|pls|hey|yo|can you|could you|i want|i need)\s+/i, '').trim();
async function findTitle(name) {
  const n = name.replace(/^(the movie|the show|the series|movie|show|series)\s+/i, '').replace(/\s+(movie|show|series|film)$/i, '').trim();
  if (n.length < 2) return null;
  const d = await api(`q=${encodeURIComponent(n)}`).catch(() => ({ results: [] }));
  return (d.results || []).find(x => (x.type === 'movie' || x.type === 'tv') && (!x.date || x.date <= today())) || null;
}
async function answer(raw) {
  const q = clean(raw), l = q.toLowerCase();
  // App help
  if (/\b(line ?graph|heartbeat (line|graph)|graph|journey|where it gets good)\b/.test(l) && !/box ?office/.test(l))
    return { text: 'The Heartbeat line shows how people felt from the first minute to the last. High points are where it gets good, dips are where people got bored. Every movie and show has one, and your ratings shape it.', acts: [['Show me a real one', 'graph:heartbeat']] };
  if (/^(how (do|can) i )?(rate|swipe)|how does (rating|quick rate)/.test(l))
    return { text: 'Open Quick Rate and swipe: right if you loved it, left if not, up if you haven’t seen it. On any movie page you can also rate the start, middle and end.', acts: [['Open Quick Rate', '#/rate']] };
  if (/\b(friend|add people|invite)\b/.test(l))
    return { text: 'Go to Friends to find people, send invites and chat. You can send any movie into a chat with the clapper button.', acts: [['Open Friends', '#/friends']] };
  if (/\b(tutorial|tour|how does this (app|site) work|help)\b/.test(l))
    return { text: 'Here’s the quick tour again.', acts: [['Start the tour', 'tour']] };
  if (/^(hi|hello|hey|yo|sup|what'?s up)\b/.test(l))
    return { text: 'Hey! Ask me for movies like one you love, where to stream something, or how a film did at the box office.', chips: SUGGEST };
  if (/^box ?office$|^box ?office (today|now|this week)/.test(l))
    return { text: 'Here’s what’s in theaters and how it’s doing.', acts: [['Open Box office', '#/boxoffice']] };

  // "movies like X" / "similar to X"
  let m = l.match(/(?:(?:movies?|shows?|series|something|anything|stuff)\s+)?(?:like|similar to)\s+(.+)/);
  if (m && !/^(to watch|watching)/.test(m[1])) {
    const t = await findTitle(q.slice(q.toLowerCase().lastIndexOf(m[1])));
    if (!t) return { text: `I couldn’t find “${m[1]}”. Try the full name?` };
    const d = await api(`recs=${t.type}:${t.id}`).catch(() => ({ results: [] }));
    if (!d.results?.length) return { text: `I don’t have good matches for ${t.name} yet.` };
    return { text: `If you liked ${t.name} (${t.year}), try these:`, cards: d.results.slice(0, 8) };
  }
  // "where can I watch X"
  m = l.match(/(?:where(?: can| do)? (?:i|we|u|you)? ?(?:watch|stream|see)|where (?:is|to watch|to stream)|is (.+?) on (?:netflix|prime|disney|hulu|max)|stream(?:ing)?)\s*(.*)/);
  if (m && (m[2] || m[1])) {
    const t = await findTitle(q.slice(q.length - (m[2] || m[1]).length));
    if (!t) return { text: 'Which movie or show? Try the full name.' };
    const w = await api(`where=${t.type}:${t.id}`).catch(() => null);
    if (!w) return { text: 'I couldn’t check streaming right now. Try again in a minute.' };
    const parts = [];
    if (w.stream.length) parts.push(`Streaming on ${w.stream.join(', ')}.`);
    if (w.rent.length) parts.push(`Rent on ${w.rent.slice(0, 4).join(', ')}.`);
    if (!w.stream.length && w.buy.length) parts.push(`Buy on ${w.buy.slice(0, 4).join(', ')}.`);
    if (w.india.length) parts.push(`In India: ${w.india.join(', ')}.`);
    return { text: parts.length ? `${t.name} (${t.year}): ${parts.join(' ')}` : `${t.name} isn’t on any streaming service in the US right now.`, cards: [t], note: 'Streaming info from JustWatch. It can change.', acts: [['See where it gets good', `#/t/tmdb-${t.type}-${t.id}`]] };
  }
  // box office: "is X a hit" / "box office of X" / "X collection"
  m = l.match(/(?:is|was)\s+(.+?)\s+a\s+(?:hit|flop|blockbuster|success|disaster)|box ?office (?:of|for)\s+(.+)|(.+?)\s+(?:box ?office|collections?|earnings|budget)$/);
  if (m) {
    const name = m[1] || m[2] || m[3];
    const t = await findTitle(q.slice(l.indexOf(name), l.indexOf(name) + name.length));
    if (!t || t.type !== 'movie') return { text: t ? `${t.name} is a show, so there’s no box office for it.` : `I couldn’t find “${name}”.` };
    const b = await api(`bo=${t.id}`).catch(() => null);
    const usd = n => n >= 1e9 ? `$${(n / 1e9).toFixed(2)} billion` : `$${Math.round(n / 1e6)} million`;
    const rev = b?.revenue_usd, bud = b?.budget_usd;
    // Same verdict scale as the Box office page: compares earnings to twice the budget.
    const running = b?.release_date && (Date.now() - Date.parse(b.release_date)) < 60 * 864e5;
    const r = rev && bud ? rev / (bud * 2) : null;
    const v = r == null ? null : r >= 3 ? (r >= 8 ? 'Industry hit' : 'Blockbuster') : r >= 2 ? 'Super hit' : r >= 1.25 ? 'Hit' : r >= 1 ? 'Average' : running ? null : r >= .75 ? 'Flop' : r >= .5 ? 'Utter flop' : 'Disaster';
    const text = rev ? `${t.name} made about ${usd(rev)} worldwide${bud ? ` on a ${usd(bud)} budget` : ''}.${v ? ` Verdict: ${v}.` : running ? ' It’s still in theaters, so no verdict yet.' : ''} Open it for the full line graph.` : `I don’t have box office numbers for ${t.name} yet, but its page has everything we know.`;
    return { text, cards: [t], acts: [['Open the box office graph', `#/boxoffice/tmdb-${t.id}`]] };
  }
  // recommendations by mood / genre / service
  const svc = Object.keys(SVC).find(k => new RegExp(`\\b${k.replace('+', '\\+')}\\b`).test(l));
  const gk = Object.keys(GENRES).find(k => new RegExp(`\\b${k}\\b`).test(l));
  const wantsRec = /\b(recommend|suggest|what should i|something|anything|good|best|top|watch tonight|bored)\b/.test(l) || svc || gk;
  if (wantsRec) {
    const type = /\b(show|shows|series|tv)\b/.test(l) ? 'tv' : 'movie';
    let g = gk ? GENRES[gk] : null; if (g && type === 'tv') g = TV_GENRES[g] || g;
    const page = 1 + Math.floor(Math.random() * 3);
    const d = await api(`pick=${type}&svc=${SVC[svc] || ''}${g ? `&genre=${g}` : ''}&page=${page}`).catch(() => ({ results: [] }));
    const list = (d.results || []).sort(() => Math.random() - .5).slice(0, 8);
    if (!list.length) return { text: 'I couldn’t find anything for that. Try a different service or genre.' };
    const what = `${gk ? gk.replace(/^\w/, c => c.toUpperCase()) + ' ' : ''}${type === 'tv' ? 'shows' : 'movies'}${svc ? ` on ${svc.replace(/^\w/, c => c.toUpperCase())}` : ''}`;
    return { text: `${what} people love right now:`, cards: list, acts: [['Show me more', `ask:${raw}`]] };
  }
  // otherwise: treat it as a title
  const t = await findTitle(q);
  if (t) return { text: `${t.name} (${t.year}), ${t.type === 'tv' ? 'show' : 'movie'}. Want to see where it gets good, where to stream it, or more like it?`, cards: [t],
    acts: [['Where it gets good', `#/t/tmdb-${t.type}-${t.id}`], ['Where to watch', `ask:where can I watch ${t.name}`], ['More like this', `ask:movies like ${t.name}`]] };
  return { text: 'I can help with movies like one you love, where to stream something, box office results, or how the app works.', chips: SUGGEST };
}

/* ---------- UI ---------- */
function bubble(m) {
  if (m.me) return `<div class="am me"><div>${esc(m.text)}</div></div>`;
  return `<div class="am bot"><div>${esc(m.text)}${m.cards?.length ? `<div class="acards">${m.cards.map(c => `<a class="acard" href="#/t/tmdb-${c.type}-${c.id}"><span>${c.poster_path ? `<img src="${esc(img(c.poster_path))}" alt="" loading="lazy">` : ''}</span><b>${esc(c.name)}</b><small>${esc(c.year || '')}</small></a>`).join('')}</div>` : ''}
    ${m.note ? `<small class="anote2">${esc(m.note)}</small>` : ''}
    ${(m.acts || []).length ? `<div class="aacts">${m.acts.map(([l, a]) => `<button data-act="${esc(a)}">${esc(l)}</button>`).join('')}</div>` : ''}
    ${(m.chips || []).length ? `<div class="aacts">${m.chips.map(c => `<button data-act="ask:${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}</div></div>`;
}
function draw() {
  const box = $('#asklog'); if (!box) return;
  box.innerHTML = (log.length ? '' : bubble({ text: 'Hi! I’m your movie helper. Ask me anything about movies, shows or this app.', chips: SUGGEST })) + log.map(bubble).join('') + (busy ? '<div class="am bot"><div class="adots"><i></i><i></i><i></i></div></div>' : '');
  box.scrollTop = box.scrollHeight;
}
async function ask(text) {
  text = String(text || '').trim().slice(0, 200); if (!text || busy) return;
  log.push({ me: 1, text }); busy = true; draw();
  let a; try { a = await answer(text); } catch (e) { a = { text: 'Something went wrong. Try again in a moment.' }; }
  busy = false; log.push(a); save(); draw();
}
async function act(a) {
  if (a.startsWith('ask:')) return ask(a.slice(4));
  if (a === 'tour') { toggle(false); (await import('./tour.js')).startTour(); return; }
  if (a.startsWith('graph:')) { toggle(false); (await import('./tour.js')).showGraph(a.slice(6)); return; }
  toggle(false); location.hash = a;
}
export function toggle(want = !open) {
  open = want; const p = $('#askp'), b = $('#askbtn'); if (!p) return;
  p.hidden = !open; b.setAttribute('aria-expanded', open); b.classList.toggle('on', open);
  const hb = $('.hb', b); if (hb) { hb.style.transform = ''; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  if (open) { draw(); setTimeout(() => $('#askin')?.focus(), 50); buzz(8); }
}
/**
 * The corner heart works like a heart monitor: a bright dot draws the line,
 * leaving a fading trail. When the dot hits the spike, the heart beats twice
 * (lub-dub), flashes and sends out rings. Hovering makes the heart race.
 */
function pulse() {
  const b = $('#askbtn'), svg = $('.hb', b), P = $('.hbt', b);
  if (!svg || !P) return;
  const trails = [...b.querySelectorAll('.hbt')], dot = $('.hbdot', b), flash = $('.hbflash', b), rings = [...b.querySelectorAll('.hbr')];
  if (reduced()) { trails.forEach(t => { t.style.strokeDasharray = 'none'; }); dot.style.display = 'none'; return; }
  // Phones: the same beat done purely in CSS (runs on the graphics chip, no per-frame script).
  if (document.documentElement.classList.contains('lite')) { b.classList.add('cssbeat'); trails.forEach(t => { t.style.strokeDasharray = 'none'; }); return; }
  let L = 0, spike = 0.5, ph = 0, last = performance.now(), beat = false, hover = false, per = 1250;
  const W = [0.7, 0.34, 0.12];        // trail lengths (long + dim → short + bright)
  const g = x => Math.exp(-(x * x) / 0.0016);
  b.addEventListener('pointerenter', () => { hover = true; });
  b.addEventListener('pointerleave', () => { hover = false; });
  const setup = () => {
    L = P.getTotalLength(); if (!L) return false;
    for (let l = 0; l < L; l += 0.25) if (P.getPointAtLength(l).y < 8) { spike = l / L; break; }
    trails.forEach((t, i) => { t.style.strokeDasharray = `${W[i] * L} ${L * 4}`; });
    return true;
  };
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min(now - last, 100); last = now;
    if (b.hidden || document.hidden || b.classList.contains('on')) return;
    if (!L && !setup()) return;
    per += ((hover ? 640 : 1250) - per) * Math.min(1, dt / 350);   // ease between calm and racing
    ph += dt / per;
    if (ph >= 1) { ph -= 1; beat = false; }
    const hf = ph * 1.6;               // head runs past the end so the trail can leave
    trails.forEach((t, i) => { t.style.strokeDashoffset = -(hf * L - W[i] * L); });
    const pt = P.getPointAtLength(Math.min(hf, 1) * L);
    dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y); dot.style.opacity = hf <= 1 ? 1 : 0;
    if (!beat && hf >= spike) { beat = true; rings.forEach(r => { r.classList.remove('go'); void r.getBoundingClientRect(); r.classList.add('go'); }); }
    const d = (hf - spike) / 1.6;
    const k = g(d - 0.02) + 0.55 * g(d - 0.15);
    svg.style.transform = `scale(${(1 + 0.11 * k).toFixed(4)})`;
    b.style.setProperty('--glow', (1 + 0.35 * k).toFixed(4));
    flash.style.opacity = (0.5 * k).toFixed(3);
  };
  requestAnimationFrame(frame);
}
/** Put the button + panel on the page (once). */
export function mountAssistant() {
  if ($('#askbtn')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <button id="askbtn" aria-label="Ask Heartbeat" aria-controls="askp" aria-expanded="false" title="Ask Heartbeat"><svg class="hbr" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z"/></svg><svg class="hbr" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z"/></svg><svg class="hb" viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="hbg" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#3a4a0e"/><stop offset=".55" stop-color="#141a04"/><stop offset="1" stop-color="#070802"/></radialGradient><clipPath id="hbc"><path d="M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z"/></clipPath></defs><path class="hbf" d="M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z"/><path class="hbflash" d="M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z"/><g clip-path="url(#hbc)"><path class="hbgrid" d="M0 16H64M0 26H64M0 36H64M0 46H64M12 0V64M22 0V64M32 0V64M42 0V64M52 0V64"/><path class="hbt t1" d="M0 31h15l3-4 3 4h4l3 5 4-25 4 33 3-13h6l4-6 5 6h15"/><path class="hbt t2" d="M0 31h15l3-4 3 4h4l3 5 4-25 4 33 3-13h6l4-6 5 6h15"/><path class="hbt t3" d="M0 31h15l3-4 3 4h4l3 5 4-25 4 33 3-13h6l4-6 5 6h15"/><circle class="hbdot" r="2.6" cx="-9" cy="31"/></g><path class="hbs" d="M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z"/></svg><span class="askx" aria-hidden="true">×</span><span class="askbpm" aria-hidden="true">ASK</span></button>
    <section id="askp" role="dialog" aria-label="Ask Heartbeat" hidden>
      <header><span class="aico"><svg viewBox="0 0 64 64" aria-hidden="true"><path class="mh" d="M32 57C12 43 4 33 4 21 4 12 11 5 19.5 5c5.4 0 9.6 2.9 12.5 7.6C34.9 7.9 39.1 5 44.5 5 53 5 60 12 60 21c0 12-8 22-28 36z"/><path class="ml" d="M8 31h14l3 5 4-18 4 24 3-11h20"/></svg></span><div><b>Ask Heartbeat</b><small>Movies, streaming, box office, help</small></div>
        <button class="aclr" id="askclr" aria-label="Clear chat">Clear</button><button class="aclose" id="askclose" aria-label="Close">×</button></header>
      <div id="asklog" role="log" aria-live="polite"></div>
      <form id="askf" autocomplete="off"><input id="askin" maxlength="200" placeholder="Ask about any movie or show…" aria-label="Ask a question" enterkeyhint="send"><button aria-label="Send"><i class="i i-send" aria-hidden="true"></i></button></form>
    </section>`);
  $('#askbtn').onclick = () => toggle();
  pulse();
  $('#askclose').onclick = () => toggle(false);
  $('#askclr').onclick = () => { log = []; save(); draw(); };
  $('#askf').onsubmit = e => { e.preventDefault(); const i = $('#askin'); const v = i.value; i.value = ''; ask(v); };
  $('#asklog').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); const c = e.target.closest('.acard'); if (c) toggle(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) toggle(false); });
}
/** Hide the corner button where it would get in the way. */
export function placeAssistant(page) {
  const b = $('#askbtn'); if (!b) return;
  const phone = !matchMedia('(min-width: 768px)').matches;
  const hide = ['taste', 'chat', 'signin', 'welcome', 'play', 'wrapped'].includes(page) || (phone && page === 'rate');
  b.hidden = hide; if (hide) toggle(false);
}
export function openAssistant(prompt) { mountAssistant(); toggle(true); if (prompt) ask(prompt); }
