/* Intimate a claim (screens2.js `SCREENS.intimate`). */
import { useRef, useState, type FormEvent } from 'react';
import { HOSPITALS } from '../../data/mock';
import { useAuthed } from '../../auth/session';
import { Icon } from '../../components/ui/Icon';
import { Field, Options, PageHead } from '../../components/ui/basics';
import { useToast } from '../../components/ui/overlays';
import { createClaim } from '../../services/claims';
import { membersFor, policiesFor, polLabel } from '../../services/scope';

type F = { pol: string; mem: string; hosp: string; ty: string; doa: string; amt: string; dx: string };
const EMPTY: F = { pol: '', mem: '', hosp: '', ty: '', doa: '', amt: '', dx: '' };
type K = 'ip' | 'im' | 'ih' | 'it' | 'ia' | 'iam' | 'id';

export function Intimate() {
  const { role, go } = useAuthed();
  const toast = useToast();
  const pols = policiesFor(role), mem = membersFor(role);
  const [f, setF] = useState<F>(EMPTY);
  const [err, setErr] = useState<Partial<Record<K, string>>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: true; ccn: string } | { ok: false } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof F) => (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value }));
  const bad = (k: K) => (err[k] ? 'bad' : '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Partial<Record<K, string>> = {};
    if (!f.pol) er.ip = 'Select a policy.';
    if (!f.mem) er.im = 'Select the patient.';
    if (!f.hosp) er.ih = 'Select the hospital.';
    if (!f.ty) er.it = 'Select the claim type.';
    if (!f.doa) er.ia = 'Enter the admission date.';
    if (!/^\d+$/.test(f.amt.replace(/,/g, ''))) er.iam = 'Enter the amount as a number.';
    if (f.dx.trim().length < 3) er.id = 'Describe the reason in a few words.';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true); setRes(null);
    try {
      const ccn = await createClaim({ pol: f.pol, mem: f.mem, hosp: f.hosp, ty: f.ty, doa: f.doa, amt: +f.amt.replace(/,/g, ''), dx: f.dx.trim() });
      setRes({ ok: true, ccn }); toast('ok', 'Claim intimated', 'Claim number 14040' + ccn);
      setF(EMPTY); if (fileRef.current) fileRef.current.value = '';
    } catch { setRes({ ok: false }); }
    setBusy(false);
  };

  return (
    <>
      <PageHead title="Intimate a claim" sub="Tell us about a hospital admission or a bill you want to claim." />
      <form className="card" onSubmit={submit} noValidate>
        <div className="card-b">
          <div className="grid g2">
            <Field id="ip" label="Policy" req error={err.ip}><select className={`sel ${bad('ip')}`} id="ip" value={f.pol} onChange={set('pol')}><Options list={pols.map(p => [p.id, polLabel(p)])} placeholder="Select policy" /></select></Field>
            <Field id="im" label="Patient" req error={err.im}><select className={`sel ${bad('im')}`} id="im" value={f.mem} onChange={set('mem')}><Options list={mem.map(m => [m.cardId, `${m.insuredName} (${m.relationship})`])} placeholder="Select patient" /></select></Field>
            <Field id="ih" label="Hospital" req error={err.ih}><select className={`sel ${bad('ih')}`} id="ih" value={f.hosp} onChange={set('hosp')}><Options list={HOSPITALS.map(h => [h.name, h.name])} placeholder="Select hospital" /></select></Field>
            <Field id="it" label="Claim type" req error={err.it}><select className={`sel ${bad('it')}`} id="it" value={f.ty} onChange={set('ty')}><Options list={['CASHLESS', 'REIMBURSEMENT']} placeholder="Select type" /></select></Field>
            <Field id="ia" label="Date of admission" req error={err.ia}><input className={`inp ${bad('ia')}`} type="date" id="ia" max="2026-12-10" value={f.doa} onChange={set('doa')} /></Field>
            <Field id="iam" label="Estimated amount (₹)" req error={err.iam}><input className={`inp ${bad('iam')}`} id="iam" inputMode="numeric" placeholder="e.g. 85000" value={f.amt} onChange={set('amt')} /></Field>
            <Field id="id" label="Diagnosis or reason" req cls="g-span" error={err.id}><textarea className={`txt ${bad('id')}`} id="id" placeholder="Short description" value={f.dx} onChange={set('dx')} /></Field>
            <Field id="if" label="Supporting documents" hint="Optional now. You can add discharge summary and bills later."><input ref={fileRef} className="inp" type="file" id="if" multiple style={{ paddingTop: 8 }} /></Field>
          </div>
          <div className="fbar"><button className={`btn pri ${busy ? 'busy' : ''}`} type="submit"><Icon name="send" /> Submit intimation</button></div>
          <div className="mt16" aria-live="polite">
            {res?.ok === false && <div className="alert err"><Icon name="alert" /><div>We could not submit this claim. Please try again.</div></div>}
            {res?.ok && <div className="alert ok"><Icon name="check" /><div><b>Claim intimated.</b> Your claim number is 14040{res.ccn}.
              <div className="mt8"><button type="button" className="btn sec sm" onClick={() => go(`claims/${res.ccn}`)}>View claim</button></div></div></div>}
          </div>
        </div>
      </form>
    </>
  );
}
