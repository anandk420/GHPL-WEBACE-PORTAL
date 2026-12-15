/* Screen state that survives navigation (prototype keeps EC, CQ, MIS, NH, PM ... in module globals). Cleared on sign-out. */
import { useCallback, useState } from 'react';

const mem = new Map<string, unknown>();
export const clearPersisted = () => mem.clear();

export function usePersisted<T>(key: string, init: T | (() => T)): [T, (u: T | ((p: T) => T)) => void] {
  const [s, setS] = useState<T>(() => (mem.has(key) ? (mem.get(key) as T) : typeof init === 'function' ? (init as () => T)() : init));
  const set = useCallback((u: T | ((p: T) => T)) => {
    setS(prev => {
      const next = typeof u === 'function' ? (u as (p: T) => T)(prev) : u;
      mem.set(key, next);
      return next;
    });
  }, [key]);
  return [s, set];
}
