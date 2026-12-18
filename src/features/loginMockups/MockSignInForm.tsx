/*
 * Sign-in form used by the four login design mockups. DESIGN PREVIEW ONLY: it validates the fields and the
 * CAPTCHA like the live page, but never calls the login API and never signs anyone in.
 * The live sign-in page (src/app/Login.tsx) is not used or changed by this file.
 */
import { useRef, useState, type FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { CaptchaField, useCaptcha } from '../../components/Captcha';
import { ModalBody, ModalFoot, useModal, useToast } from '../../components/ui/overlays';
import { SIGN_IN_HELP } from '../../config/support';

const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`;

function useHelp() {
  const modal = useModal();
  return () => modal.open({
    title: 'Help signing in',
    render: close => (
      <>
        <ModalBody>
          <div className="grid" style={{ gap: 14 }}>
            {([['Customer Care Help Line', SIGN_IN_HELP.customerCare], ['Senior Citizen', SIGN_IN_HELP.seniorCitizen]] as const).map(([h, nums]) => (
              <div key={h}><b>{h}</b>
                <div className="row wrap" style={{ gap: '4px 18px', marginTop: 4 }}>{nums.map(n => <a key={n} className="row gap8" href={tel(n)}><Icon name="phone" /> {n}</a>)}</div>
              </div>
            ))}
            <div><b>E-Mail</b><div style={{ marginTop: 4 }}><a className="row gap8" href={`mailto:${SIGN_IN_HELP.email}`}><Icon name="mail" /> {SIGN_IN_HELP.email}</a></div></div>
          </div>
        </ModalBody>
        <ModalFoot><button className="btn pri" onClick={close}>Close</button></ModalFoot>
      </>
    ),
  });
}

/** "Forgot password?" and "Help signing in" links, placed by each design. */
export function MockLinks({ className = '' }: { className?: string }) {
  const toast = useToast();
  const help = useHelp();
  return (
    <div className={`mlf-links ${className}`}>
      <button type="button" className="mlf-link" onClick={() => toast('info', 'Design preview', 'Forgot password is available on the live sign-in page.')}>Forgot password?</button>
      <span aria-hidden="true">·</span>
      <button type="button" className="mlf-link" onClick={help}>Help signing in</button>
    </div>
  );
}

/** Opens the Help signing in dialog (for designs that show it in a header). */
export function useHelpDialog() { return useHelp(); }

export function MockSignInForm({ links = true, heading = 'h2' }: { links?: boolean; heading?: 'h1' | 'h2' }) {
  const [mobile, setMobile] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [cap, setCap] = useState('');
  const [err, setErr] = useState<{ m?: string; p?: string; c?: string }>({});
  const [done, setDone] = useState(false);
  const captcha = useCaptcha();
  const capRef = useRef<HTMLInputElement>(null);
  const H = heading;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setDone(false);
    const e2: typeof err = {};
    if (!/^[6-9]\d{9}$/.test(mobile)) e2.m = 'Enter a valid 10-digit mobile number.';
    if (!pw) e2.p = 'Enter your password.';
    if (!cap.trim()) e2.c = 'Enter the CAPTCHA code.';
    setErr(e2);
    if (e2.m || e2.p || e2.c) return;
    const ok = await captcha.verify(cap);
    setCap(''); captcha.refresh();
    if (!ok) { setErr({ c: 'Invalid CAPTCHA. Please try again.' }); capRef.current?.focus(); return; }
    // Design preview: no request is sent and no session is created.
    setPw('');
    setDone(true);
  };

  return (
    <div className="mlf">
      <H className="mlf-h">Sign in</H>
      <p className="mlf-sub">Use your registered mobile number.</p>
      <form className="mlf-form" onSubmit={submit} noValidate>
        <div className="fld">
          <label htmlFor="mk-m">Mobile number</label>
          <div className="pfx"><span>+91</span>
            <input className={`inp ${err.m ? 'bad' : ''}`} id="mk-m" inputMode="numeric" maxLength={10} autoComplete="off" placeholder="10-digit mobile"
              value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g, ''))} aria-describedby="mk-m-e" aria-invalid={!!err.m} /></div>
          <div className="ferr" id="mk-m-e" role="alert">{err.m}</div>
        </div>
        <div className="fld">
          <label htmlFor="mk-p">Password</label>
          <div className="inwrap">
            <input className={`inp ${err.p ? 'bad' : ''}`} id="mk-p" type={show ? 'text' : 'password'} autoComplete="off" value={pw}
              onChange={e => setPw(e.target.value)} aria-describedby="mk-p-e" aria-invalid={!!err.p} style={{ paddingRight: 48 }} />
            <button type="button" className="eye mlf-eye" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(s => !s)}>
              <Icon name={show ? 'eyeoff' : 'eye'} />
            </button>
          </div>
          <div className="ferr" id="mk-p-e" role="alert">{err.p}</div>
        </div>
        <CaptchaField id="mk-c" captcha={captcha} value={cap} inputRef={capRef} error={err.c}
          onChange={v => { setCap(v); if (err.c) setErr(x => ({ ...x, c: undefined })); }} />
        {done && <div className="mlf-note" role="status"><Icon name="info" /><span>Design preview: no sign-in request was sent.</span></div>}
        <button className="mlf-btn" type="submit">Sign in</button>
      </form>
      {links && <MockLinks />}
    </div>
  );
}
