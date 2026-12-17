import { describe, expect, it } from 'vitest';
import { createCommunity } from '../../src/data/seed';
import { plan, POLICIES } from '../../src/engine/allocate';
import { metrics } from '../../src/engine/analytics';
import { findBottlenecks } from '../../src/engine/bottleneck';
import { checkMatch, commonWindow } from '../../src/engine/compat';
import { FlowGraph } from '../../src/engine/flow';
import { applyDisruption, replan } from '../../src/engine/replan';
import type { Community, PlanResult } from '../../src/engine/types';
import { community, goal, listing, need, SAT, van } from './helpers';

const units = (r: PlanResult, needId: string) => r.allocations.filter((a) => a.needId === needId).reduce((s, a) => s + a.quantity, 0);

function assertInvariants(c: Community, r: PlanResult) {
  // no over-allocation of any listing
  const used = new Map<string, number>();
  for (const a of r.allocations) used.set(a.listingId, (used.get(a.listingId) ?? 0) + a.quantity);
  for (const [id, q] of used) expect(q, `listing ${id}`).toBeLessThanOrEqual(c.listings.find((l) => l.id === id)!.quantity);
  // no need receives more than it asked for
  const met = new Map<string, number>();
  for (const a of r.allocations) met.set(a.needId, (met.get(a.needId) ?? 0) + a.quantity);
  for (const g of c.goals) for (const n of g.needs) expect(met.get(n.id) ?? 0).toBeLessThanOrEqual(n.quantity);
  // every allocation is compatible
  for (const a of r.allocations) {
    const l = c.listings.find((x) => x.id === a.listingId)!;
    const g = c.goals.find((x) => x.id === a.goalId)!;
    expect(checkMatch(c, g.needs.find((x) => x.id === a.needId)!, g, l).compatibleItem).toBe(true);
  }
  // volunteers: never two trips in the same hour, never over maxTrips, never over capacity
  const slots = new Set<string>();
  const trips = new Map<string, number>();
  for (const t of r.trips) {
    const key = `${t.transportId}@${t.window.day}:${t.window.start}`;
    expect(slots.has(key), key).toBe(false);
    slots.add(key);
    trips.set(t.transportId, (trips.get(t.transportId) ?? 0) + 1);
    const v = c.transport.find((x) => x.id === t.transportId)!;
    expect(v.status).toBe('active');
    expect(t.load).toBeLessThanOrEqual(v.capacity);
  }
  for (const [id, k] of trips) expect(k).toBeLessThanOrEqual(c.transport.find((x) => x.id === id)!.maxTrips);
  // every volunteer-routed allocation (not at risk) has a trip
  for (const a of r.allocations) if (a.route === 'volunteer' && !r.atRisk.includes(a.id)) expect(a.tripId, a.id).toBeTruthy();
}

describe('compatibility (hard constraints beat text similarity)', () => {
  it('rejects a stereo microscope for a 400× need even when the description sounds right', () => {
    const l = listing('microscope-stereo', 4, { title: 'Microscopes for cells biology class 400x cells', description: 'microscopes cells microscope' });
    const n = need('microscopy', 2, { requires: { magnification400: true }, label: 'microscopes for cells' });
    const g = goal('g', [n], { text: 'microscopes to look at cells' });
    const r = checkMatch(community([l], [g]), g.needs[0]!, g, l);
    expect(r.eligible).toBe(false);
    expect(r.blockerKind).toBe('item');
  });
  it('library computer access is not a substitute when the computer is needed at home', () => {
    const l = listing('library-computer', 5, { mode: 'service', windows: [SAT] });
    const atHome = goal('g1', [need('computing', 1, { requires: { home: true } })]);
    const anywhere = goal('g2', [need('computing', 1, { requires: { keyboard: true } })], { zone: 'a' });
    const c = community([l], [atHome, anywhere]);
    expect(checkMatch(c, atHome.needs[0]!, atHome, l).eligible).toBe(false);
    const ok = checkMatch(c, anywhere.needs[0]!, anywhere, l);
    expect(ok.eligible).toBe(true);
    // a generic "any computer" need accepts it, but scores it below a real laptop
    const laptop = listing('laptop', 1);
    expect(checkMatch(c, anywhere.needs[0]!, anywhere, laptop).score).toBeGreaterThan(ok.score);
    const wantsLaptop = goal('g3', [need('computing', 1, { kind: 'laptop' })], { zone: 'a' });
    expect(checkMatch(c, wantsLaptop.needs[0]!, wantsLaptop, l).substitute).toBe(true);
  });
  it('a loan does not satisfy a need for something to keep', () => {
    const l = listing('laptop', 1, { mode: 'lend', lendDays: 30 });
    const g = goal('g', [need('computing', 1, { requires: { permanent: true } })]);
    expect(checkMatch(community([l], [g]), g.needs[0]!, g, l).eligible).toBe(false);
  });
  it('sizes must match exactly', () => {
    const l = listing('winter-coat', 1, { attributes: { size: 'adult-L' } });
    const g = goal('g', [need('coat', 1, { requires: { size: 'youth-S' } })]);
    expect(checkMatch(community([l], [g]), g.needs[0]!, g, l).eligible).toBe(false);
  });
  it('respects declined substitutes and exact-only requests', () => {
    const l = listing('chromebook', 1);
    const declined = goal('g1', [need('computing', 1, { kind: 'laptop', declinedKinds: ['chromebook'] })]);
    const exactOnly = goal('g2', [need('computing', 1, { kind: 'laptop', acceptSubstitutes: false })]);
    const c = community([l], [declined, exactOnly]);
    expect(checkMatch(c, declined.needs[0]!, declined, l).blockerKind).toBe('declined');
    expect(checkMatch(c, exactOnly.needs[0]!, exactOnly, l).eligible).toBe(false);
  });
  it('respects donor restrictions', () => {
    const l = listing('desk', 1, { restrictions: ['organizations-only'] });
    const g = goal('g', [need('desk', 1)], { requesterId: 'person' });
    expect(checkMatch(community([l], [g]), g.needs[0]!, g, l).blockerKind).toBe('restriction');
  });
  it('detects conflicting availability', () => {
    expect(commonWindow([{ day: 1, start: 9, end: 12 }], [{ day: 1, start: 12, end: 15 }])).toBeNull();
    expect(commonWindow([{ day: 1, start: 9, end: 13 }], [{ day: 1, start: 12, end: 15 }])).toEqual({ day: 1, start: 12, end: 13 });
    const l = listing('desk', 1, { windows: [{ day: 0, start: 9, end: 10 }], canDeliver: true });
    const g = goal('g', [need('desk', 1)], { windows: [{ day: 3, start: 18, end: 20 }] });
    const r = checkMatch(community([l], [g]), g.needs[0]!, g, l);
    expect(r.eligible).toBe(false);
    expect(['schedule', 'transport']).toContain(r.blockerKind);
  });
});

describe('allocation', () => {
  it('handles an empty inventory', () => {
    const c = community([], [goal('g', [need('desk', 2)])]);
    const r = plan(c);
    expect(r.allocations).toHaveLength(0);
    expect(r.unmet[0]!.reason).toBe('no-compatible-supply');
  });
  it('fills partially when quantity is insufficient and explains why', () => {
    const c = community([listing('chair', 3)], [goal('g', [need('seating', 5, { id: 'ch' })])]);
    const r = plan(c);
    expect(units(r, 'ch')).toBe(3);
    expect(r.unmet[0]).toMatchObject({ needId: 'ch', missing: 2, reason: 'all-compatible-taken' });
  });
  it('shares scarce supply instead of giving everything to the first request (vs FCFS)', () => {
    const c = community([listing('laptop', 4)], [
      goal('first', [need('computing', 4, { id: 'n1' })], { createdAt: 1 }),
      goal('second', [need('computing', 4, { id: 'n2' })], { createdAt: 2 }),
    ]);
    const fair = plan(c);
    expect([units(fair, 'n1'), units(fair, 'n2')]).toEqual([2, 2]);
    const fcfs = plan(c, { method: 'fcfs' });
    expect([units(fcfs, 'n1'), units(fcfs, 'n2')]).toEqual([4, 0]);
    expect(metrics(c, fair).jain).toBeGreaterThan(metrics(c, fcfs).jain);
  });
  it('the "most items moved" policy is allowed to be unfair — the policy is inspectable', () => {
    const c = community([listing('laptop', 4)], [
      goal('first', [need('computing', 4, { id: 'n1' })]),
      goal('second', [need('computing', 4, { id: 'n2' })]),
    ]);
    const r = plan(c, { policy: POLICIES.volume });
    expect(units(r, 'n1') + units(r, 'n2')).toBe(4);
  });
  it('does not allocate a dependent item when its dependency cannot be met', () => {
    const c = community([listing('charger', 1, { attributes: { connector: 'usb-c' } })], [
      goal('g', [need('computing', 1, { id: 'pc', kind: 'laptop' }), need('charging', 1, { id: 'chg', dependsOn: ['pc'] })]),
    ]);
    const r = plan(c);
    expect(units(r, 'chg')).toBe(0);
    expect(r.unmet.find((u) => u.needId === 'chg')!.reason).toBe('dependency-unmet');
  });
  it('books a volunteer when nobody else can move the item, and reports a transport shortage otherwise', () => {
    const l = listing('desk', 2, { canDeliver: false });
    const g = goal('g', [need('desk', 2, { id: 'd' })]);
    const none = plan(community([l], [g]));
    expect(units(none, 'd')).toBe(0);
    expect(none.unmet[0]!.reason).toBe('transport-unavailable');
    const withVan = plan(community([l], [g], [van('v1')]));
    expect(units(withVan, 'd')).toBe(2);
    expect(withVan.allocations[0]!.route).toBe('volunteer');
    expect(withVan.trips).toHaveLength(1); // consolidated: 2 desks (12 units) fit one van
  });
  it('splits trips by vehicle capacity and never double-books a volunteer', () => {
    const l = listing('twin-bed', 3, { canDeliver: false });
    const g = goal('g', [need('sleeping', 3, { id: 'b' })]);
    const c = community([l], [g], [van('car', { vehicle: 'car', capacity: 8, maxTrips: 5 }), van('suv', { vehicle: 'suv', capacity: 14, maxTrips: 1 })]);
    const r = plan(c);
    // a bed (volume 10) never fits a car; the SUV can take one bed in one trip
    expect(units(r, 'b')).toBe(1);
    assertInvariants(c, r);
  });
  it('only ever proposes; substitutes need approval', () => {
    const c = createCommunity();
    const r = plan(c);
    expect(r.allocations.every((a) => a.state === 'proposed')).toBe(true);
    expect(r.allocations.filter((a) => a.substitute).every((a) => !a.approved)).toBe(true);
  });
  it('is deterministic', () => {
    const a = plan(createCommunity());
    const b = plan(createCommunity());
    expect(a.allocations.map((x) => [x.id, x.quantity, x.transportId])).toEqual(b.allocations.map((x) => [x.id, x.quantity, x.transportId]));
  });
  it.each(['relay', 'fcfs', 'nearest', 'manual'] as const)('%s keeps every invariant on the demo community', (method) => {
    const c = createCommunity();
    assertInvariants(c, plan(c, { method }));
  });
});

describe('replanning', () => {
  it('keeps confirmed allocations and re-books transport when a volunteer cancels', () => {
    const c = createCommunity();
    const before = plan(c);
    const confirmed: PlanResult = { ...before, allocations: before.allocations.map((a) => (a.goalId === 'goal-famA' ? { ...a, state: 'confirmed' } : a)) };
    const bed = confirmed.allocations.find((a) => a.needId === 'famA-beds' && a.route === 'volunteer')!;
    const c2 = applyDisruption(c, { type: 'cancel-transport', transportId: bed.transportId! });
    const { after, diff } = replan(c2, confirmed);
    const kept = after.allocations.find((a) => a.id === bed.id)!;
    expect(kept.state).toBe('confirmed');
    expect(kept.transportId).not.toBe(bed.transportId);
    expect(diff.rerouted.map((x) => x.after.id)).toContain(bed.id);
    for (const a of confirmed.allocations.filter((x) => x.state === 'confirmed')) expect(after.allocations.some((x) => x.id === a.id)).toBe(true);
    assertInvariants(c2, after);
  });
  it('marks a confirmed allocation broken when its item is withdrawn, and finds a replacement', () => {
    const c = community([listing('chair', 2, { id: 'A', createdAt: 1 }), listing('chair', 2, { id: 'B', createdAt: 2 })], [goal('g', [need('seating', 2, { id: 's' })])]);
    const before = plan(c);
    const used = before.allocations[0]!;
    const confirmed: PlanResult = { ...before, allocations: before.allocations.map((a) => ({ ...a, state: 'confirmed' })) };
    const { after, diff } = replan(applyDisruption(c, { type: 'withdraw-listing', listingId: used.listingId }), confirmed);
    expect(diff.broken.map((a) => a.id)).toContain(used.id);
    expect(units(after, 's')).toBe(2);
  });
  it('flags a confirmed allocation at risk when no driver remains', () => {
    const c = community([listing('desk', 1, { canDeliver: false })], [goal('g', [need('desk', 1)])], [van('v')]);
    const before = plan(c);
    const confirmed: PlanResult = { ...before, allocations: before.allocations.map((a) => ({ ...a, state: 'confirmed' })) };
    const { diff } = replan(applyDisruption(c, { type: 'cancel-transport', transportId: 'v' }), confirmed);
    expect(diff.atRisk).toHaveLength(1);
  });
});

describe('bottlenecks', () => {
  it('finds the missing driver and measures its effect with the real allocator', () => {
    const c = community([listing('desk', 4, { canDeliver: false })], [goal('g1', [need('desk', 2)]), goal('g2', [need('desk', 2)])]);
    const res = findBottlenecks(c);
    const top = res[0]!;
    expect(top.intervention.kind).toBe('volunteer');
    expect(top.goalsCompletedGain).toBe(2);
    // the projection equals an actual run with the intervention applied
    expect(top.after.goalsComplete).toBe(2);
  });
});

describe('min-cost flow optimality', () => {
  it('matches brute force on random assignment problems', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let trial = 0; trial < 40; trial++) {
      const n = 2 + (trial % 4);
      const v = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(rnd() * 21) - 5));
      const g = new FlowGraph();
      const s = g.addNode(), t = g.addNode();
      const L = v.map(() => g.addNode()), R = v.map(() => g.addNode());
      L.forEach((x) => g.addArc(s, x, 1, 0));
      R.forEach((x) => g.addArc(x, t, 1, 0));
      v.forEach((row, i) => row.forEach((val, j) => g.addArc(L[i]!, R[j]!, 1, -val)));
      const best = -g.run(s, t).cost;
      // brute force over partial matchings
      let brute = 0;
      const rec = (i: number, used: number, acc: number) => {
        if (i === n) { brute = Math.max(brute, acc); return; }
        rec(i + 1, used, acc);
        for (let j = 0; j < n; j++) if (!(used & (1 << j))) rec(i + 1, used | (1 << j), acc + v[i]![j]!);
      };
      rec(0, 0, 0);
      expect(best).toBe(brute);
    }
  });
});
