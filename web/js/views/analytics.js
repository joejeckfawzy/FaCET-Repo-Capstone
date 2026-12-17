// UC-11 View Analytics Dashboard + UC-12 Export Rosters.
import { $, $$, api, catOf, countUp, download, html, icon, modal, render, toast } from '../core.js';
import { state } from '../state.js';
import { head, wireHead } from './search.js';

export function mount(root, { app, query }) {
  const m = state.meta;
  render(root, html`<section class="window">
    ${head(app, 'Capstone volume and domain trends for accreditation and planning.', html`
      <button class="btn ghost" id="preview">${icon('eye', 16)} Preview roster</button>
      <button class="btn ghost" data-exp="csv">${icon('download', 16)} Excel / CSV</button>
      <button class="btn" data-exp="pdf">${icon('file', 16)} Export PDF roster</button>`)}
    <div class="filters">${icon('filter', 16)}
      <select class="chip-select" name="year"><option value="">All years</option>${m.years.map((y) => html`<option value="${y}">A.Y. ${y}</option>`)}</select>
      <select class="chip-select" name="category"><option value="">All categories</option>${m.categories.map((c) => html`<option value="${c.category_id}">${c.category_name}</option>`)}</select>
      <select class="chip-select" name="program"><option value="">All programs</option><option>BSIT</option><option>BSCE</option></select></div>
    <div id="dash"><div class="skeleton" style="min-height:400px"></div></div></section>`);
  wireHead(root);
  const sels = $$('.filters select', root);
  sels.forEach((s) => { if (query[s.name]) s.value = query[s.name]; });
  const params = () => { const p = new URLSearchParams(); sels.forEach((s) => { s.classList.toggle('on', !!s.value); if (s.value) p.set(s.name, s.value); }); return p; };
  const load = async () => {
    try { draw($('#dash', root), await api('/api/analytics?' + params())); } catch (e) { toast(e.message, 'err'); }
  };
  sels.forEach((s) => s.addEventListener('change', load));
  $('#preview', root).addEventListener('click', () => {
    const p = params(); p.set('format', 'pdf'); p.set('inline', '1');
    modal(html`<div class="modal-head" style="padding-bottom:14px"><h2 style="font-size:18px">Defended capstone roster</h2><p>Preview of the PDF export for the current filters.</p></div>
      <iframe class="pdf-frame" src="/api/export?${p}" title="Roster PDF preview"></iframe>`, { size: 'lg' });
  });
  $$('[data-exp]', root).forEach((b) => b.addEventListener('click', async () => {
    const p = params(); p.set('format', b.dataset.exp);
    b.disabled = true;
    try {
      const blob = await api('/api/export?' + p);
      const label = p.get('year') || 'all-years';
      download(blob, `facet-repo-roster-${label}.${b.dataset.exp}`);
      toast(`${b.dataset.exp.toUpperCase()} roster exported and logged.`, 'ok');
    } catch (e) { toast(e.message, 'err'); } finally { b.disabled = false; }
  }));
  load();
}

function draw(box, d) {
  const t = d.totals;
  const maxY = Math.max(1, ...d.by_year.map((r) => r.value));
  const W = 560, H = 230, bw = d.by_year.length ? Math.min(54, (W - 40) / d.by_year.length - 14) : 40;
  const total = d.by_category.reduce((s, r) => s + r.value, 0) || 1;
  let acc = 0;
  const R = 70, CIRC = 2 * Math.PI * R;
  const years = [...new Set(d.trend.map((r) => r.year))];
  const cats = Object.keys(Object.fromEntries(d.trend.map((r) => [r.category, 1])));
  const maxStack = Math.max(1, ...years.map((y) => d.trend.filter((r) => r.year === y).reduce((s, r) => s + r.value, 0)));
  render(box, html`<div style="display:grid;gap:16px">
    <div class="kpis">
      <div class="kpi"><span class="kic">${icon('archive', 18)}</span><b data-n="${t.capstones || 0}">0</b><small>Published capstones</small></div>
      <div class="kpi"><span class="kic">${icon('grad', 18)}</span><b data-n="${t.proponents || 0}">0</b><small>Student proponents</small></div>
      <div class="kpi"><span class="kic">${icon('file', 18)}</span><b data-n="${t.manuscripts || 0}">0</b><small>Manuscripts on file</small></div>
      <div class="kpi"><span class="kic">${icon('history', 18)}</span><b data-n="${t.archived || 0}">0</b><small>Archived</small></div>
      <div class="kpi"><span class="kic">${icon('edit', 18)}</span><b data-n="${t.drafts || 0}">0</b><small>Drafts pending</small></div>
    </div>
    <div class="charts">
      <div class="panel chart"><h3>${icon('chart', 18)} Capstones per academic year</h3>
        <svg viewBox="0 0 ${W} ${H + 30}">
          ${[0, 0.25, 0.5, 0.75, 1].map((f) => html`<line x1="30" x2="${W}" y1="${H - f * (H - 20)}" y2="${H - f * (H - 20)}" stroke="var(--line-2)"/><text x="0" y="${H - f * (H - 20) + 4}">${Math.round(f * maxY)}</text>`)}
          ${d.by_year.map((r, i) => {
            const h = (r.value / maxY) * (H - 20), x = 44 + i * ((W - 50) / d.by_year.length);
            return html`<g><rect class="bar-r" x="${x}" y="${H - h}" width="${bw}" height="${h}" rx="9" fill="url(#gy)"><animate attributeName="height" from="0" to="${h}" dur=".7s" fill="freeze"/><animate attributeName="y" from="${H}" to="${H - h}" dur=".7s" fill="freeze"/><title>${r.label}: ${r.value}</title></rect>
              <text x="${x + bw / 2}" y="${H - h - 7}" text-anchor="middle" style="fill:var(--ink);font-weight:800;font-size:13px">${r.value}</text>
              <text x="${x + bw / 2}" y="${H + 18}" text-anchor="middle">${r.label}</text></g>`;
          })}
          <defs><linearGradient id="gy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34D399"/><stop offset="1" stop-color="#00A847"/></linearGradient></defs>
        </svg></div>
      <div class="panel chart"><h3>${icon('tag', 18)} By specialization</h3>
        <div style="display:grid;grid-template-columns:170px 1fr;gap:16px;align-items:center">
          <svg viewBox="0 0 180 180"><g transform="rotate(-90 90 90)">${d.by_category.map((r) => {
            const len = (r.value / total) * CIRC, off = acc; acc += len;
            return html`<circle cx="90" cy="90" r="${R}" fill="none" stroke="${catOf(r.label).c[0]}" stroke-width="30" stroke-dasharray="${len - 2} ${CIRC}" stroke-dashoffset="${-off}"><title>${r.label}: ${r.value}</title></circle>`;
          })}</g><text x="90" y="98" text-anchor="middle" style="font-family:var(--display);font-size:30px;font-weight:900;fill:var(--ink)">${t.capstones || 0}</text>
          <text x="90" y="116" text-anchor="middle">records</text></svg>
          <div class="legend">${d.by_category.map((r) => html`<div><i style="background:${catOf(r.label).c[0]}"></i>${r.label}<span>${Math.round((r.value / total) * 100)}%</span></div>`)}</div></div></div>
    </div>
    <div class="charts">
      <div class="panel chart"><h3>${icon('activity', 18)} Domain trend by year</h3>
        <svg viewBox="0 0 ${W} 200">${years.map((y, i) => {
          let yy = 180;
          const x = 30 + i * ((W - 40) / years.length), w = Math.min(46, (W - 40) / years.length - 16);
          return html`<g>${cats.map((c) => {
            const v = (d.trend.find((r) => r.year === y && r.category === c) || {}).value || 0;
            const h = (v / maxStack) * 160; yy -= h;
            return v ? html`<rect class="bar-r" x="${x}" y="${yy}" width="${w}" height="${h}" fill="${catOf(c).c[0]}" rx="4"><title>${y} · ${c}: ${v}</title></rect>` : '';
          })}<text x="${x + w / 2}" y="196" text-anchor="middle">${y.slice(2, 4)}–${y.slice(7)}</text></g>`;
        })}</svg></div>
      <div class="panel"><h3>${icon('users', 18)} Top advisers</h3><div class="legend">${d.top_advisers.map((r) => html`<div>${r.label}<span>${r.value}</span></div>
        <div class="bar" style="margin:-2px 0 4px"><i style="width:${(r.value / Math.max(1, d.top_advisers[0].value)) * 100}%"></i></div>`)}</div>
        <h3 style="margin-top:18px">${icon('history', 18)} Recent activity</h3><div class="feed">${d.recent.map((r) => html`<div><span class="chip ${r.action_type === 'DELETE' ? 'rose' : r.action_type === 'EXPORT' ? 'sky' : 'green'}">${r.action_type}</span>
          <div>${r.details || ''}<small>${r.full_name || 'System'} · ${r.timestamp}</small></div></div>`)}</div></div>
    </div></div>`);
  $$('[data-n]', box).forEach((el) => countUp(el, Number(el.dataset.n)));
}
