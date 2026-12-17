/**
 * Persistence: SQLite through Node's built-in `node:sqlite` (no native add-ons to install).
 * Community data is stored as JSON documents keyed by (collection, id); accounts, sessions,
 * handoff codes, share tokens and the audit log have their own tables.
 * Every mutation is written in one transaction.
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AppState } from '../src/shared/state';
import { emptyState } from '../src/shared/state';
import { POLICIES } from '../src/engine/allocate';
import type { Community, Policy, Zone } from '../src/engine/types';

export type DB = DatabaseSync;

export function openDb(path: string): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, pw TEXT NOT NULL,
      participant_id TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS docs (
      collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL,
      PRIMARY KEY (collection, id));
    CREATE TABLE IF NOT EXISTS handoff_codes (alloc_id TEXT PRIMARY KEY, code TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS share_tokens (token_hash TEXT PRIMARY KEY, goal_id TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, user_id TEXT, acting_as TEXT, action TEXT NOT NULL, ok INTEGER NOT NULL, detail TEXT);
  `);
  return db;
}

export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const getMeta = (db: DB, key: string): string | undefined => (db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)?.value;
export const setMeta = (db: DB, key: string, value: string) => db.prepare('INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);

/** Map AppState ↔ document collections. */
type Docs = Record<string, Map<string, string>>;
const arr = <T extends { id: string }>(xs: T[] | undefined) => new Map((xs ?? []).map((x) => [x.id, JSON.stringify(x)]));
const rec = (r: Record<string, unknown>) => new Map(Object.entries(r).map(([k, v]) => [k, JSON.stringify(v)]));

function toDocs(s: AppState): Docs {
  return {
    participants: arr(s.community.participants), listings: arr(s.community.listings), transport: arr(s.community.transport),
    goals: arr(s.community.goals), campaigns: arr(s.community.campaigns), locked: arr(s.locked),
    approvals: new Map(s.approvals.map((a) => [a, '1'])), history: rec(s.history), messages: arr(s.messages),
    reports: arr(s.reports), events: arr(s.events), savedSearches: arr(s.savedSearches), members: rec(s.members),
    wishlist: rec(s.wishlist), notices: arr(s.notices), noticesRead: rec(s.noticesRead), verifications: arr(s.verifications),
  };
}

export function saveDiff(db: DB, prev: AppState | null, next: AppState) {
  const a = prev ? toDocs(prev) : {} as Docs, b = toDocs(next);
  const up = db.prepare('INSERT INTO docs(collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at');
  const del = db.prepare('DELETE FROM docs WHERE collection = ? AND id = ?');
  const now = Date.now();
  for (const [col, m] of Object.entries(b)) {
    const old = a[col] ?? new Map<string, string>();
    for (const [id, data] of m) if (old.get(id) !== data) up.run(col, id, data, now);
    for (const id of old.keys()) if (!m.has(id)) del.run(col, id);
  }
  setMeta(db, 'policy', JSON.stringify(next.settings.policy));
}

export function loadState(db: DB, zones: Zone[]): AppState {
  const rows = db.prepare('SELECT collection, id, data FROM docs').all() as Array<{ collection: string; id: string; data: string }>;
  const col = (name: string) => rows.filter((r) => r.collection === name);
  const list = <T>(name: string) => col(name).map((r) => JSON.parse(r.data) as T);
  const record = <T>(name: string) => Object.fromEntries(col(name).map((r) => [r.id, JSON.parse(r.data) as T]));
  const policyRaw = getMeta(db, 'policy');
  const policy: Policy = policyRaw ? JSON.parse(policyRaw) : POLICIES.balanced!;
  const community: Community = {
    zones, participants: list('participants'), listings: list('listings'), transport: list('transport'),
    goals: list('goals'), campaigns: list('campaigns'),
  };
  const s = emptyState(community, policy);
  const byTime = <T extends { at: number }>(xs: T[]) => xs.sort((x, y) => x.at - y.at);
  return {
    ...s,
    locked: list('locked'), approvals: col('approvals').map((r) => r.id), history: record('history'),
    messages: byTime(list('messages')), reports: list('reports'), events: list<AppState['events'][number]>('events').sort((x, y) => y.at - x.at),
    savedSearches: list('savedSearches'), members: record('members'), wishlist: record('wishlist'),
    notices: byTime(list('notices')), noticesRead: record('noticesRead'), verifications: list('verifications'),
  };
}

export function audit(db: DB, userId: string | null, actingAs: string | null, action: string, ok: boolean, detail = '') {
  db.prepare('INSERT INTO audit(at, user_id, acting_as, action, ok, detail) VALUES (?, ?, ?, ?, ?, ?)').run(Date.now(), userId, actingAs, action, ok ? 1 : 0, detail.slice(0, 500));
}
