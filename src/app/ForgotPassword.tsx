/*
 * "Forgot password?" on the login screen in API mode: account lookup only (GET agentServices/forgotPassword).
 * No reset, OTP or new-password step exists in the supplied contract, so none is offered. The returned email is
 * masked and the user ID is never shown. Runs inside the modal provider, outside the session: no token is used.
 */
import { useRef, useState, type FormEvent } from 'react';
import { Field } from '../components/ui/basics';
import { Icon } from '../components/ui/Icon';
import { ModalBody, ModalFoot } from '../components/ui/overlays';
import { SUPPORT } from '../config/support';
import { ApiError } from '../services/http';
import { forgotPassword } from '../services/agentProfileApi';

/** "rama.b@isbsindia.in" -> "r•••b@isbsindia.in". Anything that is not an email is not shown. */
export function maskEmail(s: string): string | null {
  const m = /^([^\s@]+)@([^\s@]+\.[^\s@]+)$/.exec(s.trim());
  if (!m) return null;
  const local = m[1];
  const shown = local.length <= 2 ? local[0] + '•••' : `${local[0]}•••${local[local.length - 1]}`;
  return `${shown}@${m[2]}`;
}

type Result = { kind: 'found'; message: string; emails: string[] } | { kind: 'none'; message: string } | { kind: 'error'; message: string };

export function ForgotPassword({ close }: { close: () => void }) {
  const [username, setUsername] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const inFlight = useRef(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    const u = username.trim();
    if (!u) { setErr('Enter your registered username.'); return; }
    setErr(''); setRes(null); inFlight.current = true; setBusy(true);
    try {
      const r = await forgotPassword(u);
      const emails = [...new Set(r.records.map(x => maskEmail(x.emailId)).filter((x): x is string => !!x))];
      setRes(r.records.length ? { kind: 'found', message: r.message, emails } : { kind: 'none', message: r.message });
    } catch (e2) {
      // A token rejection here means the backend protects this endpoint, which a signed-out user cannot satisfy.
      const message = e2 instanceof ApiError && (e2.status === 401 || e2.status === 403)
        ? 'Password help is not available online right now. Please contact support.'
        : e2 instanceof ApiError ? e2.message : 'We could not look up that username. Please try again.';
      setRes({ kind: 'error', message });
    } finally { inFlight.current = false; setBusy(false); }
  };

  return (
    <>
      <ModalBody>
        <form id="fpf" className="grid" onSubmit={submit} noValidate>
          <p className="muted" style={{ margin: 0 }}>Enter the username registered with Good Health. We will look up your account.</p>
          <Field id="fp-u" label="Username" req error={err}>
            <input id="fp-u" className={`inp ${err ? 'bad' : ''}`} value={username} autoComplete="username" spellCheck={false} disabled={busy}
              aria-invalid={!!err} aria-describedby={err ? 'fp-u-e' : undefined} onChange={e => { setErr(''); setUsername(e.target.value); }} />
          </Field>
        </form>
        <div aria-live="polite">
          {res?.kind === 'found' && (
            <div className="alert ok mt16" role="status"><Icon name="check" /><div>
              <b>An account was found for this username.</b>
              {res.emails.length > 0 && <div className="mt8">Registered email: {res.emails.join(', ')}</div>}
              {res.message && <div className="small mt8">Server message: {res.message}</div>}
            </div></div>
          )}
          {res?.kind === 'none' && <div className="alert warn mt16" role="status"><Icon name="alert" /><div>No account was found for this username.{res.message && <div className="small mt8">Server message: {res.message}</div>}</div></div>}
          {res?.kind === 'error' && <div className="alert err mt16" role="alert"><Icon name="alert" /><div>{res.message}</div></div>}
        </div>
        <p className="small muted mt16" style={{ marginBottom: 0 }}>Online password reset is not available in this portal yet. To reset your password, contact support
          at <a href={`tel:${SUPPORT.phone.replace(/\s/g, '')}`}>{SUPPORT.phone}</a> or <a href={`mailto:${SUPPORT.email}`}>{SUPPORT.email}</a>.</p>
      </ModalBody>
      <ModalFoot>
        <button className="btn sec" onClick={close}>Close</button>
        <button className={`btn pri ${busy ? 'busy' : ''}`} type="submit" form="fpf" disabled={busy} aria-busy={busy}>{busy ? 'Checking' : 'Continue'}</button>
      </ModalFoot>
    </>
  );
}
