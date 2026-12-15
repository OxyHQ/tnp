/**
 * Zone arithmetic for public domains: canonical hashing, merging a change set
 * into the full remote zone, validation and diffing.
 *
 * Pure functions. The apply handler (`operations/handlers/dnsApply.ts`) does
 * the I/O; everything that decides WHAT is sent lives here so it can be tested
 * without a provider. The central rule is that a change set is merged into the
 * complete zone just read from the provider — never sent on its own — because
 * a full-replace API deletes whatever is left out (services.md §6).
 */

import { createHash } from 'node:crypto';
import type { Zone, ZoneRecord } from '../providers/contracts.js';

export type RecordMatch = Pick<ZoneRecord, 'host' | 'type' | 'value'>;

export type ZoneChange =
  | { readonly action: 'add'; readonly record: ZoneRecord }
  | { readonly action: 'update'; readonly match: RecordMatch; readonly record: ZoneRecord }
  | { readonly action: 'delete'; readonly match: RecordMatch };

const HOSTNAME_VALUE_TYPES = new Set(['CNAME', 'MX', 'NS']);
export const MIN_TTL = 60;
export const MAX_TTL = 86_400;
export const MAX_ZONE_RECORDS = 150;

/** Normalize one record the way providers compare them. */
export function normalizeRecord(record: ZoneRecord): ZoneRecord {
  const type = record.type.trim().toUpperCase();
  let value = record.value.trim();
  if (HOSTNAME_VALUE_TYPES.has(type)) value = value.toLowerCase().replace(/\.$/, '');
  return {
    host: record.host.trim().toLowerCase() || '@',
    type,
    value,
    ttl: record.ttl,
    priority: type === 'MX' ? (record.priority ?? 10) : null,
  };
}

function recordKey(record: ZoneRecord): string {
  return JSON.stringify([record.host, record.type, record.value, record.priority, record.ttl]);
}

function matches(record: ZoneRecord, match: RecordMatch): boolean {
  const a = normalizeRecord(record);
  const b = normalizeRecord({ ...match, ttl: 0, priority: null });
  return a.host === b.host && a.type === b.type && a.value === b.value;
}

export function canonicalZone(zone: Zone): { records: ZoneRecord[]; settings: [string, string][] } {
  const records = zone.records
    .map(normalizeRecord)
    .sort((a, b) => recordKey(a).localeCompare(recordKey(b)));
  const settings = Object.entries(zone.settings).sort(([a], [b]) => a.localeCompare(b));
  return { records, settings };
}

/**
 * Hash of a zone's content, independent of record order and of the casing
 * providers normalize. Two reads of an unchanged zone hash identically; that is
 * what lets the apply path detect an edit made in the provider's panel.
 */
export function hashZone(zone: Zone): string {
  return createHash('sha256')
    .update(JSON.stringify(canonicalZone(zone)))
    .digest('hex');
}

export type MergeResult =
  { readonly ok: true; readonly zone: Zone } | { readonly ok: false; readonly error: string };

/**
 * Apply `changes` to the complete remote zone.
 *
 * Every record the change set does not mention is carried through untouched —
 * MX, verification TXT, records of types TNP cannot edit. An `update` or
 * `delete` whose target is not in the zone fails the whole merge: the owner
 * previewed a zone that no longer exists, and guessing is how records get lost.
 */
export function mergeZoneChanges(
  remote: Zone,
  changes: readonly ZoneChange[],
  supportedTypes: readonly string[],
): MergeResult {
  let records = remote.records.map(normalizeRecord);
  const supported = new Set(supportedTypes.map((t) => t.toUpperCase()));

  for (const change of changes) {
    if (change.action !== 'add') {
      const index = records.findIndex((r) => matches(r, change.match));
      if (index === -1) {
        return {
          ok: false,
          error: `no ${change.match.type} record ${change.match.host} → ${change.match.value} in the current zone`,
        };
      }
      if (change.action === 'delete') {
        records = records.filter((_, i) => i !== index);
        continue;
      }
      records = records.map((r, i) => (i === index ? normalizeRecord(change.record) : r));
      continue;
    }
    records = [...records, normalizeRecord(change.record)];
  }

  // Only records the change set touched must be of a type this adapter can
  // write; existing records of other types are the provider's and are sent back
  // exactly as read.
  for (const change of changes) {
    if (change.action === 'delete') continue;
    const type = change.record.type.toUpperCase();
    if (!supported.has(type))
      return { ok: false, error: `record type ${type} is not supported by this provider` };
  }

  const zone: Zone = {
    records,
    settings: remote.settings,
    servedByProvider: remote.servedByProvider,
  };
  const invalid = validateZone(zone, changes);
  return invalid ? { ok: false, error: invalid } : { ok: true, zone };
}

/**
 * Whether the text holds a C0 control character (U+0000 to U+001F). This used to
 * be a regex with those raw bytes typed into the source, which editors and
 * formatters can strip without anyone seeing it.
 */
function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) < 0x20) return true;
  }
  return false;
}

/** Structural rules on the merged zone. Returns a message, or null when valid. */
export function validateZone(zone: Zone, changes: readonly ZoneChange[]): string | null {
  if (zone.records.length > MAX_ZONE_RECORDS) {
    return `a zone may hold at most ${MAX_ZONE_RECORDS} records`;
  }

  const touched = changes.flatMap((c) =>
    c.action === 'delete' ? [] : [normalizeRecord(c.record)],
  );
  for (const record of touched) {
    if (!Number.isInteger(record.ttl) || record.ttl < MIN_TTL || record.ttl > MAX_TTL) {
      return `TTL must be an integer between ${MIN_TTL} and ${MAX_TTL}`;
    }
    if (
      !/^(@|\*|(\*\.)?[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*)$/.test(
        record.host,
      )
    ) {
      return `invalid host ${JSON.stringify(record.host)}`;
    }
    if (record.value.length === 0) return 'record value is required';
    if (record.type === 'A' && !isIPv4(record.value))
      return `${record.value} is not an IPv4 address`;
    if (record.type === 'AAAA' && !isIPv6(record.value))
      return `${record.value} is not an IPv6 address`;
    if (HOSTNAME_VALUE_TYPES.has(record.type) && !isHostname(record.value)) {
      return `${record.value} is not a hostname`;
    }
    if (
      record.type === 'MX' &&
      (record.priority === null || record.priority < 0 || record.priority > 65_535)
    ) {
      return 'MX priority must be between 0 and 65535';
    }
    if (
      record.type === 'TXT' &&
      (record.value.length > 2048 || hasControlCharacter(record.value))
    ) {
      return 'TXT value must be at most 2048 printable characters';
    }
  }

  const seen = new Set<string>();
  const typesByHost = new Map<string, Set<string>>();
  for (const record of zone.records) {
    const key = JSON.stringify([record.host, record.type, record.value, record.priority]);
    if (seen.has(key)) return `duplicate ${record.type} record at ${record.host}`;
    seen.add(key);
    const types = typesByHost.get(record.host) ?? new Set<string>();
    types.add(record.type);
    typesByHost.set(record.host, types);
  }
  for (const [host, types] of typesByHost) {
    if (types.has('CNAME') && types.size > 1) {
      return `a CNAME at ${host} cannot coexist with other records`;
    }
  }
  return null;
}

export interface ZoneDiff {
  readonly added: readonly ZoneRecord[];
  readonly removed: readonly ZoneRecord[];
}

export function diffZones(before: Zone, after: Zone): ZoneDiff {
  const beforeKeys = new Map(
    before.records.map((r) => [recordKey(normalizeRecord(r)), normalizeRecord(r)]),
  );
  const afterKeys = new Map(
    after.records.map((r) => [recordKey(normalizeRecord(r)), normalizeRecord(r)]),
  );
  return {
    added: [...afterKeys].filter(([k]) => !beforeKeys.has(k)).map(([, r]) => r),
    removed: [...beforeKeys].filter(([k]) => !afterKeys.has(k)).map(([, r]) => r),
  };
}

function isIPv4(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255);
}

function isIPv6(value: string): boolean {
  // `URL` parses bracketed IPv6 hosts with a full RFC 4291 grammar, including
  // `::` compression and embedded IPv4, so no hand-rolled parser is needed
  // server-side.
  if (!/^[0-9a-fA-F:.]+$/.test(value) || !value.includes(':')) return false;
  try {
    return new URL(`http://[${value}]/`).hostname.length > 2;
  } catch {
    return false;
  }
}

function isHostname(value: string): boolean {
  return (
    value.length <= 253 &&
    value.split('.').every((label) => /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?$/.test(label))
  );
}
