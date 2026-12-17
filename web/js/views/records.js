// UC-07 Register Capstone Record, UC-08 Upload Manuscript, UC-09 Update Record Status.
import { $, $$, api, confetti, confirmBox, debounce, fieldErrors, html, icon, modal, raw, render, sound, splitTitle, statusChip, toast } from '../core.js';
import { go, refreshMeta, state } from '../state.js';
import { gauge, matchList, setGauge } from './check.js';
import { openCapstone } from './detail.js';
import { head, wireHead } from './search.js';

export function mount(root, ctx) {
  const [id, action] = ctx.parts;
  if (id === 'new') return wizard(root, ctx, null);
  if (id && action === 'edit') return wizard(root, ctx, Number(id));
  return list(root, ctx);
}

// ------------------------------------------------------------------ list
async function list(root, { app, query }) {
  let tab = query.status || 'all';
  render(root, html`<section class="window">
    ${head(app, 'Register, publish, and archive capstone records.', html`<button class="btn" id="new">${icon('plus', 16)} New capstone</button>`)}
    <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
      <div class="tabs" id="tabs"></div>
      <div class="searchbar" style="flex:1;min-width:220px;padding:4px 6px 4px 14px;box-shadow:var(--shadow)">${icon('search', 18)}<input id="rq" placeholder="Filter by title…" style="font-size:14px"></div>
    </div>
    <div class="table-wrap" id="tbl"><div class="skeleton"></div></div>
  </section>`);
  wireHead(root);
  $('#new', root).addEventListener('click', () => go('/records/new'));
  let all = [];
  const draw = () => {
    const counts = { all: all.length, Draft: 0, Defended: 0, Archived: 0 };
    all.forEach((r) => counts[r.defense_status]++);
    render($('#tabs', root), html`${['all', 'Draft', 'Defended', 'Archived'].map((t) => html`<button class="${tab === t ? 'on' : ''}" data-t="${t}">${t === 'all' ? 'All' : t}<span class="n">${counts[t]}</span></button>`)}`);
    $$('#tabs button', root).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; sound.play('tap'); history.replaceState(null, '', `#/records?status=${tab}`); draw(); }));
    const f = $('#rq', root).value.toLowerCase();
    const rows = all.filter((r) => (tab === 'all' || r.defense_status === tab) && r.title.toLowerCase().includes(f));
    render($('#tbl', root), rows.length ? html`<table class="t"><thead><tr><th>ID</th><th>Title</th><th>A.Y.</th><th>Category</th><th>Status</th><th>PDF</th><th style="text-align:right">Actions</th></tr></thead><tbody>
      ${rows.map((r) => html`<tr data-id="${r.capstone_id}">
        <td class="mono muted">FR-${String(r.capstone_id).padStart(4, '0')}</td>
        <td><b style="color:var(--ink)">${splitTitle(r.title)[0]}</b><br><small class="muted">${splitTitle(r.title)[1]}</small></td>
        <td style="white-space:nowrap">${r.academic_year}<br><small class="muted">${r.semester} sem</small></td>
        <td><span class="chip">${r.category_name}</span></td>
        <td>${statusChip(r.defense_status)}</td>
        <td>${r.has_manuscript ? html`<span class="chip green">${icon('check', 11)}</span>` : html`<span class="chip">—</span>`}</td>
        <td><div class="row-actions">
          <button class="btn ghost sm" data-a="view" title="View">${icon('eye', 14)}</button>
          <button class="btn ghost sm" data-a="edit" title="Edit">${icon('edit', 14)}</button>
          <button class="btn ghost sm" data-a="upload" title="Upload manuscript">${icon('upload', 14)}</button>
          <button class="btn ghost sm" data-a="status" title="Change status">${icon('activity', 14)}</button>
          ${state.user.role === 'Admin' ? html`<button class="btn ghost sm" data-a="delete" title="Delete" style="color:var(--rose)">${icon('trash', 14)}</button>` : ''}
        </div></td></tr>`)}</tbody></table>` : html`<div class="empty"><div class="big">🗂️</div><h3>No records here</h3></div>`);
    $$('#tbl tr[data-id]', root).forEach((tr) => {
      const rid = Number(tr.dataset.id), rec = all.find((r) => r.capstone_id === rid);
      $$('[data-a]', tr).forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.a;
        if (a === 'view') openCapstone(rid);
        if (a === 'edit') go(`/records/${rid}/edit`);
        if (a === 'upload') uploadDialog(rid, rec.title, load);
        if (a === 'status') statusDialog(rec, load);
        if (a === 'delete') removeRecord(rec, load);
      }));
    });
  };
  const load = async () => {
    try { all = (await api('/api/capstones?status=all&sort=recent')).results; draw(); } catch (e) { toast(e.message, 'err'); }
  };
  $('#rq', root).addEventListener('input', debounce(draw, 150));
  load();
}

function statusDialog(rec, done) {
  const opts = [['Draft', 'Hidden from search; still being prepared.'], ['Defended', 'Published in search and reports.'], ['Archived', 'Kept for history; still searchable.']];
  const m = modal(html`<div class="modal-head"><h2>Update record status</h2><p>${rec.title}</p></div>
    <div class="modal-body">${opts.map(([s, d]) => html`<label class="person" style="cursor:pointer"><input type="radio" name="st" value="${s}" ${s === rec.defense_status ? raw('checked') : ''}>
      <div><b>${s}</b><small>${d}</small></div></label>`)}<div class="err" id="st-err"></div></div>
    <div class="modal-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="st-save">Save status</button></div>`, { size: 'sm' });
  $('#st-save', m.el).addEventListener('click', async () => {
    const status = $('input[name=st]:checked', m.el).value;
    try {
      await api(`/api/capstones/${rec.capstone_id}/status`, { method: 'POST', body: { status } });
      m.close(); toast(`Status changed to ${status}.`, 'ok');
      if (status === 'Defended') confetti();
      refreshMeta(); done();
    } catch (e) {
      sound.play('err');
      render($('#st-err', m.el), html`${e.message}${e.fields.missing ? html`<ul style="margin:6px 0 0;padding-left:18px">${e.fields.missing.map((x) => html`<li>${x}</li>`)}</ul>` : ''}`);
    }
  });
}

async function removeRecord(rec, done) {
  const ok = await confirmBox('Delete this record permanently?', `"${splitTitle(rec.title)[0]}" and its manuscript will be removed. Consider archiving instead. The deletion is written to the audit log (BR-12).`, { ok: 'Delete permanently', danger: true });
  if (!ok) return;
  try { await api(`/api/capstones/${rec.capstone_id}`, { method: 'DELETE' }); toast('Record deleted and logged.', 'ok'); refreshMeta(); done(); } catch (e) { toast(e.message, 'err'); }
}

export async function uploadPdf(id, file) {
  if (!file) return false;
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) { toast('Only PDF files can be uploaded (BR-09).', 'err'); return false; }
  if (file.size > 50 * 1024 * 1024) { toast('The file is larger than 50 MB (BR-09).', 'err'); return false; }
  await api(`/api/capstones/${id}/manuscript`, { method: 'POST', raw: file, headers: { 'Content-Type': 'application/pdf', 'X-Filename': encodeURIComponent(file.name) } });
  return true;
}

function dropzone(id) {
  return html`<label class="dropzone" id="${id}"><input type="file" accept="application/pdf,.pdf" hidden>
    <div class="big">📄</div><b>Drop the approved manuscript PDF here</b><br><small class="muted">or click to choose · PDF only · max 50 MB</small><div class="chip green hidden" style="margin-top:10px" data-file></div></label>`;
}
function wireDrop(zone, onFile) {
  const input = $('input', zone);
  const set = (f) => { if (!f) return; const chip = $('[data-file]', zone); chip.classList.remove('hidden'); chip.textContent = `${f.name} · ${(f.size / 1024 / 1024).toFixed(2)} MB`; onFile(f); };
  input.addEventListener('change', () => set(input.files[0]));
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); set(e.dataTransfer.files[0]); });
}

function uploadDialog(id, title, done) {
  let file = null;
  const m = modal(html`<div class="modal-head"><h2>Upload manuscript</h2><p>${title}</p></div>
    <div class="modal-body">${dropzone('dz')}</div>
    <div class="modal-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="up-go" disabled>${icon('upload', 16)} Upload</button></div>`, { size: 'sm' });
  wireDrop($('#dz', m.el), (f) => { file = f; $('#up-go', m.el).disabled = false; });
  $('#up-go', m.el).addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { if (await uploadPdf(id, file)) { m.close(); toast('Manuscript uploaded.', 'ok'); done(); } } catch (ex) { toast(ex.message, 'err'); } finally { e.target.disabled = false; }
  });
}

// ------------------------------------------------------------------ wizard
const STEPS = ['Details', 'People', 'Manuscript', 'Review'];

async function wizard(root, { app }, editId) {
  const meta = state.meta;
  let data = { title: '', abstract: '', keywords: '', academic_year: meta.years[0] || '2025-2026', semester: '1st', category_id: '', adviser_id: '', date_defended: '', similarity_note: '',
    proponents: [{ full_name: '', student_id_number: '', degree_program: 'BSIT', specialization: '' }], panel: [{ faculty_id: '', panel_role: 'Panel Chair' }, { faculty_id: '', panel_role: 'Panel Member / Evaluator' }] };
  if (editId) {
    try {
      const c = await api(`/api/capstones/${editId}`);
      data = { ...data, ...c, date_defended: c.date_defended || '', similarity_note: '',
        proponents: c.proponent_list.map((p) => ({ ...p, specialization: p.specialization || '' })),
        panel: c.panel.length ? c.panel.map((p) => ({ faculty_id: p.faculty_id, panel_role: p.panel_role })) : data.panel };
    } catch (e) { toast(e.message, 'err'); return go('/records'); }
  }
  let step = 0, file = null, simTop = 0;
  const facOpts = (v) => html`<option value="">Select faculty…</option>${meta.faculty.map((f) => html`<option value="${f.faculty_id}" ${String(v) === String(f.faculty_id) ? raw('selected') : ''}>${f.full_name}</option>`)}`;

  render(root, html`<section class="window">
    ${head({ ...app, name: editId ? 'Edit Record' : 'New Capstone' }, editId ? `Editing FR-${String(editId).padStart(4, '0')}` : 'Data Entry Wizard — saved as Draft until published.')}
    <div class="stepper" id="stepper"></div>
    <div class="wizard"><div class="panel" id="stepbody"></div>
      <aside class="side-sticky"><div class="panel"><h3>${icon('scan', 18)} Live duplicate check</h3>${gauge()}<div class="verdict ok" id="verdict">Enter a title to check</div></div>
        <div class="panel" id="side-list" style="max-height:420px;overflow:auto"><p class="muted" style="margin:0;font-size:13px">Closest matches appear here.</p></div></aside></div>
    <div style="display:flex;justify-content:space-between;gap:10px"><button class="btn ghost" id="prev">${icon('left', 16)} Back</button>
      <button class="btn" id="next">Next ${icon('arrow', 16)}</button></div>
  </section>`);
  wireHead(root);
  const body = $('#stepbody', root);

  const checkSim = debounce(async () => {
    if ((data.title || '').length < 5) return;
    try {
      const r = await api('/api/similarity', { method: 'POST', body: { title: data.title, exclude_id: editId } });
      simTop = r.top;
      setGauge(root, r.top, r.threshold);
      const v = $('#verdict', root);
      v.className = 'verdict ' + (r.top >= r.threshold ? 'bad' : r.top >= r.threshold - 25 ? 'warn' : 'ok');
      v.textContent = r.top >= r.threshold ? `⚠ ${r.top}% similar — a reason is required to save` : r.top >= r.threshold - 25 ? 'Related titles exist' : '✓ No close matches';
      render($('#side-list', root), matchList(r.results.slice(0, 4), r.threshold, data.title));
      $$('#side-list .match', root).forEach((m) => m.addEventListener('click', () => openCapstone(Number(m.dataset.id))));
      const note = $('#note-box', root);
      if (note) note.classList.toggle('hidden', r.top < r.threshold);
    } catch { /* non-critical */ }
  }, 300);

  const collect = () => {
    $$('[data-k]', body).forEach((el) => { data[el.dataset.k] = el.value; });
    if ($('#props', body)) data.proponents = $$('.prop-row', body).map((r) => Object.fromEntries($$('[data-p]', r).map((el) => [el.dataset.p, el.value.trim()])));
    if ($('#panel', body)) data.panel = $$('.panel-row', body).map((r) => Object.fromEntries($$('[data-p]', r).map((el) => [el.dataset.p, el.value])));
  };

  const draw = () => {
    render($('#stepper', root), html`${STEPS.map((s, i) => html`${i ? raw('<span class="line"></span>') : ''}<span class="s ${i === step ? 'on' : i < step ? 'done' : ''}"><i>${i < step ? '✓' : i + 1}</i>${s}</span>`)}`);
    $('#prev', root).style.visibility = step ? 'visible' : 'hidden';
    render($('#next', root), step === STEPS.length - 1 ? html`${icon('check', 16)} ${editId ? 'Save changes' : 'Save as Draft'}` : html`Next ${icon('arrow', 16)}`);
    if (step === 0) {
      render(body, html`<div style="display:grid;gap:14px">
        <div class="field"><label>Capstone title *</label><input class="input" name="title" data-k="title" value="${data.title}" placeholder="Name: A Descriptive Subtitle of the System"><div class="err" data-for="title"></div></div>
        <div class="field"><label>Abstract *</label><textarea class="input" name="abstract" data-k="abstract" rows="6">${data.abstract}</textarea><div class="hint"><span id="abs-n">${data.abstract.length}</span> characters · minimum 50</div><div class="err" data-for="abstract"></div></div>
        <div class="field"><label>Keywords *</label><input class="input" name="keywords" data-k="keywords" value="${data.keywords}" placeholder="comma, separated, keywords"><div class="err" data-for="keywords"></div></div>
        <div class="grid-3">
          <div class="field"><label>Academic year *</label><input class="input" name="academic_year" data-k="academic_year" value="${data.academic_year}" placeholder="2025-2026"><div class="err" data-for="academic_year"></div></div>
          <div class="field"><label>Semester *</label><select class="input" name="semester" data-k="semester">${['1st', '2nd', 'Summer'].map((s) => html`<option ${data.semester === s ? raw('selected') : ''}>${s}</option>`)}</select><div class="err" data-for="semester"></div></div>
          <div class="field"><label>Category *</label><select class="input" name="category_id" data-k="category_id"><option value="">Select…</option>${meta.categories.map((c) => html`<option value="${c.category_id}" ${String(data.category_id) === String(c.category_id) ? raw('selected') : ''}>${c.category_name}</option>`)}</select><div class="err" data-for="category_id"></div></div>
        </div>
        <div class="field ${simTop >= 70 ? '' : 'hidden'}" id="note-box"><label>Reason to keep this title despite the similarity (BR-08) *</label><textarea class="input" name="similarity_note" data-k="similarity_note" rows="2" placeholder="e.g. Different study site and target users; approved by the panel.">${data.similarity_note}</textarea><div class="err" data-for="similarity_note"></div></div>
      </div>`);
      const t = $('[data-k=title]', body);
      t.addEventListener('input', () => { data.title = t.value; checkSim(); });
      const a = $('[data-k=abstract]', body);
      a.addEventListener('input', () => { $('#abs-n', body).textContent = a.value.length; });
      t.focus();
      checkSim();
    }
    if (step === 1) {
      render(body, html`<div style="display:grid;gap:18px">
        <div><h3>${icon('grad', 18)} Proponents <small>at least one (BR-03)</small></h3><div id="props" style="display:grid;gap:8px">${data.proponents.map(propRow)}</div>
          <div class="err" data-for="proponents"></div><button class="btn ghost sm" id="add-prop" style="margin-top:8px">${icon('plus', 14)} Add proponent</button></div>
        <div class="grid-2"><div class="field"><label>Capstone adviser *</label><select class="input" name="adviser_id" data-k="adviser_id">${facOpts(data.adviser_id)}</select><div class="err" data-for="adviser_id"></div></div>
          <div class="field"><label>Date defended</label><input class="input" type="date" name="date_defended" data-k="date_defended" value="${data.date_defended}"><div class="hint">Required before the record can be published.</div></div></div>
        <div><h3>${icon('users', 18)} Defense panel <small>one Chair + evaluators; adviser excluded (BR-04, BR-05)</small></h3><div id="panel" style="display:grid;gap:8px">${data.panel.map(panelRow)}</div>
          <div class="err" data-for="panel"></div><button class="btn ghost sm" id="add-pan" style="margin-top:8px">${icon('plus', 14)} Add panel member</button></div>
      </div>`);
      $('#add-prop', body).addEventListener('click', () => { collect(); data.proponents.push({ full_name: '', student_id_number: '', degree_program: 'BSIT', specialization: '' }); draw(); });
      $('#add-pan', body).addEventListener('click', () => { collect(); data.panel.push({ faculty_id: '', panel_role: 'Panel Member / Evaluator' }); draw(); });
      $$('[data-rm]', body).forEach((b) => b.addEventListener('click', () => { collect(); data[b.dataset.rm].splice(Number(b.dataset.i), 1); draw(); }));
    }
    if (step === 2) {
      render(body, html`<h3>${icon('file', 18)} Manuscript <small>optional now — you can upload later (UC-08)</small></h3>${dropzone('wdz')}
        ${editId && data.has_manuscript ? html`<p class="muted" style="font-size:13px">A manuscript is already on file. Uploading a new PDF replaces it.</p>` : ''}`);
      wireDrop($('#wdz', body), (f) => { file = f; });
      if (file) { const chip = $('[data-file]', body); chip.classList.remove('hidden'); chip.textContent = file.name; }
    }
    if (step === 3) {
      const cat = meta.categories.find((c) => String(c.category_id) === String(data.category_id));
      const fac = (fid) => (meta.faculty.find((f) => String(f.faculty_id) === String(fid)) || {}).full_name || '—';
      render(body, html`<h3>${icon('check', 18)} Review before saving</h3><div class="review-list">
        <div><small>Title</small><b>${data.title}</b></div>
        <div><small>Year / Semester</small><span>${data.academic_year} · ${data.semester}</span></div>
        <div><small>Category</small><span>${cat ? cat.category_name : '—'}</span></div>
        <div><small>Keywords</small><span>${data.keywords}</span></div>
        <div><small>Proponents</small><span>${data.proponents.filter((p) => p.full_name).map((p) => `${p.full_name} (${p.student_id_number}, ${p.degree_program})`).join('; ') || '—'}</span></div>
        <div><small>Adviser</small><span>${fac(data.adviser_id)}</span></div>
        <div><small>Panel</small><span>${data.panel.filter((p) => p.faculty_id).map((p) => `${fac(p.faculty_id)}${p.panel_role === 'Panel Chair' ? ' (Chair)' : ''}`).join('; ') || '—'}</span></div>
        <div><small>Date defended</small><span>${data.date_defended || 'Not yet'}</span></div>
        <div><small>Manuscript</small><span>${file ? file.name : editId && data.has_manuscript ? 'On file' : 'None yet'}</span></div>
        <div><small>Top similarity</small><span>${simTop}%${simTop >= 70 ? ' — reason provided' : ''}</span></div>
      </div><div class="err" id="save-err" style="margin-top:10px"></div>`);
    }
  };
  const propRow = (p, i) => html`<div class="prop-row">
    <input class="input" data-p="full_name" name="proponents.${i}" placeholder="Full name" value="${p.full_name}">
    <input class="input" data-p="student_id_number" placeholder="2022-01234" value="${p.student_id_number}">
    <select class="input" data-p="degree_program">${['BSIT', 'BSCE'].map((d) => html`<option ${p.degree_program === d ? raw('selected') : ''}>${d}</option>`)}</select>
    <input class="input" data-p="specialization" placeholder="Specialization" value="${p.specialization}">
    <button class="btn ghost sm" data-rm="proponents" data-i="${i}" title="Remove" ${data.proponents.length < 2 ? raw('disabled') : ''}>${icon('x', 14)}</button>
    <div class="err" data-for="proponents.${i}" style="grid-column:1/-1"></div></div>`;
  const panelRow = (p, i) => html`<div class="panel-row">
    <select class="input" data-p="faculty_id">${facOpts(p.faculty_id)}</select>
    <select class="input" data-p="panel_role">${['Panel Chair', 'Panel Member / Evaluator'].map((r) => html`<option ${p.panel_role === r ? raw('selected') : ''}>${r}</option>`)}</select>
    <button class="btn ghost sm" data-rm="panel" data-i="${i}" title="Remove">${icon('x', 14)}</button></div>`;

  const STEP_FIELDS = [['title', 'abstract', 'keywords', 'academic_year', 'semester', 'category_id', 'similarity_note'], ['proponents', 'adviser_id', 'panel'], [], []];
  const save = async () => {
    const payload = { ...data, proponents: data.proponents.filter((p) => p.full_name || p.student_id_number), panel: data.panel.filter((p) => p.faculty_id) };
    const btn = $('#next', root); btn.disabled = true;
    try {
      const res = editId ? await api(`/api/capstones/${editId}`, { method: 'PUT', body: payload }) : await api('/api/capstones', { method: 'POST', body: payload });
      const cid = res.capstone_id;
      if (file) { try { await uploadPdf(cid, file); } catch (e) { toast(`Record saved, but the upload failed: ${e.message}`, 'err'); } }
      confetti();
      toast(editId ? 'Changes saved and logged.' : 'Capstone saved as Draft. Publish it from Records when complete.', 'ok');
      refreshMeta();
      go('/records?status=' + (editId ? 'all' : 'Draft'));
    } catch (e) {
      sound.play('err');
      const firstBad = Object.keys(e.fields || {})[0];
      const target = firstBad ? STEP_FIELDS.findIndex((fs) => fs.includes(firstBad.split('.')[0])) : -1;
      if (target >= 0 && target !== step) { step = target; draw(); if (firstBad === 'similarity_note') $('#note-box', root).classList.remove('hidden'); }
      fieldErrors(body, e.fields);
      const se = $('#save-err', body);
      if (se) se.textContent = e.message;
      toast(e.message, 'err');
    } finally { btn.disabled = false; }
  };
  $('#next', root).addEventListener('click', () => {
    collect();
    if (step === 0) {
      const errs = {};
      if (data.title.trim().length < 10) errs.title = 'Enter the full capstone title (at least 10 characters).';
      if (data.abstract.trim().length < 50) errs.abstract = 'The abstract must be at least 50 characters.';
      if (!data.keywords.trim()) errs.keywords = 'Add at least one keyword.';
      if (!/^\d{4}-\d{4}$/.test(data.academic_year) || Number(data.academic_year.slice(5)) !== Number(data.academic_year.slice(0, 4)) + 1) errs.academic_year = 'Use YYYY-YYYY with consecutive years (BR-06).';
      if (!data.category_id) errs.category_id = 'Choose a specialization category.';
      if (simTop >= 70 && data.similarity_note.trim().length < 10) errs.similarity_note = 'Explain why this title should still be saved (BR-08).';
      if (Object.keys(errs).length) { fieldErrors(body, errs); sound.play('err'); return; }
    }
    if (step === 1) {
      const errs = {};
      if (!data.adviser_id) errs.adviser_id = 'Choose the capstone adviser.';
      if (!data.proponents.some((p) => p.full_name)) errs.proponents = 'Add at least one proponent (BR-03).';
      data.proponents.forEach((p, i) => { if ((p.full_name || p.student_id_number) && !/^\d{4}-\d{4,5}$/.test(p.student_id_number)) errs[`proponents.${i}`] = 'Student number must look like 2022-01234.'; });
      if (data.panel.some((p) => p.faculty_id && String(p.faculty_id) === String(data.adviser_id))) errs.panel = 'The adviser cannot sit on their own group\'s panel (BR-05).';
      if (data.panel.filter((p) => p.faculty_id && p.panel_role === 'Panel Chair').length > 1) errs.panel = 'Only one Panel Chair is allowed (BR-04).';
      if (Object.keys(errs).length) { fieldErrors(body, errs); sound.play('err'); return; }
    }
    if (step === STEPS.length - 1) return save();
    step++; sound.play('tap'); draw();
  });
  $('#prev', root).addEventListener('click', () => { collect(); step = Math.max(0, step - 1); sound.play('back'); draw(); });
  draw();
  if (editId) checkSim();
}
