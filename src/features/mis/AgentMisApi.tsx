/*
 * Download MIS for the Retail Agent in API mode.
 *   Claims report:      POST MISService/agentMIS, run on Search only.
 *   Communication log:  POST MISService/agentCommDashBoard, loaded once per session with every filter empty
 *                       (the sample request); it is not tied to the claims filters until that is confirmed.
 * The two sections keep separate loading / error / retry state, so one failing never blocks the other.
 * agentCode = login permittedPolicy. Option lists come from config/misOptions (empty until master data exists).
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useAuthed } from '../../auth/session';
import { MIS_OPTIONS } from '../../config/misOptions';
import { DataTable, type Col } from '../../components/ui/DataTable';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, Field, InlineError } from '../../components/ui/basics';
import { ModalBody, useCsvExport, useModal } from '../../components/ui/overlays';
import { apiDate, exportCSV, inr, monDate } from '../../lib/format';
import { useKeyedLoad } from '../../lib/keyedLoader';
import { usePersisted } from '../../lib/persist';
import { useBusy } from '../../lib/useAsync';
import { ApiError } from '../../services/http';
import {
  commLogLoader, countOf, emptyMisRequest, getAgentMis, toMisDate,
  type AgentCommunicationRecord, type AgentMISRecord, type AgentMISRequest,
} from '../../services/agentMisApi';

/* ---------------- Field labels and grouping (spec groups A to F) ---------------- */
type Kind = 'amt' | 'date' | 'text' | 'long';
const GROUPS: { title: string; icon: string; fields: [string, string, Kind?][] }[] = [
  { title: 'Claim information', icon: 'file', fields: [
    ['ccn_NO', 'Claim number'], ['insurer_CLAIM_NO', 'Insurer claim number'], ['claim_TYPE', 'Claim type'], ['status', 'Claim status'],
    ['statusid', 'Status ID'], ['claim_TAT', 'Claim TAT'], ['intimation_DATE', 'Intimation date', 'date'], ['query_RAISED_DATE', 'Query raised date', 'date'],
    ['query_RECEIVED_DATE', 'Query received date', 'date'], ['first_REMINDER', 'First reminder', 'date'], ['second_REMINDER', 'Second reminder', 'date'],
    ['final_REMINDER', 'Final reminder', 'date']] },
  { title: 'Insured and policy information', icon: 'user', fields: [
    ['claimant_NAME', 'Claimant name'], ['employee_NAME', 'Employee name'], ['cardid', 'Card ID'], ['relation', 'Relationship'], ['age', 'Age'],
    ['gender', 'Gender'], ['date_OF_BIRTH', 'Date of birth', 'date'], ['policyholdername', 'Policy holder'], ['companyname', 'Company name'],
    ['policyno', 'Policy number'], ['policy_FROM_DATE', 'Policy from date', 'date'], ['policy_TO_DATE', 'Policy to date', 'date'],
    ['suminsured', 'Sum insured', 'amt'], ['insurer', 'Insurer'], ['intermediary_NAME', 'Intermediary name'], ['ro_NAME', 'RO name'], ['do_NAME', 'DO name']] },
  { title: 'Hospital and treatment', icon: 'hospital', fields: [
    ['hospital_NAME', 'Hospital name'], ['hospital_ID', 'Hospital ID'], ['hospital_CITY', 'Hospital city'], ['hospital_STATE', 'Hospital state'],
    ['network_TYPE', 'Network type'], ['doa', 'Date of admission', 'date'], ['dod', 'Date of discharge', 'date'], ['no_OF_DAYS_ADMISSION', 'Days of admission'],
    ['diagnosis', 'Diagnosis', 'long'], ['disease_CATEGORY', 'Disease category', 'long'], ['icd_CODE', 'ICD code'], ['plan_OF_TREATMENT', 'Plan of treatment'],
    ['procedure_CODE', 'Procedure code']] },
  { title: 'Claim amount and settlement', icon: 'rupee', fields: [
    ['claimed_AMOUNT', 'Claimed amount', 'amt'], ['total_APPROVED_AMOUNT', 'Total approved amount', 'amt'], ['settled_AMOUNT', 'Settled amount', 'amt'],
    ['reserve_AMOUNT', 'Reserve amount', 'amt'], ['amount_DEDUCTED', 'Amount deducted', 'amt'], ['copay_AMOUNT', 'Co-pay amount', 'amt'],
    ['reauth_AMOUNT', 'Re-authorisation amount', 'amt'], ['authorization_DATE', 'Authorisation date', 'date'], ['reauth_DATE', 'Re-authorisation date', 'date'],
    ['payment_TRANSACTION_DATE', 'Payment transaction date', 'date'], ['trasaction_NO', 'Transaction number'], ['processing_COMPLETION', 'Processing completion', 'date'],
    ['bill_RECEIVED_DATE', 'Bill received date', 'date']] },
  { title: 'Expense breakdown', icon: 'clip', fields: [
    ['room_RENT', 'Room rent', 'amt'], ['room_PAID', 'Room paid', 'amt'], ['room_DEDUCTION', 'Room deduction', 'amt'],
    ['professional_FEES', 'Professional fees', 'amt'], ['professional_PAID', 'Professional paid', 'amt'], ['professional_DEDUCTION', 'Professional deduction', 'amt'],
    ['investigation_CHARGES', 'Investigation charges', 'amt'], ['investigation_CHARGES_PAID', 'Investigation charges paid', 'amt'],
    ['investigation_CHARGES_DEDCUTION', 'Investigation charges deduction', 'amt'], ['pharmacy_CHARGES', 'Pharmacy charges', 'amt'],
    ['pharmacy_CHARGES_PAID', 'Pharmacy charges paid', 'amt'], ['pharmacy_CHARGES_DEDCUTION', 'Pharmacy charges deduction', 'amt'],
    ['operation_THEATRE_CHARGES', 'Operation theatre charges', 'amt'], ['operation_THEATRE_PAID', 'Operation theatre paid', 'amt'],
    ['operation_THEATRE_DEDUCTION', 'Operation theatre deduction', 'amt'], ['other_CHARGES', 'Other charges', 'amt'], ['others_PAID', 'Others paid', 'amt'],
    ['others_DEDCUTION', 'Others deduction', 'amt'], ['hosp_DISCOUNT', 'Hospital discount', 'amt']] },
  { title: 'Remarks', icon: 'edit', fields: [
    ['deficiency_REMARKS', 'Deficiency remarks', 'long'], ['deducted_REMARKS', 'Deduction remarks', 'long'], ['denial_REMARKS', 'Denial remarks', 'long']] },
];
const KNOWN = new Map(GROUPS.flatMap(g => g.fields.map(f => [f[0], f] as const)));
/** Heading for a field the grouping does not list ("some_FIELD_name" -> "Some field name"). */
const labelFor = (k: string) => KNOWN.get(k)?.[1] ?? (k.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase()) || k);

const raw = (x: unknown): string | null => (x === null || x === undefined || String(x).trim() === '' ? null : typeof x === 'object' ? JSON.stringify(x) : String(x));
/** Amount: numeric strings as INR, anything else shown as returned. Never turns missing into 0. */
const amt = (x: unknown) => { const s = raw(x); return s === null ? '-' : isNaN(Number(s.trim())) ? s : inr(Number(s.trim())); };
/** "12-JAN-2026" or "2026-01-28 00:00:00" as DD-Mon-YYYY; other shapes (e.g. "25-DEC-25") as returned. */
const date = (x: unknown) => { const s = raw(x); return s === null ? '-' : /^\d{4}-\d{2}-\d{2}/.test(s.trim()) ? apiDate(s) : monDate(s); };
const show = (x: unknown, kind: Kind = 'text'): ReactNode => (kind === 'amt' ? amt(x) : kind === 'date' ? date(x) : raw(x) ?? '-');
const amtSort = (x: unknown) => { const s = raw(x); return s !== null && !isNaN(Number(s)) ? Number(s) : -Infinity; };

/** Every field returned across the records: grouped fields first (spec order), then any others in arrival order. */
function allKeys(rows: AgentMISRecord[]): string[] {
  const seen = new Set<string>();
  rows.forEach(r => Object.keys(r).forEach(k => seen.add(k)));
  const grouped = [...KNOWN.keys()].filter(k => seen.has(k));
  return [...grouped, ...[...seen].filter(k => !KNOWN.has(k))];
}

function RecordDetail({ r }: { r: AgentMISRecord }) {
  const others = Object.keys(r).filter(k => !KNOWN.has(k));
  const block = (title: string, icon: string, fields: [string, string, Kind?][]) => (
    <section key={title} className="mis-dg" aria-label={title}>
      <h3 className="sec-t"><Icon name={icon} /> {title}</h3>
      <dl className="mis-dl">
        {fields.map(([k, l, kind]) => (
          <div key={k} className={kind === 'long' ? 'wide' : undefined}>
            <dt>{l}</dt>
            <dd className={kind === 'long' ? 'mis-long' : kind === 'amt' ? 'num' : undefined}>{show(r[k], kind)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
  return (
    <ModalBody>
      {GROUPS.map(g => block(g.title, g.icon, g.fields))}
      {others.length > 0 && block('Other fields', 'info', others.map(k => [k, labelFor(k), 'long']))}
    </ModalBody>
  );
}

/* ---------------- Filters ---------------- */
interface Vals {
  fromDate: string; toDate: string; claimId: string; claimType: string; claimStatus: string[]; mobileNo: string; email: string;
  letterName: string; doa: string; dod: string; insuredId: string; hospitalId: string; procudures: string; type: string;
}
const EMPTY: Vals = { fromDate: '', toDate: '', claimId: '', claimType: '', claimStatus: [], mobileNo: '', email: '', letterName: '', doa: '', dod: '', insuredId: '', hospitalId: '', procudures: '', type: '' };
type ErrKey = 'fromDate' | 'toDate' | 'mobileNo' | 'email' | 'type' | 'doa' | 'dod';
interface Last { req: AgentMISRequest; chips: [string, string][] }
interface Saved { vals: Vals; last: Last | null; res: AgentMISRecord[] | null; err: string | null }
const INIT: Saved = { vals: EMPTY, last: null, res: null, err: null };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const optLabel = <V,>(list: { value: V; label: string }[], val: V) => list.find(o => o.value === val)?.label;

function StatusIds({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const [text, setText] = useState('');
  const add = (s: string) => {
    const next = s.split(',').map(x => x.trim()).filter(Boolean).filter(x => !ids.includes(x));
    if (next.length) onChange([...ids, ...new Set(next)]);
    setText('');
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); }
    else if (e.key === 'Backspace' && !text && ids.length) onChange(ids.slice(0, -1));
  };
  return (
    <div className="mis-ids">
      {ids.map(id => (
        <span key={id} className="chip">{id}
          <button type="button" className="mis-x" aria-label={`Remove status ${id}`} onClick={() => onChange(ids.filter(x => x !== id))}><Icon name="x" /></button>
        </span>
      ))}
      <input id="mis-claimStatus" className="inp" value={text} placeholder={ids.length ? 'Add another ID' : 'Type a status ID, then Enter'}
        autoComplete="off" onChange={e => setText(e.target.value)} onKeyDown={key} onBlur={() => text.trim() && add(text)} />
    </div>
  );
}

function StatusChecks({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="mis-checks" role="group" aria-label="Claim status">
      {MIS_OPTIONS.claimStatus.map(o => (
        <label key={o.value} className="chk"><input type="checkbox" checked={ids.includes(o.value)}
          onChange={e => onChange(e.target.checked ? [...ids, o.value] : ids.filter(x => x !== o.value))} /> {o.label}</label>
      ))}
    </div>
  );
}

/* ---------------- Claims report ---------------- */
function ClaimsReport({ agentCode }: { agentCode: string }) {
  const [saved, setSaved] = usePersisted<Saved>('mis.api', INIT);
  const [errs, setErrs] = useState<Partial<Record<ErrKey, string>>>({});
  const [formErr, setFormErr] = useState('');
  const [busy, runBusy] = useBusy();
  const modal = useModal();
  const csvExport = useCsvExport();
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const vals = saved.vals;
  const update = (p: Partial<Saved>) => setSaved(s => ({ ...s, ...p }));
  const set = <K extends keyof Vals>(k: K, x: Vals[K]) => {
    setFormErr(''); setErrs(e => ({ ...e, [k]: undefined, ...(k === 'fromDate' || k === 'toDate' ? { fromDate: undefined, toDate: undefined } : {}) }));
    update({ vals: { ...vals, [k]: x } });
  };

  const inFlight = useRef(false); // blocks a second submit made before the busy state re-renders
  const send = async (last: Last) => {
    if (inFlight.current) return;
    inFlight.current = true;
    update({ last, res: null, err: null });
    try {
      const r = await runBusy(() => getAgentMis(last.req));
      if (mounted.current) update({ res: r.data });
    } catch (e) {
      if (!mounted.current) return;
      if (e instanceof ApiError && e.status === 401) return; // central sign-out
      update({ err: e instanceof ApiError ? e.message : 'The claims report could not be loaded. Please try again.' });
    } finally { inFlight.current = false; }
  };

  const search = (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (!agentCode) { setFormErr('Your agent code is not available in this session. Please sign out and sign in again.'); return; }
    const t = { ...vals, claimId: vals.claimId.trim(), mobileNo: vals.mobileNo.trim(), email: vals.email.trim(), letterName: vals.letterName.trim(),
      insuredId: vals.insuredId.trim(), hospitalId: vals.hospitalId.trim(), procudures: vals.procudures.trim(), claimType: vals.claimType.trim(), type: vals.type.trim() };
    const er: Partial<Record<ErrKey, string>> = {};
    (['fromDate', 'toDate', 'doa', 'dod'] as const).forEach(k => { if (t[k] && !ISO.test(t[k])) er[k] = 'Enter a valid date.'; });
    if (!er.fromDate && !er.toDate && t.fromDate && t.toDate && t.fromDate > t.toDate) er.toDate = 'To date cannot be earlier than From date.';
    if (t.mobileNo && (!/^\d+$/.test(t.mobileNo) || !Number.isSafeInteger(Number(t.mobileNo)))) er.mobileNo = 'Enter digits only.';
    if (t.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email)) er.email = 'Enter a valid email address.';
    if (t.type && !/^\d+$/.test(t.type)) er.type = 'Type must be a whole number.';
    setErrs(er);
    const first = (Object.keys(er) as ErrKey[])[0];
    if (first) { document.getElementById(`mis-${first}`)?.focus(); return; }
    setFormErr('');
    const req: AgentMISRequest = {
      ...emptyMisRequest(agentCode),
      letterName: t.letterName, type: t.type ? Number(t.type) : 0, mobileNo: t.mobileNo ? Number(t.mobileNo) : 0, email: t.email,
      claimId: t.claimId, doa: toMisDate(t.doa), dod: toMisDate(t.dod), insuredId: t.insuredId, fromDate: toMisDate(t.fromDate), toDate: toMisDate(t.toDate),
      claimType: t.claimType, claimStatus: t.claimStatus.join(','), hospitalId: t.hospitalId, procudures: t.procudures,
    };
    const chips: [string, string][] = [];
    if (req.fromDate || req.toDate) chips.push(['Period', `${monDate(req.fromDate) === '-' ? 'any' : monDate(req.fromDate)} to ${monDate(req.toDate) === '-' ? 'any' : monDate(req.toDate)}`]);
    if (req.claimId) chips.push(['Claim ID', req.claimId]);
    if (req.claimType) chips.push(['Claim type', optLabel(MIS_OPTIONS.claimType, req.claimType) ?? req.claimType]);
    if (t.claimStatus.length) chips.push(['Claim status', t.claimStatus.map(s => optLabel(MIS_OPTIONS.claimStatus, s) ?? s).join(', ')]);
    if (t.mobileNo) chips.push(['Mobile', t.mobileNo]);
    if (req.email) chips.push(['Email', req.email]);
    if (req.letterName) chips.push(['Letter', req.letterName]);
    if (req.doa) chips.push(['Admission', monDate(req.doa)]);
    if (req.dod) chips.push(['Discharge', monDate(req.dod)]);
    if (req.insuredId) chips.push(['Insured ID', req.insuredId]);
    if (req.hospitalId) chips.push(['Hospital', optLabel(MIS_OPTIONS.hospital, req.hospitalId) ?? req.hospitalId]);
    if (req.procudures) chips.push(['Procedures', req.procudures]);
    if (t.type) chips.push(['Type', optLabel(MIS_OPTIONS.type, req.type) ?? t.type]);
    void send({ req, chips });
  };

  // No default date range or status selection has been approved, so Reset clears everything.
  const reset = () => { setErrs({}); setFormErr(''); setSaved(INIT); };
  const modify = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => document.getElementById('mis-fromDate')?.focus(), 250); };

  const rows = saved.res;
  const download = () => {
    if (!rows?.length) return;
    const keys = allKeys(rows);
    const csv = exportCSV(keys.map(k => [k, labelFor(k)] as [string, string]), rows.map(r => Object.fromEntries(keys.map(k => [k, raw(r[k]) ?? '']))));
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    csvExport('Claims MIS report', csv, rows.length, `Claims_MIS_Report_${stamp}`);
  };
  const view = (r: AgentMISRecord) => modal.open({
    title: `Claim ${raw(r.ccn_NO) ?? ''}`.trim(), sub: [raw(r.claimant_NAME), raw(r.status)].filter(Boolean).join(' · ') || undefined,
    drawer: true, size: 'wide', render: () => <RecordDetail r={r} />,
  });

  const cols: Col<AgentMISRecord>[] = [
    { k: 'ccn_NO', l: 'Claim Number', cls: 'nw', f: r => (raw(r.ccn_NO) ? <b className="ec-card">{raw(r.ccn_NO)}</b> : '-') },
    { k: 'claimant_NAME', l: 'Claimant Name', cls: 'mw', f: r => show(r.claimant_NAME) },
    { k: 'employee_NAME', l: 'Employee Name', cls: 'mw', f: r => show(r.employee_NAME) },
    { k: 'cardid', l: 'Card ID', cls: 'nw', f: r => show(r.cardid) },
    { k: 'policyno', l: 'Policy Number', cls: 'nw', f: r => show(r.policyno) },
    { k: 'policyholdername', l: 'Policy Holder', cls: 'mw', f: r => show(r.policyholdername) },
    { k: 'claim_TYPE', l: 'Claim Type', f: r => show(r.claim_TYPE) },
    { k: 'status', l: 'Claim Status', f: r => (raw(r.status) ? <Badge s={raw(r.status)!} /> : '-') },
    { k: 'hospital_NAME', l: 'Hospital Name', cls: 'mw', f: r => show(r.hospital_NAME) },
    { k: 'hospital_CITY', l: 'Hospital City', f: r => show(r.hospital_CITY) },
    { k: 'doa', l: 'Date of Admission', cls: 'nw', f: r => date(r.doa) },
    { k: 'dod', l: 'Date of Discharge', cls: 'nw', f: r => date(r.dod) },
    { k: 'claimed_AMOUNT', l: 'Claimed Amount', r: true, cls: 'nw', f: r => amt(r.claimed_AMOUNT), s: r => amtSort(r.claimed_AMOUNT) },
    { k: 'total_APPROVED_AMOUNT', l: 'Approved Amount', r: true, cls: 'nw', f: r => amt(r.total_APPROVED_AMOUNT), s: r => amtSort(r.total_APPROVED_AMOUNT) },
    { k: 'settled_AMOUNT', l: 'Settled Amount', r: true, cls: 'nw', f: r => amt(r.settled_AMOUNT), s: r => amtSort(r.settled_AMOUNT) },
  ];

  const err = (k: ErrKey) => errs[k];
  const dateField = (k: 'fromDate' | 'toDate' | 'doa' | 'dod', l: string) => (
    <Field id={`mis-${k}`} label={l} error={err(k)}>
      <input type="date" id={`mis-${k}`} className={`inp ${err(k) ? 'bad' : ''}`} value={vals[k]} max="9999-12-31"
        aria-invalid={!!err(k)} aria-describedby={err(k) ? `mis-${k}-e` : undefined} onChange={e => set(k, e.target.value)} />
    </Field>
  );
  const text = (k: 'claimId' | 'email' | 'letterName' | 'insuredId' | 'hospitalId' | 'procudures' | 'mobileNo' | 'claimType' | 'type', l: string, ph: string, mode?: 'numeric' | 'email') => (
    <Field id={`mis-${k}`} label={l} error={err(k as ErrKey)}>
      <input id={`mis-${k}`} className={`inp ${err(k as ErrKey) ? 'bad' : ''}`} value={vals[k]} placeholder={ph} inputMode={mode} type={mode === 'email' ? 'email' : 'text'}
        autoComplete="off" spellCheck={false} aria-invalid={!!err(k as ErrKey)} aria-describedby={err(k as ErrKey) ? `mis-${k}-e` : undefined}
        onChange={e => set(k, e.target.value)} />
    </Field>
  );
  const select = (k: 'claimType' | 'hospitalId', l: string, list: { value: string; label: string }[]) => (
    <Field id={`mis-${k}`} label={l}>
      <select id={`mis-${k}`} className="sel" value={vals[k]} onChange={e => set(k, e.target.value)}>
        <option value="">All</option>{list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );

  return (
    <>
      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h">
          <div className="row gap8" style={{ alignItems: 'center' }}>
            <span className="kpi-i pd-ic" aria-hidden="true"><Icon name="sliders" /></span>
            <div><h2>Claims report filters</h2><div className="small muted">Add the filters you need. Empty filters are sent empty and do not narrow the report.</div></div>
          </div>
        </div>
        <div className="card-b">
          <div className="cl-grid">
            {dateField('fromDate', 'From date')}
            {dateField('toDate', 'To date')}
            {text('claimId', 'Claim ID', 'e.g. 1404012851332')}
            {MIS_OPTIONS.claimType.length ? select('claimType', 'Claim type', MIS_OPTIONS.claimType) : text('claimType', 'Claim type', 'Claim type value')}
            <Field id="mis-claimStatus" label="Claim status" cls="mis-span2"
              hint={MIS_OPTIONS.claimStatus.length ? 'Select one or more statuses.' : 'Status IDs, sent comma-separated. Leave empty for no status filter.'}>
              {MIS_OPTIONS.claimStatus.length
                ? <StatusChecks ids={vals.claimStatus} onChange={ids => set('claimStatus', ids)} />
                : <StatusIds ids={vals.claimStatus} onChange={ids => set('claimStatus', ids)} />}
            </Field>
            {text('mobileNo', 'Mobile number', 'Digits only', 'numeric')}
            {text('email', 'Email', 'name@example.com', 'email')}
            {text('letterName', 'Letter name', 'Letter name')}
            {dateField('doa', 'Date of admission')}
            {dateField('dod', 'Date of discharge')}
            {text('insuredId', 'Insured ID', 'Insured ID')}
            {MIS_OPTIONS.hospital.length ? select('hospitalId', 'Hospital', MIS_OPTIONS.hospital) : text('hospitalId', 'Hospital', 'Hospital ID')}
            {text('procudures', 'Procedures', 'Procedure')}
            {MIS_OPTIONS.type.length ? (
              <Field id="mis-type" label="Type">
                <select id="mis-type" className="sel" value={vals.type} onChange={e => set('type', e.target.value)}>
                  <option value="">All</option>{MIS_OPTIONS.type.map(o => <option key={o.value} value={String(o.value)}>{o.label}</option>)}
                </select>
              </Field>
            ) : text('type', 'Type', 'Numeric type', 'numeric')}
          </div>
          {formErr && <div className="alert err mt16" role="alert"><Icon name="alert" /><div>{formErr}</div></div>}
          <div className="fbar">
            <button type="button" className="btn sec" onClick={reset} disabled={busy}><Icon name="refresh" /> Reset</button>
            <button type="button" className="btn sec" onClick={download} disabled={busy || !rows?.length}
              title={rows?.length ? 'Download the current results as CSV' : 'Search first; there is nothing to download yet'}><Icon name="download" /> Download report</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}><Icon name="search" /> {busy ? 'Searching' : 'Search'}</button>
          </div>
        </div>
      </form>

      <section aria-label="Claims report results" aria-live="polite">
        {busy && (
          <div className="card" aria-busy="true" aria-label="Loading claims report">
            <div className="card-h"><div className="sk" style={{ width: 220, height: 18 }} /></div>
            <div className="card-b skrow">{Array.from({ length: 6 }, (_, i) => <div key={i} className="sk" style={{ width: `${94 - (i % 3) * 8}%`, height: 18 }} />)}</div>
          </div>
        )}
        {!busy && saved.err && saved.last && (
          <div className="card"><EmptyState icon="alert" title="Could not load the claims report" sub={saved.err}
            action={<div className="row wrap gap8" style={{ justifyContent: 'center' }}>
              <button className="btn sec sm" onClick={() => void send(saved.last!)}><Icon name="refresh" /> Retry</button>
              <button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify filters</button></div>} /></div>
        )}
        {!busy && rows && saved.last && (
          <div className="card">
            <div className="card-h">
              <div><h2>{rows.length} {rows.length === 1 ? 'claim' : 'claims'} in the report</h2>
                <div className="row wrap gap8 mt8">
                  {saved.last.chips.length ? saved.last.chips.map(([l, x]) => <span key={l} className="chip">{l}: {x}</span>) : <span className="chip">No filters</span>}
                </div></div>
              <div className="row wrap gap8">
                <button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify filters</button>
                <button className="btn sec sm" onClick={download} disabled={!rows.length}><Icon name="download" /> Download report</button>
              </div>
            </div>
            <div className="card-b flush">
              <DataTable rows={rows} cols={cols} size={10} rowKey={(r, i) => `${raw(r.ccn_NO) ?? 'none'}#${i}`}
                actions={r => <button className="btn sec sm" onClick={() => view(r)} aria-label={`View details of claim ${raw(r.ccn_NO) ?? ''}`}><Icon name="eye" /> View Details</button>}
                empty={<EmptyState icon="search" title="No claims match these filters."
                  sub="Remove some filters or widen the date range, then search again."
                  action={<button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify filters</button>} />} />
            </div>
          </div>
        )}
        {!busy && !saved.last && (
          <div className="card"><EmptyState icon="file" title="Build your claims report"
            sub="Choose the filters you need and select Search. You can then download the results." /></div>
        )}
      </section>
    </>
  );
}

/* ---------------- Communication log ---------------- */
function CommunicationLog({ agentCode }: { agentCode: string }) {
  const { status, data, err, retry } = useKeyedLoad(commLogLoader, agentCode || null,
    e => (e instanceof ApiError ? e.message : 'The communication log could not be loaded. Please try again.'));
  const rows: AgentCommunicationRecord[] = data?.data ?? [];
  const stats = useMemo(() => {
    const sms = rows.map(r => countOf(r.smscount)), mail = rows.map(r => countOf(r.mailcount));
    const sum = (xs: (number | null)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);
    return { sms, mail, tSms: sum(sms), tMail: sum(mail), gaps: sms.filter(x => x === null).length + mail.filter(x => x === null).length,
      max: Math.max(1, ...sms.map(x => x ?? 0), ...mail.map(x => x ?? 0)) };
  }, [rows]);
  const fmt = (n: number | null, rawVal: string | null) => (n === null ? (raw(rawVal) ?? '-') : n.toLocaleString('en-IN'));
  const loading = status === 'loading' && !data;

  const refresh = (
    <button className="btn sec sm" onClick={retry} disabled={status === 'loading' || !agentCode} aria-busy={status === 'loading'}>
      <Icon name="refresh" /> {status === 'loading' ? 'Refreshing' : 'Refresh'}
    </button>
  );
  return (
    <section className="card" aria-label="Communication log" aria-live="polite">
      <div className="card-h">
        <div className="row gap8" style={{ alignItems: 'center' }}>
          <span className="kpi-i pd-ic" aria-hidden="true"><Icon name="send" /></span>
          <div><h2>Communication log</h2><div className="small muted">SMS and email counts by claim status, for all your claims.</div></div>
        </div>
        {refresh}
      </div>
      {!agentCode ? (
        <div className="card-b"><div className="alert err"><Icon name="alert" /><div>Your agent code is not available in this session. Please sign out and sign in again.</div></div></div>
      ) : loading ? (
        <div className="card-b skrow" aria-busy="true" aria-label="Loading communication log">
          <div className="mis-kpis">{[0, 1].map(i => <div key={i} className="sk" style={{ height: 76 }} />)}</div>
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="sk" style={{ width: `${90 - i * 8}%`, height: 16 }} />)}
        </div>
      ) : status === 'error' ? (
        <div className="card-b"><InlineError msg={err || 'The communication log could not be loaded. Please try again.'} onRetry={retry} /></div>
      ) : !rows.length ? (
        <div className="card-b"><EmptyState icon="mail" title="No communication counts were returned." sub="There is nothing to show for your account yet." /></div>
      ) : (
        <>
          <div className="card-b">
            <div className="mis-kpis">
              <div className="card kpi" style={{ boxShadow: 'none' }}><div className="kpi-i"><Icon name="phone" size="l" /></div>
                <div><div className="kpi-l">Total SMS <span className="small">(calculated)</span></div><div className="kpi-v">{stats.tSms.toLocaleString('en-IN')}</div></div></div>
              <div className="card kpi" style={{ boxShadow: 'none' }}><div className="kpi-i ok"><Icon name="mail" size="l" /></div>
                <div><div className="kpi-l">Total emails <span className="small">(calculated)</span></div><div className="kpi-v">{stats.tMail.toLocaleString('en-IN')}</div></div></div>
            </div>
            <p className="small muted mt8">Totals are added up here from the {rows.length} status {rows.length === 1 ? 'row' : 'rows'} returned.
              {stats.gaps > 0 && ` ${stats.gaps} count${stats.gaps === 1 ? ' was' : 's were'} not a number and ${stats.gaps === 1 ? 'is' : 'are'} left out of the totals.`}
              {' '}Counts only; they do not show whether a message was delivered.</p>

            <h3 className="sec-t mt16">SMS and email by status</h3>
            <div className="legend mb16"><span><i style={{ background: 'var(--c1)' }} />SMS</span><span><i style={{ background: 'var(--c4)' }} />Email</span></div>
            <div className="mis-bars" role="img" aria-label={rows.map((r, i) => `${raw(r.dashboard_NAME) ?? 'Unnamed'}: SMS ${fmt(stats.sms[i], r.smscount)}, email ${fmt(stats.mail[i], r.mailcount)}`).join('; ')}>
              {rows.map((r, i) => (
                <div key={i} className="mis-bar" aria-hidden="true">
                  <div className="mis-bl">{raw(r.dashboard_NAME) ?? '-'}</div>
                  <div className="mis-bt">
                    {([['SMS', stats.sms[i], r.smscount, 'var(--c1)'], ['Email', stats.mail[i], r.mailcount, 'var(--c4)']] as const).map(([n, x, rv, c]) => (
                      <div key={n} className="mis-br" title={`${n}: ${fmt(x, rv)}`}>
                        <span style={{ width: `${x === null ? 0 : Math.max((x / stats.max) * 100, x > 0 ? 1 : 0)}%`, background: c }} />
                        <b>{fmt(x, rv)}</b>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="card-b flush" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="tw"><table className="tbl mis-ct">
              <thead><tr><th>Claim status</th><th className="r">SMS count</th><th className="r">Email count</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={i}><td>{raw(r.dashboard_NAME) ?? '-'}</td><td className="r num">{fmt(stats.sms[i], r.smscount)}</td><td className="r num">{fmt(stats.mail[i], r.mailcount)}</td></tr>
              ))}</tbody>
              <tfoot><tr><th>Total (calculated)</th><th className="r num">{stats.tSms.toLocaleString('en-IN')}</th><th className="r num">{stats.tMail.toLocaleString('en-IN')}</th></tr></tfoot>
            </table></div>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------------- Page ---------------- */
export function AgentMisApi() {
  const { account, go } = useAuthed();
  const agentCode = account?.permittedPolicy ?? '';
  const [tab, setTab] = usePersisted<'claims' | 'comm'>('mis.apiTab', 'claims');
  return (
    <>
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button className="linkbtn" onClick={() => go('dashboard')}>Dashboard</button><span aria-hidden="true">/</span><span aria-current="page">Download MIS</span>
      </nav>
      <div className="ph"><div><h1>Download MIS</h1><p>Build and download your claims report, and review communication counts.</p></div></div>
      <div className="row mb16 wrap">
        <div className="seg" role="tablist" aria-label="MIS sections">
          <button role="tab" id="mis-t-claims" aria-controls="mis-p-claims" aria-selected={tab === 'claims'} onClick={() => setTab('claims')}>Claims report</button>
          <button role="tab" id="mis-t-comm" aria-controls="mis-p-comm" aria-selected={tab === 'comm'} onClick={() => setTab('comm')}>Communication log</button>
        </div>
      </div>
      <div role="tabpanel" id={`mis-p-${tab}`} aria-labelledby={`mis-t-${tab}`}>
        {tab === 'claims' ? <ClaimsReport agentCode={agentCode} /> : <CommunicationLog agentCode={agentCode} />}
      </div>
    </>
  );
}
