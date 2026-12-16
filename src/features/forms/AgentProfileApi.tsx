/*
 * My profile for the Retail Agent in API mode.
 * Profile details are shown from the Login API response kept in the session (fetchAgentProfile is not called).
 * Each editable value has its own Edit / Update / Cancel and calls only its own update API. A value is shown as
 * changed only after the backend confirms success; it is then recorded in the session. Every update carries the
 * other known values, so two updates are never in flight together (a second one would carry an old value).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuthed, usePolicyMaster, useSession } from '../../auth/session';
import { labelOf, NOTIFICATION_FLAG_OPTIONS } from '../../config/agentProfileOptions';
import { Icon } from '../../components/ui/Icon';
import { EmptyState, Field } from '../../components/ui/basics';
import { useModal, useToast } from '../../components/ui/overlays';
import { ApiError } from '../../services/http';
import {
  profileFromLogin, profileUpdateBody, updateAgentEmail, updateAgentIRDACode, updateAgentMobile, updateAgentNotification,
  type EditableProfileField,
} from '../../services/agentProfileApi';

const NOT_PROVIDED = 'Not provided at sign-in';
const show = (x: unknown): string => (x === null || x === undefined || String(x).trim() === '' ? NOT_PROVIDED : String(x));
const msgOf = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const codeText = (value: string | null, label: string | undefined) => (!value ? NOT_PROVIDED : label ? `${label} (${value})` : value);

type EK = 'irdaCode' | 'emailId' | 'mobileNo';
const FIELDS: Record<EK, { label: string; noun: string; check: (x: string) => string | undefined; api: typeof updateAgentEmail; numeric?: boolean }> = {
  irdaCode: { label: 'IRDA code', noun: 'IRDA code', check: x => (x ? undefined : 'Enter the IRDA code.'), api: updateAgentIRDACode },
  emailId: { label: 'Email address', noun: 'email address', check: x => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) ? undefined : 'Enter a valid email address.'), api: updateAgentEmail },
  mobileNo: { label: 'Mobile number', noun: 'mobile number', check: x => (/^[6-9]\d{9}$/.test(x) ? undefined : 'Enter a valid 10-digit mobile number.'), api: updateAgentMobile, numeric: true },
};

export function AgentProfileApi() {
  const { account, theme, toggleTheme } = useAuthed();
  const { recordProfileUpdate } = useSession();
  const policies = usePolicyMaster();
  const modal = useModal(), toast = useToast();
  const p = profileFromLogin(account);
  const canUpdate = !!p.agentId;

  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const [edit, setEdit] = useState<EK | null>(null);
  const [val, setVal] = useState('');
  const [fieldErr, setFieldErr] = useState('');
  const [busyK, setBusyK] = useState<EditableProfileField | null>(null);
  const busyRef = useRef(false);
  const [notif, setNotif] = useState<string | null>(null);
  const [notifErr, setNotifErr] = useState('');
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { if (edit) inp.current?.focus(); }, [edit]);
  const notifValue = notif ?? p.notificationFlag ?? '';

  /** Runs one profile update (one at a time). The session is changed only after the backend confirms. */
  const runUpdate = async (k: EditableProfileField, value: string, api: typeof updateAgentEmail, onDone: () => void) => {
    const body = profileUpdateBody(p, k, value);
    if (!body || busyRef.current) return;
    busyRef.current = true; setBusyK(k);
    try {
      const msg = await api(body);
      recordProfileUpdate({ [k]: value });
      toast('ok', msg);
      if (mounted.current) onDone();
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) toast('err', 'Not updated', msgOf(e, 'Please try again. Nothing was changed.'));
    } finally {
      busyRef.current = false; if (mounted.current) setBusyK(null);
    }
  };

  const start = (k: EK) => { setEdit(k); setVal(p[k] ?? ''); setFieldErr(''); };
  const save = (k: EK) => {
    if (!canUpdate || busyRef.current) return;
    const x = val.trim();
    const er = FIELDS[k].check(x) ?? (x === (p[k] ?? '') ? `This is already your ${FIELDS[k].noun}.` : undefined);
    if (er) { setFieldErr(er); inp.current?.focus(); return; }
    setFieldErr('');
    const note = k === 'mobileNo' ? ' Your mobile number is used to sign in to this portal.' : '';
    const from = p[k] ? <>The {FIELDS[k].noun} <b>{p[k]}</b> will be replaced with <b>{x}</b>.</> : <>Your {FIELDS[k].noun} will be set to <b>{x}</b>.</>;
    modal.confirm(`Update ${FIELDS[k].noun}?`, <>{from}{note}</>, 'Update', () => runUpdate(k, x, FIELDS[k].api, () => setEdit(null)));
  };
  const saveNotif = () => {
    if (!canUpdate || busyRef.current) return;
    const x = notifValue.trim();
    if (!x) { setNotifErr('Enter the notification setting.'); return; }
    if (x === (p.notificationFlag ?? '')) { setNotifErr('This is already your notification setting.'); return; }
    setNotifErr('');
    void runUpdate('notificationFlag', x, updateAgentNotification, () => setNotif(null));
  };

  const detailBusy = busyK !== null;
  const row = (k: EK) => {
    const f = FIELDS[k], editing = edit === k, busy = busyK === k;
    return (
      <div className="ir" style={{ gridTemplateColumns: '150px minmax(0,1fr) auto', alignItems: 'center' }}>
        <dt>{f.label}</dt>
        <dd>{editing ? <>
          <input ref={inp} id={`pe-${k}`} className={`inp ${fieldErr ? 'bad' : ''}`} aria-label={f.label} value={val} disabled={busy}
            inputMode={f.numeric ? 'numeric' : k === 'emailId' ? 'email' : undefined} maxLength={f.numeric ? 10 : undefined} autoComplete="off" style={{ height: 36 }}
            aria-invalid={!!fieldErr} aria-describedby={fieldErr ? `pe-${k}-e` : undefined}
            onChange={e => { setFieldErr(''); setVal(f.numeric ? e.target.value.replace(/\D/g, '') : e.target.value); }}
            onKeyDown={e => { if (e.key === 'Enter') save(k); if (e.key === 'Escape' && !busy) setEdit(null); }} />
          <div className="ferr" id={`pe-${k}-e`} role="alert">{fieldErr}</div>
        </> : <span className={p[k] ? undefined : 'muted'}>{show(p[k])}</span>}</dd>
        <div className="act">{editing ? <>
          <button className={`btn pri sm ${busy ? 'busy' : ''}`} onClick={() => save(k)} disabled={detailBusy} aria-busy={busy}>{busy ? 'Updating' : 'Update'}</button>
          <button className="btn sec sm" onClick={() => setEdit(null)} disabled={busy}>Cancel</button>
        </> : <button className="btn sec sm" aria-label={`Edit ${f.label}`} disabled={!canUpdate || (!!edit && edit !== k) || busy} onClick={() => start(k)}><Icon name="edit" /> Edit</button>}</div>
      </div>
    );
  };
  const plain = (label: string, value: ReactNode) => <div className="ir" style={{ gridTemplateColumns: '150px 1fr' }}><dt>{label}</dt><dd>{value}</dd></div>;
  const notifLabel = labelOf(NOTIFICATION_FLAG_OPTIONS, p.notificationFlag);

  return (
    <>
      <Head />
      {!canUpdate && <div className="alert warn mb16" role="alert"><Icon name="alert" /><div>Your agent code was not returned at sign-in, so changes cannot be saved. Sign out and sign in again, or contact support.</div></div>}
      <div className="grid g-main">
        <div className="grid" style={{ alignContent: 'start' }}>
          <section className="card" aria-label="Agent information"><div className="card-h"><h2>Agent information</h2></div>
            <div className="card-b" style={{ paddingTop: 8 }}><dl style={{ margin: 0 }}>
              {plain('Agent name', show(p.name))}
              {plain('Agent code', show(p.agentId))}
              {row('emailId')}{row('mobileNo')}{row('irdaCode')}
              {plain('Underwriter', show(p.uwName))}
              {plain('Policies', policies.length)}
            </dl></div></section>

          <section className="card" aria-label="Mapped underwriters"><div className="card-h"><h2>Mapped underwriters</h2></div>
            <div className="card-b"><EmptyState icon="briefcase" title="Underwriter mappings are not available"
              sub="Your underwriter mappings are not part of your sign-in details, so they cannot be shown or edited here yet." /></div>
          </section>
        </div>

        <div className="grid" style={{ alignContent: 'start' }}>
          <section className="card" aria-label="Notification alerts"><div className="card-h"><h2>Notification alerts</h2></div>
            <div className="card-b">
              <p className="small" style={{ marginTop: 0 }}>Current setting: <b>{codeText(p.notificationFlag, notifLabel)}</b></p>
              <Field id="pn" label="Notification setting" error={notifErr}
                hint={NOTIFICATION_FLAG_OPTIONS.length ? undefined : 'Enter the setting code. The meaning of each code has not been confirmed yet.'}>
                {NOTIFICATION_FLAG_OPTIONS.length
                  ? <select id="pn" className="sel" value={notifValue} disabled={!canUpdate || busyK === 'notificationFlag'} onChange={e => { setNotifErr(''); setNotif(e.target.value); }}>
                      {!NOTIFICATION_FLAG_OPTIONS.some(o => o.value === notifValue) && <option value={notifValue}>{notifValue || 'Select'}</option>}
                      {NOTIFICATION_FLAG_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  : <input id="pn" className={`inp ${notifErr ? 'bad' : ''}`} value={notifValue} disabled={!canUpdate || busyK === 'notificationFlag'} autoComplete="off"
                      onChange={e => { setNotifErr(''); setNotif(e.target.value); }} />}
              </Field>
              <div className="fbar">
                {notif !== null && notif !== (p.notificationFlag ?? '') && <button className="btn sec sm" onClick={() => { setNotif(null); setNotifErr(''); }} disabled={busyK === 'notificationFlag'}>Cancel</button>}
                <button className={`btn pri sm ${busyK === 'notificationFlag' ? 'busy' : ''}`} onClick={saveNotif} disabled={!canUpdate || detailBusy} aria-busy={busyK === 'notificationFlag'}>
                  {busyK === 'notificationFlag' ? 'Updating' : 'Update'}</button>
              </div>
            </div></section>

          <section className="card" aria-label="Appearance"><div className="card-h"><h2>Appearance</h2></div>
            <div className="card-b row"><div className="grow"><b>Dark theme</b><div className="small muted">Applies across the portal.</div></div>
              <button className="tgl" role="switch" aria-checked={theme === 'dark'} aria-label="Dark theme" onClick={toggleTheme} /></div></section>
        </div>
      </div>
    </>
  );
}

function Head() {
  return <div className="ph"><div><h1>My profile</h1><p>Details from your sign-in. Each field is updated on its own; changes apply after you confirm.</p></div></div>;
}
