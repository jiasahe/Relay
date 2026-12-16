/**
 * Compatibility + match scoring.
 *
 * HARD constraints decide eligibility (function, required properties, required attributes,
 * loan vs. keep, safety restrictions, schedule, reachability). SOFT preferences only rank
 * eligible options. Text similarity can never make an ineligible resource eligible.
 */
import { KIND_BY_ID, needsTransport } from './catalog';
import type { Community, Goal, Listing, Need, Participant, TransportOffer, Window, Zone } from './types';

export function zoneDistance(zones: Zone[], a: string, b: string): number {
  const za = zones.find((z) => z.id === a);
  const zb = zones.find((z) => z.id === b);
  if (!za || !zb) return Number.POSITIVE_INFINITY;
  return Math.round(Math.hypot(za.x - zb.x, za.y - zb.y) * 10) / 10;
}

/** Overlap of two windows, or null. */
export function overlap(a: Window, b: Window): Window | null {
  if (a.day !== b.day) return null;
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  return end - start >= 1 ? { day: a.day, start, end } : null; // at least one hour together
}

/** Earliest common window across several sets of windows (all parties available together). */
export function commonWindow(...sets: Window[][]): Window | null {
  const [first, ...rest] = sets;
  if (!first) return null;
  let candidates: Window[] = first;
  for (const set of rest) {
    const next: Window[] = [];
    for (const a of candidates) for (const b of set) {
      const o = overlap(a, b);
      if (o) next.push(o);
    }
    candidates = next;
    if (!candidates.length) return null;
  }
  return [...candidates].sort((x, y) => x.day - y.day || x.start - y.start)[0] ?? null;
}

export type Route = 'pickup' | 'delivery' | 'volunteer' | 'none';

export interface MatchCheck {
  eligible: boolean;
  /** Eligible apart from logistics (schedule/range/transport)? Used for bottleneck analysis. */
  compatibleItem: boolean;
  substitute: boolean;
  score: number;
  route: Route;
  window: Window | null;
  distanceKm: number;
  reasons: string[];
  blockers: string[];
  blockerKind?: 'item' | 'schedule' | 'range' | 'transport' | 'restriction' | 'declined';
}

const CONDITION_SCORE = { new: 1, 'like-new': 0.95, good: 0.85, fair: 0.7 } as const;

export function tokens(s: string): Set<string> {
  return new Set(
    s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9]+/).filter((t) => t.length > 2),
  );
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Effective property value of a listing (lending turns `permanent` off). */
function prop(listing: Listing, key: string): boolean | string | number | undefined {
  const k = KIND_BY_ID[listing.kind];
  if (key === 'permanent') return listing.mode !== 'lend' && !!k?.props.permanent;
  if (k && key in k.props) return k.props[key];
  return listing.attributes[key];
}

/** Can any active volunteer in principle serve this pair (range + three-way schedule)? */
export function transportCandidates(c: Community, listing: Listing, goal: Goal): TransportOffer[] {
  return c.transport.filter((t) => {
    if (t.status !== 'active') return false;
    const reach = Math.max(zoneDistance(c.zones, t.zone, listing.zone), zoneDistance(c.zones, t.zone, goal.zone));
    if (reach > t.rangeKm) return false;
    return commonWindow(t.windows, listing.windows, goal.windows) !== null;
  });
}

export function checkMatch(c: Community, need: Need, goal: Goal, listing: Listing, requesterArg?: Participant): MatchCheck {
  const requester = requesterArg ?? c.participants.find((p) => p.id === goal.requesterId);
  const reasons: string[] = [];
  const blockers: string[] = [];
  const kind = KIND_BY_ID[listing.kind];
  const distanceKm = zoneDistance(c.zones, listing.zone, goal.zone);
  const fail = (b: string, blockerKind: MatchCheck['blockerKind'], compatibleItem = false): MatchCheck => ({
    eligible: false, compatibleItem, substitute: false, score: 0, route: 'none', window: null, distanceKm, reasons, blockers: [...blockers, b], blockerKind,
  });

  if (!kind || listing.status !== 'active' || listing.quantity <= 0) return fail('Listing is not available', 'item');
  if (kind.fn !== need.fn) return fail(`Serves "${kind.fn}", not "${need.fn}"`, 'item');

  const exact = !need.kind || need.kind === listing.kind;
  if (!exact && need.declinedKinds?.includes(listing.kind)) return fail(`Requester declined ${kind.label.en} as a substitute`, 'declined');
  if (!exact && !need.acceptSubstitutes) return fail(`Requester asked for ${KIND_BY_ID[need.kind!]?.label.en ?? need.kind} only`, 'item');

  for (const [key, want] of Object.entries(need.requires)) {
    const have = prop(listing, key);
    if (typeof want === 'boolean') {
      if (want && have !== true) return fail(`Does not meet requirement: ${key}`, 'item');
    } else if (kind.matchAttrs.includes(key) || key in listing.attributes) {
      if (have === undefined || String(have).toLowerCase() !== String(want).toLowerCase())
        return fail(`${key} is ${have ?? 'unspecified'}, needs ${want}`, 'item');
    }
  }
  if (listing.restrictions.includes('organizations-only') && requester && ['individual', 'family'].includes(requester.kind))
    return fail('Donor only gives to organisations', 'restriction', true);
  if (listing.restrictions.includes('schools-only') && requester && !['school', 'university'].includes(requester.kind))
    return fail('Donor only gives to schools', 'restriction', true);

  reasons.push(exact ? `Exact match: ${kind.label.en}` : `Substitute: ${kind.label.en} also provides "${need.label}"`);
  for (const key of Object.keys(need.requires)) reasons.push(`Meets requirement: ${key}`);

  // ---- logistics ----
  let route: Route = 'none';
  let window: Window | null = null;
  if (!needsTransport(listing.kind)) {
    const remote = kind.props.inPerson === false || listing.kind === 'library-computer';
    window = commonWindow(listing.windows, goal.windows);
    if (!window) return fail('No overlapping time with the provider', 'schedule', true);
    if (!remote && distanceKm > Math.max(listing.deliveryRangeKm, goal.canPickUp ? goal.pickupRangeKm : 0))
      return fail(`${distanceKm} km away, outside both travel ranges`, 'range', true);
    route = 'none';
    reasons.push(remote ? 'Remote/on-site service — no transport needed' : `Service within reach (${distanceKm} km)`);
  } else {
    const shared = commonWindow(listing.windows, goal.windows);
    if (listing.canDeliver && distanceKm <= listing.deliveryRangeKm && shared) {
      route = 'delivery'; window = shared; reasons.push(`Donor can deliver ${distanceKm} km`);
    } else if (goal.canPickUp && distanceKm <= goal.pickupRangeKm && shared) {
      route = 'pickup'; window = shared; reasons.push(`Requester can pick up ${distanceKm} km away`);
    } else {
      const vols = transportCandidates(c, listing, goal);
      if (!vols.length) {
        const why = !shared && (listing.canDeliver || goal.canPickUp) ? 'schedule' : 'transport';
        return fail(why === 'schedule' ? 'Donor and requester are never free at the same time, and no volunteer bridges it' : 'Needs transport, and no volunteer can reach both in a shared time', why, true);
      }
      route = 'volunteer'; window = commonWindow(vols[0]!.windows, listing.windows, goal.windows);
      reasons.push(`Needs a volunteer driver (${vols.length} possible)`);
    }
  }

  // ---- soft score ----
  // a generic need ("any computer") still prefers the best-fitting kind
  const fit = need.kind ? (exact ? 1 : kind.substituteFit) : kind.substituteFit;
  const prefKeys = Object.keys(need.prefers);
  const prefMet = prefKeys.filter((k) => String(prop(listing, k)) === String(need.prefers[k])).length;
  const prefScore = prefKeys.length ? prefMet / prefKeys.length : 1;
  if (prefKeys.length) reasons.push(`Preferences met: ${prefMet}/${prefKeys.length}`);
  const distScore = Math.exp(-distanceKm / 15);
  const text = jaccard(tokens(`${need.label} ${goal.text}`), tokens(`${listing.title} ${listing.description}`));
  const score = 0.45 * fit + 0.15 * prefScore + 0.1 * CONDITION_SCORE[listing.condition] + 0.2 * distScore + 0.1 * Math.min(1, text * 3);
  return { eligible: true, compatibleItem: true, substitute: !exact, score: Math.round(score * 1000) / 1000, route, window, distanceKm, reasons, blockers };
}
