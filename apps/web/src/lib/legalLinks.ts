// The Oxy legal documents the footer links to. They are published on oxy.so,
// not by TNP, so each is one constant here and the footer maps over the list.
// `labelKey` is a `common` namespace key.

export interface LegalLink {
  readonly href: string;
  readonly labelKey: string;
}

export const PRIVACY_URL = 'https://oxy.so/privacy';
export const CONSUMER_HEALTH_PRIVACY_URL = 'https://oxy.so/transparency/legal/health-privacy/';
export const TERMS_URL = 'https://oxy.so/terms';

/** Display order. The health data notice is its own link, never folded into Privacy. */
export const LEGAL_LINKS: readonly LegalLink[] = [
  { href: PRIVACY_URL, labelKey: 'footer.privacy' },
  { href: CONSUMER_HEALTH_PRIVACY_URL, labelKey: 'footer.consumerHealthPrivacy' },
  { href: TERMS_URL, labelKey: 'footer.terms' },
];
