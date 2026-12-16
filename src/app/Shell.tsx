/* Authenticated layout: sidebar, top bar, content, footer, mobile bottom nav and "More" sheet. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { M, MENUS, NOTIFS, ROLES } from '../data/mock';
import { apiAuth, useAuthed } from '../auth/session';
import { Icon, Logo } from '../components/ui/Icon';
import { initials } from '../lib/format';
import { useMobile } from '../lib/useMedia';
import type { MenuItem } from '../data/types';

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

function Sidebar() {
  const { allowed, go, user, role, logout } = useAuthed();
  const { id } = useCurrent();
  const menus = MENUS.filter(m => allowed(m.id));
  const groups = [...new Set(menus.map(m => m.g))];
  return (
    <aside className="sb" aria-label="Main navigation">
      <div className="sb-brand"><Logo /><div><div className="brand-t">Good Health</div><div className="brand-s">TPA customer portal</div></div></div>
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
      <div className="sb-foot">
        <div className="sb-user"><div className="avatar">{initials(user.name)}</div>
          <div className="grow"><div className="pm-n">{user.name}</div><div className="pm-r">{ROLES.find(r => r.id === role)!.label}</div></div></div>
        <button className="nav" data-tip="Sign out" onClick={logout}><Icon name="logout" /><span className="t">Sign out</span></button>
      </div>
    </aside>
  );
}

function Notifications() {
  const p = usePop();
  const [items, setItems] = useState(NOTIFS);
  const unread = items.filter(n => n.u).length;
  return (
    <div style={{ position: 'relative' }} ref={p.ref}>
      <button className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={p.open} onClick={() => p.setOpen(o => !o)}>
        <Icon name="bell" size="l" />{unread > 0 && <span className="dot" />}
      </button>
      {p.open && (
        <div className="pop" role="dialog" aria-label="Notifications">
          <div className="row" style={{ justifyContent: 'space-between' }}><div className="pop-h">Notifications</div>
            {unread > 0 && <button className="linkbtn" onClick={() => setItems(x => x.map(n => ({ ...n, u: 0 })))}>Mark all read</button>}</div>
          {items.map((n, i) => (
            <button key={i} className="pop-i" onClick={() => setItems(x => x.map((y, j) => (j === i ? { ...y, u: 0 } : y)))}>
              <span className="kpi-i" style={{ width: 32, height: 32 }}><Icon name={n.t.startsWith('Claim') || n.t.startsWith('Query') ? 'file' : n.t.startsWith('Policy') ? 'shield' : 'hospital'} /></span>
              <div className="grow"><div style={{ fontWeight: n.u ? 600 : 400, fontSize: 13 }}>{n.t}</div><div className="small muted">{n.s}</div></div>
              {n.u ? <span className="dot" style={{ position: 'static', border: 0 }} aria-label="Unread" /> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, role, go, logout, allowed, toggleTheme, theme } = useAuthed();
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
          {allowed('support') && <button role="menuitem" className="pop-i" onClick={pick(() => go('support'))}><Icon name="help" /> Help and support</button>}
          <button role="menuitem" className="pop-i" onClick={pick(toggleTheme)}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /> {theme === 'dark' ? 'Light theme' : 'Dark theme'}</button>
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
  const { toggleCollapsed, collapsed, toggleTheme, theme } = useAuthed();
  const { menu, title } = useCurrent();
  const mobile = useMobile();
  return (
    <header className="tb">
      {mobile ? (
        <><Logo /><div className="mtitle grow">{title}</div></>
      ) : (
        <>
          <button className="icon-btn hide-m" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCollapsed}><Icon name="panel" size="l" /></button>
          <div className="crumb grow">{menu && <>{menu.g} <Icon name="chevr" /> </>}<b>{title}</b></div>
        </>
      )}
      {/* Role preview is a prototype tool: with the login API the role comes from the backend. */}
      {!apiAuth && <RolePreview />}
      {!mobile && <button className="icon-btn" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size="l" /></button>}
      <Notifications />
      <ProfileMenu />
    </header>
  );
}

const BN_SKIP = ['dashboard', 'profile', 'support'];
function BottomNav() {
  const { allowed, go } = useAuthed();
  const { id } = useCurrent();
  const [sheet, setSheet] = useState(false);
  const menus = MENUS.filter(m => allowed(m.id));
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
        <footer className="ft"><span>© 2026 Good Health Insurance TPA Ltd.</span><span>Prototype. All data shown is fictional.</span></footer>
      </main>
      {mobile && <BottomNav />}
    </>
  );
}
