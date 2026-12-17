/* Authenticated layout: sidebar, top bar, content, footer, mobile bottom nav and "More" sheet. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { M, MENUS, ROLES } from '../data/mock';
import { apiAuth, useAuthed } from '../auth/session';
import { Icon } from '../components/ui/Icon';
import { BrandLogo } from '../components/BrandLogo';
import { initials } from '../lib/format';
import { useMobile } from '../lib/useMedia';
import { Copyright } from '../components/Copyright';
import type { MenuItem, RoleId } from '../data/types';

/** Current menu from the URL; claim details live under Claims. */
function useCurrent() {
  const { pathname } = useLocation();
  const seg = pathname.split('/').filter(Boolean);
  const id = seg[0] ?? 'dashboard';
  return { id, menu: M[id] as MenuItem | undefined, title: seg[0] === 'claims' && seg[1] ? 'Claim details' : M[id]?.l ?? '' };
}

/** Popover that closes on outside click or Escape. */
function usePop() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const d = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', d); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', d); document.removeEventListener('keydown', k); };
  }, [open]);
  return { open, setOpen, ref };
}

/**
 * Menus left out of a role's navigation (sidebar and the mobile "More" sheet) while the role keeps access:
 * the page stays reachable from its links, e.g. the agent dashboard's "Contact support", and My profile from the
 * header's profile menu.
 */
const NAV_HIDDEN: Partial<Record<RoleId, string[]>> = { agent: ['support', 'profile'] };
const inNav = (role: RoleId, menuId: string) => !NAV_HIDDEN[role]?.includes(menuId);

function Sidebar() {
  const { allowed, go, role } = useAuthed();
  const { id } = useCurrent();
  const menus = MENUS.filter(m => allowed(m.id) && inNav(role, m.id));
  const groups = [...new Set(menus.map(m => m.g))];
  return (
    <aside className="sb" aria-label="Main navigation">
      <div className="sb-brand"><BrandLogo className="sb-logo" /></div>
      <nav className="sb-nav">
        {groups.map(g => (
          <div key={g}>
            <div className="sb-grp">{g}</div>
            {menus.filter(m => m.g === g).map(m => (
              <button key={m.id} className="nav" data-tip={m.l} aria-current={id === m.id ? 'page' : undefined} onClick={() => go(m.id)}>
                <Icon name={m.i} /><span className="t">{m.l}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  );
}

function ProfileMenu() {
  const { user, role, go, logout, allowed } = useAuthed();
  const p = usePop();
  const pick = (f: () => void) => () => { p.setOpen(false); f(); };
  return (
    <div style={{ position: 'relative' }} ref={p.ref}>
      <button className="pm-btn" aria-haspopup="menu" aria-expanded={p.open} onClick={() => p.setOpen(o => !o)}>
        <div className="avatar">{initials(user.name)}</div>
        <div className="pm-meta"><div className="pm-n">{user.name}</div><div className="pm-r">{ROLES.find(r => r.id === role)!.label}</div></div>
      </button>
      {p.open && (
        <div className="pop" role="menu">
          <div className="pop-h">{user.org}</div>
          {allowed('profile') && <button role="menuitem" className="pop-i" onClick={pick(() => go('profile'))}><Icon name="user" /> My profile</button>}
          <hr />
          <button role="menuitem" className="pop-i" onClick={pick(logout)}><Icon name="logout" /> Sign out</button>
        </div>
      )}
    </div>
  );
}

/** Prototype helper: view the portal as another role without signing out manually. */
function RolePreview() {
  const { role, login, dirty } = useAuthed();
  const p = usePop();
  const cur = ROLES.find(r => r.id === role)!;
  return (
    <div style={{ position: 'relative' }} ref={p.ref}>
      <button className="previewbtn" aria-haspopup="menu" aria-expanded={p.open} onClick={() => p.setOpen(o => !o)} aria-label={`Viewing as ${cur.label}. Switch role`}>
        <Icon name={cur.icon} /><span className="t">Viewing as {cur.label}</span><Icon name="chevd" />
      </button>
      {p.open && (
        <div className="pop" role="menu">
          <div className="pop-h">Preview as role</div>
          {ROLES.map(r => (
            <button key={r.id} role="menuitemradio" aria-checked={r.id === role} className="pop-i" onClick={() => { p.setOpen(false); if (r.id !== role) { dirty.current = false; login(r.id); } }}>
              <span className="kpi-i" style={{ width: 32, height: 32 }}><Icon name={r.icon} /></span>
              <div className="grow"><div style={{ fontWeight: 600, fontSize: 13 }}>{r.label}</div><div className="small muted">{r.desc}</div></div>
              {r.id === role && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Topbar() {
  const { toggleCollapsed, collapsed } = useAuthed();
  const { menu, title } = useCurrent();
  const mobile = useMobile();
  return (
    <header className="tb">
      {mobile ? (
        <><BrandLogo className="tb-logo" /><div className="mtitle grow">{title}</div></>
      ) : (
        <>
          <button className="icon-btn hide-m" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCollapsed}><Icon name="panel" size="l" /></button>
          <div className="crumb grow">{menu && <>{menu.g} <Icon name="chevr" /> </>}<b>{title}</b></div>
        </>
      )}
      {/* Role preview is a prototype tool: with the login API the role comes from the backend. */}
      {!apiAuth && <RolePreview />}
      <ProfileMenu />
    </header>
  );
}

const BN_SKIP = ['dashboard', 'profile', 'support'];
function BottomNav() {
  const { allowed, go, role } = useAuthed();
  const { id } = useCurrent();
  const [sheet, setSheet] = useState(false);
  const menus = MENUS.filter(m => allowed(m.id) && inNav(role, m.id));
  const main = [M.dashboard, ...menus.filter(m => !BN_SKIP.includes(m.id)).slice(0, 3)].filter(m => allowed(m.id));
  const short = (m: MenuItem) => (m.id === 'dashboard' ? 'Home' : m.l.replace('Network ', '').replace(' details', '').replace('Intimate a claim', 'New claim'));
  const nav = (r: string) => { setSheet(false); go(r); };
  useEffect(() => {
    if (!sheet) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false);
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [sheet]);
  return (
    <>
      <nav className="bn" aria-label="Main navigation">
        {main.map(m => <button key={m.id} aria-current={id === m.id ? 'page' : undefined} onClick={() => nav(m.id)}><Icon name={m.i} size="l" /><span>{short(m)}</span></button>)}
        <button aria-expanded={sheet} aria-current={!main.some(m => m.id === id) ? 'page' : undefined} onClick={() => setSheet(true)}><Icon name="grid" size="l" /><span>More</span></button>
      </nav>
      <div className={`sheet ${sheet ? 'open' : ''}`} onClick={e => e.target === e.currentTarget && setSheet(false)} aria-hidden={!sheet}>
        <div className="sheet-p" role="dialog" aria-label="All menus">
          <div className="grab" />
          <div className="sheet-g">
            {menus.map(m => <button key={m.id} aria-current={id === m.id ? 'page' : undefined} onClick={() => nav(m.id)}><Icon name={m.i} size="l" />{m.l}</button>)}
          </div>
        </div>
      </div>
    </>
  );
}

export function Shell({ children }: { children?: ReactNode }) {
  const mobile = useMobile();
  return (
    <>
      <Sidebar />
      <Topbar />
      <main className="main">
        <div className="content" id="content">{children ?? <Outlet />}</div>
        <footer className="ft"><span><Copyright /></span></footer>
      </main>
      {mobile && <BottomNav />}
    </>
  );
}
