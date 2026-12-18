import { useEffect, useState } from 'react';
/** True while the media query matches. */
export function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q), h = () => setM(mq.matches);
    mq.addEventListener('change', h); h();
    return () => mq.removeEventListener('change', h);
  }, [q]);
  return m;
}
/** Shell switches to single column + bottom nav at or below 820px (styles.css). */
export const useMobile = () => useMedia('(max-width:820px)');
