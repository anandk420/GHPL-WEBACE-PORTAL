/* Claim details (screens1.js `SCREENS.claim`) with on-demand documents, letters and communication sections. */
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { apiAuth, useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, CardError, CardSkeleton, EmptyState, InfoRow, InlineError, Skeleton } from '../../components/ui/basics';
import { Stepper } from '../../components/ui/charts';
import { useDownload } from '../../components/ui/overlays';
import { dt, inr } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { commFor, docsFor, findClaim, lettersFor, loadClaim, loadSection, needsAct, stText, type CommMsg } from '../../services/claims';
import type { Claim } from '../../data/types';
import { claimsFor } from '../../services/scope';
import { financials, type ClaimDetail as ClaimRecord } from '../../services/claims';
import { ClaimJourney } from './ClaimJourney';
import { AgentClaimDetailsApi } from './agentClaims/AgentClaimDetailsApi';

/* ---------- Retail Agent: grouped claim information (spec 3.4) ---------- */
const NP = <span className="muted">Not provided</span>;
const has = (x: unknown) => x !== undefined && x !== null && x !== '';
const val = (x: string | number | null | undefined) => (has(x) ? String(x) : NP);
const money = (x: number | null, pending: string) => (x == null ? <span className="muted">{pending}</span> : inr(x));
const Info = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="card"><div className="card-h"><h2>{title}</h2></div><div className="card-b"><dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>{children}</dl></div></div>
);

function AgentSections({ d }: { d: ClaimRecord }) {
  const f = financials(d);
  return (
    <div className="grid g2 mb16">
      <Info title="Claim overview">
        <InfoRow label="Claim ID" value={d.ccn} /><InfoRow label="Claim number" value={d.ccno} /><InfoRow label="Claim type" value={d.claimType} />
        <InfoRow label="Status" value={<Badge s={d.stateDesc} />} /><InfoRow label="Claim amount" value={inr(d.claimReqAmt)} /><InfoRow label="Diagnosis" value={val(d.disease)} />
        <InfoRow label="Intimated on" value={dt(d.createdDate)} />
      </Info>
      <Info title="Member details">
        <InfoRow label="Patient name" value={val(d.patientName)} /><InfoRow label="Age" value={val(d.age)} /><InfoRow label="Relationship with insured" value={val(d.relation)} />
        <InfoRow label="Patient GH card ID" value={val(d.patientCardId)} /><InfoRow label="Insured name" value={val(d.selfName)} /><InfoRow label="Insured ID" value={val(d.self.ipid)} />
        <InfoRow label="Employee ID" value={val(d.self.empId)} /><InfoRow label="Contact number" value={NP} />
      </Info>
      <Info title="Policy details">
        <InfoRow label="Policy number" value={d.policyNo} /><InfoRow label="Policy holder" value={val(d.policyHolderName)} /><InfoRow label="Insurer" value={val(d.policy?.insurer)} />
        <InfoRow label="Sum insured" value={d.policy ? inr(d.policy.si) : NP} /><InfoRow label="Validity" value={d.policy ? `${dt(d.policy.from)} to ${dt(d.policy.to)}` : NP} />
      </Info>
      <Info title="Hospital details">
        <InfoRow label="Hospital" value={val(d.hospitalName)} /><InfoRow label="City" value={val(d.hosCityName)} />
        <InfoRow label="Admission" value={has(d.hospFrom) ? dt(d.hospFrom) : NP} /><InfoRow label="Discharge" value={has(d.hospTo) ? dt(d.hospTo) : NP} />
      </Info>
      <Info title="Financial details">
        <InfoRow label="Claimed amount" value={inr(f.claimed)} /><InfoRow label="Approved amount" value={money(f.approved, 'Awaiting decision')} />
        <InfoRow label="Deductions" value={money(f.deducted, 'Not applicable yet')} /><InfoRow label="Settled amount" value={money(f.settled, 'Not settled')} />
      </Info>
    </div>
  );
}

/** Spec 3.4 claim history. Only events the record carries are shown; there is no status-history feed yet. */
function ClaimHistory({ d }: { d: ClaimRecord }) {
  return (
    <section className="card mt16" aria-labelledby="ch-h">
      <div className="card-h"><h2 id="ch-h">Claim history</h2></div>
      <div className="card-b">
        <div className="act-row"><div className="grow"><b>Claim intimated</b><div className="small muted">Claim number {d.ccno}</div></div><span className="small muted nw">{dt(d.createdDate)}</span></div>
        <div className="act-row"><div className="grow"><b>Current status</b><div className="small muted">{stText(d.stateDesc)}</div></div><Badge s={d.stateDesc} /></div>
        <div className="small muted mt8">Earlier status changes and their dates are not available in the claim record.</div>
      </div>
    </section>
  );
}

type SecKey = 'docs' | 'letters' | 'comm';
type SecData = { docs: ReturnType<typeof docsFor>; letters: ReturnType<typeof lettersFor>; comm: ReturnType<typeof commFor> };
const secCache: Record<string, unknown> = {};

function CommList({ arr, msg }: { arr: CommMsg[]; msg: string }) {
  if (!arr.length) return <EmptyState icon="mail" title={msg} />;
  return (
    <div className="tw"><table className="tbl stack">
      <thead><tr><th>Recipient</th>{arr[0].sub && <th>Subject</th>}<th>Message</th><th>Date and time</th><th>Status</th></tr></thead>
      <tbody>{arr.map((x, i) => (
        <tr key={i}><td data-l="Recipient">{x.to}</td>{x.sub && <td data-l="Subject">{x.sub}</td>}<td data-l="Message" className="mw">{x.msg}</td><td data-l="Date" className="nw">{x.at}</td>
          <td data-l="Status"><Badge s={x.st} cls={x.st === 'Delivered' ? 'ok' : 'draft'} /></td></tr>
      ))}</tbody>
    </table></div>
  );
}

function Section<K extends SecKey>({ k, title, icon, sub, cl }: { k: K; title: string; icon: string; sub: string; cl: Claim }) {
  const key = cl.ccn + k;
  const dl = useDownload();
  const [st, setSt] = useState<'idle' | 'loading' | 'error' | 'ok'>('idle');
  const [tab, setTab] = useState<'sms' | 'email'>('sms');
  const load = () => {
    setSt('loading');
    loadSection(cl, k).then(d => { secCache[key] = d; setSt('ok'); }, () => setSt('error'));
  };
  const view = () => { if (secCache[key] && st === 'idle') setSt('ok'); else load(); };
  const d = secCache[key] as SecData[K] | undefined;

  let body: ReactNode = null;
  if (st === 'loading') body = <Skeleton n={3} />;
  else if (st === 'error') body = <InlineError style={{ margin: 16 }} msg="Could not load this section. The rest of the claim is unaffected." onRetry={load} />;
  else if (st === 'ok' && d) {
    if (k === 'docs') {
      const docs = d as SecData['docs'];
      body = docs.length ? <>
        <div className="tfoot" style={{ border: 0, paddingBottom: 0 }}><span>{docs.length} documents</span></div>
        <div className="tw"><table className="tbl stack"><thead><tr><th>Document ID</th><th>Document type</th><th>File name</th><th>Source doc</th><th>FTP flag</th><th className="r">Action</th></tr></thead>
          <tbody>{docs.map(x => (
            <tr key={x.docid}><td data-l="Document ID">{x.docid}</td><td data-l="Type"><b>{x.doctype}</b></td><td data-l="File" className="mw muted">{x.filename}</td><td data-l="Source">{x.srcdoc}</td><td data-l="FTP">{x.ftp}</td>
              <td className="act-c"><div className="act"><button className="btn sec sm" onClick={() => dl(x.doctype)}><Icon name="download" /> Download</button></div></td></tr>
          ))}</tbody></table></div>
      </> : <EmptyState icon="file" title="No claim documents available" />;
    } else if (k === 'letters') {
      const ls = d as SecData['letters'];
      body = ls.length ? <>
        <div className="tfoot" style={{ border: 0, paddingBottom: 0 }}><span>{ls.length} letters</span></div>
        <div className="tw"><table className="tbl stack"><thead><tr><th>Category</th><th>Letter type</th><th>Type ID</th><th>Claim number</th><th>GH card ID</th><th>Module letter ID</th><th className="r">Action</th></tr></thead>
          <tbody>{ls.map(x => (
            <tr key={x.moduleLetterId}><td data-l="Category"><span className={`badge ${x.category === 'AUTH' ? 'ok' : x.category === 'QUERY' ? 'warn' : 'info'} plain`}>{x.category}</span></td>
              <td data-l="Type" className="mw">{x.type}</td><td data-l="Type ID">{x.letterType}</td><td data-l="Claim no.">{x.ccno}</td><td data-l="GH card">{x.ghplID}</td><td data-l="Letter ID">{x.moduleLetterId}</td>
              <td className="act-c"><div className="act"><button className="btn sec sm" onClick={() => dl(x.type)}><Icon name="download" /> View</button></div></td></tr>
          ))}</tbody></table></div>
      </> : <EmptyState icon="mail" title="No claim letters available" />;
    } else {
      const c = d as SecData['comm'];
      body = <>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'sms'} onClick={() => setTab('sms')}>SMS ({c.sms.length})</button>
          <button role="tab" aria-selected={tab === 'email'} onClick={() => setTab('email')}>Email ({c.email.length})</button>
        </div>
        {tab === 'sms' ? <CommList arr={c.sms} msg={c.smsMsg} /> : <CommList arr={c.email} msg={c.emailMsg} />}
        <div className="small muted" style={{ padding: '10px 16px' }}>Record fields are shown for design only. They will follow the API response once it is confirmed.</div>
      </>;
    }
  }
  return (
    <section className="acc" id={`sec-${k}`}>
      <div className="acc-h" style={{ cursor: 'default' }}><Icon name={icon} size="l" />
        <div className="grow">{title}<div className="small muted" style={{ fontWeight: 400 }}>{sub}</div></div>
        <button className={`btn sec sm ${st === 'loading' ? 'busy' : ''}`} onClick={view}>{st === 'idle' ? 'View' : <><Icon name="refresh" /> Refresh</>}</button>
      </div>
      <div className={`acc-b ${st === 'idle' ? 'hide' : ''}`}>{body}</div>
    </section>
  );
}

const Kpi = ({ icon, cls = '', l, v, small }: { icon: string; cls?: string; l: string; v: string; small?: boolean }) => (
  <div className="card kpi"><div className={`kpi-i ${cls}`}><Icon name={icon} size="l" /></div><div><div className="kpi-l">{l}</div><div className="kpi-v" style={small ? { fontSize: 18 } : undefined}>{v}</div></div></div>
);

export function ClaimDetail() {
  const { ccn = '' } = useParams();
  const { role } = useAuthed();
  // Agent sign-in through the login API: details come from the Claim Details API (ccn -> claimId).
  if (apiAuth && role === 'agent') return <AgentClaimDetailsApi key={ccn} ccn={ccn} />;
  return <PrototypeClaimDetail ccn={ccn} />;
}

function PrototypeClaimDetail({ ccn }: { ccn: string }) {
  const { go, role } = useAuthed();
  const agent = role === 'agent';
  const exists = !!findClaim(ccn) && claimsFor(role).some(c => c.ccn === ccn);
  const res = useAsync(() => loadClaim(ccn), [ccn]);
  const back = <div className="row mb16 wrap"><button className="btn sec sm" onClick={() => go('claims')}><Icon name="back" /> Back to claims</button></div>;
  if (!exists) return <EmptyState icon="alert" title="Claim not found" sub="This claim is invalid or you do not have access to it." action={<button className="btn pri" onClick={() => go('claims')}>Back to claims</button>} />;
  if (res.status === 'loading') return <>{back}<CardSkeleton n={8} /></>;
  if (res.status === 'error' || !res.data) return <>{back}<CardError onRetry={res.reload} /></>;
  const d = res.data;
  const tot = d.heads.reduce((a, h) => ({ rq: a.rq + h.rq, rc: a.rc + h.rc, ded: a.ded + h.ded, paid: a.paid + h.paid }), { rq: 0, rc: 0, ded: 0, paid: 0 });
  const act = needsAct(d.stateDesc);
  return (
    <>
      {back}
      <div className="ph"><div><h1>Claim details for CCN no. {d.ccno}</h1><p>{d.policy ? `${d.policy.name} · ${d.policyNo}` : ''}</p></div><div><Badge s={d.stateDesc} /></div></div>
      <div className="card mb16"><div className="card-b">{agent ? <ClaimJourney c={d} /> : <Stepper st={d.stateDesc} />}
        <div className={`small ${act ? '' : 'muted'}`} style={{ textAlign: 'center', ...(act ? { color: 'var(--warn)', fontWeight: 600 } : {}) }}>{stText(d.stateDesc)}</div></div></div>
      <div className="grid g4 mb16">
        <Kpi icon="rupee" l="Amount requested" v={inr(d.claimReqAmt)} />
        <Kpi icon="check" cls="ok" l="Amount authorised" v={inr(d.authAmt)} />
        <Kpi icon="rupee" cls="warn" l="Co-pay amount" v={inr(0)} />
        <Kpi icon="clock" l="Claim intimated" v={dt(d.intim)} small />
      </div>
      {agent ? <AgentSections d={d} /> : <div className="grid g2 mb16">
        <div className="card"><div className="card-h"><h2>Claim overview</h2></div><div className="card-b"><dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
          <InfoRow label="Claim ID" value={d.ccn} /><InfoRow label="Claim number" value={d.ccno} /><InfoRow label="Claim type" value={d.claimType} />
          <InfoRow label="Status" value={<Badge s={d.stateDesc} />} /><InfoRow label="Disease" value={d.disease} /><InfoRow label="Hospital" value={`${d.hospitalName}, ${d.hosCityName}`} />
          <InfoRow label="Admission" value={dt(d.hospFrom)} /><InfoRow label="Discharge" value={dt(d.hospTo)} />
        </dl></div></div>
        <div className="card"><div className="card-h"><h2>Policy information</h2></div><div className="card-b"><dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
          <InfoRow label="Policy ID" value={d.pid} /><InfoRow label="Policy number" value={d.policyNo} /><InfoRow label="Policy holder" value={d.policyHolderName} /><InfoRow label="Insurer" value={d.policy.insurer} />
        </dl></div></div>
        <div className="card"><div className="card-h"><h2>Patient information</h2></div><div className="card-b"><dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
          <InfoRow label="Patient name" value={d.patientName} /><InfoRow label="Patient GH card ID" value={d.patientCardId} /><InfoRow label="Date of birth" value={dt(d.patient.dob)} />
          <InfoRow label="Age" value={d.age} /><InfoRow label="Relationship with insured" value={d.relation} /><InfoRow label="Employee ID" value={d.self.empId} />
        </dl></div></div>
        <div className="card"><div className="card-h"><h2>Insured person</h2></div><div className="card-b"><dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
          <InfoRow label="Insured name" value={d.selfName} /><InfoRow label="Insured GH card ID" value={d.selfCardId} /><InfoRow label="Insured ID" value={d.self.ipid} />
        </dl></div></div>
      </div>}
      <div className="card mb16"><div className="card-h"><h2>Deduction remarks and expense breakdown</h2></div>
        <div className="tw"><table className="tbl stack">
          <thead><tr><th>Sub-head ID</th><th>Expense head</th><th className="r">Amount requested</th><th className="r">Amount recommended</th><th className="r">Amount deducted</th><th className="r">Amount paid</th></tr></thead>
          <tbody>
            {d.heads.map(h => (
              <tr key={h.id}><td data-l="Sub-head ID">{h.id}</td><td data-l="Expense head">{h.headName}</td><td className="r" data-l="Requested">{inr(h.rq)}</td><td className="r" data-l="Recommended">{inr(h.rc)}</td>
                <td className="r" data-l="Deducted" style={{ color: h.ded < 0 ? 'var(--err)' : 'inherit' }}>{inr(h.ded)}</td><td className="r" data-l="Paid">{inr(h.paid)}</td></tr>
            ))}
            <tr style={{ background: 'var(--surface-3)', fontWeight: 700 }}><td data-l="" /><td data-l="">Calculated total <span className="badge draft plain" title="Summed in the interface, not returned by the server">UI total</span></td>
              <td className="r" data-l="Requested">{inr(tot.rq)}</td><td className="r" data-l="Recommended">{inr(tot.rc)}</td><td className="r" data-l="Deducted">{inr(tot.ded)}</td><td className="r" data-l="Paid">{inr(tot.paid)}</td></tr>
          </tbody>
        </table></div>
      </div>
      <Section k="docs" title="Claim documents" icon="file" sub="Load documents attached to this claim" cl={d} />
      <Section k="letters" title="Claim letters" icon="mail" sub="Authorisation, query and settlement letters" cl={d} />
      <Section k="comm" title="Communication (SMS / Email)" icon="send" sub="Messages sent to the member and hospital" cl={d} />
      {agent && <ClaimHistory d={d} />}
    </>
  );
}
