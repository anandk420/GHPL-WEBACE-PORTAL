/* Signed-in session, theme, sidebar state and permission checks (prototype `S`, `allowed`, `can`). */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROLES, USERS } from '../data/mock';
import type { Right, RoleId, User } from '../data/types';
import { PERMS } from '../services/admin';
import { useData } from '../services/store';
import { clearPersisted } from '../lib/persist';
import { useModal } from '../components/ui/overlays';

interface SessionCtx {
  role: RoleId | null;
  user: User | null;
  theme: 'light' | 'dark';
  collapsed: boolean;
  login: (role: RoleId) => void;
  logout: () => void;
  toggleTheme: () => void;
  toggleCollapsed: () => void;
  allowed: (menuId: string) => boolean;
  can: (menuId: string, right: Right) => boolean;
  /** Set by screens with unsaved edits (prototype `S.dirty`); navigation asks before discarding. */
  dirty: React.MutableRefObject<boolean>;
  /** Navigate to a menu route, confirming first if there are unsaved changes (prototype `go`). */
  go: (path: string) => void;
}
const Ctx = createContext<SessionCtx | null>(null);
export const useSession = () => useContext(Ctx)!;

const KEY = 'gh-session';
const read = <T,>(k: string, d: T): T => { try { const x = localStorage.getItem(k); return x ? (JSON.parse(x) as T) : d; } catch { return d; } };

export function SessionProvider({ children }: { children: ReactNode }) {
  useData();
  const nav = useNavigate();
  const modal = useModal();
  const [role, setRole] = useState<RoleId | null>(() => {
    const r = sessionStorage.getItem(KEY) as RoleId | null;
    return r && ROLES.some(x => x.id === r) ? r : null;
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => read('gh-theme', 'light'));
  const [collapsed, setCollapsed] = useState<boolean>(() => read('gh-collapsed', false));
  const dirty = useRef(false);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('gh-theme', JSON.stringify(theme)); }, [theme]);
  useEffect(() => { document.body.classList.toggle('collapsed', collapsed); localStorage.setItem('gh-collapsed', JSON.stringify(collapsed)); }, [collapsed]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  const guard = useCallback((then: () => void) => {
    if (!dirty.current) return then();
    modal.confirm('Discard unsaved changes?', 'You have changes that are not saved. Leaving this page will discard them.', 'Discard and leave', () => { dirty.current = false; then(); }, true);
  }, [modal]);

  const login = useCallback((r: RoleId) => { clearPersisted(); sessionStorage.setItem(KEY, r); setRole(r); nav('/dashboard'); }, [nav]);
  const logout = useCallback(() => guard(() => { clearPersisted(); sessionStorage.removeItem(KEY); setRole(null); nav('/login'); }), [guard, nav]);
  const go = useCallback((path: string) => guard(() => { nav(path.startsWith('/') ? path : '/' + path); window.scrollTo(0, 0); }), [guard, nav]);

  const value = useMemo<SessionCtx>(() => ({
    role, user: role ? USERS[role] : null, theme, collapsed, login, logout, dirty, go,
    toggleTheme: () => setTheme(t => (t === 'dark' ? 'light' : 'dark')),
    toggleCollapsed: () => setCollapsed(c => !c),
    allowed: id => !!role && !!PERMS[role]?.[id]?.includes('access'),
    can: (id, r) => !!role && !!PERMS[role]?.[id]?.includes(r),
  // PERMS is a live binding that changes when an admin saves; useData() re-renders this provider.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [role, theme, collapsed, login, logout, go, PERMS]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Session with a signed-in user; only used inside the authenticated shell. */
export const useAuthed = () => {
  const s = useSession();
  return s as SessionCtx & { role: RoleId; user: User };
};
