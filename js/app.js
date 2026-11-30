// App shell: router, responsive navigation (tabs / sidebar), search bar, detail modal,
// keyboard shortcuts, pull-to-refresh, offline banner and install prompt.
import { TITLES, BYID } from './data.js';
import { toggleSave, U, streakAlive, displayName, applyRemote, setSyncErrorHandler } from './store.js';
import { cloud, startCloud, onCloud, importLocal } from './cloud.js';
import { renderAuth, renderWelcome, needsSetup } from './screens/auth.js';
import { renderMyReviews } from './screens/reviews.js';
import { hydrate, apply, loadTitle, search as tmdbSearch } from './tmdb.js';
import { $, $$, esc, ic, hearts, celebrate, closeSheet, sheet, toast, wide, buzz, mascot, poster, hydratePosters } from './ui.js';
import { renderHome } from './screens/home.js';
import { renderDetail, openRate } from './screens/detail.js';
import { renderQuickRate } from './screens/quickrate.js';
import { renderMe } from './screens/me.js';
import { renderSearch, localSearch } from './screens/search.js';
import { renderMatch } from './screens/match.js';
import { renderList } from './screens/list.js';
import { renderFeed } from './screens/feed.js';
import { renderAbout } from './screens/about.js';
import { renderFriends, renderProfile, renderInvite, pendingInvite } from './screens/people.js';
import { avatar, socialReady } from './social.js';
import { refreshRequests } from './cloud.js';
import { renderChats, renderRoom, leaveRoom, watchInbox, unwatchInbox } from './screens/chat.js';
import { renderPlus, renderMovieNight } from './screens/plus.js';
import { renderWrapped } from './screens/wrapped.js';
import { renderPlay } from './screens/play.js';
import { renderSecurity } from './screens/security.js';
import { renderAdmin } from './screens/admin.js';
import { renderStudios, renderStudio, renderScreeners } from './screens/studio.js';
import { renderLegalDoc, renderLegalHub, renderContact, checkTerms } from './screens/legal.js';
import { renderUpcoming, checkReminders } from './screens/upcoming.js';
import { renderTaste, wantsTaste } from './screens/taste.js';
import { maybeTour, startTour } from './tour.js';
import { mountAssistant, placeAssistant } from './assistant.js';
import { renderBoxOffice } from './screens/boxoffice.js';
import { startTilt, startLife, screenIn, pageSwap, startAwe } from './motion.js';

TITLES.forEach(apply); // use cached TMDB info right away

/* ---------------- navigation ---------------- */
// Desktop: one quiet top bar (logo · links · search + profile). Phone: the same bar (logo + chat) and 5 bottom tabs.
const NAV = [
  { h: '#/', k: 'home', l: 'Home', i: 'house', tab: true },
  { h: '#/search', k: 'search', l: 'Search', i: 'search', tab: true, top: false },
  { h: '#/rate', k: 'rate', l: 'Rate', i: 'heart', tab: true },
  { h: '#/friends', k: 'friends', l: 'Friends', i: 'users', tab: true },
  { h: '#/chat', k: 'chat', l: 'Chat', i: 'message-circle' },
  { h: '#/upcoming', k: 'upcoming', l: 'Upcoming', i: 'calendar-days' },
  { h: '#/boxoffice', k: 'boxoffice', l: 'Box Office', i: 'chart-line' },
  { h: '#/play', k: 'play', l: 'Play', i: 'trophy' },
  { h: '#/me', k: 'me', l: 'Me', i: 'user', tab: true, top: false },
];
const LOGO = `<svg class="lmark" viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path d="M2 17h7l2.5-6 4 12 3-9 2 3H30" fill="none" stroke="#C6F432" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const dot = k => {
  const n = k === 'friends' ? (cloud.requests || 0) + (cloud.profile?.new_recs || 0) + (cloud.profile?.unread_notes || 0) : k === 'chat' ? (cloud.unreadChats || 0) + (cloud.chatRequests || 0) : 0;
  if (!n) return '';
  const what = k === 'friends' ? `new friend update${n === 1 ? '' : 's'}` : `new chat${n === 1 ? '' : 's'}`;
  return `<span class="ndot" aria-label="${n} ${what}">${n > 9 ? '9+' : n}</span>`;
};
let pillAt = -1;
/** Slide a finger along the bar: the highlight follows it, and letting go opens that tab. */
function dragPill(bar, tabs) {
  if (!bar) return;
  const pill = bar.querySelector('.pill'); let x0 = null, moved = false;
  const at = x => { const r = bar.getBoundingClientRect(); return Math.min(tabs.length - 1, Math.max(0, Math.floor((x - r.left) / (r.width / tabs.length)))); };
  bar.addEventListener('dragstart', e => e.preventDefault());   // links would otherwise start a native drag and cancel the slide
  bar.addEventListener('pointerdown', e => { x0 = e.clientX; moved = false; });
  bar.addEventListener('pointermove', e => {
    if (x0 === null) return;
    if (!moved && Math.abs(e.clientX - x0) > 10) { moved = true; bar.classList.add('drag'); pill.style.opacity = 1; try { bar.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } }
    if (moved) { const i = at(e.clientX); if (+pill.style.getPropertyValue('--i') !== i) { pill.style.setProperty('--i', i); buzz(6); } }
  });
  const end = e => {
    if (x0 === null) return; x0 = null; bar.classList.remove('drag');
    if (!moved) return;
    const i = at(e.clientX), go = tabs[i];
    const eat = ev => ev.preventDefault(); bar.addEventListener('click', eat, true); setTimeout(() => bar.removeEventListener('click', eat, true), 350);
    pillAt = i; if (go && location.hash !== go.h) location.hash = go.h;
  };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', () => { x0 = null; bar.classList.remove('drag'); if (pillAt >= 0) pill.style.setProperty('--i', pillAt); });
}
function chrome(active) {
  // Phone: floating glass pill. The light highlight slides to the open tab; you can also drag across it.
  const tabs = NAV.filter(n => n.tab), idx = tabs.findIndex(n => n.k === active);
  const meIc = cloud.profile ? `<span class="tav">${avatar(cloud.profile, 'sm')}</span>` : ic('user');
  $('#tabs').innerHTML = `<nav class="bar pillbar" aria-label="Main" style="--n:${tabs.length}"><span class="pill" aria-hidden="true" style="--i:${pillAt >= 0 ? pillAt : Math.max(idx, 0)};opacity:${idx >= 0 ? 1 : 0}"></span>${tabs.map(n => { const on = active === n.k; return `<a href="${n.h}" draggable="false" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''} aria-label="${n.l}"><span class="ic">${n.k === 'me' ? meIc : ic(n.i)}${dot(n.k)}</span><span class="lb">${n.l}</span></a>`; }).join('')}</nav>`;
  const pill = $('#tabs .pill');
  if (idx >= 0 && pillAt !== idx) requestAnimationFrame(() => requestAnimationFrame(() => pill && pill.style.setProperty('--i', idx)));
  pillAt = idx;
  dragPill($('#tabs .bar'), tabs);
  $('#tabs').hidden = active === 'none' || document.body.classList.contains('inroom');
  // Top bar links (desktop) + profile
  $('#tnav').innerHTML = NAV.filter(n => n.top !== false).map(n => { const on = active === n.k; return `<a href="${n.h}" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''}>${n.l}${dot(n.k)}</a>`; }).join('');
  $('#tchat').innerHTML = ic('message-circle') + dot('chat');
  $('#tchat').classList.toggle('on', active === 'chat');
  $('#tme').innerHTML = cloud.ready && !cloud.user ? `<a class="btn sm" href="#/signin">Sign in</a>`
    : `<a class="tava ${active === 'me' ? 'on' : ''}" href="#/me" aria-label="${esc(displayName())}, your profile">${cloud.profile ? avatar(cloud.profile, 'sm') : `<span class="ava sm" aria-hidden="true"><i>${esc((displayName()[0] || 'Y').toUpperCase())}</i></span>`}</a>`;
  $('#side').hidden = true;
  $('#topbar').hidden = active === 'none' || document.body.classList.contains('inroom');
  document.body.classList.toggle('qrmode', active === 'rate');   // phones: Quick Rate hides the top bar so the poster gets the room
}

/* ---------------- top bar + search ---------------- */
function topbar() {
  $('#topbar').innerHTML = `<div class="tb">
    <a class="tlogo" href="#/" aria-label="Heartbeat home">${LOGO}<span>heartbeat</span></a>
    <nav class="tnav" id="tnav" aria-label="Main"></nav>
    <div class="tright">
      <div class="tsearch" role="combobox" aria-expanded="false" aria-owns="gdrop" aria-haspopup="listbox">
        ${ic('search')}<input id="gq" type="search" autocomplete="off" placeholder="Search" aria-label="Search movies and series" aria-controls="gdrop">
        <kbd class="kbd" aria-hidden="true">/</kbd>
        <div id="gdrop" role="listbox" hidden></div>
      </div>
      <a class="icon-btn tchat" id="tchat" href="#/chat" aria-label="Chat"></a>
      <span id="tme"></span>
    </div></div>`;
  const q = $('#gq'), drop = $('#gdrop'); let timer, live = [], idx = -1;
  const items = () => $$('[role=option]', drop);
  const draw = () => {
    const v = q.value.trim();
    if (!v) { drop.hidden = true; q.parentElement.setAttribute('aria-expanded', 'false'); return; }
    const loc = localSearch(v).slice(0, 6);
    const extra = live.filter(x => !loc.some(t => t.name.toLowerCase() === x.name.toLowerCase())).slice(0, 6);
    const rowHtml = (t, href, meta) => `<a role="option" class="dres" href="${href}">${poster({ ...t, colors: t.colors || ['#171717', '#171717'] }, { mine: false, small: true })}<span><b>${esc(t.name)}</b><span class="meta">${esc(meta)}</span></span></a>`;
    drop.innerHTML = (loc.map(t => rowHtml(t, `#/t/${t.id}`, `${t.year} · ${t.type === 'tv' ? 'Series' : 'Movie'}`)).join('')
      + extra.map(x => rowHtml({ ...x, posterPath: x.posterPath, year: x.year }, `#/t/tmdb-${x.type}-${x.id}`, `${x.year || ''} · ${x.type === 'tv' ? 'Series' : 'Movie'} · TMDB`)).join(''))
      || `<div class="dempty">${mascot('sad')}<span>No match for “${esc(v)}” yet.</span></div>`;
    drop.hidden = false; q.parentElement.setAttribute('aria-expanded', 'true'); idx = -1; hydratePosters(drop);
  };
  q.addEventListener('input', () => { draw(); clearTimeout(timer); timer = setTimeout(async () => { live = await tmdbSearch(q.value); if (q.value.trim()) draw(); }, 160); });
  q.addEventListener('keydown', e => {
    const it = items();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!it.length) return; idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length; it.forEach((a, i) => a.classList.toggle('act', i === idx)); it[idx].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { const a = it[idx] || it[0]; if (a) { e.preventDefault(); location.hash = a.getAttribute('href'); q.value = ''; draw(); q.blur(); } }
    else if (e.key === 'Escape') { q.value = ''; draw(); q.blur(); }
  });
  drop.addEventListener('click', () => { setTimeout(() => { q.value = ''; draw(); }, 0); });
  document.addEventListener('click', e => { if (!e.target.closest('.tsearch')) drop.hidden = true; });
}

/* ---------------- router ---------------- */
const route = () => { const p = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); return { p: p[0] || '', a: p[1] || '', b: p[2] || '' }; };
let baseHash = null, baseRendered = null, modalFromBase = false, lastKey = '';
const PAGES = { '': ['home', renderHome], rate: ['rate', renderQuickRate], me: ['me', renderMe], search: ['search', a => renderSearch($('#app'), a)], match: ['friends', renderMatch], friends: ['friends', null], u: ['friends', null], invite: ['friends', null], chat: ['chat', null], list: ['home', null], feed: ['none', null], about: ['me', renderAbout], signin: ['none', null], welcome: ['none', renderWelcome], myreviews: ['me', renderMyReviews], plus: ['me', null], wrapped: ['none', renderWrapped], movienight: ['friends', renderMovieNight], play: ['play', null], security: ['me', renderSecurity], admin: ['me', null], studios: ['me', renderStudios], studio: ['me', null], screeners: ['me', renderScreeners], legal: ['me', renderLegalHub], terms: ['me', a => renderLegalDoc($('#app'), 'terms')], privacy: ['me', a => renderLegalDoc($('#app'), 'privacy')], guidelines: ['me', a => renderLegalDoc($('#app'), 'guidelines')], contact: ['me', renderContact], upcoming: ['upcoming', renderUpcoming], taste: ['none', renderTaste], boxoffice: ['boxoffice', null] };

let booted = false;
function renderBase(r, keepScroll) {
  const app = $('#app'), y = scrollY, key = location.hash || '#/';
  const [tab] = PAGES[r.p] || PAGES[''];
  const inRoom = r.p === 'chat' && /^\d+$/.test(r.a);
  if (!inRoom) leaveRoom();
  else document.body.classList.add('inroom');
  chrome(tab);
  if (r.p === 'signin') renderAuth(app, r.a);
  else if (r.p === 'list') renderList(app, r.a);
  else if (r.p === 'feed') renderFeed(app, r.a, r.b);
  else if (r.p === 'search') renderSearch(app, r.a);
  else if (r.p === 'friends') renderFriends(app, r.a || 'feed');
  else if (r.p === 'u') renderProfile(app, r.a);
  else if (r.p === 'invite') renderInvite(app, r.a);
  else if (r.p === 'plus') renderPlus(app, r.a);
  else if (r.p === 'play') renderPlay(app, r.a || 'league', r.b);
  else if (r.p === 'admin') renderAdmin(app, r.a || 'stats');
  else if (r.p === 'studio') renderStudio(app, r.a, r.b);
  else if (r.p === 'boxoffice') renderBoxOffice(app, r.a);
  else if (r.p === 'chat') { if (inRoom) renderRoom(app, r.a); else renderChats(app, r.a); }
  else (PAGES[r.p] || PAGES[''])[1](app);
  baseHash = key; baseRendered = key;
  if (r.p === '') tryTour();
  mountAssistant(); placeAssistant(r.p);
  screenIn(NAV.findIndex(n => n.k === tab), keepScroll);
  if (keepScroll) scrollTo(0, y); else scrollTo(0, 0);
  afterRender(app);
}

export async function render(keepScroll = false) {
  if (!booted) return;   // the first screen waits until we know who's signed in (see boot below)
  const r = route(), key = location.hash || '#/';
  // 2-step sign-in is on and the code isn't entered yet: only the code screen.
  if (cloud.user && cloud.needsCode && !(r.p === 'signin' && r.a === '2fa')) { location.hash = '#/signin/2fa'; return; }
  if (r.p === 't') {
    if (!BYID[r.a]) { if (!(await loadTitle(r.a))) { closeModal(); chrome('home'); $('#app').innerHTML = `<div class="mascot">${mascot('sad')}<div>I can't find that title right now.<br><a class="see" href="#/">Go home</a></div></div>`; return; } }
    if (wide()) {
      // Desktop/tablet: big centered modal on top of the page you were on.
      modalFromBase = lastKey === baseHash && !!baseHash;
      if (!baseRendered) renderBase({ p: '' }, false);
      openModal(r.a);
    } else {
      closeModal(true);
      leaveRoom();
      chrome('');
      renderDetail($('#app'), r.a);
      if (!(keepScroll && key === lastKey)) scrollTo(0, 0);
      baseRendered = null;
    }
  } else {
    const wasModal = !!$('#modal').firstElementChild;
    closeModal(true);
    closeSheet();
    const keep = (keepScroll && key === lastKey) || (wasModal && key === baseHash);
    if (keep || !lastKey || key === lastKey) renderBase(r, keep);
    else pageSwap(() => renderBase(r, keep), NAV.findIndex(n => n.k === (PAGES[r.p] || PAGES[''])[0]));
  }
  lastKey = key;
  hydrate(TITLES, () => render(true));
}
export const rerender = () => render(true);

function openModal(id) {
  const m = $('#modal'), open = !!m.firstElementChild;
  if (!open) {
    m.innerHTML = `<div class="mbg"><div class="mbox" role="dialog" aria-modal="true" aria-label="Title details"><div id="mdet"></div></div></div>`;
    m.querySelector('.mbg').addEventListener('mousedown', e => { if (e.target.classList.contains('mbg')) closeDetail(); });
    document.documentElement.classList.add('locked');
  }
  const box = $('.mbox', m), y = open ? box.scrollTop : 0;
  renderDetail($('#mdet'), id, { modal: true });
  box.scrollTop = open && m.dataset.id === id ? y : 0;
  m.dataset.id = id;
  if (!open) setTimeout(() => $('#back', m)?.focus(), 20);
}
function closeModal(silent) {
  const m = $('#modal'); if (!m.firstElementChild) return;
  m.innerHTML = ''; delete m.dataset.id; document.documentElement.classList.remove('locked');
}
/** Close the detail page or modal and go back to where you were. */
export function closeDetail() {
  if (closeSheet()) return;
  if (wide() && $('#modal').firstElementChild) {
    if (modalFromBase) history.back(); else location.hash = baseHash || '#/';
    return;
  }
  if (history.length > 1) history.back(); else location.hash = '#/';
}

/* ---------------- after each render ---------------- */
function afterRender(root) {
  // Mouse wheel / trackpad scrolling on rows (desktop): vertical wheel moves the row sideways while it can.
  // Hide the ← → buttons on rows that already fit on screen.
  requestAnimationFrame(() => $$('.rowwrap', root).forEach(w => { const r = w.querySelector('.row'); w.classList.toggle('fits', r.scrollWidth <= r.clientWidth + 2); }));
  if (matchMedia('(hover: hover) and (min-width: 768px)').matches) {
    $$('.row', root).forEach(r => r.addEventListener('wheel', e => {
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const max = r.scrollWidth - r.clientWidth;
      if ((e.deltaY > 0 && r.scrollLeft < max - 2) || (e.deltaY < 0 && r.scrollLeft > 2)) { r.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false }));
  }
}

/* ---------------- global clicks ---------------- */
document.addEventListener('click', e => {
  const sv = e.target.closest('[data-save]');
  if (sv) {
    e.preventDefault(); e.stopPropagation();
    const res = toggleSave(sv.dataset.save); buzz();
    if (res.saved) { const rc = sv.getBoundingClientRect(); hearts(rc.x + rc.width / 2, rc.y + rc.height / 2, 6); toast('Saved to your watchlist'); }
    celebrate(res); rerender(); return;
  }
  const rt = e.target.closest('[data-rate]');
  if (rt) { e.preventDefault(); e.stopPropagation(); const t = BYID[rt.dataset.rate]; if (t) openRate(t, () => rerender()); return; }
  const sc = e.target.closest('[data-scroll]');
  if (sc) { const r = sc.parentElement.querySelector('.row'); r.scrollBy({ left: +sc.dataset.scroll * r.clientWidth * .85, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  if (e.target.closest('#helpBtn')) showHelp();
}, true);
$('#skip').onclick = () => $('#app').focus();

/* ---------------- keyboard shortcuts ---------------- */
function showHelp() {
  const keys = [['/', 'Search'], ['R', 'Rate this title (or the card you\'re on)'], ['← → ↑ ↓', 'Move between posters'], ['Enter', 'Open the poster'], ['Esc', 'Close'], ['1–5', 'Rate the ending (in the rating box)'], ['→ ← ↑', 'Quick Rate: loved · nope · haven\'t seen'], ['?', 'This help']];
  sheet(`<h2 class="h3" style="font-size:22px;margin:0 0 12px"><i class="i i-keyboard" aria-hidden="true"></i> Keyboard shortcuts</h2><dl class="keys">${keys.map(([k, d]) => `<dt><kbd class="kbd">${k}</kbd></dt><dd>${d}</dd>`).join('')}</dl>`);
}
const typing = el => el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
function moveFocus(cur, dir) {
  const scope = $('#modal').firstElementChild ? $$('#modal .pcard') : $$('#app .pcard');
  if (dir === 'left' || dir === 'right') {
    const sib = dir === 'right' ? cur.nextElementSibling : cur.previousElementSibling;
    if (sib?.classList.contains('pcard')) return sib;
    return null;
  }
  const r0 = cur.getBoundingClientRect(), cx = r0.x + r0.width / 2;
  const cands = scope.filter(c => { const r = c.getBoundingClientRect(); return dir === 'down' ? r.top > r0.bottom - 4 : r.bottom < r0.top + 4; });
  if (!cands.length) return null;
  const rowY = dir === 'down' ? Math.min(...cands.map(c => c.getBoundingClientRect().top)) : Math.max(...cands.map(c => c.getBoundingClientRect().top));
  const sameRow = cands.filter(c => Math.abs(c.getBoundingClientRect().top - rowY) < 30);
  return sameRow.sort((a, b) => Math.abs(a.getBoundingClientRect().x + a.offsetWidth / 2 - cx) - Math.abs(b.getBoundingClientRect().x + b.offsetWidth / 2 - cx))[0];
}
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  const a = document.activeElement;
  if (e.key === 'Escape') {
    if (closeSheet()) { e.preventDefault(); return; }
    if ($('#modal').firstElementChild || route().p === 't') { e.preventDefault(); closeDetail(); }
    return;
  }
  if (typing(a) || $('#sheet')) return;
  if (e.key === '/') {
    e.preventDefault();
    if (wide()) $('#gq').focus(); else location.hash = '#/search';
  } else if (e.key === '?') { e.preventDefault(); showHelp(); }
  else if (e.key === 'r' || e.key === 'R') {
    const r = route(), id = r.p === 't' ? r.a : a?.closest?.('.pcard')?.dataset.id;
    if (id && BYID[id]) { e.preventDefault(); openRate(BYID[id], r.p === 't' ? undefined : () => rerender()); }
  } else if (a?.classList?.contains('pcard') && e.key.startsWith('Arrow')) {
    const nx = moveFocus(a, e.key.slice(5).toLowerCase());
    if (nx) { e.preventDefault(); nx.focus(); nx.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
  }
});

/* ---------------- phone: pull down to refresh ---------------- */
(() => {
  let y0 = null, dy = 0; const ptr = $('#ptr');
  addEventListener('touchstart', e => { y0 = (!wide() && scrollY <= 0 && !$('#sheet') && !['t', 'rate', 'feed'].includes(route().p)) ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); ptr.style.transform = `translate(-50%, ${Math.min(dy, 120) - 60}px) rotate(${dy * 3}deg)`; ptr.classList.toggle('ready', dy > 80); }, { passive: true });
  addEventListener('touchend', () => {
    if (y0 == null) return; y0 = null; ptr.style.transform = ''; ptr.classList.remove('ready');
    if (dy > 80) { buzz(10); hydrate(TITLES, () => render(true), true); render(true); toast('Refreshed!'); }
  });
})();

/* ---------------- offline banner ---------------- */
function netBanner() {
  const n = $('#net');
  if (navigator.onLine) { n.hidden = true; return; }
  n.innerHTML = `${mascot('sad')}<span><b>You're offline.</b> Showing what's saved on this device.</span>`; n.hidden = false;
}
addEventListener('online', () => { netBanner(); toast('Back online!'); render(true); });
addEventListener('offline', netBanner);

/* ---------------- install prompt ---------------- */
let bip = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; if (route().p === 'me') rerender(); });
addEventListener('appinstalled', () => { bip = null; toast('Heartbeat is installed!', 'wow'); rerender(); });
export const install = {
  installed: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  ios: () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  can: () => !!bip,
  async prompt() { if (!bip) return false; bip.prompt(); const c = await bip.userChoice; bip = null; return c.outcome === 'accepted'; },
};

/* ---------------- account (Supabase) ---------------- */
setSyncErrorHandler(msg => toast(msg, 'sad'));
let lastUser = null, lastRank = null, lastReady = false, lastHadProfile = false;
// Keep the friend-request dot fresh (cheap call, only while the app is visible).
setInterval(() => { if (document.visibilityState === 'visible') refreshRequests(); }, 90e3);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshRequests(); });
onCloud(async c => {
  const uid = c.user?.id || null;
  if (uid && c.remote && U.syncedUser !== uid && !c.needsBirthdate) {
    U.syncedUser = uid; // guard against running twice
    const n = await importLocal(U);
    applyRemote(c.remote, uid);
    if (n) toast(`Moved ${n} ratings from this device into your account.`);
  }
  if (c.stats?.rank && lastRank && c.stats.rank !== lastRank) { confettiSafe(); toast(`New rank: ${c.stats.rank}!`, 'wow'); }
  if (c.stats?.rank) lastRank = c.stats.rank;
  if (c.checkin?.xp_gained) { toast(`+${c.checkin.xp_gained} XP for showing up today!`); c.checkin = null; }
  // 2-step sign-in turned on: ask for the code before anything else.
  if (uid && c.needsCode && route().a !== '2fa') { location.hash = '#/signin/2fa'; return; }
  if (uid && needsSetup() && c.profile !== undefined && !/^#\/(welcome|signin)/.test(location.hash) && (c.profile || c.stats)) location.hash = '#/welcome';
  const becameReady = c.ready && !lastReady; lastReady = c.ready;
  // New visitor, not signed in: ask for their top 10 first (once).
  if (becameReady && !uid && route().p === '' && wantsTaste()) { location.hash = '#/taste'; return; }
  if (becameReady || (uid && uid !== lastReminderUser)) { lastReminderUser = uid; if (!c.needsCode) checkReminders(); }
  if (c.user && c.profile?.username) { watchInbox(); checkTerms(); } else unwatchInbox();
  // Opened an invite link before signing in? Finish it now.
  const inv = socialReady() && pendingInvite();
  if (inv && route().p !== 'invite') { location.hash = '#/invite/' + encodeURIComponent(inv); return; }
  const hadProfile = lastHadProfile; lastHadProfile = !!c.profile?.username;
  if (becameReady || uid !== lastUser || hadProfile !== lastHadProfile || ['me', 'welcome', 'signin'].includes(route().p)) { lastUser = uid; render(true); }
  else chrome(PAGES[route().p]?.[0] || 'home');
});
let lastReminderUser = null;
function confettiSafe() { import('./ui.js').then(m => m.confetti()); }

/* ---------------- first-run tutorial ----------------
   Once the account state is known: signed-in people, or visitors who already did (or skipped) their top 10. */
function tryTour() {
  setTimeout(() => { if (cloud.ready && route().p === '' && (cloud.user ? !cloud.needsCode && !cloud.needsBirthdate : !wantsTaste())) maybeTour(); }, 600);
}
onCloud(c => { if (c.ready && route().p === '') tryTour(); });
document.addEventListener('click', e => { if (e.target.closest?.('[data-tour]')) startTour(); });

/* ---------------- visit counter (for the owner's Stats page) ----------------
   One random id per browser, no names or IP addresses. Counts one visit per device per day + pages viewed. */
const visitDevice = () => { try { let d = localStorage.getItem('hb_device'); if (!d || !/^[0-9a-f-]{36}$/.test(d)) { d = crypto.randomUUID(); localStorage.setItem('hb_device', d); } return d; } catch (e) { return null; } };
let visitRef = (() => { try { const h = document.referrer && new URL(document.referrer).hostname; return h && h !== location.hostname ? h : null; } catch (e) { return null; } })();
let lastTracked = '';
function trackVisit() {
  const key = location.hash || '#/'; if (key === lastTracked || !cloud.sb || !cloud.ready) return; lastTracked = key;
  const dev = visitDevice(); if (!dev || /claude|localhost|127\.0\.0\.1/.test(location.host) && !window.__trackLocal) return;
  cloud.sb.rpc('track_visit', { p_device: dev, p_path: route().p || 'home', p_ref: visitRef, p_phone: !wide() }).then(() => {}, () => {});
  visitRef = null;
}
addEventListener('hashchange', () => setTimeout(trackVisit, 0));
onCloud(c => { if (c.ready) setTimeout(trackVisit, 0); });

/* ---------------- start ---------------- */
addEventListener('hashchange', () => render());
let wasWide = wide();
addEventListener('resize', () => { if (wide() !== wasWide) { wasWide = wide(); baseRendered = null; render(true); } });
topbar();
startTilt(); startLife(); startAwe();
setTimeout(() => checkReminders(), 2500);
netBanner();
// Draw the first screen once, after we know who's signed in (usually a few hundred ms),
// instead of drawing it 2-3 times as the account loads, which restarted every animation.
function boot() { if (booted) return; booted = true; render(); }
const bootReady = c => c.error || (c.ready && c.sb && (!c.user || c.meLoaded));
onCloud(c => { if (bootReady(c)) boot(); });
if (bootReady(cloud)) boot();
setTimeout(boot, 1500);
startCloud();

if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude/.test(location.host)) {
  addEventListener('load', () => { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* ignore */ } });
  // A new version just took over: reload once so the whole page uses it (no half-old, half-new screens).
  const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
  // A new version arrived. The page already loaded fresh code (scripts and styles come from the network first),
  // so never reload in front of the person: only refresh quietly if they leave the app and come back much later.
  let pending = false, hiddenAt = 0;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) pending = true; });
  addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (pending && !reloaded && Date.now() - hiddenAt > 30 * 60e3) { reloaded = true; location.reload(); }
  });
  // Check for a new version whenever the app comes back to the front.
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); });
}
