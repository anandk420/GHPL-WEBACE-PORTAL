/*
 * Retail Agent dashboard: My Action Centre (enhancement spec 1.2).
 * Counts are derived from the same role-scoped data the Claims and Customers screens use, so they reconcile
 * with the lists an action opens. API mode needs a backend endpoint for this (see docs/agent-enhancements.md);
 * until it exists, `call` serves the scoped data in both modes, as for every other screen.
 */
import { call } from './http';
import { claimsFor } from './scope';
import { lst } from './lists';
import type { ClaimStatus } from '../data/types';

export type ActionTarget =
  | { kind: 'claims'; status: ClaimStatus }
  | { kind: 'claim'; ccn: string }
  | { kind: 'list'; id: string; status: string };

export interface ActionItem {
  key: string; title: string; desc: string; count: number;
  /** Reference of the single pending record, when there is exactly one. */
  ref?: string;
  action: string; target: ActionTarget;
  /** Menu the target lives under, for the permission check. */
  menu: string;
}

/** Status values the backend uses for each category (mapped explicitly, not inferred from labels). */
const DOCS_PENDING: ClaimStatus = 'Deficiency';
const QUERY_RAISED: ClaimStatus = 'Query Raised';
const RENEWAL_DUE = 'Renewal due';

function build(role: string): ActionItem[] {
  const claims = claimsFor(role);
  const claimItem = (key: string, status: ClaimStatus, title: string, desc: string, action: string): ActionItem => {
    const rows = claims.filter(c => c.stateDesc === status);
    const one = rows.length === 1 ? rows[0] : undefined;
    return {
      key, title, desc, count: rows.length, action, menu: 'claims',
      ref: one ? `Claim ${one.ccno}` : undefined,
      target: one ? { kind: 'claim', ccn: one.ccn } : { kind: 'claims', status },
    };
  };
  const due = lst('customers').rows.filter(r => r.status === RENEWAL_DUE);
  return [
    claimItem('docs', DOCS_PENDING, 'Claims needing documents', 'Insurer or TPA is waiting for additional documents.', 'Follow up'),
    claimItem('query', QUERY_RAISED, 'Claims with queries', 'Insurer or TPA has asked for a clarification.', 'Review'),
    {
      key: 'expiry', title: 'Policies approaching expiry', desc: 'Customers whose policy is marked renewal due.', count: due.length,
      ref: due.length === 1 ? String(due[0].name) : undefined, action: 'View details', menu: 'customers',
      target: { kind: 'list', id: 'customers', status: RENEWAL_DUE },
    },
  ];
}

export const loadActionCentre = (role: string) => call(500, () => ({ items: build(role), at: new Date() }));
