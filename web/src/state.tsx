import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

// ------------------------------------------------------------ session (who is signed in)
export interface Me {
  user: { id: string; name: string; email: string; userType: string; roles: { id: string; name: string; isSuper: boolean }[];
          isSuper: boolean; modules: Record<string, 'none' | 'read' | 'full'>; actions: string[] };
  office: { id: string; code: string; name: string; donor_name: string; programme_line: string; tagline: string;
            main_colour: string; accent_colour: string; donor_logo: string | null } | null;
  season: { id: string; name: string } | null;
}

interface Session { me: Me; reload: () => Promise<void>; can: (module: string, level?: 'read' | 'full') => boolean; canAction: (a: string) => boolean; }
export const SessionContext = createContext<Session | null>(null);
export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('No session');
  return s;
}

export function applyBranding(o: { main_colour?: string; accent_colour?: string } | null | undefined) {
  const root = document.documentElement;
  if (o?.main_colour) root.style.setProperty('--main', o.main_colour);
  if (o?.accent_colour) root.style.setProperty('--accent', o.accent_colour);
}

// ------------------------------------------------------------ router (history API)
interface Router { path: string; navigate: (to: string) => void; }
const RouterContext = createContext<Router>({ path: '/', navigate: () => {} });
export const useRouter = () => useContext(RouterContext);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => setPath(window.location.pathname);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const navigate = useCallback((to: string) => {
    if (to !== window.location.pathname) window.history.pushState({}, '', to);
    setPath(to);
    window.scrollTo(0, 0);
  }, []);
  return <RouterContext.Provider value={{ path, navigate }}>{children}</RouterContext.Provider>;
}

export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const { navigate } = useRouter();
  return (
    <a href={to} className={className} onClick={e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate(to); }}>
      {children}
    </a>
  );
}

// ------------------------------------------------------------ toasts
type Toast = { id: number; text: string; kind: 'info' | 'success' | 'error' };
const ToastContext = createContext<(text: string, kind?: Toast['kind']) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, text, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status">{toasts.map(t => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}</div>
    </ToastContext.Provider>
  );
}

// ------------------------------------------------------------ theme
export function useTheme(): [boolean, () => void] {
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('mis-theme') === 'dark'; } catch { return false; } });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('mis-theme', dark ? 'dark' : 'light'); } catch { /* storage unavailable */ }
  }, [dark]);
  return [dark, () => setDark(d => !d)];
}
