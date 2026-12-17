// App-wide state and navigation.
import { api } from './core.js';

export const state = { user: null, meta: null, guest: false };

export const APPS = [
  { id: 'search', name: 'Search', icon: 'search', roles: null, desc: 'Find past capstones' },
  { id: 'check', name: 'Title Check', icon: 'scan', roles: ['Student', 'Faculty', 'Coordinator', 'Admin'], desc: 'Duplicate detector' },
  { id: 'records', name: 'Records', icon: 'archive', roles: ['Coordinator', 'Admin'], desc: 'Register & manage' },
  { id: 'faculty', name: 'Faculty', icon: 'users', roles: ['Faculty', 'Coordinator', 'Admin'], desc: 'Advising & panel history' },
  { id: 'analytics', name: 'Analytics', icon: 'chart', roles: ['Coordinator', 'Admin'], desc: 'Dashboard & exports' },
  { id: 'admin', name: 'Admin', icon: 'shield', roles: ['Admin'], desc: 'Users & audit logs' },
];

export const can = (app) => !app.roles || (state.user && app.roles.includes(state.user.role));
export const isEditor = () => state.user && ['Coordinator', 'Admin'].includes(state.user.role);

export function go(path) {
  if (location.hash !== '#' + path) location.hash = path;
  else window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function route() {
  const h = location.hash.replace(/^#/, '') || '/home';
  const [path, qs] = h.split('?');
  return { parts: path.split('/').filter(Boolean), query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

export async function refreshMeta() {
  state.meta = await api('/api/meta');
  return state.meta;
}
