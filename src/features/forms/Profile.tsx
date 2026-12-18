/* My profile (screens2.js): one field edited at a time, notification flag, mapped underwriters, theme. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { INSURERS } from '../../data/mock';
import type { RoleId } from '../../data/types';
import { apiAuth, useAuthed } from '../../auth/session';
import { AgentProfileApi } from './AgentProfileApi';
import { Icon } from '../../components/ui/Icon';
import { Badge, Field, Options, PageHead } from '../../components/ui/basics';
import { ModalBody, ModalFoot, useModal, useToast } from '../../components/ui/overlays';
import { v } from '../../lib/format';
import { prof, updateField, updateNotif, updateUw, type Underwriter } from '../../services/profile';
import { useData } from '../../services/store';

type EK = 'irda' | 'email' | 'mobile';
const RULE: Record<EK, [RegExp, string]> = {
  irda: [/^[A-Za-z0-9]{4,}$/, 'Enter a valid IRDA code.'],
  email: [/^\S+@\S+\.\S+$/, 'Enter a valid email address.'],
  mobile: [/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number.'],
};
const NAME: Record<EK, string> = { irda: 'IRDA code', email: 'email address', mobile: 'mobile number' };
const DONE: Record<EK, string> = { irda: 'Agent IRDA code', email: 'Agent email', mobile: 'Agent mobile' };

function UwForm({ role, u, close }: { role: RoleId; u: Underwriter; close: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ uw: String(u.uwid), code: u.code, act: String(u.active) });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.code.trim()) { setErr('Enter the agent code.'); return; }
    setBusy(true);
    try { await updateUw(role, u.map, { uwid: +f.uw, code: f.code.trim(), active: +f.act }); close(); toast('ok', 'Agent tagging to insurer details updated successfully'); }
    catch { setBusy(false); toast('err', 'Update failed', 'Network error.'); }
  };
  return (
    <>
      <ModalBody>
        <form id="uf" className="grid" onSubmit={save} noValidate>
          <Field id="uu" label="Underwriter"><select className="sel" id="uu" value={f.uw} onChange={e => setF(x => ({ ...x, uw: e.target.value }))}><Options list={INSURERS.filter(x => Number.isInteger(x[0])).map(x => [x[0], x[1]])} /></select></Field>
          <Field id="uc" label="Underwriter agent code" error={err}><input className={`inp ${err ? 'bad' : ''}`} id="uc" value={f.code} onChange={e => setF(x => ({ ...x, code: e.target.value }))} /></Field>
          <Field id="us" label="Status"><select className="sel" id="us" value={f.act} onChange={e => setF(x => ({ ...x, act: e.target.value }))}><Options list={[['1', 'Active'], ['0', 'Inactive']]} /></select></Field>
        </form>
      </ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Cancel</button><button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" form="uf">Save</button></ModalFoot>
    </>
  );
}

export function Profile() {
  const { role, theme, toggleTheme } = useAuthed();
  useData();
  const modal = useModal(), toast = useToast();
  const p = prof(role);
  const [edit, setEdit] = useState<EK | null>(null);
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');
  const [busyK, setBusyK] = useState<EK | null>(null);
  const [notif, setNotif] = useState(p.notif);
  const [nBusy, setNBusy] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { if (edit) inp.current?.focus(); }, [edit]);

  const start = (k: EK) => { setEdit(k); setVal(p[k] || ''); setErr(''); };
  const save = (k: EK) => {
    const x = val.trim();
    if (!RULE[k][0].test(x)) { setErr(RULE[k][1]); return; }
    setErr('');
    modal.confirm(`Update ${NAME[k]}?`, `Your new value will replace ${p[k]}.`, 'Update', async () => {
      setBusyK(k);
      try { await updateField(role, k, x); setEdit(null); toast('ok', DONE[k] + ' updated successfully'); }
      catch { toast('err', 'Update failed', 'Network error. Nothing was changed.'); }
      setBusyK(null);
    });
  };
  const saveNotif = async () => {
    setNBusy(true);
    try { await updateNotif(role, notif); toast('ok', 'Agent notification flag updated successfully'); }
    catch { toast('err', 'Update failed', 'Network error.'); }
    setNBusy(false);
  };

  const row = (k: EK, label: string, tel?: boolean) => (
    <div className="ir" style={{ gridTemplateColumns: '150px minmax(0,1fr) auto', alignItems: 'center' }}>
      <dt>{label}</dt>
      <dd>{edit === k ? <>
        <input ref={inp} className={`inp ${err ? 'bad' : ''}`} id={`pe_${k}`} aria-label={label} value={val} onChange={e => setVal(e.target.value)}
          inputMode={tel ? 'numeric' : undefined} maxLength={tel ? 10 : undefined} style={{ height: 36 }} onKeyDown={e => e.key === 'Enter' && save(k)} />
        <div className="ferr" role="alert">{err}</div>
      </> : v(p[k])}</dd>
      <div className="act">{edit === k ? <>
        <button className={`btn pri sm ${busyK === k ? 'busy' : ''}`} onClick={() => save(k)}>Update</button>
        <button className="btn sec sm" onClick={() => setEdit(null)}>Cancel</button>
      </> : <button className="btn sec sm" aria-label={`Edit ${label}`} disabled={!!edit && edit !== k} onClick={() => start(k)}><Icon name="edit" /> Edit</button>}</div>
    </div>
  );

  // API mode: the agent's profile uses the agentServices profile APIs (apiAuth is fixed per build).
  if (apiAuth && role === 'agent') return <AgentProfileApi />;
  return (
    <>
      <PageHead title="My profile" sub="Each field is updated on its own. Changes apply right after you save." />
      <div className="grid g-main">
        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card"><div className="card-h"><h2>Personal information</h2></div>
            <div className="card-b" style={{ paddingTop: 8 }}><dl style={{ margin: 0 }}>
              <div className="ir" style={{ gridTemplateColumns: '150px 1fr' }}><dt>Name</dt><dd>{p.name}</dd></div>
              <div className="ir" style={{ gridTemplateColumns: '150px 1fr' }}><dt>Agent ID</dt><dd>{p.agentId}</dd></div>
              {row('irda', 'IRDA code')}{row('email', 'Email address')}{row('mobile', 'Mobile number', true)}
              <div className="ir" style={{ gridTemplateColumns: '150px 1fr' }}><dt>Display name</dt><dd>{v(p.disp)}</dd></div>
            </dl></div></div>
          <div className="card"><div className="card-h"><h2>Mapped underwriters</h2></div>
            <div className="card-b flush"><div className="tw"><table className="tbl stack">
              <thead><tr><th>Underwriter</th><th>Agent code</th><th>Status</th><th className="r">Action</th></tr></thead>
              <tbody>{p.uw.map(u => (
                <tr key={u.map}><td data-l="Underwriter">{u.name}</td><td data-l="Agent code">{u.code}</td><td data-l="Status"><Badge s={u.active ? 'Active' : 'Inactive'} /></td>
                  <td className="act-c"><div className="act"><button className="btn sec sm" onClick={() => modal.open({ title: 'Edit mapped underwriter', render: close => <UwForm role={role} u={u} close={close} /> })}><Icon name="edit" /> Edit</button></div></td></tr>
              ))}</tbody>
            </table></div></div></div>
        </div>
        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card"><div className="card-h"><h2>Notification alerts</h2></div>
            <div className="card-b">
              <Field id="pn" label="Alert setting" hint="Labels will change once the backend confirms what each value means.">
                <select className="sel" id="pn" value={notif} onChange={e => setNotif(e.target.value)}><Options list={[['1', 'Option 1'], ['2', 'Option 2'], ['3', 'Option 3']]} /></select>
              </Field>
              <div className="fbar"><button className={`btn pri sm ${nBusy ? 'busy' : ''}`} onClick={saveNotif}>Update</button></div>
            </div></div>
          <div className="card"><div className="card-h"><h2>Appearance</h2></div>
            <div className="card-b row"><div className="grow"><b>Dark theme</b><div className="small muted">Applies across the portal.</div></div>
              <button className="tgl" role="switch" aria-checked={theme === 'dark'} aria-label="Dark theme" onClick={toggleTheme} /></div></div>
        </div>
      </div>
    </>
  );
}
