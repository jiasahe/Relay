/**
 * Relay benchmark. Everything here is computed on SYNTHETIC communities (the seed and random perturbations of it).
 * These are not field results. Run: npm run bench   → writes bench/results/benchmarks.json
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { generateCandidates, OBJECTIVES, paretoFront } from '../src/engine/objectives';
import { plan, POLICIES } from '../src/engine/allocate';
import { metrics, type Metrics } from '../src/engine/analytics';
import { applyDisruption, replan, replanNaive } from '../src/engine/replan';
import { createCommunity, mulberry32 } from '../src/data/seed';
import type { Community, Method } from '../src/engine/types';

const METHODS: Method[] = ['relay', 'fcfs', 'nearest', 'manual'];
const KEYS: Array<keyof Metrics> = ['unitsMatched', 'needsFullyMet', 'recipientsHelped', 'goalsComplete', 'goalsWithNothing', 'minCoverage', 'jain', 'volunteerTrips', 'volunteerKm', 'substitutes', 'unresolvedDependencies'];
const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/** Random variation of the seed: drop ~25% of listings, rescale quantities, remove ~30% of drivers, reshuffle request order. */
function perturb(base: Community, seed: number): Community {
  const r = mulberry32(seed);
  const c = structuredClone(base);
  c.listings = c.listings.filter(() => r() > 0.25).map((l) => ({ ...l, quantity: Math.max(1, Math.round(l.quantity * (0.5 + r()))) }));
  c.transport = c.transport.filter(() => r() > 0.3);
  c.goals = c.goals.map((g) => ({ ...g, createdAt: g.createdAt + Math.floor(r() * 1e6) }));
  return c;
}

/** Scale test: k copies of the community (ids suffixed) to measure run time growth. */
function scaled(base: Community, k: number): Community {
  const c = structuredClone(base);
  for (let i = 1; i < k; i++) {
    const s = `~${i}`;
    const b = structuredClone(base);
    c.participants.push(...b.participants.map((p) => ({ ...p, id: p.id + s })));
    c.listings.push(...b.listings.map((l) => ({ ...l, id: l.id + s, ownerId: l.ownerId + s })));
    c.transport.push(...b.transport.map((v) => ({ ...v, id: v.id + s, ownerId: v.ownerId + s })));
    c.goals.push(...b.goals.map((g) => ({ ...g, id: g.id + s, requesterId: g.requesterId + s, needs: g.needs.map((n) => ({ ...n, id: n.id + s, dependsOn: n.dependsOn?.map((d) => d + s) })) })));
  }
  return c;
}

function runAll(c: Community, policy = POLICIES.balanced!) {
  return Object.fromEntries(METHODS.map((m) => { const r = plan(c, { method: m, policy }); const mm = metrics(c, r); return [m, { ...Object.fromEntries(KEYS.map((k) => [k, round(mm[k] as number)])), ms: round(r.ms, 1) }]; }));
}

const base = createCommunity();
const out: Record<string, unknown> = { ranAt: new Date().toISOString(), node: process.version, note: 'Synthetic data only. Deterministic seeds.' };

// 1. Seed community, all policies
out.seed = Object.fromEntries(Object.keys(POLICIES).map((p) => [p, runAll(base, POLICIES[p])]));

// 2. 30 perturbed communities: per-run comparison relay vs each baseline
const N = 30;
const runs = Array.from({ length: N }, (_, i) => runAll(perturb(base, 1000 + i)));
const cmp: Record<string, Record<string, { relayBetter: number; tie: number; relayWorse: number; meanRelay: number; meanOther: number }>> = {};
const lowerBetter = new Set(['goalsWithNothing', 'volunteerTrips', 'volunteerKm', 'unresolvedDependencies']);
for (const other of ['fcfs', 'nearest', 'manual']) {
  cmp[other] = {};
  for (const k of KEYS) {
    if (k === 'substitutes') continue;
    let b = 0, t = 0, w = 0, sr = 0, so = 0;
    for (const r of runs) {
      const a = (r.relay as Record<string, number>)[k]!, o = (r[other] as Record<string, number>)[k]!;
      sr += a; so += o;
      const d = lowerBetter.has(k) ? o - a : a - o;
      if (Math.abs(d) < 1e-9) t++; else if (d > 0) b++; else w++;
    }
    cmp[other]![k] = { relayBetter: b, tie: t, relayWorse: w, meanRelay: round(sr / N, 2), meanOther: round(so / N, 2) };
  }
}
out.perturbed = { n: N, description: 'drop ~25% listings, quantity ×0.5–1.5, remove ~30% drivers, reshuffle request order', comparison: cmp };

// 3. Replanning stability: cancel each used driver, stable vs from-scratch
const stab = { cancellations: 0, stableChanges: 0, naiveChanges: 0, stableUnits: 0, naiveUnits: 0, stableFewer: 0, equal: 0, stableMore: 0 };
for (const c of [base, ...Array.from({ length: 10 }, (_, i) => perturb(base, 2000 + i))]) {
  const p0 = plan(c);
  for (const v of new Set(p0.trips.map((t) => t.transportId))) {
    const c2 = applyDisruption(c, { type: 'cancel-transport', transportId: v });
    const a = replan(c2, p0).diff, b = replanNaive(c2, p0).diff;
    stab.cancellations++; stab.stableChanges += a.disruption; stab.naiveChanges += b.disruption; stab.stableUnits += a.unitsAfter; stab.naiveUnits += b.unitsAfter;
    if (a.disruption < b.disruption) stab.stableFewer++; else if (a.disruption === b.disruption) stab.equal++; else stab.stableMore++;
  }
}
out.replanning = { ...stab, meanStableChanges: round(stab.stableChanges / stab.cancellations, 2), meanNaiveChanges: round(stab.naiveChanges / stab.cancellations, 2) };

// 4. Scale
out.scale = [1, 2, 4, 8].map((k) => {
  const c = scaled(base, k);
  const t0 = performance.now(); const r = plan(c); const ms = performance.now() - t0;
  return { copies: k, listings: c.listings.length, goals: c.goals.length, needs: c.goals.reduce((s, g) => s + g.needs.length, 0), drivers: c.transport.length, ms: round(ms, 1), iterations: r.iterations };
});

mkdirSync('bench/results', { recursive: true });
// ---- allocation objectives: which weighting wins on which objective, across perturbed communities ----
{
  const objIds = OBJECTIVES.map((o) => o.id);
  const wins: Record<string, Record<string, number>> = Object.fromEntries(objIds.map((id) => [id, {}]));
  let frontSizes = 0, balancedOnFront = 0, fcfsOnFront = 0;
  const M = 10;
  for (let i = 0; i < M; i++) {
    const c = perturb(base, 3000 + i);
    const cur = plan(c);
    const cs = generateCandidates(c, cur, { previous: cur.allocations }, { samples: 8 });
    const front = paretoFront(cs, objIds);
    frontSizes += front.length;
    if (front.some((x) => x.id === 'balanced')) balancedOnFront++;
    if (front.some((x) => x.id === 'fcfs')) fcfsOnFront++;
    for (const o of OBJECTIVES) {
      const best = Math.max(...cs.map((x) => (o.higherBetter ? x.values[o.id] : -x.values[o.id])));
      for (const x of cs) if (Math.abs((o.higherBetter ? x.values[o.id] : -x.values[o.id]) - best) < 1e-9) wins[o.id]![x.id] = (wins[o.id]![x.id] ?? 0) + 1;
    }
  }
  out.objectives = { communities: M, candidatesPerCommunity: 16, meanParetoFrontSize: round(frontSizes / M, 2), balancedOnFront, fcfsOnFront,
    bestOnEachObjective: Object.fromEntries(Object.entries(wins).map(([k, v]) => [k, Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 4)])),
    note: 'Counts of communities (of 10) in which each option tied for best on that objective. Ties are common.' };
  console.log('\nobjectives', JSON.stringify(out.objectives, null, 1));
}
writeFileSync('bench/results/benchmarks.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ seed: out.seed, replanning: out.replanning, scale: out.scale }, null, 1));
for (const [o, v] of Object.entries(cmp)) { console.log(`\nrelay vs ${o} over ${N} perturbed communities (better/tie/worse, mean relay vs mean ${o})`); for (const [k, x] of Object.entries(v)) console.log(`  ${k.padEnd(24)} ${x.relayBetter}/${x.tie}/${x.relayWorse}   ${x.meanRelay} vs ${x.meanOther}`); }
