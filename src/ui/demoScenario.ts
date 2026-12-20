import type { Community, Listing, Need, TransportOffer } from '../engine/types';

/**
 * Practice scenario for the homepage demo (synthetic, labelled in the UI). One household in Eastside needs a laptop,
 * a desk and a chair. Initially each need is blocked for a different reason: schedule, transport, missing supply.
 */
export type Fix = 'donation' | 'driver' | 'window';
const SAT = { day: 5, start: 10, end: 14 };
const WEEKDAYS = [0, 1, 2, 3, 4].map((day) => ({ day, start: 9, end: 17 }));

export function base(): Community {
  const need = (id: string, fn: string, kind: string, label: string): Need => ({ id, goalId: 'demo-g', fn, kind, label, quantity: 1, urgency: 2, requires: {}, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true });
  const listing = (id: string, ownerId: string, title: string, kind: string, zone: string, canDeliver: boolean, windows: Listing['windows']): Listing => ({
    id, ownerId, title, description: '', kind, attributes: {}, quantity: 1, condition: 'good', mode: 'donate', zone, windows, canDeliver, deliveryRangeKm: canDeliver ? 6 : 0, restrictions: [], status: 'active', createdAt: 0, synthetic: true,
  });
  return {
    zones: [{ id: 'z-n', name: 'Northgate', x: 0, y: 3 }, { id: 'z-o', name: 'Old Town', x: 0, y: 0 }, { id: 'z-e', name: 'Eastside', x: 3, y: 0 }],
    participants: [
      { id: 'demo-fam', name: 'Household', kind: 'family', zone: 'z-e', languages: ['en', 'es'], verified: false },
      { id: 'demo-school', name: 'Riverbend Middle School', kind: 'school', zone: 'z-o', languages: ['en'], verified: true },
      { id: 'demo-neigh', name: 'Neighbour', kind: 'individual', zone: 'z-n', languages: ['en'], verified: false },
      { id: 'demo-vol', name: 'Volunteer', kind: 'individual', zone: 'z-o', languages: ['en'], verified: true },
    ],
    listings: [
      listing('demo-laptop', 'demo-school', 'Refurbished laptop', 'laptop', 'z-o', true, WEEKDAYS),
      listing('demo-desk', 'demo-neigh', 'Desk', 'desk', 'z-n', false, [{ day: 5, start: 9, end: 17 }]),
    ],
    transport: [],
    goals: [{
      id: 'demo-g', requesterId: 'demo-fam', title: 'Study setup', text: '', zone: 'z-e', windows: [SAT], canPickUp: false, pickupRangeKm: 0, createdAt: 0, synthetic: true,
      needs: [need('n-laptop', 'computing', 'laptop', 'Laptop'), need('n-desk', 'desk', 'desk', 'Desk'), need('n-chair', 'seating', 'chair', 'Chair')],
    }],
  };
}

export function applyFixes(fixes: Set<Fix>): Community {
  const c = base();
  if (fixes.has('donation')) c.listings.push({ ...c.listings[1]!, id: 'demo-chair', ownerId: 'demo-neigh', title: 'Chair', kind: 'chair', zone: 'z-o', canDeliver: true, deliveryRangeKm: 6, windows: [{ day: 5, start: 9, end: 13 }] });
  if (fixes.has('driver')) c.transport.push({ id: 'demo-van', ownerId: 'demo-vol', name: 'Volunteer', vehicle: 'suv', capacity: 10, zone: 'z-o', rangeKm: 6, windows: [{ day: 5, start: 9, end: 15 }], maxTrips: 2, status: 'active', synthetic: true } satisfies TransportOffer);
  if (fixes.has('window')) c.listings[0] = { ...c.listings[0]!, windows: [...WEEKDAYS, { day: 5, start: 10, end: 12 }] };
  return c;
}

