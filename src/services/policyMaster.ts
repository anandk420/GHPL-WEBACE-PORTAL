/*
 * Policy dropdown helpers built from the login response's `policies` (policy master data).
 * The option value is the policy `ID`, never BASE_POLICY_ID or POLICYNO. Used by E-Card Search and Claims.
 */
import type { AgentPolicy } from './auth';

export interface PolicyOption { id: string; label: string }

/** Usable policy ID: a finite number or a non-empty string. */
const policyIdOf = (p: AgentPolicy): string | null => {
  const x = p.ID;
  if (typeof x === 'number' && Number.isFinite(x)) return String(x);
  if (typeof x === 'string' && (x as string).trim()) return (x as string).trim();
  return null;
};

/**
 * Dropdown options from the login policies, one per distinct `ID` (first occurrence wins), in the order
 * returned. Policies without an ID cannot be searched and are left out.
 */
export function policyOptions(policies: readonly AgentPolicy[]): PolicyOption[] {
  const seen = new Set<string>();
  const out: PolicyOption[] = [];
  for (const p of policies) {
    const id = policyIdOf(p);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = [p.POLICYHOLDERNAME, p.POLICYNO, p.POLICYCARDNAME].find(x => typeof x === 'string' && x.trim()) as string | undefined;
    out.push({ id, label: `${name ?? 'Policy'} (ID ${id})` });
  }
  return out;
}

/** `policyStr` for a selection: '' means All policies (every distinct ID joined with "|"). */
export const policyStrFor = (selected: string, options: readonly PolicyOption[]) =>
  selected ? selected : options.map(o => o.id).join('|');

