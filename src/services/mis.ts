/*
 * Retail Agent MIS enhancements (spec 6.1 to 6.4). Every metric is computed from the same role-scoped
 * records the drill-down shows, so an aggregate and its records always agree.
 */
import { POLICIES } from '../data/mock';
import type { Policy } from '../data/types';
import { config } from '../config/env';
import { call } from './http';
import { claimsFor, policiesFor, policyStatus, membersFor } from './scope';
import { misRecs, type MisRec } from './claims';
import { lst } from './lists';

/** Claims not yet decided. Uses the claim status values directly. */
export const PENDING_STATUSES = ['Claim Received', 'Under Process', 'Query Raised', 'Deficiency'];
const RENEWAL_DUE = 'Renewal due';

export function agentOverview(role: string) {
  const pols = policiesFor(role);
  const active = pols.filter(p => policyStatus(p) === 'Active');
  const pending = claimsFor(role).filter(c => PENDING_STATUSES.includes(c.stateDesc));
  const due = lst('customers').rows.filter(r => r.status === RENEWAL_DUE);
  const byIns = new Map<string, { insurer: string; policies: number; net: number }>();
  pols.forEach(p => { const x = byIns.get(p.insurer) ?? { insurer: p.insurer, policies: 0, net: 0 }; x.policies++; x.net += p.net; byIns.set(p.insurer, x); });
  return { active: active.length, pending: pending.length, due: due.length, insurers: [...byIns.values()].sort((a, b) => b.net - a.net), members: membersFor(role).length };
}
export const loadAgentOverview = (role: string) => call(600, () => ({ ...agentOverview(role), at: new Date() }));

/* ---- report catalogue (6.2): only reports the data supports ---- */
export type ReportId = 'pol-status' | 'renewals' | 'prem-insurer' | 'members' | 'claims-status' | 'claims-settled' | 'claims-rejected' | 'claims-pending';
export const CATALOGUE: { cat: string; reports: { id: ReportId; l: string; d: string }[] }[] = [
  { cat: 'Policy reports', reports: [
    { id: 'pol-status', l: 'Active and expired policies', d: 'Policies in your portfolio with their current status and period.' },
    { id: 'renewals', l: 'Upcoming renewals', d: 'Customers whose policy is marked renewal due.' },
  ] },
  { cat: 'Premium reports', reports: [{ id: 'prem-insurer', l: 'Insurer-wise premium', d: 'Net premium by insurer, with the policy-level breakdown.' }] },
  { cat: 'Member reports', reports: [{ id: 'members', l: 'Members and dependants', d: 'Insured members by policy and relationship.' }] },
  { cat: 'Claims reports', reports: [
    { id: 'claims-status', l: 'Claim status', d: 'All claims in the selected period with their status.' },
    { id: 'claims-settled', l: 'Settlement', d: 'Settled claims and amounts.' },
    { id: 'claims-rejected', l: 'Rejection', d: 'Rejected claims.' },
    { id: 'claims-pending', l: 'Pending claims', d: 'Claims received, under process, with a query or awaiting documents.' },
  ] },
];
export const CLAIM_REPORT_STATUSES: Partial<Record<ReportId, string[]>> = {
  'claims-status': [], 'claims-settled': ['Settled'], 'claims-rejected': ['Rejected'], 'claims-pending': PENDING_STATUSES,
};

/* ---- claims report filtering, shared by the report screen and drill-downs ---- */
export interface MisFilter { from: string; to: string; ty: string; st: string[]; id: string; mob: string; em: string; ins?: string; ptype?: string; pst?: string; preset?: string }
const polByNo = (no: string): Policy | undefined => POLICIES.find(p => p.no === no);
export function runClaimsReport(role: string, v: MisFilter): MisRec[] {
  return misRecs(role).filter(r => {
    const p = polByNo(r.policyno);
    return r.intimation_DATE >= v.from && r.intimation_DATE <= v.to && (!v.ty || r.claim_TYPE === (v.ty === '1' ? 'CASHLESS' : 'REIMBURSEMENT'))
      && (!v.st.length || v.st.includes(r.status)) && (!v.id || r.ccn_NO.endsWith(v.id))
      && (!v.ins || r.insurer === v.ins) && (!v.ptype || p?.ptype === v.ptype) && (!v.pst || (p && policyStatus(p)) === v.pst);
  });
}
/** Earliest intimation date in the role's claims, so an "all dates" drill-down covers every record. */
export const earliestClaim = (role: string) => claimsFor(role).reduce((m, c) => (c.createdDate < m ? c.createdDate : m), config.today.toISOString().slice(0, 10));

/* ---- date presets (6.3), relative to the app's "today" ---- */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const PRESETS: [string, string][] = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['last', 'Last month'], ['custom', 'Custom']];
export function presetRange(k: string, today = config.today): { from: string; to: string } | null {
  const t = new Date(today);
  if (k === 'today') return { from: iso(t), to: iso(t) };
  if (k === 'week') { const s = new Date(t); s.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return { from: iso(s), to: iso(t) }; } // week starts Monday
  if (k === 'month') return { from: iso(new Date(t.getFullYear(), t.getMonth(), 1)), to: iso(t) };
  if (k === 'last') return { from: iso(new Date(t.getFullYear(), t.getMonth() - 1, 1)), to: iso(new Date(t.getFullYear(), t.getMonth(), 0)) };
  return null;
}

/*
 * Saved filter combinations (6.3). There is no server-side store yet, so they are kept in this browser,
 * per user code, and hold only filter dimensions: never claim IDs, mobile numbers, emails or report data.
 */
export type SavedFilter = { name: string } & Pick<MisFilter, 'from' | 'to' | 'ty' | 'st' | 'ins' | 'ptype' | 'pst' | 'preset'>;
const key = (code: string) => `gh-mis-filters:${code}`;
export function loadSavedFilters(code: string): SavedFilter[] {
  try { const x = JSON.parse(localStorage.getItem(key(code)) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; }
}
export function storeSavedFilters(code: string, list: SavedFilter[]) { localStorage.setItem(key(code), JSON.stringify(list)); }
export const toSaved = (name: string, v: MisFilter): SavedFilter =>
  ({ name, from: v.from, to: v.to, ty: v.ty, st: [...v.st], ins: v.ins ?? '', ptype: v.ptype ?? '', pst: v.pst ?? '', preset: v.preset ?? 'custom' });

export const policyRows = (role: string) => policiesFor(role).map(p => ({ ...p, status: policyStatus(p) ?? 'Not available' }));
export const memberRows = (role: string) => membersFor(role);
