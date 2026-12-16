/**
 * Bottleneck detection by what-if analysis. For each candidate intervention (one more volunteer
 * driver, a few more units of a scarce item, a longer donor pickup window) the REAL allocator is
 * re-run on a copy of the community and the gain is measured. Nothing is estimated.
 */
import { plan, type PlanOptions } from './allocate';
import { metrics, type Metrics } from './analytics';
import { KIND_BY_ID, kindsForFunction } from './catalog';
import type { Community, Listing, PlanResult, TransportOffer, Window } from './types';

export interface Intervention {
  id: string;
  kind: 'volunteer' | 'supply' | 'window';
  title: string;
  detail: string;
  /** Machine-readable form of title/detail for translation. */
  code: 'vol-weekday' | 'vol-weekend' | 'supply' | 'window-sat';
  p: Record<string, string | number>;
  apply: (c: Community) => Community;
}

export interface BottleneckResult {
  intervention: Omit<Intervention, 'apply'>;
  goalsCompletedGain: number;
  needsMetGain: number;
  unitsGain: number;
  requestsHelped: string[];
  after: Metrics;
}

/** The zone closest to the middle of the community — where a hypothetical resource is placed. */
function hubZone(c: Community): string {
  const cx = c.zones.reduce((s, z) => s + z.x, 0) / c.zones.length;
  const cy = c.zones.reduce((s, z) => s + z.y, 0) / c.zones.length;
  return [...c.zones].sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0]?.id ?? '';
}
const BROAD: Window[] = [0, 1, 2, 3, 4].map((d) => ({ day: d, start: 9, end: 17 }));

export function candidateInterventions(c: Community, base: PlanResult): Intervention[] {
  const out: Intervention[] = [];
  const hub = hubZone(c);
  const hubName = c.zones.find((z) => z.id === hub)?.name ?? hub;
  const needById = new Map(c.goals.flatMap((g) => g.needs.map((n) => [n.id, n] as const)));
  const transportish = base.unmet.filter((u) => u.reason === 'transport-unavailable' || u.reason === 'schedule-conflict');
  if (transportish.length) {
    for (const [vehicle, cap] of [['van', 30], ['car', 8]] as const) {
      out.push({
        id: `vol-weekday-${vehicle}`, kind: 'volunteer', code: 'vol-weekday', p: { vehicle, cap, hub: hubName },
        title: `One more ${vehicle} driver, weekday daytime`,
        detail: `A volunteer ${vehicle} (capacity ${cap}) based in ${hubName}, Mon–Fri 9–17, up to 4 trips.`,
        apply: (x) => ({ ...x, transport: [...x.transport, mkVol(`what-if-${vehicle}-wd`, hub, vehicle, cap, BROAD, 4)] }),
      });
    }
    out.push({
      id: 'vol-weekend-van', kind: 'volunteer', code: 'vol-weekend', p: { hub: hubName }, title: 'One more van driver, Saturday',
      detail: `A volunteer van (capacity 30) based in ${hubName}, Saturday 9–17, up to 4 trips.`,
      apply: (x) => ({ ...x, transport: [...x.transport, mkVol('what-if-van-sat', hub, 'van', 30, [{ day: 5, start: 9, end: 17 }], 4)] }),
    });
  }
  // supply: for each function with unmet demand, add the most-requested exact kind
  const shortByKind = new Map<string, number>();
  for (const u of base.unmet) {
    if (u.reason !== 'all-compatible-taken' && u.reason !== 'no-compatible-supply') continue;
    const n = needById.get(u.needId)!;
    const kind = n.kind ?? kindsForFunction(n.fn).find((k) => satisfies(k.id, n.requires))?.id;
    if (!kind) continue;
    shortByKind.set(kind, (shortByKind.get(kind) ?? 0) + u.missing);
  }
  for (const [kind, missing] of [...shortByKind.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    const units = Math.min(missing, 5);
    const label = KIND_BY_ID[kind]?.label.en ?? kind;
    // attribute-specific needs (sizes, grades): add the attribute most often missing
    const attrs = mostMissingAttrs(c, base, kind);
    out.push({
      id: `supply-${kind}`, kind: 'supply', code: 'supply', p: { units, kind, attrs: Object.values(attrs).join(', '), hub: hubName }, title: `${units} more: ${label}${Object.keys(attrs).length ? ` (${Object.values(attrs).join(', ')})` : ''}`,
      detail: `${units} units dropped off at a ${hubName} hub, deliverable within 12 km on weekdays.`,
      apply: (x) => ({ ...x, listings: [...x.listings, mkListing(`what-if-${kind}`, hub, kind, units, attrs)] }),
    });
  }
  // windows: donors whose items were compatible but blocked by schedule → add a Saturday window
  const scheduleBlocked = base.unmet.filter((u) => u.reason === 'schedule-conflict');
  if (scheduleBlocked.length) {
    out.push({
      id: 'window-saturday', kind: 'window', code: 'window-sat', p: {}, title: 'Donors add a Saturday-morning pickup window',
      detail: 'Every donor listing with only weekday windows also allows Saturday 9–12.',
      apply: (x) => ({ ...x, listings: x.listings.map((l) => (l.windows.some((w) => w.day >= 5) ? l : { ...l, windows: [...l.windows, { day: 5, start: 9, end: 12 }] })) }),
    });
  }
  return out;
}

function satisfies(kindId: string, requires: Record<string, string | number | boolean>): boolean {
  const k = KIND_BY_ID[kindId]!;
  return Object.entries(requires).every(([key, v]) => typeof v !== 'boolean' || !v || k.props[key] === true);
}

function mostMissingAttrs(c: Community, base: PlanResult, kind: string): Record<string, string | number> {
  const k = KIND_BY_ID[kind]!;
  if (!k.matchAttrs.length) return {};
  const needById = new Map(c.goals.flatMap((g) => g.needs.map((n) => [n.id, n] as const)));
  const count = new Map<string, number>();
  for (const u of base.unmet) {
    const n = needById.get(u.needId)!;
    if (n.fn !== k.fn) continue;
    const key = k.matchAttrs.map((a) => `${a}=${n.requires[a] ?? ''}`).join('&');
    count.set(key, (count.get(key) ?? 0) + u.missing);
  }
  const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!best) return {};
  return Object.fromEntries(best.split('&').map((p) => p.split('=')).filter(([, v]) => v).map(([a, v]) => [a!, Number.isNaN(Number(v)) ? v! : Number(v)]));
}

export function mkVol(id: string, zone: string, vehicle: TransportOffer['vehicle'], capacity: number, windows: Window[], maxTrips: number): TransportOffer {
  return { id, ownerId: 'what-if', name: 'Hypothetical volunteer', vehicle, capacity, zone, rangeKm: 14, windows, maxTrips, status: 'active' };
}

export function mkListing(id: string, zone: string, kind: string, quantity: number, attributes: Record<string, string | number>): Listing {
  return {
    id, ownerId: 'what-if', title: `Hypothetical ${KIND_BY_ID[kind]?.label.en ?? kind}`, description: '', kind, attributes, quantity,
    condition: 'good', mode: KIND_BY_ID[kind]!.volume === 0 ? 'service' : 'donate', zone, windows: [...BROAD, { day: 5, start: 9, end: 13 }],
    canDeliver: true, deliveryRangeKm: 12, restrictions: [], status: 'active', createdAt: Date.UTC(2026, 11, 20),
  };
}

export function findBottlenecks(c: Community, opts: PlanOptions = {}, base = plan(c, opts)): BottleneckResult[] {
  const before = metrics(c, base);
  const metBefore = new Map<string, number>();
  for (const a of base.allocations) metBefore.set(a.goalId, (metBefore.get(a.goalId) ?? 0) + a.quantity);
  const results: BottleneckResult[] = [];
  for (const iv of candidateInterventions(c, base)) {
    const c2 = iv.apply(c);
    const r = plan(c2, opts);
    const m = metrics(c2, r);
    const metAfter = new Map<string, number>();
    for (const a of r.allocations) metAfter.set(a.goalId, (metAfter.get(a.goalId) ?? 0) + a.quantity);
    const requestsHelped = c.goals.filter((g) => (metAfter.get(g.id) ?? 0) > (metBefore.get(g.id) ?? 0)).map((g) => g.id);
    const { apply: _apply, ...intervention } = iv;
    results.push({
      intervention, after: m, requestsHelped,
      goalsCompletedGain: m.goalsComplete - before.goalsComplete,
      needsMetGain: m.needsFullyMet - before.needsFullyMet,
      unitsGain: m.unitsMatched - before.unitsMatched,
    });
  }
  return results.sort((a, b) => b.goalsCompletedGain - a.goalsCompletedGain || b.requestsHelped.length - a.requestsHelped.length || b.unitsGain - a.unitsGain);
}
