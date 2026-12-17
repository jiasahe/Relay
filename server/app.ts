/**
 * Relay live server: JSON API + Server-Sent Events + static files for the built app.
 * Plain node:http — no framework. Single process (SQLite); see DEPLOY.md for scaling notes.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { ZONES } from '../src/data/seed';
import { computePlan, COORDINATOR, emptyState, partiesOf, proposalsOf, uid, type AppState } from '../src/shared/state';
import { LOCKED_STATES, type PlanResult, type Zone } from '../src/engine/types';
import { audit, loadState, openDb, saveDiff, tx, type DB } from './db';
import { createSession, deleteSession, hashPassword, RateLimiter, sha256, token, userForSession, validEmail, verifyPassword, type User } from './auth';
import { applyLive, assertConsistent, HttpError, identitiesOf, newHandoffCode, type LiveAction } from './actions';
import { extractRemote } from './extract-proxy';

export interface Config { dbPath: string; staticDir?: string; adminEmails?: string[]; zones?: Zone[]; secureCookies?: boolean; communityName?: string; /** Trust X-Forwarded-For (only behind your own reverse proxy). */ trustProxy?: boolean }

export class Relay {
  db: DB;
  state: AppState;
  plan: PlanResult;
  /** Starts from the clock so it keeps increasing across server restarts (clients ignore older views). */
  version = Date.now();
  private clients = new Set<ServerResponse>();
  private loginLimiter = new RateLimiter(10, 15 * 60_000);
  /** Per account, whatever the address: stops password guessing spread over many IPs. */
  private accountLimiter = new RateLimiter(30, 15 * 60_000);
  private signupLimiter = new RateLimiter(20, 60 * 60_000);
  private actionLimiter = new RateLimiter(240, 60_000);

  constructor(public cfg: Config) {
    this.db = openDb(cfg.dbPath);
    const zones = cfg.zones ?? ZONES;
    this.state = loadState(this.db, zones);
    if (!this.state.community.participants.some((p) => p.id === COORDINATOR)) {
      // the community coordinators group always exists; admins are its members
      const init = emptyState({ ...this.state.community, participants: [{ id: COORDINATOR, name: 'Community coordinators', kind: 'volunteer-org', zone: zones[0]!.id, languages: ['en', 'es'], verified: true }, ...this.state.community.participants] }, this.state.settings.policy);
      tx(this.db, () => saveDiff(this.db, this.state, { ...this.state, community: init.community }));
      this.state = { ...this.state, community: init.community };
    }
    this.plan = computePlan(this.state);
  }

  // ---------- helpers ----------
  userByEmail = (e: string) => this.db.prepare('SELECT id, email, name, participant_id, is_admin, created_at FROM users WHERE email = ?').get(e) as User | undefined;
  private replanAndBroadcast() {
    this.plan = computePlan(this.state, proposalsOf(this.plan));
    this.version++;
    const msg = `data: ${JSON.stringify({ version: this.version })}\n\n`;
    for (const res of this.clients) res.write(msg);
  }

  /** What one viewer may see. Private text, messages, reports, codes and memberships are filtered here. */
  view(user: User) {
    const s = this.state;
    const ids = identitiesOf(s, user);
    const coord = ids.has(COORDINATOR);
    const agreed = new Set(s.locked.flatMap((a) => partiesOf(s.community, a).map((p) => `${a.goalId}|${p}`)));
    // People (households and individuals who ask for help) are named only to themselves, coordinators and the
    // people they have an agreed handoff with. Everyone else gets a stable pseudonym. This is enforced here, in
    // the data, not just hidden by the pages.
    const requesters = new Set(s.community.goals.map((g) => g.requesterId));
    const partners = new Set<string>();
    for (const a of s.locked) { const ps = partiesOf(s.community, a); if (ps.some((p) => ids.has(p))) ps.forEach((p) => partners.add(p)); }
    const participants = s.community.participants.map((p) => {
      const personal = p.kind === 'family' || (p.kind === 'individual' && requesters.has(p.id));
      if (!personal || coord || ids.has(p.id) || partners.has(p.id)) return p;
      return { ...p, name: pseudonym(p) };
    });
    const goals = s.community.goals.map((g) => {
      const canSee = coord || ids.has(g.requesterId) || [...ids.keys()].some((i) => agreed.has(`${g.id}|${i}`));
      return canSee ? g : { ...g, text: '' };
    });
    const listings = s.community.listings.filter((l) => l.status !== 'removed' || ids.has(l.ownerId) || coord);
    const threadOk = (thread: string) => {
      if (coord) return true;
      const al = s.locked.find((x) => x.id === thread) ?? this.plan.allocations.find((x) => x.id === thread);
      return !!al && partiesOf(s.community, al).some((p) => ids.has(p));
    };
    const myGoalAllocs = new Set(s.locked.filter((a) => ids.has(s.community.goals.find((g) => g.id === a.goalId)?.requesterId ?? '')).map((a) => a.id));
    const codes: Record<string, string> = {};
    for (const r of this.db.prepare('SELECT alloc_id, code FROM handoff_codes').all() as Array<{ alloc_id: string; code: string }>) if (myGoalAllocs.has(r.alloc_id)) codes[r.alloc_id] = r.code;
    const state: Omit<AppState, 'settings'> & { policy: AppState['settings']['policy'] } = {
      version: 2, now: Date.now(), policy: s.settings.policy,
      community: { ...s.community, participants, goals, listings },
      locked: s.locked, approvals: s.approvals, history: s.history, events: s.events.slice(0, 50),
      messages: s.messages.filter((m) => threadOk(m.thread)),
      reports: coord ? s.reports : s.reports.filter((r) => ids.has(r.by)),
      savedSearches: s.savedSearches.filter((x) => ids.has((x as { owner?: string }).owner ?? '')),
      members: Object.fromEntries(Object.entries(s.members).filter(([org]) => coord || ids.has(org))),
      wishlist: s.wishlist,
      notices: s.notices.filter((n) => ids.has(n.to)).slice(-200),
      noticesRead: Object.fromEntries(Object.entries(s.noticesRead).filter(([k]) => ids.has(k))),
      verifications: s.verifications.filter((v) => coord || ids.has(v.orgId)),
      // cost inputs are commercially sensitive: only the organisation itself sees them
      business: Object.fromEntries(Object.entries(s.business ?? {}).filter(([org]) => ids.has(org))),
    };
    return {
      version: this.version, state, plan: this.plan, codes,
      me: { id: user.id, name: user.name, email: user.email, participantId: user.participant_id, isAdmin: !!user.is_admin, identities: [...ids].map(([id, role]) => ({ id, role })) },
    };
  }

  // ---------- request handling ----------
  async handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://x');
    try {
      if (url.pathname.startsWith('/api/')) return await this.api(req, res, url);
      return this.static(req, res, url);
    } catch (e) {
      const err = e instanceof HttpError ? e : new HttpError(500, 'server-error');
      if (!(e instanceof HttpError)) console.error(e);
      return json(res, err.status, { error: err.code, detail: err.detail });
    }
  }

  private async api(req: IncomingMessage, res: ServerResponse, url: URL) {
    // X-Forwarded-For is set by the client unless a proxy we control overwrites it: trust it only when told to
    const ip = (this.cfg.trustProxy ? (req.headers['x-forwarded-for'] as string | undefined)?.split(',').pop()?.trim() : undefined) || req.socket.remoteAddress || '?';
    const cookieTok = parseCookies(req.headers.cookie).relay_sid;
    const user = userForSession(this.db, cookieTok);
    const method = req.method ?? 'GET';
    const route = `${method} ${url.pathname}`;
    // CSRF: every mutation must be same-origin JSON with our custom header (forces a CORS preflight we never answer)
    if (method !== 'GET' && (req.headers['x-relay-client'] !== '1' || !String(req.headers['content-type'] ?? '').startsWith('application/json'))) throw new HttpError(403, 'csrf');

    if (route === 'GET /api/health') return json(res, 200, { ok: true, mode: 'live', community: this.cfg.communityName ?? 'Relay live community', adaption: !!process.env.ADAPTION_API_KEY, zones: this.state.community.zones.map((z) => ({ id: z.id, name: z.name })) });

    if (route === 'POST /api/auth/signup') {
      if (!this.signupLimiter.allow(ip)) throw new HttpError(429, 'too-many-attempts');
      const b = await body(req);
      const email = String(b.email ?? '').trim().toLowerCase();
      const password = String(b.password ?? '');
      const name = String(b.name ?? '').trim();
      const zone = String(b.zone ?? '');
      const kind = b.kind === 'family' ? 'family' : 'individual';
      if (!validEmail(email)) throw new HttpError(400, 'email-invalid');
      if (password.length < 10 || password.length > 200) throw new HttpError(400, 'password-length');
      if (name.length < 2 || name.length > 60) throw new HttpError(400, 'name-length');
      if (!this.state.community.zones.some((z) => z.id === zone)) throw new HttpError(400, 'zone-missing');
      if (this.userByEmail(email)) throw new HttpError(409, 'email-taken');
      const id = uid('u'), pid = uid('p');
      const count = (this.db.prepare('SELECT COUNT(*) n FROM users').get() as { n: number }).n;
      const admins = this.cfg.adminEmails ?? [];
      const isAdmin = admins.length ? admins.includes(email) : count === 0; // first account administers a new community
      const participant = { id: pid, name, kind: kind as 'family' | 'individual', zone, languages: Array.isArray(b.languages) ? (b.languages as string[]).filter((l) => l === 'en' || l === 'es') : ['en'], verified: false };
      const next: AppState = { ...this.state, community: { ...this.state.community, participants: [...this.state.community.participants, participant] }, members: isAdmin ? { ...this.state.members, [COORDINATOR]: [...(this.state.members[COORDINATOR] ?? []), { id, name, role: 'admin' }] } : this.state.members };
      let t = '';
      tx(this.db, () => {
        this.db.prepare('INSERT INTO users(id, email, name, pw, participant_id, is_admin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, email, name, hashPassword(password), pid, isAdmin ? 1 : 0, Date.now());
        saveDiff(this.db, this.state, next);
        t = createSession(this.db, id);
        audit(this.db, id, pid, 'signup', true);
      });
      this.state = next;
      this.replanAndBroadcast();
      setSession(res, t, this.secure(req));
      return json(res, 201, this.view(this.userByEmail(email)!));
    }
    if (route === 'POST /api/auth/login') {
      const b = await body(req);
      const email = String(b.email ?? '').trim().toLowerCase();
      if (!this.loginLimiter.allow(`${ip}|${email}`) || !this.accountLimiter.allow(email)) throw new HttpError(429, 'too-many-attempts');
      const row = this.db.prepare('SELECT pw, id FROM users WHERE email = ?').get(email) as { pw: string; id: string } | undefined;
      // same work whether or not the account exists
      const ok = row ? verifyPassword(String(b.password ?? ''), row.pw) : (verifyPassword('x', hashPassword('y')), false);
      audit(this.db, row?.id ?? null, null, 'login', ok);
      if (!ok || !row) throw new HttpError(401, 'wrong-email-or-password');
      setSession(res, createSession(this.db, row.id), this.secure(req));
      return json(res, 200, this.view(this.userByEmail(email)!));
    }
    if (route === 'POST /api/auth/logout') {
      if (cookieTok) deleteSession(this.db, cookieTok);
      res.setHeader('Set-Cookie', `relay_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${this.secure(req) ? '; Secure' : ''}`);
      return json(res, 200, { ok: true });
    }
    if (route === 'GET /api/share') {
      // public, read-only summary of one request (no names, no private text)
      const t = url.searchParams.get('t') ?? '';
      const row = this.db.prepare('SELECT goal_id FROM share_tokens WHERE token_hash = ?').get(sha256(t)) as { goal_id: string } | undefined;
      const g = row && this.state.community.goals.find((x) => x.id === row.goal_id);
      if (!g) throw new HttpError(404, 'not-found');
      const zone = this.state.community.zones.find((z) => z.id === g.zone)?.name;
      const got = (needId: string) => this.plan.allocations.filter((a) => a.needId === needId).reduce((n, a) => n + a.quantity, 0);
      const agreed = (needId: string) => this.state.locked.filter((a) => a.needId === needId).reduce((n, a) => n + a.quantity, 0);
      return json(res, 200, { title: g.title, zone, needs: g.needs.map((n) => ({ label: n.label, fn: n.fn, kind: n.kind, quantity: n.quantity, urgency: n.urgency, matched: got(n.id), agreed: agreed(n.id) })) });
    }

    // ----- everything below needs a session -----
    if (!user) throw new HttpError(401, 'sign-in-required');

    if (route === 'GET /api/state') return json(res, 200, this.view(user));
    if (route === 'GET /api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(`data: ${JSON.stringify({ version: this.version })}\n\n`);
      this.clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
      req.on('close', () => { clearInterval(ping); this.clients.delete(res); });
      return;
    }
    if (route === 'POST /api/action') {
      if (!this.actionLimiter.allow(user.id)) throw new HttpError(429, 'slow-down');
      const b = await body(req, 3_000_000);
      const actingAs = String(b.actingAs ?? '');
      const action = b.action as LiveAction;
      if (!action || typeof action !== 'object' || typeof action.type !== 'string') throw new HttpError(400, 'action-missing');
      const ctx = { state: this.state, plan: this.plan, user, identities: identitiesOf(this.state, user), codes: new Map<string, string>() };
      const pendingCodes: string[] = [];
      let result: unknown;
      try {
        const applied = applyLive(ctx, actingAs, action, {
          findUserByEmail: (e) => this.userByEmail(e),
          issueCode: (allocId) => pendingCodes.push(allocId),
          checkCode: (allocId, code) => this.checkCode(allocId, code),
        });
        assertConsistent(applied.state);
        const next = { ...applied.state, settings: { ...this.state.settings, policy: applied.state.settings.policy } };
        tx(this.db, () => {
          saveDiff(this.db, this.state, next);
          for (const id of pendingCodes) this.db.prepare('INSERT INTO handoff_codes(alloc_id, code, attempts, created_at) VALUES (?, ?, 0, ?) ON CONFLICT(alloc_id) DO UPDATE SET code = excluded.code, attempts = 0, created_at = excluded.created_at').run(id, newHandoffCode(), Date.now());
          audit(this.db, user.id, actingAs, action.type, true);
        });
        this.state = next;
        result = applied.result;
      } catch (e) {
        audit(this.db, user.id, actingAs, action.type, false, e instanceof HttpError ? e.code : 'error');
        throw e;
      }
      this.replanAndBroadcast();
      return json(res, 200, { result, ...this.view(user) });
    }
    if (route === 'POST /api/share') {
      const b = await body(req);
      const g = this.state.community.goals.find((x) => x.id === b.goalId);
      if (!g || !identitiesOf(this.state, user).has(g.requesterId)) throw new HttpError(403, 'forbidden');
      const t = token(18);
      this.db.prepare('INSERT INTO share_tokens(token_hash, goal_id, created_by, created_at) VALUES (?, ?, ?, ?)').run(sha256(t), g.id, user.id, Date.now());
      return json(res, 200, { token: t });
    }
    if (route === 'POST /api/extract') {
      const b = await body(req);
      const r = await extractRemote(String(b.text ?? '').slice(0, 4000));
      return json(res, r ? 200 : 501, r ?? { error: 'adaption-not-configured' });
    }
    if (route === 'GET /api/me/export') {
      // a person's own data, for download (privacy: right of access)
      const v = this.view(user);
      const mine = identitiesOf(this.state, user);
      return json(res, 200, {
        account: v.me, listings: this.state.community.listings.filter((l) => mine.has(l.ownerId)), requests: this.state.community.goals.filter((g) => mine.has(g.requesterId)),
        messages: v.state.messages.filter((m) => mine.has(m.from)), notices: v.state.notices,
      });
    }
    throw new HttpError(404, 'not-found');
  }

  private checkCode(allocId: string, code: string): boolean {
    const row = this.db.prepare('SELECT code, attempts FROM handoff_codes WHERE alloc_id = ?').get(allocId) as { code: string; attempts: number } | undefined;
    if (!row || row.attempts >= 5) return false; // 5 wrong tries locks the code; the recipient can re-issue by re-collecting
    const ok = row.code === String(code).trim();
    this.db.prepare(ok ? 'DELETE FROM handoff_codes WHERE alloc_id = ?' : 'UPDATE handoff_codes SET attempts = attempts + 1 WHERE alloc_id = ?').run(allocId);
    return ok;
  }

  private secure(req: IncomingMessage) { return this.cfg.secureCookies ?? req.headers['x-forwarded-proto'] === 'https'; }

  private static(_req: IncomingMessage, res: ServerResponse, url: URL) {
    const root = this.cfg.staticDir ? resolve(this.cfg.staticDir) : '';
    if (!root || !existsSync(root)) return json(res, 404, { error: 'no-static-build', hint: 'run npm run build' });
    let p = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!p.startsWith(root)) return json(res, 400, { error: 'bad-path' });
    if (!existsSync(p) || statSync(p).isDirectory()) p = join(root, 'index.html');
    const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.ico': 'image/x-icon' };
    const ext = extname(p);
    securityHeaders(res);
    res.writeHead(200, { 'Content-Type': types[ext] ?? 'application/octet-stream', 'Cache-Control': p.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
    res.end(readFileSync(p));
  }

  listen(port: number, host = '0.0.0.0'): Promise<Server> {
    const srv = createServer((req, res) => { void this.handle(req, res); });
    return new Promise((ok) => srv.listen(port, host, () => ok(srv)));
  }
  close() { for (const c of this.clients) c.end(); this.db.close(); }
}

function securityHeaders(res: ServerResponse) {
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
}
function json(res: ServerResponse, status: number, data: unknown) {
  securityHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function setSession(res: ServerResponse, t: string, secure: boolean) {
  res.setHeader('Set-Cookie', `relay_sid=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${secure ? '; Secure' : ''}`);
}
function parseCookies(h: string | undefined): Record<string, string> {
  return Object.fromEntries((h ?? '').split(';').map((p) => p.trim().split('=')).filter((x) => x.length === 2).map(([k, v]) => [k!, decodeURIComponent(v!)]));
}
function body(req: IncomingMessage, limit = 200_000): Promise<Record<string, unknown>> {
  return new Promise((ok, fail) => {
    let size = 0; const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => { size += c.length; if (size > limit) { fail(new HttpError(413, 'too-large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { ok(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { fail(new HttpError(400, 'bad-json')); } });
    req.on('error', fail);
  });
}

export { LOCKED_STATES };

/** A stable, meaningless label (e.g. "Household 3F2A") for someone whose name the viewer may not see. */
function pseudonym(p: { id: string; kind: string }): string {
  const tag = sha256(`relay-pseudonym|${p.id}`).slice(0, 4).toUpperCase();
  return `${p.kind === 'family' ? 'Household' : 'Neighbour'} ${tag}`;
}
