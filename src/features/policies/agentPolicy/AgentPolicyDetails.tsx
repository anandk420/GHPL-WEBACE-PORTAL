/*
 * Policy details for the Retail Agent in API mode, powered by the Agent Policies API.
 * agentCode = login response `permittedPolicy`; the token is added by the central client.
 * Records are shown one at a time and never merged or grouped: the API returns policy/member rows
 * whose relationship to each other is not confirmed.
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { useAuthed } from '../../../auth/session';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState } from '../../../components/ui/basics';
import { usePersisted } from '../../../lib/persist';
import { useAsync } from '../../../lib/useAsync';
import { ApiError } from '../../../services/http';
import {
  cachedAgentPolicies, getAgentPolicies, matchesSearch, recordKeys, type AgentPolicyRecord,
} from '../../../services/agentPolicies';
import { InsurerInfo, MemberInfo, PolicyHero, PolicyOverview, PremiumInfo, StatusBadge, TpaOffice } from './sections';

const PAGE = 50;

function Head({ onRefresh, busy }: { onRefresh?: () => void; busy?: boolean }) {
  const { go } = useAuthed();
  return (
    <>
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button className="linkbtn" onClick={() => go('dashboard')}>Dashboard</button><span aria-hidden="true">/</span><span aria-current="page">Policy Details</span>
      </nav>
      <div className="ph">
        <div><h1>Policy Details</h1><p>View policy, insured member, insurer and TPA information.</p></div>
        {onRefresh && (
          <div className="row wrap gap8">
            <button className={`btn sec ${busy ? 'busy' : ''}`} onClick={onRefresh} disabled={busy} aria-busy={busy}><Icon name="refresh" /> Refresh</button>
          </div>
        )}
      </div>
    </>
  );
}

/** Skeleton in the shape of the loaded page: hero band, then section cards. */
function PageSkeleton() {
  const card = (n: number, k: number) => (
    <div key={k} className="card"><div className="card-h"><div className="sk" style={{ width: 180, height: 18 }} /></div>
      <div className="card-b skrow">{Array.from({ length: n }, (_, i) => <div key={i} className="sk" style={{ width: `${88 - (i % 4) * 9}%` }} />)}</div></div>
  );
  return (
    <div aria-busy="true" aria-label="Loading policy details">
      <div className="card pd-skhero"><div className="sk" style={{ width: '30%' }} /><div className="sk" style={{ width: '60%', height: 22 }} /><div className="sk" style={{ width: '45%' }} />
        <div className="row wrap" style={{ gap: 24 }}>{[0, 1, 2, 3].map(i => <div key={i} className="sk" style={{ width: 110, height: 30 }} />)}</div></div>
      <div className="grid g2 mt16">{card(7, 1)}{card(7, 2)}</div>
      <div className="grid g2 mt16">{card(5, 3)}{card(5, 4)}</div>
    </div>
  );
}

/** Selector for multiple records, with local search (no API call) and incremental "Show more". */
function RecordPicker({ rows, keys, sel, onPick }: { rows: readonly AgentPolicyRecord[]; keys: string[]; sel: string; onPick: (k: string) => void }) {
  const [q, setQ] = usePersisted('pd.q', '');
  const dq = useDeferredValue(q);
  const [limit, setLimit] = useState(PAGE);
  const hits = useMemo(() => rows.map((r, i) => ({ r, k: keys[i] })).filter(x => matchesSearch(x.r, dq)), [rows, keys, dq]);
  const dupIds = useMemo(() => {
    const c = new Map<string, number>();
    rows.forEach(r => { if (r.insuredPersonId != null) c.set(String(r.insuredPersonId), (c.get(String(r.insuredPersonId)) ?? 0) + 1); });
    return c;
  }, [rows]);
  const shown = hits.slice(0, limit);
  return (
    <aside className="card pd-pick" aria-label="Policy and member records">
      <div className="card-h"><div><h2>Records</h2><div className="small muted">{rows.length} returned for your agent code</div></div></div>
      <div className="pd-pick-s">
        <label className="sr" htmlFor="pd-q">Search records</label>
        <div className="inwrap">
          <input id="pd-q" className="inp pd-q" type="search" value={q} onChange={e => { setQ(e.target.value); setLimit(PAGE); }}
            placeholder="Name, customer ID, card ID, policy" autoComplete="off" />
          <span className="pd-q-i" aria-hidden="true"><Icon name="search" /></span>
        </div>
        <div className="small muted mt8" aria-live="polite">{dq.trim() ? `${hits.length} of ${rows.length} match` : `Showing ${Math.min(limit, rows.length)} of ${rows.length}`}</div>
      </div>
      <div className="pd-list" role="listbox" aria-label="Select a record">
        {shown.map(({ r, k }) => {
          const id = r.insuredPersonId == null ? null : String(r.insuredPersonId);
          const dup = id ? (dupIds.get(id) ?? 0) > 1 : false;
          return (
            <button key={k} role="option" aria-selected={k === sel} className="pd-rec" onClick={() => onPick(k)}>
              <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                <b className={r.insuredName ? '' : 'muted'}>{r.insuredName ?? 'Name not available'}</b><StatusBadge r={r} />
              </div>
              <div className="small muted">{r.policyNumber ?? 'Policy name not available'}</div>
              <div className="small muted">Policy no. {r.insuredPolicyNo ?? '-'} · ID {id ?? '-'}{dup ? ` (record ${k.split('#')[1]})` : ''}</div>
            </button>
          );
        })}
        {!hits.length && <EmptyState icon="search" title="No matching records" sub="Try another name, ID or policy number." />}
      </div>
      {hits.length > limit && <div className="pd-pick-f"><button className="btn sec sm" onClick={() => setLimit(l => l + PAGE)}>Show more</button></div>}
    </aside>
  );
}

function RecordDetails({ r }: { r: AgentPolicyRecord }) {
  return (
    <div className="pd-detail">
      <PolicyHero r={r} />
      <div className="grid g2 mt16 pd-cols">
        <PolicyOverview r={r} />
        <MemberInfo r={r} />
      </div>
      <div className="grid g2 mt16 pd-cols">
        <PremiumInfo r={r} />
        <InsurerInfo r={r} />
      </div>
      <div className="mt16"><TpaOffice r={r} /></div>
    </div>
  );
}

export function AgentPolicyDetails() {
  const { account } = useAuthed();
  const agentCode = account?.permittedPolicy ?? '';
  const [force, setForce] = useState(0);
  const [err, setErr] = useState('');
  // Refetches when the agent changes; `force` bypasses the session cache for Retry and Refresh.
  const load = useAsync(() => getAgentPolicies(agentCode, { force: force > 0 }).then(
    d => { setErr(''); return d; },
    (e: unknown) => { setErr(e instanceof ApiError ? e.message : ''); throw e; },
  ), [agentCode, force]);
  const [sel, setSel] = usePersisted('pd.sel', '');
  const refresh = () => setForce(f => f + 1);

  const rows = load.status === 'ok' ? load.data : cachedAgentPolicies(agentCode);
  const keys = useMemo(() => (rows ? recordKeys(rows) : []), [rows]);

  if (!agentCode) return (
    <><Head /><div className="card"><EmptyState icon="alert" title="Agent code not available"
      sub="Your sign-in did not include an agent code, so policy details cannot be loaded. Please sign out and sign in again." /></div></>
  );

  if (load.status === 'loading' && !rows) return <><Head /><PageSkeleton /></>;

  if (load.status === 'error' && !rows) {
    return (
      <><Head /><div className="card"><EmptyState icon="alert" title="Could not load policy details"
        sub={err || 'Something went wrong while loading your policies. Please try again.'}
        action={<button className="btn sec sm" onClick={refresh}><Icon name="refresh" /> Retry</button>} /></div></>
    );
  }

  const list = rows ?? [];
  if (!list.length) return (
    <><Head onRefresh={refresh} busy={load.status === 'loading'} />
      <div className="card"><EmptyState icon="shield" title="No policy details found for this Agent."
        sub="No policy or member records were returned for your agent code." /></div></>
  );

  const i = Math.max(0, keys.indexOf(sel));
  const current = list[i];
  return (
    <>
      <Head onRefresh={refresh} busy={load.status === 'loading'} />
      {load.status === 'error' && (
        <div className="alert warn mb16" role="status"><Icon name="alert" /><div>Could not refresh policy details. Showing the details loaded earlier in this session.</div></div>
      )}
      {list.length > 1 ? (
        <div className="pd-layout">
          <RecordPicker rows={list} keys={keys} sel={keys[i]} onPick={k => { setSel(k); document.querySelector('.pd-main')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
          <div className="pd-main">
            <div className="pd-selnote small muted" aria-live="polite">Showing record {i + 1} of {list.length}</div>
            <RecordDetails key={keys[i]} r={current} />
          </div>
        </div>
      ) : <RecordDetails r={current} />}
    </>
  );
}
