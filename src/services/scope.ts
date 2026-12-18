/* Role scoping, ported from prototype/screens1.js. Prototype only: the backend enforces real access. */
import { CLAIMS, MEMBERS, POLICIES } from '../data/mock';
import type { Claim, ClaimStatus, Member, Policy } from '../data/types';
import { config } from '../config/env';

const POLICY_IDS: Partial<Record<string, number[]>> = { insured: [401, 402], emp: [397, 398], agent: [402, 403], broker: [397, 398, 403] };

export function policiesFor(role: string): Policy[] {
  const ids = POLICY_IDS[role];
  return ids ? POLICIES.filter(p => ids.includes(p.id)) : POLICIES;
}

export function claimsFor(role: string): Claim[] {
  if (role === 'provider') return CLAIMS.filter(c => c.hospitalName.startsWith('Lakeview'));
  const ids = policiesFor(role).map(p => p.id);
  let r = CLAIMS.filter(c => ids.includes(c.pid));
  if (role === 'emp') r = r.filter(c => c.selfName === 'KARTHIK MENON');
  if (role === 'insured') r = r.filter(c => c.selfName === 'ANANYA RAO');
  return r;
}

export function membersFor(role: string): Member[] {
  const ids = policiesFor(role).map(p => String(p.id));
  let r = MEMBERS.filter(m => ids.includes(m.currentPolicyId));
  if (role === 'emp') r = r.filter(m => m.familyId === '4410021');
  if (role === 'insured') r = r.filter(m => m.familyId === '5520101');
  return r;
}

export const pol = (id: number | string) => POLICIES.find(p => String(p.id) === String(id));
export const polLabel = (p: Policy) => `${p.name} (${p.no})`;
export const statCat = (s: ClaimStatus) =>
  ['Settled', 'Approved', 'Payment Initiated'].includes(s) ? 0 : ['Under Process', 'Claim Received'].includes(s) ? 1 : ['Query Raised', 'Deficiency'].includes(s) ? 2 : 3;
export const isMember = (role: string) => role === 'insured' || role === 'emp';

/**
 * Policy status for filters (spec 4.1 and 8.x). Active / Expired come from the policy's own flags;
 * Upcoming is a policy whose start date is after today. Null when the flags give no status.
 */
export type PolicyStatus = 'Active' | 'Expired' | 'Upcoming';
export function policyStatus(p: Policy, today = config.today): PolicyStatus | null {
  if (p.from && new Date(p.from + 'T00:00:00') > today) return 'Upcoming';
  if (p.expired === 1) return 'Expired';
  if (p.active === 1) return 'Active';
  return null;
}
