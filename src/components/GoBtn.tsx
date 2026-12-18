import type { CSSProperties, ReactNode } from 'react';
import { useSession } from '../auth/session';

/** dash.js `goBtn(route, text, cls)`: a navigation button rendered only when the role can open the menu. */
export function GoBtn({ r, children, cls = 'btn sec sm', style }: { r: string; children: ReactNode; cls?: string; style?: CSSProperties }) {
  const { allowed, go } = useSession();
  return allowed(r) ? <button className={cls} style={style} onClick={() => go(r)}>{children}</button> : null;
}
