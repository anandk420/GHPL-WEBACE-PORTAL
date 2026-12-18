/* Loading / error / retry state for a service call (prototype: skel() then sim() then draw or errBox()). */
import { useCallback, useEffect, useRef, useState } from 'react';

export type Async<T> = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: T };

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): Async<T> & { reload: () => void } {
  const [st, setSt] = useState<Async<T>>({ status: 'loading' });
  const tok = useRef(0);
  const run = useCallback(() => {
    const t = ++tok.current;
    setSt({ status: 'loading' });
    fn().then(data => t === tok.current && setSt({ status: 'ok', data }), () => t === tok.current && setSt({ status: 'error' }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); return () => { tok.current++; }; }, [run]);
  return { ...st, reload: run };
}

/** Busy flag for buttons that start a call (prototype `.busy` class). */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>) => {
    setBusy(true);
    try { return await fn(); } finally { setBusy(false); }
  }, []);
  return [busy, run] as const;
}
