/* Signed-in session, theme, sidebar state and permission checks (prototype `S`, `allowed`, `can`). */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROLES, USERS } from '../data/mock';
import type { Right, RoleId, User } from '../data/types';
import { PERMS } from '../services/admin';
import { useData } from '../services/store';
import { clearPersisted } from '../lib/persist';
import { useModal } from '../components/ui/overlays';
import { config } from '../config/env';
import { clearAuth, isTokenExpired, loadAuth, saveAuth, tokenExpiry, type AgentPolicy, type AuthSession, type ProfileUpdates } from '../services/auth';
import { setAuthHooks } from '../services/http';
import { clearAgentPolicyCache } from '../services/agentPolicies';
import { clearPolicyLimits } from '../services/policyLimits';
import { clearFamilyEcards } from '../services/familyEcard';
import { clearClaimDetails } from '../services/claimsApi';
import { clearClaimSections } from '../services/claimSectionsApi';
import { clearAgentMis } from '../services/agentMisApi';
import { clearHospitalMasters } from '../services/hospitalsApi';
import { clearEcardPdfs } from '../services/ecardDownload';

/** True when sign-in goes through the backend login API (VITE_DATA_SOURCE=api). Mock mode keeps the demo roles. */
export const apiAuth = config.dataSource === 'api';

interface SessionCtx {
  role: RoleId | null;
  user: User | null;
  theme: 'light' | 'dark';
  collapsed: boolean;
  /** Prototype (mock mode) sign-in by role. */
  login: (role: RoleId) => void;
  /** Sign-in with a successful login API session. */
  signIn: (s: AuthSession) => void;
  /** Policy master data from the login response (empty in mock mode). Reuse it instead of re-fetching. */
  policies: AgentPolicy[];
  /** Account details from the login response (null in mock mode). Never contains the token. */
  account: AuthSession['user'] | null;
  /** Records profile values the backend confirmed as updated, so the session reflects them (API mode). */
  recordProfileUpdate: (patch: ProfileUpdates) => void;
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
  const loc = useLocation();
  const modal = useModal();
  // API mode: the session is the stored login response (restored only while its token is unexpired).
  const [auth, setAuth] = useState<AuthSession | null>(() => (apiAuth ? loadAuth() : null));
  const [role, setRole] = useState<RoleId | null>(() => {
    if (apiAuth) return loadAuth()?.role ?? null;
    const r = sessionStorage.getItem(KEY) as RoleId | null;
    return r && ROLES.some(x => x.id === r) ? r : null;
  });
  const authRef = useRef(auth); authRef.current = auth;
  const locRef = useRef(loc.pathname); locRef.current = loc.pathname;
  const expiring = useRef(false);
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
  const signIn = useCallback((s: AuthSession) => {
    clearPersisted(); clearAgentPolicyCache(); clearPolicyLimits(); clearFamilyEcards(); clearClaimDetails(); clearClaimSections(); clearAgentMis(); clearHospitalMasters(); clearEcardPdfs(); saveAuth(s); expiring.current = false;
    sessionStorage.setItem(KEY, s.role); setAuth(s); setRole(s.role); nav('/dashboard');
  }, [nav]);
  /** Clears every trace of the signed-in session: token, account, policy master data, cached API data and screen state. */
  const recordProfileUpdate = useCallback((patch: ProfileUpdates) => {
    setAuth(a => {
      if (!a) return a;
      const next = { ...a, user: { ...a.user, profileUpdates: { ...a.user.profileUpdates, ...patch } } };
      saveAuth(next);
      return next;
    });
  }, []);
  const endSession = useCallback(() => { clearPersisted(); clearAgentPolicyCache(); clearPolicyLimits(); clearFamilyEcards(); clearClaimDetails(); clearClaimSections(); clearAgentMis(); clearHospitalMasters(); clearEcardPdfs(); clearAuth(); sessionStorage.removeItem(KEY); setAuth(null); setRole(null); }, []);
  const logout = useCallback(() => guard(() => { endSession(); nav('/login'); }), [guard, nav, endSession]);

  /** One path for an expired or rejected token: clear the session once and return to sign-in. */
  const handleExpiry = () => {
    if (expiring.current || !authRef.current) return; // already handled, or nothing to end: no loops
    expiring.current = true;
    dirty.current = false;
    endSession();
    if (locRef.current !== '/login') nav('/login', { replace: true, state: { expired: true } });
  };

  // Central API auth: header for authenticated calls, and one session-expiry path for HTTP 401.
  // Registered during render (not in an effect) so it is in place before any screen's first request:
  // child effects run before this provider's effects.
  {
    setAuthHooks({
      authHeader: () => {
        const a = authRef.current?.auth;
        if (!a || isTokenExpired(a.accessToken)) return null;
        return `${a.tokenType} ${a.accessToken}`;
      },
      onUnauthorized: () => handleExpiry(),
    });
  }
  const go = useCallback((path: string) => guard(() => { nav(path.startsWith('/') ? path : '/' + path); window.scrollTo(0, 0); }), [guard, nav]);

  // End the session when the token's own expiry time passes, even if no request is made meanwhile.
  useEffect(() => {
    const exp = auth ? tokenExpiry(auth.auth.accessToken) : null;
    if (exp === null) return;
    const t = setTimeout(() => handleExpiry(), Math.max(0, Math.min(exp - Date.now(), 2 ** 31 - 1)));
    return () => clearTimeout(t);
  }, [auth]);

  const value = useMemo<SessionCtx>(() => ({
    role, theme, collapsed, login, signIn, logout, dirty, go,
    user: !role ? null : auth ? { name: auth.user.name || auth.user.username || 'Agent', org: auth.user.uwName ?? '', code: '', id: auth.user.username ?? undefined } : USERS[role],
    policies: auth?.policies ?? [], account: auth?.user ?? null, recordProfileUpdate,
    toggleTheme: () => setTheme(t => (t === 'dark' ? 'light' : 'dark')),
    toggleCollapsed: () => setCollapsed(c => !c),
    allowed: id => !!role && !!PERMS[role]?.[id]?.includes('access'),
    can: (id, r) => !!role && !!PERMS[role]?.[id]?.includes(r),
  // PERMS is a live binding that changes when an admin saves; useData() re-renders this provider.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [role, auth, theme, collapsed, login, signIn, logout, go, recordProfileUpdate, PERMS]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Policy master data from the login response. Use for policy dropdowns once their screen's API is integrated. */
export const usePolicyMaster = () => useSession().policies;

/** Session with a signed-in user; only used inside the authenticated shell. */
export const useAuthed = () => {
  const s = useSession();
  return s as SessionCtx & { role: RoleId; user: User };
};
