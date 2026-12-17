// UC-02 Manage Users and Roles + UC-13 View Audit Logs.
import { $, $$, api, avatar, confirmBox, fieldErrors, html, icon, modal, raw, render, sound, toast } from '../core.js';
import { state } from '../state.js';
import { head, wireHead } from './search.js';

const ROLES = ['Admin', 'Coordinator', 'Faculty', 'Student'];
const ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'STATUS_CHANGE', 'UPLOAD', 'EXPORT', 'LOGIN'];

export function mount(root, { app, query }) {
  let tab = query.tab || 'users';
  render(root, html`<section class="window">
    ${head(app, 'Accounts, roles, backups, and the read-only audit trail.', html`<div class="tabs" id="atabs">
      <button data-t="users">${icon('users', 14)} Users</button><button data-t="audit">${icon('history', 14)} Audit log</button></div>`)}
    <div id="abody"></div></section>`);
  wireHead(root);
  const show = () => {
    $$('#atabs button', root).forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    history.replaceState(null, '', `#/admin?tab=${tab}`);
    (tab === 'users' ? users : audit)($('#abody', root));
  };
  $$('#atabs button', root).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; sound.play('tap'); show(); }));
  show();
}

async function users(box) {
  render(box, html`<div style="display:grid;gap:14px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
    <p class="muted" style="margin:0;font-size:13px">${icon('info', 13)} Only the System Administrator can create accounts and assign roles (BR-01).</p>
    <button class="btn" id="add-user">${icon('plus', 16)} New account</button></div><div class="table-wrap" id="ut"><div class="skeleton"></div></div></div>`);
  const load = async () => {
    try {
      const { users: list } = await api('/api/users');
      render($('#ut', box), html`<table class="t"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Created</th><th style="text-align:right">Actions</th></tr></thead><tbody>
        ${list.map((u) => html`<tr><td><div style="display:flex;gap:10px;align-items:center">${avatar(u.full_name)}<div><b style="color:var(--ink)">${u.full_name}</b><br><small class="muted">${u.email}</small></div></div></td>
          <td><select class="chip-select" data-role="${u.user_id}" ${u.user_id === state.user.user_id ? raw('disabled') : ''}>${ROLES.map((r) => html`<option ${u.role === r ? raw('selected') : ''}>${r}</option>`)}</select></td>
          <td><span class="chip ${u.status === 'Active' ? 'green' : 'rose'}">${u.status}</span></td>
          <td class="muted" style="font-size:12px">${u.created_at.slice(0, 10)}</td>
          <td><div class="row-actions">
            <button class="btn ghost sm" data-pw="${u.user_id}" title="Reset password">${icon('key', 14)}</button>
            ${u.user_id === state.user.user_id ? '' : html`<button class="btn ghost sm" data-st="${u.user_id}" data-cur="${u.status}">${u.status === 'Active' ? 'Deactivate' : 'Activate'}</button>`}
          </div></td></tr>`)}</tbody></table>`);
      $$('[data-role]', box).forEach((s) => s.addEventListener('change', async () => {
        try { await api(`/api/users/${s.dataset.role}`, { method: 'PUT', body: { role: s.value } }); toast('Role updated and logged.', 'ok'); } catch (e) { toast(e.message, 'err'); load(); }
      }));
      $$('[data-st]', box).forEach((b) => b.addEventListener('click', async () => {
        const next = b.dataset.cur === 'Active' ? 'Inactive' : 'Active';
        if (next === 'Inactive' && !(await confirmBox('Deactivate this account?', 'The user is signed out immediately and cannot log in until reactivated.', { ok: 'Deactivate', danger: true }))) return;
        try { await api(`/api/users/${b.dataset.st}`, { method: 'PUT', body: { status: next } }); toast(`Account ${next === 'Active' ? 'activated' : 'deactivated'}.`, 'ok'); load(); } catch (e) { toast(e.message, 'err'); }
      }));
      $$('[data-pw]', box).forEach((b) => b.addEventListener('click', () => {
        const m = modal(html`<div class="modal-head"><h2>Reset password</h2><p>Set a temporary password and share it with the user privately.</p></div>
          <div class="modal-body"><div class="field"><label>New password</label><input class="input" type="password" name="password" autocomplete="new-password"><div class="hint">At least 8 characters with letters and numbers.</div><div class="err" data-for="password"></div></div></div>
          <div class="modal-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="pw-save">Reset</button></div>`, { size: 'sm' });
        $('#pw-save', m.el).addEventListener('click', async () => {
          try { await api(`/api/users/${b.dataset.pw}`, { method: 'PUT', body: { password: $('[name=password]', m.el).value } }); m.close(); toast('Password reset and logged.', 'ok'); }
          catch (e) { fieldErrors(m.el, e.fields); toast(e.message, 'err'); }
        });
      }));
    } catch (e) { toast(e.message, 'err'); }
  };
  $('#add-user', box).addEventListener('click', () => {
    const m = modal(html`<div class="modal-head"><h2>New account</h2><p>Faculty accounts are linked to a faculty profile automatically.</p></div>
      <form class="modal-body" id="uf" autocomplete="off">
        <div class="field"><label>Full name *</label><input class="input" name="full_name"><div class="err" data-for="full_name"></div></div>
        <div class="field"><label>Email *</label><input class="input" name="email" type="email"><div class="err" data-for="email"></div></div>
        <div class="grid-2"><div class="field"><label>Role *</label><select class="input" name="role">${ROLES.map((r) => html`<option ${r === 'Student' ? raw('selected') : ''}>${r}</option>`)}</select><div class="err" data-for="role"></div></div>
          <div class="field"><label>Temporary password *</label><input class="input" name="password" type="password" autocomplete="new-password"><div class="err" data-for="password"></div></div></div>
      </form><div class="modal-foot"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="uf-save">Create account</button></div>`, { size: 'sm' });
    $('#uf-save', m.el).addEventListener('click', async () => {
      try { await api('/api/users', { method: 'POST', body: Object.fromEntries(new FormData($('#uf', m.el))) }); m.close(); toast('Account created and logged.', 'ok'); load(); }
      catch (e) { fieldErrors(m.el, e.fields); toast(e.message, 'err'); }
    });
  });
  load();
}

async function audit(box) {
  render(box, html`<div style="display:grid;gap:14px">
    <div class="filters">${icon('filter', 16)}
      <select class="chip-select" name="action"><option value="">All actions</option>${ACTIONS.map((a) => html`<option>${a}</option>`)}</select>
      <select class="chip-select" name="user"><option value="">All users</option></select>
      <label class="chip">From <input type="date" name="from" class="input" style="padding:3px 6px;border-radius:8px;width:auto"></label>
      <label class="chip">To <input type="date" name="to" class="input" style="padding:3px 6px;border-radius:8px;width:auto"></label>
      <span class="chip green">${icon('lock', 11)} Read-only (BR-13)</span>
      <span style="flex:1"></span><button class="btn ghost sm" id="bk">${icon('database', 14)} Back up database now</button></div>
    <div class="table-wrap" id="at" style="max-height:62vh"><div class="skeleton"></div></div></div>`);
  try {
    const { users: list } = await api('/api/users');
    $('[name=user]', box).insertAdjacentHTML('beforeend', html`${list.map((u) => html`<option value="${u.user_id}">${u.full_name}</option>`)}`.s);
  } catch { /* ignore */ }
  const inputs = $$('[name]', box);
  const load = async () => {
    const p = new URLSearchParams();
    inputs.forEach((i) => { if (i.value) p.set(i.name, i.value); if (i.classList.contains('chip-select')) i.classList.toggle('on', !!i.value); });
    try {
      const { logs } = await api('/api/audit?' + p);
      const color = { DELETE: 'rose', EXPORT: 'sky', STATUS_CHANGE: 'amber', LOGIN: '', UPDATE: '', UPLOAD: 'sky', CREATE: 'green' };
      render($('#at', box), logs.length ? html`<table class="t"><thead><tr><th>#</th><th>Time</th><th>User</th><th>Action</th><th>Record</th><th>Details</th><th>IP</th></tr></thead><tbody>
        ${logs.map((l) => html`<tr><td class="mono muted">${l.log_id}</td><td class="mono" style="font-size:12px;white-space:nowrap">${l.timestamp}</td>
          <td>${l.full_name || 'System'}<br><small class="muted">${l.role || ''}</small></td><td><span class="chip ${color[l.action_type]}">${l.action_type}</span></td>
          <td class="mono" style="font-size:12px">${l.record_affected}</td><td style="font-size:12.5px;max-width:420px">${l.details || ''}</td><td class="mono muted" style="font-size:12px">${l.ip_address || ''}</td></tr>`)}</tbody></table>`
        : html`<div class="empty"><div class="big">🧾</div><h3>No entries match</h3></div>`);
    } catch (e) { toast(e.message, 'err'); }
  };
  inputs.forEach((i) => i.addEventListener('change', load));
  $('#bk', box).addEventListener('click', async () => {
    try { const r = await api('/api/backup', { method: 'POST' }); toast(`Backup saved: ${r.file}`, 'ok'); load(); } catch (e) { toast(e.message, 'err'); }
  });
  load();
}
