/** Plan metrics. Every number here is computed from a PlanResult — nothing is estimated. */
import { servableGoalIds } from './allocate';
import { FN_BY_ID, KIND_BY_ID } from './catalog';
import type { Community, PlanResult } from './types';

export interface GoalProgress {
  goalId: string;
  unitsNeeded: number;
  unitsMatched: number;
  needsMet: number;
  needs: number;
  essentialMet: boolean;
  coverage: number;
}

export interface Metrics {
  unitsNeeded: number;
  unitsMatched: number;
  pctUnits: number;
  needs: number;
  needsFullyMet: number;
  pctNeeds: number;
  goals: number;
  recipientsHelped: number;
  goalsComplete: number;
  /** Lowest coverage of any request that has at least one reachable compatible listing (0..1). */
  minCoverage: number;
  /** Requests for which nothing compatible and reachable is listed at all. */
  unservable: number;
  /** Jain's fairness index over per-request coverage of servable requests (1 = perfectly even). */
  jain: number;
  /** Requests with zero help. */
  goalsWithNothing: number;
  utilization: number;
  volunteerTrips: number;
  volunteerKm: number;
  substitutes: number;
  unresolvedDependencies: number;
  ms: number;
}

export function goalProgress(c: Community, r: PlanResult): GoalProgress[] {
  const met = new Map<string, number>();
  for (const a of r.allocations) met.set(a.needId, (met.get(a.needId) ?? 0) + a.quantity);
  return c.goals.map((g) => {
    const unitsNeeded = g.needs.reduce((s, n) => s + n.quantity, 0);
    const unitsMatched = g.needs.reduce((s, n) => s + Math.min(n.quantity, met.get(n.id) ?? 0), 0);
    const needsMet = g.needs.filter((n) => (met.get(n.id) ?? 0) >= n.quantity).length;
    const essentialMet = g.needs.filter((n) => n.essential).every((n) => (met.get(n.id) ?? 0) >= n.quantity);
    // coverage = average fraction per need, so one 25-unit need does not drown a 1-unit need
    const coverage = g.needs.length ? g.needs.reduce((s, n) => s + Math.min(1, (met.get(n.id) ?? 0) / n.quantity), 0) / g.needs.length : 0;
    return { goalId: g.id, unitsNeeded, unitsMatched, needsMet, needs: g.needs.length, essentialMet, coverage };
  });
}

export function metrics(c: Community, r: PlanResult): Metrics {
  const gp = goalProgress(c, r);
  const unitsNeeded = gp.reduce((s, g) => s + g.unitsNeeded, 0);
  const unitsMatched = gp.reduce((s, g) => s + g.unitsMatched, 0);
  const needs = gp.reduce((s, g) => s + g.needs, 0);
  const needsFullyMet = gp.reduce((s, g) => s + g.needsMet, 0);
  const servable = servableGoalIds(c);
  const cov = gp.filter((g) => servable.has(g.goalId)).map((g) => g.coverage);
  const sum = cov.reduce((s, x) => s + x, 0);
  const sq = cov.reduce((s, x) => s + x * x, 0);
  const supply = c.listings.filter((l) => l.status === 'active').reduce((s, l) => s + l.quantity, 0);
  return {
    unitsNeeded, unitsMatched, pctUnits: unitsNeeded ? unitsMatched / unitsNeeded : 0,
    needs, needsFullyMet, pctNeeds: needs ? needsFullyMet / needs : 0,
    goals: gp.length, recipientsHelped: gp.filter((g) => g.unitsMatched > 0).length,
    goalsComplete: gp.filter((g) => g.essentialMet).length,
    minCoverage: cov.length ? Math.min(...cov) : 0,
    unservable: gp.length - cov.length,
    jain: sq > 0 ? (sum * sum) / (cov.length * sq) : 0,
    goalsWithNothing: gp.filter((g) => g.unitsMatched === 0).length,
    utilization: supply ? r.allocations.reduce((s, a) => s + a.quantity, 0) / supply : 0,
    volunteerTrips: r.trips.length, volunteerKm: r.volunteerKm,
    substitutes: r.allocations.filter((a) => a.substitute).length,
    unresolvedDependencies: r.unmet.filter((u) => u.reason === 'dependency-unmet').length,
    ms: r.ms,
  };
}

/** Unmet demand grouped by resource function (for the community dashboard). */
export function unmetByFunction(c: Community, r: PlanResult): Array<{ fn: string; label: string; missing: number; requests: number }> {
  const needById = new Map(c.goals.flatMap((g) => g.needs.map((n) => [n.id, n] as const)));
  const agg = new Map<string, { missing: number; goals: Set<string> }>();
  for (const u of r.unmet) {
    const fn = needById.get(u.needId)!.fn;
    const e = agg.get(fn) ?? { missing: 0, goals: new Set() };
    e.missing += u.missing;
    e.goals.add(u.goalId);
    agg.set(fn, e);
  }
  return [...agg.entries()].map(([fn, e]) => ({ fn, label: FN_BY_ID[fn]?.label.en ?? fn, missing: e.missing, requests: e.goals.size }))
    .sort((a, b) => b.requests - a.requests || b.missing - a.missing);
}

/** Supply left unallocated, by kind. */
export function idleSupply(c: Community, r: PlanResult): Array<{ kind: string; label: string; units: number }> {
  const used = new Map<string, number>();
  for (const a of r.allocations) used.set(a.listingId, (used.get(a.listingId) ?? 0) + a.quantity);
  const agg = new Map<string, number>();
  for (const l of c.listings) if (l.status === 'active') agg.set(l.kind, (agg.get(l.kind) ?? 0) + Math.max(0, l.quantity - (used.get(l.id) ?? 0)));
  return [...agg.entries()].filter(([, u]) => u > 0).map(([kind, units]) => ({ kind, label: KIND_BY_ID[kind]?.label.en ?? kind, units }))
    .sort((a, b) => b.units - a.units);
}
