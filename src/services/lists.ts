/* Generic list modules (prototype screens2.js `LST`, `listScreen`, `lstSave` etc.). */
import { LISTS } from '../data/mock';
import type { ListRow } from '../data/types';
import { call } from './http';
import { notify } from './store';
import { setAuditHook } from './admin';

export const NUMK = ['amt', 'req', 'rec', 'prem', 'si'];
export const DATEK = ['date', 'doj', 'eff', 'due', 'renew', 'paid'];
export const LIST_IDS = ['preauth', 'settlements', 'approvals', 'employees', 'endorsements', 'renewals', 'clients', 'customers', 'audit'];

interface ListState { rows: ListRow[]; q: string; st: string }
const LST: Record<string, ListState> = {};

/** Lazily build the row objects for a list (prototype `lstInit`). */
export function lst(id: string): ListState {
  if (!LST[id]) {
    const L = LISTS[id];
    LST[id] = { rows: L.rows.map(r => Object.fromEntries(L.cols.map((c, i) => [c[0], r[i]]))), q: '', st: '' };
  }
  return LST[id];
}
setAuditHook(r => { if (LST.audit) LST.audit.rows.unshift(r); });

export const keyOf = (id: string) => LISTS[id].cols[0][0];
export const findRow = (id: string, key: string) => lst(id).rows.find(x => String(x[keyOf(id)]) === key);
export const isPending = (r: ListRow) => ['Under Process', 'Claim Received', 'Query Raised', 'Pending'].includes(String(r.status));

export const setStatus = (id: string, key: string, status: string, ms = 600) =>
  call(ms, () => { const r = findRow(id, key); if (r) r.status = status; notify(); return r; });

export const removeRow = (id: string, key: string) =>
  call(0, () => { const s = lst(id); s.rows = s.rows.filter(x => String(x[keyOf(id)]) !== key); notify(); });

export const saveRow = (id: string, key: string | null, data: ListRow) =>
  call(700, () => {
    if (key) { Object.assign(findRow(id, key)!, data); notify(); return key; }
    const L = LISTS[id], n: ListRow = {}, k = keyOf(id);
    L.cols.forEach(c => { n[c[0]] = data[c[0]] ?? ''; });
    if (k === 'id') n.id = (({ preauth: 'PA-', endorsements: 'END-2026-', employees: 'MSP-' } as Record<string, string>)[id] || 'REQ-') + (8900 + lst(id).rows.length);
    n.status = id === 'employees' ? 'Pending' : 'Claim Received';
    DATEK.forEach(d => { if (n[d] !== undefined) n[d] = '2026-12-10'; });
    lst(id).rows.unshift(n); notify();
    return String(n[k]);
  });

export const setFilter = (id: string, patch: Partial<Pick<ListState, 'q' | 'st'>>) => { Object.assign(lst(id), patch); notify(); };
