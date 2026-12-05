import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderPage } from '../scripts/prerender';

/** The template is the repo's source `index.html`; the build passes it through to `dist/`. */
function readTemplate(): string {
  return readFileSync(join(import.meta.dir, '..', 'index.html'), 'utf8');
}

describe('seo prerender hide style', () => {
  test('rendered HTML carries the seo-prerender-hide style in <head>', () => {
    const template = readTemplate();
    const html = renderPage(template, {
      path: '/',
      title: 'Test',
      description: 'Test',
      h1: 'Test',
      body: [],
    });
    expect(html).toContain('id="seo-prerender-hide"');
    expect(html).toContain('[data-seo-prerender]{display:none!important}');
    // Style must appear before </head> (i.e. inside <head>)
    const headCloseIndex = html.indexOf('</head>');
    const styleIndex = html.indexOf('id="seo-prerender-hide"');
    expect(styleIndex).toBeLessThan(headCloseIndex);
  });

  test('rendered HTML carries the noscript override', async () => {
    const template = readTemplate();
    const { PAGES } = await import('../scripts/prerender');
    const html = renderPage(template, PAGES[0]);
    expect(html).toContain(
      '<noscript><style>[data-seo-prerender]{display:flex!important}</style></noscript>',
    );
  });

  test('the hide style targets [data-seo-prerender], NOT #root', async () => {
    const template = readTemplate();
    const { PAGES, renderPage, renderShell, renderNotFound } = await import('../scripts/prerender');

    // No HTML — shell, prerendered pages, or 404 — should have a #root CSS selector rule.
    for (const html of [
      renderShell(template),
      ...PAGES.map((p) => renderPage(template, p)),
      renderNotFound(template),
    ]) {
      const rootRuleMatches = [...html.matchAll(/\b#root\s*\{/g)].length;
      expect(rootRuleMatches).toBe(0);
    }

    // Every prerendered page carries the data-seo-prerender hide style.
    for (const page of PAGES) {
      const html = renderPage(template, page);
      expect(html).toContain('[data-seo-prerender]{display:none!important}');
    }
  });

  test('every prerendered page carries the data-seo-prerender wrapper', async () => {
    const template = readTemplate();
    const { PAGES, renderShell, renderNotFound } = await import('../scripts/prerender');

    for (const page of PAGES) {
      const html = renderPage(template, page);
      expect(html).toContain('data-seo-prerender');
      expect(html).toContain('id="seo-prerender-hide"');
      expect(html).toContain('<noscript>');
    }

    const shell = renderShell(template);
    // Shell has no prerendered content, so no wrapper or hide style needed
    expect(shell).not.toContain('data-seo-prerender');
    expect(shell).not.toContain('id="seo-prerender-hide"');

    const notFound = renderNotFound(template);
    // 404 has its own body content and no #root, so no wrapper or hide style needed
    expect(notFound).not.toContain('data-seo-prerender');
    expect(notFound).not.toContain('id="seo-prerender-hide"');
  });

  test('rendered HTML still contains prerender content inside #root', async () => {
    const template = readTemplate();
    const { PAGES } = await import('../scripts/prerender');
    const html = renderPage(template, PAGES[0]);
    // #root exists (React's mount target)
    expect(html).toContain('<div id="root">');
    // The wrapper div is inside #root: find the body, then confirm the wrapper
    // appears after the root element (not just anywhere — the CSS selector
    // in <head> shares the attribute name but comes before the body).
    const bodyStart = html.indexOf('<body');
    const rootIdx = html.indexOf('<div id="root">', bodyStart);
    const wrapperIdx = html.indexOf('data-seo-prerender', rootIdx);
    expect(wrapperIdx).toBeGreaterThan(rootIdx);
    // Prerender text still present
    expect(html).toContain(PAGES[0].h1);
  });
});
