// Upcoming: Indian movies (India dates) and Hollywood movies (US dates) releasing in the next six months.
//   #/upcoming   Sections (new releases, then one row per language), a list, or a month calendar on desktop.
// "Notify me" saves a reminder (server for members, this device for guests) that shows in the app on release day.
import { cloud, plain } from '../cloud.js';
import { U, toggleSave } from '../store.js';
import { $, $$, esc, ic, toast, poster, hydratePosters, wide, buzz } from '../ui.js';
import { reveal } from '../motion.js';
import { CONFIG } from '../config.js';

export const LANGS = { hi: 'Hindi', te: 'Telugu', ta: 'Tamil', ml: 'Malayalam', kn: 'Kannada', bn: 'Bengali', mr: 'Marathi', pa: 'Punjabi', gu: 'Gujarati', or: 'Odia', as: 'Assamese' };
/** Upcoming also shows Hollywood (English, US release dates). Hindi first, then Hollywood, then the rest. */
const ULANGS = { hi: 'Hindi', en: 'Hollywood', ...LANGS };
const LOCAL = 'hb_reminders';
const st = { list: null, hype: {}, lang: '', month: '', genre: '', sort: 'date', view: 'sec', recent: [], cal: null, mine: new Set(), loading: null };

const idOfM = m => `tmdb-movie-${m.id}`;
const keyOfM = m => `movie:${m.id}`;
const dayMs = 864e5;
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const dateOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const daysTo = s => Math.round((dateOf(s) - today()) / dayMs);
export const countdown = s => { const n = daysTo(s); return n < 0 ? 'Out now' : n === 0 ? 'Out today' : n === 1 ? 'Releases tomorrow' : `Releases in ${n} days`; };
const fmtDay = s => dateOf(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const monthKey = s => s.slice(0, 7);
const monthName = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };

function localRem() { try { return JSON.parse(localStorage.getItem(LOCAL) || '{}'); } catch (e) { return {}; } }
function saveLocalRem(o) { try { localStorage.setItem(LOCAL, JSON.stringify(o)); } catch (e) { /* storage full or blocked */ } }

/** Load every page once per visit (max 100 films). */
async function load() {
  if (st.list) return st.list;
  if (st.loading) return st.loading;
  st.loading = (async () => {
    try { const c = JSON.parse(sessionStorage.getItem('hb_upcoming5') || 'null'); if (c && Date.now() - c.at < 3 * 3600e3) { st.recent = c.recent || []; return (st.list = c.list); } } catch (e) { /* ignore */ }
    // New releases: Indian movies that came out in theaters in the last 7 days (India dates).
    const recentP = Promise.all([1, 2].map(p => fetch(`/api/tmdb?playing=1&page=${p}`).then(r => r.ok ? r.json() : { results: [] }).catch(() => ({ results: [] }))))
      .then(rs => { const seen = new Set(); return rs.flatMap(x => x.results || []).filter(m => m.date && daysTo(m.date) < 0 && daysTo(m.date) >= -7 && !seen.has(m.id) && seen.add(m.id))
        .map(m => ({ director: [], cast: [], genres: [], ...m })).sort((a, b) => b.date.localeCompare(a.date)); });
    const get = p => fetch(`/api/tmdb?upcoming=1&page=${p}`).then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load upcoming movies.')));
    // Hollywood (US dates), up to 3 pages.
    // Two passes so nothing big is missed: the most popular films of the next six months (Avengers, Dune...)
    // plus the very next ones by date. Same for Indian films.
    const opt = u => fetch(u).then(r => r.ok ? r.json() : { results: [] }).catch(() => ({ results: [] }));
    const hwP = Promise.all([...[1, 2, 3, 4, 5].map(p => opt(`/api/tmdb?upcoming=1&lang=en&sort=pop&page=${p}`)), opt('/api/tmdb?upcoming=1&lang=en&page=1'),
      ...[1, 2, 3].map(p => opt(`/api/tmdb?upcoming=1&sort=pop&page=${p}`))]);
    const first = await get(1);
    const rest = [...await Promise.all(Array.from({ length: Math.max(0, (first.total_pages || 1) - 1) }, (_, i) => get(i + 2).catch(() => ({ results: [] })))), ...await hwP];
    const seen = new Set(), list = [];
    for (const m of [first, ...rest].flatMap(x => x.results || [])) if (m.date && !seen.has(m.id)) { seen.add(m.id); list.push(m); }
    list.sort((a, b) => a.date.localeCompare(b.date));
    st.recent = await recentP;
    try { sessionStorage.setItem('hb_upcoming5', JSON.stringify({ at: Date.now(), list, recent: st.recent })); } catch (e) { /* ignore */ }
    return (st.list = list);
  })();
  try { return await st.loading; } finally { st.loading = null; }
}
async function loadHype(list) {
  if (!cloud.sb || !list.length) return;
  try { const { data } = await cloud.sb.rpc('upcoming_hype', { p_keys: list.map(keyOfM) }); st.hype = data || {}; } catch (e) { /* counts are optional */ }
}
async function loadMine() {
  st.mine = new Set(Object.keys(localRem()));
  if (cloud.user && cloud.sb) {
    try { const { data } = await cloud.sb.rpc('my_release_alerts'); (data || []).forEach(a => st.mine.add(a.key)); } catch (e) { /* ignore */ }
  }
}

function filtered() {
  let L = (st.list || []).filter(m => (!st.lang || m.lang === st.lang) && (!st.month || monthKey(m.date) === st.month) && (!st.genre || m.genres.includes(st.genre)));
  if (st.sort === 'hype') L = L.slice().sort((a, b) => (st.hype[keyOfM(b)] || 0) - (st.hype[keyOfM(a)] || 0) || a.date.localeCompare(b.date));
  return L;
}

function cardHTML(m) {
  const id = idOfM(m), saved = !!U.watchlist[id], on = st.mine.has(keyOfM(m)), n = st.hype[keyOfM(m)] || 0;
  const p = poster({ id, name: m.name, year: (m.first_date || m.date).slice(0, 4), type: 'movie', posterPath: m.poster_path, colors: ['#171717', '#171717'] }, { mine: false, small: true });
  return `<article class="upc">
    <a class="upc-p" href="#/t/${id}" aria-label="${esc(m.name)}">${p}</a>
    <div class="upc-b">
      <div class="upc-k"><span>${esc(ULANGS[m.lang] || m.lang.toUpperCase())}</span><span class="num">${esc(fmtDay(m.date))}</span></div>
      <h3><a href="#/t/${id}">${esc(m.name)}</a></h3>
      <div class="upc-cd ${daysTo(m.date) <= 7 ? 'soon' : ''}">${countdown(m.date)}</div>
      ${m.rerelease ? `<div class="meta rerel">Re-release · first came out in ${esc(m.first_date.slice(0, 4))}</div>` : ''}
      ${m.director.length ? `<div class="meta">Director · ${esc(m.director.join(', '))}</div>` : ''}
      ${m.cast.length ? `<div class="meta clamp1">Cast · ${esc(m.cast.join(', '))}</div>` : ''}
      ${n >= 3 ? `<div class="meta">${n} people want to watch</div>` : ''}
      <div class="upc-a">
        ${daysTo(m.date) > 0 ? `<button class="btn sm ${on ? '' : 'ghost'}" data-notify="${m.id}" aria-pressed="${on}">${ic(on ? 'bell-off' : 'bell')} ${on ? 'Reminder on' : 'Notify me'}</button>` : ''}
        <button class="btn sm ghost" data-wl="${m.id}" aria-pressed="${saved}">${ic(saved ? 'bookmark-check' : 'bookmark')} ${saved ? 'Saved' : 'Watchlist'}</button>
      </div>
    </div></article>`;
}

function calendarHTML(L) {
  const months = [...new Set((st.list || []).map(m => monthKey(m.date)))];
  if (!st.cal || !months.includes(st.cal)) st.cal = st.month || months[0];
  const [y, mo] = st.cal.split('-').map(Number);
  const first = new Date(y, mo - 1, 1), days = new Date(y, mo, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const byDay = {};
  L.filter(m => monthKey(m.date) === st.cal).forEach(m => (byDay[+m.date.slice(8)] ||= []).push(m));
  const i = months.indexOf(st.cal), t = today();
  const cells = Array.from({ length: lead }, () => '<div class="cal-d empty"></div>').concat(Array.from({ length: days }, (_, k) => {
    const d = k + 1, ms = byDay[d] || [], isToday = t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d;
    return `<div class="cal-d ${ms.length ? 'has' : ''} ${isToday ? 'today' : ''}"><span class="num">${d}</span>${ms.slice(0, 2).map(m => `<a href="#/t/${idOfM(m)}" class="cal-m" title="${esc(m.name)} · ${esc(ULANGS[m.lang] || '')}">${esc(m.name)}</a>`).join('')}${ms.length > 2 ? `<span class="meta">+${ms.length - 2} more</span>` : ''}</div>`;
  }));
  return `<div class="cal">
    <div class="cal-h"><button class="icon-btn" data-cal="-1" ${i <= 0 ? 'disabled' : ''} aria-label="Previous month">${ic('chevron-left')}</button>
      <h2>${esc(monthName(st.cal))}</h2>
      <button class="icon-btn" data-cal="1" ${i >= months.length - 1 ? 'disabled' : ''} aria-label="Next month">${ic('chevron-right')}</button></div>
    <div class="cal-g">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="cal-w">${d}</div>`).join('')}${cells.join('')}</div></div>`;
}

// Tall poster card for the rows: big poster, a countdown chip, quick buttons on the poster.
const shortCd = s => { const n = daysTo(s); return n < 0 ? 'Out now' : n === 0 ? 'Out today' : n === 1 ? 'Tomorrow' : `In ${n} days`; };
function posterCardHTML(m) {
  const id = idOfM(m), saved = !!U.watchlist[id], on = st.mine.has(keyOfM(m)), n = daysTo(m.date);
  const p = poster({ id, name: m.name, year: (m.first_date || m.date).slice(0, 4), type: 'movie', posterPath: m.poster_path, colors: ['#171717', '#171717'] }, { mine: false });
  return `<article class="upv">
    <div class="upv-pw"><a class="upv-p" href="#/t/${id}" aria-label="${esc(m.name)}">${p}</a>
      <span class="upv-cd ${n <= 0 ? 'out' : n <= 7 ? 'soon' : ''}">${shortCd(m.date)}</span>
      <span class="upv-acts">
        ${n > 0 ? `<button class="upv-b ${on ? 'on' : ''}" data-notify="${m.id}" aria-pressed="${on}" aria-label="${on ? 'Reminder on for' : 'Remind me about'} ${esc(m.name)}">${ic('bell')}</button>` : ''}
        <button class="upv-b ${saved ? 'on' : ''}" data-wl="${m.id}" aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Add'} ${esc(m.name)} ${saved ? 'from' : 'to'} watchlist">${ic(saved ? 'bookmark-check' : 'bookmark')}</button>
      </span></div>
    <h3><a href="#/t/${id}">${esc(m.name)}</a></h3>
    <div class="meta">${esc(ULANGS[m.lang] || m.lang.toUpperCase())} · ${esc(fmtDay(m.date))}</div>
    ${m.rerelease ? `<div class="meta rerel">Re-release · first came out in ${esc(m.first_date.slice(0, 4))}</div>` : ''}
  </article>`;
}

// "Up next" spotlight: the next few releases with a known director or cast, a big poster and a live countdown.
function spotPicks() {
  return (st.list || []).filter(m => daysTo(m.date) > 0 && !m.rerelease && m.poster_path && (m.director.length || m.cast.length)).slice(0, 5);
}
function spotlightHTML() {
  const P = spotPicks(); if (!P.length) return '';
  const img = m => `${CONFIG.imageBase}w500${m.poster_path}`;
  return `<section class="upspot" aria-label="Up next" aria-roledescription="carousel">
    ${P.map((m, i) => { const id = idOfM(m), on = st.mine.has(keyOfM(m)), saved = !!U.watchlist[id];
      return `<div class="uss ${i ? '' : 'on'}" data-i="${i}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${P.length}: ${esc(m.name)}" ${i ? 'aria-hidden="true"' : ''}>
      <div class="uss-bg" aria-hidden="true"><img src="${img(m)}" alt="" loading="${i ? 'lazy' : 'eager'}" decoding="async"></div>
      <a class="uss-p" href="#/t/${id}" tabindex="${i ? -1 : 0}"><img src="${img(m)}" alt="${esc(m.name)} poster" decoding="async"></a>
      <div class="uss-b">
        <div class="uss-k"><span class="uss-tag">Up next</span>${esc(ULANGS[m.lang] || m.lang.toUpperCase())} · ${esc(fmtDay(m.date))}</div>
        <h2>${esc(m.name)}</h2>
        ${m.director.length || m.cast.length ? `<div class="meta">${m.director.length ? `Director · ${esc(m.director.join(', '))}` : ''}${m.director.length && m.cast.length ? '<br>' : ''}${m.cast.length ? `Cast · ${esc(m.cast.join(', '))}` : ''}</div>` : ''}
        ${m.overview ? `<p class="uss-o">${esc(m.overview)}</p>` : ''}
        <div class="uss-cd" data-date="${m.date}" aria-label="${esc(countdown(m.date))}">${['days', 'hrs', 'min', 'sec'].map(u => `<span><b class="num" data-u="${u}">00</b><small>${u}</small></span>`).join('')}</div>
        <div class="uss-a">
          <button class="btn sm ${on ? '' : 'ghost'}" data-notify="${m.id}" aria-pressed="${on}" tabindex="${i ? -1 : 0}">${ic('bell')} ${on ? 'Reminder on' : 'Notify me'}</button>
          <button class="btn sm ghost" data-wl="${m.id}" aria-pressed="${saved}" tabindex="${i ? -1 : 0}">${ic(saved ? 'bookmark-check' : 'bookmark')} ${saved ? 'Saved' : 'Watchlist'}</button>
        </div>
      </div></div>`; }).join('')}
    ${P.length > 1 ? `<div class="uss-dots" role="tablist" aria-label="Choose a movie">${P.map((m, i) => `<button role="tab" aria-selected="${!i}" aria-label="${esc(m.name)}" data-go="${i}" class="${i ? '' : 'on'}"><i></i></button>`).join('')}</div>` : ''}
  </section>`;
}
let spotTimer = 0, tickTimer = 0, spotAt = 0;
function startSpot(app) {
  clearInterval(spotTimer); clearInterval(tickTimer);
  const box = $('.upspot', app); if (!box) return;
  const slides = $$('.uss', box), dots = $$('.uss-dots button', box);
  spotAt = Math.min(spotAt, slides.length - 1);
  const show = i => {
    spotAt = (i + slides.length) % slides.length;
    slides.forEach((s, k) => { const on = k === spotAt; s.classList.toggle('on', on); s.setAttribute('aria-hidden', String(!on)); s.querySelectorAll('a, button').forEach(x => x.tabIndex = on ? 0 : -1); });
    dots.forEach((d, k) => { d.classList.toggle('on', k === spotAt); d.setAttribute('aria-selected', String(k === spotAt)); });
    box.style.setProperty('--spotkey', spotAt); restartBar();
  };
  const restartBar = () => { box.classList.remove('run'); void box.offsetWidth; if (!paused) box.classList.add('run'); };
  let paused = false;
  const tick = () => {
    if (!document.body.contains(box)) { clearInterval(spotTimer); clearInterval(tickTimer); return; }
    box.querySelectorAll('.uss.on .uss-cd').forEach(cd => {
      const ms = Math.max(0, dateOf(cd.dataset.date) - Date.now()), v = { days: Math.floor(ms / 864e5), hrs: Math.floor(ms / 36e5) % 24, min: Math.floor(ms / 6e4) % 60, sec: Math.floor(ms / 1e3) % 60 };
      cd.querySelectorAll('[data-u]').forEach(b => { const t = String(v[b.dataset.u]).padStart(2, '0'); if (b.textContent !== t) { b.textContent = t; b.classList.remove('flip'); void b.offsetWidth; b.classList.add('flip'); } });
    });
  };
  dots.forEach(d => d.onclick = () => show(+d.dataset.go));
  box.onmouseenter = () => { paused = true; box.classList.remove('run'); };
  box.onmouseleave = () => { paused = false; restartBar(); };
  // swipe between movies on phones
  let x0 = null;
  box.addEventListener('pointerdown', e => { x0 = e.clientX; }, { passive: true });
  box.addEventListener('pointerup', e => { if (x0 != null && Math.abs(e.clientX - x0) > 50) show(spotAt + (e.clientX < x0 ? 1 : -1)); x0 = null; }, { passive: true });
  if (slides.length > 1) spotTimer = setInterval(() => { if (!paused && !document.hidden) show(spotAt + 1); }, 7000);
  tickTimer = setInterval(tick, 1000); tick(); show(spotAt);
}

/** Sections: New releases (out in the last week or today), then one row per language. */
function sectionsHTML() {
  const L = st.list || [];
  const fresh = [...L.filter(m => daysTo(m.date) === 0), ...st.recent];
  const row = (id, title, sub, ms, lang) => `<section class="upsec" id="${id}">
      <div class="sec"><h2>${esc(title)} <span class="upn">${ms.length}</span></h2>${lang ? `<button class="btn sm ghost" data-all="${lang}">See all</button>` : `<span class="meta">${esc(sub)}</span>`}</div>
      <div class="uprow2">${ms.map(posterCardHTML).join('')}</div></section>`;
  const later = L.filter(m => daysTo(m.date) > 0);
  const langs = Object.keys(ULANGS).filter(k => later.some(m => m.lang === k));
  return spotlightHTML() + (fresh.length ? row('up-new', 'New releases', 'Out now in theaters', fresh) : '')
    + langs.map(k => row(`up-${k}`, ULANGS[k], '', later.filter(m => m.lang === k), k)).join('');
}

function draw(app) {
  const body = $('#upbody', app); if (!body) return;
  const L = filtered();
  const showCal = st.view === 'cal' && wide();
  const showSec = st.view === 'sec' && !st.lang && !st.month && !st.genre && st.sort === 'date';
  $('#uphead', app).style.display = showSec ? 'none' : '';
  body.innerHTML = showSec ? sectionsHTML()
    : !L.length ? `<div class="card"><div class="mascot"><div>No movies match these filters yet.</div></div></div>`
    : showCal ? calendarHTML(L) : `<div class="upgrid">${L.map(cardHTML).join('')}</div>`;
  hydratePosters(body);
  if (showSec) startSpot(app);
  else if (!showCal) reveal($$('.upc', body).slice(0, 12));
  $('#upcount', app).textContent = `${L.length} film${L.length === 1 ? '' : 's'}`;
}

function controls() {
  const L = st.list || [];
  const months = [...new Set(L.map(m => monthKey(m.date)))];
  const genres = [...new Set(L.flatMap(m => m.genres))].sort();
  const langs = Object.keys(ULANGS).filter(k => L.some(m => m.lang === k));
  const sel = (id, label, all, opts, v) => `<label class="upsel"><span class="sr">${label}</span><select id="${id}">${[`<option value="">${all}</option>`, ...opts.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`)].join('')}</select></label>`;
  return `<div class="upctl">
    ${sel('uplang', 'Language', 'All languages', langs.map(k => [k, ULANGS[k]]), st.lang)}
    ${sel('upmonth', 'Month', 'Any month', months.map(k => [k, monthName(k)]), st.month)}
    ${sel('upgenre', 'Genre', 'All genres', genres.map(g => [g, g]), st.genre)}
    <div class="seg" role="group" aria-label="Sort">
      <button class="${st.sort === 'date' ? 'on' : ''}" data-sort="date" aria-pressed="${st.sort === 'date'}">Release date</button>
      <button class="${st.sort === 'hype' ? 'on' : ''}" data-sort="hype" aria-pressed="${st.sort === 'hype'}">Most anticipated</button></div>
    <div class="seg" role="group" aria-label="View">
      <button class="${st.view === 'sec' ? 'on' : ''}" data-view="sec" aria-pressed="${st.view === 'sec'}">${ic('clapperboard')} Sections</button>
      <button class="${st.view === 'list' ? 'on' : ''}" data-view="list" aria-pressed="${st.view === 'list'}">${ic('list')} List</button>
      ${wide() ? `<button class="${st.view === 'cal' ? 'on' : ''}" data-view="cal" aria-pressed="${st.view === 'cal'}">${ic('calendar-days')} Calendar</button>` : ''}</div>
  </div>`;
}

export async function renderUpcoming(app) {
  document.title = 'Upcoming — Heartbeat';
  app.innerHTML = `<div class="screen upcoming">
    <header class="hhead"><p class="eyebrow">Indian cinema + Hollywood</p><h1 class="display">Coming <em>soon.</em></h1>
      <p class="sub uplead">Hindi, Hollywood, Telugu, Tamil, Malayalam, Kannada and more, in the next six months.</p></header>
    <div id="upctlbox"></div>
    <div class="sec" id="uphead"><h2>Releases</h2><span class="meta" id="upcount"></span></div>
    <div id="upbody"><div class="upgrid">${'<div class="upc skel"></div>'.repeat(6)}</div></div>
    <p class="meta upnote">Dates come from TMDB and can change. Reminders show up in Heartbeat on release day.</p>
  </div>`;
  try {
    await Promise.all([load(), loadMine()]);
  } catch (e) {
    $('#upbody', app).innerHTML = `<div class="card"><div class="mascot"><div>${esc(plain(e))}</div><button class="btn sm ghost" id="upretry">Try again</button></div></div>`;
    $('#upretry', app).onclick = () => renderUpcoming(app);
    return;
  }
  if (!app.querySelector('.upcoming')) return;   // the person already left this page
  await loadHype(st.list);
  const ctl = $('#upctlbox', app);
  const redraw = () => { ctl.innerHTML = controls(); wire(); draw(app); };
  function wire() {
    $('#uplang', ctl).onchange = e => { st.lang = e.target.value; draw(app); };
    $('#upmonth', ctl).onchange = e => { st.month = e.target.value; st.cal = e.target.value || st.cal; draw(app); };
    $('#upgenre', ctl).onchange = e => { st.genre = e.target.value; draw(app); };
    $$('[data-sort]', ctl).forEach(b => b.onclick = async () => { st.sort = b.dataset.sort; if (st.sort === 'hype') await loadHype(st.list); redraw(); });
    $$('[data-view]', ctl).forEach(b => b.onclick = () => { st.view = b.dataset.view; redraw(); });
  }
  redraw();
  $('#upbody', app).onclick = async e => {
    const all = e.target.closest('[data-all]');
    if (all) { st.lang = all.dataset.all; st.view = 'list'; redraw(); $('#upctlbox', app).scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const cal = e.target.closest('[data-cal]');
    if (cal) { const months = [...new Set(st.list.map(m => monthKey(m.date)))]; st.cal = months[months.indexOf(st.cal) + +cal.dataset.cal] || st.cal; draw(app); return; }
    const wl = e.target.closest('[data-wl]');
    if (wl) { const m = [...st.list, ...st.recent].find(x => x.id === +wl.dataset.wl); const r = toggleSave(idOfM(m)); buzz(); toast(r.saved ? 'Added to your watchlist' : 'Removed from your watchlist'); draw(app); return; }
    const nb = e.target.closest('[data-notify]');
    if (nb) {
      const m = st.list.find(x => x.id === +nb.dataset.notify), key = keyOfM(m);
      nb.disabled = true;
      try {
        let on;
        if (cloud.user && cloud.sb) {
          const { data, error } = await cloud.sb.rpc('toggle_release_alert', { p_key: key, p_name: m.name, p_date: m.date });
          if (error) throw error; on = !!data;
        } else {
          const o = localRem(); on = !o[key]; if (on) o[key] = { name: m.name, date: m.date }; else delete o[key]; saveLocalRem(o);
        }
        if (on) st.mine.add(key); else st.mine.delete(key);
        buzz(); toast(on ? `We'll remind you when ${m.name} comes out.` : 'Reminder removed.');
      } catch (x) { toast(plain(x), 'sad'); }
      draw(app);
    }
  };
}

/** On app start: show reminders that are due (members: from the server; guests: from this device). */
export async function checkReminders() {
  const due = [];
  const o = localRem(); let changed = false;
  for (const [k, v] of Object.entries(o)) if (v.date && daysTo(v.date) <= 0) { due.push(v.name); delete o[k]; changed = true; }
  if (changed) saveLocalRem(o);
  if (cloud.user && cloud.sb) {
    try { const { data } = await cloud.sb.rpc('claim_release_alerts'); (data || []).forEach(a => due.push(a.name)); } catch (e) { /* older databases */ }
  }
  if (due.length) toast(due.length === 1 ? `${due[0]} is out now!` : `${due.length} movies on your reminder list are out now!`, 'wow');
}
