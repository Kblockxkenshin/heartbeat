import { TITLES, BYID, LISTS } from '../data.js';
import { U, dailyPick, forYou, streakAlive, displayName } from '../store.js';
import { card, row, poster, esc, hydratePosters } from '../ui.js';
import { homeFriendsHTML, fillHomeFriends } from './people.js';
import { homePlayHTML, fillHomePlay } from './play.js';

export function listTitles(key) {
  const L = LISTS[key];
  if (L.ids) return L.ids.map(id => BYID[id]);
  return TITLES.slice().sort((a, b) => L.sort(b) - L.sort(a)).slice(0, L.take);
}
export function listBadge(key) {
  return { trending: 'Trending', gems: 'Hidden gem', overhyped: 'Overhyped', quit: 'Often quit' }[key];
}
export const rowSub = (key, t) => {
  const gap = Math.round((t.hype[1] - t.hype[0]) / t.hype[0] * 100);
  return key === 'gems' ? `Underrated by ${gap}%` : key === 'overhyped' ? `Overhyped by ${-gap}%` : `${t.year} · ${t.genres[0]}`;
};

export function renderHome(app) {
  document.title = 'Heartbeat — rate the journey, not just the ending';
  const pick = dailyPick(), fy = forYou(pick), streak = streakAlive();
  const hour = new Date().getHours(), hi = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const saved = Object.keys(U.watchlist).map(id => BYID[id]).filter(Boolean);
  const rows = ['trending', 'gems', 'overhyped', 'quit'];
  app.innerHTML = `<div class="screen home">
  <div class="proto">Prototype · sample ratings</div>
  <header class="hhead">
    <p class="eyebrow">${hi}${displayName() !== 'You' ? ', ' + esc(displayName()) : ''}</p>
    <h1 class="display">Rate the journey, <em>not just the ending.</em></h1>
  </header>
  <a class="bohero" href="#/boxoffice" aria-label="Open Box Office: hits, flops and the money, day by day">
    <span class="bh-glow" aria-hidden="true"></span>
    <span class="bh-top"><span class="bh-live"><i></i>LIVE</span><span class="bh-k">Box office</span></span>
    <span class="bh-title">Who's winning at the box office?</span>
    <span class="bh-sub">Hits, flops and the money, day by day. India in ₹ crore, Hollywood in dollars.</span>
    <span class="bh-race" aria-hidden="true"><span class="bh-cap">Biggest movies of ${new Date().getFullYear()} so far · worldwide</span><span class="bh-bars"></span></span>
    <span class="bh-chart" aria-hidden="true"><svg viewBox="0 0 300 90" preserveAspectRatio="none"><defs><linearGradient id="bhg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6F432" stop-opacity=".35"/><stop offset="1" stop-color="#C6F432" stop-opacity="0"/></linearGradient></defs>
      <path class="bh-area" d="M0 82 C30 80 40 60 60 58 S90 66 110 50 S140 22 165 30 S200 52 225 36 S265 8 300 12 L300 90 L0 90Z" fill="url(#bhg)"/>
      <path class="bh-line" d="M0 82 C30 80 40 60 60 58 S90 66 110 50 S140 22 165 30 S200 52 225 36 S265 8 300 12" pathLength="1"/></svg></span>
    <span class="bh-cta">Open Box Office <i class="i i-arrow-right" aria-hidden="true"></i></span>
  </a>
  <nav class="incine one" aria-label="Upcoming">
    <a class="card linkcard" href="#/upcoming"><i class="i i-calendar-days" aria-hidden="true"></i><span><b>Upcoming</b><span class="meta">India + Hollywood</span></span></a>
  </nav>

  <div class="hero-grid">
    <section aria-labelledby="pickh">
      <div class="sec"><h2 id="pickh"><i class="i i-sparkles" aria-hidden="true"></i> Today's pick for you</h2></div>
      <a class="card pick" href="#/t/${pick.id}">
        ${poster(pick, { mine: false })}
        <div><div class="kicker">${fy ? `Our guess for you: ★ ${fy.score}` : 'A great place to start'}</div>
          <h3>${esc(pick.name)}</h3>
          <div class="sub">${pick.year} · ${esc(pick.genres.join(' · '))}</div>
          <p class="sub clamp3 wide-only">${esc(pick.overview)}</p>
          <span class="btn sm" style="margin-top:10px">See the journey →</span></div>
      </a>
    </section>
    <section aria-labelledby="qrh">
      <div class="sec wide-only"><h2 id="qrh"><i class="i i-zap" aria-hidden="true"></i> Quick Rate</h2></div>
      <a class="card qrcard" href="#/rate">
        <span class="qr-emoji" aria-hidden="true"><i class="i i-zap" aria-hidden="true"></i></span>
        <div style="flex:1"><h3 class="phone-only">Quick Rate</h3><div class="sub">Swipe through movies you've seen. 10 in a minute.</div><div class="sub kb-only">Use ← → ↑ on your keyboard.</div></div>
        <span class="btn sm" aria-hidden="true">Go</span>
      </a>
      ${streak ? `<a class="card streakcard wide-only" href="#/me"><span style="font-size:34px" aria-hidden="true"><i class="i i-flame" aria-hidden="true"></i></span><div><h3>${streak}-day streak</h3><div class="sub">Rate one thing today to keep it alive.</div></div></a>` : ''}
    </section>
  </div>

  ${homePlayHTML()}

  ${homeFriendsHTML()}

  ${saved.length ? `<div class="sec"><h2><i class="i i-bookmark" aria-hidden="true"></i> Your watchlist</h2><a class="see" href="#/me">See all</a></div>${row(saved.map(t => card(t)).join(''), 'Your watchlist')}` : ''}

  ${rows.map(k => `<div class="sec"><h2>${LISTS[k].emoji} ${LISTS[k].name}</h2><a class="see" href="#/list/${k}" aria-label="See all ${LISTS[k].name}">See all</a></div>
  ${row(listTitles(k).map(t => card(t, { badge: listBadge(k), sub: rowSub(k, t) })).join(''), LISTS[k].name)}`).join('')}

  <div class="sec"><h2><i class="i i-clapperboard" aria-hidden="true"></i> Everything</h2></div>
  <div class="grid">${TITLES.map(t => card(t)).join('')}</div>
  </div>`;
  hydratePosters(app);
  fillHomeFriends(app);
  fillHomePlay(app);
  fillBoxHero(app);
}

// Home box office card: this year's top 5 worldwide grossers (TMDB), as bars that race in.
let boTop = null, boShown = false;
const money = v => v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${Math.round(v / 1e6)}M`;
async function fillBoxHero(app) {
  const el = app.querySelector('.bh-bars'); if (!el) return;
  try {
    if (!boTop) {
      const d = await fetch(`/api/tmdb?hw=top&year=${new Date().getFullYear()}&page=1`).then(r => r.ok ? r.json() : Promise.reject());
      boTop = (d.results || []).filter(x => x.revenue_usd).sort((a, b) => b.revenue_usd - a.revenue_usd).slice(0, 5);
    }
    if (!boTop.length || !document.body.contains(el)) return;
    const max = boTop[0].revenue_usd;
    el.innerHTML = boTop.map((x, i) => `<span class="bh-row" style="--w:${(x.revenue_usd / max * 100).toFixed(1)}%;--i:${i}"><b class="bh-n">${esc(x.name)}</b><span class="bh-bar"><i></i></span><span class="bh-v" data-v="${x.revenue_usd}">${money(x.revenue_usd)}</span></span>`).join('');
    el.closest('.bohero')?.classList.add('has-race');
    if (boShown) { el.closest('.bohero')?.classList.add('bh-done'); return; }   // the race plays once; redraws show it finished
    boShown = true;
    // count the money up as the bars grow
    el.querySelectorAll('.bh-v').forEach((v, i) => {
      const end = +v.dataset.v, t0 = performance.now() + 250 + i * 90;
      const step = now => { const p = Math.max(0, Math.min(1, (now - t0) / 1100)); v.textContent = money(end * (1 - Math.pow(1 - p, 3))); if (p < 1 && document.body.contains(v)) requestAnimationFrame(step); else v.textContent = money(end); };
      requestAnimationFrame(step);
    });
  } catch (e) { /* the card still works as a link without the bars */ }
}
