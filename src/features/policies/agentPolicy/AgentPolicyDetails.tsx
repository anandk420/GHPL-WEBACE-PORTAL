/*
 * Policy details for the Retail Agent in API mode, powered by the Agent Policies API.
 * agentCode = login response `permittedPolicy`; the token is added by the central client.
 * Shown as a compact table with one row per policy number (records sharing an insuredPolicyNo are that
 * policy's members, as confirmed by the project owner); a row expands below itself to show its details.
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { useAuthed } from '../../../auth/session';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState } from '../../../components/ui/basics';
import { usePersisted } from '../../../lib/persist';
import { useAsync } from '../../../lib/useAsync';
import { ApiError } from '../../../services/http';
import { apiDate } from '../../../lib/format';
import {
  cachedAgentPolicies, getAgentPolicies, groupByPolicyNo, groupMatchesSearch, matchesSearch, type AgentPolicyRecord, type PolicyGroup,
} from '../../../services/agentPolicies';
import { GroupStatusBadge, groupText, PolicyExpanded, StatusBadge } from './sections';

const PAGE = 50;

function Head() {
  const { go } = useAuthed();
  return (
    <>
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button className="linkbtn" onClick={() => go('dashboard')}>Dashboard</button><span aria-hidden="true">/</span><span aria-current="page">Policy Details</span>
      </nav>
      <div className="ph">
        <div><h1>Policy Details</h1><p>View policy, insured member, insurer and TPA information.</p></div>
      </div>
    </>
  );
}

/** Skeleton in the shape of the table. */
function TableSkeleton() {
  return (
    <div className="card" aria-busy="true" aria-label="Loading policy details">
      <div className="card-b skrow">{Array.from({ length: 7 }, (_, i) => <div key={i} className="sk" style={{ width: `${96 - (i % 3) * 6}%`, height: i ? 16 : 20 }} />)}</div>
    </div>
  );
}

const COLS = ['Policy number', 'Policy holder', 'Insurance company', 'Start date', 'End date', 'Status'];

/** One policy row and, when open, its details in a full-width row directly below it. */
function PolicyRow({ g, open, onToggle }: { g: PolicyGroup; open: boolean; onToggle: () => void }) {
  const detailId = `pt-d-${g.key.replace(/[^A-Za-z0-9_-]/g, '_')}`;
  const cell = (x: string | null) => (x === null ? <span className="muted">-</span> : x === 'Varies by member' ? <span className="muted">{x}</span> : x);
  return (
    <>
      <tr className={`pt-row ${open ? 'open' : ''}`} onClick={onToggle}>
        <td data-l="Policy number" className="nw"><b>{g.policyNo ?? <span className="muted">Not available</span>}</b></td>
        <td data-l="Policy holder" className="pt-wrap">{cell(groupText(g, 'policyHolderName'))}</td>
        <td data-l="Insurance company" className="pt-wrap">{cell(groupText(g, 'insurerName'))}</td>
        <td data-l="Start date" className="nw">{cell(groupText(g, 'policyFromDate', x => apiDate(x as string)))}</td>
        <td data-l="End date" className="nw">{cell(groupText(g, 'policyToDate', x => apiDate(x as string)))}</td>
        <td data-l="Status"><GroupStatusBadge g={g} /></td>
        <td className="act-c">
          <div className="act">
            <button className="btn ghost sm pt-tg" aria-expanded={open} aria-controls={detailId}
              aria-label={`${open ? 'Hide' : 'View'} details of policy ${g.policyNo ?? 'without a policy number'}`}
              onClick={e => { e.stopPropagation(); onToggle(); }}>
              {open ? 'Hide details' : 'View details'} <Icon name={open ? 'chevu' : 'chevd'} />
            </button>
          </div>
        </td>
      </tr>
      {open && (
        <tr className="pt-detail" id={detailId}>
          <td colSpan={COLS.length + 1}><PolicyExpanded g={g} /></td>
        </tr>
      )}
    </>
  );
}

const dash = <span className="muted">-</span>;
const txt = (x: unknown) => (x === null || x === undefined || x === '' ? dash : String(x));
/** Long text clamped to two lines; the full value is in the tooltip. */
const clip = (x: unknown) => (x === null || x === undefined || x === '' ? dash : <span className="ec-clip" title={String(x)}>{String(x)}</span>);

/** Every fetched record, one row each (members of a policy together, policies in API order). "View policy" opens the record's policy row in the Policies view. */
function RecordTable({ rows, onViewPolicy }: { rows: { r: AgentPolicyRecord; k: string; n: number; group: string }[]; onViewPolicy: (group: string) => void }) {
  return (
    <div className="tw">
      <table className="tbl stack pt-tbl pt-rec">
        <thead><tr>{RECORD_COLS.map(c => <th key={c}>{c}</th>)}<th className="r"><span className="sr">Actions</span></th></tr></thead>
        <tbody>
          {rows.map(({ r, k, n, group }) => (
            <tr key={k}>
              <td data-l="S.No." className="nw">{n}</td>
              <td data-l="Member name"><b>{r.insuredName ? clip(r.insuredName) : <span className="muted">Name not available</span>}</b></td>
              <td data-l="Policy number" className="pt-rec-no">{clip(r.insuredPolicyNo)}</td>
              <td data-l="Policy holder">{clip(r.policyHolderName)}</td>
              <td data-l="GH card ID" className="nw">{txt(r.ghplCardId)}</td>
              <td data-l="Customer ID" className="nw">{txt(r.customerId)}</td>
              <td data-l="Start date" className="nw">{r.policyFromDate ? apiDate(r.policyFromDate) : dash}</td>
              <td data-l="End date" className="nw">{r.policyToDate ? apiDate(r.policyToDate) : dash}</td>
              <td data-l="Status"><StatusBadge r={r} /></td>
              <td className="act-c"><div className="act">
                <button className="btn ghost sm" onClick={() => onViewPolicy(group)}
                  aria-label={`View policy details for ${r.insuredName ?? 'this member'}`}>View policy</button>
              </div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const RECORD_COLS = ['S.No.', 'Member name', 'Policy number', 'Policy holder', 'GH card ID', 'Customer ID', 'Start date', 'End date', 'Status'];

/**
 * Compact policy table with local search (no API call) and incremental "Show more".
 * "All records" lists every fetched record individually; the Policies view (default) is unchanged.
 */
function PolicyTable({ groups, records }: { groups: PolicyGroup[]; records: number }) {
  const [q, setQ] = usePersisted('pd.q', '');
  const dq = useDeferredValue(q);
  const [limit, setLimit] = useState(PAGE);
  const [openKey, setOpenKey] = usePersisted('pd.open', '');
  const [view, setView] = usePersisted<'policies' | 'records'>('pd.view', 'policies');
  const hits = useMemo(() => groups.filter(g => groupMatchesSearch(g, dq)), [groups, dq]);
  // Every record exactly once: members of the same policy stay together, policies in the API's order.
  const allRecords = useMemo(() => groups.flatMap(g => g.members.map(m => ({ ...m, group: g.key }))), [groups]);
  const recHits = useMemo(() => allRecords.map((x, i) => ({ ...x, n: i + 1 })).filter(x => matchesSearch(x.r, dq)), [allRecords, dq]);
  const byRecords = view === 'records';
  const total = byRecords ? recHits.length : hits.length;
  const shown = hits.slice(0, limit);
  const switchView = (v: 'policies' | 'records') => { setView(v); setLimit(PAGE); };
  const viewPolicy = (group: string) => {
    const idx = hits.findIndex(g => g.key === group); // the record matched the search, so its policy does too
    setView('policies'); setOpenKey(group);
    setLimit(Math.max(PAGE, Math.ceil((idx + 1) / PAGE) * PAGE)); // make sure the policy row is on screen
    requestAnimationFrame(() => document.getElementById(`pt-d-${group.replace(/[^A-Za-z0-9_-]/g, '_')}`)?.previousElementSibling?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };
  return (
    <section className="card pt" aria-label="Policies">
      <div className="pt-bar">
        <div className="inwrap pt-search">
          <label className="sr" htmlFor="pd-q">Search policies</label>
          <input id="pd-q" className="inp pd-q" type="search" value={q} onChange={e => { setQ(e.target.value); setLimit(PAGE); }}
            placeholder="Policy number, member name, card ID, customer ID" autoComplete="off" />
          <span className="pd-q-i" aria-hidden="true"><Icon name="search" /></span>
        </div>
        <div className="seg" role="group" aria-label="Show">
          <button type="button" aria-pressed={!byRecords} aria-selected={!byRecords} onClick={() => switchView('policies')}>Policies ({groups.length})</button>
          <button type="button" aria-pressed={byRecords} aria-selected={byRecords} onClick={() => switchView('records')}>All records ({records})</button>
        </div>
        <div className="small muted" aria-live="polite">
          {byRecords
            ? (dq.trim() ? `${recHits.length} of ${records} records match` : `${records} member ${records === 1 ? 'record' : 'records'} · ${groups.length} ${groups.length === 1 ? 'policy' : 'policies'}`)
            : dq.trim() ? `${hits.length} of ${groups.length} policies match` : `${groups.length} ${groups.length === 1 ? 'policy' : 'policies'} · ${records} member ${records === 1 ? 'record' : 'records'}`}
        </div>
      </div>
      {byRecords ? (recHits.length
        ? <RecordTable rows={recHits.slice(0, limit)} onViewPolicy={viewPolicy} />
        : <div className="card-b"><EmptyState icon="search" title="No matching records" sub="Try another policy number, member name, card ID or customer ID." /></div>
      ) : hits.length ? (
        <div className="tw">
          <table className="tbl stack pt-tbl">
            <thead><tr>{COLS.map(c => <th key={c}>{c}</th>)}<th className="r"><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {shown.map(g => <PolicyRow key={g.key} g={g} open={openKey === g.key} onToggle={() => setOpenKey(k => (k === g.key ? '' : g.key))} />)}
            </tbody>
          </table>
        </div>
      ) : <div className="card-b"><EmptyState icon="search" title="No matching policies" sub="Try another policy number, member name, card ID or customer ID." /></div>}
      {total > limit && (
        <div className="pt-more"><span className="small muted">Showing {limit} of {total}</span>
          <button className="btn sec sm" onClick={() => setLimit(l => l + PAGE)}>Show more</button></div>
      )}
    </section>
  );
}

export function AgentPolicyDetails() {
  const { account } = useAuthed();
  const agentCode = account?.permittedPolicy ?? '';
  const [force, setForce] = useState(0);
  const [err, setErr] = useState('');
  // Refetches when the agent changes; `force` bypasses the session cache for Retry.
  const load = useAsync(() => getAgentPolicies(agentCode, { force: force > 0 }).then(
    d => { setErr(''); return d; },
    (e: unknown) => { setErr(e instanceof ApiError ? e.message : ''); throw e; },
  ), [agentCode, force]);
  const refresh = () => setForce(f => f + 1);

  const rows = load.status === 'ok' ? load.data : cachedAgentPolicies(agentCode);
  const groups = useMemo(() => (rows ? groupByPolicyNo(rows) : []), [rows]);

  if (!agentCode) return (
    <><Head /><div className="card"><EmptyState icon="alert" title="Agent code not available"
      sub="Your sign-in did not include an agent code, so policy details cannot be loaded. Please sign out and sign in again." /></div></>
  );

  if (load.status === 'loading' && !rows) return <><Head /><TableSkeleton /></>;

  if (load.status === 'error' && !rows) {
    return (
      <><Head /><div className="card"><EmptyState icon="alert" title="Could not load policy details"
        sub={err || 'Something went wrong while loading your policies. Please try again.'}
        action={<button className="btn sec sm" onClick={refresh}><Icon name="refresh" /> Retry</button>} /></div></>
    );
  }

  const list = rows ?? [];
  if (!list.length) return (
    <><Head />
      <div className="card"><EmptyState icon="shield" title="No policy details found for this Agent."
        sub="No policy or member records were returned for your agent code." /></div></>
  );

  return (
    <>
      <Head />
      {load.status === 'error' && (
        <div className="alert warn mb16" role="status"><Icon name="alert" /><div>Could not refresh policy details. Showing the details loaded earlier in this session.</div></div>
      )}
      <PolicyTable groups={groups} records={list.length} />
    </>
  );
}
