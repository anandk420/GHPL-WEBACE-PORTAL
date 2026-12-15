/* Network hospitals (screens2.js): insurer, state -> city (loaded), name search; quality and details drawers. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CITIES, HOSPITALS, INSURERS, QUALITY, STATES } from '../../data/mock';
import type { Hospital } from '../../data/types';
import { Icon } from '../../components/ui/Icon';
import { CardError, CardSkeleton, EmptyState, Field, InfoRow, InlineError, Options, PageHead, Skeleton } from '../../components/ui/basics';
import { DataTable } from '../../components/ui/DataTable';
import { ModalBody, ModalFoot, useModal, useToast } from '../../components/ui/overlays';
import { safeUrl } from '../../lib/format';
import { usePersisted } from '../../lib/persist';
import { useBusy } from '../../lib/useAsync';
import { call, simulate } from '../../services/http';

interface HV { ins: string; st: string; city: string; name: string }
const DEF: HV = { ins: '12', st: '', city: '', name: '' };

function Quality({ close }: { close: () => void }) {
  const [st, setSt] = useState<'loading' | 'error' | 'ok'>('loading');
  const load = () => { setSt('loading'); call(650, () => QUALITY).then(() => setSt('ok'), () => setSt('error')); };
  useEffect(load, []);
  return (
    <>
      <ModalBody>
        {st === 'loading' && <Skeleton n={4} />}
        {st === 'error' && <InlineError msg="Could not load quality parameters." onRetry={load} />}
        {st === 'ok' && <>
          <dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>{QUALITY.map(q => <InfoRow key={q[0]} label={q[0]} value={q[1]} />)}</dl>
          <p className="small muted" style={{ margin: '12px 0 0' }}>Design preview. Parameter names will come from the quality API once it is available.</p>
        </>}
      </ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Close</button></ModalFoot>
    </>
  );
}

function Details({ h, close }: { h: Hospital; close: () => void }) {
  const g = (t: string, rows: [string, string | null][]) => (
    <><h3 className="sec-t" style={{ marginTop: 16 }}>{t}</h3><dl className="info" style={{ gridTemplateColumns: '1fr', margin: 0 }}>{rows.map(r => <InfoRow key={r[0]} label={r[0]} value={r[1]} />)}</dl></>
  );
  return (
    <>
      <ModalBody>
        {g('Hospital information', [['Zone', h.zone], ['Location class', h.loc], ['Beds', h.beds]])}
        {g('Address', [['Line 1', h.a1], ['Line 2', h.a2], ['City', h.city], ['Pincode', h.pin]])}
        {g('Contact', [['Pre-auth mobile', h.pre], ['Query mobile', h.q], ['Email', h.em], ['Fax', h.fax]])}
        {g('Reference', [['Hospital ID', h.id]])}
      </ModalBody>
      <ModalFoot><button className="btn sec" onClick={close}>Close</button></ModalFoot>
    </>
  );
}

export function Hospitals() {
  const modal = useModal(), toast = useToast();
  const [saved, setSaved] = usePersisted<{ v: HV; rows: Hospital[] | null }>('nh', { v: DEF, rows: null });
  const [f, setF] = useState<HV>(saved.v);
  const [cities, setCities] = useState<{ state: 'idle' | 'loading' | 'error' | 'ok'; list: string[] }>(saved.v.st ? { state: 'ok', list: CITIES[saved.v.st] } : { state: 'idle', list: [] });
  const [err, setErr] = useState<{ hs?: string; hc?: string }>({});
  const [failed, setFailed] = useState(false);
  const [busy, run] = useBusy();
  const tok = useRef(0);

  const changeState = async (id: string) => {
    setF(x => ({ ...x, st: id, city: '' })); setSaved({ v: { ...f, st: id, city: '' }, rows: null }); setFailed(false);
    const t = ++tok.current;
    if (!id) { setCities({ state: 'idle', list: [] }); return; }
    setCities({ state: 'loading', list: [] });
    try { await simulate(450); } catch { if (t === tok.current) { setCities({ state: 'error', list: [] }); toast('err', 'Could not load cities', 'Select the state again to retry.'); } return; }
    if (t === tok.current) setCities({ state: 'ok', list: CITIES[id] });
  };
  const search = async (e?: FormEvent) => {
    e?.preventDefault();
    const er = { hs: f.st ? undefined : 'Select a state.', hc: f.city ? undefined : 'Select a city.' };
    setErr(er);
    if (er.hs || er.hc) return;
    const v = { ...f, name: f.name.trim() };
    setFailed(false);
    try { await run(() => simulate(800)); } catch { setFailed(true); return; }
    setSaved({ v, rows: HOSPITALS.filter(h => h.stateId === v.st && h.city === v.city && (!v.name || h.name.toLowerCase().includes(v.name.toLowerCase()))) });
  };
  const reset = () => { tok.current++; setF(DEF); setErr({}); setFailed(false); setCities({ state: 'idle', list: [] }); setSaved({ v: DEF, rows: null }); };
  const rows = saved.rows;

  return (
    <>
      <PageHead title="Network hospitals" sub="Find cashless network hospitals by state and city." />
      <form className="card mb16" onSubmit={search} noValidate>
        <div className="card-h"><h2>Search</h2></div>
        <div className="card-b">
          <div className="filters">
            <Field id="hi" label="Insurer" req><select className="sel" id="hi" value={f.ins} onChange={e => setF(x => ({ ...x, ins: e.target.value }))}><Options list={INSURERS.map(x => [x[0], x[1]])} /></select></Field>
            <Field id="hs" label="State" req error={err.hs}><select className={`sel ${err.hs ? 'bad' : ''}`} id="hs" value={f.st} onChange={e => changeState(e.target.value)}><Options list={STATES.map(s => [s.id, s.name])} placeholder="Select state" /></select></Field>
            <Field id="hc" label="City" req error={err.hc}>
              <select className={`sel ${err.hc ? 'bad' : ''}`} id="hc" value={f.city} disabled={cities.state !== 'ok'} onChange={e => setF(x => ({ ...x, city: e.target.value }))}>
                {cities.state === 'loading' ? <option>Loading cities</option> : cities.state === 'error' ? <option value="">Could not load cities</option>
                  : <Options list={cities.list} placeholder={f.st ? 'Select city' : 'Select state first'} />}
              </select>
            </Field>
            <Field id="hn" label="Hospital name"><input className="inp" id="hn" value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} placeholder="Optional, partial name" /></Field>
          </div>
          <div className="fbar">
            <button type="button" className="btn sec" onClick={reset}><Icon name="x" /> Reset</button>
            <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit"><Icon name="search" /> Search</button>
          </div>
        </div>
      </form>
      <div id="hres">
        {busy ? <CardSkeleton n={5} /> : failed ? <CardError onRetry={() => search()} /> : rows && (
          <div className="card">
            <div className="card-h"><h2>Network hospital results</h2><span className="chip">{rows.length} hospital{rows.length === 1 ? '' : 's'}</span></div>
            <div className="card-b flush">
              <DataTable rows={rows} rowKey={r => r.id} empty={<EmptyState icon="hospital" title="No network hospitals found for the selected criteria." sub="Try a different city or clear the hospital name." />} cols={[
                { k: 'name', l: 'Hospital', cls: 'mw', f: r => <><b>{r.name}</b><div className="small muted">{r.code}</div></> },
                { k: 'a1', l: 'Address', sort: false, cls: 'mw', f: r => { const w = safeUrl(r.web); return <>{r.a1}{r.a2 ? ', ' + r.a2 : ''}<br />{r.city}, {STATES.find(s => s.id === r.stateId)!.name} - {r.pin}{w && <><br /><a href={w} target="_blank" rel="noopener noreferrer"><Icon name="ext" /> Website</a></>}</>; } },
                { k: 'ph', l: 'Contact', sort: false, f: r => <>{r.ph.length ? r.ph.map(p => <div key={p} className="row gap8"><Icon name="phone" /> {p}</div>) : <div className="muted">Phone: NA</div>}<div className="small muted">Pre-auth {r.pre} · Fax {r.fax || 'NA'}</div></> },
              ]} actions={r => <>
                <a className="btn sec sm" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${r.name}, ${r.a1}, ${r.city} ${r.pin}`)}`}><Icon name="pin" /> Directions</a>
                <button className="btn sec sm" onClick={() => modal.open({ title: 'Quality parameters', sub: r.name, render: close => <Quality close={close} /> })}><Icon name="check" /> Quality</button>
                <button className="btn ghost sm" onClick={() => modal.open({ drawer: true, title: r.name, sub: r.code, render: close => <Details h={r} close={close} /> })}>Details</button>
              </>} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
