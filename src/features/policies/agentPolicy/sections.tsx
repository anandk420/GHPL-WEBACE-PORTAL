/*
 * Presentation sections for one Agent Policies record (Policy details, agent, API mode).
 * Values are shown exactly as returned: no derived names, no code-to-label mappings that the project
 * cannot verify (gender, relation, state, plan, policy type stay as the API sends them).
 */
import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { InfoRow } from '../../../components/ui/basics';
import { apiDate, inr, v } from '../../../lib/format';
import { policyFlagStatus, type AgentPolicyRecord } from '../../../services/agentPolicies';
import { RoomRentButton } from './RoomRentEligibility';

type R = AgentPolicyRecord;
const NA = 'Not available';

/** Number with Indian digit grouping, "-" when empty. */
const num = (n: number | null | undefined) => (n === null || n === undefined || isNaN(Number(n)) ? '-' : Number(n).toLocaleString('en-IN'));

/** Card with an icon heading, used by every section. */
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

const Rows = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="info pd-dl">{rows.map(([l, x]) => <InfoRow key={l} label={l} value={x} />)}</dl>
);

export function StatusBadge({ r }: { r: R }) {
  const s = policyFlagStatus(r);
  return (
    <span className={`badge ${s.tone}`} title={s.known ? undefined : `Active flag: ${v(r.policyActiveFlag)}, expired flag: ${v(r.policyExpiredFlag)}`}>
      {s.label}
    </span>
  );
}

/** Highlight band: policy name, holder, status, insurer and the key figures. */
export function PolicyHero({ r }: { r: R }) {
  const s = policyFlagStatus(r);
  return (
    <div className="hero pd-hero">
      <div className="row wrap" style={{ justifyContent: 'space-between', gap: 8 }}>
        <span className="pill-w"><Icon name="shield" /> {r.insurerName ?? 'Insurer not available'}</span>
        <span className="pill-w" title={s.known ? undefined : `Active flag: ${v(r.policyActiveFlag)}, expired flag: ${v(r.policyExpiredFlag)}`}>
          <Icon name={s.label === 'Active' ? 'check' : s.known ? 'clock' : 'info'} /> {s.label}
        </span>
      </div>
      <h2 className="pd-hero-t">{r.policyNumber ?? 'Policy name not available'}</h2>
      <div className="muted">
        {r.policyHolderName ?? 'Policy holder not available'} · Policy number {r.insuredPolicyNo ?? NA}
      </div>
      <div className="hstats">
        <div><b>{inr(r.sumInsured)}</b><span>Sum insured</span></div>
        <div><b>{inr(r.cumulativeBonus)}</b><span>Cumulative bonus</span></div>
        <div><b>{inr(r.premium)}</b><span>Premium</span></div>
        <div><b>{apiDate(r.policyFromDate)} to {apiDate(r.policyToDate)}</b><span>Policy period</span></div>
      </div>
    </div>
  );
}

export function PolicyOverview({ r }: { r: R }) {
  return (
    <Section icon="shield" title="Policy overview" sub="Policy as returned for this record"
      aside={<div className="row wrap gap8" style={{ alignItems: 'center' }}><StatusBadge r={r} /><RoomRentButton r={r} /></div>}>
      <Rows rows={[
        ['Policy name', r.policyNumber],
        ['Policy holder', r.policyHolderName],
        ['Policy number', r.insuredPolicyNo],
        ['Policy ID', r.policyId],
        ['Policy start date', apiDate(r.policyFromDate)],
        ['Policy end date', apiDate(r.policyToDate)],
        ['Policy inception date', apiDate(r.policyInceptionDate)],
        ['Sum insured', inr(r.sumInsured)],
        ['Cumulative bonus', inr(r.cumulativeBonus)],
        ['Policy status', <StatusBadge r={r} />],
        ['Total lives', num(r.totalLives)],
        ['Initial lives', num(r.initialLives)],
        ['Group name', r.groupName],
        ['UIN number', r.uinNumber],
      ]} />
    </Section>
  );
}

export function MemberInfo({ r }: { r: R }) {
  return (
    <Section icon="user" title="Insured member information" sub={r.insuredName ?? 'Insured name not available'}>
      <Rows rows={[
        ['Insured person ID', r.insuredPersonId],
        ['Insured name', r.insuredName ?? NA],
        ['Agent code', r.agentCode],
        ['Customer ID', r.customerId],
        ['GHPL card ID', r.ghplCardId],
        ['Insurer card ID', r.insurerCardId],
        ['Date of birth', apiDate(r.dateOfBirth)],
        ['Age', r.age],
        ['Gender', r.gender],
        ['Marital status', r.maritalStatus],
        ['Occupation', r.occupation],
        ['Blood group', r.bloodGroup],
        ['Relation code', r.relationCode],
        ['Date of joining', apiDate(r.dateOfJoining)],
        ['Date of leaving', apiDate(r.dateOfLeaving)],
        ['Insured inception date', apiDate(r.insuredInceptionDate)],
        ['Grade', r.grade],
        ['Member code', r.memberCode],
      ]} />
    </Section>
  );
}

export function PremiumInfo({ r }: { r: R }) {
  const money: [string, number | null][] = [['Sum insured', r.sumInsured], ['Premium', r.premium], ['Net premium with tax', r.netPremiumWithTax]];
  return (
    <Section icon="rupee" title="Premium and coverage">
      <div className="pd-money">
        {money.map(([l, x]) => <div key={l} className="pd-m"><div className="l">{l}</div><div className="v">{inr(x)}</div></div>)}
      </div>
      <Rows rows={[
        ['Cumulative bonus', inr(r.cumulativeBonus)],
        ['Basic premium', inr(r.basicPremium)],
        ['Policy net premium', inr(r.policyNetPremium)],
        ['Plan opted', r.planOpted],
        ['Policy subtype ID', r.policySubtypeId],
        ['Policy type', r.policyType],
        ['Policy year', r.policyYear],
        ['Policy renewal type', r.policyRenewType],
      ]} />
    </Section>
  );
}

export function InsurerInfo({ r }: { r: R }) {
  return (
    <Section icon="building" title="Insurer information">
      <dl className="info pd-dl one">
        <InfoRow label="Insurer name" value={r.insurerName} />
        <InfoRow label="Insurer code" value={r.insurerCode} />
        <InfoRow label="Underwriter ID" value={r.underwriterId} />
        <InfoRow label="Underwriter code" value={r.underwriterCode} />
      </dl>
    </Section>
  );
}

const Tel = ({ n }: { n: string | null }) => (n ? <a className="linkbtn" href={`tel:${n.replace(/[^\d+]/g, '')}`}>{n}</a> : <>-</>);
const Mail = ({ e }: { e: string | null }) => (e && /^[^\s@]+@[^\s@]+$/.test(e) ? <a className="linkbtn" href={`mailto:${e}`}>{e}</a> : <>{v(e)}</>);

export function TpaOffice({ r }: { r: R }) {
  return (
    <Section icon="pin" title="TPA office information" sub={r.tpaOfficeName ?? undefined}>
      <div className="pd-addr">
        <div className="pd-addr-a">
          <div className="sec-t"><Icon name="building" /> Office address</div>
          <dl className="info pd-dl one">
            <InfoRow label="TPA office ID" value={r.tpaOfficeId} />
            <InfoRow label="TPA office name" value={r.tpaOfficeName} />
            <InfoRow label="Address line 1" value={r.tpaAddress1} />
            <InfoRow label="Address line 2" value={r.tpaAddress2} />
            <InfoRow label="City" value={r.tpaCity} />
            <InfoRow label="State" value={r.tpaState} />
            <InfoRow label="PIN code" value={r.tpaPincode} />
          </dl>
        </div>
        <div className="pd-contacts" aria-label="TPA office contacts">
          <div className="sec-t"><Icon name="phone" /> Contacts</div>
          <div className="pd-c"><Icon name="phone" /><div><div className="l">Phone number</div><Tel n={r.tpaPhoneNumber} /></div></div>
          <div className="pd-c"><Icon name="file" /><div><div className="l">Fax number</div>{v(r.tpaFaxNumber)}</div></div>
          <div className="pd-c"><Icon name="mail" /><div><div className="l">Branch head email</div><Mail e={r.tpaBranchHeadEmail} /></div></div>
          <div className="pd-c"><Icon name="mail" /><div><div className="l">Operations head email</div><Mail e={r.tpaOperationsHeadEmail} /></div></div>
        </div>
      </div>
    </Section>
  );
}
