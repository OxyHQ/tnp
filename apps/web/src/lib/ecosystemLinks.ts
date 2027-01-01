// The Oxy ecosystem links the footer carries. They are plain, followable
// anchors (no `nofollow`, no `sponsored`): they are first-party properties, and
// a crawler reading the initial HTML must find them without running the app.
// `index.html` ships the same two anchors inside `#root` for that reason;
// `tests/ecosystem-links.test.ts` keeps the two copies in step.
// `labelKey` is a `common` namespace key.

export interface EcosystemLink {
  readonly href: string;
  readonly labelKey: string;
}

export const MENTION_URL = 'https://mention.org/';
export const OXY_URL = 'https://oxy.so/';

export const ECOSYSTEM_LINKS: readonly EcosystemLink[] = [
  { href: OXY_URL, labelKey: 'footer.builtByOxy' },
  { href: MENTION_URL, labelKey: 'footer.mention' },
];
