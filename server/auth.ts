/** Accounts and sessions: scrypt password hashes, random session tokens (only their SHA-256 is stored). */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { DB } from './db';

export interface User { id: string; email: string; name: string; participant_id: string; is_admin: number; created_at: number }

const N = 16384, R = 8, P = 1, LEN = 32;
export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, LEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${h.toString('base64')}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, n, r, p, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const got = scryptSync(pw, Buffer.from(salt, 'base64'), want.length, { N: Number(n), r: Number(r), p: Number(p) });
  return got.length === want.length && timingSafeEqual(got, want);
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const token = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const SESSION_DAYS = 30;

export function createSession(db: DB, userId: string): string {
  const t = token();
  const now = Date.now();
  db.prepare('INSERT INTO sessions(token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(sha256(t), userId, now, now + SESSION_DAYS * 864e5);
  return t;
}
export function userForSession(db: DB, t: string | undefined): User | null {
  if (!t) return null;
  const row = db.prepare('SELECT u.id, u.email, u.name, u.participant_id, u.is_admin, u.created_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha256(t)) as (User & { expires_at: number }) | undefined;
  if (!row || row.expires_at < Date.now()) return null;
  const { expires_at: _e, ...u } = row;
  return u;
}
export const deleteSession = (db: DB, t: string) => db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(t));

/** Fixed-window rate limiter kept in memory (single process). */
export class RateLimiter {
  private hits = new Map<string, { n: number; reset: number }>();
  constructor(private max: number, private windowMs: number) {}
  allow(key: string): boolean {
    const now = Date.now();
    const h = this.hits.get(key);
    if (!h || h.reset < now) { this.hits.set(key, { n: 1, reset: now + this.windowMs }); return true; }
    h.n++;
    return h.n <= this.max;
  }
}

export const validEmail = (e: string) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(e);
