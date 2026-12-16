import { describe, expect, it } from 'vitest';
import { createCommunity } from '../../src/data/seed';
import { withSeasonalDrives } from '../../src/data/seasonal';
import { plan } from '../../src/engine/allocate';
import { campaignProgress, campaignWhatIfs } from '../../src/engine/campaign';
import { metrics } from '../../src/engine/analytics';

describe('campaign progress', () => {
  const base = createCommunity();
  const c = withSeasonalDrives(base);
  const r = plan(c);

  it('is computed from the plan, never above what was asked', () => {
    for (const k of c.campaigns ?? []) {
      const p = campaignProgress(c, r, k.id, Date.UTC(2026, 11, 16))!;
      expect(p.units.needed).toBeGreaterThan(0);
      expect(p.units.proposed).toBeLessThanOrEqual(p.units.needed);
      expect(p.units.agreed).toBeLessThanOrEqual(p.units.proposed);
      const fromPlan = r.allocations.filter((a) => c.goals.find((g) => g.id === a.goalId)?.campaignId === k.id).reduce((s, a) => s + a.quantity, 0);
      expect(p.units.proposed).toBeLessThanOrEqual(fromPlan);
      for (const l of p.lines) if (l.proposed < l.needed) expect(l.reasons.length).toBeGreaterThan(0);
    }
  });

  it('agreed counts only locked allocations', () => {
    const a = r.allocations.find((x) => x.goalId === 'goal-c-toys')!;
    const locked = { ...r, allocations: r.allocations.map((x) => (x.id === a.id ? { ...x, state: 'confirmed' as const } : x)) };
    expect(campaignProgress(c, locked, 'c-toys')!.units.agreed).toBe(a.quantity);
  });

  it('adding the drives does not change the outcome of the original requests (campaign-only pledges)', () => {
    const before = metrics(base, plan(base));
    const nonCamp = { ...c, goals: c.goals.filter((g) => !g.campaignId) };
    const after = metrics(nonCamp, { ...r, allocations: r.allocations.filter((a) => nonCamp.goals.some((g) => g.id === a.goalId)) });
    expect(after.unitsMatched).toBe(before.unitsMatched);
  });

  it('what-ifs are real re-plans that only report positive gains', () => {
    const w = campaignWhatIfs(c, r, 'c-meals');
    expect(w.length).toBeGreaterThan(0);
    for (const x of w) expect(x.unitsGain).toBeGreaterThan(0);
  });

  it('unknown campaign → null', () => expect(campaignProgress(c, r, 'nope')).toBeNull());
});
