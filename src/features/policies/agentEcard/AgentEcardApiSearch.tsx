/*
 * E-Card Search for the Retail Agent in API mode, powered by the Agent E-Card Search API.
 * Policies: login response master data (value = policy ID). agentCode: login `permittedPolicy`.
 * One search criterion at a time; the other two are sent as "". Each row has View E-Card (Family E-Card
 * API). Download E-Card is pending the backend contract for obtaining `ecardDownloadUrl`.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuthed, usePolicyMaster } from '../../../auth/session';
import { DataTable, type Col } from '../../../components/ui/DataTable';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState, Field } from '../../../components/ui/basics';
import { monDate, v } from '../../../lib/format';
import { usePersisted } from '../../../lib/persist';
import { useBusy } from '../../../lib/useAsync';
import { ViewEcardButton } from './FamilyMembers';
import { EcardPdfActions } from './EcardPdf';
import { ApiError } from '../../../services/http';
import {
  buildEcardRequest, CRITERIA, policyOptions, policyStrFor, searchAgentCards,
  type Criterion, type EcardRecord, type EcardSearchRequest,
} from '../../../services/ecardSearch';

type Vals = Record<Criterion, string>;
const EMPTY: Vals = { empName: '', policyNo: '', ghCardId: '' };
interface LastSearch { req: EcardSearchRequest; criterion: Criterion; value: string; policyLabel: string }
interface Saved { pol: string; vals: Vals; last: LastSearch | null; res: EcardRecord[] | null; err: string | null }
const INIT: Saved = { pol: '', vals: EMPTY, last: null, res: null, err: null };

const labelOf = (k: Criterion) => CRITERIA.find(c => c.k === k)!.l;
/** Fields holding text (ignoring surrounding spaces). */
const activeOf = (vals: Vals) => CRITERIA.map(c => c.k).filter(k => vals[k].trim() !== '');

const COLS: Col<EcardRecord>[] = [
  { k: 'n', l: 'S.No.', sort: false, f: (_r, i) => i + 1 },
  { k: 'insuredName', l: 'Insured Name', cls: 'mw' },
  { k: 'cardId', l: 'GH Card ID', cls: 'nw', f: r => (r.cardId ? <b className="ec-card">{r.cardId}</b> : '-') },
  { k: 'ipid', l: 'IPID', cls: 'nw' },
  { k: 'empId', l: 'Employee ID', cls: 'nw' },
  { k: 'familyId', l: 'Family ID', cls: 'nw' },
  { k: 'age', l: 'Age', r: true, s: r => (r.age !== null && r.age !== '' && !isNaN(Number(r.age)) ? Number(r.age) : -1) },
  { k: 'gender', l: 'Gender' },
  { k: 'relationship', l: 'Relationship', f: r => (r.relationship ? <span className={`badge ${r.relationship === 'SELF' ? 'info' : 'draft'} plain`}>{r.relationship}</span> : '-') },
  { k: 'dob', l: 'Date of Birth', cls: 'nw', f: r => monDate(r.dob) },
  { k: 'doj', l: 'Date of Joining', cls: 'nw', f: r => monDate(r.doj) },
  { k: 'dol', l: 'Date of Leaving', cls: 'nw', f: r => monDate(r.dol) },
  { k: 'policyHolderName', l: 'Policy Holder', cls: 'mw' },
  { k: 'policyNo', l: 'Policy Number', cls: 'nw' },
  { k: 'policyFrom', l: 'Policy Start Date', cls: 'nw', f: r => monDate(r.policyFrom) },
  { k: 'policyTo', l: 'Policy End Date', cls: 'nw', f: r => monDate(r.policyTo) },
  { k: 'grade', l: 'Grade', cls: 'mw' },
  { k: 'plantName', l: 'Plant Name', f: r => v(r.plantName) },
];

export function AgentEcardApiSearch() {
  const { account, go } = useAuthed();
  const agentCode = account?.permittedPolicy ?? '';
  const master = usePolicyMaster();
  const options = useMemo(() => policyOptions(master), [master]);
  const [saved, setSaved] = usePersisted<Saved>('ec.api', INIT);
  const [formErr, setFormErr] = useState('');
  const [busy, runBusy] = useBusy();
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const refs = useRef<Partial<Record<Criterion, HTMLInputElement | null>>>({});

  // A remembered selection that is no longer in the policy master falls back to All policies.
  const pol = options.some(o => o.id === saved.pol) ? saved.pol : '';
  const active = activeOf(saved.vals);
  const current: Criterion | null = active.length === 1 ? active[0] : null;
  const update = (p: Partial<Saved>) => setSaved(s => ({ ...s, ...p }));

  const send = async (last: LastSearch) => {
    update({ last, res: null, err: null });
    try {
      const r = await runBusy(() => searchAgentCards(last.req));
      if (mounted.current) update({ res: r.data });
    } catch (e) {
      if (!mounted.current) return; // left the screen (or signed out): drop the late response
      if (e instanceof ApiError && e.status === 401) return; // central sign-out handles it
      update({ err: e instanceof ApiError ? e.message : 'The e-card search could not be completed. Please try again.' });
    }
  };

  const search = (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (!agentCode) { setFormErr('Your agent code is not available in this session. Please sign out and sign in again.'); return; }
    if (!options.length) { setFormErr('No policies are available for your account, so a search cannot be made.'); return; }
    if (!current) { setFormErr('Enter an employee name, policy number or GH card ID.'); refs.current.empName?.focus(); return; }
    setFormErr('');
    const value = saved.vals[current];
    const policyLabel = pol ? options.find(o => o.id === pol)!.label : `All policies (${options.length})`;
    void send({ req: buildEcardRequest(policyStrFor(pol, options), current, value, agentCode), criterion: current, value: value.trim(), policyLabel });
  };

  // Same convention as the existing e-card search: Clear resets the whole form (policy back to All) and the results.
  const clear = () => { setFormErr(''); setSaved(INIT); };
  const clearField = (k: Criterion) => { setFormErr(''); update({ vals: { ...saved.vals, [k]: '' } }); setTimeout(() => refs.current[k]?.focus(), 0); };
  const modify = () => {
    const k = saved.last?.criterion ?? current ?? 'empName';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => refs.current[k]?.focus(), 250);
  };

  const last = saved.last;
  return (
    <>
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button className="linkbtn" onClick={() => go('dashboard')}>Dashboard</button><span aria-hidden="true">/</span><span aria-current="page">E-Card Search</span>
      </nav>
      <div className="ph"><div><h1>E-Card Search</h1><p>Search and retrieve insured member E-Card information.</p></div></div>

      <form className="card mb16 ec-form" onSubmit={search} noValidate aria-describedby="ec-rule">
        <div className="card-h">
          <div className="row gap8" style={{ alignItems: 'center' }}>
            <span className="kpi-i pd-ic" aria-hidden="true"><Icon name="search" /></span>
            <div><h2>Search members</h2><div className="small muted" id="ec-rule">Choose policies, then search by <b>one</b> of employee name, policy number or GH card ID.</div></div>
          </div>
          {current && (
            <span className="chip" aria-live="polite">Searching by {labelOf(current)}
              <button type="button" aria-label={`Clear ${labelOf(current)}`} onClick={() => clearField(current)}><Icon name="x" /></button></span>
          )}
        </div>
        <div className="card-b">
          <div className="ec-grid">
            <Field id="ec-pol" label="Policy" cls="ec-pol" hint={options.length ? `${options.length} ${options.length === 1 ? 'policy' : 'policies'} from your sign-in` : undefined}>
              <select className="sel" id="ec-pol" value={pol} onChange={e => update({ pol: e.target.value })} disabled={!options.length}>
                <option value="">{options.length ? `All policies (${options.length})` : 'No policies available'}</option>
                {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
            {CRITERIA.map(c => {
              const locked = !!current && current !== c.k;
              return (
                <Field key={c.k} id={`ec-${c.k}`} label={c.l} cls={current === c.k ? 'ec-on' : undefined}
                  hint={locked ? `Clear ${labelOf(current!).toLowerCase()} to use this field.` : undefined}>
                  <input ref={el => { refs.current[c.k] = el; }} id={`ec-${c.k}`} className="inp" value={saved.vals[c.k]} placeholder={locked ? '' : c.ph}
                    disabled={locked} autoComplete="off" spellCheck={false}
                    onChange={e => { setFormErr(''); update({ vals: { ...saved.vals, [c.k]: e.target.value } }); }} />
                </Field>
              );
            })}
          </div>
          {formErr && <div className="alert err mt16" role="alert"><Icon name="alert" /><div>{formErr}</div></div>}
          <div className="fbar">
            <button type="button" className="btn sec" onClick={clear} disabled={busy}><Icon name="x" /> Clear</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}><Icon name="search" /> {busy ? 'Searching' : 'Search'}</button>
          </div>
        </div>
      </form>

      <section aria-label="Search results" aria-live="polite">
        {busy && (
          <div className="card" aria-busy="true" aria-label="Searching">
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
              <div><h2>{saved.res.length} {saved.res.length === 1 ? 'record' : 'records'} found</h2>
                <div className="row wrap gap8 mt8">
                  <span className="chip">Policy: {last.policyLabel}</span>
                  <span className="chip">{labelOf(last.criterion)}: {last.value}</span>
                </div></div>
              <button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button>
            </div>
            <div className="card-b flush">
              <DataTable rows={saved.res} cols={COLS} size={10} rowKey={(r, i) => `${r.cardId ?? 'none'}#${i}`}
                actions={r => <><ViewEcardButton r={r} /><EcardPdfActions cardId={r.cardId} name={r.insuredName} /></>}
                empty={<EmptyState icon="search" title="No E-Card records found for the selected search criteria."
                  sub="Check the spelling, try another field, or choose All policies."
                  action={<button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button>} />} />
            </div>
          </div>
        )}
        {!busy && !last && (
          <div className="card"><EmptyState icon="card" title="Search for a member's E-Card"
            sub="Enter an employee name, policy number or GH card ID above to see matching insured members." /></div>
        )}
      </section>
    </>
  );
}
