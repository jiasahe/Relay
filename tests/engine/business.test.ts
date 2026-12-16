import { describe, expect, it } from 'vitest';
import { createCommunity } from '../../src/data/seed';
import { plan } from '../../src/engine/allocate';
import { businessReport, perUnitCents, recordsCsv } from '../../src/engine/business';

const costs = { disposalCentsPerUnit: 4500, storageCentsPerUnitMonth: 800, monthsStored: 3, kgPerUnit: 18 };

describe('relay for business', () => {
  const c = createCommunity();
  const r = plan(c);
  it('savings: integer cents from the business’s own inputs; realized only counts handed-over units', () => {
    expect(perUnitCents(costs)).toBe(6900);
    const rep = businessReport(c, r, 'northwind', costs);
    expect(Number.isInteger(rep.savings.estimated)).toBe(true);
    expect(rep.savings.realized).toBe(0); // nothing handed over yet
    expect(rep.savings.estimated).toBe((rep.units.proposed + rep.units.agreed + rep.units.done) * 6900);
    // hand over one allocation → realized moves
    const a = r.allocations.find((x) => c.listings.find((l) => l.id === x.listingId)?.ownerId === 'northwind')!;
    const r2 = { ...r, allocations: r.allocations.map((x) => (x.id === a.id ? { ...x, state: 'delivered' as const } : x)) };
    const rep2 = businessReport(c, r2, 'northwind', costs, { [a.id]: [{ state: 'delivered', at: Date.UTC(2026, 11, 12), by: 'x' }] });
    expect(rep2.savings.realized).toBe(a.quantity * 6900);
    expect(rep2.units.done).toBe(a.quantity);
  });
  it('records never name households and carry the no-tax-claim header', () => {
    const r2 = { ...r, allocations: r.allocations.map((x) => ({ ...x, state: 'confirmed' as const })) };
    const rep = businessReport(c, r2, 'northwind', costs);
    expect(rep.records.length).toBeGreaterThan(0);
    for (const row of rep.records.filter((x) => x.recipientType === 'household')) expect(row.recipient).toBe('Household (not named)');
    const csv = recordsCsv(rep.records, 'Northwind');
    expect(csv).toMatch(/not a tax receipt/);
    expect(csv).not.toMatch(/Household [A-Z]-\d\d/); // synthetic household labels never leak
  });
  it('pickups group movements so one visit serves several requests', () => {
    const rep = businessReport(c, r, 'northwind', costs);
    const total = rep.pickups.reduce((s, g) => s + g.items, 0);
    const moved = r.allocations.filter((a) => a.route !== 'none' && c.listings.find((l) => l.id === a.listingId)?.ownerId === 'northwind').reduce((s, a) => s + a.quantity, 0);
    expect(total).toBe(moved);
  });
});
