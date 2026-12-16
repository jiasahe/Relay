/**
 * Allocation: decides which listing units go to which needs.
 *
 * `relay` — fair min-cost flow:
 *   source → listing (cap = units left) → need (cap, per-unit value = quality − distance − transport)
 *          → sink through DIMINISHING segments (1st unit, up to half, the rest).
 *   The concave segments are what make the plan spread help across requests instead of
 *   filling one request completely while another gets nothing.
 *   After each flow solve, a repair loop (a) books real volunteer trips and (b) caps needs whose
 *   dependencies were not met, then re-solves until stable.
 *
 * Baselines use the SAME compatibility rules and the SAME transport pool, so comparisons are fair:
 *   `fcfs`    — requests in arrival order, oldest listing first.
 *   `nearest` — requests in arrival order, nearest compatible listing first.
 *   `manual`  — a model of a person searching alone: exact item only (no substitutes), newest listing
 *               first, and no volunteer driver coordination (only donor delivery or own pickup).
 */
import { checkMatch, type MatchCheck } from './compat';
import { FlowGraph } from './flow';
import { TransportPool } from './transport';
import {
  LOCKED_STATES, type Allocation, type Community, type Goal, type Listing, type Method, type Need,
  type PlanResult, type Policy, type UnmetNeed,
} from './types';

export const POLICIES: Record<string, Policy> = {
  balanced: { id: 'balanced', urgencyWeight: [0, 10, 16, 24], qualityWeight: 12, coverageBonus: 24, essentialBonus: 8, distanceCost: 0.35, volunteerCost: 2, stabilityBonus: 6 },
  urgent: { id: 'urgent', urgencyWeight: [0, 4, 16, 48], qualityWeight: 10, coverageBonus: 10, essentialBonus: 6, distanceCost: 0.3, volunteerCost: 2, stabilityBonus: 6 },
  volume: { id: 'volume', urgencyWeight: [0, 10, 12, 14], qualityWeight: 12, coverageBonus: 0, essentialBonus: 0, distanceCost: 0.35, volunteerCost: 2, stabilityBonus: 6 },
  closest: { id: 'closest', urgencyWeight: [0, 10, 18, 30], qualityWeight: 8, coverageBonus: 12, essentialBonus: 4, distanceCost: 2, volunteerCost: 6, stabilityBonus: 6 },
};

export interface PlanOptions {
  policy?: Policy;
  method?: Method;
  /** Allocations a human already reserved/confirmed: their items stay theirs. */
  locked?: Allocation[];
  /** Proposals from the previous run: kept when still good (stability bonus). */
  previous?: Allocation[];
}

interface Pair {
  key: string;
  listing: Listing;
  need: Need;
  goal: Goal;
  check: MatchCheck;
}

const servableCache = new WeakMap<Community, Set<string>>();
/** Requests with at least one compatible, reachable listing for at least one need. */
export function servableGoalIds(c: Community): Set<string> {
  let s = servableCache.get(c);
  if (!s) { s = new Set(allPairs(c).pairs.map((p) => p.goal.id)); servableCache.set(c, s); }
  return s;
}

export const pairKey = (listingId: string, needId: string) => `${listingId}>${needId}`;

function allPairs(c: Community): { pairs: Pair[]; checks: Map<string, MatchCheck[]> } {
  const pairs: Pair[] = [];
  const checks = new Map<string, MatchCheck[]>();
  const byId = new Map(c.participants.map((p) => [p.id, p]));
  for (const goal of c.goals) for (const need of goal.needs) {
    const list: MatchCheck[] = [];
    for (const listing of c.listings) {
      if (listing.ownerId === goal.requesterId) continue;
      const check = checkMatch(c, need, goal, listing, byId.get(goal.requesterId));
      list.push(check);
      if (check.eligible) pairs.push({ key: pairKey(listing.id, need.id), listing, need, goal, check });
    }
    checks.set(need.id, list);
  }
  return { pairs, checks };
}

/** Per-unit value of the k-th unit (0-based) delivered to a need. Concave by construction. */
export function unitValue(policy: Policy, need: Need, k: number): number {
  const base = policy.urgencyWeight[need.urgency] + (need.essential ? policy.essentialBonus : 0);
  if (k === 0) return base + policy.coverageBonus;
  if (k < Math.ceil(need.quantity / 2)) return base + policy.coverageBonus * 0.5;
  return base;
}

function pairValue(policy: Policy, p: Pair, previous: Set<string>): number {
  return policy.qualityWeight * p.check.score - policy.distanceCost * p.check.distanceKm
    - (p.check.route === 'volunteer' ? policy.volunteerCost : 0) + (previous.has(p.key) ? policy.stabilityBonus : 0);
}

function makeAlloc(p: Pair, qty: number, prev?: Allocation): Allocation {
  return {
    id: p.key, listingId: p.listing.id, needId: p.need.id, goalId: p.goal.id, quantity: qty, score: p.check.score,
    substitute: p.check.substitute, approved: !p.check.substitute || !!prev?.approved, state: 'proposed',
    route: p.check.route, window: p.check.window ?? undefined, distanceKm: p.check.distanceKm,
  };
}

/** Books volunteer trips for `a` one unit at a time; returns how many units are carried. */
function carry(pool: TransportPool, a: Allocation, l: Listing, g: Goal, preferTransportId?: string): number {
  let carried = 0;
  for (let u = 0; u < a.quantity; u++) {
    const unit: Allocation = { ...a, quantity: 1 };
    if (!pool.tryAdd(unit, l, g, preferTransportId ?? a.transportId)) break;
    if (carried === 0) Object.assign(a, { transportId: unit.transportId, tripId: unit.tripId, window: unit.window });
    carried++;
  }
  for (const t of pool.trips) t.allocationIds = Array.from(new Set(t.allocationIds));
  return carried;
}

export function plan(c: Community, opts: PlanOptions = {}): PlanResult {
  const t0 = performance.now();
  const policy = opts.policy ?? POLICIES.balanced!;
  const method = opts.method ?? 'relay';
  const listingById = new Map(c.listings.map((l) => [l.id, l]));
  const goalById = new Map(c.goals.map((g) => [g.id, g]));
  const needById = new Map(c.goals.flatMap((g) => g.needs.map((n) => [n.id, n] as const)));

  // ---- locked allocations reserve supply first ----
  const kept: Allocation[] = [];
  const broken: Allocation[] = [];
  for (const a of opts.locked ?? []) {
    const l = listingById.get(a.listingId);
    if (!l || l.status !== 'active' || !needById.has(a.needId)) broken.push(a);
    else kept.push({ ...a });
  }
  const used = new Map<string, number>();
  const lockedMet = new Map<string, number>();
  for (const a of kept) {
    const l = listingById.get(a.listingId)!;
    const already = used.get(l.id) ?? 0;
    const q = Math.min(a.quantity, Math.max(0, l.quantity - already));
    if (q < a.quantity) { broken.push({ ...a, quantity: a.quantity - q }); a.quantity = q; }
    used.set(l.id, already + q);
    lockedMet.set(a.needId, (lockedMet.get(a.needId) ?? 0) + q);
  }
  const keptLive = kept.filter((a) => a.quantity > 0);

  const { pairs, checks } = allPairs(c);
  const previous = new Map((opts.previous ?? []).map((a) => [a.id, a]));
  const prevKeys = new Set(previous.keys());
  const pairCap = new Map<string, number>(); // transport-limited pairs
  const demandCap = new Map<string, number>(); // dependency-limited needs
  let allocations: Allocation[] = [];
  let pool = new TransportPool(c);
  let atRisk: string[] = [];
  let iterations = 0;

  const seedPool = (): TransportPool => {
    const p = new TransportPool(c);
    atRisk = [];
    for (const a of keptLive) {
      if (a.route !== 'volunteer') continue;
      const carried = carry(p, a, listingById.get(a.listingId)!, goalById.get(a.goalId)!, a.transportId);
      if (carried < a.quantity) { atRisk.push(a.id); if (!carried) { a.transportId = undefined; a.tripId = undefined; } }
    }
    return p;
  };

  const demandLeft = (n: Need) => Math.max(0, Math.min(n.quantity, demandCap.get(n.id) ?? n.quantity) - (lockedMet.get(n.id) ?? 0));
  const supplyLeft = (l: Listing) => Math.max(0, l.quantity - (used.get(l.id) ?? 0));

  /** Books volunteer trips unit by unit; shrinks or drops allocations that cannot be carried. */
  const bookTransport = (list: Allocation[]): boolean => {
    let changed = false;
    for (const a of list) {
      if (a.route !== 'volunteer') continue;
      const l = listingById.get(a.listingId)!;
      const g = goalById.get(a.goalId)!;
      const carried = carry(pool, a, l, g, previous.get(a.id)?.transportId);
      if (carried < a.quantity) { pairCap.set(a.id, carried); a.quantity = carried; changed = true; }
    }
    return changed;
  };

  const applyDependencies = (all: Allocation[]): boolean => {
    const met = new Map<string, number>();
    for (const a of all) met.set(a.needId, (met.get(a.needId) ?? 0) + a.quantity);
    let changed = false;
    for (const n of needById.values()) {
      if (!n.dependsOn.length) continue;
      const cap = Math.min(...n.dependsOn.filter((d) => needById.has(d)).map((d) => met.get(d) ?? 0));
      if (Number.isFinite(cap) && cap < Math.min(n.quantity, demandCap.get(n.id) ?? n.quantity)) { demandCap.set(n.id, cap); changed = true; }
    }
    return changed;
  };

  if (method === 'relay') {
    for (iterations = 1; iterations <= 10; iterations++) {
      const g = new FlowGraph();
      const s = g.addNode();
      const t = g.addNode();
      const lNode = new Map<string, number>();
      const nNode = new Map<string, number>();
      for (const l of c.listings) if (supplyLeft(l) > 0) { const v = g.addNode(); lNode.set(l.id, v); g.addArc(s, v, supplyLeft(l), 0); }
      for (const n of needById.values()) {
        const left = demandLeft(n);
        if (left <= 0) continue;
        const v = g.addNode();
        nNode.set(n.id, v);
        // concave segments; unit index continues after locked units
        const start = lockedMet.get(n.id) ?? 0;
        let k = start;
        const segs: Array<[number, number]> = [];
        while (k < start + left) {
          const val = unitValue(policy, n, k);
          let len = 1;
          while (k + len < start + left && unitValue(policy, n, k + len) === val) len++;
          segs.push([len, val]);
          k += len;
        }
        for (const [len, val] of segs) g.addArc(v, t, len, -Math.round(val * 1000));
      }
      pairs.forEach((p, i) => {
        const from = lNode.get(p.listing.id);
        const to = nNode.get(p.need.id);
        if (from === undefined || to === undefined) return;
        const cap = Math.min(pairCap.get(p.key) ?? Number.POSITIVE_INFINITY, supplyLeft(p.listing), demandLeft(p.need));
        if (cap > 0) g.addArc(from, to, cap, -Math.round(pairValue(policy, p, prevKeys) * 1000), i);
      });
      g.run(s, t);
      allocations = g.tagged().map(({ tag, flow }) => makeAlloc(pairs[tag]!, flow, previous.get(pairs[tag]!.key)));
      // transport first for the most valuable allocations
      allocations.sort((a, b) => {
        const na = needById.get(a.needId)!, nb = needById.get(b.needId)!;
        return nb.urgency - na.urgency || Number(nb.essential) - Number(na.essential) || b.score - a.score || a.id.localeCompare(b.id);
      });
      pool = seedPool();
      const transportChanged = bookTransport(allocations);
      allocations = allocations.filter((a) => a.quantity > 0);
      const depChanged = applyDependencies([...keptLive, ...allocations]);
      if (!transportChanged && !depChanged) break;
    }
  } else {
    iterations = 1;
    pool = seedPool();
    const goals = [...c.goals].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    const met = new Map(lockedMet);
    for (const goal of goals) {
      // dependencies first
      const needs = [...goal.needs].sort((a, b) => a.dependsOn.length - b.dependsOn.length);
      for (const need of needs) {
        const depCap = need.dependsOn.length ? Math.min(...need.dependsOn.map((d) => met.get(d) ?? 0)) : need.quantity;
        if (depCap < need.quantity) demandCap.set(need.id, depCap);
        let left = Math.min(need.quantity, depCap) - (met.get(need.id) ?? 0);
        let options = pairs.filter((p) => p.need.id === need.id);
        if (method === 'manual') options = options.filter((p) => !p.check.substitute && p.check.route !== 'volunteer');
        options.sort((a, b) =>
          method === 'nearest' ? a.check.distanceKm - b.check.distanceKm || a.listing.createdAt - b.listing.createdAt
            : method === 'manual' ? b.listing.createdAt - a.listing.createdAt
              : a.listing.createdAt - b.listing.createdAt || a.listing.id.localeCompare(b.listing.id));
        for (const p of options) {
          if (left <= 0) break;
          const q = Math.min(left, supplyLeft(p.listing));
          if (q <= 0) continue;
          const a = makeAlloc(p, q);
          bookTransport([a]);
          if (a.quantity <= 0) continue;
          allocations.push(a);
          used.set(p.listing.id, (used.get(p.listing.id) ?? 0) + a.quantity);
          met.set(need.id, (met.get(need.id) ?? 0) + a.quantity);
          left -= a.quantity;
        }
      }
    }
  }

  const all = [...keptLive, ...allocations];
  const unmet = explainUnmet(c, all, checks, pairs, pairCap, demandCap);
  return {
    method, policyId: policy.id, allocations: all, trips: pool.trips, unmet, atRisk, broken,
    volunteerKm: pool.totalKm(), iterations, ms: Math.round((performance.now() - t0) * 10) / 10,
  };
}

function explainUnmet(
  c: Community, all: Allocation[], checks: Map<string, MatchCheck[]>, pairs: Pair[],
  pairCap: Map<string, number>, demandCap: Map<string, number>,
): UnmetNeed[] {
  const met = new Map<string, number>();
  for (const a of all) met.set(a.needId, (met.get(a.needId) ?? 0) + a.quantity);
  const out: UnmetNeed[] = [];
  for (const goal of c.goals) for (const need of goal.needs) {
    const missing = need.quantity - (met.get(need.id) ?? 0);
    if (missing <= 0) continue;
    const base = { needId: need.id, goalId: goal.id, missing };
    const cap = demandCap.get(need.id);
    if (cap !== undefined && cap < need.quantity && (met.get(need.id) ?? 0) >= cap) {
      out.push({ ...base, reason: 'dependency-unmet', detail: 'Waiting on another item this one depends on' });
      continue;
    }
    const eligible = pairs.filter((p) => p.need.id === need.id);
    if (eligible.some((p) => pairCap.has(p.key))) {
      out.push({ ...base, reason: 'transport-unavailable', detail: 'A compatible item exists but no volunteer trip could carry it' });
      continue;
    }
    if (eligible.length) {
      out.push({ ...base, reason: 'all-compatible-taken', detail: `${eligible.length} compatible listing(s), all units allocated` });
      continue;
    }
    const list = checks.get(need.id) ?? [];
    const kinds = new Set(list.filter((x) => x.compatibleItem).map((x) => x.blockerKind));
    if (kinds.has('transport')) out.push({ ...base, reason: 'transport-unavailable', detail: 'Compatible item found, but nobody can move it' });
    else if (kinds.has('schedule')) out.push({ ...base, reason: 'schedule-conflict', detail: 'Compatible item found, but no shared time' });
    else if (kinds.has('range')) out.push({ ...base, reason: 'out-of-range', detail: 'Compatible item found, but too far for everyone involved' });
    else if (list.some((x) => x.blockerKind === 'declined')) out.push({ ...base, reason: 'substitute-declined', detail: 'Only substitutes you declined are available' });
    else out.push({ ...base, reason: 'no-compatible-supply', detail: 'Nothing listed meets the requirements yet' });
  }
  return out;
}

export function isLocked(a: Allocation): boolean {
  return LOCKED_STATES.includes(a.state);
}
