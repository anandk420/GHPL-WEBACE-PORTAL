/* Help and support (screens2.js): FAQ accordion and request form. */
import { useState, type FormEvent } from 'react';
import { FAQ } from '../../data/mock';
import { Icon } from '../../components/ui/Icon';
import { Accordion, Field, Options, PageHead } from '../../components/ui/basics';
import { useToast } from '../../components/ui/overlays';
import { useBusy } from '../../lib/useAsync';
import { simulate } from '../../services/http';
import { SUPPORT } from '../../config/support';

export function Support() {
  const toast = useToast();
  const [c, setC] = useState('');
  const [m, setM] = useState('');
  const [err, setErr] = useState<{ c?: string; m?: string }>({});
  const [busy, run] = useBusy();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er = { c: c ? undefined : 'Select a category.', m: m.trim().length < 5 ? 'Write a few words about the problem.' : undefined };
    setErr(er);
    if (er.c || er.m) return;
    try { await run(() => simulate(800)); } catch { toast('err', 'Could not send', 'Network error.'); return; }
    setC(''); setM('');
    toast('ok', 'Request sent', 'Reference TKT-' + (48200 + Math.floor(Math.random() * 90)));
  };
  return (
    <>
      <PageHead title="Help and support" sub="Answers to common questions, or send us a request." />
      <div className="grid g-main">
        <div>{FAQ.map(f => <Accordion key={f[0]} head={f[0]}><div className="card-b muted">{f[1]}</div></Accordion>)}</div>
        <div className="grid" style={{ alignContent: 'start' }}>
          <form className="card" onSubmit={submit} noValidate>
            <div className="card-h"><h2>Raise a request</h2></div>
            <div className="card-b grid">
              <Field id="tc" label="Category" req error={err.c}><select className={`sel ${err.c ? 'bad' : ''}`} id="tc" value={c} onChange={e => setC(e.target.value)}><Options list={['Claim query', 'E-card issue', 'Policy change', 'Technical problem']} placeholder="Select category" /></select></Field>
              <Field id="tm" label="Message" req error={err.m}><textarea className={`txt ${err.m ? 'bad' : ''}`} id="tm" placeholder="How can we help?" value={m} onChange={e => setM(e.target.value)} /></Field>
              <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit"><Icon name="send" /> Send request</button>
            </div>
          </form>
          <div className="card"><div className="card-b grid" style={{ gap: 10 }}>
            <div className="row gap8"><Icon name="phone" /> {SUPPORT.phone}</div>
            <div className="row gap8"><Icon name="mail" /> {SUPPORT.email}</div>
            <div className="small muted">{SUPPORT.hours}</div>
          </div></div>
        </div>
      </div>
    </>
  );
}
