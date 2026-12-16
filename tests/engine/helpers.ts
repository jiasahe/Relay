import type { Community, Goal, Listing, Need, TransportOffer, Window } from '../../src/engine/types';

export const SAT: Window = { day: 5, start: 9, end: 15 };
export const ZONES = [
  { id: 'a', name: 'A', x: 0, y: 0 },
  { id: 'b', name: 'B', x: 3, y: 0 },
  { id: 'far', name: 'Far', x: 60, y: 0 },
];

let n = 0;
export function listing(kind: string, quantity: number, o: Partial<Listing> = {}): Listing {
  n++;
  return {
    id: o.id ?? `L${n}`, ownerId: o.ownerId ?? 'donor', title: o.title ?? kind, description: o.description ?? '', kind,
    attributes: o.attributes ?? {}, quantity, condition: 'good', mode: o.mode ?? 'donate', lendDays: o.lendDays, zone: o.zone ?? 'a',
    windows: o.windows ?? [SAT], canDeliver: o.canDeliver ?? true, deliveryRangeKm: o.deliveryRangeKm ?? 10, restrictions: o.restrictions ?? [],
    status: o.status ?? 'active', createdAt: o.createdAt ?? n,
  };
}

export function need(fn: string, quantity: number, o: Partial<Need> = {}): Need {
  n++;
  return {
    id: o.id ?? `N${n}`, goalId: o.goalId ?? '', fn, kind: o.kind, label: o.label ?? fn, quantity, urgency: o.urgency ?? 2,
    requires: o.requires ?? {}, prefers: o.prefers ?? {}, acceptSubstitutes: o.acceptSubstitutes ?? true, dependsOn: o.dependsOn ?? [], essential: o.essential ?? true,
    declinedKinds: o.declinedKinds,
  };
}

export function goal(id: string, needs: Need[], o: Partial<Goal> = {}): Goal {
  n++;
  return {
    id, requesterId: o.requesterId ?? `r-${id}`, title: id, text: o.text ?? '', zone: o.zone ?? 'b', windows: o.windows ?? [SAT],
    canPickUp: o.canPickUp ?? false, pickupRangeKm: o.pickupRangeKm ?? 0, needs: needs.map((x) => ({ ...x, goalId: id })), createdAt: o.createdAt ?? n,
  };
}

export function van(id: string, o: Partial<TransportOffer> = {}): TransportOffer {
  return { id, ownerId: `o-${id}`, name: id, vehicle: 'van', capacity: 30, zone: 'a', rangeKm: 20, windows: [SAT], maxTrips: 3, status: 'active', ...o };
}

export function community(listings: Listing[], goals: Goal[], transport: TransportOffer[] = []): Community {
  const ids = new Set([...listings.map((l) => l.ownerId), ...goals.map((g) => g.requesterId)]);
  return {
    zones: ZONES,
    participants: [...ids].map((id) => ({ id, name: id, kind: id.startsWith('school') ? 'school' : 'individual', zone: 'a', languages: ['en'], verified: true })),
    listings, goals, transport,
  };
}
