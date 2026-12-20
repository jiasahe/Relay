/**
 * Relay Winter — ONE SIMULATED winter-storm scenario in the fictional town of Riverbend.
 * Every household, supply point, warming center and driver is synthetic. Nothing here comes from or goes to
 * real emergency services. All results shown in the app are computed by Relay's planner from these records.
 */
import { mkVol } from '../engine/bottleneck';
import type { Trial } from '../engine/pulse';
import type { Community, Goal, Listing, Need, Participant, TransportOffer, Window } from '../engine/types';
import { ZONES } from './seed';

/** Storm day: Saturday. */
const DAY = (s: number, e: number): Window[] => [{ day: 5, start: s, end: e }];

const P = (id: string, name: string, kind: Participant['kind'], zone: string): Participant => ({ id, name, kind, zone, languages: ['en', 'es'], verified: kind !== 'family' && kind !== 'individual' });
const L = (id: string, ownerId: string, title: string, kind: string, quantity: number, zone: string, opts: Partial<Listing> = {}): Listing => ({
  id, ownerId, title, description: '', kind, attributes: {}, quantity, condition: 'good', mode: 'donate', zone, windows: DAY(9, 17), canDeliver: false, deliveryRangeKm: 0,
  restrictions: [], status: 'active', createdAt: Date.UTC(2026, 11, 19), synthetic: true, ...opts,
});
let nid = 0;
const N = (goalId: string, fn: string, kind: string, label: string, quantity: number, urgency: 1 | 2 | 3 = 3): Need => ({
  id: `${goalId}-n${++nid}`, goalId, fn, kind, label, quantity, urgency, requires: {}, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true,
});
const H = (n: number, zone: string, title: string, needs: (g: string) => Need[], canPickUp = false): Goal => {
  const id = `w-h${n}`;
  return { id, requesterId: `w-fam${n}`, title, text: '', zone, windows: DAY(8, 20), canPickUp, pickupRangeKm: canPickUp ? 1 : 0, needs: needs(id), createdAt: Date.UTC(2026, 11, 19, 6), synthetic: true };
};

export const WINTER_ZONES = ZONES;

export function winterScenario(): Community {
  nid = 0;
  const participants: Participant[] = [
    P('w-wc-oldtown', 'Old Town Community Center (warming center)', 'community-center', 'oldtown'),
    P('w-wc-north', 'Northgate Library (warming center)', 'library', 'north'),
    P('w-sp-harbor', 'Harbor Food Pantry (supply point)', 'food-pantry', 'harbor'),
    P('w-sp-mill', 'Millbrook Mutual Aid (supply point)', 'nonprofit', 'mill'),
    P('w-shop', 'Old Town Hardware', 'business', 'oldtown'),
    P('w-vol-a', 'Volunteer A (4×4)', 'individual', 'oldtown'),
    P('w-vol-b', 'Volunteer B (car)', 'individual', 'mill'),
    ...Array.from({ length: 10 }, (_, i) => P(`w-fam${i + 1}`, `Household W-${String(i + 1).padStart(2, '0')}`, 'family', ['east', 'east', 'harbor', 'harbor', 'cedar', 'mill', 'north', 'east', 'cedar', 'oldtown'][i]!)),
  ];
  const listings: Listing[] = [
    L('w-food', 'w-sp-harbor', 'Shelf-stable food boxes', 'food-box', 6, 'harbor'),
    L('w-water', 'w-sp-harbor', 'Cases of drinking water', 'water-case', 8, 'harbor'),
    L('w-blankets', 'w-sp-mill', 'Wool blankets', 'blanket', 5, 'mill'),
    L('w-layers', 'w-sp-mill', 'Hats, gloves and scarves', 'warm-set', 4, 'mill'),
    L('w-power', 'w-shop', 'Portable power banks (charged)', 'power-bank', 6, 'oldtown'),
    L('w-seats-oldtown', 'w-wc-oldtown', 'Warming center places + shuttle', 'warming-seat', 6, 'oldtown', { mode: 'service', canDeliver: true, deliveryRangeKm: 2, windows: DAY(8, 22) }),
    L('w-seats-north', 'w-wc-north', 'Warming center places', 'warming-seat', 4, 'north', { mode: 'service', windows: DAY(10, 18) }),
  ];
  const transport: TransportOffer[] = [
    { id: 'w-drv-a', ownerId: 'w-vol-a', name: 'Volunteer A', vehicle: 'suv', capacity: 10, zone: 'oldtown', rangeKm: 7, windows: DAY(9, 15), maxTrips: 3, status: 'active', synthetic: true },
    { id: 'w-drv-b', ownerId: 'w-vol-b', name: 'Volunteer B', vehicle: 'car', capacity: 6, zone: 'mill', rangeKm: 6, windows: DAY(12, 17), maxTrips: 2, status: 'active', synthetic: true },
  ];
  const goals: Goal[] = [
    H(1, 'east', 'No heat, two children', (g) => [N(g, 'bedding', 'blanket', 'Blankets', 2), N(g, 'water', 'water-case', 'Drinking water', 1), N(g, 'power', 'power-bank', 'Power bank', 1)]),
    H(2, 'east', 'Older adult, furnace out', (g) => [N(g, 'warm-space', 'warming-seat', 'Place at a warming center', 2)]),
    H(3, 'harbor', 'Snowed in, running out of food', (g) => [N(g, 'food-box', 'food-box', 'Food box', 1), N(g, 'water', 'water-case', 'Drinking water', 2)]),
    H(4, 'harbor', 'Medical device needs power', (g) => [N(g, 'warm-space', 'warming-seat', 'Place at a warming center', 1), N(g, 'power', 'power-bank', 'Power bank', 1)]),
    H(5, 'cedar', 'Cold apartment, newborn', (g) => [N(g, 'bedding', 'blanket', 'Blankets', 2), N(g, 'food-box', 'food-box', 'Food box', 1)]),
    H(6, 'mill', 'Needs warm clothing', (g) => [N(g, 'bedding', 'blanket', 'Blanket', 1), N(g, 'warm-layers', 'warm-set', 'Hats and gloves', 1)], true),
    H(7, 'north', 'Power out, can walk', (g) => [N(g, 'warm-space', 'warming-seat', 'Place at a warming center', 1)], true),
    H(8, 'east', 'No groceries', (g) => [N(g, 'food-box', 'food-box', 'Food box', 1), N(g, 'water', 'water-case', 'Drinking water', 1)]),
    H(9, 'cedar', 'Phone dying, no heat', (g) => [N(g, 'power', 'power-bank', 'Power bank', 1), N(g, 'bedding', 'blanket', 'Blankets', 2)]),
    H(10, 'oldtown', 'Pipes froze, no heat', (g) => [N(g, 'warm-space', 'warming-seat', 'Place at a warming center', 2)]),
  ];
  return { zones: ZONES.map((z) => ({ ...z })), participants, listings, transport, goals };
}

export type WinterTrialId = 'driver' | 'center' | 'blankets' | 'closure' | 'vehicle';
/** Interventions and stress tests. Each edits a copy of the community; the planner does the rest. */
export const WINTER_TRIALS: Record<WinterTrialId, Trial & { kind: 'help' | 'stress' }> = {
  driver: { id: 'driver', kind: 'help', apply: (c) => ({ ...c, participants: [...c.participants, P('w-vol-c', 'Volunteer C (van)', 'individual', 'oldtown')], transport: [...c.transport, { ...mkVol('w-drv-new', 'oldtown', 'van', 30, DAY(9, 17), 4), ownerId: 'w-vol-c', name: 'Volunteer C', synthetic: true }] }) },
  center: { id: 'center', kind: 'help', apply: (c) => ({
    ...c, participants: [...c.participants, P('w-wc-east', 'Eastside Church Hall (new warming center)', 'community-center', 'east')],
    listings: [...c.listings, L('w-seats-east', 'w-wc-east', 'Warming center places + shuttle', 'warming-seat', 6, 'east', { mode: 'service', canDeliver: true, deliveryRangeKm: 2, windows: DAY(8, 22) })],
  }) },
  blankets: { id: 'blankets', kind: 'help', apply: (c) => ({ ...c, listings: [...c.listings, L('w-blankets-2', 'w-sp-mill', 'Donated blankets (second batch)', 'blanket', 15, 'mill')] }) },
  // modelled as a detour: every trip to or from Harbor is about 6 km longer
  closure: { id: 'closure', kind: 'stress', apply: (c) => ({ ...c, zones: c.zones.map((z) => (z.id === 'harbor' ? { ...z, x: z.x + 3.6, y: z.y - 4.8 } : z)) }) },
  vehicle: { id: 'vehicle', kind: 'stress', apply: (c) => ({ ...c, transport: c.transport.map((t) => (t.id === 'w-drv-a' ? { ...t, status: 'cancelled' as const } : t)) }) },
};
