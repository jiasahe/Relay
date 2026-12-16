/**
 * Allocation objectives and trade-offs.
 *
 * Relay's planner optimises ONE weighted objective at a time (see allocate.ts). Communities disagree about what a
 * "good" allocation is, so instead of claiming one policy is right we:
 *   1. generate candidate plans — named policies, sampled weightings, and the simple baselines (FCFS, nearest);
 *   2. MEASURE every candidate on seven objectives;
 *   3. find the Pareto front (plans no other candidate beats on every chosen objective);
 *   4. let people weight the objectives and explain what the chosen plan gains and gives up.
 * Commitments people already made (reserved/confirmed) are a hard constraint in every relay candidate; the
 * "stability" objective counts how many still-open proposals a candidate would change.
 * The baselines do not take locked allocations as input, so their stability numbers are not comparable — flagged.
 */
import { plan, POLICIES, type PlanOptions } from './allocate';
import { metrics } from './analytics';
import { LOCKED_STATES, type Allocation, type Community, type Method, type PlanResult, type Policy } from './types';

export type ObjectiveId = 'complete' | 'recipients' | 'units' | 'urgent' | 'fairness' | 'transport' | 'stability';
export const OBJECTIVES: Array<{ id: ObjectiveId; higherBetter: boolean }> = [
  { id: 'complete', higherBetter: true },
  { id: 'recipients', higherBetter: true },
  { id: 'units', higherBetter: true },
  { id: 'urgent', higherBetter: true },
  { id: 'fairness', higherBetter: true },
  { id: 'transport', higherBetter: false },
  { id: 'stability', higherBetter: false },
];

export interface Candidate {
  id: string;
  /** 'preset' = a named policy, 'sampled' = a random weighting, 'baseline' = FCFS / nearest. */
  source: 'preset' | 'sampled' | 'baseline';
  method: Method;
  policy: Policy;
  values: Record<ObjectiveId, number>;
  result: PlanResult;
}

const key = (a: Pick<Allocation, 'listingId' | 'needId'>) => `${a.listingId}>${a.needId}`;

export function measure(c: Community, r: PlanResult, current: PlanResult | null): Record<ObjectiveId, number> {
  const m = metrics(c, r);
  const needs = new Map(c.goals.flatMap((g) => g.needs.map((n) => [n.id, n] as const)));
  const urgentNeeded = [...needs.values()].filter((n) => n.urgency === 3).reduce((s, n) => s + n.quantity, 0);
  const got = new Map<string, number>();
  for (const a of r.allocations) got.set(a.needId, (got.get(a.needId) ?? 0) + a.quantity);
  const urgentMet = [...needs.values()].filter((n) => n.urgency === 3).reduce((s, n) => s + Math.min(n.quantity, got.get(n.id) ?? 0), 0);
  let changed = 0;
  if (current) {
    const mine = new Set(r.allocations.map(key));
    changed = current.allocations.filter((a) => !LOCKED_STATES.includes(a.state) && !mine.has(key(a))).length;
  }
  return {
    complete: m.goalsComplete, recipients: m.recipientsHelped, units: m.unitsMatched,
    urgent: urgentNeeded ? urgentMet / urgentNeeded : 0, fairness: m.minCoverage, transport: m.volunteerKm, stability: changed,
  };
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** Named and sampled weightings. Deterministic (seeded) so results are reproducible. */
export function candidatePolicies(samples = 14, seed = 7): Array<{ id: string; source: Candidate['source']; policy: Policy }> {
  const out: Array<{ id: string; source: Candidate['source']; policy: Policy }> = Object.values(POLICIES).map((p) => ({ id: p.id, source: 'preset' as const, policy: p }));
  const b = POLICIES.balanced!;
  out.push({ id: 'spread', source: 'preset', policy: { ...b, id: 'spread', coverageBonus: 60, urgencyWeight: [0, 10, 14, 18] } });
  out.push({ id: 'essential', source: 'preset', policy: { ...b, id: 'essential', essentialBonus: 30, coverageBonus: 6 } });
  const r = rng(seed);
  const between = (lo: number, hi: number) => Math.round((lo + r() * (hi - lo)) * 100) / 100;
  for (let i = 0; i < samples; i++) {
    const u1 = between(2, 12);
    out.push({ id: `mix-${i + 1}`, source: 'sampled', policy: {
      id: `mix-${i + 1}`, urgencyWeight: [0, u1, u1 + between(0, 12), u1 + between(4, 40)], qualityWeight: between(4, 20),
      coverageBonus: between(0, 60), essentialBonus: between(0, 30), distanceCost: between(0.1, 2.5), volunteerCost: between(0, 12), stabilityBonus: 6,
    } });
  }
  return out;
}

export function candidateList(opts: { samples?: number; seed?: number } = {}): Array<{ id: string; source: Candidate['source']; method: Method; policy: Policy }> {
  const list: Array<{ id: string; source: Candidate['source']; method: Method; policy: Policy }> = candidatePolicies(opts.samples, opts.seed).map((x) => ({ ...x, method: 'relay' as Method }));
  list.push({ id: 'fcfs', source: 'baseline', method: 'fcfs', policy: POLICIES.balanced! });
  list.push({ id: 'nearest', source: 'baseline', method: 'nearest', policy: POLICIES.balanced! });
  return list;
}

export function runCandidate(c: Community, x: ReturnType<typeof candidateList>[number], current: PlanResult | null, base: Pick<PlanOptions, 'locked' | 'previous'>): Candidate {
  const result = plan(c, { method: x.method, policy: x.policy, ...(x.method === 'relay' ? base : {}) });
  return { ...x, result, values: measure(c, result, current) };
}

export function generateCandidates(c: Community, current: PlanResult | null, base: Pick<PlanOptions, 'locked' | 'previous'> = {}, opts: { samples?: number; seed?: number } = {}): Candidate[] {
  return candidateList(opts).map((x) => runCandidate(c, x, current, base));
}

/** a dominates b on the chosen objectives: at least as good on all, strictly better on one. */
export function dominates(a: Candidate, b: Candidate, objs: ObjectiveId[]): boolean {
  let strictly = false;
  for (const id of objs) {
    const hb = OBJECTIVES.find((o) => o.id === id)!.higherBetter;
    const d = hb ? a.values[id] - b.values[id] : b.values[id] - a.values[id];
    if (d < -1e-9) return false;
    if (d > 1e-9) strictly = true;
  }
  return strictly;
}

export function paretoFront(cs: Candidate[], objs: ObjectiveId[]): Candidate[] {
  return cs.filter((a) => !cs.some((b) => b !== a && dominates(b, a, objs)));
}

/** Min–max normalise each objective across candidates (1 = best seen, 0 = worst), then a weighted average. */
export function weightedScores(cs: Candidate[], weights: Partial<Record<ObjectiveId, number>>): Map<string, number> {
  const out = new Map<string, number>();
  const ids = OBJECTIVES.filter((o) => (weights[o.id] ?? 0) > 0);
  const total = ids.reduce((s, o) => s + (weights[o.id] ?? 0), 0) || 1;
  const range = new Map(ids.map((o) => {
    const vs = cs.map((x) => x.values[o.id]);
    return [o.id, [Math.min(...vs), Math.max(...vs)] as const];
  }));
  for (const x of cs) {
    let s = 0;
    for (const o of ids) {
      const [lo, hi] = range.get(o.id)!;
      const n = hi - lo < 1e-9 ? 1 : (x.values[o.id] - lo) / (hi - lo);
      s += (weights[o.id] ?? 0) * (o.higherBetter ? n : 1 - n);
    }
    out.set(x.id, s / total);
  }
  return out;
}

/** Pick the best-scoring candidate, preferring Pareto-optimal ones (ties broken by more units, then id). */
export function choose(cs: Candidate[], weights: Partial<Record<ObjectiveId, number>>): Candidate | null {
  const objs = OBJECTIVES.filter((o) => (weights[o.id] ?? 0) > 0).map((o) => o.id);
  if (!cs.length || !objs.length) return null;
  const front = paretoFront(cs, objs);
  const sc = weightedScores(cs, weights);
  return [...front].sort((a, b) => sc.get(b.id)! - sc.get(a.id)! || b.values.units - a.values.units || a.id.localeCompare(b.id))[0] ?? null;
}

export interface TradeOff { id: ObjectiveId; from: number; to: number; better: boolean | null }
/** What switching from `a` to `b` gains and gives up, objective by objective (null = no change). */
export function tradeOffs(a: Candidate, b: Candidate): TradeOff[] {
  return OBJECTIVES.map((o) => {
    const from = a.values[o.id], to = b.values[o.id];
    const d = to - from;
    return { id: o.id, from, to, better: Math.abs(d) < 1e-9 ? null : o.higherBetter ? d > 0 : d < 0 };
  });
}

/** For each objective: the candidate that does best on it alone, and what that costs on the others vs `ref`. */
export function bestPerObjective(cs: Candidate[]): Array<{ id: ObjectiveId; best: Candidate }> {
  return OBJECTIVES.map((o) => {
    const best = [...cs].sort((a, b) => (o.higherBetter ? b.values[o.id] - a.values[o.id] : a.values[o.id] - b.values[o.id]) || b.values.units - a.values.units)[0]!;
    return { id: o.id, best };
  });
}
