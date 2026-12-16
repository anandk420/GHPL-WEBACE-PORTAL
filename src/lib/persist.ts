/* Screen state that survives navigation (prototype keeps EC, CQ, MIS, NH, PM ... in module globals). Cleared on sign-out. */
import { useCallback, useState } from 'react';

const mem = new Map<string, unknown>();
export const clearPersisted = () => { mem.clear(); intents.clear(); };
/** Seed a screen's persisted state before navigating to it (e.g. a dashboard drill-down applying a filter). */
export const setPersisted = <T,>(key: string, value: T) => { mem.set(key, value); };

/* One-shot navigation intents (e.g. "focus the search field"), held in memory only: never in the URL or browser storage. */
const intents = new Map<string, string>();
export const setIntent = (menuId: string, intent: string) => { intents.set(menuId, intent); };
export const takeIntent = (menuId: string) => { const v = intents.get(menuId); intents.delete(menuId); return v; };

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
