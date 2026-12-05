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
    expect(html).toContain('#root{display:none!important}');
    // Style must appear before </head> (i.e. inside <head>)
    const headCloseIndex = html.indexOf('</head>');
    const styleIndex = html.indexOf('id="seo-prerender-hide"');
    expect(styleIndex).toBeLessThan(headCloseIndex);
  });

  test('rendered HTML carries the noscript override', async () => {
    const template = readTemplate();
    const { PAGES } = await import('../scripts/prerender');
    const html = renderPage(template, PAGES[0]);
    expect(html).toContain('<noscript><style>#root{display:flex!important}</style></noscript>');
  });

  test('every prerendered page carries the hide style', async () => {
    const template = readTemplate();
    const { PAGES, renderShell, renderNotFound } = await import('../scripts/prerender');

    for (const page of PAGES) {
      const html = renderPage(template, page);
      expect(html).toContain('id="seo-prerender-hide"');
      expect(html).toContain('#root{display:none!important}');
      expect(html).toContain('<noscript>');
    }

    const shell = renderShell(template);
    // Shell has no prerendered content, so no hide style needed there
    expect(shell).not.toContain('id="seo-prerender-hide"');

    const notFound = renderNotFound(template);
    // 404 has its own body content and no #root, so no hide style needed
    expect(notFound).not.toContain('id="seo-prerender-hide"');
  });
});
