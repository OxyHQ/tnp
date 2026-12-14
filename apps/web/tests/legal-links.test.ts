import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CONSUMER_HEALTH_PRIVACY_URL,
  LEGAL_LINKS,
  PRIVACY_URL,
  TERMS_URL,
} from '../src/lib/legalLinks';

const localesDir = join(import.meta.dir, '..', 'public', 'locales');
const locales = readdirSync(localesDir).sort();
const common = (lng: string) =>
  JSON.parse(readFileSync(join(localesDir, lng, 'common.json'), 'utf8')) as {
    footer: Record<string, string>;
  };

describe('footer legal links', () => {
  test('the health data notice is its own link beside Privacy, never merged into it', () => {
    const hrefs = LEGAL_LINKS.map((l) => l.href);
    expect(hrefs).toEqual([PRIVACY_URL, CONSUMER_HEALTH_PRIVACY_URL, TERMS_URL]);
    expect(CONSUMER_HEALTH_PRIVACY_URL).toBe('https://oxy.so/transparency/legal/health-privacy/');
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  test('every locale carries a label for every legal link', () => {
    for (const lng of locales) {
      const footer = common(lng).footer;
      for (const link of LEGAL_LINKS) {
        const value = footer[link.labelKey.replace('footer.', '')];
        expect(typeof value === 'string' && value.length > 0).toBe(true);
      }
    }
  });

  test('labels are translated where the brief provides a translation, English otherwise', () => {
    expect(common('en').footer.consumerHealthPrivacy).toBe('Consumer Health Data Privacy');
    expect(common('es').footer.consumerHealthPrivacy).toBe(
      'Privacidad de datos de salud del consumidor',
    );
    for (const lng of ['fr', 'hi', 'zh']) {
      expect(common(lng).footer.consumerHealthPrivacy).toBe('Consumer Health Data Privacy');
    }
  });
});
