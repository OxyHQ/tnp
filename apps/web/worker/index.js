import {
  INSTALLER_SECURITY_HEADERS,
  SITE_SECURITY_HEADERS,
  withHeaders,
} from './security-headers.js';
import { matchRoute } from './routes.js';

// Cloudflare Pages Worker (Advanced Mode: `_routes.json` sends it every request)
// 1. get.tnp.network: redirects to the installer the API serves. The API is the
//    only source of the installers (apps/api/src/installers/): they embed the
//    pinned release key and version from @tnp/shared-types, which a static copy
//    here would silently drift from (one did: it pinned v0.1.0 and verified
//    nothing). In production get.tnp.network is routed to the API directly;
//    this only matters if the host ever reaches Pages.
// 2. For tnp.network, serves static assets (the prerendered pages among them),
//    the app shell for the router's other paths, and a real 404 for the rest
// Every response carries the headers in `security-headers.js`; in Advanced
// Mode nothing else in Pages adds them.
const INSTALLER_ORIGIN = 'https://api.tnp.network';

// Build outputs that are not addresses of their own.
const INTERNAL_DOCUMENTS = new Set(['/app-shell', '/404']);

function installerPath(pathname, userAgent) {
  if (pathname === '/install.sh') return '/client/install.sh';
  if (pathname === '/ps' || pathname === '/install.ps1') return '/client/install.ps1';
  return (userAgent || '').toLowerCase().includes('powershell')
    ? '/client/install.ps1'
    : '/client/install.sh';
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.hostname === 'get.tnp.network') {
      const target = installerPath(url.pathname, request.headers.get('user-agent'));
      return new Response(null, {
        status: 302,
        headers: {
          ...INSTALLER_SECURITY_HEADERS,
          location: `${INSTALLER_ORIGIN}${target}`,
          'cache-control': 'no-store',
        },
      });
    }

    // tnp.network. The build ships a `404.html`, so Pages answers an unknown
    // path with it and a 404 instead of falling back to the home page.
    if (INTERNAL_DOCUMENTS.has(url.pathname)) {
      const page = await env.ASSETS.fetch(new URL('/404', url.origin));
      return withHeaders(
        new Response(page.body, { status: 404, headers: page.headers }),
        SITE_SECURITY_HEADERS,
      );
    }

    const response = await env.ASSETS.fetch(request);
    const route = matchRoute(url.pathname);

    if (response.status !== 404 || !route) {
      return withHeaders(response, SITE_SECURITY_HEADERS);
    }

    // An app route with no file of its own: the shell, for client-side routing.
    // Extensionless, because Pages redirects `*.html` requests.
    const shell = await env.ASSETS.fetch(new URL('/app-shell', url.origin));
    return withHeaders(new Response(shell.body, { status: 200, headers: shell.headers }), {
      ...SITE_SECURITY_HEADERS,
      ...(route.noindex ? { 'X-Robots-Tag': 'noindex' } : {}),
    });
  },
};
