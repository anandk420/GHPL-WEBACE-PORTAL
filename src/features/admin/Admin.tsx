/* Administration (screens2.js): dashboard, role management, menu tree and the role-permission editor. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { M, MENUS, RIGHT_LABEL } from '../../data/mock';
import type { Right } from '../../data/types';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Badge, EmptyState, Field, Options, PageHead } from '../../components/ui/basics';
import { DataTable } from '../../components/ui/DataTable';
import { ModalBody, ModalFoot, useModal, useToast } from '../../components/ui/overlays';
import { usePersisted } from '../../lib/persist';
import { AR, auditPush, featCount, PERMS, permCount, savePerms, saveRole, type AdminRole } from '../../services/admin';
import { useData } from '../../services/store';

const KpiCard = ({ l, v, icon, cls = '' }: { l: string; v: number; icon: string; cls?: string }) => (
  <div className="card kpi"><div className={`kpi-i ${cls}`}><Icon name={icon} size="l" /></div><div><div className="kpi-l">{l}</div><div className="kpi-v">{v}</div></div></div>
);

/* ---------- admin dashboard ---------- */
export function AdminDash() {
  const { go } = useAuthed();
  useData();
  const act = AR.filter(r => r.status === 'Active').length, withP = AR.filter(r => permCount(r.id)).length;
  return (
    <>
      <PageHead title="Admin dashboard" sub="Overview of roles, menus and permissions." />
      <div className="grid g4 mb16">
        <KpiCard l="Total roles" v={AR.length} icon="users" /><KpiCard l="Total menus" v={MENUS.length} icon="menu" /><KpiCard l="Total features" v={featCount()} icon="sliders" />
        <KpiCard l="Active roles" v={act} icon="check" cls="ok" /><KpiCard l="Roles with permissions" v={withP} icon="lock" cls="ok" />
      </div>
      <div className="card"><div className="card-h"><h2>Menus assigned per role</h2><button className="btn ghost sm" onClick={() => go('admin_perms')}>Manage permissions</button></div>
        <div className="card-b">{AR.map(r => {
          const n = permCount(r.id);
          return (
            <div key={r.id} className="list-i"><div style={{ width: 180, flex: 'none' }}>{r.name}</div>
              <div className="grow" style={{ background: 'var(--surface-3)', borderRadius: 6, height: 12, overflow: 'hidden' }}><div style={{ width: `${(n / MENUS.length) * 100}%`, height: '100%', background: 'var(--c1)', borderRadius: 6 }} /></div>
              <div className="tnum small muted" style={{ width: 70, textAlign: 'right' }}>{n} of {MENUS.length}</div></div>
          );
        })}</div></div>
    </>
  );
}

/* ---------- role management ---------- */
function RoleForm({ r, user, close }: { r?: AdminRole; user: string; close: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ n: r?.name ?? '', c: '', d: r?.desc ?? '', s: r?.status ?? 'Active' });
  const [err, setErr] = useState<{ n?: string; c?: string }>({});
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!f.n.trim()) er.n = 'Enter a role name.';
    else if (!r && !/^[A-Z_]{3,}$/.test(f.c.trim())) er.c = 'Use capital letters and underscores, at least 3 characters.';
    setErr(er);
    if (er.n || er.c) return;
    setBusy(true);
    try {
      if (r) { await saveRole({ id: r.id, name: f.n.trim(), desc: f.d.trim(), status: r.id === 'admin' ? undefined : f.s }); auditPush(user, 'Edited role', r.code); toast('ok', 'Role updated', f.n.trim()); }
      else { await saveRole({ name: f.n.trim(), code: f.c.trim(), desc: f.d.trim() }); auditPush(user, 'Created role', f.c.trim()); toast('ok', 'Role created', f.n.trim()); }
      close();
    } catch { setBusy(false); toast('err', 'Could not save', 'Network error.'); }
  };
  return (
    <>
      <ModalBody>
        <form id="rf" className="grid" onSubmit={save} noValidate>
          <Field id="rn" label="Role name" req error={err.n}><input className={`inp ${err.n ? 'bad' : ''}`} id="rn" value={f.n} onChange={e => setF(x => ({ ...x, n: e.target.value }))} /></Field>
          {!r && <Field id="rc" label="Role code" req error={err.c}><input className={`inp ${err.c ? 'bad' : ''}`} id="rc" placeholder="E.G. CORP_AUDITOR" value={f.c} onChange={e => setF(x => ({ ...x, c: e.target.value }))} /></Field>}
          <Field id="rd" label="Description"><input className="inp" id="rd" value={f.d} onChange={e => setF(x => ({ ...x, d: e.target.value }))} /></Field>
          {r && <Field id="rs" label="Status" hint={r.id === 'admin' ? 'TPA Admin cannot be deactivated.' : undefined}>
            <select className="sel" id="rs" value={f.s} disabled={r.id === 'admin'} onChange={e => setF(x => ({ ...x, s: e.target.value }))}><Options list={['Active', 'Inactive']} /></select></Field>}
        </form>
      </ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Cancel</button><button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" form="rf">{r ? 'Save' : 'Create'}</button></ModalFoot>
    </>
  );
}

function RoleView({ r, close }: { r: AdminRole; close: () => void }) {
  const ent = Object.entries(PERMS[r.id] || {});
  return (
    <>
      <ModalBody>{ent.length ? ent.map(([m, rs]) => (
        <div key={m} className="list-i"><div className="grow"><b>{M[m].l}</b><div className="small muted">{M[m].g}</div></div>
          <div className="small muted">{rs.filter(x => x !== 'access').map(x => RIGHT_LABEL[x]).join(', ') || 'Access only'}</div></div>
      )) : <EmptyState icon="lock" title="No menus assigned" />}</ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Close</button></ModalFoot>
    </>
  );
}

export function AdminRoles() {
  const { can, go, user } = useAuthed();
  useData();
  const modal = useModal();
  const [, setPm] = usePersisted<PmState>('pm', PM_INIT);
  const form = (r?: AdminRole) => modal.open({ title: r ? 'Edit role' : 'Create role', sub: r?.code, render: close => <RoleForm r={r} user={user.name} close={close} /> });
  return (
    <>
      <PageHead title="Role management" sub="Roles, their codes and the menus they can open."
        actions={can('admin_roles', 'create') ? <button className="btn pri" onClick={() => form()}><Icon name="plus" /> Create role</button> : null} />
      <div className="card" id="rolet">
        <DataTable rows={AR.map(r => ({ ...r, n: permCount(r.id) }))} rowKey={r => r.id} cols={[
          { k: 'name', l: 'Role name', f: r => <b>{r.name}</b> }, { k: 'code', l: 'Role code', cls: 'nw' }, { k: 'desc', l: 'Description', cls: 'mw' },
          { k: 'n', l: 'Assigned menus', r: true }, { k: 'status', l: 'Status', f: r => <Badge s={r.status} /> },
        ]} actions={r => <>
          <button className="btn sec sm" onClick={() => modal.open({ title: r.name, sub: r.code, render: close => <RoleView r={r} close={close} /> })}>View</button>
          {can('admin_roles', 'edit') && <button className="btn sec sm" onClick={() => form(AR.find(x => x.id === r.id))}>Edit</button>}
          <button className="btn pri sm" onClick={() => { setPm(p => ({ ...p, role: r.id, draft: null })); go('admin_perms'); }}><Icon name="lock" /> Permissions</button>
        </>} />
      </div>
    </>
  );
}

/* ---------- menus and features ---------- */
export function AdminMenus() {
  const [q, setQ] = useState('');
  const groups = [...new Set(MENUS.map(m => m.g))];
  const ql = q.toLowerCase();
  const out = groups.map(g => {
    const ms = MENUS.filter(m => m.g === g && (!ql || m.l.toLowerCase().includes(ql)));
    return ms.length ? (
      <section key={g} className="acc">
        <div className="acc-h" style={{ cursor: 'default' }}><Icon name="menu" size="l" /><div className="grow">{g}</div><span className="chip">{ms.length} menus</span></div>
        <div className="acc-b">{ms.map(m => (
          <div key={m.id} className="tree-r"><Icon name={m.i} /><div className="grow"><b>{m.l}</b> <span className="small muted">ID: {m.id}</span></div>
            <div className="row wrap gap8">{m.r.map(r => <span key={r} className="badge draft plain">{RIGHT_LABEL[r]}</span>)}</div></div>
        ))}</div>
      </section>
    ) : null;
  }).filter(Boolean);
  return (
    <>
      <PageHead title="Menu and features" sub="Every menu and the features it exposes. Permissions map to these items by ID." />
      <div className="card mb16"><div className="card-b"><Field id="mq" label="Filter menus"><input className="inp" id="mq" value={q} onChange={e => setQ(e.target.value)} placeholder="Type a menu name" /></Field></div></div>
      <div id="menutree">{out.length ? out : <div className="card"><EmptyState icon="search" title="No menus match" /></div>}</div>
    </>
  );
}

/* ---------- permissions editor ---------- */
type Draft = Record<string, Right[]>;
interface PmState { role: string; draft: Draft | null; open: string[]; q: string }
const GROUPS = [...new Set(MENUS.map(m => m.g))];
const PM_INIT: PmState = { role: 'hr', draft: null, open: GROUPS, q: '' };
const clone = (o: Draft): Draft => JSON.parse(JSON.stringify(o));
const norm = (o: Draft) => JSON.stringify(Object.keys(o).sort().map(k => [k, [...o[k]].sort()]));
type Tri = 'none' | 'some' | 'all';
const tri = (have: string[], all: string[]): Tri => { const n = have.filter(r => all.includes(r)).length; return n === 0 ? 'none' : n === all.length ? 'all' : 'some'; };

function Chk({ state, label, bold, disabled, onChange }: { state: Tri; label: ReactNode; bold?: boolean; disabled: boolean; onChange: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'some'; }, [state]);
  return (
    <label className="chk" style={{ padding: '4px 0' }}>
      <input ref={ref} type="checkbox" checked={state === 'all'} disabled={disabled} onChange={onChange} />
      <span style={bold ? { fontWeight: 600 } : undefined}>{label}</span>
    </label>
  );
}

export function AdminPerms() {
  const { user, dirty: dirtyRef } = useAuthed();
  useData();
  const modal = useModal(), toast = useToast();
  const [pm, setPm] = usePersisted<PmState>('pm', PM_INIT);
  const [busy, setBusy] = useState(false);
  const d = pm.draft ?? clone(PERMS[pm.role] || {});
  const lk = pm.role === 'admin';
  const dirty = norm(d) !== norm(PERMS[pm.role] || {});
  useEffect(() => { dirtyRef.current = dirty; }, [dirty, dirtyRef]);
  useEffect(() => () => { dirtyRef.current = false; }, [dirtyRef]);

  const setDraft = (f: (x: Draft) => void) => setPm(p => { const x = clone(p.draft ?? PERMS[p.role] ?? {}); f(x); return { ...p, draft: x }; });
  const setR = (x: Draft, m: string, rs: Right[]) => { if (rs.length) x[m] = rs; else delete x[m]; };
  const right = (m: string, r: Right) => setDraft(x => {
    const rs = new Set(x[m] || []);
    if (r === 'access') { if (rs.has('access')) rs.clear(); else rs.add('access'); }
    else if (rs.has(r)) rs.delete(r); else { rs.add(r); rs.add('access'); }
    setR(x, m, [...rs]);
  });
  const menu = (id: string) => setDraft(x => { const m = M[id]; setR(x, id, (x[id] || []).length === m.r.length ? [] : [...m.r]); });
  const group = (g: string) => setDraft(x => { const ms = MENUS.filter(m => m.g === g); const full = ms.every(m => (x[m.id] || []).length === m.r.length); ms.forEach(m => setR(x, m.id, full ? [] : [...m.r])); });
  const toggleOpen = (g: string) => setPm(p => ({ ...p, open: p.open.includes(g) ? p.open.filter(x => x !== g) : [...p.open, g] }));
  const switchRole = (role: string) => {
    const sw = () => { dirtyRef.current = false; setPm(p => ({ ...p, role, draft: clone(PERMS[role] || {}) })); };
    if (dirty) modal.confirm('Discard unsaved changes?', `Switching role will discard the changes you made to ${AR.find(r => r.id === pm.role)!.name}.`, 'Discard and switch', sw, true);
    else sw();
  };
  const reset = () => { setPm(p => ({ ...p, draft: clone(PERMS[p.role] || {}) })); toast('info', 'Changes reset'); };
  const save = () => {
    const old = PERMS[pm.role] || {};
    let add = 0, rem = 0;
    new Set([...Object.keys(old), ...Object.keys(d)]).forEach(k => {
      const a = new Set(old[k] || []), b = new Set(d[k] || []);
      b.forEach(x => { if (!a.has(x)) add++; }); a.forEach(x => { if (!b.has(x)) rem++; });
    });
    const r = AR.find(x => x.id === pm.role)!;
    modal.confirm(`Save permissions for ${r.name}?`, <><b>{add}</b> permissions will be added and <b>{rem}</b> removed. Users in this role see the change after they sign in again.</>, 'Save permissions', async () => {
      setBusy(true);
      try { await savePerms(pm.role, d); dirtyRef.current = false; auditPush(user.name, 'Updated permissions', `Role: ${r.name} (+${add} / -${rem})`); toast('ok', 'Permissions saved', `${r.name} now has ${Object.keys(d).length} menus.`); setPm(p => ({ ...p, draft: null })); }
      catch { toast('err', 'Permissions not saved', 'The server did not respond. Your edits are still here.'); }
      setBusy(false);
    });
  };

  const q = pm.q.toLowerCase();
  const tree = GROUPS.map(g => {
    const ms = MENUS.filter(m => m.g === g && (!q || m.l.toLowerCase().includes(q)));
    if (!ms.length) return null;
    const gAll = ms.flatMap(m => m.r.map(r => m.id + '|' + r)), gHave = ms.flatMap(m => (d[m.id] || []).map(r => m.id + '|' + r));
    const open = pm.open.includes(g) || !!q;
    return (
      <div key={g} style={{ marginBottom: 6 }}>
        <div className="tree-r"><Chk state={tri(gHave, gAll)} label={g} bold disabled={lk} onChange={() => group(g)} />
          <button className="icon-btn" style={{ width: 28, height: 28, marginLeft: 'auto' }} aria-label={`${open ? 'Collapse' : 'Expand'} ${g}`} aria-expanded={open} onClick={() => toggleOpen(g)}><Icon name={open ? 'chevd' : 'chevr'} /></button></div>
        {open && <div className="tree-c">{ms.map(m => {
          const have = d[m.id] || [];
          return (
            <div key={m.id} className="tree-r" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <Chk state={tri(have, m.r)} label={m.l} bold disabled={lk} onChange={() => menu(m.id)} />
              <div className="row wrap" style={{ gap: '4px 18px', marginLeft: 12 }}>
                {m.r.map(r => <Chk key={r} state={have.includes(r) ? 'all' : 'none'} label={RIGHT_LABEL[r]} disabled={lk} onChange={() => right(m.id, r)} />)}
              </div>
            </div>
          );
        })}</div>}
      </div>
    );
  }).filter(Boolean);
  const n = Object.keys(d).length;

  return (
    <>
      <PageHead title="Role permissions" sub="Choose which menus and actions each role can use. Changes reach users after they sign in again." />
      <div className="card">
        <div className="card-h">
          <div className="row wrap grow" style={{ gap: 16 }}>
            <Field id="pr" label="Role"><select className="sel" id="pr" style={{ minWidth: 220 }} value={pm.role} onChange={e => switchRole(e.target.value)}><Options list={AR.map(r => [r.id, r.name])} /></select></Field>
            <Field id="pq2" label="Find menu"><input className="inp" id="pq2" value={pm.q} onChange={e => setPm(p => ({ ...p, q: e.target.value }))} placeholder="Search menus" /></Field>
          </div>
          <div className="row wrap gap8">
            <button className="btn sec sm" disabled={lk} onClick={() => setDraft(x => MENUS.forEach(m => { x[m.id] = [...m.r]; }))}>Select all</button>
            <button className="btn sec sm" disabled={lk} onClick={() => setPm(p => ({ ...p, draft: {} }))}>Deselect all</button>
            <button className="btn sec sm" onClick={() => setPm(p => ({ ...p, open: GROUPS }))}>Expand all</button>
            <button className="btn sec sm" onClick={() => setPm(p => ({ ...p, open: [], q: '' }))}>Collapse all</button>
          </div>
        </div>
        {lk && <div className="alert warn" style={{ margin: '16px 20px 0' }}><Icon name="lock" /><div>TPA Admin always has full access and cannot be edited here. This prevents an admin from locking themselves out.</div></div>}
        <div className="card-b" id="pmtree">{tree.length ? tree : <EmptyState icon="search" title="No menus match" />}</div>
        <div className="sticky-save">
          <span className="small muted" aria-live="polite">{lk ? 'Read only' : dirty ? 'You have unsaved changes' : 'No changes'} · {n} of {MENUS.length} menus enabled</span>
          <div className="row gap8">
            <button className="btn sec" disabled={lk || !dirty} onClick={reset}>Reset changes</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} disabled={lk || !dirty} onClick={save}>Save permissions</button>
          </div>
        </div>
      </div>
    </>
  );
}
