/* Modal / drawer stack, confirm box and toasts (prototype `modal`, `closeModal`, `confirmBox`, `toast`, `csvModal`). */
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { downloadText } from '../../lib/format';

/* ---------------- Toasts ---------------- */
type ToastKind = 'ok' | 'err' | 'warn' | 'info';
interface ToastItem { id: number; kind: ToastKind; title: string; sub?: string }
type ToastFn = (kind: ToastKind, title: string, sub?: string) => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);
const TOAST_ICON: Record<ToastKind, string> = { ok: 'check', err: 'alert', warn: 'alert', info: 'info' };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const toast = useCallback<ToastFn>((kind, title, sub) => {
    const id = ++seq.current;
    setItems(x => [...x, { id, kind, title, sub }]);
    setTimeout(() => setItems(x => x.filter(t => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      {createPortal(
        <div className="toasts" id="toasts" aria-live="polite">
          {items.map(t => (
            <div key={t.id} className={`toast ${t.kind}`} role="status"><Icon name={TOAST_ICON[t.kind]} />
              <div><b>{t.title}</b>{t.sub && <span>{t.sub}</span>}</div>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastCtx.Provider>
  );
}

/* ---------------- Modals ---------------- */
export interface ModalOpts {
  title: ReactNode;
  sub?: ReactNode;
  drawer?: boolean;
  size?: 'wide' | 'xl';
  /** Content: render `<ModalBody>` and optionally `<ModalFoot>`. Receives `close`. */
  render: (close: () => void) => ReactNode;
}
interface ModalApi {
  open: (o: ModalOpts) => () => void;
  confirm: (title: string, body: ReactNode, okLabel: string, onOk: () => void | Promise<void>, danger?: boolean) => void;
}
const ModalCtx = createContext<ModalApi | null>(null);
export const useModal = () => useContext(ModalCtx)!;

export const ModalBody = ({ children }: { children: ReactNode }) => <div className="md-b">{children}</div>;
export const ModalFoot = ({ children }: { children: ReactNode }) => <div className="md-f">{children}</div>;

function ModalFrame({ o, onClose, top }: { o: ModalOpts; onClose: () => void; top: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const hid = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('.md-b input:not([disabled]),.md-b select,.md-b textarea,.md-f button,.md-h button');
    first?.focus();
    return () => prev?.focus?.();
  }, []);
  useEffect(() => {
    if (!top) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,a[href]')];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [top, onClose]);
  return (
    <div className={`ov ${o.drawer ? 'drawer' : ''}`} onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`md ${o.size ?? ''}`} role="dialog" aria-modal="true" aria-labelledby={hid}>
        <div className="md-h">
          <div className="grow"><h2 id={hid}>{o.title}</h2>{o.sub && <div className="small muted">{o.sub}</div>}</div>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
        </div>
        {o.render(onClose)}
      </div>
    </div>
  );
}

function ConfirmContent({ body, okLabel, danger, onOk, close }: { body: ReactNode; okLabel: string; danger?: boolean; onOk: () => void | Promise<void>; close: () => void }) {
  return (
    <>
      <ModalBody><div className="muted">{body}</div></ModalBody>
      <ModalFoot>
        <button className="btn sec" onClick={close}>Cancel</button>
        <button className={`btn ${danger ? 'dng' : 'pri'}`} onClick={() => { close(); void onOk(); }}>{okLabel}</button>
      </ModalFoot>
    </>
  );
}

export function ModalProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<{ id: number; o: ModalOpts }[]>([]);
  const seq = useRef(0);
  const api = useMemo<ModalApi>(() => {
    const open = (o: ModalOpts) => {
      const id = ++seq.current;
      setStack(s => [...s, { id, o }]);
      return () => setStack(s => s.filter(m => m.id !== id));
    };
    return {
      open,
      confirm: (title, body, okLabel, onOk, danger) =>
        open({ title, render: close => <ConfirmContent body={body} okLabel={okLabel} danger={danger} onOk={onOk} close={close} /> }),
    };
  }, []);
  useEffect(() => { document.body.style.overflow = stack.length ? 'hidden' : ''; }, [stack.length]);
  return (
    <ModalCtx.Provider value={api}>
      {children}
      {createPortal(
        <>{stack.map((m, i) => <ModalFrame key={m.id} o={m.o} top={i === stack.length - 1} onClose={() => setStack(s => s.filter(x => x.id !== m.id))} />)}</>,
        document.body,
      )}
    </ModalCtx.Provider>
  );
}

/** Prototype `csvModal(title, csv, count)`: preview and download an export. */
export function useCsvExport() {
  const modal = useModal();
  const toast = useToast();
  /** `filename` (without .csv) is optional; by default it is derived from the title. */
  return (title: string, csv: string, n: number, filename?: string) =>
    modal.open({
      title, sub: `${n} record${n === 1 ? '' : 's'}`,
      render: close => (
        <>
          <ModalBody>
            {n ? (
              <>
                <p className="muted" style={{ marginTop: 0 }}>The file contains every record in the current list. Preview of the first rows:</p>
                <pre className="small" style={{ background: 'var(--surface-3)', borderRadius: 12, padding: 12, overflow: 'auto', maxHeight: 220, margin: 0 }}>{csv.split('\n').slice(0, 6).join('\n')}</pre>
              </>
            ) : <p className="muted">There are no records to export. No file will be created.</p>}
          </ModalBody>
          <ModalFoot>
            <button className="btn sec" onClick={close}>Cancel</button>
            <button className="btn pri" disabled={!n} onClick={() => {
              downloadText((filename ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-')) + '.csv', csv);
              close(); toast('ok', 'Export ready', `${n} records downloaded as CSV.`);
            }}><Icon name="download" /> Download CSV</button>
          </ModalFoot>
        </>
      ),
    });
}

/** Prototype `ACT.dl`: document downloads are not wired to a backend yet. */
export function useDownload() {
  const toast = useToast();
  return (label: string) => toast('info', 'Download started', label);
}
