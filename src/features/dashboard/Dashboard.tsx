/* Role-specific home screens (dash.js). */
import { useState, type FormEvent } from 'react';
import { MEMBERS } from '../../data/mock';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, GreetHead, Skeleton } from '../../components/ui/basics';
import { Meter, Ring, Spark } from '../../components/ui/charts';
import { useModal, useToast } from '../../components/ui/overlays';
import { GoBtn } from '../../components/GoBtn';
import { daysTo, dt, firstName, greet, initials, inr, titleCase } from '../../lib/format';
import { claimsFor, membersFor, policiesFor } from '../../services/scope';
import { isClosed, needsAct } from '../../services/claims';
import { lst, setStatus } from '../../services/lists';
import { auditPush } from '../../services/admin';
import { simulate } from '../../services/http';
import { useData } from '../../services/store';
import { ClaimCard, MiniCard, QaGrid, Tile, TILE_GRID } from './parts';
import { ActionCentre } from './ActionCentre';

const useGreetTitle = () => { const { user } = useAuthed(); return <>{greet()}, {firstName(user.name)} 👋</>; };
const useProto = () => { const toast = useToast(); return (t: string) => toast('info', t, 'This is a prototype action.'); };

/* ---------- member-style home (insured + employee) ---------- */
function MemberHome() {
  const { role, user } = useAuthed();
  useData();
  const title = useGreetTitle(), proto = useProto();
  const emp = role === 'emp';
  const cl = claimsFor(role).slice().sort((a, b) => b.hospFrom.localeCompare(a.hospFrom));
  const pols = policiesFor(role).filter(p => p.active === 1);
  const total = pols.reduce((s, p) => s + p.si + (p.bonus || 0), 0);
  const used = cl.filter(x => x.pid && pols.some(p => p.id === x.pid)).reduce((s, x) => s + (x.authAmt || 0), 0);
  const mem = membersFor(role).filter(m => pols.some(p => String(p.id) === m.currentPolicyId));
  const base = pols[0];
  const open = cl.filter(x => !isClosed(x.stateDesc));
  const act = cl.find(x => needsAct(x.stateDesc));
  const rd = daysTo(base.to);
  const pct = Math.min(1, used / total);
  const { go } = useAuthed();
  return (
    <>
      <GreetHead title={title} sub={emp ? `Covered through ${user.org}` : 'Here is your health cover at a glance.'} />
      {act && (
        <div className="alertbar mb16"><Icon name="alert" size="l" />
          <div className="grow"><b>Action needed on a claim.</b> {titleCase(act.patientName)}'s claim for {act.disease.toLowerCase()} is waiting for {act.stateDesc === 'Deficiency' ? 'documents' : 'your reply'}.</div>
          <button className="btn sm white" onClick={() => go(`claims/${act.ccn}`)}>Fix now</button>
        </div>
      )}
      <div className="page2">
        <div className="stack-y">
          <div className="hero">
            <div className="row wrap" style={{ justifyContent: 'space-between' }}>
              <span className="pill-w"><Icon name="shield" /> {emp ? 'Group cover' : 'Family floater'} · Active</span>
              <span className="pill-w">{rd > 0 ? `Renews in ${rd} days` : 'Expired'}</span>
            </div>
            <div style={{ marginTop: 18 }} className="muted">Cover remaining</div>
            <div className="hero-n">{inr(total - used)}</div>
            <Meter pct={Math.max(2, pct * 100)} label="Cover used" style={{ marginTop: 14 }} />
            <div className="hstats">
              <div><b>{inr(used)}</b><span>Used so far</span></div>
              <div><b>{inr(total)}</b><span>Total cover{emp && pols.length > 1 ? ' (incl. top-up)' : ''}</span></div>
              <div><b>{mem.length}</b><span>Members covered</span></div>
            </div>
          </div>
          <QaGrid items={[['ecards', 'E-cards', 'card'], ['intimate', 'Raise a claim', 'plus'], ['hospitals', 'Find hospital', 'hospital'], ['support', 'Get help', 'help']]} />
          <div className="card">
            <div className="card-h"><h2>Your claims</h2><GoBtn r="claims" cls="btn ghost sm">See all</GoBtn></div>
            <div className="card-b">{open.length ? <div style={{ display: 'grid', gap: 14 }}>{open.slice(0, 2).map(x => <ClaimCard key={x.ccn} x={x} />)}</div>
              : <EmptyState icon="check" title="No open claims" sub="Everything is settled. Stay healthy!" />}</div>
          </div>
        </div>
        <div className="stack-y">
          <div className="card">
            <div className="card-h"><h2>Your e-cards</h2><GoBtn r="ecards" cls="btn ghost sm">All</GoBtn></div>
            <div className="card-b" style={{ display: 'grid', gap: 12 }}>{mem.slice(0, 3).map(m => <MiniCard key={m.cardId} m={m} />)}</div>
          </div>
          {emp ? (
            <div className="card"><div className="card-b">
              <div className="row"><div className="kpi-i"><Icon name="building" /></div><div className="grow"><b>HR desk</b><div className="small muted">Sneha Iyer · Meridian Software</div></div></div>
              <div className="row mt16" style={{ gap: 8 }}>
                <button className="btn sec sm grow" onClick={() => proto('Calling HR desk')}><Icon name="phone" /> Call</button>
                <button className="btn sec sm grow" onClick={() => proto('Opening email to HR')}><Icon name="mail" /> Email</button>
              </div>
            </div></div>
          ) : (
            <div className="card"><div className="card-b">
              <div className="row"><div className="kpi-i"><Icon name="refresh" /></div><div className="grow"><b>Renewal on {dt(base.to)}</b><div className="small muted">{rd} days to go. Your agent will help you renew.</div></div></div>
              <Meter cls="dk mt16" pct={Math.max(4, 100 - rd / 3.65)} />
            </div></div>
          )}
          <div className="card" style={{ background: 'var(--grad-soft)' }}><div className="card-b">
            <div className="row"><div className="kpi-i" style={{ background: 'var(--surface)' }}><Icon name="hospital" /></div><div className="grow"><b>Cashless at 7,400+ hospitals</b><div className="small muted">Show your e-card at the desk. No upfront payment.</div></div></div>
            <GoBtn r="hospitals" cls="btn pri sm" style={{ marginTop: 14 }}>Find a hospital near you</GoBtn>
          </div></div>
        </div>
      </div>
    </>
  );
}

/* ---------- agent ---------- */
function AgentHome() {
  const { role, go } = useAuthed();
  useData();
  const title = useGreetTitle(), proto = useProto();
  const due = lst('customers').rows.filter(r => r.status === 'Renewal due');
  const cl = claimsFor(role).filter(x => needsAct(x.stateDesc) || x.stateDesc === 'Under Process');
  return (
    <>
      <GreetHead title={title} sub="Your book, renewals and claims that need a nudge." right={<GoBtn r="customers" cls="btn pri">Add customer</GoBtn>} />
      <div className="page2">
        <div className="stack-y">
          <div className="hero">
            <span className="pill-w"><Icon name="trend" /> December target</span>
            <div className="hero-n" style={{ marginTop: 14 }}>14 <span style={{ fontSize: 18, fontWeight: 600, opacity: 0.85 }}>of 20 policies</span></div>
            <Meter pct={70} style={{ marginTop: 12 }} />
            <div className="hstats"><div><b>6 more</b><span>to hit your target</span></div><div><b>{inr(18240000)}</b><span>Premium book</span></div><div><b>128</b><span>Policies serviced</span></div></div>
          </div>
          <ActionCentre />
          <div className="card">
            <div className="card-h"><h2>Renewals due soon</h2><span className="badge warn">{due.length} due</span></div>
            <div className="card-b">{due.length ? due.map(r => {
              const d = daysTo(String(r.renew)), name = String(r.name);
              return (
                <div key={name} className="act-row"><div className="avatar">{initials(name)}</div>
                  <div className="grow"><b>{name}</b><div className="small muted">{inr(r.prem)} premium · due {dt(String(r.renew))}</div></div>
                  <span className={`sla ${d < 30 ? 'hot' : 'mid'}`}>{d} days</span>
                  <button className="btn sec sm" aria-label={`Call ${name}`} onClick={() => proto(`Calling ${name}`)}><Icon name="phone" /></button>
                  <button className="btn pri sm" onClick={() => proto(`Reminder sent to ${name}`)}><Icon name="send" /> Remind</button>
                </div>
              );
            }) : <EmptyState icon="check" title="Nothing due" />}</div>
          </div>
          <div className="card">
            <div className="card-h"><h2>Customer claims to watch</h2><GoBtn r="claims" cls="btn ghost sm">All claims</GoBtn></div>
            <div className="card-b">{cl.length ? cl.slice(0, 3).map(x => (
              <div key={x.ccn} className="act-row"><div className="grow"><b>{titleCase(x.patientName)}</b><div className="small muted">{x.disease} · {inr(x.claimReqAmt)}</div></div>
                <Badge s={x.stateDesc} /><button className="btn sec sm" onClick={() => go(`claims/${x.ccn}`)}>Open</button></div>
            )) : <EmptyState icon="check" title="All clear" />}</div>
          </div>
        </div>
        <div className="stack-y">
          <section aria-label="Quick actions">
            <QaGrid cols={3} items={[
              ['policies', 'Search policy', 'search', 'focus-search'], ['ecards', 'Download e-card', 'card', 'focus-search'],
              ['claims', 'Track claim', 'file', 'focus-search'], ['hospitals', 'Find hospital', 'hospital'],
              ['mis', 'MIS reports', 'chart'], ['support', 'Contact support', 'help'],
            ]} />
          </section>
          <div className="card"><div className="card-h"><h2>Premium, last 6 months</h2></div>
            <div className="card-b"><Spark vals={[2.4, 2.9, 2.7, 3.3, 3.1, 3.8]} />
              <div className="row" style={{ justifyContent: 'space-between' }}><span className="small muted">Jul</span><b>₹38 lakh in Dec</b><span className="small muted">Dec</span></div></div></div>
        </div>
      </div>
    </>
  );
}

/* ---------- HR ---------- */
const DEPT: [string, number][] = [['Engineering', 72], ['Operations', 64], ['Finance', 51], ['Sales', 58], ['HR and admin', 33]];
const JOINERS: [string, string, string][] = [['Nikhil Joshi', 'Engineering', '15 Dec'], ['Reema Das', 'Sales', '18 Dec'], ['Tarun Pillai', 'Operations', '22 Dec']];
function HrHome() {
  useData();
  const title = useGreetTitle(), proto = useProto();
  const en = lst('endorsements').rows.filter(r => r.status !== 'Approved' && r.status !== 'Rejected');
  const rd = daysTo('2027-03-31');
  return (
    <>
      <GreetHead title={title} sub="Keep every employee and dependant covered." right={<GoBtn r="employees" cls="btn pri">Add employee</GoBtn>} />
      <div className="grid g4 mb16" style={TILE_GRID}>
        <Tile l="Employees covered" v={1482} s="of 1,510 on payroll" icon="users" accent />
        <Tile l="Dependants" v={2630} s="spouse, children, parents" icon="user" />
        <Tile l="Awaiting action" v={en.length + JOINERS.length} s="endorsements and joiners" icon="edit" />
        <Tile l="Claims in process" v={31} s="across all employees" icon="file" />
      </div>
      <div className="page2">
        <div className="stack-y">
          <div className="card"><div className="card-h"><h2>New joiners to enrol</h2><span className="badge warn">{JOINERS.length} pending</span></div>
            <div className="card-b">{JOINERS.map(j => (
              <div key={j[0]} className="act-row"><div className="avatar">{initials(j[0])}</div><div className="grow"><b>{j[0]}</b><div className="small muted">{j[1]} · joins {j[2]}</div></div>
                <button className="btn pri sm" onClick={() => proto(`Enrolment started for ${j[0]}`)}>Enrol</button></div>
            ))}</div></div>
          <div className="card"><div className="card-h"><h2>Endorsements in progress</h2><GoBtn r="endorsements" cls="btn ghost sm">Open</GoBtn></div>
            <div className="card-b">{en.length ? en.map(r => (
              <div key={String(r.id)} className="act-row"><div className="grow"><b>{r.type} · {r.emp}</b><div className="small muted">{r.id} · effective {dt(String(r.eff))}</div></div><Badge s={String(r.status)} /></div>
            )) : <EmptyState icon="check" title="Nothing pending" />}</div></div>
          <div className="card"><div className="card-h"><h2>Claims by department</h2><span className="small muted">% of cover used</span></div>
            <div className="card-b">{DEPT.map(d => (
              <div key={d[0]} className="hbar"><span>{d[0]}</span><Meter cls={`dk ${d[1] > 65 ? 'warn' : ''}`} pct={d[1]} /><b className="tnum" style={{ textAlign: 'right' }}>{d[1]}%</b></div>
            ))}</div></div>
        </div>
        <div className="stack-y">
          <div className="card"><div className="card-b" style={{ textAlign: 'center' }}>
            <Ring pct={1 - rd / 365} txt={rd} sub="days to renewal" size={150} />
            <div style={{ fontWeight: 700, marginTop: 8 }}>Group policy renews 31 Mar 2027</div>
            <div className="small muted">{inr(1475000)} expiring premium</div>
            <GoBtn r="renewals" cls="btn pri sm" style={{ marginTop: 14 }}>View renewal plan</GoBtn>
          </div></div>
          <QaGrid items={[['ecards', 'E-cards', 'card'], ['mis', 'Reports', 'chart']]} />
        </div>
      </div>
    </>
  );
}

/* ---------- provider ---------- */
const SLA: Record<string, [string, string]> = { 'Under Process': ['2h 10m left', 'mid'], 'Claim Received': ['45m left', 'hot'], 'Query Raised': ['Reply due', 'hot'], Approved: ['Done', 'ok'] };
function VerifyPatient() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<'none' | 'empty' | 'loading' | 'error' | 'miss' | typeof MEMBERS[number]>('none');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const k = q.trim().toUpperCase();
    if (!k) { setRes('empty'); return; }
    setRes('loading');
    try { await simulate(600); } catch { setRes('error'); return; }
    setRes(MEMBERS.find(x => x.cardId.toUpperCase() === k || x.insuredName.includes(k)) ?? 'miss');
  };
  return (
    <div className="card"><div className="card-h"><h2>Verify a patient</h2></div>
      <div className="card-b">
        <form className="row" style={{ gap: 10 }} onSubmit={submit} noValidate>
          <input className="inp grow" name="q" value={q} onChange={e => setQ(e.target.value)} placeholder="Enter GH card ID or patient name" aria-label="GH card ID or patient name" />
          <button className="btn pri" type="submit"><Icon name="search" /> Verify</button>
        </form>
        <div className="mt16" aria-live="polite">
          {res === 'empty' && <div className="alert err"><Icon name="alert" /><div>Enter a card ID or patient name.</div></div>}
          {res === 'loading' && <Skeleton n={2} />}
          {res === 'error' && <div className="alert err"><Icon name="alert" /><div>Could not verify right now. Please try again.</div></div>}
          {res === 'miss' && <div className="alert warn"><Icon name="info" /><div>No active cover found for this patient. Check the card ID.</div></div>}
          {typeof res === 'object' && (
            <div className="alert ok"><Icon name="check" /><div className="grow"><b>{res.insuredName}</b> is covered.
              <div className="small">{res.policyHolderName} · {res.policyNo} · valid till {dt(res.policyTo || res.dol)}</div>
              <div className="mt8"><GoBtn r="preauth" cls="btn pri sm">Start pre-auth</GoBtn></div></div></div>
          )}
        </div>
      </div>
    </div>
  );
}
function ProviderHome() {
  const { user } = useAuthed();
  useData();
  const title = useGreetTitle();
  const q = lst('preauth').rows, pay = lst('settlements').rows;
  return (
    <>
      <GreetHead title={title} sub={user.org} right={<GoBtn r="preauth" cls="btn pri">New pre-auth request</GoBtn>} />
      <div className="grid mb16" style={TILE_GRID}>
        <Tile l="Waiting on insurer" v={q.filter(r => r.status !== 'Approved').length} s="pre-auth requests" icon="clock" accent />
        <Tile l="Approved today" v={8} s="ready for admission" icon="check" />
        <Tile l="Avg. response" v={<>3.4<span style={{ fontSize: 16 }}> hrs</span></>} s="last 7 days" icon="trend" />
        <Tile l="Payments expected" v={inr(1860000)} s="next 7 days" icon="rupee" />
      </div>
      <div className="page2">
        <div className="stack-y">
          <VerifyPatient />
          <div className="card"><div className="card-h"><h2>Pre-auth work queue</h2><GoBtn r="preauth" cls="btn ghost sm">All requests</GoBtn></div>
            <div className="card-b">{q.map(r => {
              const s = SLA[String(r.status)] || ['', ''];
              return (
                <div key={String(r.id)} className="act-row"><div className="grow"><b>{r.patient}</b><div className="small muted">{r.proc} · {inr(r.amt)} · {r.id}</div></div>
                  <span className={`sla ${s[1]}`}>{s[0]}</span><Badge s={String(r.status)} /></div>
              );
            })}</div></div>
        </div>
        <div className="stack-y">
          <div className="card"><div className="card-h"><h2>Payment pipeline</h2><GoBtn r="settlements" cls="btn ghost sm">Payments</GoBtn></div>
            <div className="card-b">{pay.slice(0, 4).map(r => (
              <div key={String(r.id)} className="act-row"><div className="grow"><b>{inr(r.amt)}</b><div className="small muted">Claim {r.claim} · {dt(String(r.date))}</div></div><Badge s={String(r.status)} /></div>
            ))}</div></div>
        </div>
      </div>
    </>
  );
}

/* ---------- insurer ---------- */
const RATIO: [string, number][] = [['Corporate Health Secure', 71], ['Corporate Top-up', 48], ['Family Medicare', 39], ['Senior Citizen Care', 92]];
const PIPE: [string, number][] = [['Renewals in 30 days', 7], ['Quotes sent', 12], ['Won this quarter', 5]];
function Inbox() {
  const { can, user } = useAuthed();
  useData();
  const toast = useToast(), modal = useModal();
  const [busy, setBusy] = useState<string | null>(null);
  const pend = lst('approvals').rows.filter(r => r.status !== 'Approved' && r.status !== 'Rejected');
  const approve = async (id: string, name: string, rec: number) => {
    setBusy(id);
    try { await setStatus('approvals', id, 'Approved'); auditPush(user.name, 'Approved claim approvals', id); toast('ok', 'Approved', `${name} · ${inr(rec)}`); }
    catch { toast('err', 'Could not approve', 'Network error. Please retry.'); }
    setBusy(null);
  };
  const reject = (id: string, name: string) => modal.confirm(`Reject ${name}?`, 'This marks the claim as rejected and notifies the TPA.', 'Reject', async () => {
    try { await setStatus('approvals', id, 'Rejected', 0); auditPush(user.name, 'Rejected claim approvals', id); toast('info', 'Rejected', id); }
    catch { toast('err', 'Could not reject', 'Network error. Please retry.'); }
  });
  if (!pend.length) return <EmptyState icon="check" title="Inbox clear" sub="All recommended claims have been decided." />;
  return (
    <>{pend.map(r => {
      const id = String(r.id), name = String(r.insured);
      return (
        <div key={id} className="act-row" style={{ flexWrap: 'wrap' }}>
          <div className="grow" style={{ minWidth: 180 }}><b>{name}</b><div className="small muted">{r.hosp}</div></div>
          <div style={{ textAlign: 'right' }}><div className="small muted">Recommended</div><b>{inr(r.rec)}</b></div>
          {can('approvals', 'approve') && <>
            <button className="btn sec sm" onClick={() => reject(id, name)}>Reject</button>
            <button className={`btn pri sm ${busy === id ? 'busy' : ''}`} onClick={() => approve(id, name, Number(r.rec))}>Approve</button>
          </>}
        </div>
      );
    })}</>
  );
}
function InsurerHome() {
  useData();
  const title = useGreetTitle();
  const pend = lst('approvals').rows.filter(r => r.status !== 'Approved' && r.status !== 'Rejected');
  return (
    <>
      <GreetHead title={title} sub="Claims awaiting your decision and portfolio health." />
      <div className="grid mb16" style={TILE_GRID}>
        <Tile l="Awaiting approval" v={pend.length} s="recommended by TPA" icon="check" accent />
        <Tile l="Settled this month" v={inr(3200000)} s="+9% vs last month" icon="rupee" />
        <Tile l="Avg. turnaround" v={<>11<span style={{ fontSize: 16 }}> days</span></>} s="target 10 days" icon="clock" />
        <Tile l="Claims received" v={412} s="this month" icon="file" />
      </div>
      <div className="page2">
        <div className="stack-y"><div className="card"><div className="card-h"><h2>Approval inbox</h2><GoBtn r="approvals" cls="btn ghost sm">Open all</GoBtn></div><div className="card-b" id="inbox"><Inbox /></div></div></div>
        <div className="stack-y">
          <div className="card"><div className="card-h"><h2>Claims ratio by policy</h2></div>
            <div className="card-b">{RATIO.map(d => (
              <div key={d[0]} className="hbar" style={{ gridTemplateColumns: '110px 1fr 44px' }}><span className="small">{d[0]}</span><Meter cls={`dk ${d[1] > 85 ? 'err' : d[1] > 65 ? 'warn' : ''}`} pct={d[1]} /><b className="tnum" style={{ textAlign: 'right' }}>{d[1]}%</b></div>
            ))}</div></div>
          <div className="card"><div className="card-h"><h2>Renewal pipeline</h2></div>
            <div className="card-b">{PIPE.map(p => <div key={p[0]} className="act-row"><div className="grow">{p[0]}</div><b style={{ fontSize: 18 }}>{p[1]}</b></div>)}</div></div>
        </div>
      </div>
    </>
  );
}

/* ---------- broker ---------- */
function BrokerHome() {
  useData();
  const title = useGreetTitle();
  const cl = lst('clients').rows, ren = cl.filter(r => r.status === 'Renewal due');
  const health = (r: typeof cl[number]): [string, string] => (r.status === 'Renewal due' ? ['Renewal due', 'warn'] : ['Healthy', 'ok']);
  return (
    <>
      <GreetHead title={title} sub="Your corporate clients, renewals and alerts." right={<GoBtn r="clients" cls="btn pri">Add client</GoBtn>} />
      <div className="grid mb16" style={TILE_GRID}>
        <Tile l="Clients" v={cl.length + 42} s="in your book" icon="briefcase" accent />
        <Tile l="Covered lives" v={18420} s="across all clients" icon="users" />
        <Tile l="Renewals in 30 days" v={ren.length + 5} s="start early" icon="refresh" />
        <Tile l="Avg. claim ratio" v={<>68<span style={{ fontSize: 16 }}>%</span></>} s="healthy range" icon="trend" />
      </div>
      <div className="page2">
        <div className="stack-y"><div className="card"><div className="card-h"><h2>Client portfolio</h2><GoBtn r="clients" cls="btn ghost sm">All clients</GoBtn></div>
          <div className="card-b"><div className="hcard">{cl.slice(0, 6).map(r => {
            const h = health(r), name = String(r.name), pols = Number(r.pols);
            return (
              <div key={name} className="tile cl-card">
                <div className="row"><div className="avatar">{initials(name)}</div><div className="grow"><b>{name}</b><div className="small muted">{Number(r.lives).toLocaleString('en-IN')} lives · {pols} polic{pols > 1 ? 'ies' : 'y'}</div></div></div>
                <div className="row" style={{ justifyContent: 'space-between' }}><span className={`badge ${h[1]}`}>{h[0]}</span><span className="small muted">Renews {dt(String(r.renew))}</span></div>
              </div>
            );
          })}</div></div></div></div>
        <div className="stack-y"><div className="card"><div className="card-h"><h2>Renewal timeline</h2></div>
          <div className="card-b"><div className="tline">{cl.slice().sort((a, b) => String(a.renew).localeCompare(String(b.renew))).slice(0, 5).map(r => {
            const d = daysTo(String(r.renew));
            return <div key={String(r.name)} className={d < 45 ? 'hot' : ''}><b>{r.name}</b><div className="small muted">{dt(String(r.renew))} · {d} days</div></div>;
          })}</div></div></div></div>
      </div>
    </>
  );
}

/* ---------- admin ---------- */
const USERS_BY_ROLE: [string, number][] = [['Retail Insured', 1820], ['Corporate Employee', 1042], ['Retail Agent', 184], ['Corporate HR', 46], ['Provider', 58], ['Insurer', 22], ['Corporate Broker', 34], ['TPA Admin', 8]];
function AdminHome() {
  useData();
  const title = useGreetTitle();
  const aud = lst('audit').rows.slice(0, 5);
  return (
    <>
      <GreetHead title={title} sub="Access, roles and activity across the portal." />
      <div className="grid mb16" style={TILE_GRID}>
        <Tile l="Active users" v={3214} s="+112 this month" icon="users" accent />
        <Tile l="Access requests" v={6} s="waiting for review" icon="lock" />
        <Tile l="Failed sign-ins" v={14} s="last 24 hours" icon="alert" />
        <Tile l="Open tickets" v={18} s="help and support" icon="help" />
      </div>
      <div className="page2">
        <div className="stack-y">
          <div className="card"><div className="card-h"><h2>Users by role</h2></div>
            <div className="card-b">{USERS_BY_ROLE.map(u => (
              <div key={u[0]} className="hbar" style={{ gridTemplateColumns: '150px 1fr 56px' }}><span className="small">{u[0]}</span><Meter cls="dk" pct={u[1] / 18.2} /><b className="tnum" style={{ textAlign: 'right' }}>{u[1].toLocaleString('en-IN')}</b></div>
            ))}</div></div>
          <div className="card"><div className="card-h"><h2>Recent activity</h2><GoBtn r="audit" cls="btn ghost sm">Audit log</GoBtn></div>
            <div className="card-b">{aud.map((r, i) => (
              <div key={i} className="act-row"><div className="avatar">{initials(String(r.user))}</div><div className="grow"><b>{r.act}</b><div className="small muted">{r.user} · {r.ent}</div></div><span className="small muted">{String(r.time).slice(5)}</span></div>
            ))}</div></div>
        </div>
        <div className="stack-y"><QaGrid items={[['admin_perms', 'Permissions', 'lock'], ['admin_roles', 'Roles', 'users'], ['admin_menus', 'Menus', 'menu'], ['audit', 'Audit', 'clock']]} /></div>
      </div>
    </>
  );
}

export function Dashboard() {
  const { role } = useAuthed();
  const C = { insured: MemberHome, emp: MemberHome, agent: AgentHome, hr: HrHome, provider: ProviderHome, insurer: InsurerHome, broker: BrokerHome, admin: AdminHome }[role];
  return <C />;
}
