/*
 * Claim details for the Retail Agent in API mode (POST claims/getClaimDetails with { claimId: ccn }).
 * Opened from "View Details" (route /claims/:ccn, the portal's existing claim-details page).
 * Values are shown as returned: no status mappings, no recalculated totals, every expense row kept
 * (repeated heads included) and negative amounts preserved.
 */
import { useState } from 'react';
import { useAuthed } from '../../../auth/session';
import { Icon } from '../../../components/ui/Icon';
import { EmptyState, InfoRow } from '../../../components/ui/basics';
import { apiDate, inr, v } from '../../../lib/format';
import { useAsync } from '../../../lib/useAsync';
import { ApiError } from '../../../services/http';
import { cachedClaimDetails, claimIdFromCcn, loadClaimDetails, type ClaimDetailsResponse, type ClaimSubHeadDetail } from '../../../services/claimsApi';
import { Section } from '../../policies/agentPolicy/sections';
import { CommunicationSection, DocumentsSection, LettersSection } from './ClaimSections';

const sectionClaimId = (x: number | null) => (typeof x === 'number' && Number.isSafeInteger(x) && x > 0 ? x : null);

const money = (n: number | null | undefined) => (n === null || n === undefined ? '-' : inr(n));
const Rows = ({ rows }: { rows: [string, string | number | null | undefined][] }) => (
  <dl className="info pd-dl one">{rows.map(([l, x]) => <InfoRow key={l} label={l} value={x === undefined ? null : x} />)}</dl>
);

function Head({ onRefresh, busy }: { onRefresh?: () => void; busy?: boolean }) {
  const { go } = useAuthed();
  return (
    <>
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button className="linkbtn" onClick={() => go('dashboard')}>Dashboard</button><span aria-hidden="true">/</span>
        <button className="linkbtn" onClick={() => go('claims')}>Claims</button><span aria-hidden="true">/</span><span aria-current="page">Claim details</span>
      </nav>
      <div className="ph">
        <div><h1>Claim details</h1><p>Claim, policy, patient and expense information.</p></div>
        <div className="row wrap gap8">
          <button className="btn sec" onClick={() => go('claims')}><Icon name="back" /> Back to claims</button>
          {onRefresh && <button className={`btn sec ${busy ? 'busy' : ''}`} onClick={onRefresh} disabled={busy} aria-busy={busy}><Icon name="refresh" /> Refresh</button>}
        </div>
      </div>
    </>
  );
}

function SubHeads({ rows }: { rows: ClaimSubHeadDetail[] }) {
  const amt = (n: number | null) => <span className={n !== null && n < 0 ? 'cl-neg' : undefined}>{money(n)}</span>;
  return (
    <Section icon="rupee" title="Expense breakdown" sub={`${rows.length} ${rows.length === 1 ? 'entry' : 'entries'} returned`}>
      {rows.length ? (
        <div className="tw cl-sub exp-wrap">
          <table className="tbl exp-tbl">
            <caption className="sr">Claim sub-head and expense breakdown</caption>
            {/* Claim ID (claimId) and Sub-head ID (subSubHeadId) are not shown; each row still holds them. */}
            <colgroup><col className="exp-head" /><col /><col /><col /><col /></colgroup>
            <thead><tr>
              <th>Expense Head</th>
              <th className="r">Amount Requested</th><th className="r">Amount Recommended</th><th className="r">Amount Deducted</th><th className="r">Amount Paid</th>
            </tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="exp-name">{v(r.headName)}</td>
                  <td className="r nw" data-l="Amount Requested">{amt(r.amountRequested)}</td><td className="r nw" data-l="Amount Recommended">{amt(r.amountRecommended)}</td>
                  <td className="r nw" data-l="Amount Deducted">{amt(r.amountDeducted)}</td><td className="r nw" data-l="Amount Paid">{amt(r.amountPaid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState icon="info" title="No expense breakdown" sub="No sub-head details were returned for this claim." />}
    </Section>
  );
}

function Details({ res }: { res: ClaimDetailsResponse }) {
  const d = res.data;
  return (
    <div className="pd-detail">
      <div className="hero pd-hero">
        <div className="row wrap" style={{ justifyContent: 'space-between', gap: 8 }}>
          <span className="pill-w"><Icon name="file" /> {d.claimType ?? 'Claim type not available'}</span>
          <span className="pill-w"><Icon name="info" /> {d.claimStatusId ?? 'Status not available'}</span>
        </div>
        <h2 className="pd-hero-t">Claim {d.claimNo ?? d.claimId ?? ''}</h2>
        <div className="muted">{d.patientName ?? 'Patient not available'} · {d.policyHolder ?? 'Policy holder not available'}</div>
        <div className="hstats">
          <div><b>{money(d.amountRequested)}</b><span>Amount requested</span></div>
          <div><b>{money(d.amountAuthorised)}</b><span>Amount authorised</span></div>
          <div><b>{money(d.coPayAmount)}</b><span>Co-pay amount</span></div>
          <div><b>{apiDate(d.claimIntimatedDate)}</b><span>Intimated on</span></div>
        </div>
      </div>
      <div className="grid g2 mt16 pd-cols">
        <Section icon="file" title="Claim overview">
          <Rows rows={[['Claim ID', d.claimId], ['Claim number', d.claimNo], ['Claim type', d.claimType], ['Claim status', d.claimStatusId], ['Claim intimation date', apiDate(d.claimIntimatedDate)]]} />
        </Section>
        <Section icon="shield" title="Policy information">
          <Rows rows={[['Policy ID', d.policyId], ['Policy number', d.policyNo], ['Policy holder', d.policyHolder]]} />
        </Section>
      </div>
      <div className="grid g2 mt16 pd-cols">
        <Section icon="user" title="Patient information">
          <Rows rows={[['Patient ID', d.patientId], ['Patient name', d.patientName], ['Patient GH card ID', d.patientGhCardId], ['Patient date of birth', apiDate(d.patientDob)],
            ['Patient age', d.patientAge], ['Employee ID', d.employeeId], ['Relationship with insured', d.relationshipWithInsured]]} />
        </Section>
        <div className="grid" style={{ alignContent: 'start' }}>
          <Section icon="users" title="Insured person information">
            <Rows rows={[['Insured ID', d.insuredId], ['Insured name', d.insuredName], ['Insured GH card ID', d.insuredGhCardId]]} />
          </Section>
          <Section icon="rupee" title="Claim financial summary">
            <div className="pd-money">
              <div className="pd-m"><div className="l">Co-pay amount</div><div className="v">{money(d.coPayAmount)}</div></div>
              <div className="pd-m"><div className="l">Amount requested</div><div className="v">{money(d.amountRequested)}</div></div>
              <div className="pd-m"><div className="l">Amount authorised</div><div className="v">{money(d.amountAuthorised)}</div></div>
            </div>
          </Section>
        </div>
      </div>
      <div className="mt16"><SubHeads rows={res.claimSubHeadDetails} /></div>
      {/* Loaded once the claim is known (data.claimId), each independently of the others. */}
      <div className="mt16"><DocumentsSection claimId={sectionClaimId(d.claimId)} /></div>
      <div className="mt16"><LettersSection claimId={sectionClaimId(d.claimId)} /></div>
      <div className="mt16"><CommunicationSection claimId={sectionClaimId(d.claimId)} /></div>
    </div>
  );
}

export function AgentClaimDetailsApi({ ccn }: { ccn: string }) {
  const claimId = claimIdFromCcn(ccn);
  const [force, setForce] = useState(0);
  const [err, setErr] = useState('');
  const load = useAsync(() => (claimId === null ? Promise.reject(new Error('invalid')) : loadClaimDetails(claimId, { force: force > 0 }).then(
    r => { setErr(''); return r; },
    (e: unknown) => { setErr(e instanceof ApiError ? e.message : ''); throw e; },
  )), [claimId, force]);
  const refresh = () => setForce(f => f + 1);
  const res = load.status === 'ok' ? load.data : claimId !== null ? cachedClaimDetails(claimId) : undefined;

  if (claimId === null) return (
    <><Head /><div className="card"><EmptyState icon="alert" title="Invalid claim ID" sub="This link does not contain a valid claim ID. Open the claim from the Claims search instead." /></div></>
  );
  if (!res && load.status === 'loading') return (
    <><Head />
      <div aria-busy="true" aria-label="Loading claim details">
        <div className="card pd-skhero"><div className="sk" style={{ width: '30%' }} /><div className="sk" style={{ width: '55%', height: 22 }} /><div className="sk" style={{ width: '40%' }} /></div>
        <div className="grid g2 mt16">{[0, 1].map(i => <div key={i} className="card"><div className="card-b skrow">{Array.from({ length: 5 }, (_, k) => <div key={k} className="sk" style={{ width: `${86 - k * 7}%` }} />)}</div></div>)}</div>
      </div></>
  );
  if (!res) return (
    <><Head /><div className="card"><EmptyState icon="alert" title="Could not load claim details" sub={err || 'Something went wrong while loading this claim. Please try again.'}
      action={<button className="btn sec sm" onClick={refresh}><Icon name="refresh" /> Retry</button>} /></div></>
  );
  return (
    <>
      <Head onRefresh={refresh} busy={load.status === 'loading'} />
      {load.status === 'error' && <div className="alert warn mb16" role="status"><Icon name="alert" /><div>Could not refresh claim details. Showing the details loaded earlier in this session.</div></div>}
      <Details res={res} />
    </>
  );
}
