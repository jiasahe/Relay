/**
 * Dynamic replanning. A disruption (volunteer cancels, listing withdrawn, quantity drops,
 * new urgent request) is applied to the community, then the plan is rebuilt:
 *  - allocations a person already reserved/confirmed are LOCKED (their items stay theirs);
 *  - locked allocations that lost their driver get first claim on the remaining volunteers;
 *  - previous proposals get a stability bonus so the plan changes as little as possible.
 * The diff says exactly what changed and why.
 */
import { plan, type PlanOptions } from './allocate';
import { LOCKED_STATES, type Allocation, type Community, type Goal, type Listing, type PlanResult } from './types';

export type Disruption =
  | { type: 'cancel-transport'; transportId: string }
  | { type: 'withdraw-listing'; listingId: string }
  | { type: 'reduce-quantity'; listingId: string; quantity: number }
  | { type: 'add-listing'; listing: Listing }
  | { type: 'add-goal'; goal: Goal };

export function applyDisruption(c: Community, d: Disruption): Community {
  const next: Community = structuredClone(c);
  switch (d.type) {
    case 'cancel-transport': next.transport = next.transport.map((t) => (t.id === d.transportId ? { ...t, status: 'cancelled' } : t)); break;
    case 'withdraw-listing': next.listings = next.listings.map((l) => (l.id === d.listingId ? { ...l, status: 'removed' } : l)); break;
    case 'reduce-quantity': next.listings = next.listings.map((l) => (l.id === d.listingId ? { ...l, quantity: Math.max(0, d.quantity) } : l)); break;
    case 'add-listing': next.listings.push(d.listing); break;
    case 'add-goal': next.goals.push(d.goal); break;
  }
  return next;
}

export interface PlanDiff {
  kept: Allocation[];
  /** Same need, different source or quantity. */
  changed: Array<{ before: Allocation; after: Allocation }>;
  added: Allocation[];
  removed: Allocation[];
  /** Same allocation, different volunteer/trip. */
  rerouted: Array<{ before: Allocation; after: Allocation }>;
  /** Locked allocations still reserved but without transport now. */
  atRisk: Allocation[];
  broken: Allocation[];
  unitsBefore: number;
  unitsAfter: number;
  /** Number of allocations that are different in any way (0 = nothing moved). */
  disruption: number;
}

export function diffPlans(before: PlanResult, after: PlanResult): PlanDiff {
  const b = new Map(before.allocations.map((a) => [a.id, a]));
  const a = new Map(after.allocations.map((x) => [x.id, x]));
  const kept: Allocation[] = [];
  const changed: PlanDiff['changed'] = [];
  const rerouted: PlanDiff['rerouted'] = [];
  const added: Allocation[] = [];
  const removed: Allocation[] = [];
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y) added.push(x);
    else if (y.quantity !== x.quantity) changed.push({ before: y, after: x });
    else if (y.transportId !== x.transportId) rerouted.push({ before: y, after: x });
    else kept.push(x);
  }
  for (const [id, y] of b) if (!a.has(id)) removed.push(y);
  const sum = (r: PlanResult) => r.allocations.reduce((s, x) => s + x.quantity, 0);
  return {
    kept, changed, added, removed, rerouted,
    atRisk: after.allocations.filter((x) => after.atRisk.includes(x.id)), broken: after.broken,
    unitsBefore: sum(before), unitsAfter: sum(after),
    disruption: changed.length + added.length + removed.length + rerouted.length,
  };
}

/** Rebuild `before` on community `c` (already disrupted), preserving locked allocations. */
export function replan(c: Community, before: PlanResult, opts: Omit<PlanOptions, 'locked' | 'previous'> = {}): { after: PlanResult; diff: PlanDiff } {
  const locked = before.allocations.filter((x) => LOCKED_STATES.includes(x.state));
  const previous = before.allocations.filter((x) => !LOCKED_STATES.includes(x.state));
  const after = plan(c, { ...opts, locked, previous });
  return { after, diff: diffPlans(before, after) };
}

/** Replan from scratch with no memory — used to measure how much stability saves. */
export function replanNaive(c: Community, before: PlanResult, opts: Omit<PlanOptions, 'locked' | 'previous'> = {}): { after: PlanResult; diff: PlanDiff } {
  const after = plan(c, opts);
  return { after, diff: diffPlans(before, after) };
}
