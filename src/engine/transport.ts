/**
 * Volunteer transport pool. Assigns allocations that need a driver to concrete trips:
 *  - a trip carries items from ONE donor location to ONE requester;
 *  - load <= vehicle capacity; every item must physically fit the vehicle;
 *  - each trip occupies one hour inside a window shared by volunteer, donor and requester;
 *  - a volunteer is never booked for two trips in the same hour (no double-booking);
 *  - a volunteer makes at most `maxTrips` trips.
 */
import { KIND_BY_ID } from './catalog';
import { overlap, zoneDistance } from './compat';
import type { Allocation, Community, Goal, Listing, TransportOffer, Trip, Window } from './types';

interface VolunteerState {
  offer: TransportOffer;
  trips: number;
  busy: Set<string>;
}

export class TransportPool {
  private readonly vols: VolunteerState[];
  readonly trips: Trip[] = [];
  private seq = 0;

  constructor(private readonly c: Community) {
    this.vols = c.transport.filter((t) => t.status === 'active').map((offer) => ({ offer, trips: 0, busy: new Set() }));
  }

  private groupKey(listing: Listing, goal: Goal): string {
    return `${listing.ownerId}|${listing.zone}|${goal.id}`;
  }

  /** Earliest free hour for this volunteer inside the shared window of all three parties. */
  private freeHour(v: VolunteerState, listing: Listing, goal: Goal): Window | null {
    const options: Window[] = [];
    for (const a of v.offer.windows) for (const b of listing.windows) {
      const ab = overlap(a, b);
      if (!ab) continue;
      for (const g of goal.windows) {
        const w = overlap(ab, g);
        if (w) options.push(w);
      }
    }
    options.sort((x, y) => x.day - y.day || x.start - y.start);
    for (const w of options) for (let h = Math.ceil(w.start); h + 1 <= w.end; h++) {
      if (!v.busy.has(`${w.day}:${h}`)) return { day: w.day, start: h, end: h + 1 };
    }
    return null;
  }

  private tripDistance(v: VolunteerState, listing: Listing, goal: Goal): number {
    return zoneDistance(this.c.zones, v.offer.zone, listing.zone) + zoneDistance(this.c.zones, listing.zone, goal.zone);
  }

  /**
   * Try to carry `alloc`. Mutates alloc (route/transportId/tripId/window) on success.
   * `preferTransportId` lets replanning keep a volunteer that is still available.
   */
  tryAdd(alloc: Allocation, listing: Listing, goal: Goal, preferTransportId?: string): boolean {
    const itemVolume = KIND_BY_ID[listing.kind]?.volume ?? 1;
    const load = itemVolume * alloc.quantity;
    const key = this.groupKey(listing, goal);

    // 1) consolidate into an existing trip for the same donor → requester pair
    for (const trip of this.trips) {
      const v = this.vols.find((x) => x.offer.id === trip.transportId)!;
      if (trip.key === key && trip.load + load <= v.offer.capacity) {
        trip.load += load;
        trip.allocationIds.push(alloc.id);
        Object.assign(alloc, { route: 'volunteer', transportId: v.offer.id, tripId: trip.id, window: trip.window });
        return true;
      }
    }

    // 2) a new trip with the best-suited volunteer: smallest vehicle that fits, then least driving
    const candidates = this.vols
      .filter((v) => v.trips < v.offer.maxTrips && itemVolume <= v.offer.capacity && load <= v.offer.capacity)
      .filter((v) => Math.max(zoneDistance(this.c.zones, v.offer.zone, listing.zone), zoneDistance(this.c.zones, v.offer.zone, goal.zone)) <= v.offer.rangeKm)
      .map((v) => ({ v, hour: this.freeHour(v, listing, goal), km: this.tripDistance(v, listing, goal) }))
      .filter((x) => x.hour !== null)
      .sort((a, b) =>
        (b.v.offer.id === preferTransportId ? 1 : 0) - (a.v.offer.id === preferTransportId ? 1 : 0) ||
        a.v.offer.capacity - b.v.offer.capacity || a.km - b.km || a.v.offer.id.localeCompare(b.v.offer.id));
    const pick = candidates[0];
    if (!pick || !pick.hour) return false;
    pick.v.trips++;
    pick.v.busy.add(`${pick.hour.day}:${pick.hour.start}`);
    const trip: Trip = {
      id: `trip-${++this.seq}`, transportId: pick.v.offer.id, window: pick.hour, load, allocationIds: [alloc.id], key, km: Math.round(pick.km * 10) / 10,
    };
    this.trips.push(trip);
    Object.assign(alloc, { route: 'volunteer', transportId: pick.v.offer.id, tripId: trip.id, window: pick.hour });
    return true;
  }

  /** Total volunteer driving distance (km). */
  totalKm(): number {
    return Math.round(this.trips.reduce((s, t) => s + t.km, 0) * 10) / 10;
  }
}
