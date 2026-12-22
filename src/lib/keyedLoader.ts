/*
 * Per-key cached loader for on-demand API sections (e.g. one claim's documents): results are cached per
 * key for the signed-in session, concurrent loads of a key share one request, `force` refetches, and
 * clear() drops everything (in-flight requests then cannot repopulate the cache).
 */
import { useState } from 'react';
import { useAsync } from './useAsync';

export interface KeyedLoader<K, T> {
  load: (key: K, opts?: { force?: boolean }) => Promise<T>;
  cached: (key: K) => T | undefined;
  clear: () => void;
}

export function createKeyedLoader<K, T>(fetcher: (key: K) => Promise<T>): KeyedLoader<K, T> {
  const cache = new Map<K, T>();
  const inflight = new Map<K, Promise<T>>();
  let gen = 0;
  return {
    load(key, opts = {}) {
      if (!opts.force && cache.has(key)) return Promise.resolve(cache.get(key) as T);
      const running = inflight.get(key);
      if (running) return running;
      const g = gen;
      const p = fetcher(key)
        .then(r => { if (g === gen) cache.set(key, r); return r; })
        .finally(() => { if (g === gen) inflight.delete(key); });
      inflight.set(key, p);
      return p;
    },
    cached: key => cache.get(key),
    clear() { gen++; cache.clear(); inflight.clear(); },
  };
}

/**
 * Loads `key` with a loader (skipped while key is null). Returns the async state plus the cached value,
 * `retry` (forces a refetch) and the error message, so a section can render independently.
 */
export function useKeyedLoad<K, T>(loader: KeyedLoader<K, T>, key: K | null, errorText: (e: unknown) => string) {
  const [force, setForce] = useState(0);
  const [err, setErr] = useState('');
  const st = useAsync(() => (key === null ? new Promise<T>(() => {}) : loader.load(key, { force: force > 0 }).then(
    r => { setErr(''); return r; },
    (e: unknown) => { setErr(errorText(e)); throw e; },
  )), [key, force]);
  const data = st.status === 'ok' ? st.data : key === null ? undefined : loader.cached(key);
  return { status: st.status, data, err, retry: () => setForce(f => f + 1) };
}
