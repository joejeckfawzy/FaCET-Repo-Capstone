// Shared helpers: escaped templating, API client, UI feedback, generated art.

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v) => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(fmt).join('') : (v === false || v == null) ? '' : esc(v);
// Every interpolated value is HTML-escaped unless wrapped in raw() (NFR-03, XSS).
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => { out += s; if (i < vals.length) out += fmt(vals[i]); });
  return new Raw(out);
}
export function render(el, tpl) { el.innerHTML = tpl instanceof Raw ? tpl.s : esc(tpl); return el; }
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const store = {
  get(k, d) { try { const v = localStorage.getItem('facet:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('facet:' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

// ------------------------------------------------------------------ API
export class ApiError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields || {}; }
}
export let lastLatency = 0;
export async function api(path, { method = 'GET', body, raw: rawBody, headers = {} } = {}) {
  const t0 = performance.now();
  const opts = { method, headers: { ...headers }, credentials: 'same-origin' };
  if (rawBody) opts.body = rawBody;
  else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
  let res;
  try { res = await fetch(path, opts); } catch { throw new ApiError(0, 'Cannot reach the FaCET-Repo server. Check that it is running.'); }
  lastLatency = Math.round(performance.now() - t0);
  const type = res.headers.get('Content-Type') || '';
  const data = type.includes('json') ? await res.json() : await res.blob();
  if (!res.ok) throw new ApiError(res.status, data.error || 'Request failed.', data.fields);
  return data;
}

// ------------------------------------------------------------------ sound
let actx;
export const sound = {
  on: store.get('sound', true),
  toggle() { this.on = !this.on; store.set('sound', this.on); return this.on; },
  play(kind = 'tap') {
    if (!this.on) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const seq = { tap: [[880, .04]], open: [[660, .05], [990, .07]], back: [[740, .05], [520, .06]],
        ok: [[784, .07], [988, .07], [1319, .12]], err: [[220, .12], [180, .14]], boot: [[523, .1], [659, .1], [784, .1], [1047, .22]] }[kind] || [[880, .04]];
      let t = actx.currentTime;
      for (const [f, d] of seq) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = kind === 'err' ? 'square' : 'sine';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(kind === 'err' ? 0.05 : 0.09, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(actx.destination);
        o.start(t); o.stop(t + d + 0.02);
        t += d * 0.85;
      }
    } catch { /* audio not available */ }
  },
};

// ------------------------------------------------------------------ toasts
export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  render(el, html`<span>${kind === 'ok' ? '✓' : kind === 'err' ? '!' : '•'}</span><span>${msg}</span>`);
  document.getElementById('toasts').appendChild(el);
  if (kind === 'ok') sound.play('ok'); else if (kind === 'err') sound.play('err');
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3600);
}

// ------------------------------------------------------------------ modal
export function modal(tpl, { size = '', onClose, closable = true } = {}) {
  const root = document.getElementById('overlay-root');
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  render(scrim, html`<div class="modal ${size}" role="dialog" aria-modal="true">${closable ? html`<button class="x" data-close aria-label="Close">${icon('x', 18)}</button>` : ''}${tpl}</div>`);
  root.appendChild(scrim);
  const prevFocus = document.activeElement;
  const close = () => {
    if (!scrim.isConnected) return;
    scrim.remove();
    document.removeEventListener('keydown', onKey, true);
    onClose && onClose();
    prevFocus && prevFocus.focus && prevFocus.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape' && closable && root.lastElementChild === scrim) { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  scrim.addEventListener('mousedown', (e) => { if (e.target === scrim && closable) close(); });
  scrim.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  const first = scrim.querySelector('input, select, textarea, button:not(.x)');
  setTimeout(() => first && first.focus(), 60);
  return { el: scrim.firstElementChild, close };
}

export function confirmBox(title, message, { ok = 'Confirm', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const m = modal(html`
      <div class="modal-head"><h2>${title}</h2><p>${message}</p></div>
      <div class="modal-foot" style="margin-top:18px"><button class="btn ghost" data-close>Cancel</button>
      <button class="btn ${danger ? 'danger' : ''}" data-ok>${ok}</button></div>`,
    { size: 'sm', onClose: () => !answered && resolve(false) });
    m.el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; m.close(); resolve(true); });
  });
}

// ------------------------------------------------------------------ confetti
export function confetti() {
  const c = document.getElementById('confetti');
  const ctx = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const colors = ['#00A847', '#34D399', '#FBBF24', '#0EA5E9', '#F43F5E', '#8B5CF6', '#fff'];
  const parts = Array.from({ length: 160 }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .55,
    vx: (Math.random() - .5) * 16, vy: -Math.random() * 18 - 6, r: Math.random() * 6 + 4,
    c: colors[Math.floor(Math.random() * colors.length)], a: Math.random() * 6, s: Math.random() > .5,
  }));
  let frame = 0;
  (function tick() {
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of parts) {
      p.vy += 0.45; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.a += 0.15;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      if (p.s) ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); else { ctx.beginPath(); ctx.arc(0, 0, p.r / 2.5, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    if (++frame < 150) requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
  })();
}

// ------------------------------------------------------------------ icons (lucide-style strokes)
const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10M7 8h6M7 16h8"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 20a6.5 6.5 0 0 0-3-5.5"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v2M11 10v7M15 12v5M19 6v11"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.5 21a1.8 1.8 0 0 0 3 0"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
  moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  grad: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M17 6l3 3M15 8l2 2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13h6M9 17h4"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h0a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h0a3 3 0 0 1-3-3"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
  command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
};
export function icon(name, size = 20, extra = '') {
  return raw(`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || P.info}</svg>`);
}

// ------------------------------------------------------------------ category styling + generated cover art
export const CATS = {
  'Web Systems': { c: ['#0EA5E9', '#6366F1'], icon: 'globe', chip: 'sky' },
  'Mobile Computing': { c: ['#8B5CF6', '#EC4899'], icon: 'phone', chip: '' },
  'IoT & Embedded Systems': { c: ['#F59E0B', '#EF4444'], icon: 'cpu', chip: 'amber' },
  'Intelligent Systems / AI': { c: ['#F43F5E', '#7C3AED'], icon: 'brain', chip: 'rose' },
  'Enterprise Systems': { c: ['#10B981', '#0E7490'], icon: 'building', chip: 'green' },
};
export const catOf = (name) => CATS[name] || { c: ['#00A847', '#047857'], icon: 'archive', chip: 'green' };

function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
export function art(id, category) {
  const { c: [a, b], icon: ic } = catOf(category);
  const r = rng(Number(id) || 1);
  const gid = `g${id}-${Math.floor(r() * 1e6)}`;
  let shapes = '';
  for (let i = 0; i < 5; i++) {
    shapes += `<circle cx="${Math.round(r() * 400)}" cy="${Math.round(r() * 200)}" r="${Math.round(40 + r() * 90)}" fill="${i % 2 ? a : b}" opacity="${(0.35 + r() * 0.4).toFixed(2)}" filter="url(#${gid}b)"/>`;
  }
  let glyphs = '';
  for (let i = 0; i < 7; i++) {
    const x = Math.round(r() * 380), y = Math.round(r() * 180), s = 0.8 + r() * 1.6, rot = Math.round(r() * 60 - 30);
    glyphs += `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s.toFixed(2)})" opacity="${(0.12 + r() * 0.18).toFixed(2)}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[ic]}</g>`;
  }
  return raw(`<svg class="art" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <filter id="${gid}b"><feGaussianBlur stdDeviation="24"/></filter>
    <pattern id="${gid}p" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#fff" opacity=".18"/></pattern></defs>
    <rect width="400" height="200" fill="url(#${gid})"/>${shapes}<rect width="400" height="200" fill="url(#${gid}p)"/>${glyphs}</svg>`);
}

export const initials = (name) => String(name || '?').replace(/^(Dr|Engr|Prof|Coord)\.?\s+/i, '').split(/\s+/).filter((w) => /^[A-Za-zÑñ]/.test(w)).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
export function avatar(name, extra = '') {
  const h = [...String(name)].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 360;
  return html`<span class="avatar" style="background:linear-gradient(135deg,hsl(${h} 70% 55%),hsl(${(h + 40) % 360} 70% 40%))" ${raw(extra)}>${initials(name)}</span>`;
}
export const splitTitle = (t) => { const i = t.indexOf(':'); return i > 0 ? [t.slice(0, i), t.slice(i + 1).trim()] : [t, '']; };
export function highlight(text, q) {
  const terms = (q || '').split(/\s+/).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms.length) return esc(text);
  return esc(text).replace(new RegExp(`(${terms.join('|')})`, 'gi'), '<mark>$1</mark>');
}
export const statusChip = (s) => html`<span class="chip ${s === 'Draft' ? 'amber' : s === 'Archived' ? '' : 'green'}">${s}</span>`;
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export function countUp(el, to, ms = 900) {
  const start = performance.now();
  const step = (now) => { const p = Math.min(1, (now - start) / ms); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
export function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function fieldErrors(root, fields) {
  $$('.err[data-for]', root).forEach((e) => { e.textContent = ''; });
  $$('.bad', root).forEach((e) => e.classList.remove('bad'));
  for (const [k, msg] of Object.entries(fields || {})) {
    const slot = $(`.err[data-for="${k}"]`, root) || $(`.err[data-for="${k.split('.')[0]}"]`, root);
    if (slot) slot.textContent = msg;
    const inp = $(`[name="${k}"]`, root);
    if (inp) inp.classList.add('bad');
  }
}
