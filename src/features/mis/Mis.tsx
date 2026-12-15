/* MIS reports (screens2.js): claims report with filters and export, and the communication log. */
import { useState, type FormEvent } from 'react';
import { CLAIM_STATUSES, COMM } from '../../data/mock';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, CardError, CardSkeleton, EmptyState, ErrorState, Field, InfoRow, Options, PageHead, Skeleton } from '../../components/ui/basics';
import { Bars } from '../../components/ui/charts';
import { DataTable } from '../../components/ui/DataTable';
import { ModalBody, ModalFoot, useCsvExport, useModal } from '../../components/ui/overlays';
import { dt, exportCSV, inr } from '../../lib/format';
import { usePersisted } from '../../lib/persist';
import { useAsync, useBusy } from '../../lib/useAsync';
import { call, simulate } from '../../services/http';
import { misRecs, type MisRec } from '../../services/claims';

interface MisV { from: string; to: string; ty: string; st: string[]; id: string; mob: string; em: string }
const DEF: MisV = { from: '2026-07-01', to: '2026-12-10', ty: '', st: [], id: '', mob: '', em: '' };
type Err = Partial<Record<'mf' | 'mt' | 'mid' | 'mmo' | 'mem', string>>;

function MisDetail({ r, close }: { r: MisRec; close: () => void }) {
  type Pair = [string, keyof MisRec, ('inr' | 'dt')?];
  const g = (title: string, icon: string, pairs: Pair[]) => (
    <>
      <h3 className="sec-t" style={{ marginTop: 18 }}><Icon name={icon} /> {title}</h3>
      <dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
        {pairs.map(([l, k, m]) => <InfoRow key={k} label={l} value={m === 'inr' ? inr(r[k] as number) : m === 'dt' ? dt(r[k] as string) : (r[k] as string)} />)}
      </dl>
    </>
  );
  return (
    <>
      <ModalBody>
        <div><Badge s={r.status} /></div>
        {g('Claim information', 'file', [['Claim type', 'claim_TYPE'], ['Intimation date', 'intimation_DATE', 'dt'], ['Claim TAT (days)', 'claim_TAT']])}
        {g('Insured and policy', 'shield', [['Employee', 'employee_NAME'], ['Card ID', 'cardid'], ['Relation', 'relation'], ['Age / gender', 'age'], ['Policy number', 'policyno'], ['Sum insured', 'suminsured', 'inr'], ['Insurer', 'insurer']])}
        {g('Hospital and treatment', 'hospital', [['Hospital', 'hospital_NAME'], ['City', 'hospital_CITY'], ['Network type', 'network_TYPE'], ['Admission', 'doa', 'dt'], ['Discharge', 'dod', 'dt'], ['Diagnosis', 'diagnosis']])}
        {g('Amounts', 'rupee', [['Claimed', 'claimed_AMOUNT', 'inr'], ['Approved', 'total_APPROVED_AMOUNT', 'inr'], ['Settled', 'settled_AMOUNT', 'inr'], ['Deducted', 'amount_DEDUCTED', 'inr']])}
        {g('Expense breakdown', 'chart', [['Room rent', 'room_RENT', 'inr'], ['Professional fees', 'professional_FEES', 'inr'], ['Investigations', 'investigation_CHARGES', 'inr'], ['Pharmacy', 'pharmacy_CHARGES', 'inr'], ['Operation theatre', 'operation_THEATRE_CHARGES', 'inr'], ['Other charges', 'other_CHARGES', 'inr']])}
        {g('Remarks', 'info', [['Deducted remarks', 'deducted_REMARKS'], ['Deficiency remarks', 'deficiency_REMARKS']])}
      </ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Close</button></ModalFoot>
    </>
  );
}

function ClaimsReport() {
  const { role, can } = useAuthed();
  const modal = useModal(), csv = useCsvExport();
  const [saved, setSaved] = usePersisted<{ v: MisV; rows: MisRec[] | null }>('mis.claims', { v: DEF, rows: null });
  const [f, setF] = useState<MisV>(saved.v);
  const [adv, setAdv] = useState(false);
  const [err, setErr] = useState<Err>({});
  const [failed, setFailed] = useState(false);
  const [busy, run] = useBusy();
  const set = (k: keyof MisV) => (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value }));
  const toggleSt = (s: string) => setF(x => ({ ...x, st: x.st.includes(s) ? x.st.filter(y => y !== s) : [...x.st, s] }));

  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const er: Err = {};
    if (!f.from) er.mf = 'Select a from date.';
    if (!f.to) er.mt = 'Select a to date.';
    if (f.from && f.to && f.from > f.to) er.mf = 'From date cannot be after the to date.';
    if (f.id && !/^\d+$/.test(f.id)) er.mid = 'Claim ID must be a number.';
    if (f.mob && !/^[6-9]\d{9}$/.test(f.mob)) er.mmo = 'Enter a valid 10-digit mobile number.';
    if (f.em && !/^\S+@\S+\.\S+$/.test(f.em)) er.mem = 'Enter a valid email address.';
    setErr(er);
    if (Object.keys(er).length) return;
    setFailed(false);
    try { await run(() => simulate(900)); } catch { setFailed(true); return; }
    const v = f;
    setSaved({ v, rows: misRecs(role).filter(r => r.intimation_DATE >= v.from && r.intimation_DATE <= v.to && (!v.ty || r.claim_TYPE === (v.ty === '1' ? 'CASHLESS' : 'REIMBURSEMENT')) && (!v.st.length || v.st.includes(r.status)) && (!v.id || r.ccn_NO.endsWith(v.id))) });
  };
  const reset = () => { setF(DEF); setErr({}); setFailed(false); setSaved({ v: DEF, rows: null }); };
  const rows = saved.rows;
  const exp = () => { if (!rows?.length) return; csv('Export claims MIS report', exportCSV(Object.keys(rows[0]).map(k => [k, k.replace(/_/g, ' ').toLowerCase()]), rows), rows.length); };
  const view = (r: MisRec) => modal.open({ drawer: true, size: 'wide', title: 'Claim ' + r.ccn_NO, sub: r.claimant_NAME, render: close => <MisDetail r={r} close={close} /> });
  const bad = (k: keyof Err) => (err[k] ? 'bad' : '');

  return (
    <>
      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h"><h2>Report filters</h2><button type="button" className="btn ghost sm" aria-expanded={adv} onClick={() => setAdv(a => !a)}><Icon name="sliders" /> Advanced filters</button></div>
        <div className="card-b">
          <div className="filters">
            <Field id="mf" label="Intimation from" error={err.mf}><input className={`inp ${bad('mf')}`} type="date" id="mf" value={f.from} onChange={set('from')} /></Field>
            <Field id="mt" label="Intimation to" error={err.mt}><input className={`inp ${bad('mt')}`} type="date" id="mt" value={f.to} onChange={set('to')} /></Field>
            <Field id="mty" label="Claim type"><select className="sel" id="mty" value={f.ty} onChange={set('ty')}><Options list={[['1', 'Cashless'], ['2', 'Reimbursement']]} placeholder="--All--" /></select></Field>
            <div className="fld"><label id="msl">Claim status</label>
              <details className="ms"><summary className="sel" aria-labelledby="msl">{f.st.length ? f.st.length + ' selected' : '--All--'}</summary>
                <div className="ms-p">{CLAIM_STATUSES.map(s => <label key={s} className="chk" style={{ padding: 6 }}><input type="checkbox" checked={f.st.includes(s)} onChange={() => toggleSt(s)} /> {s}</label>)}</div>
              </details></div>
            <Field id="mid" label="Claim ID" error={err.mid}><input className={`inp ${bad('mid')}`} id="mid" value={f.id} onChange={set('id')} inputMode="numeric" placeholder="Claim ID" /></Field>
            <Field id="mmo" label="Mobile number" error={err.mmo}><input className={`inp ${bad('mmo')}`} id="mmo" value={f.mob} onChange={set('mob')} inputMode="numeric" maxLength={10} placeholder="10-digit mobile" /></Field>
            <Field id="mem" label="Email" error={err.mem}><input className={`inp ${bad('mem')}`} id="mem" value={f.em} onChange={set('em')} placeholder="name@example.org" /></Field>
          </div>
          <div className={`filters mt16 ${adv ? '' : 'hide'}`}>
            <Field id="mlt" label="Letter name"><input className="inp" id="mlt" placeholder="Letter name" /></Field>
            <Field id="mdoa" label="Date of admission"><input className="inp" type="date" id="mdoa" /></Field>
            <Field id="mdod" label="Date of discharge"><input className="inp" type="date" id="mdod" /></Field>
            <Field id="min" label="Insured ID"><input className="inp" id="min" placeholder="Insured ID" /></Field>
            <Field id="mho" label="Hospital"><input className="inp" id="mho" placeholder="Hospital name or ID" /></Field>
            <Field id="mpr" label="Procedures"><input className="inp" id="mpr" placeholder="Procedure" /></Field>
            <Field id="mtp" label="Type"><select className="sel" id="mtp" defaultValue=""><Options list={['Network', 'Non-network']} placeholder="--All--" /></select></Field>
          </div>
          <div className="fbar">
            <button type="button" className="btn sec" onClick={reset}><Icon name="x" /> Reset</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit"><Icon name="search" /> Search</button>
          </div>
        </div>
      </form>
      <div id="misres">
        {busy ? <CardSkeleton n={6} /> : failed ? <CardError onRetry={() => search()} /> : rows && (
          <div className="card">
            <div className="card-h"><h2>{rows.length} record{rows.length === 1 ? '' : 's'}</h2>
              {can('mis', 'export') && <button className="btn sec sm" onClick={exp} disabled={!rows.length}><Icon name="download" /> Export all fields</button>}</div>
            <div className="card-b flush">
              <DataTable rows={rows} rowKey={r => r.ccn_NO} empty={<EmptyState icon="chart" title="No matching claims" sub="Widen the date range or clear the status filter. No file is created when there are no records." />} cols={[
                { k: 'ccn_NO', l: 'Claim number', cls: 'nw' }, { k: 'claimant_NAME', l: 'Claimant', cls: 'mw' }, { k: 'cardid', l: 'Card ID', cls: 'nw' },
                { k: 'policyholdername', l: 'Policy holder', cls: 'mw' }, { k: 'claim_TYPE', l: 'Type' }, { k: 'status', l: 'Status', f: r => <Badge s={r.status} /> },
                { k: 'hospital_NAME', l: 'Hospital', cls: 'mw' }, { k: 'doa', l: 'Admission', f: r => dt(r.doa), cls: 'nw' },
                { k: 'claimed_AMOUNT', l: 'Claimed', r: true, f: r => inr(r.claimed_AMOUNT) }, { k: 'total_APPROVED_AMOUNT', l: 'Approved', r: true, f: r => inr(r.total_APPROVED_AMOUNT) },
                { k: 'settled_AMOUNT', l: 'Settled', r: true, f: r => inr(r.settled_AMOUNT) },
              ]} actions={r => <button className="btn sec sm" onClick={() => view(r)}><Icon name="eye" /> Details</button>} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function CommLog() {
  const res = useAsync(() => call(700, () => COMM), []);
  const ts = COMM.reduce((s, r) => s + r[1], 0), te = COMM.reduce((s, r) => s + r[2], 0);
  return (
    <div className="card mb16">
      <div className="card-h"><h2>Communication log</h2><span className="small muted">SMS and email counts by claim stage</span></div>
      <div id="commres">
        {res.status === 'loading' && <Skeleton n={5} />}
        {res.status === 'error' && <ErrorState onRetry={res.reload} />}
        {res.status === 'ok' && <>
          <div className="card-b">
            <div className="grid g4 mb16">
              <div className="card kpi" style={{ boxShadow: 'none' }}><div className="kpi-i"><Icon name="send" size="l" /></div><div><div className="kpi-l">Total SMS <span className="small">(calculated)</span></div><div className="kpi-v">{ts.toLocaleString('en-IN')}</div></div></div>
              <div className="card kpi" style={{ boxShadow: 'none' }}><div className="kpi-i ok"><Icon name="mail" size="l" /></div><div><div className="kpi-l">Total emails <span className="small">(calculated)</span></div><div className="kpi-v">{te.toLocaleString('en-IN')}</div></div></div>
            </div>
            <Bars labels={COMM.map(r => r[0].split(/[ -]/)[0])} h={240} series={[{ n: 'SMS', vals: COMM.map(r => r[1]), c: 'var(--c1)' }, { n: 'Email', vals: COMM.map(r => r[2]), c: 'var(--c4)' }]} />
            <p className="small muted">Counts only. They do not show whether a message was delivered.</p>
          </div>
          <div className="card-b flush" style={{ borderTop: '1px solid var(--border)' }}>
            <DataTable size={10} rows={COMM.map(r => ({ n: r[0], s: r[1], e: r[2] }))} rowKey={r => r.n} cols={[{ k: 'n', l: 'Claim status', cls: 'mw' }, { k: 's', l: 'SMS count', r: true }, { k: 'e', l: 'Email count', r: true }]} />
          </div>
        </>}
      </div>
    </div>
  );
}

export function Mis() {
  const { role, user } = useAuthed();
  const [tab, setTab] = usePersisted<'claims' | 'comm'>('mis.tab', 'claims');
  return (
    <>
      <PageHead title="MIS reports" sub="Generate claims and communication reports for your portfolio." />
      <div className="row mb16 wrap">
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === 'claims'} onClick={() => setTab('claims')}>Claims report</button>
          <button role="tab" aria-selected={tab === 'comm'} onClick={() => setTab('comm')}>Communication log</button>
        </div>
        <span className="chip"><Icon name="user" /> {role === 'agent' ? 'Agent code' : 'User code'}: {user.code}</span>
      </div>
      {tab === 'claims' ? <ClaimsReport /> : <CommLog />}
    </>
  );
}
