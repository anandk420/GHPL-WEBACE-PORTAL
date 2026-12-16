/* Sign-in screen, built on the `.lg` login styles. Demo roles fill in the registered mobile number. */
import { useState, type FormEvent } from 'react';
import { ROLES } from '../data/mock';
import type { RoleId } from '../data/types';
import { apiAuth, useSession } from '../auth/session';
import { useLocation, useNavigate } from 'react-router-dom';
import { clearAuth, loginApi, LoginError } from '../services/auth';
import { Icon, Logo } from '../components/ui/Icon';
import { useBusy } from '../lib/useAsync';
import { simulate } from '../services/http';
import { ModalBody, ModalFoot, useModal } from '../components/ui/overlays';
import { LOGIN_NOTICE, SUPPORT } from '../config/support';

const VIG = [
  { c: 'v1', icon: 'check', bg: 'linear-gradient(135deg,#0F766E,#2DD4BF)', s: 'Claim approved', b: '₹68,140' },
  { c: 'v2', icon: 'card', bg: 'linear-gradient(135deg,#0E7490,#0EA5E9)', s: 'E-card ready', b: '4 family members' },
  { c: 'v3', icon: 'hospital', bg: 'linear-gradient(135deg,#4F46E5,#7C8CF8)', s: 'Cashless network', b: '7,400+ hospitals' },
  { c: 'v4', icon: 'clock', bg: 'linear-gradient(135deg,#B45309,#F5A524)', s: 'Pre-auth answered', b: 'in 3.4 hours' },
  { c: 'v5', icon: 'shield', bg: 'linear-gradient(135deg,#0F766E,#65A30D)', s: 'Policy renewed', b: 'Family Medicare' },
];

/** "Remember my mobile number" (spec 7.1): only the identifier is kept, and only when the user opts in. Never the password. */
const REMEMBER = 'gh-remember-id';
const remembered = () => { try { return localStorage.getItem(REMEMBER) ?? ''; } catch { return ''; } };

function SignInHelp({ close, title }: { close: () => void; title: 'help' | 'reset' }) {
  return (
    <>
      <ModalBody>
        {title === 'reset'
          ? <p style={{ marginTop: 0 }}>Online password reset is not available in this portal yet. Contact Good Health support to reset your password. Support will verify your identity before making any change.</p>
          : <ul style={{ margin: '0 0 12px', paddingLeft: 18, display: 'grid', gap: 6 }}>
              <li>Sign in with the 10-digit mobile number registered with Good Health, without +91 or a leading 0.</li>
              <li>Passwords are case-sensitive. Check that Caps Lock is off.</li>
              <li>To change your registered mobile number, sign in and use My profile, or contact support.</li>
            </ul>}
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

/** Left-hand brand panel of the sign-in screens (also used by Forgot / Reset password). */
export function LoginArt() {
  return (
    <div className="lg-art" aria-hidden="true">
      <div className="blob a" /><div className="blob b" /><div className="blob c" />
      <div className="lg-brand"><Logo /><b>Good Health TPA</b></div>
      <h1 className="lg-h">Health cover, <span>simply managed.</span></h1>
      <p className="lg-p">Policies, e-cards, claims and network hospitals for members, employers, hospitals, insurers and intermediaries, in one place.</p>
      <div className="vig">
        {VIG.map(x => (
          <div key={x.c} className={`vc ${x.c}`}><div className="vi" style={{ background: x.bg }}><Icon name={x.icon} size="l" /></div><div><small>{x.s}</small><b>{x.b}</b></div></div>
        ))}
      </div>
      <div className="audience">{ROLES.map(r => <span key={r.id}><Icon name={r.icon} /> {r.label}</span>)}</div>
    </div>
  );
}

export function Login() {
  const { login, signIn } = useSession();
  const expired = !!(useLocation().state as { expired?: boolean } | null)?.expired;
  const modal = useModal();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState(remembered);
  const [remember, setRemember] = useState(() => !!remembered());
  const [caps, setCaps] = useState(false);
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<{ m?: string; p?: string; f?: string }>({});
  const [busy, run] = useBusy();
  const picked = ROLES.find(r => r.mobile === mobile)?.id;

  const pick = (id: RoleId) => { setMobile(ROLES.find(r => r.id === id)!.mobile); setPw('demo1234'); setErr({}); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return; // one request at a time
    const e2: typeof err = {};
    if (!/^[6-9]\d{9}$/.test(mobile)) e2.m = 'Enter a valid 10-digit mobile number.';
    if (!pw) e2.p = 'Enter your password.';
    setErr(e2);
    if (e2.m || e2.p) return;
    const keepId = () => { try { if (remember) localStorage.setItem(REMEMBER, mobile); else localStorage.removeItem(REMEMBER); } catch { /* storage unavailable */ } };
    if (apiAuth) {
      // Login API: no stale session survives a new attempt; only a successful response creates one.
      clearAuth();
      try {
        const session = await run(() => loginApi(mobile, pw));
        setPw('');
        keepId();
        signIn(session);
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
    keepId();
    login(r.id);
  };

  return (
    <div className="lg">
      <LoginArt />
      <div className="lg-form">
        <div className="lg-mhead"><Logo /><h1>Good Health TPA</h1><p>Your health cover, simply managed.</p></div>
        <div className="lg-card">
          {LOGIN_NOTICE.text && <div className={`alert ${LOGIN_NOTICE.level} mb16`} role="status"><Icon name="info" /><div>{LOGIN_NOTICE.text}</div></div>}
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
            <label className="chk"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember my mobile number on this device</label>
            {err.f && <div className="alert err" role="alert"><Icon name="alert" /><div>{err.f}</div></div>}
            <button className={`btn pri lg-btn ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Signing in' : 'Sign in'}</button>
          </form>
          {!apiAuth && <div className="demo" style={{ marginTop: 20 }}>
            <div className="small muted">Prototype: choose a role to fill in its demo login.</div>
            <div className="roles">
              {ROLES.map(r => (
                <button key={r.id} type="button" className="rolebtn" aria-pressed={picked === r.id} onClick={() => pick(r.id)}><Icon name={r.icon} /> {r.label}</button>
              ))}
            </div>
          </div>}
        </div>
        <div className="lg-foot">
          <div className="row wrap" style={{ justifyContent: 'center', gap: 4 }}>
            <button className="linkbtn" type="button" onClick={() => (apiAuth ? navigate('/forgot-password', { state: { mobile } }) : modal.open({ title: 'Forgot password?', render: close => <SignInHelp title="reset" close={close} /> }))}>Forgot password?</button>
            <span aria-hidden="true">·</span>
            <button className="linkbtn" type="button" onClick={() => modal.open({ title: 'Help signing in', render: close => <SignInHelp title="help" close={close} /> })}>Help signing in</button>
          </div>
          <div>© 2026 Good Health Insurance TPA Ltd. Prototype with fictional data.</div>
        </div>
      </div>
    </div>
  );
}
