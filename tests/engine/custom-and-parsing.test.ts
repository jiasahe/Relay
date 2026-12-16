import { describe, expect, it } from 'vitest';
import { kindOf } from '../../src/engine/catalog';
import { checkMatch } from '../../src/engine/compat';
import { extractRequest, sizeOf } from '../../src/engine/extract';
import { validateListing } from '../../src/engine/validate';
import { createCommunity } from '../../src/data/seed';
import type { Goal, Listing } from '../../src/engine/types';

describe('request reading', () => {
  it('a number before one item is not copied to the next item after "and"/"y"', () => {
    const es = extractRequest('Necesitamos una laptop y abrigos de invierno para dos niños, talla youth M.');
    const coat = es.needs.find((n) => n.fn === 'coat')!;
    expect(coat.quantity).toBe(2);
    expect(coat.requires.size).toBe('youth-M');
  });
  it('sizes need an age group, so a bare "M" is not guessed', () => {
    expect(sizeOf('talla juvenil l')).toBe('youth-L');
    expect(sizeOf('adult xl')).toBe('adult-XL');
    expect(sizeOf('kids 10')).toBe('kids-10');
    expect(sizeOf('size m please')).toBeNull();
    expect(sizeOf('ninos, talla')).toBeNull();
  });
});

describe('custom items outside the catalog', () => {
  const c = createCommunity();
  const custom: Listing = {
    id: 'l-x', ownerId: 'u1', title: 'Folding study table', description: '', kind: 'custom:desk', custom: { label: 'Folding study table', fn: 'desk', bulky: true },
    attributes: {}, quantity: 1, condition: 'good', mode: 'donate', zone: 'oldtown', windows: [{ day: 5, start: 9, end: 13 }], canDeliver: true, deliveryRangeKm: 20, restrictions: [], status: 'active', createdAt: 0,
  };
  const goal = (kind?: string): Goal => ({
    id: 'g-x', requesterId: 'famA', title: 'Desk', text: '', zone: 'oldtown', windows: [{ day: 5, start: 9, end: 13 }], canPickUp: true, pickupRangeKm: 10, createdAt: 0,
    needs: [{ id: 'n-x', goalId: 'g-x', fn: 'desk', kind, label: 'Desk', quantity: 1, urgency: 2, requires: {}, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true }],
  });
  it('gets a kind definition from the chosen use, and is bulky for transport', () => {
    expect(kindOf(custom)?.fn).toBe('desk');
    expect(kindOf(custom)?.volume).toBeGreaterThanOrEqual(6);
    expect(kindOf({ kind: 'custom:nope', custom: { label: 'x', fn: 'nope', bulky: false } })).toBeUndefined();
  });
  it('validates without catalog-only attributes', () => {
    expect(validateListing(custom).errors).toEqual([]);
  });
  it('matches needs for that use: directly when any kind is fine, as a substitute when a specific kind was asked for', () => {
    const any = checkMatch(c, goal().needs[0]!, goal(), custom);
    expect(any.eligible).toBe(true);
    expect(any.substitute).toBe(false);
    const specific = checkMatch(c, goal('desk').needs[0]!, goal('desk'), custom);
    expect(specific.eligible).toBe(true);
    expect(specific.substitute).toBe(true);
    const other = checkMatch(c, { ...goal().needs[0]!, fn: 'computing' }, goal(), custom);
    expect(other.eligible).toBe(false);
  });
});
