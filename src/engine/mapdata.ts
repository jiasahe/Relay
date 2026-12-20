/**
 * Community map layers, computed from the live community + plan.
 *
 * PRIVACY: Relay never stores street addresses — only a neighbourhood (zone). Markers are drawn at the zone's
 * centre plus a small deterministic offset (≤ 0.9 km) so items from the same area do not stack. The offset is
 * derived from the record id, so it is stable but reveals nothing about where anyone lives.
 * Household requests are shown as "a household request in <zone>" with the kinds of things needed — never a title,
 * free text or name.
 */
import { FN_BY_ID, kindOf } from './catalog';
import { zoneDistance } from './compat';
import type { Community, PlanResult, UnmetReason } from './types';

export type TransportFilter = 'any' | 'volunteer' | 'self' | 'blocked';
export interface MapFilters {
  categories: string[];          // empty = all
  minUrgency: 1 | 2 | 3;
  availableOnly: boolean;        // resources with units not yet matched
  origin?: string;               // zone id
  maxKm?: number;
  transport: TransportFilter;    // applies to requests and routes
}
export const DEFAULT_FILTERS: MapFilters = { categories: [], minUrgency: 1, availableOnly: false, transport: 'any' };

export interface Pt { x: number; y: number }
export interface ResourceMark extends Pt { id: string; kind: string; fn: string; category: string; units: number; left: number; ownerId: string; zone: string; canDeliver: boolean }
export interface RequestMark extends Pt { id: string; requesterId: string; zone: string; fns: string[]; categories: string[]; urgency: number; needed: number; matched: number; reasons: UnmetReason[]; household: boolean }
export interface OrgMark extends Pt { id: string; name: string; kind: string; zone: string; verified: boolean }
export interface CoverageMark extends Pt { id: string; vehicle: string; rangeKm: number; trips: number; maxTrips: number; zone: string }
export interface FlowMark { id: string; from: Pt; to: Pt; route: string; quantity: number; state: string; fn: string; listingId: string; goalId: string; transportId?: string }
export interface ZoneStat extends Pt { id: string; name: string; supplyLeft: number; missing: number; transportBlocked: number; requests: number }

export interface MapData { resources: ResourceMark[]; requests: RequestMark[]; orgs: OrgMark[]; coverage: CoverageMark[]; flows: FlowMark[]; zones: ZoneStat[] }

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Deterministic offset within 0.9 km of the zone centre. */
export function approx(c: Community, zone: string, id: string): Pt {
  const z = c.zones.find((x) => x.id === zone) ?? { x: 0, y: 0 };
  const h = hash(id);
  const ang = ((h & 0xffff) / 0xffff) * Math.PI * 2;
  const rad = 0.25 + (((h >>> 16) & 0xffff) / 0xffff) * 0.65;
  return { x: z.x + Math.cos(ang) * rad, y: z.y + Math.sin(ang) * rad };
}

const HOUSEHOLD = new Set(['individual', 'family']);
const BLOCKED: UnmetReason[] = ['transport-unavailable', 'schedule-conflict'];

export function buildMap(c: Community, r: PlanResult, f: MapFilters = DEFAULT_FILTERS): MapData {
  const near = (zone: string) => !f.origin || f.maxKm === undefined || zoneDistance(c.zones, f.origin, zone) <= f.maxKm;
  const catOk = (cat: string) => !f.categories.length || f.categories.includes(cat);
  const used = new Map<string, number>();
  for (const a of r.allocations) used.set(a.listingId, (used.get(a.listingId) ?? 0) + a.quantity);
  const byId = new Map(c.participants.map((p) => [p.id, p]));

  const resources: ResourceMark[] = c.listings.filter((l) => l.status === 'active' && kindOf(l)).map((l) => {
    const k = kindOf(l)!;
    const fn = FN_BY_ID[k.fn];
    return { id: l.id, kind: l.kind, fn: k.fn, category: fn?.category ?? 'other', units: l.quantity, left: Math.max(0, l.quantity - (used.get(l.id) ?? 0)), ownerId: l.ownerId, zone: l.zone, canDeliver: l.canDeliver, ...approx(c, l.zone, l.id) };
  }).filter((m) => catOk(m.category) && near(m.zone) && (!f.availableOnly || m.left > 0));

  const got = new Map<string, number>();
  for (const a of r.allocations) got.set(a.needId, (got.get(a.needId) ?? 0) + a.quantity);
  const routesByGoal = new Map<string, Set<string>>();
  for (const a of r.allocations) routesByGoal.set(a.goalId, (routesByGoal.get(a.goalId) ?? new Set()).add(a.route));

  const requests: RequestMark[] = c.goals.map((g) => {
    const needs = g.needs.filter((n) => n.urgency >= f.minUrgency && catOk(FN_BY_ID[n.fn]?.category ?? 'other'));
    const reasons = [...new Set(r.unmet.filter((u) => u.goalId === g.id && needs.some((n) => n.id === u.needId)).map((u) => u.reason))];
    return {
      id: g.id, requesterId: g.requesterId, zone: g.zone, fns: [...new Set(needs.map((n) => n.fn))], categories: [...new Set(needs.map((n) => FN_BY_ID[n.fn]?.category ?? 'other'))],
      urgency: Math.max(0, ...needs.map((n) => n.urgency)), needed: needs.reduce((s, n) => s + n.quantity, 0), matched: needs.reduce((s, n) => s + Math.min(n.quantity, got.get(n.id) ?? 0), 0),
      reasons, household: HOUSEHOLD.has(byId.get(g.requesterId)?.kind ?? 'individual'), ...approx(c, g.zone, g.id),
    };
  }).filter((m) => m.fns.length > 0 && near(m.zone)).filter((m) => {
    const routes = routesByGoal.get(m.id) ?? new Set();
    if (f.transport === 'volunteer') return routes.has('volunteer');
    if (f.transport === 'self') return routes.has('pickup') || routes.has('delivery');
    if (f.transport === 'blocked') return m.reasons.some((x) => BLOCKED.includes(x));
    return true;
  });

  const orgs: OrgMark[] = c.participants.filter((p) => !HOUSEHOLD.has(p.kind) && near(p.zone)).map((p) => ({ id: p.id, name: p.name, kind: p.kind, zone: p.zone, verified: p.verified, ...approx(c, p.zone, p.id) }));

  const tripsBy = new Map<string, number>();
  for (const t of r.trips) tripsBy.set(t.transportId, (tripsBy.get(t.transportId) ?? 0) + 1);
  const coverage: CoverageMark[] = c.transport.filter((t) => t.status === 'active' && near(t.zone)).map((t) => {
    const z = c.zones.find((x) => x.id === t.zone)!;
    return { id: t.id, vehicle: t.vehicle, rangeKm: t.rangeKm, trips: tripsBy.get(t.id) ?? 0, maxTrips: t.maxTrips, zone: t.zone, x: z.x, y: z.y };
  });

  const listingById = new Map(c.listings.map((l) => [l.id, l]));
  const shownReq = new Set(requests.map((x) => x.id));
  const needFn = new Map(c.goals.flatMap((g) => g.needs.map((n) => [n.id, n] as const)));
  const flows: FlowMark[] = r.allocations.filter((a) => shownReq.has(a.goalId) && a.route !== 'none').filter((a) => {
    const n = needFn.get(a.needId);
    if (!n || n.urgency < f.minUrgency || !catOk(FN_BY_ID[n.fn]?.category ?? 'other')) return false;
    if (f.transport === 'volunteer') return a.route === 'volunteer';
    if (f.transport === 'self') return a.route === 'pickup' || a.route === 'delivery';
    return f.transport !== 'blocked';
  }).flatMap((a) => {
    const l = listingById.get(a.listingId);
    const g = c.goals.find((x) => x.id === a.goalId);
    if (!l || !g) return [];
    return [{ id: a.id, from: approx(c, l.zone, l.id), to: approx(c, g.zone, g.id), route: a.route, quantity: a.quantity, state: a.state, fn: needFn.get(a.needId)!.fn, listingId: a.listingId, goalId: a.goalId, transportId: a.transportId }];
  });

  const zones: ZoneStat[] = c.zones.map((z) => {
    const rs = requests.filter((x) => x.zone === z.id);
    const blocked = r.unmet.filter((u) => BLOCKED.includes(u.reason) && rs.some((x) => x.id === u.goalId)).reduce((s, u) => s + u.missing, 0);
    return { id: z.id, name: z.name, x: z.x, y: z.y, supplyLeft: resources.filter((x) => x.zone === z.id).reduce((s, x) => s + x.left, 0), missing: rs.reduce((s, x) => s + (x.needed - x.matched), 0), transportBlocked: blocked, requests: rs.length };
  });

  return { resources, requests, orgs, coverage, flows, zones };
}
