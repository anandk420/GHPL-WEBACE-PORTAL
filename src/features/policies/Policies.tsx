/* Policy details: member view "My coverage" (dash.js) and the search view (screens1.js). */
import { useState } from 'react';
import { M, MEMBERS, TPA } from '../../data/mock';
import type { Member, Policy } from '../../data/types';
import { apiAuth, useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, CardError, CardSkeleton, EmptyState, Field, InfoRow, Options, PageHead } from '../../components/ui/basics';
import { Meter } from '../../components/ui/charts';
import { useCsvExport, useDownload } from '../../components/ui/overlays';
import { daysTo, dt, exportCSV, inr } from '../../lib/format';
import { setPersisted, usePersisted } from '../../lib/persist';
import { bucketLabel, EXPIRY_BUCKETS, inBucket, isExpired, memberSummary } from '../../services/policies';
import { useAsync } from '../../lib/useAsync';
import { call } from '../../services/http';
import { claimsFor, isMember, membersFor, policiesFor, polLabel } from '../../services/scope';
import { MiniCard } from '../dashboard/parts';
import { useRoomRent } from './RoomRent';
import { useFocusIntent } from '../../lib/useFocusIntent';
import { AgentPolicyDetails } from './agentPolicy/AgentPolicyDetails';

/* ---------- member: My coverage ---------- */
function MyCoverage() {
  const { role } = useAuthed();
  const dl = useDownload(), room = useRoomRent();
  const list = policiesFor(role).slice().sort((a, b) => b.active - a.active);
  const [pid, setPid] = usePersisted<number>('mc.pid', list[0].id);
  const p = list.find(x => x.id === pid) ?? list[0];
  const mem = membersFor(role).filter(m => m.currentPolicyId === String(p.id));
  const cl = claimsFor(role).filter(x => x.pid === p.id);
  const total = p.si + (p.bonus || 0), used = cl.reduce((s, x) => s + (x.authAmt || 0), 0), pct = Math.min(1, used / total);
  return (
    <>
      <div className="ph greet"><div><h1>My coverage</h1><p>Your policy, members and what is left to use.</p></div></div>
      {list.length > 1 && (
        <div className="row wrap mb16" role="tablist" aria-label="Policies">
          {list.map(x => (
            <button key={x.id} className={`btn ${x.id === p.id ? 'pri' : 'sec'} sm`} role="tab" aria-selected={x.id === p.id} onClick={() => setPid(x.id)}>
              {x.name.replace(' (renewed)', '').replace('Corporate ', '')} {x.active ? '' : '(old)'}
            </button>
          ))}
        </div>
      )}
      <div className="hero mb16">
        <div className="row wrap" style={{ justifyContent: 'space-between' }}><span className="pill-w"><Icon name="shield" /> {p.insurer}</span><span className="pill-w">{p.active ? 'Active' : 'Expired'}</span></div>
        <h2 style={{ margin: '14px 0 2px', fontSize: 20, fontFamily: 'var(--display)' }}>{p.name}</h2>
        <div className="muted">{p.no} · {dt(p.from)} to {dt(p.to)}</div>
        <div className="hstats">
          <div><b>{inr(total - used)}</b><span>Remaining</span></div><div><b>{inr(p.si)}</b><span>Base cover</span></div>
          <div><b>{inr(p.bonus || 0)}</b><span>Bonus cover</span></div><div><b>{inr(used)}</b><span>Used</span></div>
        </div>
        <Meter pct={Math.max(2, pct * 100)} style={{ marginTop: 16 }} />
      </div>
      <div className="page2">
        <div className="stack-y">
          <div className="card"><div className="card-h"><h2>Who is covered</h2></div>
            <div className="card-b" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: 12 }}>
              {mem.length ? mem.map(m => <MiniCard key={m.cardId} m={m} />) : <EmptyState icon="users" title="No members" />}
            </div></div>
          <div className="card"><div className="card-h"><h2>Policy details</h2></div>
            <div className="card-b"><dl className="info">
              {([['Plan', p.plan || p.ptype], ['Policy type', p.ptype], ['Policy holder', p.holder], ['Insurer', p.insurer], ['Premium paid', inr(p.withTax)], ['Policy start', dt(p.incep)], ['UIN', p.uin], ['TPA', 'Good Health TPA']] as [string, string][])
                .map(r => <InfoRow key={r[0]} label={r[0]} value={r[1]} />)}
            </dl></div></div>
        </div>
        <div className="stack-y">
          <div className="card"><div className="card-b">
            <div className="row"><div className="kpi-i"><Icon name="hospital" /></div><div className="grow"><b>Room rent limits</b><div className="small muted">See what your policy pays per day for room and ICU.</div></div></div>
            <button className="btn sec sm mt16" id="rrb" onClick={() => room(p)}><Icon name="search" /> Check room rent</button>
          </div></div>
          <div className="card"><div className="card-b">
            <b>Need your policy copy?</b><div className="small muted mt8">Download the schedule and terms.</div>
            <button className="btn pri sm mt16" onClick={() => dl(`Policy copy ${p.no}`)}><Icon name="download" /> Download policy</button>
          </div></div>
        </div>
      </div>
    </>
  );
}

/* ---------- search view ---------- */
const polStatus = (p: Policy) => (p.active === 1 && p.expired === 0 ? <Badge s="Active" /> : p.expired === 1 ? <span className="badge draft">Expired</span> : <span className="badge draft plain">Status unavailable</span>);

function PolicyAcc({ p, open: open0, role, selected, onSelect, go }: { p: Policy; open: boolean; role: string; selected?: boolean; onSelect?: (on: boolean) => void; go?: (path: string) => void }) {
  const [open, setOpen] = useState(open0);
  const room = useRoomRent();
  const mem = isMember(role) ? MEMBERS.find(m => m.currentPolicyId === String(p.id) && m.relationship === 'SELF' && (role === 'insured' ? m.familyId === '5520101' : m.familyId === '4410021')) : null;
  return (
    <section className="acc" data-pid={p.id}>
      <div className="row" style={{ alignItems: 'center' }}>
        {onSelect && <label className="chk" style={{ paddingLeft: 18 }}><input type="checkbox" checked={!!selected} onChange={e => onSelect(e.target.checked)} aria-label={`Select ${p.name} for export`} /></label>}
        <button className="acc-h" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{ flex: 1, minWidth: 0 }}>
          <div className="kpi-i" style={{ width: 36, height: 36 }}><Icon name="shield" /></div>
          <div className="grow"><div>{p.name}</div><div className="small muted" style={{ fontWeight: 400 }}>{p.no} · {dt(p.from)} to {dt(p.to)}</div></div>
          {polStatus(p)}<Icon name="chevd" className="chev" />
        </button>
      </div>
      <div className={`acc-b ${open ? '' : 'hide'}`}><div className="card-b">
        <div className="stat-strip mb16">
          <div><div className="l">Sum insured</div><div className="v">{inr(p.si)}</div></div>
          <div><div className="l">Cumulative bonus</div><div className="v">{inr(p.bonus)}</div></div>
          <div><div className="l">Premium</div><div className="v">{inr(p.premium)}</div></div>
          <div><div className="l">Total lives</div><div className="v">{p.lives.toLocaleString('en-IN')}</div></div>
        </div>
        <div className="grid g2">
          <div><h3 className="sec-t"><Icon name="file" /> Policy overview</h3>
            <dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
              <InfoRow label="Policy name" value={p.name} /><InfoRow label="Policy holder" value={p.holder} /><InfoRow label="Policy number" value={p.no} /><InfoRow label="Policy ID" value={p.id} />
              <InfoRow label="Start date" value={dt(p.from)} /><InfoRow label="End date" value={dt(p.to)} /><InfoRow label="Inception date" value={dt(p.incep)} />
              <InfoRow label="Group name" value={p.group} /><InfoRow label="UIN number" value={p.uin} /><InfoRow label="Initial lives" value={p.initial} />
            </dl></div>
          <div><h3 className="sec-t"><Icon name="rupee" /> Premium and coverage</h3>
            <dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
              <InfoRow label="Basic premium" value={inr(p.basic)} /><InfoRow label="Premium" value={inr(p.premium)} /><InfoRow label="Policy net premium" value={inr(p.net)} />
              <InfoRow label="Net premium with tax" value={inr(p.withTax)} /><InfoRow label="Plan opted" value={p.plan} /><InfoRow label="Policy type" value={p.ptype} />
              <InfoRow label="Policy year" value={p.pyear} /><InfoRow label="Renewal type" value={p.renew} />
            </dl>
            <h3 className="sec-t" style={{ marginTop: 16 }}><Icon name="building" /> Insurer</h3>
            <dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>
              <InfoRow label="Insurer name" value={p.insurer} /><InfoRow label="Insurer code" value={p.uwId} /><InfoRow label="Underwriter code" value={p.uwCode} />
            </dl></div>
        </div>
        {mem && <>
          <h3 className="sec-t" style={{ marginTop: 20 }}><Icon name="user" /> Insured member</h3>
          <dl className="info" style={{ margin: 0 }}>
            <InfoRow label="Insured name" value={mem.insuredName} /><InfoRow label="GH card ID" value={mem.cardId} /><InfoRow label="Date of birth" value={dt(mem.dob)} />
            <InfoRow label="Age / gender" value={`${mem.age} / ${mem.gender}`} /><InfoRow label="Employee ID" value={mem.empId} /><InfoRow label="Relation code" value={mem.relationCode} />
            <InfoRow label="Date of joining" value={dt(mem.doj)} /><InfoRow label="Date of leaving" value={dt(mem.dol)} />
          </dl>
        </>}
        {role === 'agent' && go && <MemberCoverage p={p} role={role} go={go} />}
        <h3 className="sec-t" style={{ marginTop: 20 }}><Icon name="pin" /> TPA office</h3>
        <div className="card" style={{ boxShadow: 'none', background: 'var(--surface-2)' }}><div className="card-b grid g2">
          <div><b>{TPA.office}</b><div className="muted">{TPA.a1}<br />{TPA.a2}<br />{TPA.city}, State code {TPA.state} - {TPA.pin}</div></div>
          <div className="grid" style={{ gap: 6 }}>
            <div className="row gap8"><Icon name="phone" /> {TPA.phone} <span className="muted small">Fax {TPA.fax}</span></div>
            <div className="row gap8"><Icon name="mail" /> {TPA.head}</div>
            <div className="row gap8 muted"><Icon name="mail" /> Operations head email: -</div>
          </div>
        </div></div>
        <div style={{ marginTop: 16 }}><button className="btn sec" onClick={() => room(p)}><Icon name="hospital" /> View room rent eligibility</button></div>
      </div></div>
    </section>
  );
}

/* ---------- Retail Agent: family / member coverage summary (spec 8.2) ---------- */
function MemberCoverage({ p, role, go }: { p: Policy; role: string; go: (path: string) => void }) {
  const s = memberSummary(role, p);
  const toEcard = (m: Member) => { setPersisted('ec.agent', { q: { id: m.cardId, pol: String(p.id), ins: '', ps: '', holder: '' }, res: [m] }); go('ecards'); };
  const toClaims = (m: Member) => { setPersisted('cq', { v: { pol: String(p.id), n: '', id: '', st: '', pn: '', ty: '', g: m.cardId, from: '', to: '', cat: '' }, searched: true }); go('claims'); };
  return (
    <>
      <h3 className="sec-t" style={{ marginTop: 20 }}><Icon name="users" /> Members and coverage</h3>
      {!s.total ? <EmptyState icon="users" title="No member records" sub="No members on this policy are in your portfolio." /> : <>
        <div className="stat-strip mb16">
          <div><div className="l">Insured members</div><div className="v">{s.total}</div></div>
          <div><div className="l">Primary insured (self)</div><div className="v">{s.primary}</div></div>
          <div><div className="l">Dependants</div><div className="v">{s.dependants}</div></div>
        </div>
        <div className="row wrap gap8 mb16" aria-label="Members by relationship">{s.rel.map(([r, n]) => <span key={r} className="chip">{r}: {n}</span>)}</div>
        <div className="tw"><table className="tbl stack">
          <thead><tr><th>Member</th><th>Relationship</th><th>E-card ID</th><th className="r">Age</th><th>Joined</th><th className="r">Actions</th></tr></thead>
          <tbody>{s.mem.map(m => (
            <tr key={m.cardId}><td data-l="Member"><b>{m.insuredName}</b></td><td data-l="Relationship">{m.relationship}</td><td data-l="E-card ID" className="nw">{m.cardId}</td>
              <td data-l="Age" className="r">{m.age}</td><td data-l="Joined" className="nw">{dt(m.doj)}</td>
              <td className="act-c"><div className="act">
                <button className="btn sec sm" onClick={() => toEcard(m)} aria-label={`E-card for ${m.insuredName}`}><Icon name="card" /> E-card</button>
                <button className="btn sec sm" onClick={() => toClaims(m)} aria-label={`Claims for ${m.insuredName}`}><Icon name="file" /> Claims</button>
              </div></td></tr>
          ))}</tbody>
        </table></div>
        <p className="small muted" style={{ margin: '8px 0 0' }}>Member status, e-card availability and recent additions or removals are not available in the member records.</p>
      </>}
    </>
  );
}

/* ---------- Retail Agent: policy expiry intelligence (spec 8.1) ---------- */
function ExpiryStrip({ list, pick, onPick }: { list: Policy[]; pick: string; onPick: (k: string) => void }) {
  const cards: [string, string, number, string][] = [
    ...EXPIRY_BUCKETS.map(b => [b.k, `Expiring in ${b.l}`, list.filter(p => inBucket(p, b.k)).length, 'clock'] as [string, string, number, string]),
    ['expired', 'Already expired', list.filter(p => inBucket(p, 'expired')).length, 'alert'],
  ];
  return (
    <section className="mb16" aria-label="Policy expiry">
      <div className="row wrap mb16" style={{ justifyContent: 'space-between', gap: 8 }}>
        <span className="small muted">Policy end dates, counted from today. Each policy is in one window only. Select a window to list its policies.</span>
        {pick && <button className="btn ghost sm" onClick={() => onPick('')}><Icon name="x" /> Clear expiry filter</button>}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12 }}>
        {cards.map(([k, l, n, icon]) => (
          <button key={k} type="button" className={`tile ${pick === k ? 'accent' : ''}`} aria-pressed={pick === k} onClick={() => onPick(pick === k ? '' : k)}
            style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }}>
            <div className="l"><Icon name={icon} /> {l}</div><div className="v">{n}</div>
          </button>
        ))}
      </div>
    </section>
  );
}

function PolicySearch() {
  const { role, can, go } = useAuthed();
  const agent = role === 'agent';
  const csv = useCsvExport();
  const list = policiesFor(role);
  const [sel, setSel] = useState('');
  const [q, setQ] = useState('');
  const [bucket, setBucket] = usePersisted('pol.bucket', '');
  const [picked, setPicked] = useState<number[]>([]);
  const [scope, setScope] = useState('all');
  const load = useAsync(() => call(600, () => true), []);
  const rows = list.filter(p => (!sel || String(p.id) === sel) && (!q || (p.name + p.no + p.holder).toLowerCase().includes(q.toLowerCase())) && (!agent || !bucket || inBucket(p, bucket)));
  const POL_COLS: [string, string][] = [['no', 'Policy number'], ['name', 'Policy'], ['holder', 'Holder'], ['from', 'From'], ['to', 'To'], ['si', 'Sum insured']];
  const exp = () => csv('Export policies', exportCSV(POL_COLS, list), list.length);
  /** Agent export scopes (spec 8.3). Each file ends with its scope, the applied filters and the export date. */
  const filters = [sel && `Policy: ${list.find(p => String(p.id) === sel)?.no}`, q && `Search: ${q}`, bucket && `Expiry: ${bucketLabel(bucket)}`].filter(Boolean).join('; ') || 'None';
  const footer = (what: string) => `\n\nExport,${what}\nFilters applied,"${filters}"\nExported on,${dt(new Date().toISOString().slice(0, 10))}`;
  const agentExport = () => {
    if (scope === 'selected') { const r = list.filter(p => picked.includes(p.id)); csv('Export selected policies', exportCSV(POL_COLS, r) + footer('Selected policies'), r.length); }
    else if (scope === 'members') {
      const r = rows.flatMap(p => memberSummary(role, p).mem.map(m => ({ no: p.no, name: p.name, member: m.insuredName, relationship: m.relationship, cardId: m.cardId, age: m.age, gender: m.gender })));
      csv('Export policies with member summary', exportCSV([['no', 'Policy number'], ['name', 'Policy'], ['member', 'Member'], ['relationship', 'Relationship'], ['cardId', 'E-card ID'], ['age', 'Age'], ['gender', 'Gender']], r) + footer('Policies with member summary'), r.length);
    } else if (scope === 'expiring') {
      const r = list.filter(p => !isExpired(p) && daysTo(p.to) <= 60).map(p => ({ ...p, window: EXPIRY_BUCKETS.find(b => inBucket(p, b.k))?.l ?? '', days: daysTo(p.to) }));
      csv('Export expiring policies', exportCSV([...POL_COLS, ['days', 'Days to expiry'], ['window', 'Window']], r) + footer('Policies expiring within 60 days'), r.length);
    } else csv('Export policies', exportCSV(POL_COLS, rows) + footer('All policies in the current view'), rows.length);
  };
  return (
    <>
      <PageHead title={M.policies.l} sub="View policy, insured member, insurer and TPA information."
        actions={!can('policies', 'export') ? null : agent ? (
          <div className="row wrap gap8" style={{ alignItems: 'center' }}>
            <label className="sr" htmlFor="pexs" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Export scope</label>
            <select className="sel" id="pexs" value={scope} onChange={e => setScope(e.target.value)} style={{ width: 'auto' }}>
              <Options list={[['all', 'Policies in view'], ['selected', `Selected policies (${picked.length})`], ['members', 'With member summary'], ['expiring', 'Expiring within 60 days']]} />
            </select>
            <button className="btn sec" onClick={agentExport} disabled={scope === 'selected' && !picked.length}><Icon name="download" /> Export</button>
          </div>
        ) : <button className="btn sec" onClick={exp}><Icon name="download" /> Export list</button>} />
      {agent && <ExpiryStrip list={list} pick={bucket} onPick={setBucket} />}
      <div className="card mb16"><div className="card-b row wrap" style={{ alignItems: 'flex-end' }}>
        <Field id="psel" label="Select policy" cls="grow"><select className="sel" id="psel" value={sel} onChange={e => setSel(e.target.value)}><Options list={list.map(p => [p.id, polLabel(p)])} placeholder="--All--" /></select></Field>
        <Field id="pq" label="Search" cls="grow"><input className="inp" id="pq" value={q} onChange={e => setQ(e.target.value)} placeholder="Policy name, number or holder" /></Field>
      </div></div>
      <div id="pbody">
        {load.status === 'loading' && <CardSkeleton n={6} />}
        {load.status === 'error' && <CardError onRetry={load.reload} />}
        {load.status === 'ok' && (rows.length
          ? rows.map((p, i) => <PolicyAcc key={`${sel}|${q}|${p.id}`} p={p} role={role} open={rows.length === 1 || i === 0}
              {...(agent ? { go, selected: picked.includes(p.id), onSelect: (on: boolean) => setPicked(x => (on ? [...x, p.id] : x.filter(y => y !== p.id))) } : {})} />)
          : <div className="card"><EmptyState icon="shield" title={bucket ? 'No policies in this window' : 'No policy details found'} sub={bucket ? `${bucketLabel(bucket)}: no policies in your portfolio.` : 'No policies match your selection.'} /></div>)}
      </div>
    </>
  );
}

export function Policies() {
  const { role } = useAuthed();
  useFocusIntent('policies', 'pq');
  // Agent sign-in through the login API: policy details come from the Agent Policies API, never prototype data.
  if (apiAuth && role === 'agent') return <AgentPolicyDetails />;
  return isMember(role) ? <MyCoverage /> : <PolicySearch />;
}
