/*
 * My profile for the Retail Agent in API mode (agentServices profile APIs).
 * Each editable value has its own Edit / Update / Cancel and calls only its own API. Every profile update sends
 * the current details with one field changed, so two detail updates are never in flight together (a second one
 * would carry the first one's old value). Underwriter mapping edits are independent of that.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useAuthed, usePolicyMaster } from '../../auth/session';
import { labelOf, NOTIFICATION_FLAG_OPTIONS, UW_STATUS_OPTIONS } from '../../config/agentProfileOptions';
import { Icon } from '../../components/ui/Icon';
import { EmptyState, Field, InlineError, Skeleton } from '../../components/ui/basics';
import { ModalBody, ModalFoot, useModal, useToast } from '../../components/ui/overlays';
import { useKeyedLoad } from '../../lib/keyedLoader';
import { ApiError } from '../../services/http';
import { underwritersLoader } from '../../services/hospitalsApi';
import {
  ALL_UNDERWRITERS, editAgentTagToInsurer, profileLoader, profileUpdateBody, updateAgentEmail, updateAgentIRDACode, updateAgentMobile,
  updateAgentNotification, type AgentUnderwriterMapping, type ProfileDetails, type ProfileView,
} from '../../services/agentProfileApi';

const show = (x: unknown): string => (x === null || x === undefined || String(x).trim() === '' ? '-' : String(x));
const msgOf = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const codeText = (value: unknown, label: string | undefined) => (value === null || value === undefined || String(value) === '' ? '-' : label ? `${label} (${value})` : String(value));

type EK = 'irdaCode' | 'emailId' | 'mobileNo';
type BusyK = EK | 'notificationFlag';
const FIELDS: Record<EK, { label: string; noun: string; check: (x: string) => string | undefined; api: typeof updateAgentEmail; numeric?: boolean }> = {
  irdaCode: { label: 'IRDA code', noun: 'IRDA code', check: x => (x ? undefined : 'Enter the IRDA code.'), api: updateAgentIRDACode },
  emailId: { label: 'Email address', noun: 'email address', check: x => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) ? undefined : 'Enter a valid email address.'), api: updateAgentEmail },
  mobileNo: { label: 'Mobile number', noun: 'mobile number', check: x => (/^[6-9]\d{9}$/.test(x) ? undefined : 'Enter a valid 10-digit mobile number.'), api: updateAgentMobile, numeric: true },
};

/* ---------------- Underwriter mapping edit (modal; no session access) ---------------- */
function MappingEdit({ m, agentCode, onSaved, close }: { m: AgentUnderwriterMapping; agentCode: string; onSaved: (msg: string) => void; close: () => void }) {
  const modal = useModal(), toast = useToast();
  const master = useKeyedLoad(underwritersLoader, ALL_UNDERWRITERS, e => msgOf(e, 'The underwriter list could not be loaded.'));
  const [f, setF] = useState({ uwid: m.uwid === null ? '' : String(m.uwid), code: m.uwAgentCode ?? '', status: m.uwActiveStatus === null ? '' : String(m.uwActiveStatus) });
  const [errs, setErrs] = useState<{ uwid?: string; code?: string; status?: string }>({});
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const list = master.status === 'ok' ? master.data ?? [] : [];
  const knownInMaster = list.some(o => o.value === f.uwid);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    const er = {
      uwid: !f.uwid ? 'Select an underwriter.' : undefined,
      code: !f.code.trim() ? 'Enter the underwriter agent code.' : undefined,
      status: !f.status.trim() ? 'Enter the status.' : UW_STATUS_OPTIONS.length || /^\d+$/.test(f.status.trim()) ? undefined : 'Status must be a whole number.',
    };
    setErrs(er);
    if (er.uwid || er.code || er.status) return;
    const name = list.find(o => o.value === f.uwid)?.label ?? m.underwriterName ?? f.uwid;
    modal.confirm('Update underwriter mapping?', <>Mapping {m.uwMapId} will be saved as <b>{name}</b>, agent code <b>{f.code.trim()}</b>, status <b>{codeText(f.status.trim(), labelOf(UW_STATUS_OPTIONS, f.status.trim()))}</b>.</>, 'Update', async () => {
      inFlight.current = true; setBusy(true);
      try {
        const msg = await editAgentTagToInsurer({ agentId: agentCode, uwid: f.uwid, uwAgentCode: f.code.trim(), uwActiveStatus: f.status.trim(), uwMapId: m.uwMapId! });
        close(); onSaved(msg);
      } catch (e2) {
        if (!(e2 instanceof ApiError && e2.status === 401)) toast('err', 'Mapping not updated', msgOf(e2, 'Please try again.'));
        setBusy(false);
      } finally { inFlight.current = false; }
    });
  };
  return (
    <>
      <ModalBody>
        <form id="uwf" className="grid" onSubmit={submit} noValidate>
          <Field id="uw-id" label="Underwriter" req error={errs.uwid}
            hint={master.status === 'ok' && f.uwid && !knownInMaster ? 'The current underwriter is not in the underwriter list.' : undefined}>
            <select id="uw-id" className={`sel ${errs.uwid ? 'bad' : ''}`} value={f.uwid} disabled={master.status !== 'ok' || busy} onChange={e => setF(x => ({ ...x, uwid: e.target.value }))}>
              {master.status === 'loading' && <option value={f.uwid}>Loading underwriters</option>}
              {master.status === 'error' && <option value={f.uwid}>{m.underwriterName ?? 'Current underwriter'}</option>}
              {master.status === 'ok' && <>
                {!knownInMaster && <option value={f.uwid}>{f.uwid ? `${m.underwriterName ?? 'Current underwriter'} (ID ${f.uwid})` : 'Select underwriter'}</option>}
                {list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </>}
            </select>
            {master.status === 'error' && <button type="button" className="linkbtn small mt8" onClick={master.retry}><Icon name="refresh" /> Retry underwriter list</button>}
          </Field>
          <Field id="uw-code" label="Underwriter agent code" req error={errs.code}>
            <input id="uw-code" className={`inp ${errs.code ? 'bad' : ''}`} value={f.code} disabled={busy} autoComplete="off" onChange={e => setF(x => ({ ...x, code: e.target.value }))} />
          </Field>
          <Field id="uw-st" label="Status" req error={errs.status} hint={UW_STATUS_OPTIONS.length ? undefined : 'Status code as used by the backend; its meaning has not been confirmed.'}>
            {UW_STATUS_OPTIONS.length
              ? <select id="uw-st" className="sel" value={f.status} disabled={busy} onChange={e => setF(x => ({ ...x, status: e.target.value }))}>
                  {!UW_STATUS_OPTIONS.some(o => o.value === f.status) && <option value={f.status}>{f.status || 'Select status'}</option>}
                  {UW_STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              : <input id="uw-st" className={`inp ${errs.status ? 'bad' : ''}`} inputMode="numeric" value={f.status} disabled={busy} onChange={e => setF(x => ({ ...x, status: e.target.value }))} />}
          </Field>
        </form>
        {master.status === 'error' && <div className="alert err mt16"><Icon name="alert" /><div>{master.err} The current underwriter is kept; you can still change the agent code and status.</div></div>}
      </ModalBody>
      <ModalFoot>
        <button className="btn sec" onClick={close} disabled={busy}>Cancel</button>
        <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" form="uwf" disabled={busy} aria-busy={busy}>{busy ? 'Updating' : 'Update'}</button>
      </ModalFoot>
    </>
  );
}

/* ---------------- Screen ---------------- */
export function AgentProfileApi() {
  const { account, theme, toggleTheme } = useAuthed();
  const policies = usePolicyMaster();
  const modal = useModal(), toast = useToast();
  const userName = account?.username?.trim() || '';

  const [view, setView] = useState<ProfileView | null>(() => (userName ? profileLoader.cached(userName) ?? null : null));
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>(view ? 'ok' : 'loading');
  const [loadErr, setLoadErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const load = useCallback((force: boolean) => {
    if (!userName) return Promise.resolve();
    if (!force) setStatus(s => (s === 'ok' ? s : 'loading'));
    return profileLoader.load(userName, { force }).then(
      p => { if (mounted.current) { setView(p); setStatus('ok'); setLoadErr(''); } },
      (e: unknown) => {
        if (!mounted.current) return;
        if (!force) { setStatus('error'); setLoadErr(msgOf(e, 'Your profile could not be loaded. Please try again.')); }
        throw e;
      });
  }, [userName]);
  useEffect(() => { if (!view) load(false).catch(() => {}); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  /** After a confirmed update: refresh from the API, keeping the shown values if the refresh fails. */
  const refresh = () => {
    setRefreshing(true);
    load(true).catch(e => { if (!(e instanceof ApiError && e.status === 401)) toast('warn', 'Profile not refreshed', 'The change was saved, but the latest profile could not be loaded. Reload the page to see it.'); })
      .finally(() => { if (mounted.current) setRefreshing(false); });
  };

  const [edit, setEdit] = useState<EK | null>(null);
  const [val, setVal] = useState('');
  const [fieldErr, setFieldErr] = useState('');
  const [busyK, setBusyK] = useState<BusyK | null>(null);
  const busyRef = useRef(false);
  const [notif, setNotif] = useState<string | null>(null);
  const [notifErr, setNotifErr] = useState('');
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { if (edit) inp.current?.focus(); }, [edit]);

  const d = view?.details;
  const canUpdate = !!d && d.agentId > 0;
  const notifValue = notif ?? d?.notificationFlag ?? '';

  /** Runs one profile update; only one at a time (see file header). */
  const runUpdate = async (k: BusyK, change: Partial<ProfileDetails>, api: typeof updateAgentEmail, onDone: () => void) => {
    if (!d || busyRef.current) return;
    busyRef.current = true; setBusyK(k);
    try {
      const msg = await api(profileUpdateBody(d, change));
      toast('ok', msg);
      if (mounted.current) { setView(v => (v ? { ...v, details: { ...v.details, ...change } } : v)); onDone(); }
      refresh();
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) toast('err', 'Not updated', msgOf(e, 'Please try again. Nothing was changed.'));
    } finally {
      busyRef.current = false; if (mounted.current) setBusyK(null);
    }
  };

  const start = (k: EK) => { setEdit(k); setVal(d?.[k] ?? ''); setFieldErr(''); };
  const save = (k: EK) => {
    if (!d || busyRef.current) return;
    const x = val.trim();
    const er = FIELDS[k].check(x) ?? (x === (d[k] ?? '') ? `This is already your ${FIELDS[k].noun}.` : undefined);
    if (er) { setFieldErr(er); inp.current?.focus(); return; }
    setFieldErr('');
    const note = k === 'mobileNo' ? ' Your mobile number is used to sign in to this portal.' : '';
    modal.confirm(`Update ${FIELDS[k].noun}?`, <>The {FIELDS[k].noun} <b>{show(d[k])}</b> will be replaced with <b>{x}</b>.{note}</>, 'Update',
      () => runUpdate(k, { [k]: x }, FIELDS[k].api, () => setEdit(null)));
  };
  const saveNotif = () => {
    if (!d || busyRef.current) return;
    const x = notifValue.trim();
    if (!x) { setNotifErr('Enter the notification setting.'); return; }
    if (x === (d.notificationFlag ?? '')) { setNotifErr('This is already your notification setting.'); return; }
    setNotifErr('');
    void runUpdate('notificationFlag', { notificationFlag: x }, updateAgentNotification, () => setNotif(null));
  };

  const editMapping = (m: AgentUnderwriterMapping) => {
    if (!d) return;
    modal.open({ title: 'Edit mapped underwriter', sub: m.underwriterName ?? undefined,
      render: close => <MappingEdit m={m} agentCode={d.irdaCode ?? ''} close={close} onSaved={msg => { toast('ok', msg); refresh(); }} /> });
  };

  if (!userName) {
    return <><Head /><div className="card"><EmptyState icon="alert" title="Your profile cannot be loaded" sub="Your username is not available in this session. Please sign out and sign in again." /></div></>;
  }
  if (status === 'loading' && !view) return <><Head /><div className="card" aria-busy="true" aria-label="Loading profile"><div className="card-b"><Skeleton n={6} /></div></div></>;
  if (status === 'error' && !view) {
    return <><Head /><div className="card"><div className="card-b"><InlineError msg={loadErr} onRetry={() => load(false).catch(() => {})} /></div></div></>;
  }
  if (!d) return null;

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
        </> : show(d[k])}</dd>
        <div className="act">{editing ? <>
          <button className={`btn pri sm ${busy ? 'busy' : ''}`} onClick={() => save(k)} disabled={detailBusy} aria-busy={busy}>{busy ? 'Updating' : 'Update'}</button>
          <button className="btn sec sm" onClick={() => setEdit(null)} disabled={busy}>Cancel</button>
        </> : <button className="btn sec sm" aria-label={`Edit ${f.label}`} disabled={!canUpdate || (!!edit && edit !== k) || busy} onClick={() => start(k)}><Icon name="edit" /> Edit</button>}</div>
      </div>
    );
  };
  const plain = (label: string, value: ReactNode) => <div className="ir" style={{ gridTemplateColumns: '150px 1fr' }}><dt>{label}</dt><dd>{value}</dd></div>;
  const notifLabel = labelOf(NOTIFICATION_FLAG_OPTIONS, d.notificationFlag);

  return (
    <>
      <Head refreshing={refreshing} />
      {!canUpdate && <div className="alert warn mb16" role="alert"><Icon name="alert" /><div>Your agent ID was not returned with the profile, so changes cannot be saved. Contact support.</div></div>}
      <div className="grid g-main">
        <div className="grid" style={{ alignContent: 'start' }}>
          <section className="card" aria-label="Agent information"><div className="card-h"><h2>Agent information</h2></div>
            <div className="card-b" style={{ paddingTop: 8 }}><dl style={{ margin: 0 }}>
              {plain('Agent name', show(d.name))}
              {plain('Agent ID', show(d.agentId || null))}
              {row('irdaCode')}{row('emailId')}{row('mobileNo')}
              {plain('Display name', show(d.displayName))}
            </dl></div></section>

          <section className="card" aria-label="Mapped underwriters"><div className="card-h"><h2>Mapped underwriters</h2>{view!.mappings.length > 0 && <span className="chip">{view!.mappings.length}</span>}</div>
            {view!.mappings.length ? (
              <div className="card-b flush"><div className="tw"><table className="tbl stack">
                <thead><tr><th>Underwriter</th><th>Underwriter ID</th><th>Agent code</th><th>Status</th><th>Mapping ID</th><th className="r">Action</th></tr></thead>
                <tbody>{view!.mappings.map((m, i) => (
                  <tr key={m.uwMapId ?? `i${i}`}>
                    <td data-l="Underwriter">{show(m.underwriterName)}</td><td data-l="Underwriter ID">{show(m.uwid)}</td><td data-l="Agent code">{show(m.uwAgentCode)}</td>
                    <td data-l="Status">{codeText(m.uwActiveStatus, labelOf(UW_STATUS_OPTIONS, m.uwActiveStatus === null ? null : String(m.uwActiveStatus)))}</td>
                    <td data-l="Mapping ID">{show(m.uwMapId)}</td>
                    <td className="act-c"><div className="act">
                      <button className="btn sec sm" aria-label={`Edit mapping ${show(m.underwriterName)}`} onClick={() => editMapping(m)}
                        disabled={!canUpdate || m.uwMapId === null || !d.irdaCode}
                        title={m.uwMapId === null ? 'Mapping ID missing' : !d.irdaCode ? 'IRDA code missing' : undefined}><Icon name="edit" /> Edit</button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>
              {!UW_STATUS_OPTIONS.length && <p className="small muted" style={{ margin: '10px 16px 14px' }}>Status is shown as the backend code; its meaning has not been confirmed.</p>}
              </div>
            ) : <div className="card-b"><EmptyState icon="briefcase" title="No mapped underwriters" sub="No underwriter mappings were returned for your profile." /></div>}
          </section>
        </div>

        <div className="grid" style={{ alignContent: 'start' }}>
          <section className="card" aria-label="Notification alerts"><div className="card-h"><h2>Notification alerts</h2></div>
            <div className="card-b">
              <p className="small" style={{ marginTop: 0 }}>Current setting: <b>{codeText(d.notificationFlag, notifLabel)}</b></p>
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
                {notif !== null && notif !== (d.notificationFlag ?? '') && <button className="btn sec sm" onClick={() => { setNotif(null); setNotifErr(''); }} disabled={busyK === 'notificationFlag'}>Cancel</button>}
                <button className={`btn pri sm ${busyK === 'notificationFlag' ? 'busy' : ''}`} onClick={saveNotif} disabled={!canUpdate || detailBusy} aria-busy={busyK === 'notificationFlag'}>
                  {busyK === 'notificationFlag' ? 'Updating' : 'Update'}</button>
              </div>
            </div></section>

          <section className="card" aria-label="Account information"><div className="card-h"><h2>Account information</h2></div>
            <div className="card-b" style={{ paddingTop: 8 }}><dl style={{ margin: 0 }}>
              {plain('Username', show(account?.username))}
              {plain('Name at sign-in', show(account?.name))}
              {plain('Agent code', show(account?.permittedPolicy))}
              {plain('Sign-in mobile', show(account?.mobileNumber))}
              {plain('Policies', policies.length)}
            </dl></div></section>

          <section className="card" aria-label="Appearance"><div className="card-h"><h2>Appearance</h2></div>
            <div className="card-b row"><div className="grow"><b>Dark theme</b><div className="small muted">Applies across the portal.</div></div>
              <button className="tgl" role="switch" aria-checked={theme === 'dark'} aria-label="Dark theme" onClick={toggleTheme} /></div></section>
        </div>
      </div>
    </>
  );
}

function Head({ refreshing }: { refreshing?: boolean }) {
  return (
    <div className="ph"><div><h1>My profile</h1><p>Each field is updated on its own. Changes apply right after you confirm.</p></div>
      {refreshing && <span className="chip" role="status"><Icon name="refresh" /> Refreshing profile</span>}</div>
  );
}
