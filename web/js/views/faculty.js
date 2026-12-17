// UC-10 View Advising and Panel History.
import { $, $$, api, avatar, fieldErrors, html, icon, modal, render, splitTitle, statusChip, toast } from '../core.js';
import { go, isEditor, refreshMeta, state } from '../state.js';
import { openCapstone } from './detail.js';
import { head, wireHead } from './search.js';

export function mount(root, ctx) {
  if (ctx.parts[0]) return history(root, ctx, Number(ctx.parts[0]));
  if (state.user.role === 'Faculty') {
    if (state.user.faculty_id) return go(`/faculty/${state.user.faculty_id}`);
    return render(root, html`<section class="window">${head(ctx.app, '')}<div class="panel empty"><div class="big">🧑‍🏫</div><h3>No faculty profile linked</h3><p>Ask the System Administrator to link your account to your faculty record.</p></div></section>`);
  }
  return list(root, ctx);
}

async function list(root, { app }) {
  render(root, html`<section class="window">
    ${head(app, 'Advising loads and defense panel assignments across academic years.', isEditor() ? html`<button class="btn" id="add-fac">${icon('plus', 16)} Add faculty</button>` : '')}
    <div class="searchbar" style="padding:4px 6px 4px 16px">${icon('search', 18)}<input id="fq" placeholder="Find a faculty member…" style="font-size:15px"></div>
    <div class="fac-grid" id="grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></section>`);
  wireHead(root);
  let all = [];
  const draw = () => {
    const f = $('#fq', root).value.toLowerCase();
    const max = Math.max(1, ...all.map((x) => x.advised + x.paneled));
    render($('#grid', root), html`${all.filter((x) => x.full_name.toLowerCase().includes(f)).map((x, i) => html`
      <button class="fac-card" data-id="${x.faculty_id}" style="animation-delay:${i * 0.03}s">
        <div class="top">${avatar(x.full_name)}<div><b>${x.full_name}</b><small>${x.academic_rank}</small></div></div>
        <div class="mini-stats"><div><b>${x.advised}</b><br><small>Advised</small></div><div><b>${x.paneled}</b><br><small>Panels</small></div><div><b>${x.chaired}</b><br><small>Chaired</small></div></div>
        <div class="bar" title="Total load relative to the busiest faculty member"><i style="width:${Math.round(((x.advised + x.paneled) / max) * 100)}%"></i></div>
      </button>`)}`);
    $$('.fac-card', root).forEach((c) => c.addEventListener('click', () => go(`/faculty/${c.dataset.id}`)));
  };
  try { all = (await api('/api/faculty')).faculty; draw(); } catch (e) { toast(e.message, 'err'); }
  $('#fq', root).addEventListener('input', draw);
  const add = $('#add-fac', root);
  add && add.addEventListener('click', () => {
    const m = modal(html`<div class="modal-head"><h2>Add faculty member</h2><p>Faculty can then be chosen as advisers and panelists.</p></div>
      <form class="modal-body" id="ff">
        <div class="field"><label>Full name *</label><input class="input" name="full_name" placeholder="Engr. Juan P. Dela Cruz"><div class="err" data-for="full_name"></div></div>
        <div class="grid-2"><div class="field"><label>Academic rank</label><select class="input" name="academic_rank">${['Instructor I', 'Instructor II', 'Instructor III', 'Assistant Professor I', 'Assistant Professor II', 'Assistant Professor III', 'Assistant Professor IV', 'Associate Professor I', 'Associate Professor II', 'Associate Professor III', 'Professor I'].map((r) => html`<option>${r}</option>`)}</select></div>
          <div class="field"><label>Email</label><input class="input" name="email" type="email"></div></div>
        <div class="field"><label>Contact number</label><input class="input" name="contact_number"></div>
      </form>
      <div class="modal-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="ff-save">Save</button></div>`, { size: 'sm' });
    $('#ff-save', m.el).addEventListener('click', async () => {
      const body = Object.fromEntries(new FormData($('#ff', m.el)));
      try { await api('/api/faculty', { method: 'POST', body }); m.close(); toast('Faculty member added.', 'ok'); await refreshMeta(); all = (await api('/api/faculty')).faculty; draw(); }
      catch (e) { fieldErrors(m.el, e.fields); toast(e.message, 'err'); }
    });
  });
}

async function history(root, { app }, fid) {
  let d;
  try { d = await api(`/api/faculty/${fid}`); } catch (e) { toast(e.message, 'err'); return go('/home'); }
  const years = Object.keys(d.by_year).sort();
  const max = Math.max(1, ...years.map((y) => d.by_year[y].advised + d.by_year[y].panel));
  const grouped = {};
  d.items.forEach((it) => (grouped[it.academic_year] = grouped[it.academic_year] || []).push(it));
  render(root, html`<section class="window">
    ${head({ ...app, name: state.user.role === 'Faculty' ? 'My History' : 'Faculty' }, `${d.faculty.full_name} · ${d.faculty.academic_rank}`,
      state.user.role !== 'Faculty' ? html`<button class="btn ghost" id="all-fac">${icon('users', 16)} All faculty</button>` : '')}
    <div class="kpis">
      <div class="kpi"><span class="kic">${icon('grad', 18)}</span><b>${d.totals.advised}</b><small>Capstones advised</small></div>
      <div class="kpi"><span class="kic">${icon('users', 18)}</span><b>${d.totals.panel}</b><small>Panel assignments</small></div>
      <div class="kpi"><span class="kic">⭐</span><b>${d.totals.chair}</b><small>As panel chair</small></div>
      <div class="kpi"><span class="kic">${icon('calendar', 18)}</span><b>${years.length}</b><small>Active years</small></div>
    </div>
    <div class="charts">
      <div class="panel"><h3>${icon('history', 18)} Assignments by academic year</h3>${grouped && years.length ? html`<div class="timeline">${[...years].reverse().map((y) => html`
        <div class="yr"><b>${y}</b><div class="items">${grouped[y].map((it) => html`<div class="it" data-id="${it.capstone_id}">
          <span class="chip ${it.role === 'Adviser' ? 'green' : it.role === 'Panel Chair' ? 'amber' : 'sky'}">${it.role === 'Panel Member / Evaluator' ? 'Evaluator' : it.role}</span>
          <b style="color:var(--ink)"> ${splitTitle(it.title)[0]}</b> <small class="muted">· ${it.category_name} · ${it.semester} sem</small> ${it.defense_status === 'Draft' ? statusChip('Draft') : ''}</div>`)}</div></div>`)}</div>`
        : html`<div class="empty"><div class="big">📭</div><h3>No assignments recorded</h3></div>`}</div>
      <div class="panel chart"><h3>${icon('chart', 18)} Load per year</h3>
        <svg viewBox="0 0 320 ${years.length * 34 + 10}">${years.map((y, i) => {
          const a = d.by_year[y].advised, p = d.by_year[y].panel, w = 210;
          return html`<g transform="translate(0 ${i * 34})"><text x="0" y="17">${y}</text>
            <rect class="bar-r" x="78" y="5" rx="5" height="18" width="${(a / max) * w}" fill="var(--emerald)"><title>${a} advised</title></rect>
            <rect class="bar-r" x="${78 + (a / max) * w}" y="5" rx="5" height="18" width="${(p / max) * w}" fill="var(--sky)"><title>${p} panel</title></rect>
            <text x="${84 + ((a + p) / max) * w}" y="18" style="fill:var(--ink);font-weight:800">${a + p}</text></g>`;
        })}</svg>
        <div class="legend" style="grid-auto-flow:column;margin-top:12px"><div><i style="background:var(--emerald)"></i>Adviser</div><div><i style="background:var(--sky)"></i>Panel</div></div></div>
    </div></section>`);
  wireHead(root);
  $$('.it', root).forEach((el) => el.addEventListener('click', () => openCapstone(Number(el.dataset.id))));
  const allBtn = $('#all-fac', root);
  allBtn && allBtn.addEventListener('click', () => go('/faculty'));
}
