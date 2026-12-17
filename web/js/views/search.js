// UC-03 Search and Filter Capstones.
import { $, $$, api, art, catOf, debounce, html, highlight, icon, raw, render, splitTitle, statusChip, toast } from '../core.js';
import { go, isEditor, state } from '../state.js';
import { openCapstone } from './detail.js';

export function head(app, sub, extra = '') {
  return html`<div class="win-head">
    <button class="back-btn" data-home>${icon('left', 15)} HOME</button>
    <h1><span class="ic">${icon(app.icon, 24)}</span>${app.name}</h1>
    <div><p>${sub}</p></div><div class="spacer"></div>${extra}</div>`;
}
export function wireHead(root) { $$('[data-home]', root).forEach((b) => b.addEventListener('click', () => go('/home'))); }

export function mount(root, { query, app }) {
  const m = state.meta;
  const sel = (name, label, opts) => html`<select class="chip-select" name="${name}" aria-label="${label}">
    <option value="">${label}</option>${opts.map(([v, t]) => html`<option value="${v}">${t}</option>`)}</select>`;
  render(root, html`<section class="window">
    ${head(app, 'Every defended FaCET capstone, searchable in under 2 seconds.')}
    <div class="searchbar">${icon('search', 22)}<input id="q" placeholder="Search titles, abstracts, keywords, proponents, advisers…" value="${query.q || ''}" aria-label="Search capstones" autocomplete="off"><kbd>/</kbd>
      <button class="btn" id="go">Search</button></div>
    <div class="filters" id="filters">
      ${icon('filter', 16)}
      ${sel('year', 'All years', m.years.map((y) => [y, `A.Y. ${y}`]))}
      ${sel('category', 'All categories', m.categories.map((c) => [c.category_id, c.category_name]))}
      ${sel('adviser', 'Any adviser', m.faculty.map((f) => [f.faculty_id, f.full_name]))}
      ${sel('panelist', 'Any panelist', m.faculty.map((f) => [f.faculty_id, f.full_name]))}
      ${sel('program', 'Any program', [['BSIT', 'BSIT'], ['BSCE', 'BSCE']])}
      ${isEditor() ? sel('status', 'Published only', [['all', 'All statuses'], ['Draft', 'Drafts'], ['Defended', 'Defended'], ['Archived', 'Archived']]) : ''}
      ${sel('sort', 'Newest first', [['oldest', 'Oldest first'], ['title', 'Title A–Z'], ['recent', 'Recently updated']])}
      <button class="btn ghost sm" id="clear">${icon('x', 14)} Clear</button>
    </div>
    <div class="result-meta" id="meta"></div>
    <div class="cards" id="results">${Array.from({ length: 6 }, () => raw('<div class="skeleton"></div>'))}</div>
  </section>`);
  wireHead(root);
  const q = $('#q', root);
  const filters = $$('#filters select', root);
  filters.forEach((s) => { if (query[s.name]) s.value = query[s.name]; s.classList.toggle('on', !!s.value); });

  const run = async () => {
    const params = new URLSearchParams();
    if (q.value.trim()) params.set('q', q.value.trim());
    filters.forEach((s) => { s.classList.toggle('on', !!s.value); if (s.value) params.set(s.name, s.value); });
    history.replaceState(null, '', `#/search${params.toString() ? '?' + params : ''}`);
    const t0 = performance.now();
    try {
      const { results, count } = await api('/api/capstones?' + params);
      const ms = Math.round(performance.now() - t0);
      render($('#meta', root), html`<span><b style="color:var(--ink)">${count}</b> result${count === 1 ? '' : 's'}</span>
        <span class="chip ${ms < 2000 ? 'green' : 'rose'}">${icon('activity', 11)} ${ms} ms</span>
        ${q.value ? html`<span>for “${q.value}”</span>` : ''}`);
      const box = $('#results', root);
      if (!results.length) {
        render(box, html`<div class="panel empty" style="grid-column:1/-1"><div class="big">🔍</div><h3>No records found</h3>
          <p>Try fewer words or clear the filters.</p><button class="btn ghost" id="clear2">Clear filters</button></div>`);
        $('#clear2', box).addEventListener('click', clear);
        return;
      }
      render(box, html`${results.map((c, i) => {
        const [name, sub] = splitTitle(c.title);
        return html`<button class="cap-card" data-id="${c.capstone_id}" style="animation-delay:${Math.min(i, 12) * 0.03}s">
          <div class="cover">${art(c.capstone_id, c.category_name)}<span class="cat-ic" style="width:36px;height:36px">${icon(catOf(c.category_name).icon, 18)}</span>
            <span class="chip-tag glass">A.Y. ${c.academic_year}</span></div>
          <div class="body"><h4>${raw(highlight(name, q.value))}${sub ? html`<span>${raw(highlight(sub, q.value))}</span>` : ''}</h4>
            <p>${raw(highlight(c.abstract, q.value))}</p>
            <div class="foot"><span class="chip ${catOf(c.category_name).chip}">${c.category_name}</span>
              ${c.defense_status !== 'Defended' ? statusChip(c.defense_status) : ''}
              ${c.has_manuscript ? html`<span class="chip">${icon('file', 11)} PDF</span>` : ''}
              <span class="muted" style="font-size:11px;margin-left:auto">${c.adviser_name}</span></div></div></button>`;
      })}`);
      $$('.cap-card', box).forEach((b) => b.addEventListener('click', () => openCapstone(Number(b.dataset.id))));
    } catch (e) { toast(e.message, 'err'); }
  };
  const clear = () => { q.value = ''; filters.forEach((s) => { s.value = ''; }); run(); };
  const live = debounce(run, 250);
  q.addEventListener('input', live);
  q.addEventListener('keydown', (e) => e.key === 'Enter' && run());
  $('#go', root).addEventListener('click', run);
  $('#clear', root).addEventListener('click', clear);
  filters.forEach((s) => s.addEventListener('change', run));
  onSlash = (e) => { if (e.key === '/' && document.activeElement !== q && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } };
  document.addEventListener('keydown', onSlash);
  run();
  q.focus();
}
let onSlash;
export function unmount() { document.removeEventListener('keydown', onSlash); }
