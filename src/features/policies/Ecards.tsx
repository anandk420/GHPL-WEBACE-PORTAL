/* E-cards: member view (dash.js) and member search for other roles (screens1.js). */
import { useEffect, useState, type FormEvent } from 'react';
import { M, MEMBERS } from '../../data/mock';
import type { Member } from '../../data/types';
import { apiAuth, useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, CardError, CardSkeleton, EmptyState, Field, InlineError, Options, PageHead, Skeleton } from '../../components/ui/basics';
import { DataTable } from '../../components/ui/DataTable';
import { ModalBody, ModalFoot, useDownload, useModal } from '../../components/ui/overlays';
import { dt, initials } from '../../lib/format';
import { usePersisted } from '../../lib/persist';
import { useBusy } from '../../lib/useAsync';
import { call, simulate } from '../../services/http';
import { isMember, membersFor, pol, policiesFor, policyStatus, polLabel } from '../../services/scope';
import { MiniCard } from '../dashboard/parts';
import { useFocusIntent } from '../../lib/useFocusIntent';
import { AgentEcardApiSearch } from './agentEcard/AgentEcardApiSearch';

function MyEcards() {
  const { role } = useAuthed();
  const active = policiesFor(role).find(p => p.active);
  const mem = membersFor(role).filter(m => m.currentPolicyId === String(active?.id));
  return (
    <>
      <div className="ph greet"><div><h1>My e-cards</h1><p>Show the card at any network hospital for cashless treatment.</p></div></div>
      <div className="hcard" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))' }}>{mem.map(m => <MiniCard key={m.cardId} m={m} />)}</div>
      <div className="alert info mt16"><Icon name="info" /><div>Carry a photo ID along with your e-card when you visit the hospital.</div></div>
    </>
  );
}

/* Family drawer (screens1.js `ACT.ecView`). */
const famCache: Record<string, Member[]> = {};
function FamilyBody({ m, close }: { m: Member; close: () => void }) {
  const key = m.familyId + m.currentPolicyId;
  const dl = useDownload();
  const [st, setSt] = useState<'loading' | 'error' | 'ok'>(famCache[key] ? 'ok' : 'loading');
  const load = () => {
    setSt('loading');
    call(650, () => MEMBERS.filter(x => x.familyId === m.familyId && x.currentPolicyId === m.currentPolicyId)).then(d => { famCache[key] = d; setSt('ok'); }, () => setSt('error'));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!famCache[key]) load(); }, []);
  const fam = famCache[key];
  return (
    <>
      <ModalBody>
        {st === 'loading' && <Skeleton n={4} />}
        {st === 'error' && <InlineError msg="Could not load family members." onRetry={load} />}
        {st === 'ok' && (fam.length ? (
          <>
            <div className="small muted mb16">{fam.length} member{fam.length > 1 ? 's' : ''} on policy {m.policyNo}</div>
            <div className="grid">{fam.map(x => (
              <div key={x.cardId} className="card" style={{ boxShadow: 'none' }}><div className="card-b row wrap">
                <div className="avatar" style={{ background: 'var(--surface-3)', color: 'var(--text)' }}>{initials(x.insuredName)}</div>
                <div className="grow">
                  <div className="row gap8 wrap"><b>{x.insuredName}</b><span className={`badge ${x.relationship === 'SELF' ? 'info' : 'draft'} plain`}>{x.relationship}</span></div>
                  <div className="small muted">{x.cardId} · {x.age} yrs · {x.gender === 'M' ? 'Male' : 'Female'} · Born {dt(x.dob)}</div>
                  <div className="small muted">{dt(x.policyFrom)} to {dt(x.policyTo)}</div>
                </div>
                <button className="btn pri sm" onClick={() => dl(`E-card ${x.cardId}`)}><Icon name="download" /> Download e-card</button>
              </div></div>
            ))}</div>
          </>
        ) : <EmptyState icon="users" title="No family members" sub="No members were returned for this card." />)}
      </ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Close</button></ModalFoot>
    </>
  );
}

type Q = { pol: string; n: string; pn: string; g: string };
const CRIT: Record<'n' | 'pn' | 'g', string> = { n: 'employee name', pn: 'policy number', g: 'GH card ID' };

function EcardSearch() {
  const { role } = useAuthed();
  const modal = useModal(), dl = useDownload();
  const pols = policiesFor(role);
  const [f, setF] = useState<Q>({ pol: '', n: '', pn: '', g: '' });
  const [saved, setSaved] = usePersisted<{ q: Q; res: Member[] | null; err?: boolean }>('ec', { q: f, res: null });
  const [miss, setMiss] = useState(false);
  const [busy, run] = useBusy();
  const active = (['n', 'pn', 'g'] as const).find(k => f[k].trim() !== '');

  const setText = (k: 'n' | 'pn' | 'g', val: string) => {
    setMiss(false);
    setF(x => ({ ...x, n: '', pn: '', g: '', ...(val.trim() ? {} : { n: x.n, pn: x.pn, g: x.g }), [k]: val }));
  };
  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = { pol: f.pol, n: f.n.trim(), pn: f.pn.trim(), g: f.g.trim() };
    if (!q.n && !q.pn && !q.g) { setMiss(true); return; }
    setSaved({ q, res: null });
    try { await run(() => simulate(700)); } catch { setSaved({ q, res: null, err: true }); return; }
    setSaved({ q, res: membersFor(role).filter(m => (!q.pol || m.currentPolicyId === q.pol) && (!q.n || m.insuredName.includes(q.n.toUpperCase())) && (!q.pn || m.policyNo.toLowerCase().includes(q.pn.toLowerCase())) && (!q.g || m.cardId.toLowerCase().includes(q.g.toLowerCase()))) });
  };
  const clear = () => { setF({ pol: f.pol, n: '', pn: '', g: '' }); setMiss(false); setSaved({ q: f, res: null }); };
  const view = (m: Member) => modal.open({ drawer: true, size: 'wide', title: 'Family members', sub: `${m.insuredName} · ${m.cardId}`, render: close => <FamilyBody m={m} close={close} /> });

  const q = saved.q, crit = q.n ? 'Employee name = ' + q.n : q.pn ? 'Policy number = ' + q.pn : 'GH card ID = ' + q.g;
  return (
    <>
      <PageHead title={M.ecards.l} sub="Search and retrieve insured member e-cards." />
      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h"><h2>Search members</h2><span className="chip" style={{ visibility: active ? 'visible' : 'hidden' }}>{active ? 'Searching by ' + CRIT[active] : ''}</span></div>
        <div className="card-b">
          <div className="filters" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
            <Field id="ecp" label="Policy"><select className="sel" id="ecp" value={f.pol} onChange={e => setF(x => ({ ...x, pol: e.target.value }))}><Options list={pols.map(p => [p.id, polLabel(p)])} placeholder="All policies" /></select></Field>
            <Field id="ecn" label="Employee name"><input className="inp" id="ecn" value={f.n} disabled={!!active && active !== 'n'} onChange={e => setText('n', e.target.value)} placeholder="e.g. Karthik Menon" autoComplete="off" /></Field>
            <Field id="ecpn" label="Policy number"><input className="inp" id="ecpn" value={f.pn} disabled={!!active && active !== 'pn'} onChange={e => setText('pn', e.target.value)} placeholder="Policy number" autoComplete="off" /></Field>
            <Field id="ecg" label="GH card ID"><input className="inp" id="ecg" value={f.g} disabled={!!active && active !== 'g'} onChange={e => setText('g', e.target.value)} placeholder="e.g. GHNAHYD06639309" autoComplete="off" /></Field>
          </div>
          <div className="hint mt8">Use one search criterion at a time. The other two are disabled while one has a value.</div>
          <div className={`alert err mt8 ${miss ? '' : 'hide'}`} role="alert"><Icon name="alert" /><div>Enter an employee name, policy number or GH card ID.</div></div>
          <div className="fbar">
            <button type="button" className="btn sec" onClick={clear}><Icon name="x" /> Clear</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit"><Icon name="search" /> Search</button>
          </div>
        </div>
      </form>
      <div id="ecres">
        {busy && <CardSkeleton n={6} />}
        {!busy && saved.err && <CardError onRetry={() => search()} />}
        {!busy && saved.res && (
          <div className="card">
            <div className="card-h"><h2>{saved.res.length} record{saved.res.length === 1 ? '' : 's'} found</h2><span className="chip">{crit}</span></div>
            <div className="card-b flush">
              <DataTable rows={saved.res} rowKey={r => r.cardId} cols={[
                { k: 'n', l: 'S.No.', sort: false, f: (_r, i) => i + 1 },
                { k: 'insuredName', l: 'Insured name', cls: 'mw' },
                { k: 'cardId', l: 'GH card ID', cls: 'nw', f: r => <b>{r.cardId}</b> },
                { k: 'relationship', l: 'Relationship', f: r => <span className={`badge ${r.relationship === 'SELF' ? 'info' : 'draft'} plain`}>{r.relationship}</span> },
                { k: 'age', l: 'Age', r: true, s: r => +r.age }, { k: 'gender', l: 'Gender' },
                { k: 'dob', l: 'Date of birth', cls: 'nw', f: r => dt(r.dob) }, { k: 'empId', l: 'Employee ID' }, { k: 'familyId', l: 'Family ID' },
                { k: 'policyHolderName', l: 'Policy holder', cls: 'mw' }, { k: 'policyNo', l: 'Policy number', cls: 'nw' },
                { k: 'policyFrom', l: 'Policy period', cls: 'nw', f: r => `${dt(r.policyFrom)} to ${dt(r.policyTo)}` },
              ]} actions={r => <>
                <button className="btn sec sm" onClick={() => view(r)}><Icon name="users" /> View</button>
                <button className="btn pri sm" aria-label={`Download e-card ${r.cardId}`} onClick={() => dl(`E-card ${r.cardId}`)}><Icon name="download" /> Download</button>
              </>} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/* ---------- Retail Agent: smart member search (spec 4.1) ---------- */
type AQ = { id: string; pol: string; ins: string; ps: string; holder: string };
const AQ0: AQ = { id: '', pol: '', ins: '', ps: '', holder: '' };
/** Identifiers one search box accepts. The existing search contract takes one identifier per request, so there is one box. */
const IDS: [string, (m: Member) => string | null][] = [
  ['Member name', m => m.insuredName], ['Employee ID', m => m.empId], ['Member ID', m => m.ipid],
  ['E-card ID', m => m.cardId], ['Policy number', m => m.policyNo],
];
const matchedBy = (m: Member, id: string) => IDS.filter(([, f]) => (f(m) ?? '').toLowerCase().includes(id.toLowerCase())).map(x => x[0]);

function AgentEcardSearch() {
  const { role } = useAuthed();
  const modal = useModal(), dl = useDownload();
  const pols = policiesFor(role);
  const insurers = [...new Set(pols.map(p => p.insurer))].sort();
  const [saved, setSaved] = usePersisted<{ q: AQ; res: Member[] | null; err?: boolean }>('ec.agent', { q: AQ0, res: null });
  const [f, setF] = useState<AQ>(saved.q);
  const [idErr, setIdErr] = useState('');
  const [busy, run] = useBusy();
  const set = (k: keyof AQ) => (e: { target: { value: string } }) => { if (k === 'id') setIdErr(''); setF(x => ({ ...x, [k]: e.target.value })); };

  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = { ...f, id: f.id.trim(), holder: f.holder.trim() };
    if (q.id.length < 2) { setIdErr('Enter a member name, employee or member ID, e-card ID or policy number (at least 2 characters).'); return; }
    setSaved({ q, res: null });
    try { await run(() => simulate(700)); } catch { setSaved({ q, res: null, err: true }); return; }
    setSaved({
      q, res: membersFor(role).filter(m => {
        const p = pol(m.currentPolicyId);
        return matchedBy(m, q.id).length > 0 && (!q.pol || m.currentPolicyId === q.pol) && (!q.ins || p?.insurer === q.ins)
          && (!q.ps || (p && policyStatus(p)) === q.ps) && (!q.holder || m.policyHolderName.toLowerCase().includes(q.holder.toLowerCase()));
      }),
    });
  };
  const clear = () => { setF(AQ0); setIdErr(''); setSaved({ q: AQ0, res: null }); };
  const view = (m: Member) => modal.open({ drawer: true, size: 'wide', title: 'Family members', sub: `${m.insuredName} · ${m.cardId}`, render: close => <FamilyBody m={m} close={close} /> });

  const q = saved.q;
  const chips = ([['Search', q.id], ['Policy', q.pol && pol(q.pol)?.name], ['Insurer', q.ins], ['Policy status', q.ps], ['Policy holder', q.holder]] as [string, string][]).filter(x => x[1]);
  return (
    <>
      <PageHead title={M.ecards.l} sub="Search and retrieve insured member e-cards." />
      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h"><h2>Search members</h2></div>
        <div className="card-b">
          <Field id="ecn" label="Member" req error={idErr} hint="Name, employee ID, member ID, e-card ID or policy number. No need to choose a search type.">
            <input className={`inp ${idErr ? 'bad' : ''}`} id="ecn" value={f.id} onChange={set('id')} placeholder="e.g. Ananya Rao or GHNAHYD06639310" autoComplete="off" />
          </Field>
          <div className="filters mt16">
            <Field id="ecp" label="Policy"><select className="sel" id="ecp" value={f.pol} onChange={set('pol')}><Options list={pols.map(p => [p.id, polLabel(p)])} placeholder="All policies" /></select></Field>
            <Field id="eci" label="Insurer"><select className="sel" id="eci" value={f.ins} onChange={set('ins')}><Options list={insurers} placeholder="All insurers" /></select></Field>
            <Field id="ecs" label="Policy status"><select className="sel" id="ecs" value={f.ps} onChange={set('ps')}><Options list={['Active', 'Expired', 'Upcoming']} placeholder="All statuses" /></select></Field>
            <Field id="ech" label="Policy holder / employee"><input className="inp" id="ech" value={f.holder} onChange={set('holder')} placeholder="Policy holder name" autoComplete="off" /></Field>
          </div>
          <div className="fbar">
            <button type="button" className="btn sec" onClick={clear}><Icon name="x" /> Clear</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit"><Icon name="search" /> Search</button>
          </div>
        </div>
      </form>
      <div id="ecres">
        {busy && <CardSkeleton n={6} />}
        {!busy && saved.err && <CardError onRetry={() => search()} />}
        {!busy && saved.res && (
          <div className="card">
            <div className="card-h"><h2>{saved.res.length} record{saved.res.length === 1 ? '' : 's'} found</h2>
              <div className="row wrap gap8">{chips.map(x => <span key={x[0]} className="chip">{x[0]}: {x[1]}</span>)}</div></div>
            <div className="card-b flush">
              <DataTable rows={saved.res} rowKey={r => r.cardId}
                empty={<EmptyState icon="search" title="No members found" sub="Check the identifier, or remove a filter and search again." />} cols={[
                { k: 'n', l: 'S.No.', sort: false, f: (_r, i) => i + 1 },
                { k: 'insuredName', l: 'Insured name', cls: 'mw' },
                { k: 'cardId', l: 'E-card ID', cls: 'nw', f: r => <b>{r.cardId}</b> },
                { k: 'm', l: 'Matched on', sort: false, f: r => <span className="small muted">{matchedBy(r, q.id).join(', ')}</span> },
                { k: 'relationship', l: 'Relationship', f: r => <span className={`badge ${r.relationship === 'SELF' ? 'info' : 'draft'} plain`}>{r.relationship}</span> },
                { k: 'empId', l: 'Employee ID' }, { k: 'ipid', l: 'Member ID' },
                { k: 'policyHolderName', l: 'Policy holder', cls: 'mw' }, { k: 'policyNo', l: 'Policy number', cls: 'nw' },
                { k: 'ins', l: 'Insurer', cls: 'mw', s: r => pol(r.currentPolicyId)?.insurer ?? '', f: r => pol(r.currentPolicyId)?.insurer ?? '-' },
                { k: 'ps', l: 'Policy status', s: r => { const p = pol(r.currentPolicyId); return (p && policyStatus(p)) ?? ''; },
                  f: r => { const p = pol(r.currentPolicyId), st = p && policyStatus(p); return st ? <Badge s={st} cls={st === 'Active' ? 'ok' : st === 'Expired' ? 'draft' : 'info'} /> : '-'; } },
                { k: 'policyFrom', l: 'Policy period', cls: 'nw', f: r => `${dt(r.policyFrom)} to ${dt(r.policyTo)}` },
              ]} actions={r => <>
                <button className="btn sec sm" onClick={() => view(r)}><Icon name="users" /> View</button>
                <button className="btn pri sm" aria-label={`Download e-card ${r.cardId}`} onClick={() => dl(`E-card ${r.cardId}`)}><Icon name="download" /> Download</button>
              </>} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function Ecards() {
  const { role } = useAuthed();
  const apiAgent = apiAuth && role === 'agent';
  useFocusIntent('ecards', apiAgent ? 'ec-empName' : 'ecn');
  // Agent sign-in through the login API: the E-Card Search API, never prototype members.
  if (apiAgent) return <AgentEcardApiSearch />;
  return isMember(role) ? <MyEcards /> : role === 'agent' ? <AgentEcardSearch /> : <EcardSearch />;
}
