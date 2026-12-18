/*
 * Network hospitals for the Retail Agent in API mode.
 * Insurer (underwriters, policyStr = login policies[].ID joined with "|"), State (states), City (cities by stateId),
 * Hospital name; Search calls hospitalNetwork with stateId, city (the city NAME) and hospitalName only.
 * The insurer choice is shown for context but is not sent: the hospital API has no insurer parameter.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useAuthed, usePolicyMaster } from '../../auth/session';
import { DataTable, type Col } from '../../components/ui/DataTable';
import { Icon } from '../../components/ui/Icon';
import { EmptyState, Field } from '../../components/ui/basics';
import { ModalBody, ModalFoot, useModal } from '../../components/ui/overlays';
import { safeUrl } from '../../lib/format';
import { useKeyedLoad } from '../../lib/keyedLoader';
import { usePersisted } from '../../lib/persist';
import { useBusy } from '../../lib/useAsync';
import { ApiError } from '../../services/http';
import { policyOptions, policyStrFor } from '../../services/policyMaster';
import {
  citiesLoader, HOSPITAL_NAME_REQUIRED, searchHospitals, statesLoader, underwritersLoader,
  type Hospital, type HospitalSearchParams, type Opt,
} from '../../services/hospitalsApi';

/** Bank and tax fields are not shown to agents until it is confirmed they may see them. */
const SHOW_BANK_DETAILS = false;
const SENSITIVE = ['bankname', 'accountnumber', 'bankbranch', 'ifsc', 'micr', 'accounttype', 'chequeinfavourname', 'panno', 'tanno', 'serviceTaxNo'];

const raw = (x: unknown): string | null => (x === null || x === undefined || String(x).trim() === '' ? null : typeof x === 'object' ? JSON.stringify(x) : String(x).trim());
const show = (x: unknown) => raw(x) ?? '-';
const errText = (e: unknown, what: string) => (e instanceof ApiError ? e.message : `${what} could not be loaded. Please try again.`);
const tel = (x: unknown): ReactNode => { const s = raw(x); return s && s.replace(/\D/g, '').length >= 6 ? <a href={`tel:${s.replace(/[^\d+]/g, '')}`}>{s}</a> : show(x); };
const mail = (x: unknown): ReactNode => { const s = raw(x); return s && /^[^\s@]+@[^\s@]+$/.test(s) ? <a href={`mailto:${s}`}>{s}</a> : show(x); };
const address = (h: Hospital) => [raw(h.address1), raw(h.address2)].filter(Boolean).join(', ');
const directions = (h: Hospital) => {
  const q = [raw(h.hospitalname), address(h), raw(h.city), raw(h.state), raw(h.pincode)].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null;
};

type Row = [string, string, ((x: unknown) => ReactNode)?];
const GROUPS: { title: string; icon: string; rows: Row[] }[] = [
  { title: 'Hospital information', icon: 'hospital', rows: [['hospitalname', 'Hospital name'], ['hospitalcode', 'Hospital code'], ['id', 'Hospital ID'],
    ['hospclass', 'Hospital class'], ['hospCat', 'Hospital category'], ['noofbeds', 'Number of beds'], ['hospzone', 'Zone'], ['locationclass', 'Location class'],
    ['nspCategories', 'NSP categories'], ['nspSpecialities', 'NSP specialities'], ['isPpn', 'PPN']] },
  { title: 'Address details', icon: 'pin', rows: [['address1', 'Address line 1'], ['address2', 'Address line 2'], ['landmark', 'Landmark'], ['city', 'City'],
    ['cityid', 'City ID'], ['district', 'District'], ['state', 'State'], ['stateid', 'State ID'], ['pincode', 'Pincode'], ['latitude', 'Latitude'], ['longitude', 'Longitude']] },
  { title: 'Contact details', icon: 'phone', rows: [['stdisdcode', 'STD/ISD code'], ['hospitalno1', 'Phone 1', tel], ['hospitalno2', 'Phone 2', tel], ['hospitalno3', 'Phone 3', tel],
    ['faxno1', 'Fax 1'], ['faxno2', 'Fax 2'], ['preauthmobile', 'Pre-auth mobile', tel], ['preauthemailid', 'Pre-auth email', mail], ['querymobile', 'Query mobile', tel],
    ['queryemailid', 'Query email', mail], ['settlementmobile', 'Settlement mobile', tel], ['settlementemailid', 'Settlement email', mail],
    ['emailid1', 'Email 1', mail], ['emailid2', 'Email 2', mail], ['website', 'Website', x => { const s = raw(x); const u = s ? safeUrl(s) : null; return u ? <a href={u} target="_blank" rel="noopener noreferrer"><Icon name="ext" /> {s}</a> : show(x); }]] },
  { title: 'Network / reference information', icon: 'shield', rows: [['irdarefno', 'IRDA reference no.'], ['ghplrefid', 'GHPL reference ID'], ['abrefid', 'AB reference ID'],
    ['satrefid', 'SAT reference ID'], ['retnicrefid', 'RET NIC reference ID'], ['retniarefid', 'RET NIA reference ID'], ['retoicrefid', 'RET OIC reference ID'],
    ['retnavrefid', 'RET NAV reference ID'], ['retuicrefid', 'RET UIC reference ID'], ['cwissno', 'CWISS no.'], ['genisisno', 'Genisis no.'], ['oicno', 'OIC no.'],
    ['uicno', 'UIC no.'], ['tarriff', 'Tariff'], ['discount', 'Discount'], ['ipdiscount', 'IP discount'], ['opdiscount', 'OP discount'], ['packagesdiscount', 'Packages discount']] },
];
const BANK: Row[] = [['bankname', 'Bank name'], ['bankbranch', 'Branch'], ['accounttype', 'Account type'], ['accountnumber', 'Account number'], ['ifsc', 'IFSC'],
  ['micr', 'MICR'], ['chequeinfavourname', 'Cheque in favour of'], ['panno', 'PAN'], ['tanno', 'TAN'], ['serviceTaxNo', 'Service tax no.']];
const LISTED = new Set([...GROUPS.flatMap(g => g.rows.map(r => r[0])), ...SENSITIVE]);

function HospitalDetails({ h, close }: { h: Hospital; close: () => void }) {
  const block = (title: string, icon: string, rows: Row[]) => (
    <section key={title} className="mis-dg" aria-label={title}>
      <h3 className="sec-t"><Icon name={icon} /> {title}</h3>
      <dl className="mis-dl">{rows.map(([k, l, f]) => <div key={k}><dt>{l}</dt><dd>{f ? f(h[k]) : show(h[k])}</dd></div>)}</dl>
    </section>
  );
  const others = Object.keys(h).filter(k => !LISTED.has(k));
  const bankShown = SHOW_BANK_DETAILS && BANK.some(([k]) => raw(h[k]) !== null);
  const dir = directions(h);
  return (
    <>
      <ModalBody>
        {GROUPS.map(g => block(g.title, g.icon, g.rows))}
        {others.length > 0 && block('Other fields', 'info', others.map(k => [k, k]))}
        {bankShown && block('Bank details', 'rupee', BANK)}
        <div className="alert mt16" role="note"><Icon name="info" /><div>Being listed here does not confirm cashless eligibility for a particular insurer or policy.</div></div>
      </ModalBody>
      <ModalFoot>
        {dir && <a className="btn sec" href={dir} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> Get directions</a>}
        <button className="btn sec" onClick={close}>Close</button>
      </ModalFoot>
    </>
  );
}

interface Vals { uw: string; st: string; city: string; name: string }
const EMPTY: Vals = { uw: '', st: '', city: '', name: '' };
interface Last { params: HospitalSearchParams; stateName: string; insurer: string }
interface Saved { vals: Vals; last: Last | null; res: Hospital[] | null; err: string | null }
const INIT: Saved = { vals: EMPTY, last: null, res: null, err: null };
type ErrKey = 'st' | 'city' | 'name';

const selectText = (status: string, list: Opt[] | undefined, idle: string, what: string) =>
  status === 'loading' ? `Loading ${what}` : status === 'error' ? `Could not load ${what}` : list && !list.length ? `No ${what} available` : idle;

export function AgentHospitalsApi() {
  const { go } = useAuthed();
  const modal = useModal();
  const master = usePolicyMaster();
  const policyStr = useMemo(() => policyStrFor('', policyOptions(master)), [master]);
  const [saved, setSaved] = usePersisted<Saved>('nh.api', INIT);
  const [errs, setErrs] = useState<Partial<Record<ErrKey, string>>>({});
  const [busy, runBusy] = useBusy();
  const v = saved.vals;
  const update = (p: Partial<Saved>) => setSaved(s => ({ ...s, ...p }));

  const uw = useKeyedLoad(underwritersLoader, policyStr || null, e => errText(e, 'Insurers'));
  const states = useKeyedLoad(statesLoader, 'all' as const, e => errText(e, 'States'));
  const cities = useKeyedLoad(citiesLoader, v.st || null, e => errText(e, 'Cities'));
  const cityList = v.st && cities.status === 'ok' ? cities.data : undefined;

  // A request started before the state or city changed must not write its results afterwards.
  const reqTok = useRef(0);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; reqTok.current++; }; }, []);

  const changeState = (st: string) => { reqTok.current++; setErrs({}); update({ vals: { ...v, st, city: '' }, last: null, res: null, err: null }); };
  const changeCity = (city: string) => { reqTok.current++; setErrs(e => ({ ...e, city: undefined })); update({ vals: { ...v, city }, last: null, res: null, err: null }); };

  const inFlight = useRef(false); // blocks a second submit made before the busy state re-renders
  const send = async (last: Last) => {
    if (inFlight.current) return;
    inFlight.current = true;
    const t = ++reqTok.current;
    update({ last, res: null, err: null });
    try {
      const r = await runBusy(() => searchHospitals(last.params));
      if (mounted.current && t === reqTok.current) update({ res: r });
    } catch (e) {
      if (!mounted.current || t !== reqTok.current) return;
      if (e instanceof ApiError && e.status === 401) return; // central sign-out
      update({ err: errText(e, 'Hospitals') });
    } finally { inFlight.current = false; }
  };

  const search = (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const name = v.name.trim();
    const cityName = cityList?.find(c => c.value === v.city)?.label;
    const er: Partial<Record<ErrKey, string>> = {
      st: v.st ? undefined : 'Select a state.',
      city: !v.st ? undefined : !v.city || !cityName ? 'Select a city.' : undefined,
      name: HOSPITAL_NAME_REQUIRED && !name ? 'Enter a hospital name (full or partial).' : undefined,
    };
    setErrs(er);
    const first = (['st', 'city', 'name'] as const).find(k => er[k]);
    if (first) { document.getElementById(`nh-${first}`)?.focus(); return; }
    const stateName = states.data?.find(s => s.value === v.st)?.label ?? v.st;
    const insurer = v.uw ? (uw.data?.find(o => o.value === v.uw)?.label ?? '') : '';
    void send({ params: { stateId: v.st, city: cityName!, hospitalName: name }, stateName, insurer });
  };
  const reset = () => { reqTok.current++; setErrs({}); setSaved(INIT); };
  const modify = () => { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => document.getElementById('nh-name')?.focus(), 250); };

  const cols: Col<Hospital>[] = [
    { k: 'hospitalcode', l: 'Hospital Code', cls: 'nw', f: r => show(r.hospitalcode) },
    { k: 'hospitalname', l: 'Hospital Name', cls: 'mw', f: r => (raw(r.hospitalname) ? <b>{raw(r.hospitalname)}</b> : '-') },
    { k: 'address1', l: 'Address', sort: false, cls: 'mw', f: r => address(r) || '-' },
    { k: 'city', l: 'City', f: r => show(r.city) },
    { k: 'state', l: 'State', f: r => show(r.state) },
    { k: 'district', l: 'District', f: r => show(r.district) },
    { k: 'pincode', l: 'Pincode', cls: 'nw', f: r => show(r.pincode) },
    { k: 'hospzone', l: 'Hospital Zone', f: r => show(r.hospzone) },
    { k: 'locationclass', l: 'Location Class', f: r => show(r.locationclass) },
    { k: 'noofbeds', l: 'Number of Beds', r: true, f: r => show(r.noofbeds), s: r => (raw(r.noofbeds) && !isNaN(Number(r.noofbeds)) ? Number(r.noofbeds) : -Infinity) },
    { k: 'preauthmobile', l: 'Preauth Contact', cls: 'nw', sort: false, f: r => tel(r.preauthmobile) },
    { k: 'preauthemailid', l: 'Preauth Email', sort: false, f: r => mail(r.preauthemailid) },
    { k: 'querymobile', l: 'Query Contact', cls: 'nw', sort: false, f: r => tel(r.querymobile) },
    { k: 'queryemailid', l: 'Query Email', sort: false, f: r => mail(r.queryemailid) },
  ];

  const last = saved.last;
  const err = (k: ErrKey) => errs[k];
  const cityDisabled = !v.st || cities.status !== 'ok' || !cityList?.length;
  return (
    <>
      <nav className="pd-crumb" aria-label="Breadcrumb">
        <button className="linkbtn" onClick={() => go('dashboard')}>Dashboard</button><span aria-hidden="true">/</span><span aria-current="page">Network hospitals</span>
      </nav>
      <div className="ph"><div><h1>Network hospitals</h1><p>Find network hospitals by state, city and hospital name.</p></div></div>

      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h">
          <div className="row gap8" style={{ alignItems: 'center' }}>
            <span className="kpi-i pd-ic" aria-hidden="true"><Icon name="search" /></span>
            <div><h2>Search hospitals</h2><div className="small muted">State and city are required{HOSPITAL_NAME_REQUIRED ? ', and a full or partial hospital name' : ''}.</div></div>
          </div>
        </div>
        <div className="card-b">
          <div className="cl-grid">
            <Field id="nh-uw" label="Insurer" hint="For reference only. The hospital search does not filter by insurer.">
              <select id="nh-uw" className="sel" value={v.uw} disabled={uw.status !== 'ok' || !uw.data?.length} aria-busy={uw.status === 'loading'}
                onChange={e => update({ vals: { ...v, uw: e.target.value } })}>
                <option value="">{!policyStr ? 'No policies in your sign-in' : selectText(uw.status, uw.data, 'All insurers', 'insurers')}</option>
                {uw.status === 'ok' && uw.data?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {policyStr && uw.status === 'error' && <button type="button" className="linkbtn small mt8" onClick={uw.retry}><Icon name="refresh" /> Retry insurers</button>}
            </Field>
            <Field id="nh-st" label="State" req error={err('st')}>
              <select id="nh-st" className={`sel ${err('st') ? 'bad' : ''}`} value={v.st} disabled={states.status !== 'ok' || !states.data?.length} aria-busy={states.status === 'loading'}
                aria-invalid={!!err('st')} aria-describedby={err('st') ? 'nh-st-e' : undefined} onChange={e => changeState(e.target.value)}>
                <option value="">{selectText(states.status, states.data, 'Select state', 'states')}</option>
                {states.status === 'ok' && states.data?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {states.status === 'error' && <button type="button" className="linkbtn small mt8" onClick={states.retry}><Icon name="refresh" /> Retry states</button>}
            </Field>
            <Field id="nh-city" label="City" req error={err('city')}>
              <select id="nh-city" className={`sel ${err('city') ? 'bad' : ''}`} value={cityList ? v.city : ''} disabled={cityDisabled} aria-busy={!!v.st && cities.status === 'loading'}
                aria-invalid={!!err('city')} aria-describedby={err('city') ? 'nh-city-e' : undefined} onChange={e => changeCity(e.target.value)}>
                <option value="">{!v.st ? 'Select state first' : selectText(cities.status, cityList, 'Select city', 'cities')}</option>
                {cityList?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {v.st && cities.status === 'error' && <button type="button" className="linkbtn small mt8" onClick={cities.retry}><Icon name="refresh" /> Retry cities</button>}
            </Field>
            <Field id="nh-name" label="Hospital name" req={HOSPITAL_NAME_REQUIRED} error={err('name')}>
              <input id="nh-name" className={`inp ${err('name') ? 'bad' : ''}`} value={v.name} placeholder="Full or partial name" autoComplete="off" spellCheck={false}
                aria-invalid={!!err('name')} aria-describedby={err('name') ? 'nh-name-e' : undefined}
                onChange={e => { setErrs(x => ({ ...x, name: undefined })); update({ vals: { ...v, name: e.target.value } }); }} />
            </Field>
          </div>
          {(uw.status === 'error' || states.status === 'error' || (v.st && cities.status === 'error')) && (
            <div className="alert err mt16" role="alert"><Icon name="alert" /><div>
              {[uw.status === 'error' && policyStr && `Insurers: ${uw.err}`, states.status === 'error' && `States: ${states.err}`, v.st && cities.status === 'error' && `Cities: ${cities.err}`]
                .filter(Boolean).map(x => <div key={String(x)}>{x}</div>)}
            </div></div>
          )}
          <div className="fbar">
            <button type="button" className="btn sec" onClick={reset} disabled={busy}><Icon name="x" /> Reset</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}><Icon name="search" /> {busy ? 'Searching' : 'Search'}</button>
          </div>
        </div>
      </form>

      <section aria-label="Hospital results" aria-live="polite">
        {busy && (
          <div className="card" aria-busy="true" aria-label="Searching hospitals">
            <div className="card-h"><div className="sk" style={{ width: 200, height: 18 }} /></div>
            <div className="card-b skrow">{Array.from({ length: 5 }, (_, i) => <div key={i} className="sk" style={{ width: `${94 - (i % 3) * 8}%`, height: 18 }} />)}</div>
          </div>
        )}
        {!busy && saved.err && last && (
          <div className="card"><EmptyState icon="alert" title="Could not complete the search" sub={saved.err}
            action={<div className="row wrap gap8" style={{ justifyContent: 'center' }}>
              <button className="btn sec sm" onClick={() => void send(last)}><Icon name="refresh" /> Retry</button>
              <button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button></div>} /></div>
        )}
        {!busy && saved.res && last && (
          <div className="card">
            <div className="card-h">
              <div><h2>{saved.res.length} {saved.res.length === 1 ? 'hospital' : 'hospitals'} found</h2>
                <div className="row wrap gap8 mt8">
                  <span className="chip">State: {last.stateName}</span><span className="chip">City: {last.params.city}</span>
                  {last.params.hospitalName && <span className="chip">Name: {last.params.hospitalName}</span>}
                  {last.insurer && <span className="chip">Insurer: {last.insurer} (not applied)</span>}
                </div></div>
              <button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button>
            </div>
            <div className="card-b flush">
              <DataTable rows={saved.res} cols={cols} size={10} rowKey={(r, i) => `${raw(r.id) ?? 'none'}#${i}`}
                actions={r => {
                  const dir = directions(r);
                  return <>
                    {dir && <a className="btn sec sm" href={dir} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> Directions</a>}
                    <button className="btn sec sm" aria-label={`View details of ${raw(r.hospitalname) ?? 'hospital'}`}
                      onClick={() => modal.open({ drawer: true, size: 'wide', title: raw(r.hospitalname) ?? 'Hospital', sub: raw(r.hospitalcode) ?? undefined, render: close => <HospitalDetails h={r} close={close} /> })}>
                      <Icon name="eye" /> View Details</button>
                  </>;
                }}
                empty={<EmptyState icon="hospital" title="No network hospitals found for the selected criteria."
                  sub="Try a shorter or different hospital name, or another city."
                  action={<button className="btn sec sm" onClick={modify}><Icon name="edit" /> Modify search</button>} />} />
            </div>
          </div>
        )}
        {!busy && !last && (
          <div className="card"><EmptyState icon="hospital" title="Search for network hospitals" sub="Select a state and city, enter a hospital name, and select Search." /></div>
        )}
      </section>
    </>
  );
}
