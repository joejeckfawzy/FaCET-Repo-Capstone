// Draws the ERD, navigation map, and wireframes for the Milestone 5 design document.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
};

// ------------------------------------------------------------------ ERD
const TABLES = {
  tbl_users: { x: 30, y: 40, w: 280, color: '#0EA5E9', f: [['user_id', 'INTEGER', 'PK'], ['full_name', 'TEXT'], ['email', 'TEXT', 'UQ'], ['password_hash', 'TEXT'], ['role', 'TEXT'], ['department', 'TEXT'], ['status', 'TEXT'], ['created_at', 'DATETIME']] },
  tbl_sessions: { x: 30, y: 320, w: 280, color: '#64748B', f: [['token', 'TEXT', 'PK'], ['user_id', 'INTEGER', 'FK'], ['expires_at', 'DATETIME'], ['created_at', 'DATETIME']] },
  tbl_audit_logs: { x: 30, y: 500, w: 280, color: '#F43F5E', f: [['log_id', 'INTEGER', 'PK'], ['user_id', 'INTEGER', 'FK'], ['action_type', 'TEXT'], ['record_affected', 'TEXT'], ['details', 'TEXT'], ['timestamp', 'DATETIME'], ['ip_address', 'TEXT']] },
  tbl_faculty: { x: 360, y: 40, w: 280, color: '#8B5CF6', f: [['faculty_id', 'INTEGER', 'PK'], ['user_id', 'INTEGER', 'FK UQ'], ['full_name', 'TEXT'], ['academic_rank', 'TEXT'], ['department', 'TEXT'], ['email', 'TEXT'], ['contact_number', 'TEXT']] },
  tbl_panels: { x: 360, y: 300, w: 280, color: '#F59E0B', f: [['panel_assignment_id', 'INTEGER', 'PK'], ['capstone_id', 'INTEGER', 'FK'], ['faculty_id', 'INTEGER', 'FK'], ['panel_role', 'TEXT'], ['assigned_date', 'DATE']] },
  tbl_capstones: { x: 690, y: 40, w: 300, color: '#00A847', f: [['capstone_id', 'INTEGER', 'PK'], ['title', 'TEXT'], ['abstract', 'TEXT'], ['keywords', 'TEXT'], ['academic_year', 'TEXT'], ['semester', 'TEXT'], ['category_id', 'INTEGER', 'FK'], ['adviser_id', 'INTEGER', 'FK'], ['manuscript_pdf_url', 'TEXT'], ['defense_status', 'TEXT'], ['date_defended', 'DATE'], ['similarity_note', 'TEXT'], ['created_by', 'INTEGER', 'FK'], ['created_at', 'DATETIME'], ['updated_at', 'DATETIME']] },
  tbl_categories: { x: 690, y: 480, w: 300, color: '#0E7490', f: [['category_id', 'INTEGER', 'PK'], ['category_name', 'TEXT', 'UQ'], ['description', 'TEXT']] },
  tbl_proponents: { x: 1040, y: 40, w: 280, color: '#EC4899', f: [['proponent_id', 'INTEGER', 'PK'], ['capstone_id', 'INTEGER', 'FK'], ['student_id_number', 'TEXT'], ['full_name', 'TEXT'], ['email', 'TEXT'], ['degree_program', 'TEXT'], ['specialization', 'TEXT'], ['created_at', 'DATETIME']] },
};
const H = 36, R = 22;
const rowY = (t, f) => { const T = TABLES[t]; return T.y + H + 6 + T.f.findIndex((x) => x[0] === f) * R + R / 2; };

function drawErd() {
  const tables = document.getElementById('erd-tables'), lines = document.getElementById('erd-lines');
  for (const [name, T] of Object.entries(TABLES)) {
    const g = el('g', { transform: `translate(${T.x} ${T.y})` }, tables);
    const h = H + T.f.length * R + 12;
    el('rect', { width: T.w, height: h, rx: 14, fill: '#fff', stroke: '#CBD5E1', 'stroke-width': 1.5 }, g);
    el('path', { d: `M0 14a14 14 0 0 1 14-14h${T.w - 28}a14 14 0 0 1 14 14v${H - 14}h-${T.w}z`, fill: T.color }, g);
    el('text', { x: 14, y: 24, fill: '#fff', 'font-weight': 700, 'font-size': 15 }, g, name);
    T.f.forEach(([f, type, key], i) => {
      const y = H + 6 + i * R;
      if (i % 2) el('rect', { x: 1, y, width: T.w - 2, height: R, fill: '#F8FAFC' }, g);
      if (key) el('text', { x: 12, y: y + 15, 'font-size': 10, 'font-weight': 700, fill: key.startsWith('PK') ? '#B45309' : '#0369A1' }, g, key.split(' ')[0]);
      el('text', { x: 40, y: y + 15, 'font-size': 13, 'font-weight': key ? 700 : 500, fill: '#0F172A' }, g, f);
      el('text', { x: T.w - 12, y: y + 15, 'font-size': 11, fill: '#64748B', 'text-anchor': 'end' }, g, type + (key && key.includes('UQ') && !key.startsWith('UQ') ? ' · UQ' : key === 'UQ' ? ' · UQ' : ''));
    });
  }
  const rel = (d, start, end, label, lx, ly) => {
    el('path', { d, 'marker-start': `url(#${start})`, 'marker-end': `url(#${end})` }, lines);
    if (label === 'created_by') el('text', { x: lx, y: ly, 'font-size': 11, fill: '#475569', stroke: 'none', 'font-weight': 600 }, document.getElementById('erd-tables'), label);
  };
  const L = (t) => TABLES[t].x, Rt = (t) => TABLES[t].x + TABLES[t].w;
  let a = rowY('tbl_users', 'user_id'), b;
  b = rowY('tbl_sessions', 'user_id'); rel(`M${L('tbl_users')} ${a} H16 V${b} H${L('tbl_sessions')}`, 'one', 'many');
  b = rowY('tbl_audit_logs', 'user_id'); rel(`M${L('tbl_users')} ${a + 6} H6 V${b} H${L('tbl_audit_logs')}`, 'one', 'many');
  b = rowY('tbl_faculty', 'user_id'); rel(`M${Rt('tbl_users')} ${a} H335 V${b} H${L('tbl_faculty')}`, 'one', 'zone', 'account', 316, a - 6);
  b = rowY('tbl_capstones', 'created_by'); rel(`M170 40 V16 H676 V${b} H${L('tbl_capstones')}`, 'one', 'many', 'created_by', 400, 12);
  a = rowY('tbl_faculty', 'faculty_id');
  b = rowY('tbl_capstones', 'adviser_id'); rel(`M${Rt('tbl_faculty')} ${a} H664 V${b} H${L('tbl_capstones')}`, 'one', 'many', 'advises', 644, a - 6);
  b = rowY('tbl_panels', 'faculty_id'); rel(`M${L('tbl_faculty')} ${a} H346 V${b} H${L('tbl_panels')}`, 'one', 'many');
  a = rowY('tbl_capstones', 'capstone_id');
  b = rowY('tbl_panels', 'capstone_id'); rel(`M${L('tbl_capstones')} ${a} H652 V${b} H${Rt('tbl_panels')}`, 'one', 'many', 'panel', 600, b - 6);
  b = rowY('tbl_proponents', 'capstone_id'); rel(`M${Rt('tbl_capstones')} ${a} H1015 V${b} H${L('tbl_proponents')}`, 'one', 'many', 'members', 994, a - 6);
  a = rowY('tbl_categories', 'category_id'); b = rowY('tbl_capstones', 'category_id');
  rel(`M${Rt('tbl_categories')} ${a} H1026 V${b} H${Rt('tbl_capstones')}`, 'one', 'many', 'classifies', 1032, (a + b) / 2);

  const lg = el('g', { transform: 'translate(1040 330)' }, tables);
  el('rect', { width: 280, height: 190, rx: 14, fill: '#F8FAFC', stroke: '#E2E8F0' }, lg);
  el('text', { x: 16, y: 28, 'font-weight': 700, 'font-size': 14, fill: '#0F172A' }, lg, 'Legend');
  const leg = (y, m, t) => { el('path', { d: `M20 ${y} H90`, stroke: '#334155', 'stroke-width': 1.8, 'marker-end': `url(#${m})`, fill: 'none' }, lg); el('text', { x: 108, y: y + 4, 'font-size': 12, fill: '#334155' }, lg, t); };
  leg(56, 'one', 'exactly one'); leg(86, 'many', 'many (zero or more)'); leg(116, 'zone', 'zero or one');
  el('text', { x: 16, y: 150, 'font-size': 11.5, fill: '#64748B' }, lg, 'All FKs enforced with PRAGMA foreign_keys.');
  el('text', { x: 16, y: 168, 'font-size': 11.5, fill: '#64748B' }, lg, 'Audit log: UPDATE/DELETE blocked by triggers.');
}

// ------------------------------------------------------------------ navigation
function drawNav() {
  const nodes = document.getElementById('nav-nodes'), lines = document.getElementById('nav-lines');
  const box = (x, y, w, h, title, sub, fill = '#fff', stroke = '#CBD5E1', tc = '#0F172A') => {
    const g = el('g', { transform: `translate(${x} ${y})` }, nodes);
    el('rect', { width: w, height: h, rx: 16, fill, stroke, 'stroke-width': 1.6 }, g);
    el('text', { x: w / 2, y: sub ? h / 2 - 3 : h / 2 + 5, 'text-anchor': 'middle', 'font-weight': 700, 'font-size': 14.5, fill: tc }, g, title);
    if (sub) [].concat(sub).forEach((s, i) => el('text', { x: w / 2, y: h / 2 + 15 + i * 16, 'text-anchor': 'middle', 'font-size': 11.5, fill: tc === '#fff' ? '#D1FAE5' : '#64748B' }, g, s));
    return { x, y, w, h };
  };
  const arrow = (d) => el('path', { d }, lines);
  const G = '#00A847';
  const boot = box(20, 300, 150, 70, 'Boot screen', 'logo · loading', G, G, '#fff');
  const who = box(210, 300, 170, 70, 'Who is using?', 'role picker', G, G, '#fff');
  const sign = box(420, 200, 170, 70, 'Sign in', 'email + password', G, G, '#fff');
  const guest = box(420, 400, 170, 70, 'Guest mode', 'no account', '#ECFDF5', '#10B981');
  const home = box(630, 285, 190, 100, 'Console Home', ['6 app tiles · showcase', 'stats · tour · mascot'], '#0F172A', '#0F172A', '#fff');
  arrow(`M170 335 H204`); arrow(`M380 325 C400 325 400 235 414 235`); arrow(`M380 345 C400 345 400 435 414 435`);
  arrow(`M590 235 C610 235 610 315 624 315`); arrow(`M590 435 C610 435 610 355 624 355`);
  const apps = [
    ['Search', 'All users', ['Results grid · filters · highlight', '→ Capstone details', '→ PDF viewer (signed in)']],
    ['Title Check', 'Signed-in users', ['Live similarity gauge', '→ Matches → Capstone details']],
    ['Records', 'Coordinator · Admin', ['Status tabs · table', '→ New / Edit wizard (4 steps)', '→ Upload PDF · Status · Delete']],
    ['Faculty', 'Faculty (own) · Coord · Admin', ['Faculty cards', '→ History timeline + load chart']],
    ['Analytics', 'Coordinator · Admin', ['KPIs · charts · activity', '→ Export PDF / CSV roster']],
    ['Admin', 'Admin', ['Users: create · role · status · reset', 'Audit log: filter · backup']],
  ];
  apps.forEach(([n, who2, subs], i) => {
    const y = 20 + i * 112;
    box(880, y, 190, 70, n, who2, i === 0 ? '#ECFDF5' : '#fff', i === 0 ? '#10B981' : '#CBD5E1');
    const s = box(1110, y - 6, 220, 82, '', null, '#F8FAFC', '#E2E8F0');
    subs.forEach((t, k) => el('text', { x: s.x + 14, y: s.y + 24 + k * 20, 'font-size': 12, fill: k ? '#475569' : '#0F172A', 'font-weight': k ? 500 : 700 }, nodes, t));
    arrow(`M820 335 C850 335 850 ${y + 35} 874 ${y + 35}`);
    arrow(`M1070 ${y + 35} H1104`);
  });
  box(630, 470, 190, 150, '', null, '#FFFBEB', '#F59E0B');
  ['Global (any screen)', 'Ctrl + K command palette', 'Esc → back to Home', 'Arrow keys move tiles', 'Night mode · sound', 'Notifications · log out'].forEach((t, k) =>
    el('text', { x: 645, y: 496 + k * 22, 'font-size': 12.5, 'font-weight': k ? 500 : 700, fill: '#78350F' }, nodes, t));
  arrow('M725 385 V464');
  el('text', { x: 20, y: 640, 'font-size': 12.5, fill: '#64748B' }, nodes, 'Locked tile → modal explaining which roles can open it, with a Sign in button for guests. Signing out returns to the role picker.');
}

// ------------------------------------------------------------------ wireframes
function drawWireframes() {
  const svg = document.getElementById('wf-svg');
  const frames = [
    ['A. Role picker', (g) => {
      g.rect(0, 0, 420, 330, '#E5E7EB'); g.circle(210, 70, 22, '#D1D5DB'); g.bar(110, 108, 200, 16, '#9CA3AF'); g.bar(140, 132, 140, 8, '#D1D5DB');
      for (let i = 0; i < 5; i++) { const x = 30 + (i % 4) * 92, y = 160 + Math.floor(i / 4) * 80; g.rect(x + (i === 4 ? 0 : 0), y, 82, 70, '#F3F4F6', '#9CA3AF'); g.rect(x + 8, y + 8, 20, 20, '#D1D5DB'); g.bar(x + 8, y + 44, 54, 8, '#9CA3AF'); }
    }],
    ['B. Console home', (g) => {
      g.top();
      for (let i = 0; i < 6; i++) g.rect(20 + (i % 3) * 66, 70 + Math.floor(i / 3) * 66, 58, 58, i ? '#F3F4F6' : '#D1FAE5', i ? '#9CA3AF' : '#10B981');
      g.circle(48, 245, 26, '#D1D5DB'); g.rect(80, 220, 110, 34, '#F3F4F6', '#9CA3AF');
      g.rect(225, 70, 175, 90, '#9CA3AF'); g.rect(225, 168, 175, 90, '#9CA3AF'); g.rect(345, 135, 46, 16, '#10B981'); g.rect(345, 233, 46, 16, '#F9FAFB');
      for (let i = 0; i < 4; i++) g.rect(225 + i * 45, 270, 40, 40, '#F3F4F6', '#9CA3AF');
    }],
    ['C. Search results', (g) => {
      g.top(); g.rect(20, 60, 380, 34, '#fff', '#10B981'); g.rect(340, 66, 52, 22, '#10B981');
      for (let i = 0; i < 6; i++) g.rect(20 + i * 62, 104, 56, 16, '#F3F4F6', '#9CA3AF');
      for (let i = 0; i < 6; i++) { const x = 20 + (i % 3) * 128, y = 132 + Math.floor(i / 3) * 96; g.rect(x, y, 120, 88, '#fff', '#9CA3AF'); g.rect(x, y, 120, 28, '#9CA3AF'); g.bar(x + 8, y + 38, 96, 8, '#6B7280'); g.bar(x + 8, y + 52, 80, 6, '#D1D5DB'); g.bar(x + 8, y + 62, 90, 6, '#D1D5DB'); g.rect(x + 8, y + 72, 40, 10, '#D1FAE5'); }
    }],
    ['D. Capstone details + PDF', (g) => {
      g.rect(0, 0, 420, 330, '#9CA3AF'); g.rect(30, 20, 360, 300, '#fff', '#6B7280'); g.rect(30, 20, 360, 80, '#6B7280'); g.bar(46, 70, 200, 14, '#F3F4F6');
      for (let i = 0; i < 4; i++) g.rect(46 + i * 86, 110, 78, 34, '#F3F4F6', '#D1D5DB');
      for (let i = 0; i < 4; i++) g.bar(46, 156 + i * 10, 320 - i * 30, 6, '#D1D5DB');
      for (let i = 0; i < 3; i++) g.rect(46 + i * 112, 206, 104, 30, '#F3F4F6', '#D1D5DB');
      g.rect(46, 250, 328, 40, '#D1FAE5', '#10B981'); g.rect(290, 258, 76, 24, '#10B981');
    }],
    ['E. Registration wizard', (g) => {
      g.top(); for (let i = 0; i < 4; i++) g.rect(20 + i * 70, 60, 62, 20, i ? '#F3F4F6' : '#D1FAE5', i ? '#9CA3AF' : '#10B981');
      g.rect(20, 92, 250, 200, '#fff', '#9CA3AF');
      for (let i = 0; i < 5; i++) { g.bar(32, 104 + i * 36, 60, 6, '#9CA3AF'); g.rect(32, 113 + i * 36, 226, 16, '#F3F4F6', '#D1D5DB'); }
      g.rect(282, 92, 118, 120, '#fff', '#9CA3AF'); g.circle(341, 140, 32, 'none', '#F43F5E', 8); g.rect(282, 220, 118, 72, '#fff', '#9CA3AF');
      g.rect(20, 300, 60, 20, '#F3F4F6', '#9CA3AF'); g.rect(330, 300, 70, 20, '#10B981');
    }],
    ['F. Analytics dashboard', (g) => {
      g.top(); for (let i = 0; i < 5; i++) g.rect(20 + i * 77, 60, 70, 44, '#fff', '#9CA3AF');
      g.rect(20, 114, 230, 140, '#fff', '#9CA3AF'); [50, 70, 90, 80, 110, 90, 95].forEach((h, i) => g.rect(34 + i * 30, 240 - h, 20, h, '#10B981'));
      g.rect(260, 114, 140, 140, '#fff', '#9CA3AF'); g.circle(330, 184, 42, 'none', '#9CA3AF', 16);
      g.rect(20, 264, 230, 56, '#fff', '#9CA3AF'); g.rect(260, 264, 140, 56, '#fff', '#9CA3AF'); g.rect(296, 18, 50, 18, '#10B981'); g.rect(350, 18, 50, 18, '#D1FAE5', '#10B981');
    }],
  ];
  frames.forEach(([title, draw], i) => {
    const x = 20 + (i % 3) * 440, y = 20 + Math.floor(i / 3) * 440;
    const g = el('g', { transform: `translate(${x} ${y + 30})` }, svg);
    el('text', { x: 0, y: -10, 'font-weight': 800, 'font-size': 17, fill: '#0F172A', 'font-family': 'Outfit, sans-serif' }, g, title);
    el('rect', { width: 420, height: 330, rx: 18, fill: '#F9FAFB', stroke: '#6B7280', 'stroke-width': 2 }, g);
    const clip = el('g', {}, g);
    const api = {
      rect: (rx, ry, w, h, fill, stroke) => el('rect', { x: rx, y: ry, width: w, height: h, rx: 8, fill, stroke: stroke || 'none', 'stroke-width': 1.5 }, clip),
      bar: (rx, ry, w, h, fill) => el('rect', { x: rx, y: ry, width: w, height: h, rx: h / 2, fill }, clip),
      circle: (cx, cy, r, fill, stroke, sw = 1.5) => el('circle', { cx, cy, r, fill, stroke: stroke || 'none', 'stroke-width': sw }, clip),
      top: () => { api.rect(14, 14, 110, 26, '#fff', '#9CA3AF'); api.rect(150, 14, 120, 26, '#fff', '#9CA3AF'); api.rect(290, 14, 116, 26, '#fff', '#9CA3AF'); },
    };
    draw(api);
    const notes = ['Five role cards; Guest skips sign-in.', 'Tiles left (arrow-key navigable), featured banners right.', 'Live search bar, filter chips, card grid with covers.', 'Hero, facts, abstract, people, panel, manuscript action.', 'Stepper, form, live duplicate gauge and matches.', 'KPI row, year bars, category donut, export buttons.'];
    el('text', { x: 0, y: 352, 'font-size': 12.5, fill: '#64748B' }, g, notes[i]);
  });
}

drawErd();
drawNav();
drawWireframes();
