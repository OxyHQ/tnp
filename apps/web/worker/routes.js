// The paths `src/App.tsx` declares. Pages serves the files the build wrote;
// everything else is a 404 unless it is one of these, which get the app shell.
// `scripts/web-worker.test.ts` fails when this list and the router drift apart.

/** Public screens: the shell, indexable (each sets its own head once mounted). */
export const PUBLIC_ROUTES = [
  '/',
  '/explore',
  '/register',
  '/domains',
  '/d/:domain',
  '/network',
  '/propose',
  '/install',
  '/services',
];

/** Signed-in screens and parking pages: the shell, never indexed. */
export const NOINDEX_ROUTES = [
  '/dashboard',
  '/dashboard/dns-rules',
  '/dashboard/vpn',
  '/service-nodes',
  '/services/domains/:id',
  '/park/:domain',
];

function matches(pattern, pathname) {
  const expected = pattern.split('/');
  const actual = pathname.split('/');
  return (
    expected.length === actual.length &&
    expected.every((part, i) => (part.startsWith(':') ? actual[i] !== '' : part === actual[i]))
  );
}

/** `{ noindex }` for an app route, `null` for anything the router does not have. */
export function matchRoute(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  if (NOINDEX_ROUTES.some((route) => matches(route, path))) return { noindex: true };
  if (PUBLIC_ROUTES.some((route) => matches(route, path))) return { noindex: false };
  return null;
}
