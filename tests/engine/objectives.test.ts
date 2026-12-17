import { describe, expect, it } from 'vitest';
import { createCommunity } from '../../src/data/seed';
import { plan } from '../../src/engine/allocate';
import { choose, dominates, generateCandidates, OBJECTIVES, paretoFront, weightedScores, type Candidate } from '../../src/engine/objectives';

const fake = (id: string, v: Partial<Candidate['values']>): Candidate => ({
  id, source: 'preset', method: 'relay', policy: {} as Candidate['policy'], result: {} as Candidate['result'],
  values: { complete: 0, recipients: 0, units: 0, urgent: 0, fairness: 0, transport: 0, stability: 0, ...v },
});

describe('objectives', () => {
  it('dominance respects direction (less driving is better)', () => {
    const a = fake('a', { units: 10, transport: 5 }), b = fake('b', { units: 10, transport: 9 });
    expect(dominates(a, b, ['units', 'transport'])).toBe(true);
    expect(dominates(b, a, ['units', 'transport'])).toBe(false);
    expect(dominates(a, a, ['units'])).toBe(false);
  });

  it('Pareto front keeps genuine trade-offs and drops dominated plans', () => {
    const cs = [fake('fair', { recipients: 10, urgent: 0.5 }), fake('urgent', { recipients: 8, urgent: 0.9 }), fake('worse', { recipients: 7, urgent: 0.4 })];
    expect(paretoFront(cs, ['recipients', 'urgent']).map((x) => x.id).sort()).toEqual(['fair', 'urgent']);
  });

  it('weights decide between front members', () => {
    const cs = [fake('fair', { recipients: 10, urgent: 0.5 }), fake('urgent', { recipients: 8, urgent: 0.9 })];
    expect(choose(cs, { recipients: 3, urgent: 1 })!.id).toBe('fair');
    expect(choose(cs, { recipients: 1, urgent: 3 })!.id).toBe('urgent');
    expect(choose(cs, {})).toBeNull();
    const s = weightedScores(cs, { recipients: 1 });
    expect(s.get('fair')).toBe(1); expect(s.get('urgent')).toBe(0);
  });

  it('real candidates: every relay candidate keeps locked handoffs; baselines are measured honestly', () => {
    const c = createCommunity();
    const cur = plan(c);
    const lockedA = { ...cur.allocations[0]!, state: 'confirmed' as const };
    const cs = generateCandidates(c, cur, { locked: [lockedA] }, { samples: 3 });
    for (const x of cs.filter((k) => k.method === 'relay')) expect(x.result.allocations.some((a) => a.id === lockedA.id || (a.listingId === lockedA.listingId && a.needId === lockedA.needId))).toBe(true);
    const front = paretoFront(cs, OBJECTIVES.map((o) => o.id));
    expect(front.length).toBeGreaterThan(0);
    // no candidate is reported as beating everything unless it really does
    for (const f of front) expect(cs.some((x) => x !== f && dominates(x, f, OBJECTIVES.map((o) => o.id)))).toBe(false);
  });
});
