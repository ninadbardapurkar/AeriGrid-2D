import { useCallback, useEffect, useState } from 'react';

export type AppRoute = '/' | '/studio' | '/login';

export function normalizeRoute(pathname: string): AppRoute {
  const trimmed = pathname.trim();
  if (trimmed === '/studio' || trimmed.startsWith('/studio/')) {
    return '/studio';
  }
  if (trimmed === '/login' || trimmed.startsWith('/login/')) {
    return '/login';
  }
  return '/';
}

export function useRoute(): {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
} {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? normalizeRoute(window.location.pathname)
      : '/'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const normalized = normalizeRoute(next);
    if (typeof window !== 'undefined') {
      const current = normalizeRoute(window.location.pathname);
      if (current !== normalized) {
        window.history.pushState({}, '', normalized);
      }
      window.scrollTo(0, 0);
    }
    setRoute(normalized);
  }, []);

  return { route, navigate };
}
