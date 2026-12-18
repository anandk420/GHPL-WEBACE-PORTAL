/* Small presentational helpers that mirror the prototype's string builders (core.js) one-for-one. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './Icon';
import { v } from '../../lib/format';

const BADGE: Record<string, string> = {
  Active: 'ok', Approved: 'ok', Settled: 'ok', Healthy: 'ok', Delivered: 'ok',
  'Payment Initiated': 'info', 'Under Process': 'info', Sent: 'info',
  'Claim Received': 'draft', Inactive: 'draft', Exited: 'draft', Expired: 'draft',
  'Query Raised': 'orange', Deficiency: 'warn', Pending: 'warn', 'Renewal due': 'warn',
  Rejected: 'err',
};

/** Prototype `badge(status)`. */
export const Badge = ({ s, cls }: { s: string; cls?: string }) => <span className={`badge ${cls ?? BADGE[s] ?? 'draft'}`}>{s}</span>;

/** Prototype `pageHead(title, sub, actions)`. */
export function PageHead({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="ph">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {actions && <div className="row wrap gap8">{actions}</div>}
    </div>
  );
}

/** Greeting header used by the role home screens (`.ph.greet`). */
export function GreetHead({ title, sub, right }: { title: ReactNode; sub: ReactNode; right?: ReactNode }) {
  return (
    <div className="ph greet">
      <div><h1>{title}</h1><p>{sub}</p></div>
      {right && <div className="quick">{right}</div>}
    </div>
  );
}

interface FieldProps { id: string; label: ReactNode; children: ReactNode; req?: boolean; hint?: ReactNode; cls?: string; error?: string }
/** Prototype `fld(id, label, control, {cls, req, hint})`. */
export function Field({ id, label, children, req, hint, cls, error }: FieldProps) {
  return (
    <div className={`fld ${cls ?? ''}`.trim()}>
      <label htmlFor={id}>{label}{req && <> <span className="req">*</span></>}</label>
      {children}
      <div className="ferr" id={`${id}-e`} role="alert">{error}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

type Opt = string | number | [string | number, string];
/** Prototype `opt(list, selected, placeholder)` as <option> elements. */
export function Options({ list, placeholder }: { list: Opt[]; placeholder?: string }) {
  return (
    <>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {list.map(o => {
        const [val, lab] = Array.isArray(o) ? o : [o, o];
        return <option key={String(val)} value={String(val)}>{lab}</option>;
      })}
    </>
  );
}

/** Prototype `infoRow(label, value)`. Empty values show "-". */
export const InfoRow = ({ label, value }: { label: ReactNode; value: ReactNode }) => (
  <div className="ir"><dt>{label}</dt><dd>{typeof value === 'string' || typeof value === 'number' || value == null ? v(value) : value}</dd></div>
);

/** Prototype `emptyBox(icon, title, sub, action)`. */
export function EmptyState({ icon, title, sub, action }: { icon: string; title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ei"><Icon name={icon} size="l" /></div>
      <h3>{title}</h3>
      {sub && <div>{sub}</div>}
      {action && <div className="mt16">{action}</div>}
    </div>
  );
}

/** Prototype `errBox(retry)`. */
export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState icon="alert" title="Could not load this data" sub="Check your connection and try again."
      action={<button className="btn sec sm" onClick={onRetry}><Icon name="refresh" /> Retry</button>} />
  );
}

/** Inline error with a retry button, used inside drawers and sections. */
export function InlineError({ msg, onRetry, style }: { msg: string; onRetry: () => void; style?: CSSProperties }) {
  return (
    <div className="alert err" style={style}><Icon name="alert" />
      <div>{msg}<div className="mt8"><button className="btn sec sm" onClick={onRetry}><Icon name="refresh" /> Retry</button></div></div>
    </div>
  );
}

const SK_W = ['92%', '78%', '85%', '64%', '88%', '70%', '80%', '60%'];
/** Prototype `skel(n)`: loading placeholder lines. */
export const Skeleton = ({ n }: { n: number }) => (
  <div className="skrow" aria-busy="true" aria-label="Loading">
    {Array.from({ length: n }, (_, i) => <div key={i} className="sk" style={{ width: SK_W[i % SK_W.length] }} />)}
  </div>
);

/** Card-wrapped skeleton/error used for page-level loads. */
export const CardSkeleton = ({ n }: { n: number }) => <div className="card"><Skeleton n={n} /></div>;
export const CardError = ({ onRetry }: { onRetry: () => void }) => <div className="card"><ErrorState onRetry={onRetry} /></div>;

/** Accordion section toggled by its header button (prototype `accToggle`). */
export function Accordion({ head, children, defaultOpen = false }: { head: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="acc">
      <button className="acc-h" aria-expanded={open} onClick={() => setOpen(o => !o)}>{head}<Icon name="chevd" className="chev" /></button>
      <div className={`acc-b ${open ? '' : 'hide'}`}>{children}</div>
    </section>
  );
}
