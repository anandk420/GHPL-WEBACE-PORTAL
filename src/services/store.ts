/* Change notification for the in-memory mock data. Screens re-render when a service mutates data. */
import { useSyncExternalStore } from 'react';

let version = 0;
const subs = new Set<() => void>();
export const notify = () => { version++; subs.forEach(f => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Re-render the calling component whenever mock data changes. */
export const useData = () => useSyncExternalStore(subscribe, () => version);
