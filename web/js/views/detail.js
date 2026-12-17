// UC-04 View Capstone Details + UC-05 Read Manuscript.
import { $, $$, api, art, avatar, catOf, html, icon, modal, sound, splitTitle, statusChip, toast } from '../core.js';
import { go, isEditor, state } from '../state.js';

export async function openCapstone(id, { onClose } = {}) {
  let c;
  try { c = await api(`/api/capstones/${id}`); } catch (e) { toast(e.message, 'err'); onClose && onClose(); return; }
  const [name, sub] = splitTitle(c.title);
  const chair = c.panel.filter((p) => p.panel_role === 'Panel Chair');
  const members = c.panel.filter((p) => p.panel_role !== 'Panel Chair');
  const m = modal(html`
    <div class="hero">${art(c.capstone_id, c.category_name)}
      <div style="display:flex;gap:8px;flex-wrap:wrap"><span class="chip-tag">${c.category_name}</span>
        <span class="chip-tag glass">A.Y. ${c.academic_year} · ${c.semester} Sem</span>
        ${c.defense_status !== 'Defended' ? html`<span class="chip-tag amber">${c.defense_status}</span>` : ''}</div>
      <h2>${name}${sub ? html`<span>${sub}</span>` : ''}</h2>
    </div>
    <div class="content">
      <div class="kv">
        <div><small>Adviser</small><b>${c.adviser_name}</b></div>
        <div><small>Date defended</small><b>${c.date_defended ? new Date(c.date_defended + 'T00:00').toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—'}</b></div>
        <div><small>Status</small><b>${statusChip(c.defense_status)}</b></div>
        <div><small>Record ID</small><b class="mono">FR-${String(c.capstone_id).padStart(4, '0')}</b></div>
      </div>
      <div><h4>Abstract</h4><p>${c.abstract}</p></div>
      <div><h4>Keywords</h4><div style="display:flex;gap:6px;flex-wrap:wrap">${c.keywords.split(',').map((k) => html`<span class="chip green">${icon('tag', 11)} ${k.trim()}</span>`)}</div></div>
      <div><h4>Proponents</h4><div class="people">${c.proponent_list.map((p) => html`<div class="person">${avatar(p.full_name)}<div><b>${p.full_name}</b>
        <small>${p.degree_program}${p.student_id_number ? ` · ${p.student_id_number}` : ''}${p.specialization ? ` · ${p.specialization}` : ''}</small></div></div>`)}</div></div>
      <div><h4>Defense panel</h4>${c.panel.length ? html`<div class="people">
        ${chair.map((p) => html`<div class="person">${avatar(p.full_name)}<div><b>${p.full_name}</b><small>⭐ Panel Chair · ${p.academic_rank}</small></div></div>`)}
        ${members.map((p) => html`<div class="person">${avatar(p.full_name)}<div><b>${p.full_name}</b><small>Evaluator · ${p.academic_rank}</small></div></div>`)}</div>`
        : html`<p class="muted">No panel recorded yet.</p>`}</div>
      <div><h4>Manuscript</h4>${manuscriptBlock(c)}</div>
      <div id="similar"><h4>Similar titles in the archive</h4><p class="muted" style="font-size:13px">${state.user ? 'Checking…' : 'Sign in to see similar titles.'}</p></div>
      ${isEditor() ? html`<div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn ghost" id="d-edit">${icon('edit', 16)} Edit record</button></div>` : ''}
    </div>`, { size: 'lg', onClose });

  const read = $('#read-ms', m.el);
  read && read.addEventListener('click', () => viewPdf(c));
  const login = $('#login-ms', m.el);
  login && login.addEventListener('click', () => { m.close(); window.dispatchEvent(new CustomEvent('facet:login')); });
  const edit = $('#d-edit', m.el);
  edit && edit.addEventListener('click', () => { m.close(); go(`/records/${c.capstone_id}/edit`); });

  if (state.user) {
    try {
      const { results } = await api('/api/similarity', { method: 'POST', body: { title: c.title, exclude_id: c.capstone_id } });
      const box = $('#similar', m.el);
      if (!box) return;
      const top = results.slice(0, 3);
      box.innerHTML = html`<h4>Similar titles in the archive</h4>${top.length ? html`<div style="display:grid;gap:8px">${top.map((r) => html`
        <div class="match" data-id="${r.capstone_id}"><div class="score" style="background:${r.score >= 70 ? 'rgba(244,63,94,.12)' : 'var(--mint-ll)'};color:${r.score >= 70 ? 'var(--rose)' : 'var(--green-dd)'}">${r.score}%</div>
        <div><b>${r.title}</b><small class="muted">${r.academic_year} · ${r.category_name}</small></div></div>`)}</div>` : html`<p class="muted" style="font-size:13px">No related titles found.</p>`}`.s;
      $$('.match', box).forEach((el) => el.addEventListener('click', () => { m.close(); sound.play('open'); openCapstone(Number(el.dataset.id)); }));
    } catch { /* non-critical */ }
  }
}

function manuscriptBlock(c) {
  if (!c.has_manuscript) return html`<p class="muted" style="font-size:13px">No manuscript is available for this record yet.</p>`;
  if (!c.manuscript_url) {
    return html`<div class="lock-box">${icon('lock', 26)}<div style="flex:1"><b>Full manuscript requires sign-in</b><br><small class="muted">Guests can view titles and abstracts. Students, faculty, and staff can read the full PDF (BR-10).</small></div>
      <button class="btn" id="login-ms">Sign in</button></div>`;
  }
  return html`<div class="lock-box" style="border-style:solid">${icon('file', 26)}<div style="flex:1"><b>Approved manuscript (PDF)</b><br><small class="muted">Opens in the in-browser viewer. Access link expires in 30 minutes.</small></div>
    <button class="btn" id="read-ms">${icon('eye', 16)} Read manuscript</button></div>`;
}

function viewPdf(c) {
  sound.play('open');
  modal(html`<div class="modal-head" style="padding-bottom:14px"><h2 style="font-size:18px;padding-right:40px">${splitTitle(c.title)[0]} — Manuscript</h2>
    <p>${catOf(c.category_name) && c.category_name} · A.Y. ${c.academic_year}</p></div>
    <iframe class="pdf-frame" src="${c.manuscript_url}" title="Manuscript PDF viewer"></iframe>`, { size: 'lg' });
}
