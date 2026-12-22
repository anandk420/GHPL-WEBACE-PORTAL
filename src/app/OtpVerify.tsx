/*
 * Second sign-in step: the OTP sent after POST /ghpl/login answered "OTP_REQUIRED".
 * The mobile number lives only in the parent's component state; the OTP only in this component's state.
 * Nothing is written to browser storage here: the session is created only after POST /ghpl/verifyOtp succeeds.
 */
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { verifyOtpApi, LoginError } from '../services/auth';
import type { AuthSession } from '../services/auth';
import { Icon } from '../components/ui/Icon';

export const OTP_LENGTH = 6;
/** OTP validity shown to the user. The countdown is only a UI indicator: the backend decides whether an OTP has expired. */
export const OTP_VALID_MS = 120_000;

export interface OtpChallengeState { mobile: string; message: string; deadline: number }

const mask = (m: string) => `******${m.slice(-4)}`;
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export function OtpVerify({ challenge, onVerified, onBack }: {
  challenge: OtpChallengeState;
  onVerified: (s: AuthSession) => void;
  onBack: () => void;
}) {
  const [digits, setDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(''));
  const [left, setLeft] = useState(() => challenge.deadline - Date.now());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mustRestart, setMustRestart] = useState(false); // backend said the OTP expired
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const inFlight = useRef(false);
  const alive = useRef(true); // a reply that arrives after "Back to Login" must not sign in

  useEffect(() => { alive.current = true; boxes.current[0]?.focus(); return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const tick = () => setLeft(challenge.deadline - Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [challenge.deadline]);

  const timedOut = left <= 0;
  const expired = timedOut || mustRestart;
  const otp = digits.join('');
  const complete = otp.length === OTP_LENGTH && /^\d+$/.test(otp);

  const focusBox = (i: number) => { const el = boxes.current[Math.max(0, Math.min(OTP_LENGTH - 1, i))]; el?.focus(); el?.select(); };
  /** Writes digits from position i onward (typing, paste or SMS autofill), then moves focus after the last one. */
  const fill = (i: number, raw: string) => {
    const ds = raw.replace(/\D/g, '').slice(0, OTP_LENGTH - i).split('');
    if (!ds.length) return;
    setDigits(d => { const n = [...d]; ds.forEach((c, k) => { n[i + k] = c; }); return n; });
    if (err && !mustRestart) setErr(null);
    focusBox(i + ds.length);
  };
  const onChange = (i: number, v: string) => {
    const v2 = v.replace(/\D/g, '');
    if (!v2) { if (v === '') setDigits(d => { const n = [...d]; n[i] = ''; return n; }); return; } // non-digits are ignored
    // Typing into a filled box gives the old digit plus the new one: keep the new one.
    if (v2.length === 2 && digits[i]) fill(i, v2[0] === digits[i] ? v2[1] : v2[0]);
    else fill(i, v2); // one digit, or several from SMS autofill
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      e.preventDefault();
      setDigits(d => { const n = [...d]; n[i - 1] = ''; return n; });
      focusBox(i - 1);
    } else if (e.key === 'ArrowLeft') { e.preventDefault(); focusBox(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focusBox(i + 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusBox(0); }
    else if (e.key === 'End') { e.preventDefault(); focusBox(OTP_LENGTH - 1); }
  };
  const onPaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    fill(i, e.clipboardData.getData('text'));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlight.current || busy || expired) return;
    if (!complete) { setErr(`Enter the ${OTP_LENGTH}-digit OTP.`); return; }
    inFlight.current = true;
    setBusy(true);
    setErr(null);
    try {
      const session = await verifyOtpApi(challenge.mobile, otp);
      if (!alive.current) return;
      try {
        onVerified(session);
      } catch {
        // The OTP was accepted (and is now used), so this is not an OTP error: ask for a fresh sign-in.
        setErr('Your OTP was verified, but the sign-in could not be completed.');
        setMustRestart(true);
      }
    } catch (e2) {
      if (!alive.current) return;
      const le = e2 instanceof LoginError ? e2 : null;
      setErr(le?.message || 'The OTP could not be verified. Please try again.');
      if (le?.otpExpired) setMustRestart(true);
      else { setDigits(Array(OTP_LENGTH).fill('')); window.setTimeout(() => focusBox(0)); }
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const back = () => { alive.current = false; onBack(); };

  return (
    <div className="otp">
      <h2>Verify Your Mobile Number</h2>
      <p className="muted" style={{ margin: '4px 0 12px' }}>We have sent a verification code to your registered mobile number.</p>
      <div className="alert ok mb16" role="status"><Icon name="check" /><div>{challenge.message}</div></div>
      <p style={{ margin: '0 0 14px' }}>OTP sent to <b>{mask(challenge.mobile)}</b></p>
      <form className="grid" onSubmit={submit} noValidate>
        <div className="fld">
          <label id="otp-l">Enter OTP</label>
          <div className="otp-boxes" role="group" aria-labelledby="otp-l" aria-describedby="otp-t">
            {digits.map((d, i) => (
              <input key={i} ref={el => { boxes.current[i] = el; }} className="inp otp-box" value={d}
                inputMode="numeric" pattern="[0-9]*" maxLength={OTP_LENGTH}
                autoComplete={i === 0 ? 'one-time-code' : 'off'} aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
                disabled={busy || expired}
                onChange={e => onChange(i, e.target.value)} onKeyDown={e => onKey(i, e)} onPaste={e => onPaste(i, e)}
                onFocus={e => e.target.select()} />
            ))}
          </div>
        </div>
        <div id="otp-t" className={`otp-timer ${timedOut ? 'over' : ''}`} role="timer" aria-live={left <= 10_000 ? 'polite' : 'off'}>
          <Icon name="clock" /> {timedOut ? 'OTP expired' : <>OTP valid for <b>{mmss(left)}</b></>}
        </div>
        {timedOut && !err && <div className="alert warn" role="alert"><Icon name="clock" /><div>The OTP has expired. Please go back and sign in again to receive a new OTP.</div></div>}
        {err && <div className={`alert ${mustRestart ? 'warn' : 'err'}`} role="alert"><Icon name="alert" /><div>{err}{mustRestart && ' Go back and sign in again to receive a new OTP.'}</div></div>}
        <button className={`btn pri lg-btn ${busy ? 'busy' : ''}`} type="submit" disabled={!complete || busy || expired} aria-busy={busy}>{busy ? 'Verifying' : 'Verify OTP'}</button>
        <button className="btn lg-btn" type="button" onClick={back}><Icon name="back" /> Back to Login</button>
      </form>
    </div>
  );
}
