/* Roles, permissions and audit log (prototype screens2.js admin section). */
import { buildPerms, LISTS, MENUS, ROLE_META, ROLES } from '../data/mock';
import type { Perms, Right } from '../data/types';
import { call } from './http';
import { notify } from './store';

export interface AdminRole { id: string; name: string; code: string; desc: string; status: string }

/** Live permission matrix (prototype `S.perms`). */
export let PERMS: Perms = buildPerms();
export const AR: AdminRole[] = ROLES.map(r => ({ id: r.id, name: r.label, code: ROLE_META[r.id].code, desc: r.desc, status: 'Active' }));

export const permCount = (id: string) => Object.keys(PERMS[id] || {}).length;
export const featCount = () => MENUS.reduce((s, m) => s + m.r.length, 0);

/** Audit rows as objects, shared by the audit list screen and the admin home. */
export function auditPush(user: string, act: string, ent: string) {
  const rows = LISTS.audit.rows;
  rows.unshift([new Date('2026-12-10T10:30').toISOString().slice(0, 10) + ' 10:' + String(30 + rows.length).slice(-2), user, act, ent]);
  listAuditHook?.({ time: rows[0][0], user, act, ent });
  notify();
}
let listAuditHook: ((r: Record<string, string | number>) => void) | null = null;
export const setAuditHook = (f: typeof listAuditHook) => { listAuditHook = f; };

export const savePerms = (role: string, next: Record<string, Right[]>) =>
  call(900, () => { PERMS = { ...PERMS, [role]: JSON.parse(JSON.stringify(next)) }; notify(); });

export const saveRole = (data: { id?: string; name: string; code?: string; desc: string; status?: string }) =>
  call(700, () => {
    if (data.id) {
      const r = AR.find(x => x.id === data.id)!;
      r.name = data.name; r.desc = data.desc; if (data.status) r.status = data.status;
      notify(); return r;
    }
    const r = { id: 'r' + Date.now(), name: data.name, code: data.code!, desc: data.desc, status: 'Active' };
    AR.push(r); PERMS = { ...PERMS, [r.id]: {} }; notify(); return r;
  });
