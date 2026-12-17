// FaCET-Repo console: boot, onboarding, shell, home, command palette, tour.
import { $, $$, api, art, avatar, catOf, confetti, countUp, html, icon, lastLatency, modal, raw, render, sound, splitTitle, store, toast } from './core.js';
import { APPS, can, go, isEditor, refreshMeta, route, state } from './state.js';
import { openCapstone } from './views/detail.js';
import * as SearchView from './views/search.js';
import * as CheckView from './views/check.js';
import * as RecordsView from './views/records.js';
import * as FacultyView from './views/faculty.js';
import * as AnalyticsView from './views/analytics.js';
import * as AdminView from './views/admin.js';

const VIEWS = { search: SearchView, check: CheckView, records: RecordsView, faculty: FacultyView, analytics: AnalyticsView, admin: AdminView };
const app = document.getElementById('app');
const theme = store.get('theme', 'light');
document.documentElement.dataset.theme = theme;

const LOGO = raw(`<svg viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M58 30a22 22 0 0 1 44 0v8" stroke="#fff" stroke-width="13" stroke-linecap="round"/>
  <rect x="26" y="38" width="108" height="106" rx="30" fill="#fff"/>
  <rect x="76" y="38" width="8" height="106" fill="#00A847"/>
  <path d="M42 66h22M42 80h18M42 94h22" stroke="#00A847" stroke-width="7" stroke-linecap="round"/>
  <circle cx="108" cy="82" r="13" stroke="#00A847" stroke-width="7"/><path d="m117 92 9 9" stroke="#00A847" stroke-width="7" stroke-linecap="round"/>
  <circle cx="51" cy="122" r="7" fill="#00A847"/><circle cx="109" cy="122" r="7" fill="#00A847"/></svg>`);

const MASCOT = raw(`<svg class="mascot" viewBox="0 0 150 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="22" y="128" width="106" height="16" rx="5" fill="#0EA5E9"/><rect x="28" y="131" width="94" height="4" rx="2" fill="#E0F2FE"/>
  <rect x="16" y="142" width="118" height="16" rx="5" fill="#F43F5E"/><rect x="22" y="145" width="106" height="4" rx="2" fill="#FFE4E6"/>
  <path d="M40 46 30 22l26 14zM110 46l10-24-26 14z" fill="#047857"/>
  <ellipse cx="75" cy="84" rx="48" ry="50" fill="#00A847"/>
  <ellipse cx="75" cy="100" rx="30" ry="30" fill="#A7F3D0"/>
  <path d="M60 96q5 4 10 0M70 106q5 4 10 0M80 96q5 4 10 0" stroke="#34D399" stroke-width="3" fill="none" stroke-linecap="round"/>
  <ellipse cx="30" cy="92" rx="10" ry="24" fill="#059669" transform="rotate(14 30 92)"/>
  <ellipse cx="120" cy="92" rx="10" ry="24" fill="#059669" transform="rotate(-14 120 92)"/>
  <g class="eyes"><circle cx="57" cy="68" r="17" fill="#fff"/><circle cx="93" cy="68" r="17" fill="#fff"/>
  <circle class="pupil" cx="59" cy="70" r="8" fill="#0F172A"/><circle class="pupil" cx="91" cy="70" r="8" fill="#0F172A"/>
  <circle cx="62" cy="66" r="2.6" fill="#fff"/><circle cx="94" cy="66" r="2.6" fill="#fff"/></g>
  <path d="m68 82 7 9 7-9z" fill="#FBBF24"/>
  <path d="M75 12 40 26l35 14 35-14z" fill="#0F172A"/><rect x="58" y="30" width="34" height="10" rx="3" fill="#1E293B"/>
  <path d="M108 26v20" stroke="#FBBF24" stroke-width="3"/><circle cx="108" cy="48" r="4" fill="#FBBF24"/>
  <path d="M60 132h10M80 132h10" stroke="#FBBF24" stroke-width="6" stroke-linecap="round"/></svg>`);

const TIPS = [
  "Hi! I'm Tibo. Check your title before the title defense!",
  'Tip: press Ctrl + K to jump anywhere.',
  'Use the arrow keys to move between tiles, then Enter.',
  'Similarity of 70% or more means: look closer.',
  'Signed-in users can read full manuscripts in the browser.',
];

// ------------------------------------------------------------------ boot
async function boot() {
  render(app, html`<div class="boot" id="boot"><div class="boot-logo">${LOGO}<div class="wordmark">facet<b>repo</b></div></div>
    <div class="boot-status pixel">Starting archive console…<div class="boot-bar"><i></i></div></div></div>`);
  const [me] = await Promise.all([
    api('/api/auth/me').catch(() => ({ user: null })),
    refreshMeta().catch(() => null),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  state.user = me.user;
  state.guest = !state.user && sessionStorage.getItem('facet-guest') === '1';
  const b = $('#boot');
  b.classList.add('out');
  setTimeout(() => (state.user || state.guest ? enterConsole() : whoScreen()), 450);
}

// ------------------------------------------------------------------ onboarding
const floaters = raw(`<div class="floaters" aria-hidden="true">${Array.from({ length: 7 }, (_, i) =>
  `<span style="width:${60 + i * 22}px;height:${60 + i * 22}px;left:${(i * 37) % 95}%;top:${(i * 53) % 90}%;animation-delay:${-i * 2}s"></span>`).join('')}</div>`);

const ROLE_CARDS = [
  { role: 'Guest', icon: 'eye', title: 'Guest Viewer', sub: 'Browse titles & abstracts, no account' },
  { role: 'Student', icon: 'grad', title: 'Student', sub: 'Search, check titles & read manuscripts' },
  { role: 'Faculty', icon: 'briefcase', title: 'Faculty', sub: 'Adviser & panel history' },
  { role: 'Coordinator', icon: 'archive', title: 'Coordinator', sub: 'Register records & reports' },
  { role: 'Admin', icon: 'shield', title: 'Administrator', sub: 'Users, roles & audit logs' },
];

function whoScreen() {
  render(app, html`<main class="stage">${floaters}<div class="stage-inner wide">
    <div class="stage-icon">${icon('user', 28)}</div>
    <h1>Who is using this console?</h1>
    <p class="lead">Select your role to set up your FaCET-Repo experience.</p>
    <div class="role-grid">${ROLE_CARDS.map((r, i) => html`
      <button class="role-card ${r.role === 'Guest' ? 'guest' : ''}" data-role="${r.role}" style="animation:rise .5s ${i * 0.06}s both cubic-bezier(.2,.9,.25,1.15)">
        <span class="ic">${icon(r.icon, 22)}</span><b>${r.title}</b><small>${r.sub}</small></button>`)}</div>
  </div></main>`);
  $$('.role-card').forEach((b) => b.addEventListener('click', () => {
    sound.play('open');
    if (b.dataset.role === 'Guest') {
      state.guest = true;
      sessionStorage.setItem('facet-guest', '1');
      enterConsole();
    } else loginScreen(b.dataset.role);
  }));
}

const DEMO = {
  Student: ['student@facet-repo.test', 'Student@2026'], Faculty: ['faculty@facet-repo.test', 'Faculty@2026'],
  Coordinator: ['coordinator@facet-repo.test', 'Coord@2026'], Admin: ['admin@facet-repo.test', 'Admin@2026'],
};

export function loginScreen(role = 'Student') {
  render(app, html`<main class="stage">${floaters}<div class="stage-inner">
    <div class="stage-icon">${icon('key', 28)}</div>
    <h1>Welcome back${role ? html`,<br>${role}` : ''}!</h1>
    <p class="lead">Sign in with your FaCET-Repo account.</p>
    <form id="login" novalidate autocomplete="on">
      <input class="glass-input" name="email" type="email" placeholder="you@dorsu.edu.ph" autocomplete="username" required>
      <input class="glass-input" name="password" type="password" placeholder="Password" autocomplete="current-password" required>
      <div class="form-err" id="login-err"></div>
      <button class="btn-white" type="submit">Start now ${icon('arrow', 18)}</button>
    </form>
    <div class="demo-chips"><span class="pixel" style="font-size:11px;align-self:center;opacity:.8">Demo:</span>
      ${Object.keys(DEMO).map((r) => html`<button type="button" data-demo="${r}">${r}</button>`)}</div>
    <button class="link-btn" id="back-who">← Choose a different role</button>
  </div></main>`);
  const form = $('#login');
  $$('[data-demo]').forEach((b) => b.addEventListener('click', () => {
    form.email.value = DEMO[b.dataset.demo][0];
    form.password.value = DEMO[b.dataset.demo][1];
    sound.play('tap');
  }));
  $('#back-who').addEventListener('click', whoScreen);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#login-err');
    if (!form.email.value || !form.password.value) { render(err, html`${icon('key', 15)} Please enter your email and password!`); sound.play('err'); return; }
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const { user } = await api('/api/auth/login', { method: 'POST', body: { email: form.email.value, password: form.password.value } });
      state.user = user; state.guest = false;
      sessionStorage.removeItem('facet-guest');
      sound.play('boot');
      enterConsole(true);
    } catch (ex) {
      render(err, html`${icon('lock', 15)} ${ex.message}`);
      sound.play('err');
      form.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 300 });
    } finally { btn.disabled = false; }
  });
  setTimeout(() => form.email.focus(), 100);
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.user = null; state.guest = false;
  sessionStorage.removeItem('facet-guest');
  sound.play('back');
  history.replaceState(null, '', '#/home');
  whoScreen();
}

// ------------------------------------------------------------------ console shell
let clockTimer, carouselTimer, metaTimer;
window.addEventListener('facet:login', () => { $$('.scrim').forEach((s) => s.remove()); loginScreen('Student'); });
function enterConsole(welcome = false) {
  const u = state.user;
  const name = u ? u.full_name : 'Guest Viewer';
  const role = u ? u.role : 'Guest';
  render(app, html`<div class="console">
    <header class="topbar">
      <div class="pill" style="justify-self:start">
        <div class="avatars">${avatar(name)}</div>
        <div class="who"><b>${name}</b><small>${role === 'Guest' ? 'Not signed in' : role}</small></div>
      </div>
      <div class="pill center"><span>FaCET-Repo</span><span class="crumb" id="crumb"></span></div>
      <div class="pill right">
        <span class="clock">${icon('clock', 15)}<span id="clock"></span></span>
        <span class="ping" title="Server round-trip time"><i></i><span id="ping">--</span><span class="lbl">ms</span></span>
        <span class="sep"></span>
        <button class="icon-btn" id="bell" title="Notifications">${icon('bell', 18)}</button>
        <button class="icon-btn" id="snd" title="Sound effects">${icon(sound.on ? 'volume' : 'mute', 18)}</button>
        <button class="icon-btn" id="thm" title="Light / night mode">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 18)}</button>
        <button class="icon-btn" id="cmdk" title="Command palette (Ctrl+K)">${icon('command', 18)}</button>
        <button class="icon-btn" id="lock" title="${u ? 'Log out' : 'Sign in'}">${icon(u ? 'logout' : 'lock', 18)}</button>
      </div>
    </header>
    <div id="main" style="flex:1;display:flex;flex-direction:column"></div>
  </div>`);
  const tick = () => {
    const el = $('#clock'); if (!el) return clearInterval(clockTimer);
    el.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    $('#ping').textContent = lastLatency || '--';
  };
  clearInterval(clockTimer); tick(); clockTimer = setInterval(tick, 1000);
  clearInterval(metaTimer);
  metaTimer = setInterval(() => api('/api/meta').then((m) => { state.meta = m; }).catch(() => {}), 60000);
  $('#snd').addEventListener('click', (e) => { render(e.currentTarget, icon(sound.toggle() ? 'volume' : 'mute', 18)); sound.play('tap'); });
  $('#thm').addEventListener('click', (e) => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; store.set('theme', t);
    render(e.currentTarget, icon(t === 'dark' ? 'sun' : 'moon', 18)); sound.play('tap');
  });
  $('#cmdk').addEventListener('click', palette);
  $('#lock').addEventListener('click', () => (u ? logout() : loginScreen('Student')));
  $('#bell').addEventListener('click', notifications);
  updateBell();
  if (welcome) toast(`Welcome, ${u.full_name.replace(/^(Dr|Engr|Prof|Coord)\.\s+/, '').split(' ')[0]}!`, 'ok');
  onRoute();
}

async function updateBell() {
  if (!isEditor()) return;
  try {
    const { count } = await api('/api/capstones?status=Draft');
    const b = $('#bell');
    if (b && count) b.insertAdjacentHTML('beforeend', '<span class="dot"></span>');
  } catch { /* ignore */ }
}

async function notifications() {
  sound.play('tap');
  let body;
  if (isEditor()) {
    const { results } = await api('/api/capstones?status=Draft');
    body = results.length
      ? html`<p class="muted" style="margin:0 0 6px">${results.length} draft record(s) are waiting to be completed and published.</p>
        ${results.map((r) => html`<button class="match" style="grid-template-columns:auto 1fr;text-align:left;width:100%" data-edit="${r.capstone_id}">${icon('file', 22)}<div><b>${r.title}</b><small class="muted">Draft · ${r.academic_year}</small></div></button>`)}`
      : html`<p class="muted">You're all caught up. No drafts waiting.</p>`;
  } else {
    body = html`<p class="muted">No new notifications. ${state.user ? '' : 'Sign in to check titles and read manuscripts.'}</p>`;
  }
  const m = modal(html`<div class="modal-head"><h2>Notifications</h2></div><div class="modal-body">${body}</div>`, { size: 'sm' });
  $$('[data-edit]', m.el).forEach((b) => b.addEventListener('click', () => { m.close(); go(`/records/${b.dataset.edit}/edit`); }));
}

// ------------------------------------------------------------------ routing
let currentView = null;
function onRoute() {
  const main = $('#main');
  if (!main) return;
  document.getElementById('overlay-root').replaceChildren();
  clearInterval(carouselTimer);
  currentView && currentView.unmount && currentView.unmount();
  currentView = null;
  const { parts, query } = route();
  const appDef = APPS.find((a) => a.id === parts[0]);
  $('#crumb').textContent = appDef ? `/ ${appDef.name}` : '';
  if (parts[0] === 'capstone' && parts[1]) {
    renderHome(main);
    openCapstone(Number(parts[1]), { onClose: () => history.replaceState(null, '', '#/home') });
    return;
  }
  if (!appDef) return renderHome(main);
  if (!can(appDef)) {
    renderHome(main);
    return lockedApp(appDef);
  }
  sound.play('open');
  currentView = VIEWS[appDef.id];
  currentView.mount(main, { parts: parts.slice(1), query, app: appDef });
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', onRoute);

function lockedApp(a) {
  sound.play('err');
  const need = a.roles.join(', ');
  const m = modal(html`<div class="modal-head"><h2>${icon('lock', 22)} ${a.name} is locked</h2>
    <p>This app is available to: ${need}. ${state.user ? `You are signed in as ${state.user.role}.` : 'Sign in with an account that has access.'}</p></div>
    <div class="modal-foot" style="margin-top:18px"><button class="btn ghost" data-close>OK</button>
    ${state.user ? '' : html`<button class="btn" id="go-login">Sign in</button>`}</div>`, { size: 'sm', onClose: () => history.replaceState(null, '', '#/home') });
  const b = $('#go-login', m.el);
  b && b.addEventListener('click', () => { m.close(); loginScreen(a.roles[0] === 'Student' ? 'Student' : a.roles[0]); });
}

// ------------------------------------------------------------------ home
async function renderHome(main) {
  const stats = state.meta ? state.meta.stats : {};
  render(main, html`<section class="home">
    <div style="position:relative">
      <div class="tiles" id="tiles">
        ${APPS.map((a, i) => html`<button class="tile ${can(a) ? '' : 'locked'}" data-app="${a.id}" style="animation:rise .45s ${i * 0.05}s both cubic-bezier(.2,.9,.25,1.15)" aria-label="${a.name}: ${a.desc}">
          ${a.id === 'search' && !store.get('toured') ? html`<span class="tile-hint">👆 Tap Here!</span>` : ''}
          ${icon(a.icon, 34)}<span>${a.name}</span></button>`)}
      </div>
      <div class="mascot-row">${MASCOT}<div class="mascot-bubble" id="bubble">${TIPS[0]}</div></div>
    </div>
    <div class="showcase">
      <div id="banners" style="display:grid;gap:16px"><div class="skeleton" style="min-height:205px"></div><div class="skeleton" style="min-height:205px"></div></div>
      <div class="carousel-dots"><div class="pill dock" id="dots"></div></div>
      <div class="stats-strip">
        <div class="stat"><b data-count="${stats.capstones || 0}">0</b><small>Capstones</small></div>
        <div class="stat"><b data-count="${stats.proponents || 0}">0</b><small>Proponents</small></div>
        <div class="stat"><b data-count="${stats.faculty || 0}">0</b><small>Faculty</small></div>
        <div class="stat"><b data-count="${stats.years || 0}">0</b><small>Academic years</small></div>
      </div>
    </div>
  </section>`);
  $$('[data-count]', main).forEach((el) => countUp(el, Number(el.dataset.count)));

  const tiles = $$('.tile', main);
  tiles.forEach((t) => {
    t.addEventListener('click', () => { store.set('toured', true); go('/' + t.dataset.app); });
    t.addEventListener('mousemove', (e) => {
      const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      t.style.transform = `rotateX(${(0.5 - y) * 14}deg) rotateY(${(x - 0.5) * 14}deg) translateZ(6px)`;
      t.style.setProperty('--mx', `${x * 100}%`); t.style.setProperty('--my', `${y * 100}%`);
    });
    t.addEventListener('mouseleave', () => { t.style.transform = ''; });
    t.addEventListener('mouseenter', () => sound.play('tap'));
  });

  let tip = 0;
  const bubble = $('#bubble');
  const tipTimer = setInterval(() => {
    if (!bubble.isConnected) return clearInterval(tipTimer);
    tip = (tip + 1) % TIPS.length;
    bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = '';
    bubble.textContent = TIPS[tip];
  }, 7000);

  try {
    const { results } = await api('/api/capstones');
    const featured = results.slice(0, 6);
    let page = 0;
    const pages = Math.ceil(featured.length / 2);
    const drawBanners = () => {
      const box = $('#banners'); if (!box) return;
      render(box, html`${featured.slice(page * 2, page * 2 + 2).map((c, i) => {
        const [name, sub] = splitTitle(c.title);
        return html`<article class="banner" data-id="${c.capstone_id}" tabindex="0" style="animation:rise .5s ${i * 0.08}s both cubic-bezier(.2,.9,.25,1.15)">
          ${art(c.capstone_id, c.category_name)}
          <div class="row"><span class="chip-tag ${i ? 'amber' : ''}">${i ? 'Discover' : page === 0 ? 'Newest defense' : 'From the archive'}</span>
            <span class="chip-tag glass">${icon('calendar', 12)} A.Y. ${c.academic_year}</span></div>
          <div>
            <div class="banner-title"><span class="cat-ic">${icon(catOf(c.category_name).icon, 22)}</span>
              <div><h3>${name}</h3><div class="sub">${c.category_name}</div></div></div>
            <div class="row" style="margin-top:12px"><span class="meta">${icon('users', 13)} ${(c.proponents || '').split(';').length} proponents · ${c.adviser_name}</span>
              <button class="btn-play ${i ? 'light' : ''}">${icon('play', 11)} OPEN</button></div>
          </div></article>`;
      })}`);
      $$('.banner', box).forEach((b) => {
        const open = () => { sound.play('open'); openCapstone(Number(b.dataset.id)); };
        b.addEventListener('click', open);
        b.addEventListener('keydown', (e) => e.key === 'Enter' && open());
      });
      const dots = $('#dots');
      render(dots, html`<button class="arrow" data-d="-1" aria-label="Previous">‹</button>${Array.from({ length: pages }, (_, i) => html`<button class="${i === page ? 'on' : ''}" data-p="${i}" aria-label="Page ${i + 1}"></button>`)}<button class="arrow" data-d="1" aria-label="Next">›</button>`);
      $$('button', dots).forEach((b) => b.addEventListener('click', () => {
        page = b.dataset.p != null ? Number(b.dataset.p) : (page + Number(b.dataset.d) + pages) % pages;
        sound.play('tap'); drawBanners(); restart();
      }));
    };
    const restart = () => { clearInterval(carouselTimer); carouselTimer = setInterval(() => { page = (page + 1) % pages; drawBanners(); }, 7000); };
    if (featured.length) { drawBanners(); restart(); } else render($('#banners'), html`<div class="panel empty"><div class="big">📚</div><h3>No capstones yet</h3></div>`);
  } catch (e) { toast(e.message, 'err'); }

  if (!store.get('toured')) tour();
}

// Arrow-key navigation between tiles, like a console menu.
document.addEventListener('keydown', (e) => {
  const tiles = $$('#tiles .tile');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('#main')) palette(); return; }
  if (document.getElementById('overlay-root').children.length) return;
  if (e.key === 'Escape' && route().parts.length && $('#main')) { sound.play('back'); go('/home'); return; }
  if (!tiles.length || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  const keys = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 };
  if (!(e.key in keys)) return;
  e.preventDefault();
  let i = tiles.indexOf(document.activeElement);
  i = i < 0 ? 0 : Math.max(0, Math.min(tiles.length - 1, i + keys[e.key]));
  tiles.forEach((t) => t.classList.remove('sel'));
  tiles[i].classList.add('sel'); tiles[i].focus(); sound.play('tap');
});

// ------------------------------------------------------------------ guided tour
const TOUR = [
  { icon: 'search', title: '1. Tap the Search tile', text: 'Find any past FaCET capstone by keyword, year, category, adviser, or panelist.', target: '[data-app=search]' },
  { icon: 'scan', title: '2. Check your title', text: 'Title Check scores your proposed title against every stored title before you defend.', target: '[data-app=check]' },
  { icon: 'play', title: '3. Browse the showcase', text: 'Open featured capstones to read abstracts, the team, panel, and manuscript.', target: '#banners' },
  { icon: 'command', title: '4. Press Ctrl + K anywhere', text: 'The command palette jumps to any app or capstone in a few keystrokes.', target: '#cmdk' },
];
function tour() {
  let step = 0;
  const box = document.createElement('div');
  box.className = 'tour';
  document.body.appendChild(box);
  const draw = () => {
    $$('.sel').forEach((t) => t.classList.remove('sel'));
    const t = $(TOUR[step].target);
    if (t && t.classList.contains('tile')) t.classList.add('sel');
    if (t && !t.classList.contains('tile')) t.animate([{ boxShadow: '0 0 0 0 rgba(16,185,129,.6)' }, { boxShadow: '0 0 0 14px rgba(16,185,129,0)' }], { duration: 1200, iterations: 2 });
    const s = TOUR[step];
    render(box, html`<header><span>● Interactive tutorial tour</span><span class="steps"><span>${step + 1} / ${TOUR.length}</span><button class="link-btn" style="color:var(--muted);margin:0;text-decoration:none" id="t-skip">Skip</button></span></header>
      <div class="body"><span class="ic">${icon(s.icon, 18)}</span><div><h4>${s.title}</h4><p>"${s.text}"</p></div></div>
      <footer><div class="progress-dots">${TOUR.map((_, i) => html`<i class="${i <= step ? 'on' : ''}"></i>`)}</div>
      <button class="btn sm" id="t-next">${step === TOUR.length - 1 ? 'Finish' : 'Next'} ${icon('arrow', 14)}</button></footer>`);
    $('#t-skip', box).addEventListener('click', end);
    $('#t-next', box).addEventListener('click', () => { sound.play('tap'); if (++step >= TOUR.length) { end(); confetti(); } else draw(); });
  };
  const end = () => { store.set('toured', true); box.remove(); $$('.sel').forEach((t) => t.classList.remove('sel')); $$('.tile-hint').forEach((h) => h.remove()); };
  window.addEventListener('hashchange', () => box.isConnected && end(), { once: true });
  draw();
}

// ------------------------------------------------------------------ command palette
async function palette() {
  if ($('.palette')) return;
  sound.play('open');
  const root = document.getElementById('overlay-root');
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  render(scrim, html`<div class="palette" role="dialog" aria-label="Command palette"><input placeholder="Jump to an app or search capstones…" aria-label="Command"><ul></ul></div>`);
  root.appendChild(scrim);
  const input = $('input', scrim), list = $('ul', scrim);
  let items = [], sel = 0, caps = [];
  try { caps = (await api('/api/capstones')).results; } catch { /* offline */ }
  const base = [
    ...APPS.filter(can).map((a) => ({ label: `Open ${a.name}`, hint: a.desc, icon: a.icon, run: () => go('/' + a.id) })),
    ...(state.user && ['Coordinator', 'Admin'].includes(state.user.role) ? [{ label: 'Register a new capstone', hint: 'Records', icon: 'plus', run: () => go('/records/new') }] : []),
    { label: 'Go home', hint: 'Esc', icon: 'home', run: () => go('/home') },
    { label: 'Toggle night mode', hint: 'Theme', icon: 'moon', run: () => $('#thm').click() },
    { label: 'Replay the tutorial tour', hint: 'Help', icon: 'sparkle', run: () => { store.set('toured', false); go('/home'); } },
    state.user ? { label: 'Log out', hint: state.user.email, icon: 'logout', run: logout } : { label: 'Sign in', hint: 'Account', icon: 'key', run: () => loginScreen('Student') },
  ];
  const close = () => scrim.remove();
  const draw = () => {
    const q = input.value.toLowerCase().trim();
    items = base.filter((i) => !q || i.label.toLowerCase().includes(q));
    if (q.length > 1) items = items.concat(caps.filter((c) => c.title.toLowerCase().includes(q) || (c.keywords || '').toLowerCase().includes(q)).slice(0, 6)
      .map((c) => ({ label: splitTitle(c.title)[0], hint: `${c.academic_year} · ${c.category_name}`, icon: catOf(c.category_name).icon, run: () => openCapstone(c.capstone_id) })));
    sel = Math.min(sel, Math.max(0, items.length - 1));
    render(list, items.length ? html`${items.map((it, i) => html`<li class="${i === sel ? 'on' : ''}" data-i="${i}">${icon(it.icon, 18)}${it.label}<small>${it.hint}</small></li>`)}` : html`<li class="muted">No matches</li>`);
    $$('li[data-i]', list).forEach((li) => li.addEventListener('click', () => { close(); items[li.dataset.i].run(); }));
  };
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = (sel + 1) % items.length; draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = (sel - 1 + items.length) % items.length; draw(); e.preventDefault(); }
    if (e.key === 'Enter' && items[sel]) { close(); sound.play('open'); items[sel].run(); }
    if (e.key === 'Escape') close();
  });
  scrim.addEventListener('mousedown', (e) => e.target === scrim && close());
  draw();
  input.focus();
}

// Ripple on buttons for tactile feedback.
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.btn, .btn-white, .btn-play, .role-card');
  if (!b) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
  const s = document.createElement('span');
  s.className = 'ripple';
  Object.assign(s.style, { width: d + 'px', height: d + 'px', left: e.clientX - r.left - d / 2 + 'px', top: e.clientY - r.top - d / 2 + 'px' });
  if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
  b.style.overflow = 'hidden';
  b.appendChild(s);
  setTimeout(() => s.remove(), 600);
});

boot();
