import { useEffect } from 'react';
import { DESIGNS } from './content';
import './mockups.css';

/** Sets the browser tab title for a mockup page. */
export function useMockTitle(n: number) {
  useEffect(() => {
    const prev = document.title;
    document.title = `Login design ${n}: ${DESIGNS[n - 1].name} · Good Health portal`;
    return () => { document.title = prev; };
  }, [n]);
}
