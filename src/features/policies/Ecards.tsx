/* E-cards: member view (dash.js) and member search for other roles (screens1.js). */
import { useEffect, useState, type FormEvent } from 'react';
import { M, MEMBERS } from '../../data/mock';
import type { Member } from '../../data/types';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { CardError, CardSkeleton, EmptyState, Field, InlineError, Options, PageHead, Skeleton } from '../../components/ui/basics';
import { DataTable } from '../../components/ui/DataTable';
import { ModalBody, ModalFoot, useDownload, useModal } from '../../components/ui/overlays';
import { dt, initials } from '../../lib/format';
import { usePersisted } from '../../lib/persist';
import { useBusy } from '../../lib/useAsync';
import { call, simulate } from '../../services/http';
import { isMember, membersFor, policiesFor, polLabel } from '../../services/scope';
import { MiniCard } from '../dashboard/parts';
import { useFocusIntent } from '../../lib/useFocusIntent';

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

export function Ecards() {
  const { role } = useAuthed();
  useFocusIntent('ecards', 'ecn');
  return isMember(role) ? <MyEcards /> : <EcardSearch />;
}
