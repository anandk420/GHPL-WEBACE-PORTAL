/* Retail Agent policy enhancements (spec 8.1 to 8.3). */
import type { Member, Policy } from '../data/types';
import { daysTo } from '../lib/format';
import { membersFor } from './scope';

/**
 * Expiry windows. The spec leaves cumulative versus exclusive to the business, so these are EXCLUSIVE
 * (each policy is counted once) and every label states its exact day range. Change here once confirmed.
 */
export const EXPIRY_BUCKETS: { k: string; l: string; min: number; max: number }[] = [
  { k: 'd7', l: '0 to 7 days', min: 0, max: 7 },
  { k: 'd15', l: '8 to 15 days', min: 8, max: 15 },
  { k: 'd30', l: '16 to 30 days', min: 16, max: 30 },
  { k: 'd60', l: '31 to 60 days', min: 31, max: 60 },
];
/** Expired: the policy's expired flag is set, or its end date is before today. Kept apart from upcoming renewals. */
export const isExpired = (p: Policy) => p.expired === 1 || daysTo(p.to) < 0;
export function inBucket(p: Policy, k: string) {
  if (k === 'expired') return isExpired(p);
  const b = EXPIRY_BUCKETS.find(x => x.k === k);
  if (!b || isExpired(p)) return false;
  const d = daysTo(p.to);
  return d >= b.min && d <= b.max;
}
export const bucketLabel = (k: string) => (k === 'expired' ? 'Already expired' : `Expiring in ${EXPIRY_BUCKETS.find(x => x.k === k)?.l}`);

/** Member summary for one policy, from the role-scoped member records. SELF is the primary insured, as the backend returns it. */
export function memberSummary(role: string, p: Policy) {
  const mem: Member[] = membersFor(role).filter(m => m.currentPolicyId === String(p.id));
  const rel = new Map<string, number>();
  mem.forEach(m => rel.set(m.relationship, (rel.get(m.relationship) ?? 0) + 1));
  const primary = mem.filter(m => m.relationship === 'SELF').length;
  return { mem, total: mem.length, primary, dependants: mem.length - primary, rel: [...rel.entries()] };
}
