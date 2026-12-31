import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import { Layout } from './components/Layout';
import { ResourcePage } from './components/ResourcePage';
import { ALL_ITEMS } from './nav';
import { AuditLogPage } from './pages/AuditLog';
import { BrandingPage } from './pages/Branding';
import { DashboardPage } from './pages/Dashboard';
import { LoginPage } from './pages/Login';
import { NoAccessPage, NotFoundPage, PlaceholderPage } from './pages/Placeholder';
import {
  districtsCfg, epasCfg, gvhsCfg, packagesCfg, regionsCfg, sectionsCfg, seasonsCfg, tasCfg, villagesCfg,
} from './pages/resources';
import { RolesPage } from './pages/Roles';
import { UsersPage } from './pages/Users';
import { applyBranding, RouterProvider, SessionContext, ToastProvider, useRouter, type Me } from './state';
import './styles.css';

const PAGES: Record<string, () => ReactElement> = {
  '/': () => <DashboardPage />,
  '/seasons': () => <ResourcePage key="seasons" cfg={seasonsCfg} />,
  '/packages': () => <ResourcePage key="packages" cfg={packagesCfg} />,
  '/audit-log': () => <AuditLogPage />,
  '/locations/regions': () => <ResourcePage key="regions" cfg={regionsCfg} />,
  '/locations/districts': () => <ResourcePage key="districts" cfg={districtsCfg} />,
  '/locations/epas': () => <ResourcePage key="epas" cfg={epasCfg} />,
  '/locations/sections': () => <ResourcePage key="sections" cfg={sectionsCfg} />,
  '/locations/tas': () => <ResourcePage key="tas" cfg={tasCfg} />,
  '/locations/gvhs': () => <ResourcePage key="gvhs" cfg={gvhsCfg} />,
  '/locations/villages': () => <ResourcePage key="villages" cfg={villagesCfg} />,
  '/admin/users': () => <UsersPage />,
  '/admin/roles': () => <RolesPage />,
  '/admin/branding': () => <BrandingPage />,
};

function Routes({ me }: { me: Me }) {
  const { path } = useRouter();
  const item = ALL_ITEMS.find(i => i.path === path);
  if (!item) return <NotFoundPage />;
  const allowed = me.user.isSuper || (me.user.modules[item.module] ?? 'none') !== 'none';
  if (!allowed) return <NoAccessPage />;
  const page = PAGES[path];
  return page ? page() : <PlaceholderPage item={item} />;
}

function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const load = useCallback(async () => {
    try { const m = await api.get<Me>('/api/me'); applyBranding(m.office); setMe(m); }
    catch { setMe(null); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const out = () => setMe(null);
    window.addEventListener('mis:signed-out', out);
    return () => window.removeEventListener('mis:signed-out', out);
  }, []);

  const session = useMemo(() => me ? {
    me,
    reload: load,
    can: (module: string, level: 'read' | 'full' = 'read') => {
      if (me.user.isSuper) return true;
      const l = me.user.modules[module] ?? 'none';
      return level === 'read' ? l !== 'none' : l === 'full';
    },
    canAction: (a: string) => me.user.isSuper || (me.user.actions.includes(a) && (me.user.modules[a.split('.')[0]!] ?? 'none') !== 'none'),
  } : null, [me, load]);

  if (me === undefined) return <div className="empty">Loading…</div>;
  if (!me || !session) return <LoginPage onSignedIn={load} />;
  return (
    <SessionContext.Provider value={session}>
      <Layout><Routes me={me} /></Layout>
    </SessionContext.Provider>
  );
}

createRoot(document.getElementById('root')!).render(
  <ToastProvider><RouterProvider><App /></RouterProvider></ToastProvider>,
);
