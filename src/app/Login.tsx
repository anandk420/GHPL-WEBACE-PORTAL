/* Sign-in screen, built on the `.lg` login styles. Demo roles fill in the registered mobile number. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ROLES } from '../data/mock';
import type { RoleId } from '../data/types';
import { apiAuth, useSession } from '../auth/session';
import { useLocation, useNavigate } from 'react-router-dom';
import { clearAuth, loginApi, LoginError } from '../services/auth';
import { Icon } from '../components/ui/Icon';
import { useBusy } from '../lib/useAsync';
import { Copyright } from '../components/Copyright';
import { BrandLogo } from '../components/BrandLogo';
import { simulate } from '../services/http';
import { ModalBody, ModalFoot, useModal } from '../components/ui/overlays';
import { LOGIN_NOTICE, SIGN_IN_HELP, SUPPORT } from '../config/support';
import { CaptchaField, useCaptcha } from '../components/Captcha';
import { OtpVerify, OTP_VALID_MS, type OtpChallengeState } from './OtpVerify';

/** The "Remember my mobile number" option was removed: clear a number an earlier version may have stored. */
const OLD_REMEMBER_KEY = 'gh-remember-id';

const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, '')}`;

function SignInHelp({ close, title }: { close: () => void; title: 'help' | 'reset' }) {
  if (title === 'help') return (
    <>
      <ModalBody>
        <div className="grid" style={{ gap: 12 }}>
          {([['Customer Care Help Line', SIGN_IN_HELP.customerCare], ['Senior Citizen', SIGN_IN_HELP.seniorCitizen]] as const).map(([h, nums]) => (
            <section key={h} className="card lg-help" style={{ boxShadow: 'none' }} aria-label={h}><div className="card-b">
              <h3>{h}</h3>
              <div className="row wrap" style={{ gap: '6px 18px' }}>{nums.map(n => <a key={n} className="row gap8 lg-help-v" href={tel(n)}><Icon name="phone" /> {n}</a>)}</div>
            </div></section>
          ))}
          <section className="card lg-help" style={{ boxShadow: 'none' }} aria-label="E-Mail"><div className="card-b">
            <h3>E-Mail</h3>
            <a className="row gap8 lg-help-v" href={`mailto:${SIGN_IN_HELP.email}`}><Icon name="mail" /> <span style={{ overflowWrap: 'anywhere' }}>{SIGN_IN_HELP.email}</span></a>
          </div></section>
        </div>
      </ModalBody>
      <ModalFoot><button className="btn pri" onClick={close}>Close</button></ModalFoot>
    </>
  );
  return (
    <>
      <ModalBody>
        <p style={{ marginTop: 0 }}>Online password reset is not available in this portal yet. Contact Good Health support to reset your password. Support will verify your identity before making any change.</p>
        <div className="card" style={{ boxShadow: 'none' }}><div className="card-b grid" style={{ gap: 10 }}>
          <b>Contact support</b>
          <a className="row gap8" href={`tel:${SUPPORT.phone.replace(/\s/g, '')}`}><Icon name="phone" /> {SUPPORT.phone}</a>
          <a className="row gap8" href={`mailto:${SUPPORT.email}`}><Icon name="mail" /> {SUPPORT.email}</a>
          <div className="small muted">{SUPPORT.hours}</div>
        </div></div>
      </ModalBody>
      <ModalFoot><button className="btn pri" onClick={close}>Close</button></ModalFoot>
    </>
  );
}

/** Company introduction: the left-hand panel on wide screens, and below the sign-in card on narrow ones. */
function LoginIntro({ className, heading: H }: { className: string; heading: 'h1' | 'h2' }) {
  return (
    <div className={className}>
      <H className="lg-h">Welcome to Good Health Insurance TPA Ltd.</H>
      <p className="lg-p">Established in 2003, Good Health Insurance TPA Ltd. (GHITL) is one of India's earliest Third Party Administrators (TPAs), providing comprehensive health insurance and healthcare administration services.</p>
      <p className="lg-p">With expertise across Retail, Group &amp; Corporate Health Insurance, Ayushman Bharat, Government Schemes, Travel Insurance, Pre-Policy Medical Check-ups and Wellness Programs, we are committed to delivering seamless and reliable services.</p>
      <p className="lg-tagline">Your Health. Our Commitment.</p>
    </div>
  );
}

/** Left-hand brand panel of the sign-in screens (also used by Forgot / Reset password). */
export function LoginArt() {
  return (
    <div className="lg-art">
      <div className="blob a" aria-hidden="true" /><div className="blob b" aria-hidden="true" /><div className="blob c" aria-hidden="true" />
      <div className="lg-brand"><BrandLogo className="lg-logo" /></div>
      <LoginIntro className="lg-intro" heading="h1" />
    </div>
  );
}

export function Login() {
  const { login, signIn } = useSession();
  const expired = !!(useLocation().state as { expired?: boolean } | null)?.expired;
  const modal = useModal();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState('');
  useEffect(() => { try { localStorage.removeItem(OLD_REMEMBER_KEY); } catch { /* storage unavailable */ } }, []);
  const [caps, setCaps] = useState(false);
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<{ m?: string; p?: string; c?: string; f?: string }>({});
  const [busy, run] = useBusy();
  // Temporary frontend-only CAPTCHA (not bot protection); checked before the login request, never sent with it.
  const captcha = useCaptcha();
  const [capAnswer, setCapAnswer] = useState('');
  const capInput = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false); // blocks a second submit before the busy state re-renders
  // Step 2 of the API sign-in: held in memory only (a page refresh drops it and returns to step 1).
  const [otp, setOtp] = useState<OtpChallengeState | null>(null);
  /** A CAPTCHA code is used for one attempt only: clear the answer and show a new image. */
  const newCaptcha = () => { setCapAnswer(''); captcha.refresh(); };
  const picked = ROLES.find(r => r.mobile === mobile)?.id;

  const pick = (id: RoleId) => { setMobile(ROLES.find(r => r.id === id)!.mobile); setPw('demo1234'); setErr({}); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || inFlight.current) return; // one request at a time
    inFlight.current = true;
    try { await attempt(); } finally { inFlight.current = false; }
  };
  const attempt = async () => {
    const e2: typeof err = {};
    if (!/^[6-9]\d{9}$/.test(mobile)) e2.m = 'Enter a valid 10-digit mobile number.';
    if (!pw) e2.p = 'Enter your password.';
    if (!capAnswer.trim()) e2.c = 'Enter the CAPTCHA code.';
    setErr(e2);
    if (e2.m || e2.p || e2.c) return;
    // CAPTCHA first: a wrong code never reaches the login API.
    if (!(await captcha.verify(capAnswer))) {
      setErr({ c: 'Invalid CAPTCHA. Please try again.' });
      newCaptcha();
      capInput.current?.focus();
      return;
    }
    newCaptcha(); // the code has been used; a failed sign-in below needs a new one
    if (apiAuth) {
      // Login API (step 1): no stale session survives a new attempt. This step never creates a session:
      // it only moves to the OTP step; POST /ghpl/verifyOtp creates the session.
      clearAuth();
      try {
        const { message } = await run(() => loginApi(mobile, pw));
        setPw('');
        setShow(false);
        setErr({});
        setOtp({ mobile, message, deadline: Date.now() + OTP_VALID_MS });
      } catch (e2) {
        setErr({ f: e2 instanceof LoginError ? e2.message : 'Sign-in failed. Please try again.' });
      }
      return;
    }
    try {
      await run(() => simulate(700));
    } catch {
      setErr({ f: 'We could not reach the server. Please try again.' });
      return;
    }
    const r = ROLES.find(x => x.mobile === mobile);
    // Generic message: never reveal whether the mobile number is registered.
    if (!r) { setErr({ f: 'The mobile number or password is incorrect. Check both and try again.' }); return; }
    login(r.id);
  };

  return (
    <div className="lg">
      <LoginArt />
      <div className="lg-form">
        <div className="lg-mhead"><BrandLogo className="lg-logo" /><h1>Good Health TPA</h1><p>Your health cover, simply managed.</p></div>
        <div className="lg-card">
          {LOGIN_NOTICE.text && <div className={`alert ${LOGIN_NOTICE.level} mb16`} role="status"><Icon name="info" /><div>{LOGIN_NOTICE.text}</div></div>}
          {otp ? (
            <OtpVerify challenge={otp} onVerified={signIn} onBack={() => { setOtp(null); setPw(''); setErr({}); newCaptcha(); }} />
          ) : <>
          {expired && !err.f && <div className="alert warn mb16" role="status"><Icon name="clock" /><div>Your session has expired. Please sign in again.</div></div>}
          <h2>Sign in</h2>
          <p className="muted" style={{ margin: '4px 0 20px' }}>Use your registered mobile number.</p>
          <form className="grid" onSubmit={submit} noValidate>
            <div className="fld">
              <label htmlFor="lm">Mobile number</label>
              <div className="pfx"><span>+91</span>
                <input className={`inp ${err.m ? 'bad' : ''}`} id="lm" inputMode="numeric" maxLength={10} autoComplete="tel-national" placeholder="10-digit mobile"
                  value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g, ''))} aria-describedby="lm-e" /></div>
              <div className="ferr" id="lm-e" role="alert">{err.m}</div>
            </div>
            <div className="fld">
              <label htmlFor="lp">Password</label>
              <div className="inwrap">
                <input className={`inp ${err.p ? 'bad' : ''}`} id="lp" type={show ? 'text' : 'password'} autoComplete="current-password" value={pw}
                  onChange={e => setPw(e.target.value)} aria-describedby="lp-e lp-caps" style={{ paddingRight: 44 }}
                  onKeyDown={e => setCaps(e.getModifierState('CapsLock'))} onKeyUp={e => setCaps(e.getModifierState('CapsLock'))} onBlur={() => setCaps(false)} />
                <button type="button" className="eye" style={{ top: 8 }} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} title={show ? 'Password visible' : 'Password hidden'} onClick={() => setShow(s => !s)}><Icon name={show ? 'eyeoff' : 'eye'} /></button>
              </div>
              <div id="lp-caps" role="status" aria-live="polite">{caps && <div className="small" style={{ color: 'var(--warn)', fontWeight: 600, marginTop: 6 }}><Icon name="alert" /> Caps Lock is on</div>}</div>
              <div className="ferr" id="lp-e" role="alert">{err.p}</div>
            </div>
            <CaptchaField captcha={captcha} value={capAnswer} onChange={v => { setCapAnswer(v); if (err.c) setErr(x => ({ ...x, c: undefined })); }}
              error={err.c} disabled={busy} inputRef={capInput} />
            {err.f && <div className="alert err" role="alert"><Icon name="alert" /><div>{err.f}</div></div>}
            <button className={`btn pri lg-btn ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Signing in' : 'Sign in'}</button>
          </form>
          {!apiAuth && <div className="demo" style={{ marginTop: 20 }}>
            <div className="small muted">Choose a role to fill in its demo login.</div>
            <div className="roles">
              {ROLES.map(r => (
                <button key={r.id} type="button" className="rolebtn" aria-pressed={picked === r.id} onClick={() => pick(r.id)}><Icon name={r.icon} /> {r.label}</button>
              ))}
            </div>
          </div>}
          </>}
        </div>
        <LoginIntro className="lg-intro-m" heading="h2" />
        <div className="lg-foot">
          <div className="row wrap" style={{ justifyContent: 'center', gap: 4 }}>
            <button className="linkbtn" type="button" onClick={() => (apiAuth ? navigate('/forgot-password', { state: { mobile } }) : modal.open({ title: 'Forgot password?', render: close => <SignInHelp title="reset" close={close} /> }))}>Forgot password?</button>
            <span aria-hidden="true">·</span>
            {/* <button className="linkbtn" type="button" onClick={() => modal.open({ title: 'Help signing in', render: close => <SignInHelp title="help" close={close} /> })}>Help signing in</button> */}
          </div>
          <div><Copyright /></div>
        </div>
      </div>
    </div>
  );
}
