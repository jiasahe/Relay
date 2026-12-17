/**
 * SYNTHETIC seasonal drives for the demo community (fictional Riverbend, December 2026).
 * Kept separate from createCommunity() so the benchmark seed stays exactly comparable with earlier results.
 * Every number shown for these drives is computed by the planner from these records — nothing is hardcoded.
 */
import { KIND_BY_ID } from '../engine/catalog';
import type { Campaign, CampaignTheme, Community, Goal, Listing, Need, Window } from '../engine/types';

const W = (day: number, start: number, end: number): Window => ({ day, start, end });
const days = (ds: number[], s: number, e: number) => ds.map((d) => W(d, s, e));
const DEC = (d: number, h = 14) => Date.UTC(2026, 11, d, h);
const SAT = [W(5, 9, 14)];
const EVE_SAT = [...days([0, 1, 2, 3, 4], 17, 20), W(5, 9, 15)];

function camp(id: string, organizerId: string, theme: CampaignTheme, zone: string, title: string, description: string, start: number, end: number, openToRequests = true): Campaign {
  return { id, organizerId, title, description, theme, zone, startsAt: DEC(start), endsAt: DEC(end), status: 'active', createdAt: DEC(start), openToRequests, synthetic: true };
}
function L(id: string, owner: string, kind: string, quantity: number, campaignId: string, zone: string, o: Partial<Listing> = {}): Listing {
  const k = KIND_BY_ID[kind]!;
  return {
    id, ownerId: owner, title: o.title ?? k.label.en, description: o.description ?? '', kind, attributes: o.attributes ?? {}, quantity, condition: o.condition ?? 'like-new',
    mode: k.volume === 0 ? 'service' : 'donate', zone, windows: o.windows ?? SAT, canDeliver: o.canDeliver ?? false, deliveryRangeKm: o.deliveryRangeKm ?? 0,
    restrictions: o.restrictions ?? ['campaign-only'], status: 'active', createdAt: o.createdAt ?? DEC(5), campaignId, details: o.details, synthetic: true,
  };
}
let n = 0;
const N = (goalId: string, fn: string, quantity: number, label: string, o: Partial<Need> = {}): Need => ({
  id: `${goalId}-s${++n}`, goalId, fn, kind: o.kind, label, quantity, urgency: o.urgency ?? 2, requires: o.requires ?? {}, prefers: {}, acceptSubstitutes: o.acceptSubstitutes ?? true, dependsOn: [], essential: o.essential ?? true,
});
function G(id: string, requesterId: string, zone: string, title: string, campaignId: string, needs: (g: string) => Need[], o: Partial<Goal> = {}): Goal {
  return { id, requesterId, title, text: '', zone, windows: o.windows ?? EVE_SAT, canPickUp: o.canPickUp ?? false, pickupRangeKm: o.pickupRangeKm ?? 0, needs: needs(id), createdAt: o.createdAt ?? DEC(6), campaignId, synthetic: true };
}

export function seasonalCampaigns(): Campaign[] {
  return [
    camp('c-winter', 'cc', 'winter', 'east', 'Winter warmth drive', 'Coats, hats, gloves and blankets for families and residents who need them this winter. Eastside Community Center collects and hands out; volunteers drive.', 1, 31),
    camp('c-toys', 'lib', 'winter', 'oldtown', 'Toy and book drive', 'New or like-new toys, games and books for children of all ages and traditions — for any winter celebration or simply for the season.', 1, 22),
    camp('c-meals', 'pantry', 'winter', 'harbor', 'Seasonal meal kits', 'Sealed groceries for a family meal during the winter holidays. Halal and vegetarian kits requested too. Only unopened, in-date food.', 5, 24),
    camp('c-essentials', 'mutual', 'winter', 'west', 'Household essentials', 'Hygiene kits, bedding and blankets for neighbours setting up a home or getting through the cold months.', 1, 31),
    camp('c-volunteer', 'city', 'event', 'oldtown', 'Winter volunteering', 'Help sort donations, pack kits and serve at the community meal. Two-hour shifts.', 10, 31, false),
  ];
}

/** Demo records attached to the drives: what organisers and households asked for, and what donors pledged. */
export function seasonalRecords(): { goals: Goal[]; listings: Listing[] } {
  n = 0;
  const goals: Goal[] = [
    G('goal-c-winter', 'cc', 'east', 'Winter warmth: coats and blankets to hand out', 'c-winter', (g) => [
      N(g, 'coat', 10, 'Winter coats, youth M', { requires: { size: 'youth-M' }, urgency: 3 }),
      N(g, 'coat', 8, 'Winter coats, adult L', { requires: { size: 'adult-L' }, urgency: 3 }),
      N(g, 'warm-layers', 20, 'Hat, gloves and scarf sets'),
      N(g, 'bedding', 12, 'Warm blankets', { kind: 'blanket' }),
    ], { windows: days([1, 3], 15, 19).concat(SAT), canPickUp: true, pickupRangeKm: 8 }),
    G('goal-c-winter-famC', 'famC', 'west', 'Coats for two children', 'c-winter', (g) => [
      N(g, 'coat', 1, 'Winter coat, youth S', { requires: { size: 'youth-S' }, urgency: 3 }),
      N(g, 'coat', 1, 'Winter coat, kids 10', { requires: { size: 'kids-10' }, urgency: 3 }),
      N(g, 'warm-layers', 2, 'Hats and gloves'),
    ]),
    G('goal-c-toys', 'lib', 'oldtown', 'Toys and books for 40 children', 'c-toys', (g) => [
      N(g, 'toys', 40, 'Toys and games, ages 3–12'),
      N(g, 'books', 60, 'Children’s and young adult books'),
    ], { windows: days([0, 1, 2, 3, 4], 10, 18).concat(SAT), canPickUp: true, pickupRangeKm: 6 }),
    G('goal-c-meals', 'pantry', 'harbor', 'Meal kits for 30 families', 'c-meals', (g) => [
      N(g, 'meal', 30, 'Seasonal meal kits (sealed)', { urgency: 3 }),
      N(g, 'event-help', 8, 'Volunteers to pack kits (hours)', { essential: false }),
    ], { windows: days([1, 3], 10, 16).concat(SAT), canPickUp: true, pickupRangeKm: 10 }),
    G('goal-c-meals-famE', 'famE', 'harbor', 'Meal for our family', 'c-meals', (g) => [N(g, 'meal', 1, 'Meal kit (halal)', { urgency: 2 })]),
    G('goal-c-essentials', 'mutual', 'west', 'Essentials for 25 households', 'c-essentials', (g) => [
      N(g, 'hygiene', 25, 'Hygiene kits'),
      N(g, 'bedding', 10, 'Bedding sets', { kind: 'bedding-set' }),
    ], { windows: [W(5, 9, 14), W(6, 12, 16)], canPickUp: true, pickupRangeKm: 8 }),
    G('goal-c-volunteer', 'city', 'oldtown', 'Volunteer shifts for the winter drives', 'c-volunteer', (g) => [
      N(g, 'event-help', 24, 'Sorting, packing and serving (hours)'),
    ]),
  ];
  const listings: Listing[] = [
    L('s-coats-u3', 'u3', 'winter-coat', 6, 'c-winter', 'oldtown', { title: 'Kids winter coats, youth M', attributes: { size: 'youth-M' }, windows: SAT, canDeliver: true, deliveryRangeKm: 8 }),
    L('s-coats-u7', 'u7', 'winter-coat', 3, 'c-winter', 'north', { title: 'Adult winter coats, size L', attributes: { size: 'adult-L' }, windows: [W(6, 12, 17)] }),
    L('s-coats-u9', 'u9', 'winter-coat', 1, 'c-winter', 'west', { title: 'Winter coat, youth S', attributes: { size: 'youth-S' }, windows: EVE_SAT, restrictions: [] }),
    L('s-warm-brightline', 'brightline', 'warm-set', 15, 'c-winter', 'north', { title: 'Hat, glove and scarf sets (employee drive)', windows: days([0, 1, 2, 3, 4], 12, 17), canDeliver: true, deliveryRangeKm: 10, condition: 'new' }),
    L('s-blankets-hotel', 'hotel', 'blanket', 20, 'c-winter', 'oldtown', { title: 'Hotel blankets, laundered', windows: days([0, 1, 2, 3, 4], 10, 16), condition: 'good' }),
    L('s-toys-brightline', 'brightline', 'toy', 18, 'c-toys', 'north', { title: 'New toys and games (employee drive)', windows: days([0, 1, 2, 3, 4], 12, 17), canDeliver: true, deliveryRangeKm: 10, condition: 'new' }),
    L('s-toys-u12', 'u12', 'toy', 5, 'c-toys', 'mill', { title: 'Board games and puzzles, complete', windows: [W(5, 10, 13)] }),
    L('s-books-u5', 'u5', 'kids-book', 35, 'c-toys', 'oldtown', { title: 'Picture books and chapter books', windows: SAT, canDeliver: true, deliveryRangeKm: 4 }),
    L('s-meals-market', 'market', 'meal-kit', 12, 'c-meals', 'lake', { title: 'Seasonal meal kits — sealed, shelf-stable', windows: days([1, 3], 10, 16), condition: 'new', details: { storage: 'shelf', sealed: true, bestBefore: '2027-03-01' } }),
    L('s-meals-halal', 'market', 'meal-kit', 4, 'c-meals', 'lake', { title: 'Halal meal kits — sealed', windows: days([1, 3], 10, 16), condition: 'new', details: { storage: 'shelf', sealed: true, bestBefore: '2027-03-01', allergens: 'may contain nuts' } }),
    L('s-hygiene-hotel', 'hotel', 'hygiene-kit', 25, 'c-essentials', 'oldtown', { title: 'Hygiene kits (unused hotel amenities, repacked)', windows: days([0, 1, 2, 3, 4], 10, 16), condition: 'new' }),
    L('s-vol-northwind', 'northwind', 'event-volunteer', 10, 'c-volunteer', 'harbor', { title: 'Employee volunteer hours', windows: [W(5, 9, 13)], restrictions: [] }),
    L('s-vol-u8', 'u8', 'event-volunteer', 4, 'c-volunteer', 'oldtown', { title: 'Can help sort and pack', windows: SAT, restrictions: [] }),
  ];
  return { goals, listings };
}

/** The demo community plus its seasonal drives. */
export function withSeasonalDrives(c: Community): Community {
  const { goals, listings } = seasonalRecords();
  return { ...c, campaigns: [...(c.campaigns ?? []), ...seasonalCampaigns()], goals: [...c.goals, ...goals], listings: [...c.listings, ...listings] };
}
