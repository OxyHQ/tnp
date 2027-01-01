import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ECOSYSTEM_LINKS, MENTION_URL, OXY_URL } from '../src/lib/ecosystemLinks';

const webDir = join(import.meta.dir, '..');
const localesDir = join(webDir, 'public', 'locales');
const locales = readdirSync(localesDir).sort();
const footer = (lng: string) =>
  (
    JSON.parse(readFileSync(join(localesDir, lng, 'common.json'), 'utf8')) as {
      footer: Record<string, string>;
    }
  ).footer;

/** Every `<a ...>text</a>` in a piece of HTML, with its attributes parsed. */
function anchors(html: string) {
  return [...html.matchAll(/<a\s([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    attrs: m[1] ?? '',
    href: /href="([^"]*)"/.exec(m[1] ?? '')?.[1],
    text: (m[2] ?? '').replace(/\s+/g, ' ').trim(),
  }));
}

const indexHtml = readFileSync(join(webDir, 'index.html'), 'utf8');
const layoutSource = readFileSync(join(webDir, 'src', 'components', 'Layout.tsx'), 'utf8');

describe('ecosystem footer links: initial HTML', () => {
  const root = indexHtml.slice(
    indexHtml.indexOf('<div id="root">'),
    indexHtml.indexOf('<script type="module"'),
  );
  const found = anchors(root);

  test('the served HTML carries both anchors as plain links inside #root', () => {
    expect(found.find((a) => a.href === OXY_URL)?.text).toBe('Built by Oxy');
    expect(found.find((a) => a.href === MENTION_URL)?.text).toBe('Mention');
  });

  test('each is present exactly once', () => {
    for (const url of [OXY_URL, MENTION_URL]) {
      expect(found.filter((a) => a.href === url)).toHaveLength(1);
    }
  });

  test('no anchor in the page is nofollow, sponsored or ugc', () => {
    for (const a of anchors(indexHtml)) expect(a.attrs).not.toMatch(/nofollow|sponsored|ugc/i);
    expect(indexHtml).not.toMatch(/<meta[^>]+name="robots"[^>]+nofollow/i);
  });

  test('the labels match the English locale, so the two copies cannot drift', () => {
    const en = footer('en');
    for (const link of ECOSYSTEM_LINKS) {
      const text = en[link.labelKey.replace('footer.', '')];
      expect(found.find((a) => a.href === link.href)?.text).toBe(text);
    }
  });
});

describe('ecosystem footer links: hydrated footer', () => {
  test('Layout renders the shared list, with no per-link rel override', () => {
    expect(layoutSource).toContain('ECOSYSTEM_LINKS.map');
    expect(layoutSource).not.toMatch(/nofollow|sponsored|ugc/i);
  });

  test('the list is exactly Oxy and Mention, without duplicates', () => {
    expect(ECOSYSTEM_LINKS.map((l) => l.href)).toEqual([OXY_URL, MENTION_URL]);
    expect(OXY_URL).toBe('https://oxy.so/');
    expect(MENTION_URL).toBe('https://mention.org/');
  });

  test('the footer has one link to the oxy.so homepage', () => {
    expect(layoutSource).not.toMatch(/href="https:\/\/oxy\.so\/?"/);
  });
});

describe('ecosystem footer labels', () => {
  test('every locale defines every label', () => {
    for (const lng of locales) {
      for (const link of ECOSYSTEM_LINKS) {
        const value = footer(lng)[link.labelKey.replace('footer.', '')];
        expect(typeof value === 'string' && value.length > 0).toBe(true);
      }
    }
  });

  test('Built by Oxy is translated in every locale; Mention is a brand name', () => {
    const built = locales.map((lng) => footer(lng).builtByOxy);
    expect(footer('en').builtByOxy).toBe('Built by Oxy');
    for (const lng of locales.filter((l) => l !== 'en')) {
      expect(footer(lng).builtByOxy).not.toBe('Built by Oxy');
      expect(footer(lng).builtByOxy).toContain('Oxy');
    }
    expect(new Set(built).size).toBe(locales.length);
    for (const lng of locales) expect(footer(lng).mention).toBe('Mention');
  });

  test('the retired oxySo key is gone from every locale', () => {
    for (const lng of locales) expect(footer(lng).oxySo).toBeUndefined();
  });
});
