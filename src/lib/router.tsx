import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type RouteMatch =
  | { page: 'landing' }
  | { page: 'login' }
  | { page: 'signup' }
  | { page: 'forgot-password' }
  | { page: 'dashboard' }
  | { page: 'planner'; tripId: number }
  | { page: 'manage'; tripId: number }
  | { page: 'summary'; tripId: number }
  | { page: 'live'; token: string }
  | { page: 'settings' };

export function parseRoute(pathname: string): RouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { page: 'landing' };
  if (clean === '/login') return { page: 'login' };
  if (clean === '/signup') return { page: 'signup' };
  if (clean === '/forgot-password') return { page: 'forgot-password' };
  if (clean === '/dashboard') return { page: 'dashboard' };
  if (clean === '/settings') return { page: 'settings' };

  const liveMatch = /^\/live\/([a-zA-Z0-9_-]+)$/.exec(clean);
  if (liveMatch) return { page: 'live', token: liveMatch[1] };

  const tripMatch = /^\/trips\/(\d+)\/(planner|manage|summary)$/.exec(clean);
  if (tripMatch) {
    const tripId = Number(tripMatch[1]);
    if (tripMatch[2] === 'planner') return { page: 'planner', tripId };
    if (tripMatch[2] === 'manage') return { page: 'manage', tripId };
    if (tripMatch[2] === 'summary') return { page: 'summary', tripId };
  }

  return { page: 'landing' };
}

interface RouterContextValue {
  path: string;
  route: RouteMatch;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState(() => window.location.pathname || '/');

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const next = to.startsWith('/') ? to : `/${to}`;
    if (options?.replace) {
      window.history.replaceState({}, '', next);
    } else {
      window.history.pushState({}, '', next);
    }
    setPath(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <RouterContext.Provider value={{ path, route: parseRoute(path), navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}

export function Link({
  to,
  className,
  children,
  onClick,
}: {
  to: string;
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  const { navigate } = useRouter();
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onClick?.();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
