/*
 * Claims search for the Retail Agent in API mode (GET claims/claimList).
 * Policies: login policy master (value = ID; All = every ID joined with "|"). agentCode: login permittedPolicy.
 * Any combination of filters may be used (the contract sets no one-at-a-time rule); empty filters are not sent.
 * Claim status and claim type are free text: the contract gives no list of allowed values.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuthed, usePolicyMaster } from '../../../auth/session';
import { DataTable, type Col } from '../../../components/ui/DataTable';
import { Icon } from '../../../components/ui/Icon';
import { Badge, EmptyState, Field } from '../../../components/ui/basics';
import { monDate } from '../../../lib/format';
import { usePersisted } from '../../../lib/persist';
import { useBusy } from '../../../lib/useAsync';
import { ApiError } from '../../../services/http';
import { policyOptions, policyStrFor } from '../../../services/policyMaster';
import { claimIdFromCcn, searchClaims, type ClaimSearchItem, type ClaimSearchParams } from '../../../services/claimsApi';

type FilterKey = 'empName' | 'policyNo' | 'claimStatus' | 'claimId' | 'claimType' | 'ghTsid';
const FILTERS: { k: FilterKey; l: string; ph: string; numeric?: boolean }[] = [
  { k: 'empName', l: 'Employee name', ph: 'Employee or insured name' },
  { k: 'policyNo', l: 'Policy number', ph: 'e.g. 61190061269500000775' },
  { k: 'claimStatus', l: 'Claim status', ph: 'e.g. Payment Initiated' },
  { k: 'claimId', l: 'Claim ID', ph: 'e.g. 2867436', numeric: true },
  { k: 'claimType', l: 'Claim type', ph: 'e.g. CASHLESS' },
  { k: 'ghTsid', l: 'GH TSID', ph: 'GH TSID' },
];
type Vals = Record<FilterKey, string>;
const EMPTY: Vals = { empName: '', policyNo: '', claimStatus: '', claimId: '', claimType: '', ghTsid: '' };
interface LastSearch { params: ClaimSearchParams; policyLabel: string; chips: [string, string][] }
interface Saved { pol: string; vals: Vals; last: LastSearch | null; res: ClaimSearchItem[] | null; err: string | null }
const INIT: Saved = { pol: '', vals: EMPTY, last: null, res: null, err: null };
/** Long values wrap to at most two lines; the full value is in the tooltip. */
const clip = (x: unknown) => (x === null || x === undefined || x === '' ? '-' : <span className="clm-clip" title={String(x)}>{String(x)}</span>);

export function AgentClaimsApiSearch() {
  const { account, go } = useAuthed();
  const agentCode = account?.permittedPolicy ?? '';
  const master = usePolicyMaster();
  const options = useMemo(() => policyOptions(master), [master]);
  const [saved, setSaved] = usePersisted<Saved>('cl.api', INIT);
  const [formErr, setFormErr] = useState('');
  const [idErr, setIdErr] = useState('');
  const [busy, runBusy] = useBusy();
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const pol = options.some(o => o.id === saved.pol) ? saved.pol : '';
  const update = (p: Partial<Saved>) => setSaved(s => ({ ...s, ...p }));

  const send = async (last: LastSearch) => {
    update({ last, res: null, err: null });
    try {
      const r = await runBusy(() => searchClaims(last.params));
      if (mounted.current) update({ res: r.data });
    } catch (e) {
      if (!mounted.current) return;
      if (e instanceof ApiError && e.status === 401) return; // central sign-out
      update({ err: e instanceof ApiError ? e.message : 'The claim search could not be completed. Please try again.' });
    }
  };

  const search = (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (!agentCode) { setFormErr('Your agent code is not available in this session. Please sign out and sign in again.'); return; }
    if (!options.length) { setFormErr('No policies are available for your account, so a search cannot be made.'); return; }
    const t = Object.fromEntries(FILTERS.map(f => [f.k, saved.vals[f.k].trim()])) as Vals;
    let claimId: number | undefined;
    if (t.claimId) {
      const n = claimIdFromCcn(t.claimId);
      if (n === null) { setIdErr('Claim ID must be a whole number, e.g. 2867436.'); document.getElementById('cl-claimId')?.focus(); return; }
      claimId = n;
    }
    setFormErr(''); setIdErr('');
    const params: ClaimSearchParams = {
      policyStr: policyStrFor(pol, options), agentCode,
      ...(t.empName && { empName: t.empName }), ...(t.policyNo && { policyNo: t.policyNo }),
      ...(t.claimStatus && { claimStatus: t.claimStatus }), ...(claimId !== undefined && { claimId }),
      ...(t.claimType && { claimType: t.claimType }), ...(t.ghTsid && { ghTsid: t.ghTsid }),
    };
    const policyLabel = pol ? options.find(o => o.id === pol)!.label : `All policies (${options.length})`;
    void send({ params, policyLabel, chips: FILTERS.filter(f => t[f.k]).map(f => [f.l, t[f.k]]) });
  };

  // Reset follows the existing form convention: every filter, the policy (back to All) and the results.
  const reset = () => { setFormErr(''); setIdErr(''); setSaved(INIT); };
  const modify = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => document.getElementById('cl-empName')?.focus(), 250); };

  // Listing columns. Claim ID, Claim Date, Claim Amount, Policy Number and Policy Holder are not shown (project owner);
  // the records keep every field, and View Details still opens the claim by its ID.
  const cols: Col<ClaimSearchItem>[] = [
    { k: 'ccno', l: 'Claim Number', cls: 'clm-id' },
    { k: 'claimType', l: 'Claim Type', f: r => clip(r.claimType) },
    { k: 'selfName', l: 'Employee / Insured Name', f: r => clip(r.selfName) },
    { k: 'patientName', l: 'Patient Name', f: r => clip(r.patientName) },
    { k: 'relation', l: 'Relationship', f: r => (r.relation ? <span className={`badge ${r.relation === 'SELF' ? 'info' : 'draft'} plain`}>{r.relation}</span> : '-') },
    { k: 'patientCardId', l: 'GH Card ID', cls: 'clm-id' },
    { k: 'hospitalName', l: 'Hospital Name', f: r => clip(r.hospitalName) },
    { k: 'hosCityName', l: 'Hospital City', f: r => clip(r.hosCityName) },
    { k: 'hospFrom', l: 'Admission From', cls: 'clm-date', f: r => monDate(r.hospFrom) },
    { k: 'hospTo', l: 'Admission To', cls: 'clm-date', f: r => monDate(r.hospTo) },
    { k: 'stateDesc', l: 'Claim Status', f: r => (r.stateDesc ? <Badge s={r.stateDesc} /> : '-') },
  ];

  const last = saved.last;
  return (
    <>
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button className="linkbtn" onClick={() => go('dashboard')}>Dashboard</button><span aria-hidden="true">/</span><span aria-current="page">Claims</span>
      </nav>
      <div className="ph"><div><h1>Claims</h1><p>Search your customers' claims and view claim details.</p></div></div>

      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h">
          <div className="row gap8" style={{ alignItems: 'center' }}>
            <span className="kpi-i pd-ic" aria-hidden="true"><Icon name="search" /></span>
            <div><h2>Search claims</h2><div className="small muted">Choose policies and add any filters you need. Empty filters are ignored.</div></div>
          </div>
        </div>
        <div className="card-b">
          <div className="cl-grid">
            <Field id="cl-pol" label="Policy" cls="cl-pol" hint={options.length ? `${options.length} ${options.length === 1 ? 'policy' : 'policies'} from your sign-in` : undefined}>
              <select className="sel" id="cl-pol" value={pol} onChange={e => update({ pol: e.target.value })} disabled={!options.length}>
                <option value="">{options.length ? `All policies (${options.length})` : 'No policies available'}</option>
                {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
            {FILTERS.map(f => (
              <Field key={f.k} id={`cl-${f.k}`} label={f.l} error={f.k === 'claimId' ? idErr : undefined}>
                <input id={`cl-${f.k}`} className={`inp ${f.k === 'claimId' && idErr ? 'bad' : ''}`} value={saved.vals[f.k]} placeholder={f.ph}
                  inputMode={f.numeric ? 'numeric' : undefined} autoComplete="off" spellCheck={false}
                  aria-invalid={f.k === 'claimId' && !!idErr} aria-describedby={f.k === 'claimId' && idErr ? 'cl-claimId-e' : undefined}
                  onChange={e => { setFormErr(''); if (f.k === 'claimId') setIdErr(''); update({ vals: { ...saved.vals, [f.k]: e.target.value } }); }} />
              </Field>
            ))}
          </div>
          {formErr && <div className="alert err mt16" role="alert"><Icon name="alert" /><div>{formErr}</div></div>}
          <div className="fbar">
            <button type="button" className="btn sec" onClick={reset} disabled={busy}><Icon name="refresh" /> Reset</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}><Icon name="search" /> {busy ? 'Searching' : 'Search'}</button>
          </div>
        </div>
      </form>

      <section aria-label="Claim results" aria-live="polite">
        {busy && (
          <div className="card" aria-busy="true" aria-label="Searching claims">
            <div className="card-h"><div className="sk" style={{ width: 200, height: 18 }} /></div>
            <div className="card-b skrow">{Array.from({ length: 6 }, (_, i) => <div key={i} className="sk" style={{ width: `${94 - (i % 3) * 8}%`, height: 18 }} />)}</div>
          </div>
        )}
        {!busy && saved.err && last && (
          <div className="card"><EmptyState icon="alert" title="Could not complete the search" sub={saved.err}
            action={<div className="row wrap gap8" style={{ justifyContent: 'center' }}>
              <button className="btn sec sm" onClick={() => void send(last)}><Icon name="refresh" /> Retry</button>
              <button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button></div>} /></div>
        )}
        {!busy && saved.res && last && (
          <div className="card">
            <div className="card-h">
              <div><h2>{saved.res.length} {saved.res.length === 1 ? 'claim' : 'claims'} found</h2>
                <div className="row wrap gap8 mt8">
                  <span className="chip">Policy: {last.policyLabel}</span>
                  {last.chips.map(([l, x]) => <span key={l} className="chip">{l}: {x}</span>)}
                </div></div>
              <button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button>
            </div>
            <div className="card-b flush clm-wrap">
              <DataTable rows={saved.res} cols={cols} size={10} rowKey={(r, i) => `${r.ccn ?? 'none'}#${i}`} className="clm-tbl"
                actions={r => {
                  const id = claimIdFromCcn(r.ccn);
                  return id === null
                    ? <button className="btn sec sm ic-btn" disabled title="Claim ID not available for this record" aria-label="View Details: claim ID not available"><Icon name="eye" /></button>
                    : <button className="btn sec sm ic-btn" onClick={() => go(`claims/${id}`)} title="View Details" aria-label={`View details of claim ${id}`}><Icon name="eye" /></button>;
                }}
                empty={<EmptyState icon="search" title="No claims found for the selected search criteria."
                  sub="Check the filters, remove some of them, or choose All policies."
                  action={<button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button>} />} />
            </div>
          </div>
        )}
        {!busy && !last && (
          <div className="card"><EmptyState icon="file" title="Search for claims"
            sub="Choose a policy or All policies, add filters if needed, and select Search." /></div>
        )}
      </section>
    </>
  );
}
