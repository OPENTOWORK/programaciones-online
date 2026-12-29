import type { Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  gymPreviewPathname,
  hrefToGymPreviewNavAction,
  type GymPreviewRoute,
} from '@/lib/gymMobilePreviewRoutes';

type GymMobilePreviewContextValue = {
  enabled: boolean;
  route: GymPreviewRoute;
  pathname: string;
  pushHref: (href: Href) => boolean;
  replaceHref: (href: Href) => boolean;
  pop: () => boolean;
  canGoBack: () => boolean;
};

const GymMobilePreviewContext = createContext<GymMobilePreviewContextValue>({
  enabled: false,
  route: { name: 'dashboard' },
  pathname: '/gym',
  pushHref: () => false,
  replaceHref: () => false,
  pop: () => false,
  canGoBack: () => false,
});

export function GymMobilePreviewProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<GymPreviewRoute[]>([{ name: 'dashboard' }]);
  const route = stack[stack.length - 1] ?? { name: 'dashboard' };

  const apply = useCallback((href: Href, mode: 'push' | 'replace') => {
    const action = hrefToGymPreviewNavAction(href);
    if (!action) return false;
    if (action.kind === 'reset') {
      setStack([{ name: 'dashboard' }]);
      return true;
    }

    setStack((current) => {
      if (action.root) return [action.route];
      if (mode === 'replace' && current.length > 0) {
        return [...current.slice(0, -1), action.route];
      }
      return [...current, action.route];
    });
    return true;
  }, []);

  const pushHref = useCallback((href: Href) => apply(href, 'push'), [apply]);
  const replaceHref = useCallback((href: Href) => apply(href, 'replace'), [apply]);

  const pop = useCallback(() => {
    let didPop = false;
    setStack((current) => {
      if (current.length <= 1) return current;
      didPop = true;
      return current.slice(0, -1);
    });
    return didPop;
  }, []);

  const canGoBack = useCallback(() => stack.length > 1, [stack.length]);

  const value = useMemo(
    () => ({
      enabled: true,
      route,
      pathname: gymPreviewPathname(route),
      pushHref,
      replaceHref,
      pop,
      canGoBack,
    }),
    [canGoBack, pop, pushHref, replaceHref, route],
  );

  return <GymMobilePreviewContext.Provider value={value}>{children}</GymMobilePreviewContext.Provider>;
}

export function useGymMobilePreviewMode() {
  return useContext(GymMobilePreviewContext);
}
