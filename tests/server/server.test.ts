import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Relay } from '../../server/app';
import type { Goal, Listing } from '../../src/engine/types';

const SAT = [{ day: 5, start: 9, end: 13 }];
let dir: string, relay: Relay, srv: Server, base: string;

class Client {
  cookie = '';
  constructor(public name: string) {}
  async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(base + path, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-relay-client': '1', ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0]!;
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data: data as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  }
  signup(email: string, zone = 'oldtown', kind = 'individual') { return this.req('POST', '/api/auth/signup', { email, password: 'correct horse battery', name: this.name, zone, kind }); }
  act(actingAs: string, action: unknown) { return this.req('POST', '/api/action', { actingAs, action }); }
  state() { return this.req('GET', '/api/state'); }
}

const listing = (ownerId: string, quantity = 1, extra: Partial<Listing> = {}): Partial<Listing> => ({
  ownerId, title: 'Laptop in good shape', description: 'Works well', kind: 'laptop', attributes: {}, quantity, condition: 'good', mode: 'donate',
  zone: 'oldtown', windows: SAT, canDeliver: true, deliveryRangeKm: 30, restrictions: [], ...extra,
});
const goal = (requesterId: string, quantity = 1, extra: Partial<Goal> = {}): Partial<Goal> => ({
  requesterId, title: 'Computer for homework', text: 'We live at 42 Elm Street and need a laptop', keepText: true, zone: 'oldtown', windows: SAT, canPickUp: true, pickupRangeKm: 10,
  needs: [{ id: 'n1', goalId: '', fn: 'computing', kind: 'laptop', label: 'A laptop', quantity, urgency: 3, requires: { home: true }, prefers: {}, acceptSubstitutes: false, dependsOn: [], essential: true }],
  ...extra,
});

const alice = new Client('Alice'), bob = new Client('Bob'), carol = new Client('Carol');
let A = '', B = '', C = '';

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'relay-test-'));
  relay = new Relay({ dbPath: join(dir, 'relay.db') });
  srv = await relay.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  A = (await alice.signup('alice@example.test')).data.me.participantId;
  B = (await bob.signup('bob@example.test', 'oldtown', 'family')).data.me.participantId;
  C = (await carol.signup('carol@example.test')).data.me.participantId;
});
afterAll(() => { srv.close(); relay.close(); rmSync(dir, { recursive: true, force: true }); });

describe('accounts and sessions', () => {
  it('the first account administers the community; others do not', async () => {
    const a = (await alice.state()).data.me, b = (await bob.state()).data.me;
    expect(a.isAdmin).toBe(true);
    expect(a.identities.map((x: { id: string }) => x.id)).toContain('corps');
    expect(b.isAdmin).toBe(false);
  });
  it('rejects bad passwords, duplicate emails and anonymous access', async () => {
    const x = new Client('Xavier');
    expect((await x.req('POST', '/api/auth/login', { email: 'alice@example.test', password: 'wrong password!!' })).status).toBe(401);
    expect((await x.signup('alice@example.test')).status).toBe(409);
    expect((await x.req('POST', '/api/auth/signup', { email: 'y@example.test', password: 'short', name: 'Y', zone: 'oldtown' })).status).toBe(400);
    expect((await x.state()).status).toBe(401);
  });
  it('requires the CSRF header on every mutation', async () => {
    const r = await alice.req('POST', '/api/action', { actingAs: A, action: { type: 'add-listing', listing: listing(A) } }, { 'x-relay-client': '0' });
    expect(r.status).toBe(403);
    expect(r.data.error).toBe('csrf');
  });
  it('rate-limits repeated login attempts', async () => {
    const x = new Client('X');
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await x.req('POST', '/api/auth/login', { email: 'carol@example.test', password: 'nope nope nope' })).status;
    expect(last).toBe(429);
  });
  it('a forged X-Forwarded-For header does not get around the login limit', async () => {
    const x = new Client('X2');
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await x.req('POST', '/api/auth/login', { email: 'bob@example.test', password: 'nope nope nope' }, { 'x-forwarded-for': `203.0.113.${i}` })).status;
    expect(last).toBe(429);
  });
});

describe('two people in one exchange', () => {
  let listingId = '', goalId = '', allocId = '';
  it('a listing from one account and a request from another produce a shared plan', async () => {
    listingId = (await alice.act(A, { type: 'add-listing', listing: listing(A, 3) })).data.result[0];
    const r = await bob.act(B, { type: 'add-goal', goal: goal(B, 2) });
    expect(r.status).toBe(200);
    goalId = r.data.result;
    const seenByAlice = (await alice.state()).data;
    const alloc = seenByAlice.plan.allocations.find((a: { goalId: string }) => a.goalId === goalId);
    expect(alloc).toBeTruthy();
    expect(alloc.listingId).toBe(listingId);
    expect(alloc.state).toBe('proposed');
    allocId = alloc.id;
    expect(seenByAlice.version).toBe((await bob.state()).data.version);
  });
  it('server-side validation rejects bad input and ids are issued by the server', async () => {
    expect((await alice.act(A, { type: 'add-listing', listing: listing(A, 0) })).status).toBe(400);
    expect((await alice.act(A, { type: 'add-listing', listing: { ...listing(A), kind: 'not-a-kind' } })).status).toBe(400);
    expect((await alice.act(A, { type: 'add-listing', listing: { ...listing(A), photo: 'javascript:alert(1)' } })).status).toBe(400);
    // a client may propose an id, but never take one that already exists
    const r1 = await alice.act(A, { type: 'add-listing', listing: { ...listing(A), id: 'l-proposed-by-client' } });
    const r2 = await alice.act(A, { type: 'add-listing', listing: { ...listing(A), id: 'l-proposed-by-client' } });
    expect(r1.data.result[0]).toBe('l-proposed-by-client');
    expect(r2.data.result[0]).not.toBe('l-proposed-by-client');
    expect((await alice.act(A, { type: 'add-listing', listing: { ...listing(A), id: '../../etc' } })).data.result[0]).not.toBe('../../etc');
  });
  it('nobody can act as someone else', async () => {
    expect((await carol.act(B, { type: 'advance', alloc: { id: allocId }, to: 'reserved', by: B })).status).toBe(403);
    expect((await carol.act(A, { type: 'add-listing', listing: listing(A) })).status).toBe(403);
    expect((await carol.act(C, { type: 'add-listing', listing: listing(A) })).status).toBe(403);
  });
  it('private words are redacted on the server and hidden from people outside the exchange', async () => {
    const g = (await bob.state()).data.state.community.goals.find((x: Goal) => x.id === goalId);
    expect(g.text).not.toContain('Elm Street');
    expect(g.text).toContain('[removed]');
    const forCarol = (await carol.state()).data.state.community.goals.find((x: Goal) => x.id === goalId);
    expect(forCarol.text).toBe('');
    // Alice is a community coordinator (first account) and may see it to help; a plain donor may not until agreed
    const dora = new Client('Dora');
    const D = (await dora.signup('dora@example.test')).data.me.participantId;
    expect(D).toBeTruthy();
    expect((await dora.state()).data.state.community.goals.find((x: Goal) => x.id === goalId).text).toBe('');
    // the person asking for help is not named to outsiders in the data itself, only to themselves and coordinators
    const nameFor = async (cl: Client) => (await cl.state()).data.state.community.participants.find((p: { id: string }) => p.id === B).name;
    expect(await nameFor(bob)).toBe('Bob');
    expect(await nameFor(alice)).toBe('Bob');
    const outsider = await nameFor(dora);
    expect(outsider).not.toContain('Bob');
    expect(outsider).toMatch(/^(Household|Neighbour) [0-9A-F]{4}$/);
    expect(await nameFor(carol)).toBe(outsider); // stable: the same label for everyone
  });
  it('two simultaneous reservations of the same match: exactly one succeeds', async () => {
    const [r1, r2] = await Promise.all([
      bob.act(B, { type: 'advance', alloc: { id: allocId }, to: 'reserved', by: B }),
      bob.act(B, { type: 'advance', alloc: { id: allocId }, to: 'reserved', by: B }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    const s = (await alice.state()).data.state;
    expect(s.locked.filter((a: { id: string }) => a.id === allocId)).toHaveLength(1);
    // after agreement the donor may see the (redacted) words
    expect(s.community.goals.find((x: Goal) => x.id === goalId).text).toContain('[removed]');
  });
  it('a stale match for an item already promised elsewhere is refused', async () => {
    const cg = (await carol.act(C, { type: 'add-goal', goal: goal(C, 3) })).data.result;
    const st = (await carol.state()).data;
    const need = st.state.community.goals.find((g: Goal) => g.id === cg).needs[0].id;
    // Carol tries to reserve 3 laptops from a listing of 3 where 2 are already reserved
    const r = await carol.act(C, { type: 'advance', alloc: { id: `${listingId}>${need}`, quantity: 3 }, to: 'reserved', by: C });
    if (r.status === 200) {
      // if the plan proposed it, it can only be for the 1 remaining unit
      const mine = r.data.state.locked.find((a: { needId: string }) => a.needId === need);
      expect(mine.quantity).toBeLessThanOrEqual(1);
    } else expect(r.status).toBe(409);
    const s = (await alice.state()).data.state;
    const total = s.locked.filter((a: { listingId: string }) => a.listingId === listingId).reduce((n: number, a: { quantity: number }) => n + a.quantity, 0);
    expect(total).toBeLessThanOrEqual(3);
  });
  it('inventory cannot drop below what is already promised', async () => {
    const r = await alice.act(A, { type: 'update-listing', id: listingId, patch: { quantity: 1 } });
    expect(r.status).toBe(409);
    expect(r.data.error).toBe('inconsistent');
  });
  it('messages are visible only to people in the exchange', async () => {
    expect((await bob.act(B, { type: 'message', message: { thread: allocId, text: 'Thank you! Saturday works.' } })).status).toBe(200);
    expect((await alice.state()).data.state.messages.some((m: { text: string }) => m.text.includes('Saturday'))).toBe(true);
    expect((await carol.state()).data.state.messages.some((m: { text: string }) => m.text.includes('Saturday'))).toBe(false);
    expect((await carol.act(C, { type: 'message', message: { thread: allocId, text: 'hi' } })).status).toBe(403);
    // the donor is notified
    expect((await alice.state()).data.state.notices.some((n: { code: string }) => n.code === 'msg.new')).toBe(true);
  });
  it('each step belongs to the right person, and delivery needs the recipient’s one-time code', async () => {
    expect((await bob.act(B, { type: 'advance', alloc: { id: allocId }, to: 'confirmed', by: B })).status).toBe(403);
    expect((await alice.act(A, { type: 'advance', alloc: { id: allocId }, to: 'confirmed', by: A })).status).toBe(200);
    expect((await alice.act(A, { type: 'advance', alloc: { id: allocId }, to: 'collected', by: A })).status).toBe(200);
    const code = (await bob.state()).data.codes[allocId];
    expect(code).toMatch(/^\d{6}$/);
    expect((await alice.state()).data.codes[allocId]).toBeUndefined();
    const wrong = code === '000000' ? '111111' : '000000';
    expect((await alice.act(A, { type: 'advance', alloc: { id: allocId }, to: 'delivered', by: A, code: wrong })).status).toBe(422);
    expect((await alice.act(A, { type: 'advance', alloc: { id: allocId }, to: 'delivered', by: A, code })).status).toBe(200);
    expect((await bob.act(B, { type: 'advance', alloc: { id: allocId }, to: 'completed', by: B })).status).toBe(200);
    expect((await bob.act(B, { type: 'advance', alloc: { id: allocId }, to: 'completed', by: B })).status).toBe(409);
  });
  it('a handoff code locks after 5 wrong tries, even against the right code', () => {
    const r = relay as unknown as { db: { prepare: (q: string) => { run: (...a: unknown[]) => void } }; checkCode: (id: string, c: string) => boolean };
    r.db.prepare('INSERT INTO handoff_codes(alloc_id, code, attempts, created_at) VALUES (?, ?, 0, ?)').run('lock-test', '424242', Date.now());
    for (let i = 0; i < 5; i++) expect(r.checkCode('lock-test', '000000')).toBe(false);
    expect(r.checkCode('lock-test', '424242')).toBe(false);
    r.db.prepare('INSERT INTO handoff_codes(alloc_id, code, attempts, created_at) VALUES (?, ?, 0, ?)').run('ok-test', '515151', Date.now());
    expect(r.checkCode('ok-test', '515151')).toBe(true);
    expect(r.checkCode('ok-test', '515151')).toBe(false); // one-time
  });
  it('a share link shows needs and progress without names or private words', async () => {
    const t = (await bob.req('POST', '/api/share', { goalId })).data.token;
    expect((await carol.req('POST', '/api/share', { goalId })).status).toBe(403);
    const pub = await new Client('anon').req('GET', `/api/share?t=${t}`);
    expect(pub.status).toBe(200);
    expect(JSON.stringify(pub.data)).not.toContain('Bob');
    expect(JSON.stringify(pub.data)).not.toContain('removed');
    expect(pub.data.needs[0].agreed).toBe(2);
  });
});

describe('organisations, moderation and administration', () => {
  let org = '';
  it('an organisation has members with roles', async () => {
    org = (await carol.act(C, { type: 'create-org', name: 'Lakeside School', kind: 'school', zone: 'oldtown', languages: ['en'] })).data.result;
    expect((await carol.act(C, { type: 'add-member', orgId: org, email: 'bob@example.test', role: 'viewer' })).status).toBe(200);
    expect((await bob.state()).data.me.identities.some((i: { id: string; role: string }) => i.id === org && i.role === 'viewer')).toBe(true);
    // a viewer cannot list for the organisation, an editor can
    expect((await bob.act(org, { type: 'add-listing', listing: listing(org) })).status).toBe(403);
    expect((await bob.act(org, { type: 'members', orgId: org, members: [] })).status).toBe(403);
    const members = (await carol.state()).data.state.members[org].map((m: { id: string; role: string }) => (m.role === 'viewer' ? { ...m, role: 'editor' } : m));
    expect((await carol.act(org, { type: 'members', orgId: org, members })).status).toBe(200);
    expect((await bob.act(org, { type: 'add-listing', listing: listing(org) })).status).toBe(200);
  });
  it('verification is requested by the organisation and decided only by coordinators', async () => {
    expect((await carol.act(org, { type: 'request-verification', request: { orgId: org, note: 'We are a public school, district #12.' } })).status).toBe(200);
    const vr = (await alice.state()).data.state.verifications.find((v: { orgId: string }) => v.orgId === org);
    expect((await carol.act(org, { type: 'decide-verification', id: vr.id, status: 'approved', note: '' })).status).toBe(403);
    expect((await alice.act('corps', { type: 'decide-verification', id: vr.id, status: 'approved', note: 'Checked district list' })).status).toBe(200);
    expect((await carol.state()).data.state.community.participants.find((p: { id: string }) => p.id === org).verified).toBe(true);
  });
  it('business cost inputs: admin-only to change, visible only to the organisation', async () => {
    const profile = { sites: [{ id: 'main', name: 'Main building', zone: 'oldtown' }], disposalCentsPerUnit: 1250, storageCentsPerUnitMonth: 100, monthsStored: 2, kgPerUnit: 3, updatedAt: 0 };
    expect((await bob.act(org, { type: 'set-business', orgId: org, profile })).status).toBe(403); // editor, not admin
    expect((await carol.act(org, { type: 'set-business', orgId: org, profile: { ...profile, sites: [{ id: 'x', name: 'Bad', zone: 'nowhere' }] } })).status).toBe(400);
    expect((await carol.act(C, { type: 'set-business', orgId: C, profile })).status).toBe(400); // a person is not an organisation
    expect((await carol.act(org, { type: 'set-business', orgId: org, profile: { ...profile, disposalCentsPerUnit: 12.7 } })).status).toBe(200);
    expect((await carol.state()).data.state.business[org].disposalCentsPerUnit).toBe(13); // integer cents
    expect((await alice.state()).data.state.business[org]).toBeUndefined(); // not even the coordinator
    // malformed input is a clean 400, never a server error
    expect((await carol.act(org, { type: 'set-business', orgId: org, profile: null })).status).toBe(400);
    expect((await carol.act(org, { type: 'set-business', orgId: org, profile: { ...profile, sites: [null] } })).status).toBe(400);
  });
  it('the planning policy accepts only known fields', async () => {
    const before = (await alice.state()).data.state.policy;
    expect((await alice.act('corps', { type: 'set-policy', policy: null })).status).toBe(400);
    expect((await alice.act('corps', { type: 'set-policy', policy: { ...before, id: 'custom', junk: 'x'.repeat(5000), coverageBonus: 1e9 } })).status).toBe(200);
    const after = (await alice.state()).data.state.policy;
    expect(after.junk).toBeUndefined();
    expect(after.coverageBonus).toBe(100);
    expect((await alice.act('corps', { type: 'set-policy', policy: before })).status).toBe(200);
  });
  it('reports are moderated by coordinators only', async () => {
    const target = (await alice.act(A, { type: 'add-listing', listing: listing(A) })).data.result[0];
    expect((await carol.act(C, { type: 'report', report: { targetType: 'listing', targetId: target, reason: 'scam', note: '' } })).status).toBe(200);
    const rep = (await alice.state()).data.state.reports.find((r: { targetId: string }) => r.targetId === target);
    expect((await bob.state()).data.state.reports.some((r: { id: string }) => r.id === rep.id)).toBe(false);
    expect((await carol.act(C, { type: 'moderate', reportId: rep.id, status: 'removed' })).status).toBe(403);
    expect((await alice.act('corps', { type: 'moderate', reportId: rep.id, status: 'removed' })).status).toBe(200);
    expect((await carol.state()).data.state.community.listings.some((l: Listing) => l.id === target)).toBe(false);
  });
  it('demo-only actions are refused in live mode', async () => {
    expect((await alice.act('corps', { type: 'reset' })).status).toBe(403);
    expect((await alice.act('corps', { type: 'replace', state: {} })).status).toBe(403);
  });
  it('a volunteer driver cancelling triggers a replan that keeps agreements and notifies people', async () => {
    const lid = (await alice.act(A, { type: 'add-listing', listing: listing(A, 1, { kind: 'desk', title: 'Sturdy desk', canDeliver: false, deliveryRangeKm: 0, zone: 'east' }) })).data.result[0];
    const vid = (await carol.act(C, { type: 'add-transport', offer: { ownerId: C, vehicle: 'van', zone: 'oldtown', rangeKm: 40, windows: SAT, maxTrips: 3 } })).data.result;
    const gid = (await bob.act(B, { type: 'add-goal', goal: { ...goal(B), title: 'Desk for studying', canPickUp: false, needs: [{ id: 'd', goalId: '', fn: 'desk', kind: 'desk', label: 'A desk', quantity: 1, urgency: 2, requires: {}, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true }] } })).data.result;
    const st = (await bob.state()).data;
    const al = st.plan.allocations.find((a: { goalId: string }) => a.goalId === gid);
    expect(al).toBeTruthy();
    expect(al.listingId).toBe(lid);
    expect(al.transportId).toBe(vid);
    expect((await bob.act(B, { type: 'advance', alloc: { id: al.id }, to: 'reserved', by: B })).status).toBe(200);
    expect((await bob.act(B, { type: 'disrupt', disruption: { type: 'cancel-transport', transportId: vid }, label: 'x' })).status).toBe(403);
    const r = await carol.act(C, { type: 'disrupt', disruption: { type: 'cancel-transport', transportId: vid }, label: 'Carol cancelled' });
    expect(r.status).toBe(200);
    expect(r.data.state.locked.some((a: { id: string }) => a.id === al.id)).toBe(true); // agreement kept (now at risk, not dropped)
    expect((await bob.state()).data.state.notices.some((n: { code: string }) => n.code.startsWith('replan.'))).toBe(true);
  });
});

describe('persistence', () => {
  it('everything survives a restart', async () => {
    const before = (await alice.state()).data.state;
    srv.close(); relay.close();
    relay = new Relay({ dbPath: join(dir, 'relay.db') });
    srv = await relay.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const after = (await alice.state()).data.state; // the session cookie is still valid
    expect(after.community.listings.length).toBe(before.community.listings.length);
    expect(after.locked).toEqual(before.locked);
    expect(after.messages.length).toBe(before.messages.length);
  });
});
