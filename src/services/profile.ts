/* Per-role profile record (prototype screens2.js `prof()`). */
import { INSURERS, ROLES, USERS } from '../data/mock';
import type { RoleId } from '../data/types';
import { call } from './http';
import { notify } from './store';

export interface Underwriter { uwid: number; name: string; code: string; active: number; map: number }
export interface Profile { agentId: number; name: string; irda: string; mobile: string; email: string; disp: string | null; notif: string; uw: Underwriter[] }
const PROF: Record<string, Profile> = {};

export function prof(role: RoleId): Profile {
  if (!PROF[role]) {
    const u = USERS[role], r = ROLES.find(x => x.id === role)!;
    PROF[role] = { agentId: 14539, name: u.name, irda: u.code, mobile: r.mobile, email: u.name.split(' ')[0].toLowerCase() + '@example.org', disp: null, notif: '3', uw: [{ uwid: 12, name: 'Horizon General Insurance Ltd.', code: u.code, active: 1, map: 5444 }] };
  }
  return PROF[role];
}
export const updateField = (role: RoleId, k: 'irda' | 'email' | 'mobile', val: string) => call(800, () => { prof(role)[k] = val; notify(); });
export const updateNotif = (role: RoleId, val: string) => call(700, () => { prof(role).notif = val; notify(); });
export const updateUw = (role: RoleId, map: number, d: { uwid: number; code: string; active: number }) =>
  call(800, () => { const u = prof(role).uw.find(x => x.map === map)!; u.uwid = d.uwid; u.name = INSURERS.find(x => x[0] === d.uwid)![1]; u.code = d.code; u.active = d.active; notify(); });
