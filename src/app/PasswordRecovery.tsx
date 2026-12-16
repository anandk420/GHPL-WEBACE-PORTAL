/*
 * Signed-out password recovery screens (API mode), on the sign-in layout.
 *   ForgotPasswordPage: mobile number -> POST ghpl/forgotPassword; shows the API message on SUCCESS only.
 *   ResetPasswordForm:  new + confirm password -> POST ghpl/resetPassword with the userId and checksum it is given.
 * Passwords live only in component state, are cleared after submission and are never stored or logged.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../components/ui/Icon';
import { BrandLogo } from '../components/BrandLogo';
import { Copyright } from '../components/Copyright';
import { PASSWORD_RULES } from '../config/passwordPolicy';
import { forgotPasswordApi, PasswordFlowError, resetPasswordApi } from '../services/auth';
import { LoginArt } from './Login';

function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg">
      <LoginArt />
      <div className="lg-form">
        <div className="lg-mhead"><BrandLogo className="lg-logo" /><h1>Good Health TPA</h1><p>Your health cover, simply managed.</p></div>
        <div className="lg-card">{children}</div>
        <div className="lg-foot"><div><Copyright /> Prototype with fictional data.</div></div>
      </div>
    </div>
  );
}

const BackToLogin = () => <Link className="linkbtn row gap8" to="/login" style={{ justifyContent: 'center', marginTop: 20 }}><Icon name="back" /> Back to Login</Link>;

/* ---------------- Forgot password ---------------- */
export function ForgotPasswordPage() {
  const prefill = (useLocation().state as { mobile?: string } | null)?.mobile ?? '';
  const [mobile, setMobile] = useState(/^\d{10}$/.test(prefill) ? prefill : '');
  const [err, setErr] = useState('');
  const [fail, setFail] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    if (!mobile) { setErr('Enter your registered mobile number.'); return; }
    if (!/^[6-9]\d{9}$/.test(mobile)) { setErr('Enter a valid 10-digit mobile number.'); return; } // same rule as sign-in
    setErr(''); setFail(''); inFlight.current = true; setBusy(true);
    try {
      const msg = await forgotPasswordApi(mobile);
      if (mounted.current) setDone(msg);
    } catch (e2) {
      if (mounted.current) setFail(e2 instanceof PasswordFlowError ? e2.message : 'We could not process your request right now. Please try again later.');
    } finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  };

  return (
    <AuthFrame>
      <h2>Forgot Password?</h2>
      <p className="muted" style={{ margin: '4px 0 20px' }}>Enter your registered mobile number to initiate the password reset process.</p>
      {done !== null ? (
        <>
          <div className="alert ok" role="status"><Icon name="check" /><div>{done}</div></div>
          <button type="button" className="linkbtn mt16" onClick={() => { setDone(null); setMobile(''); }}>Use a different mobile number</button>
        </>
      ) : (
        <form className="grid" onSubmit={submit} noValidate>
          <div className="fld">
            <label htmlFor="fp-m">Mobile number</label>
            <div className="pfx"><span>+91</span>
              <input className={`inp ${err ? 'bad' : ''}`} id="fp-m" inputMode="numeric" maxLength={10} autoComplete="tel-national" placeholder="10-digit mobile"
                value={mobile} disabled={busy} aria-invalid={!!err} aria-describedby="fp-m-e"
                onChange={e => { setErr(''); setFail(''); setMobile(e.target.value.replace(/\D/g, '')); }} /></div>
            <div className="ferr" id="fp-m-e" role="alert">{err}</div>
          </div>
          {fail && <div className="alert err" role="alert"><Icon name="alert" /><div>{fail}</div></div>}
          <button className={`btn pri lg-btn ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Submitting' : 'Submit'}</button>
        </form>
      )}
      <BackToLogin />
    </AuthFrame>
  );
}

/* ---------------- Reset password ---------------- */
function PasswordField({ id, label, value, onChange, error, disabled, autoFocus }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean; autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <div className="inwrap">
        <input className={`inp ${error ? 'bad' : ''}`} id={id} type={show ? 'text' : 'password'} autoComplete="new-password" value={value} disabled={disabled}
          autoFocus={autoFocus} aria-invalid={!!error} aria-describedby={`${id}-e`} style={{ paddingRight: 44 }} onChange={e => onChange(e.target.value)} />
        <button type="button" className="eye" style={{ top: 8 }} aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={show}
          onClick={() => setShow(s => !s)}><Icon name={show ? 'eyeoff' : 'eye'} /></button>
      </div>
      <div className="ferr" id={`${id}-e`} role="alert">{error}</div>
    </div>
  );
}

/** Seconds shown before returning to sign-in after a successful reset. */
const REDIRECT_SECONDS = 4;

export function ResetPasswordForm({ userId, checksum }: { userId: string; checksum: string }) {
  const navigate = useNavigate();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [errs, setErrs] = useState<{ p?: string; c?: string }>({});
  const [fail, setFail] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (done === null) return;
    const t = setTimeout(() => navigate('/login', { replace: true }), REDIRECT_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [done, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    const broken = PASSWORD_RULES.filter(r => !r.test(pw));
    const er = {
      p: !pw ? 'Enter a new password.' : broken.length ? `Password must meet: ${broken.map(r => r.label.toLowerCase()).join('; ')}.` : undefined,
      c: !pw2 ? 'Confirm your new password.' : pw && pw !== pw2 ? 'The passwords do not match.' : undefined,
    };
    setErrs(er);
    if (er.p || er.c) { document.getElementById(er.p ? 'rp-p' : 'rp-c')?.focus(); return; }
    setFail(''); inFlight.current = true; setBusy(true);
    try {
      const msg = await resetPasswordApi({ userId, checksum, newPassword: pw, confirmPassword: pw2 });
      if (mounted.current) { setPw(''); setPw2(''); setDone(msg); }
    } catch (e2) {
      if (mounted.current) setFail(e2 instanceof PasswordFlowError ? e2.message : 'Your password could not be changed. Please try again.');
    } finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  };

  return (
    <AuthFrame>
      <h2>Reset Your Password</h2>
      <p className="muted" style={{ margin: '4px 0 20px' }}>Create a new password for your account.</p>
      {done !== null ? (
        <>
          <div className="alert ok" role="status"><Icon name="check" /><div>{done}<div className="small mt8">Taking you to sign in…</div></div></div>
          <Link className="btn pri lg-btn mt16" to="/login" replace style={{ width: '100%' }}>Go to sign in</Link>
        </>
      ) : (
        <form className="grid" onSubmit={submit} noValidate>
          <PasswordField id="rp-p" label="New password" value={pw} disabled={busy} error={errs.p} autoFocus
            onChange={x => { setPw(x); setFail(''); setErrs(s => ({ ...s, p: undefined, c: s.c === 'The passwords do not match.' ? undefined : s.c })); }} />
          {PASSWORD_RULES.length > 0 && (
            <ul className="small muted" style={{ margin: '-6px 0 0', paddingLeft: 18 }}>
              {PASSWORD_RULES.map(r => <li key={r.label} style={{ color: pw && r.test(pw) ? 'var(--ok)' : undefined }}>{r.label}</li>)}
            </ul>
          )}
          <PasswordField id="rp-c" label="Confirm password" value={pw2} disabled={busy} error={errs.c}
            onChange={x => { setPw2(x); setFail(''); setErrs(s => ({ ...s, c: undefined })); }} />
          {fail && <div className="alert err" role="alert"><Icon name="alert" /><div>{fail}
            <div className="mt8"><Link className="linkbtn" to="/forgot-password">Request a new reset link</Link></div></div></div>}
          <button className={`btn pri lg-btn ${busy ? 'busy' : ''}`} type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Resetting' : 'Reset Password'}</button>
        </form>
      )}
      {done === null && <BackToLogin />}
    </AuthFrame>
  );
}

/** Shown when the reset details are missing from the link. */
export function ResetLinkInvalid() {
  return (
    <AuthFrame>
      <h2>Reset Your Password</h2>
      <div className="alert err mt16" role="alert"><Icon name="alert" /><div>This password reset link is invalid or incomplete. Request a new one.</div></div>
      <Link className="btn pri lg-btn mt16" to="/forgot-password" style={{ width: '100%' }}>Request a new reset link</Link>
      <BackToLogin />
    </AuthFrame>
  );
}

/**
 * Route /reset-password?userId=<id>&checksum=<value> (the backend's reset link). The two values are moved from
 * the address bar into in-memory history state, so they do not stay visible in the URL; a page refresh keeps them.
 */
export function ResetPasswordPage() {
  const loc = useLocation();
  const navigate = useNavigate();
  const q = new URLSearchParams(loc.search);
  const fromQuery = { userId: (q.get('userId') ?? '').trim(), checksum: (q.get('checksum') ?? '').trim() };
  const st = loc.state as { userId?: unknown; checksum?: unknown } | null;
  const fromState = { userId: typeof st?.userId === 'string' ? st.userId : '', checksum: typeof st?.checksum === 'string' ? st.checksum : '' };
  const hasQuery = q.has('userId') || q.has('checksum');
  useEffect(() => {
    if (hasQuery) navigate(loc.pathname, { replace: true, state: fromQuery.userId && fromQuery.checksum ? fromQuery : null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = hasQuery ? fromQuery : fromState;
  return ids.userId && ids.checksum ? <ResetPasswordForm userId={ids.userId} checksum={ids.checksum} /> : <ResetLinkInvalid />;
}
