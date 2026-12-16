/* Claims: member "My claims" (dash.js) and claim search for other roles (screens1.js). */
import { useState, type FormEvent } from 'react';
import { CLAIM_STATUSES, M } from '../../data/mock';
import type { Claim } from '../../data/types';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, CardError, CardSkeleton, EmptyState, Field, Options, PageHead } from '../../components/ui/basics';
import { DataTable } from '../../components/ui/DataTable';
import { useCsvExport } from '../../components/ui/overlays';
import { GoBtn } from '../../components/GoBtn';
import { dt, exportCSV, inr } from '../../lib/format';
import { usePersisted } from '../../lib/persist';
import { useBusy } from '../../lib/useAsync';
import { simulate } from '../../services/http';
import { claimsFor, isMember, pol, policiesFor, polLabel } from '../../services/scope';
import { isClosed, needsAct } from '../../services/claims';
import { useData } from '../../services/store';
import { ClaimCard } from '../dashboard/parts';
import { useFocusIntent } from '../../lib/useFocusIntent';

/* ---------- member: My claims ---------- */
const FILTERS: [string, string, (x: Claim) => boolean][] = [
  ['all', 'All', () => true], ['open', 'In progress', x => !isClosed(x.stateDesc)], ['act', 'Needs action', x => needsAct(x.stateDesc)], ['done', 'Closed', x => isClosed(x.stateDesc)],
];
function MyClaims() {
  const { role } = useAuthed();
  useData();
  const [f, setF] = usePersisted('mq.f', 'all');
  const all = claimsFor(role).slice().sort((a, b) => b.hospFrom.localeCompare(a.hospFrom));
  const rows = all.filter(FILTERS.find(x => x[0] === f)![2]);
  return (
    <>
      <div className="ph greet"><div><h1>My claims</h1><p>Track every claim from intimation to payment.</p></div><div className="quick"><GoBtn r="intimate" cls="btn pri">Raise a claim</GoBtn></div></div>
      <div className="row wrap mb16" role="tablist" aria-label="Filter claims">
        {FILTERS.map(([k, l]) => (
          <button key={k} className={`btn ${f === k ? 'pri' : 'sec'} sm`} role="tab" aria-selected={f === k} onClick={() => setF(k)}>
            {l}{k === 'act' ? ` (${all.filter(x => needsAct(x.stateDesc)).length})` : ''}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 14 }}>
        {rows.length ? rows.map(x => <ClaimCard key={x.ccn} x={x} />) : <div className="card"><EmptyState icon="file" title="No claims here" sub="Nothing matches this filter." /></div>}
      </div>
    </>
  );
}

/* ---------- claim search ---------- */
interface CQ { pol: string; n: string; id: string; st: string; pn: string; ty: string; g: string }
const EMPTY: CQ = { pol: '', n: '', id: '', st: '', pn: '', ty: '', g: '' };

function ClaimSearch() {
  const { role, can, go } = useAuthed();
  useData();
  const csv = useCsvExport();
  const pols = policiesFor(role);
  const [saved, setSaved] = usePersisted<{ v: CQ; searched: boolean }>('cq', { v: EMPTY, searched: false });
  const [f, setF] = useState<CQ>(saved.v);
  const [more, setMore] = useState(false);
  const [idErr, setIdErr] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, run] = useBusy();
  const set = (k: keyof CQ) => (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value }));

  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const v = { ...f, n: f.n.trim(), id: f.id.trim(), pn: f.pn.trim(), g: f.g.trim() };
    if (v.id && !/^\d+$/.test(v.id)) { setIdErr('Claim ID must be a number.'); return; }
    setIdErr(''); setFailed(false);
    try { await run(() => simulate(700)); } catch { setFailed(true); return; }
    setSaved({ v, searched: true });
  };
  const reset = () => { setF(EMPTY); setSaved({ v: EMPTY, searched: false }); setFailed(false); setIdErr(''); };

  const q = saved.v;
  const rows = claimsFor(role).filter(c => (!q.pol || String(c.pid) === q.pol) && (!q.n || (c.selfName + c.patientName).includes(q.n.toUpperCase())) && (!q.id || c.ccn === q.id)
    && (!q.st || c.stateDesc === q.st) && (!q.pn || c.policyNo.toLowerCase().includes(q.pn.toLowerCase())) && (!q.ty || c.claimType === q.ty)
    && (!q.g || ((c.patientCardId ?? '') + (c.selfCardId ?? '')).toLowerCase().includes(q.g.toLowerCase())));
  const chips = ([['Policy', q.pol && pol(q.pol)?.name], ['Name', q.n], ['Claim ID', q.id], ['Status', q.st], ['Policy no.', q.pn], ['Type', q.ty], ['GH TSID', q.g]] as [string, string][]).filter(x => x[1]);
  const exp = () => csv('Export claims', exportCSV([['ccn', 'Claim ID'], ['ccno', 'Claim number'], ['claimType', 'Type'], ['patientName', 'Patient'], ['hospitalName', 'Hospital'], ['claimReqAmt', 'Amount'], ['stateDesc', 'Status']], rows), rows.length);

  return (
    <>
      <PageHead title={M.claims.l} sub="Search claims across your policies and open the full claim record." />
      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h"><h2>Search claims</h2><button type="button" className="btn ghost sm" aria-expanded={more} onClick={() => setMore(m => !m)}><Icon name="sliders" /> More filters</button></div>
        <div className="card-b">
          <div className="filters">
            <Field id="cqp" label="Policy"><select className="sel" id="cqp" value={f.pol} onChange={set('pol')}><Options list={pols.map(p => [p.id, polLabel(p)])} placeholder="All policies" /></select></Field>
            <Field id="cqn" label="Employee name"><input className="inp" id="cqn" value={f.n} onChange={set('n')} placeholder="Employee or patient name" /></Field>
            <Field id="cqc" label="Claim ID" error={idErr}><input className={`inp ${idErr ? 'bad' : ''}`} id="cqc" inputMode="numeric" value={f.id} onChange={set('id')} placeholder="e.g. 2867436" /></Field>
            <Field id="cqs" label="Claim status"><select className="sel" id="cqs" value={f.st} onChange={set('st')}><Options list={CLAIM_STATUSES} placeholder="All statuses" /></select></Field>
          </div>
          <div className={`filters mt16 ${more ? '' : 'hide'}`}>
            <Field id="cqpn" label="Policy number"><input className="inp" id="cqpn" value={f.pn} onChange={set('pn')} placeholder="Policy number" /></Field>
            <Field id="cqt" label="Claim type"><select className="sel" id="cqt" value={f.ty} onChange={set('ty')}><Options list={['CASHLESS', 'REIMBURSEMENT']} placeholder="All types" /></select></Field>
            <Field id="cqg" label="GH TSID"><input className="inp" id="cqg" value={f.g} onChange={set('g')} placeholder="GH card ID" /></Field>
          </div>
          <div className="fbar">
            <button type="button" className="btn sec" onClick={reset}><Icon name="x" /> Reset</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit"><Icon name="search" /> Search</button>
          </div>
        </div>
      </form>
      <div id="cqres">
        {busy ? <CardSkeleton n={6} /> : failed ? <CardError onRetry={() => search()} /> : saved.searched && (
          <div className="card">
            <div className="card-h"><h2>{rows.length} claim{rows.length === 1 ? '' : 's'} found</h2>
              <div className="row wrap gap8">{chips.map(x => <span key={x[0]} className="chip">{x[0]}: {x[1]}</span>)}
                {can('claims', 'export') && <button className="btn sec sm" onClick={exp}><Icon name="download" /> Export</button>}</div></div>
            <div className="card-b flush">
              <DataTable rows={rows} rowKey={r => r.ccn} empty={<EmptyState icon="file" title="No claims found" sub="No claims match these filters. Adjust them and search again." />} cols={[
                { k: 'ccn', l: 'Claim ID', cls: 'nw' }, { k: 'ccno', l: 'Claim number', cls: 'nw' },
                { k: 'claimType', l: 'Type', f: r => <span className="badge draft plain">{r.claimType}</span> },
                { k: 'selfName', l: 'Employee', cls: 'mw' }, { k: 'patientName', l: 'Patient', cls: 'mw' }, { k: 'relation', l: 'Relation' },
                { k: 'patientCardId', l: 'GH card ID', cls: 'nw' }, { k: 'hospitalName', l: 'Hospital', cls: 'mw' }, { k: 'hosCityName', l: 'City' },
                { k: 'hospFrom', l: 'Admission', cls: 'nw', f: r => `${dt(r.hospFrom)} to ${dt(r.hospTo)}` },
                { k: 'claimReqAmt', l: 'Claim amount', r: true, f: r => inr(r.claimReqAmt) },
                { k: 'stateDesc', l: 'Status', f: r => <Badge s={r.stateDesc} /> },
              ]} actions={r => <button className="btn sec sm" onClick={() => go(`claims/${r.ccn}`)}><Icon name="eye" /> View details</button>} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function Claims() {
  const { role } = useAuthed();
  useFocusIntent('claims', 'cqc');
  return isMember(role) ? <MyClaims /> : <ClaimSearch />;
}
