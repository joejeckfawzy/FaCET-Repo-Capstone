// UC-06 Check Title Similarity — live duplicate detector.
import { $, $$, api, debounce, esc, html, icon, raw, render, sound, toast } from '../core.js';
import { state } from '../state.js';
import { openCapstone } from './detail.js';
import { head, wireHead } from './search.js';

const C = 2 * Math.PI * 96;
export const scoreColor = (s, t) => (s >= t ? 'var(--rose)' : s >= t - 25 ? 'var(--amber)' : 'var(--emerald)');

export function gauge() {
  return html`<div class="gauge"><svg viewBox="0 0 230 230"><circle class="track" cx="115" cy="115" r="96" stroke-width="18" fill="none"/>
    <circle class="val" id="g-val" cx="115" cy="115" r="96" stroke-width="18" fill="none" stroke-linecap="round" stroke="var(--emerald)" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
    <div class="readout"><b id="g-num">0</b><small>% top match</small></div></div>`;
}
export function setGauge(root, score, threshold) {
  const v = $('#g-val', root);
  v.style.strokeDashoffset = C * (1 - score / 100);
  v.style.stroke = scoreColor(score, threshold);
  const num = $('#g-num', root);
  const from = Number(num.textContent) || 0, t0 = performance.now();
  const step = (now) => { const p = Math.min(1, (now - t0) / 700); num.textContent = Math.round(from + (score - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

export function matchList(results, threshold, title) {
  if (!results.length) return html`<div class="empty"><div class="big">✨</div><h3>No similar titles found</h3><p>Your title looks original against ${state.meta.stats.capstones} stored records.</p></div>`;
  const words = new Set(title.toLowerCase().match(/[a-z0-9]+/g) || []);
  const mark = (t) => esc(t).replace(/[A-Za-z0-9]+/g, (w) => (words.has(w.toLowerCase()) && w.length > 2 && !['the', 'and', 'for', 'system', 'based', 'using', 'with'].includes(w.toLowerCase()) ? `<mark>${w}</mark>` : w));
  return html`<div style="display:grid;gap:10px">${results.map((r, i) => html`
    <div class="match" data-id="${r.capstone_id}" style="animation-delay:${i * 0.05}s">
      <div class="score" style="background:color-mix(in srgb, ${raw(scoreColor(r.score, threshold))} 14%, transparent);color:${raw(scoreColor(r.score, threshold))}">${r.score}%</div>
      <div><b>${raw(mark(r.title))}</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">
          <span class="chip">${r.academic_year}</span><span class="chip">${r.category_name}</span>
          <span class="chip sky" title="Shared meaningful words">words ${r.parts.token}%</span>
          <span class="chip" title="Character trigram overlap">trigram ${r.parts.trigram}%</span>
          <span class="chip" title="Edit distance similarity">edit ${r.parts.edit}%</span></div>
        <div class="bar"><i style="width:${r.score}%;background:${raw(scoreColor(r.score, threshold))}"></i></div></div></div>`)}</div>`;
}

export function mount(root, { app, query }) {
  render(root, html`<section class="window">
    ${head(app, 'Type a proposed title. Matches at 70% or higher need a closer look (BR-07).')}
    <input class="big-input" id="title" placeholder="e.g. Flood Early Warning System using IoT and SMS" value="${query.title || ''}" autocomplete="off" aria-label="Proposed capstone title">
    <div class="sim-layout">
      <div class="panel" style="display:grid;gap:12px">${gauge()}<div class="verdict ok" id="verdict">Start typing to check your title</div>
        <div class="muted" style="font-size:12px;line-height:1.5">${icon('info', 13)} Score blends shared words, character trigrams, and edit distance. A warning never blocks a title by itself — the Coordinator decides (BR-08).</div></div>
      <div class="panel"><h3>${icon('archive', 18)} Closest titles in the archive <small id="cnt"></small></h3><div id="list"><div class="empty"><div class="big">🦉</div><h3>Waiting for a title…</h3><p>Results update as you type.</p></div></div></div>
    </div></section>`);
  wireHead(root);
  const input = $('#title', root);
  let lastTop = 0;
  const run = debounce(async () => {
    const title = input.value.trim();
    if (title.length < 5) { setGauge(root, 0, 70); return; }
    try {
      const { results, top, threshold } = await api('/api/similarity', { method: 'POST', body: { title } });
      setGauge(root, top, threshold);
      const v = $('#verdict', root);
      v.className = 'verdict ' + (top >= threshold ? 'bad' : top >= threshold - 25 ? 'warn' : 'ok');
      v.textContent = top >= threshold ? `⚠ Likely duplicate — ${top}% similar to an existing title` : top >= threshold - 25 ? 'Related work exists — review the matches' : '✓ Looks original — no close matches';
      if (top >= threshold && lastTop < threshold) sound.play('err'); else if (top < threshold - 25 && lastTop >= threshold - 25) sound.play('ok');
      lastTop = top;
      $('#cnt', root).textContent = results.length ? `${results.length} related` : '';
      render($('#list', root), matchList(results, threshold, title));
      $$('.match', root).forEach((m) => m.addEventListener('click', () => openCapstone(Number(m.dataset.id))));
    } catch (e) { toast(e.message, 'err'); }
  }, 280);
  input.addEventListener('input', run);
  input.focus();
  if (input.value) run();
}
