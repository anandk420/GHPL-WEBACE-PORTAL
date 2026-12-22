/*
 * Presentation for the Policy table (Policy details, agent, API mode): status badges and the expanded
 * details of one policy row (the member records that share an insuredPolicyNo).
 * Values are shown exactly as returned: no derived names, no code-to-label mappings that the project
 * cannot verify (gender, relation, state, plan, policy type stay as the API sends them).
 * Empty values are left out. A policy-level value on which the members disagree shows "Varies by member".
 */
import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { apiDate, inr } from '../../../lib/format';
import {
  groupStatus, policyFlagStatus, sharedValue, type AgentPolicyRecord, type FlagStatus, type PolicyGroup,
} from '../../../services/agentPolicies';
import { RoomRentButton } from './RoomRentEligibility';

type R = AgentPolicyRecord;
/** Card with an icon heading (also used by the agent claim details page). */
export function Section({ icon, title, sub, children, aside }: { icon: string; title: string; sub?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="card pd-sec" aria-label={title}>
      <div className="card-h">
        <div className="row gap8" style={{ alignItems: 'center' }}>
          <span className="kpi-i pd-ic" aria-hidden="true"><Icon name={icon} /></span>
          <div><h2>{title}</h2>{sub && <div className="small muted">{sub}</div>}</div>
        </div>
        {aside}
      </div>
      <div className="card-b">{children}</div>
    </section>
  );
}

const VARIES = 'Varies by member';
const empty = (x: unknown) => x === null || x === undefined || (typeof x === 'string' && !x.trim());

const flagTitle = (r: R) => `Active flag: ${r.policyActiveFlag ?? '-'}, expired flag: ${r.policyExpiredFlag ?? '-'}`;

/** Status of one record. */
export function StatusBadge({ r }: { r: R }) {
  const s = policyFlagStatus(r);
  return <span className={`badge ${s.tone}`} title={s.known ? undefined : flagTitle(r)}>{s.label}</span>;
}

/** Status of a policy row: the members' common status, or "Varies by member". */
export function GroupStatusBadge({ g }: { g: PolicyGroup }) {
  const s: FlagStatus | null = groupStatus(g);
  if (!s) return <span className="badge warn">{VARIES}</span>;
  return <span className={`badge ${s.tone}`} title={s.known ? undefined : flagTitle(g.members[0].r)}>{s.label}</span>;
}

/** A policy-level value of the group, formatted; "Varies by member" when members differ; null when absent. */
export function groupText<K extends keyof R>(g: PolicyGroup, f: K, fmt: (x: R[K]) => string = x => String(x)): string | null {
  const s = sharedValue(g, f);
  if (s.varies) return VARIES;
  return s.value === null ? null : fmt(s.value as R[K]);
}

/** Label/value list that leaves out empty values. */
/** Label/value grid. Optional third item: 'key' (emphasised value) or 'wide' (spans the full row, e.g. addresses). */
type Fact = [string, ReactNode] | [string, ReactNode, 'key' | 'wide'];
function Facts({ rows }: { rows: Fact[] }) {
  const shown = rows.filter(([, x]) => !empty(x) && x !== '-');
  if (!shown.length) return <p className="small muted" style={{ margin: 0 }}>No details returned.</p>;
  return (
    <dl className="pt-facts">
      {shown.map(([l, x, k]) => (
        <div key={l} className={k ? `pt-f-${k}` : undefined}><dt>{l}</dt><dd className={x === VARIES ? 'muted' : undefined}>{x}</dd></div>
      ))}
    </dl>
  );
}

function Block({ icon, title, aside, children }: { icon: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="pt-block" aria-label={title}>
      <div className="pt-block-h"><h3><span className="pt-block-i" aria-hidden="true"><Icon name={icon} /></span>{title}</h3>{aside}</div>
      {children}
    </section>
  );
}

const money = (x: unknown) => inr(x as number);
const date = (x: unknown) => apiDate(x as string);

/** Member columns: shown only when at least one member has a value. */
const MEMBER_COLS: { l: string; f: (r: R) => ReactNode; when?: (g: PolicyGroup) => boolean }[] = [
  { l: 'Member name', f: r => r.insuredName ?? <span className="muted">Name not available</span> },
  { l: 'Relation code', f: r => r.relationCode },
  { l: 'Date of birth', f: r => (empty(r.dateOfBirth) ? null : apiDate(r.dateOfBirth)) },
  { l: 'Age', f: r => r.age },
  { l: 'Gender', f: r => r.gender },
  { l: 'GH card ID', f: r => r.ghplCardId },
  { l: 'Insurer card ID', f: r => r.insurerCardId },
  { l: 'Customer ID', f: r => r.customerId },
  { l: 'Insured person ID', f: r => r.insuredPersonId },
  // Per-member figures only when they differ between members (otherwise shown once under Coverage).
  { l: 'Sum insured', f: r => (empty(r.sumInsured) ? null : inr(r.sumInsured)), when: g => sharedValue(g, 'sumInsured').varies },
  { l: 'Status', f: r => <StatusBadge r={r} />, when: g => groupStatus(g) === null },
];

function Members({ g }: { g: PolicyGroup }) {
  const cols = MEMBER_COLS.filter(c => (c.when ? c.when(g) : g.members.some(m => !empty(c.f(m.r)))));
  return (
    <Block icon="users" title={`Insured members (${g.members.length})`}>
      <div className="tw pt-members">
        <table className="tbl">
          <thead><tr>{cols.map(c => <th key={c.l}>{c.l}</th>)}</tr></thead>
          <tbody>{g.members.map(m => (
            <tr key={m.k}>{cols.map(c => { const x = c.f(m.r); return <td key={c.l} data-l={c.l}>{empty(x) ? '-' : x}</td>; })}</tr>
          ))}</tbody>
        </table>
      </div>
    </Block>
  );
}

/** Room Rent Eligibility: one button per distinct policyId among the members (normally one). */
function RoomRent({ g }: { g: PolicyGroup }) {
  const byId = new Map<string, R>();
  g.members.forEach(m => { const id = m.r.policyId == null ? '' : String(m.r.policyId); if (!byId.has(id)) byId.set(id, m.r); });
  const list = [...byId.entries()];
  if (list.length === 1) return <RoomRentButton r={list[0][1]} />;
  // Several policy IDs under one policy number: label each button with the policy ID it checks.
  return (
    <div className="pt-rr">
      {list.map(([id, r]) => (
        <div key={id || 'none'} className="pt-rr-i"><span className="small muted">{id ? `Policy ID ${id}` : 'Policy ID not available'}</span><RoomRentButton r={r} /></div>
      ))}
    </div>
  );
}

/** Everything known about one policy row, shown in the row expanded below it. */
export function PolicyExpanded({ g }: { g: PolicyGroup }) {
  const tpaAddress = groupText(g, 'tpaAddress1') === VARIES ? VARIES
    : [groupText(g, 'tpaAddress1'), groupText(g, 'tpaAddress2'), groupText(g, 'tpaCity'), groupText(g, 'tpaPincode')].filter(Boolean).join(', ');
  return (
    <div className="pt-exp" role="region" aria-label={`Details of policy ${g.policyNo ?? 'without a policy number'}`}>
      <div className="pt-exp-h">
        <span className="pt-exp-k">Policy details</span>
        <span className="pt-exp-no">{g.policyNo ?? 'Policy number not available'}</span>
        <GroupStatusBadge g={g} />
        <span className="pt-exp-m">{g.members.length} insured {g.members.length === 1 ? 'member' : 'members'}</span>
      </div>
      <div className="pt-grid">
        <Block icon="shield" title="Policy information">
          <Facts rows={[
            ['Policy number', g.policyNo, 'key'],
            ['Policy holder', groupText(g, 'policyHolderName')],
            ['Insurance company', groupText(g, 'insurerName')],
            ['Policy name', groupText(g, 'policyNumber')],
            ['Policy type', groupText(g, 'policyType')],
            ['Policy start date', groupText(g, 'policyFromDate', date)],
            ['Policy end date', groupText(g, 'policyToDate', date)],
            ['Policy inception date', groupText(g, 'policyInceptionDate', date)],
            ['Policy status', <GroupStatusBadge g={g} />, 'key'],
            ['Policy ID', groupText(g, 'policyId')],
            ['Group name', groupText(g, 'groupName')],
            ['UIN number', groupText(g, 'uinNumber')],
          ]} />
        </Block>
        <Block icon="rupee" title="Coverage information" aside={<RoomRent g={g} />}>
          <Facts rows={[
            ['Sum insured', groupText(g, 'sumInsured', money), 'key'],
            ['Cumulative bonus', groupText(g, 'cumulativeBonus', money)],
            ['Premium', groupText(g, 'premium', money)],
            ['Net premium with tax', groupText(g, 'netPremiumWithTax', money)],
            ['Plan opted', groupText(g, 'planOpted')],
            ['Grade', groupText(g, 'grade')],
            ['Policy year', groupText(g, 'policyYear')],
            ['Policy renewal type', groupText(g, 'policyRenewType')],
          ]} />
        </Block>
      </div>
      <Members g={g} />
      <Block icon="building" title="Insurer and TPA office">
        <Facts rows={[
          ['Insurer code', groupText(g, 'insurerCode')],
          ['Underwriter code', groupText(g, 'underwriterCode')],
          ['TPA office', groupText(g, 'tpaOfficeName')],
          ['TPA address', tpaAddress || null, 'wide'],
          ['TPA phone', groupText(g, 'tpaPhoneNumber')],
          ['Branch head email', groupText(g, 'tpaBranchHeadEmail')],
          ['Operations head email', groupText(g, 'tpaOperationsHeadEmail')],
        ]} />
      </Block>
    </div>
  );
}
