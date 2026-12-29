import type { Href } from 'expo-router';

export type GymPreviewRoute =
  | { name: 'dashboard' }
  | { name: 'finance' }
  | { name: 'shop' }
  | { name: 'shop-sales' }
  | { name: 'bookings' }
  | { name: 'schedule' }
  | { name: 'tasks' }
  | { name: 'members'; tab?: string }
  | { name: 'member'; id: string }
  | { name: 'chat'; memberId?: string }
  | { name: 'chat-thread'; memberId: string }
  | { name: 'classes' }
  | { name: 'library' }
  | { name: 'training' }
  | { name: 'training-calendar' }
  | { name: 'tv' }
  | { name: 'tv-workout'; workoutId: string; programName?: string; dateKey?: string }
  | { name: 'settings' }
  | { name: 'programs' };

export type GymPreviewNavAction =
  | { kind: 'route'; route: GymPreviewRoute; root?: boolean }
  | { kind: 'reset' };

function normalizeParams(
  params?: Record<string, string | number | (string | number)[] | null | undefined>,
): Record<string, string> {
  if (!params) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    out[key] = Array.isArray(value) ? String(value[0] ?? '') : String(value);
  }
  return out;
}

function matchPath(pathname: string, params: Record<string, string> = {}): GymPreviewNavAction | null {
  if (pathname === '/gym' || pathname === '/gym/') {
    return { kind: 'route', route: { name: 'dashboard' }, root: true };
  }
  if (pathname === '/gym/finance') return { kind: 'route', route: { name: 'finance' }, root: true };
  if (pathname === '/gym/shop') return { kind: 'route', route: { name: 'shop' }, root: true };
  if (pathname === '/gym/shop/sales') return { kind: 'route', route: { name: 'shop-sales' } };
  if (pathname === '/gym/bookings') return { kind: 'route', route: { name: 'bookings' }, root: true };
  if (pathname === '/gym/schedule') return { kind: 'route', route: { name: 'schedule' }, root: true };
  if (pathname === '/gym/tasks') return { kind: 'route', route: { name: 'tasks' }, root: true };
  if (pathname === '/gym/members') {
    return { kind: 'route', route: { name: 'members', tab: params.tab }, root: true };
  }
  if (pathname === '/gym/members/[id]' && params.id) {
    return { kind: 'route', route: { name: 'member', id: params.id } };
  }
  const memberPath = pathname.match(/^\/gym\/members\/([^/]+)$/);
  if (memberPath) return { kind: 'route', route: { name: 'member', id: memberPath[1] } };
  if (pathname === '/gym/chat') {
    return { kind: 'route', route: { name: 'chat', memberId: params.memberId }, root: true };
  }
  if (pathname === '/gym/chat/[memberId]' && params.memberId) {
    return { kind: 'route', route: { name: 'chat-thread', memberId: params.memberId } };
  }
  const chatPath = pathname.match(/^\/gym\/chat\/([^/]+)$/);
  if (chatPath) return { kind: 'route', route: { name: 'chat-thread', memberId: chatPath[1] } };
  if (pathname === '/gym/classes') return { kind: 'route', route: { name: 'classes' }, root: true };
  if (pathname === '/gym/library') return { kind: 'route', route: { name: 'library' }, root: true };
  if (pathname === '/gym/training') return { kind: 'route', route: { name: 'training' }, root: true };
  if (pathname === '/gym/training-calendar') {
    return { kind: 'route', route: { name: 'training-calendar' }, root: true };
  }
  if (pathname === '/gym/tv') return { kind: 'route', route: { name: 'tv' }, root: true };
  if (pathname === '/gym/tv/[workoutId]' && params.workoutId) {
    return {
      kind: 'route',
      route: {
        name: 'tv-workout',
        workoutId: params.workoutId,
        programName: params.programName,
        dateKey: params.dateKey,
      },
    };
  }
  if (pathname === '/gym/settings') return { kind: 'route', route: { name: 'settings' }, root: true };
  if (pathname === '/tabs/programs' || pathname.startsWith('/plan/') || pathname.startsWith('/program/')) {
    return { kind: 'route', route: { name: 'programs' }, root: true };
  }
  return null;
}

export function hrefToGymPreviewNavAction(href: Href): GymPreviewNavAction | null {
  if (typeof href === 'string') {
    const [path, query = ''] = href.split('?');
    return matchPath(path, Object.fromEntries(new URLSearchParams(query)));
  }

  if (typeof href === 'object' && href && 'pathname' in href && href.pathname) {
    return matchPath(String(href.pathname), normalizeParams(href.params as Record<string, string>));
  }

  return null;
}

export function gymPreviewPathname(route: GymPreviewRoute): string {
  switch (route.name) {
    case 'dashboard':
      return '/gym';
    case 'finance':
      return '/gym/finance';
    case 'shop':
      return '/gym/shop';
    case 'shop-sales':
      return '/gym/shop/sales';
    case 'bookings':
      return '/gym/bookings';
    case 'schedule':
      return '/gym/schedule';
    case 'tasks':
      return '/gym/tasks';
    case 'members':
      return '/gym/members';
    case 'member':
      return `/gym/members/${route.id}`;
    case 'chat':
      return '/gym/chat';
    case 'chat-thread':
      return `/gym/chat/${route.memberId}`;
    case 'classes':
      return '/gym/classes';
    case 'library':
      return '/gym/library';
    case 'training':
      return '/gym/training';
    case 'training-calendar':
      return '/gym/training-calendar';
    case 'tv':
      return '/gym/tv';
    case 'tv-workout':
      return `/gym/tv/${route.workoutId}`;
    case 'settings':
      return '/gym/settings';
    case 'programs':
      return '/tabs/programs';
    default:
      return '/gym';
  }
}
