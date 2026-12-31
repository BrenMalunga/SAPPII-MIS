import { useState, type ReactNode } from 'react';
import { MdApartment, MdDarkMode, MdExpandMore, MdLightMode, MdLogout } from 'react-icons/md';
import { api, initials } from '../api';
import { ALL_ITEMS, NAV } from '../nav';
import { Link, useRouter, useSession, useTheme } from '../state';

export function BrandMark({ donorName, donorLogo }: { donorName?: string; donorLogo?: string | null }) {
  return (
    <div className="brand">
      <img className="sapp" src="/logo-sapp.svg" alt="SAPP II" />
      <div className="lines">
        <div className="l1">SAPP II · {donorName || 'IFAD'}</div>
        <div className="l2">e-Voucher System</div>
      </div>
      {donorLogo ? <img className="donor" src={donorLogo} alt={donorName} /> : <span className="donor-text">{donorName || 'IFAD'}</span>}
    </div>
  );
}

function TopBar() {
  const { me } = useSession();
  const [dark, toggle] = useTheme();
  const [open, setOpen] = useState(false);
  const roleName = me.user.roles[0]?.name ?? '';
  const signOut = async () => {
    await api.post('/api/auth/logout').catch(() => {});
    window.location.href = '/';
  };
  return (
    <header className="topbar">
      <BrandMark donorName={me.office?.donor_name} donorLogo={me.office?.donor_logo} />
      <div className="spacer" />
      {me.season && <span className="chip-season">{me.season.name} Season</span>}
      <span className="chip-office"><MdApartment /> {me.office?.code ?? ''}</span>
      <button className="icon-btn" title={dark ? 'Light theme' : 'Dark theme'} onClick={toggle}>{dark ? <MdDarkMode /> : <MdLightMode />}</button>
      <div className="user-menu" onClick={() => setOpen(o => !o)} tabIndex={0} onBlur={() => setTimeout(() => setOpen(false), 150)}>
        <div className="avatar">{initials(me.user.name)}</div>
        <div className="who"><b>{me.user.name}</b><span>{roleName}</span></div>
        {open && (
          <div className="menu">
            <div className="small muted" style={{ padding: '6px 10px' }}>{me.user.email}</div>
            <button onClick={signOut}><MdLogout /> Sign out</button>
          </div>
        )}
      </div>
    </header>
  );
}

function Sidebar() {
  const { me, can } = useSession();
  const { path } = useRouter();
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  // The active item is the longest nav path that matches the current address.
  const activePath = ALL_ITEMS.map(i => i.path)
    .filter(p => p === '/' ? path === '/' : path === p || path.startsWith(p + '/'))
    .sort((a, b) => b.length - a.length)[0];
  return (
    <aside className="sidebar">
      <nav>
        {NAV.map(g => {
          const items = g.items.filter(i => can(i.module, 'read'));
          if (!items.length) return null;
          return (
            <div className="nav-group" key={g.title}>
              <div className={`nav-head ${closed[g.title] ? 'closed' : ''}`} onClick={() => setClosed(c => ({ ...c, [g.title]: !c[g.title] }))}>
                {g.title} <MdExpandMore size={16} />
              </div>
              {!closed[g.title] && items.map(i => {
                const Icon = i.icon;
                const active = i.path === activePath;
                return (
                  <Link key={i.path} to={i.path} className={`nav-item ${active ? 'active' : ''}`}>
                    <Icon /> {i.label}
                    {i.stage && <span className="soon" title={`Planned for stage ${i.stage}`}>S{i.stage}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="foot">{me.office?.programme_line || 'Ministry of Agriculture · SAPP II'}</div>
    </aside>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <TopBar />
      <Sidebar />
      <main className="main">{children}</main>
    </>
  );
}

export function PageHead({ title, sub, crumbs, children }: { title: string; sub?: ReactNode; crumbs?: string[]; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {crumbs && <div className="crumbs">{crumbs.slice(0, -1).join(' › ')} › <b>{crumbs[crumbs.length - 1]}</b></div>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div style={{ display: 'flex', gap: 8 }}>{children}</div>}
    </div>
  );
}
