import { describe, expect, it } from 'vitest';
import { createCommunity } from '../../src/data/seed';
import { syntheticHistory } from '../../src/data/history';
import { plan } from '../../src/engine/allocate';
import { zoneDistance } from '../../src/engine/compat';
import { approx, buildMap, DEFAULT_FILTERS } from '../../src/engine/mapdata';
import { backtest, forecastAhead, predict } from '../../src/engine/forecast';

describe('community map', () => {
  const c = createCommunity();
  const r = plan(c);
  it('markers stay within 0.9 km of their neighbourhood and are stable', () => {
    const p = approx(c, 'east', 'x1');
    const z = c.zones.find((x) => x.id === 'east')!;
    expect(Math.hypot(p.x - z.x, p.y - z.y)).toBeLessThanOrEqual(0.9);
    expect(approx(c, 'east', 'x1')).toEqual(p);
  });
  it('filters: category, urgency, availability, distance, transport', () => {
    const all = buildMap(c, r);
    expect(all.resources.length).toBe(c.listings.filter((l) => l.status === 'active').length);
    const elec = buildMap(c, r, { ...DEFAULT_FILTERS, categories: ['electronics'] });
    expect(elec.resources.every((m) => m.category === 'electronics')).toBe(true);
    expect(elec.resources.length).toBeLessThan(all.resources.length);
    expect(buildMap(c, r, { ...DEFAULT_FILTERS, minUrgency: 3 }).requests.every((m) => m.urgency === 3)).toBe(true);
    expect(buildMap(c, r, { ...DEFAULT_FILTERS, availableOnly: true }).resources.every((m) => m.left > 0)).toBe(true);
    const near = buildMap(c, r, { ...DEFAULT_FILTERS, origin: 'east', maxKm: 3 });
    expect(near.resources.every((m) => zoneDistance(c.zones, 'east', m.zone) <= 3)).toBe(true);
    const blocked = buildMap(c, r, { ...DEFAULT_FILTERS, transport: 'blocked' });
    expect(blocked.requests.every((m) => m.reasons.some((x) => x === 'transport-unavailable' || x === 'schedule-conflict'))).toBe(true);
    expect(blocked.flows).toHaveLength(0);
    const vol = buildMap(c, r, { ...DEFAULT_FILTERS, transport: 'volunteer' });
    expect(vol.flows.every((f) => f.route === 'volunteer')).toBe(true);
  });
  it('zone shortages add up to the requests shown', () => {
    const d = buildMap(c, r);
    expect(d.zones.reduce((s, z) => s + z.missing, 0)).toBe(d.requests.reduce((s, q) => s + q.needed - q.matched, 0));
  });
});

describe('forecast', () => {
  it('methods use only past data', () => {
    const s = [1, 2, 3, 4, 5, 6];
    expect(predict(s, 3, 'naive')).toBe(3);
    expect(predict(s, 5, 'ma4')).toBe(3.5);
  });
  it('backtest errors are non-negative and the synthetic history is labelled deterministic', () => {
    const h = syntheticHistory();
    expect(syntheticHistory()).toEqual(h);
    const series = h.filter((x) => x.fn === 'school-kit').map((x) => x.requested);
    const e = backtest(series);
    for (const v of Object.values(e)) expect(v).toBeGreaterThanOrEqual(0);
    expect(forecastAhead(series, 'seasonal', 4).every((v) => v >= 0)).toBe(true);
  });
});
