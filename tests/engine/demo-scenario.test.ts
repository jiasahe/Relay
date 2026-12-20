import { describe, expect, it } from 'vitest';
import { plan } from '../../src/engine/allocate';
import { applyFixes, type Fix } from '../../src/ui/demoScenario';

const met = (fixes: Fix[]) => {
  const r = plan(applyFixes(new Set(fixes)));
  return { ids: r.allocations.map((a) => a.needId).sort(), unmet: Object.fromEntries(r.unmet.map((u) => [u.needId, u.reason])), r };
};

describe('homepage coordination demo runs the real planner', () => {
  it('starts with every need blocked, each for a different reason', () => {
    const m = met([]);
    expect(m.ids).toEqual([]);
    expect(new Set(Object.values(m.unmet)).size).toBe(3);
  });
  it('each fix unblocks exactly its need', () => {
    expect(met(['window']).ids).toEqual(['n-laptop']);
    expect(met(['driver']).ids).toEqual(['n-desk']);
    expect(met(['donation']).ids).toEqual(['n-chair']);
  });
  it('all three fixes complete the request, with the desk carried by the volunteer', () => {
    const m = met(['window', 'driver', 'donation']);
    expect(m.ids).toEqual(['n-chair', 'n-desk', 'n-laptop']);
    expect(m.r.allocations.find((a) => a.needId === 'n-desk')?.route).toBe('volunteer');
  });
});
