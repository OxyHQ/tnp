/**
 * Writes the HTML a reader gets before (or without) running the app, from the
 * built `index.html` and the English strings the pages themselves render:
 * one document per sitemap URL, the empty `app-shell.html` for the router's
 * other paths, and `404.html`. React replaces `#root` when it mounts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import common from '../public/locales/en/common.json';
import domains from '../public/locales/en/domains.json';
import explore from '../public/locales/en/explore.json';
import home from '../public/locales/en/home.json';
import install from '../public/locales/en/install.json';
import propose from '../public/locales/en/propose.json';
import register from '../public/locales/en/register.json';

const ORIGIN = 'https://tnp.network';

// From the README: the strings below the app has no equivalent of.
const ACCOUNT =
  'Domains are tied to your Oxy account. Register at tnp.network, manage records, publish services, and propose new TLDs.';
const PUBLIC_DNS =
  'Public DNS keeps working. A public name resolves identically with TNP installed and without it. TNP does not silently shadow names it does not own.';
const NO_ANONYMITY =
  'TNP does not provide anonymity. It provides single-hop encrypted transport plus name resolution.';
const OWN_TLDS = 'TNP only registers names under its own TLDs, such as .ox.';

type Block = { h2: string } | { p: string } | { code: string };

interface Page {
  path: string;
  title: string;
  description: string;
  h1: string;
  body: Block[];
}

export const PAGES: Page[] = [
  {
    path: '/',
    title: home.meta.title,
    description: home.meta.description,
    h1: home.heroTitle,
    body: [
      { p: home.meta.description },
      { p: home.heroDescription },
      { p: ACCOUNT },
      { h2: home.quickLinks.explore.title },
      { p: home.quickLinks.explore.desc },
      { h2: home.quickLinks.register.title },
      { p: register.meta.description },
      { p: OWN_TLDS },
      { h2: home.quickLinks.propose.title },
      { p: home.quickLinks.propose.desc },
      { h2: home.quickLinks.install.title },
      { p: home.quickLinks.install.desc },
      { p: install.client.intro },
      { code: 'curl -fsSL https://get.tnp.network | sh' },
      { h2: install.serve.heading },
      { p: install.serve.intro },
      { p: PUBLIC_DNS },
      { p: NO_ANONYMITY },
    ],
  },
  {
    path: '/explore',
    title: `${explore.meta.title} — TNP`,
    description: explore.meta.description,
    h1: explore.title,
    body: [{ p: explore.subtitle }, { p: explore.meta.description }, { p: OWN_TLDS }],
  },
  {
    path: '/domains',
    title: `${domains.meta.title} — TNP`,
    description: domains.meta.description,
    h1: domains.title,
    body: [{ p: domains.meta.description }, { p: ACCOUNT }],
  },
  {
    path: '/register',
    title: `${register.meta.title} — TNP`,
    description: register.meta.description,
    h1: register.title,
    body: [{ p: register.meta.description }, { p: register.signInPrompt }, { p: OWN_TLDS }],
  },
  {
    path: '/propose',
    title: `${propose.meta.title} — TNP`,
    description: propose.meta.description,
    h1: propose.title,
    body: [{ p: propose.meta.description }, { p: propose.signInPrompt }],
  },
  {
    path: '/install',
    title: install.meta.title,
    description: install.meta.description,
    h1: install.title,
    body: [
      { p: install.subtitle },
      { p: install.meta.description },
      { h2: install.methods.client },
      { p: install.client.intro },
      { h2: install.client.macos.title },
      { p: install.client.macos.description },
      { code: 'curl -fsSL https://get.tnp.network | sh' },
      { h2: install.client.linux.title },
      { p: install.client.linux.description },
      { code: 'curl -fsSL https://get.tnp.network | sh' },
      { h2: install.client.windows.title },
      { p: install.client.windows.description },
      { code: 'irm https://get.tnp.network/ps | iex' },
      { h2: install.serve.heading },
      { p: install.serve.intro },
    ],
  },
];

const LINKS = [
  ['/', common.footer.home],
  ['/explore', common.footer.explore],
  ['/domains', common.footer.domains],
  ['/register', register.meta.title],
  ['/propose', common.footer.proposeTld],
  ['/install', common.footer.install],
] as const;

const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

/** Replace the one match of `pattern`; a template that lost it fails the build. */
function swap(html: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(html)) throw new Error(`prerender: index.html has no match for ${pattern}`);
  return html.replace(pattern, () => replacement);
}

const metaTag = (attribute: 'name' | 'property', key: string, value: string) =>
  `<meta ${attribute}="${key}" content="${escapeHtml(value)}" />`;

/**
 * Hides prerendered SEO content from JS-enabled browsers.  React mounts inside
 * `#root` and replaces its children; the wrapper div carries `data-seo-prerender`
 * so the CSS targets only the wrapper, not the mount point itself.  The
 * `<noscript>` variant restores visibility for crawlers that render without JS.
 * Safe with the existing CSP (`style-src 'self' 'unsafe-inline'`).
 */
const prerenderHideStyle =
  '<style id="seo-prerender-hide">[data-seo-prerender]{display:none!important}</style>' +
  '<noscript><style>[data-seo-prerender]{display:flex!important}</style></noscript>';

const withRoot = (html: string, content: string) =>
  swap(
    html,
    /<div id="root"><\/div>/,
    `<div id="root"><div data-seo-prerender>${content}</div></div>`,
  );

const nav = () =>
  `<nav class="flex flex-wrap gap-4">${LINKS.map(([href, label]) => `<a href="${href}">${escapeHtml(label)}</a>`).join(' ')}</nav>`;

function renderBlock(block: Block): string {
  if ('h2' in block) return `<h2 class="mt-8 mb-2 text-base">${escapeHtml(block.h2)}</h2>`;
  if ('code' in block)
    return `<pre class="mb-4 whitespace-pre-wrap">${escapeHtml(block.code)}</pre>`;
  return `<p class="mb-4">${escapeHtml(block.p)}</p>`;
}

export function renderPage(template: string, page: Page): string {
  const url = `${ORIGIN}${page.path}`;
  const heads: [RegExp, string][] = [
    [/<title>[^<]*<\/title>/, `<title>${escapeHtml(page.title)}</title>`],
    [/<meta name="description"[^>]*>/, metaTag('name', 'description', page.description)],
    [/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`],
    [/<meta property="og:title"[^>]*>/, metaTag('property', 'og:title', page.title)],
    [
      /<meta property="og:description"[^>]*>/,
      metaTag('property', 'og:description', page.description),
    ],
    [/<meta property="og:url"[^>]*>/, metaTag('property', 'og:url', url)],
    [/<meta name="twitter:title"[^>]*>/, metaTag('name', 'twitter:title', page.title)],
    [
      /<meta name="twitter:description"[^>]*>/,
      metaTag('name', 'twitter:description', page.description),
    ],
  ];
  let html = heads.reduce((out, [pattern, tag]) => swap(out, pattern, tag), template);
  // Hide prerendered SEO content in JS-enabled browsers; noscript restores it.
  html = html.replace(/<\/head>/, `${prerenderHideStyle}\n  </head>`);
  return withRoot(
    html,
    `<main class="mx-auto max-w-[600px] px-4 py-16 font-mono text-sm">${nav()}<h1 class="my-6 text-3xl">${escapeHtml(page.h1)}</h1>${page.body.map(renderBlock).join('')}</main>`,
  );
}

/** The shell serves many paths, so it names none of them as canonical. */
export function renderShell(template: string): string {
  const html = swap(template, /<link rel="canonical"[^>]*>/, '');
  return swap(html, /<meta property="og:url"[^>]*>/, '');
}

/** A plain document with the site's styles and no app: nothing to mount on a missing page. */
export function renderNotFound(template: string): string {
  const styles = template.match(/<link rel="stylesheet"[^>]*>/g) ?? [];
  return `<!doctype html>
<html lang="en" class="dark" style="color-scheme: dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/png" href="/favicon.png" />
    <title>Page not found — TNP</title>
    ${styles.join('')}
  </head>
  <body class="bg-black text-[#ededef] font-sans antialiased">
    <main class="mx-auto max-w-[600px] px-4 py-16 font-mono text-sm"><h1 class="mb-6 text-3xl">404 — Page not found</h1>${nav()}</main>
  </body>
</html>
`;
}

if (import.meta.main) {
  const dist = join(import.meta.dir, '..', 'dist');
  const template = readFileSync(join(dist, 'index.html'), 'utf8');
  const write = (file: string, html: string) => writeFileSync(join(dist, file), html);
  for (const page of PAGES) {
    write(
      page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`,
      renderPage(template, page),
    );
  }
  write('app-shell.html', renderShell(template));
  write('404.html', renderNotFound(template));
}
