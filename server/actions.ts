/**
 * Live-mode actions. Every request is: authenticate → check the user may act as `actingAs` →
 * check the action is allowed for that identity → sanitise input (server ids, timestamps, allow-listed fields)
 * → apply the shared reducer → check consistency invariants → commit. Anything else is rejected.
 * Node runs these synchronously, one at a time, so two conflicting reservations can never both succeed.
 */
import { randomInt } from 'node:crypto';
import { KIND_BY_ID, FN_BY_ID } from '../src/engine/catalog';
import { redact } from '../src/engine/extract';
import { validateGoal, validateListing } from '../src/engine/validate';
import { LOCKED_STATES, type Allocation, type AllocationState, type Campaign, type Goal, type Listing, type Need, type PlanResult, type TransportOffer, type Window } from '../src/engine/types';
import { COORDINATOR, disruptActions, stepAllowed, invariantViolations, partiesOf, proposalsOf, reducer, uid, type Action, type AppState, type Member } from '../src/shared/state';
import type { Disruption } from '../src/engine/replan';
import type { User } from './auth';

export class HttpError extends Error { constructor(public status: number, public code: string, message?: string, public detail?: unknown) { super(message ?? code); } }
const bad = (code: string, detail?: unknown) => new HttpError(400, code, code, detail);
const forbidden = (code = 'forbidden') => new HttpError(403, code);
const conflict = (code: string, detail?: unknown) => new HttpError(409, code, code, detail);

export type Role = Member['role'];
export interface Ctx { state: AppState; plan: PlanResult; user: User; identities: Map<string, Role>; codes: Map<string, string> }

/** Identities a user may act as: themselves, their organisations, and the coordinator group if admin. */
export function identitiesOf(s: AppState, user: User): Map<string, Role> {
  const m = new Map<string, Role>([[user.participant_id, 'admin']]);
  for (const [org, members] of Object.entries(s.members)) {
    const me = members.find((x) => x.id === user.id);
    if (me) m.set(org, me.role);
  }
  if (user.is_admin) m.set(COORDINATOR, 'admin');
  return m;
}
const rank: Record<Role, number> = { viewer: 0, editor: 1, admin: 2 };
const can = (ctx: Ctx, who: string | undefined, min: Role = 'editor') => !!who && rank[ctx.identities.get(who) ?? 'viewer'] >= rank[min] && ctx.identities.has(who);
const isCoord = (ctx: Ctx, actingAs: string) => actingAs === COORDINATOR && can(ctx, COORDINATOR, 'editor');

// ---------- sanitisers ----------
const str = (v: unknown, max: number, field: string, min = 0): string => {
  if (typeof v !== 'string') { if (min === 0 && v == null) return ''; throw bad(`${field}-invalid`); }
  const s = v.trim();
  if (s.length < min || s.length > max) throw bad(`${field}-length`);
  return s;
};
const int = (v: unknown, lo: number, hi: number, field: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${field}-range`);
  return n;
};
const bool = (v: unknown) => v === true;
const windows = (v: unknown): Window[] => {
  if (!Array.isArray(v) || v.length > 40) throw bad('windows-invalid');
  return v.map((w) => ({ day: int((w as Window).day, 0, 6, 'window-day'), start: int((w as Window).start, 0, 24, 'window-start'), end: int((w as Window).end, 0, 24, 'window-end') })).filter((w) => w.end > w.start);
};
const attrs = (v: unknown): Record<string, string | number | boolean> => {
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, x] of Object.entries(v).slice(0, 20)) {
    if (!/^[a-zA-Z0-9_-]{1,30}$/.test(k)) continue;
    if (typeof x === 'string') out[k] = x.slice(0, 60); else if (typeof x === 'number' && Number.isFinite(x)) out[k] = x; else if (typeof x === 'boolean') out[k] = x;
  }
  return out;
};
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const photo = (v: unknown): string | undefined => {
  if (v == null || v === '') return undefined;
  if (typeof v !== 'string' || v.length > 120_000 || !PHOTO_RE.test(v)) throw bad('photo-invalid');
  return v;
};
/** A client may propose an id (so it can navigate before the round trip); it is used only if well-formed and unused. */
const ID_RE = /^[a-z]{1,10}-[a-z0-9-]{6,60}$/;
const pickId = (raw: unknown, taken: (id: string) => boolean, prefix: string) => (typeof raw === 'string' && ID_RE.test(raw) && !taken(raw) ? raw : uid(prefix));
const RESTRICTIONS = new Set(['organizations-only', 'schools-only', 'campaign-only']);

function sanitizeListing(s: AppState, raw: Partial<Listing>, ownerId: string, existing?: Listing): Listing {
  const zone = str(raw.zone ?? existing?.zone, 40, 'zone', 1);
  if (!s.community.zones.some((z) => z.id === zone)) throw bad('zone-missing');
  let custom: Listing['custom'];
  let kind = str(raw.kind ?? existing?.kind, 60, 'kind', 1);
  if (raw.custom) {
    const fn = str(raw.custom.fn, 40, 'custom-fn', 1);
    if (!FN_BY_ID[fn]) throw bad('custom-fn-invalid');
    custom = { label: str(raw.custom.label, 60, 'custom-label', 2), fn, bulky: bool(raw.custom.bulky) };
    kind = `custom:${fn}`;
  } else if (!KIND_BY_ID[kind]) throw bad('kind-missing');
  const photos = Array.isArray(raw.photos) ? raw.photos.slice(0, 4).map(photo).filter((x): x is string => !!x) : undefined;
  const campaignId = raw.campaignId ? str(raw.campaignId, 80, 'campaign') : undefined;
  // joining a drive needs it to be active; a listing already in a drive keeps its link after the drive closes
  if (campaignId && campaignId !== existing?.campaignId && !(s.community.campaigns ?? []).some((c) => c.id === campaignId && c.status === 'active')) throw bad('campaign-missing');
  const d = raw.details ?? {};
  const l: Listing = {
    id: existing?.id ?? pickId(raw.id, (x) => s.community.listings.some((l) => l.id === x), 'l'), ownerId, kind, custom,
    title: str(raw.title ?? existing?.title, 100, 'title', 3),
    description: str(raw.description ?? existing?.description ?? '', 1000, 'description'),
    attributes: attrs(raw.attributes ?? existing?.attributes),
    quantity: int(raw.quantity ?? existing?.quantity, 1, 10000, 'quantity'),
    condition: (['new', 'like-new', 'good', 'fair'] as const).includes(raw.condition as never) ? raw.condition! : (existing?.condition ?? 'good'),
    mode: (['donate', 'lend', 'service'] as const).includes(raw.mode as never) ? raw.mode! : (existing?.mode ?? 'donate'),
    lendDays: raw.mode === 'lend' ? int(raw.lendDays ?? 30, 1, 365, 'lendDays') : undefined,
    zone, windows: windows(raw.windows ?? existing?.windows ?? []),
    canDeliver: bool(raw.canDeliver ?? existing?.canDeliver), deliveryRangeKm: int(raw.deliveryRangeKm ?? existing?.deliveryRangeKm ?? 0, 0, 100, 'deliveryRangeKm'),
    restrictions: (Array.isArray(raw.restrictions) ? raw.restrictions : existing?.restrictions ?? []).filter((r): r is string => typeof r === 'string' && RESTRICTIONS.has(r)),
    status: existing?.status ?? 'active', createdAt: existing?.createdAt ?? Date.now(), synthetic: false,
    photo: photos?.[0] ?? photo(raw.photo) ?? existing?.photo, photos: photos ?? existing?.photos,
    campaignId, recurring: raw.recurring === 'weekly' || raw.recurring === 'monthly' ? raw.recurring : undefined,
    site: raw.site ? str(raw.site, 60, 'site') : existing?.site,
    details: {
      dimensions: d.dimensions ? str(d.dimensions, 60, 'dimensions') : undefined,
      weightKg: d.weightKg != null && d.weightKg !== ('' as never) ? int(Math.round(Number(d.weightKg)), 0, 5000, 'weight') : undefined,
      bestBefore: d.bestBefore ? str(d.bestBefore, 10, 'bestBefore') : undefined,
      storage: (['shelf', 'fridge', 'frozen'] as const).includes(d.storage as never) ? d.storage : undefined,
      sealed: d.sealed === undefined ? undefined : bool(d.sealed),
      allergens: d.allergens ? str(d.allergens, 120, 'allergens') : undefined,
    },
    costs: raw.costs ? {
      disposalPerUnit: raw.costs.disposalPerUnit != null ? Math.max(0, Math.min(1e6, Number(raw.costs.disposalPerUnit) || 0)) : undefined,
      storagePerUnitMonth: raw.costs.storagePerUnitMonth != null ? Math.max(0, Math.min(1e6, Number(raw.costs.storagePerUnitMonth) || 0)) : undefined,
      spaceM2PerUnit: raw.costs.spaceM2PerUnit != null ? Math.max(0, Math.min(1e4, Number(raw.costs.spaceM2PerUnit) || 0)) : undefined,
    } : existing?.costs,
  };
  const v = validateListing(custom ? { ...l, kind: 'laptop' } : l); // custom kinds skip catalog attribute checks
  const errors = v.errors.filter((e) => !(custom && (e.code === 'kind-missing' || e.code === 'attr-missing')));
  if (errors.length) throw bad('listing-invalid', errors);
  return l;
}

function sanitizeGoal(s: AppState, raw: Partial<Goal>, requesterId: string, existing?: Goal): Goal {
  const id = existing?.id ?? pickId(raw.id, (x) => s.community.goals.some((g) => g.id === x), 'g');
  const zone = str(raw.zone ?? existing?.zone, 40, 'zone', 1);
  if (!s.community.zones.some((z) => z.id === zone)) throw bad('zone-missing');
  if (!Array.isArray(raw.needs) || raw.needs.length < 1 || raw.needs.length > 30) throw bad('needs-empty');
  // need ids are re-issued by the server; dependencies are rewritten to match
  const idMap = new Map<string, string>();
  raw.needs.forEach((n, i) => idMap.set(String(n.id), existing?.needs.find((x) => x.id === n.id)?.id ?? `${id}-n${i}-${Math.random().toString(36).slice(2, 6)}`));
  const needs: Need[] = raw.needs.map((n) => {
    const fn = str(n.fn, 40, 'need-fn', 1);
    if (!FN_BY_ID[fn]) throw bad('need-fn-invalid');
    const kind = n.kind && KIND_BY_ID[n.kind] ? n.kind : undefined;
    return {
      id: idMap.get(String(n.id))!, goalId: id, fn, kind, label: str(n.label, 100, 'need-label', 1),
      quantity: int(n.quantity, 1, 1000, 'need-quantity'), urgency: int(n.urgency, 1, 3, 'need-urgency') as Need['urgency'],
      requires: attrs(n.requires), prefers: attrs(n.prefers), acceptSubstitutes: bool(n.acceptSubstitutes), essential: bool(n.essential),
      dependsOn: (Array.isArray(n.dependsOn) ? n.dependsOn : []).map((d) => idMap.get(String(d))).filter((x): x is string => !!x),
      declinedKinds: (Array.isArray(n.declinedKinds) ? n.declinedKinds : []).filter((k): k is string => typeof k === 'string' && !!KIND_BY_ID[k]),
    };
  });
  const keepText = bool(raw.keepText);
  // Data minimisation: the person's own words are stored only if they chose to keep them, and are redacted again here.
  const text = keepText ? redact(str(raw.text ?? '', 4000, 'text')).clean : '';
  const campaignId = raw.campaignId ? str(raw.campaignId, 80, 'campaign') : undefined;
  if (campaignId) {
    const camp = (s.community.campaigns ?? []).find((x) => x.id === campaignId);
    if (!camp || camp.status !== 'active') throw bad('campaign-missing');
    if (!camp.openToRequests && camp.organizerId !== requesterId) throw forbidden('campaign-closed');
  }
  const g: Goal = {
    id, requesterId, title: redact(str(raw.title, 120, 'title', 3)).clean, text, keepText, zone, windows: windows(raw.windows ?? []),
    canPickUp: bool(raw.canPickUp), pickupRangeKm: int(raw.pickupRangeKm ?? 0, 0, 100, 'pickupRangeKm'),
    needs, createdAt: existing?.createdAt ?? Date.now(), synthetic: false, campaignId,
  };
  const errs = validateGoal(g);
  if (errs.length) throw bad('goal-invalid', errs);
  return g;
}

function sanitizeTransport(s: AppState, raw: Partial<TransportOffer>, ownerId: string, existing?: TransportOffer): TransportOffer {
  const zone = str(raw.zone ?? existing?.zone, 40, 'zone', 1);
  if (!s.community.zones.some((z) => z.id === zone)) throw bad('zone-missing');
  const vehicle = (['car', 'suv', 'van', 'truck'] as const).find((v) => v === raw.vehicle) ?? existing?.vehicle ?? 'car';
  const cap = { car: 8, suv: 14, van: 30, truck: 80 }[vehicle];
  const owner = s.community.participants.find((p) => p.id === ownerId);
  const w = windows(raw.windows ?? existing?.windows ?? []);
  if (!w.length) throw bad('windows-missing');
  return {
    id: existing?.id ?? pickId(raw.id, (x) => s.community.transport.some((v) => v.id === x), 'v'), ownerId, name: owner?.name ?? 'Volunteer', vehicle, capacity: cap, zone,
    rangeKm: int(raw.rangeKm ?? existing?.rangeKm ?? 10, 1, 100, 'rangeKm'), windows: w,
    maxTrips: int(raw.maxTrips ?? existing?.maxTrips ?? 2, 1, 20, 'maxTrips'),
    status: raw.status === 'cancelled' ? 'cancelled' : 'active', synthetic: false,
  };
}

// ---------- the state machine for handoffs ----------
const NEXT: Record<AllocationState, AllocationState[]> = {
  proposed: ['reserved'], reserved: ['confirmed'], confirmed: ['collected', 'completed'], collected: ['delivered'], delivered: ['completed'], completed: [],
};

export interface Applied { state: AppState; result?: unknown; touched?: string[] }

/** Server-only actions in addition to the shared reducer's. */
export type LiveAction = Action
  | { type: 'disrupt'; disruption: Disruption; label: string }
  | { type: 'set-policy'; policy: AppState['settings']['policy'] }
  | { type: 'create-org'; name: string; kind: string; zone: string; languages: string[] }
  | { type: 'add-member'; orgId: string; email: string; role: Role };

const ORG_KINDS = ['business', 'school', 'university', 'nonprofit', 'charity', 'library', 'community-center', 'food-pantry', 'shelter', 'volunteer-org', 'public-service'] as const;

export function applyLive(ctx: Ctx, actingAs: string, a: LiveAction, deps: { findUserByEmail: (e: string) => User | undefined; issueCode: (allocId: string) => void; checkCode: (allocId: string, code: string) => boolean }): Applied {
  const s = ctx.state;
  const c = s.community;
  if (!ctx.identities.has(actingAs)) throw forbidden('not-your-identity');
  const apply = (...acts: Action[]) => acts.reduce(reducer, s);
  const findAlloc = (id: string): Allocation | undefined => s.locked.find((x) => x.id === id) ?? ctx.plan.allocations.find((x) => x.id === id);
  const goalOf = (al: Pick<Allocation, 'goalId'>) => c.goals.find((g) => g.id === al.goalId);

  switch (a.type) {
    case 'settings': case 'reset': case 'replace': case 'scenario': case 'notice': case 'disrupted':
      throw forbidden('not-allowed-in-live-mode');

    case 'add-listing': case 'add-listings': {
      const raws = a.type === 'add-listing' ? [a.listing] : a.listings;
      if (raws.length < 1 || raws.length > 300) throw bad('too-many');
      const listings = raws.map((r) => { if (!can(ctx, r.ownerId)) throw forbidden(); return sanitizeListing(s, r, r.ownerId); });
      return { state: apply({ type: 'add-listings', listings }), result: listings.map((l) => l.id) };
    }
    case 'update-listing': case 'update-listings': {
      const ids = a.type === 'update-listing' ? [a.id] : a.ids;
      let next = s;
      for (const id of ids) {
        const l = c.listings.find((x) => x.id === id);
        if (!l) throw bad('listing-missing');
        if (!can(ctx, l.ownerId) && !isCoord(ctx, actingAs)) throw forbidden();
        const p = a.patch;
        if (p.status === 'removed' && !isCoord(ctx, actingAs)) throw forbidden('use-withdraw');
        const status = p.status === 'active' || p.status === 'paused' || p.status === 'removed' ? p.status : l.status;
        const updated = { ...sanitizeListing(s, { ...l, ...p, custom: p.custom ?? l.custom, campaignId: p.campaignId ?? l.campaignId }, l.ownerId, l), status };
        next = reducer(next, { type: 'update-listing', id, patch: updated });
      }
      return { state: next };
    }
    case 'add-goal': {
      if (!can(ctx, a.goal.requesterId)) throw forbidden();
      const goal = sanitizeGoal(s, a.goal, a.goal.requesterId);
      return { state: apply({ type: 'add-goal', goal }), result: goal.id };
    }
    case 'update-goal': {
      const g = c.goals.find((x) => x.id === a.goal.id);
      if (!g) throw bad('goal-missing');
      if (!can(ctx, g.requesterId)) throw forbidden();
      return { state: apply({ type: 'update-goal', goal: sanitizeGoal(s, a.goal, g.requesterId, g) }) };
    }
    case 'add-transport': {
      if (!can(ctx, a.offer.ownerId)) throw forbidden();
      const offer = sanitizeTransport(s, a.offer, a.offer.ownerId);
      return { state: apply({ type: 'add-transport', offer }), result: offer.id };
    }
    case 'update-transport': {
      const v = c.transport.find((x) => x.id === a.id);
      if (!v) throw bad('transport-missing');
      if (!can(ctx, v.ownerId) && !isCoord(ctx, actingAs)) throw forbidden();
      if (a.patch.status === 'cancelled') throw bad('use-disrupt');
      return { state: apply({ type: 'update-transport', id: v.id, patch: sanitizeTransport(s, { ...v, ...a.patch }, v.ownerId, v) }) };
    }
    case 'approve': case 'decline': {
      const id = a.type === 'approve' ? a.allocId : a.alloc.id;
      const al = proposalsOf(ctx.plan).find((x) => x.id === id);
      if (!al) throw conflict('no-longer-proposed');
      const g = goalOf(al);
      if (!g || (!can(ctx, g.requesterId) && !isCoord(ctx, actingAs))) throw forbidden();
      return { state: apply(a.type === 'approve' ? { type: 'approve', allocId: id, by: actingAs } : { type: 'decline', alloc: al, by: actingAs }) };
    }
    case 'advance': {
      const locked = s.locked.find((x) => x.id === a.alloc.id);
      const current: Allocation | undefined = locked ?? proposalsOf(ctx.plan).find((x) => x.id === a.alloc.id);
      if (!current) throw conflict('no-longer-available');
      if (!NEXT[current.state].includes(a.to)) throw conflict('invalid-transition', { from: current.state, to: a.to });
      const g = goalOf(current);
      const l = c.listings.find((x) => x.id === current.listingId);
      if (!g || !l) throw conflict('missing');
      const coord = isCoord(ctx, actingAs);
      const isRequester = actingAs === g.requesterId;
      if (!stepAllowed(c, current, a.to, actingAs, coord) || !can(ctx, actingAs)) throw forbidden('not-your-step');
      if (a.to === 'reserved' && current.substitute && !current.approved && !s.approvals.includes(current.id)) throw conflict('substitute-needs-approval');
      if (a.to === 'delivered' && !(isRequester && current.route === 'pickup')) {
        if (!a.code || !deps.checkCode(current.id, a.code)) throw new HttpError(422, 'wrong-code');
      }
      // the server's own copy of the allocation is used — never the client's
      const next = apply({ type: 'advance', alloc: current, to: a.to, by: actingAs });
      // issued once the donor confirms, so the recipient has it ready for the handoff (services need none)
      if (a.to === 'confirmed' && current.route !== 'none') deps.issueCode(current.id);
      return { state: next };
    }
    case 'release': {
      const al = s.locked.find((x) => x.id === a.allocId);
      if (!al) throw conflict('not-locked');
      if (!partiesOf(c, al).includes(actingAs) && !isCoord(ctx, actingAs)) throw forbidden();
      if (al.state === 'completed') throw conflict('already-completed');
      return { state: apply({ type: 'release', allocId: al.id, by: actingAs }) };
    }
    case 'disrupt': {
      const d = a.disruption;
      if (d.type === 'cancel-transport') {
        const v = c.transport.find((x) => x.id === d.transportId);
        if (!v || (!can(ctx, v.ownerId) && !isCoord(ctx, actingAs))) throw forbidden();
      } else if (d.type === 'withdraw-listing' || d.type === 'reduce-quantity') {
        const l = c.listings.find((x) => x.id === d.listingId);
        if (!l || (!can(ctx, l.ownerId) && !isCoord(ctx, actingAs))) throw forbidden();
      } else throw bad('disruption-not-supported');
      const { actions, event } = disruptActions(s, ctx.plan, d, str(a.label, 140, 'label', 1));
      return { state: apply(...actions), result: event };
    }
    case 'message': {
      const al = findAlloc(a.message.thread);
      if (!al) throw bad('thread-missing');
      if (!partiesOf(c, al).includes(actingAs) && !isCoord(ctx, actingAs)) throw forbidden('not-in-thread');
      const message = { id: uid('m'), thread: al.id, from: actingAs, text: str(a.message.text, 2000, 'text', 1), at: Date.now() };
      return { state: apply({ type: 'message', message }) };
    }
    case 'report': {
      const r = a.report;
      const exists = r.targetType === 'listing' ? c.listings.some((x) => x.id === r.targetId) : r.targetType === 'goal' ? c.goals.some((x) => x.id === r.targetId) : c.participants.some((x) => x.id === r.targetId);
      if (!exists) throw bad('target-missing');
      const report = { id: uid('r'), targetType: r.targetType, targetId: r.targetId, reason: str(r.reason, 40, 'reason', 1), note: str(r.note, 500, 'note'), by: actingAs, at: Date.now(), status: 'open' as const };
      return { state: apply({ type: 'report', report }) };
    }
    case 'moderate':
      if (!isCoord(ctx, actingAs)) throw forbidden('coordinators-only');
      if (!s.reports.some((r) => r.id === a.reportId)) throw bad('report-missing');
      return { state: apply({ type: 'moderate', reportId: a.reportId, status: a.status === 'removed' ? 'removed' : 'dismissed' }) };
    case 'save-search': {
      const q = a.search;
      const search = { id: uid('ss'), owner: actingAs, name: str(q.name, 60, 'name', 1), query: str(q.query, 100, 'query'), category: str(q.category, 40, 'category'), zone: str(q.zone, 40, 'zone'), mode: str(q.mode, 20, 'mode'),
        tab: q.tab === 'needed' ? 'needed' as const : 'offered' as const,
        fn: str(q.fn ?? '', 60, 'fn'), completeOnly: q.completeOnly === true };
      return { state: apply({ type: 'save-search', search }) };
    }
    case 'remove-search': {
      const ss = s.savedSearches.find((x) => x.id === a.id);
      if (!ss || !ss.owner || !ctx.identities.has(ss.owner)) throw forbidden();
      return { state: apply({ type: 'remove-search', id: a.id }) };
    }
    case 'members': {
      if (!can(ctx, a.orgId, 'admin')) throw forbidden('org-admins-only');
      const current = s.members[a.orgId] ?? [];
      // only role changes and removals of existing members; at least one admin must remain
      const members = a.members.filter((m) => current.some((x) => x.id === m.id)).map((m) => ({ ...current.find((x) => x.id === m.id)!, role: (['admin', 'editor', 'viewer'] as const).includes(m.role) ? m.role : 'viewer' }));
      if (!members.some((m) => m.role === 'admin')) throw conflict('last-admin');
      return { state: apply({ type: 'members', orgId: a.orgId, members }) };
    }
    case 'add-member': {
      if (!can(ctx, a.orgId, 'admin')) throw forbidden('org-admins-only');
      const u = deps.findUserByEmail(str(a.email, 254, 'email', 3).toLowerCase());
      if (!u) throw bad('user-not-found');
      const current = s.members[a.orgId] ?? [];
      if (current.some((m) => m.id === u.id)) throw conflict('already-member');
      const role = (['admin', 'editor', 'viewer'] as const).includes(a.role) ? a.role : 'viewer';
      const next = apply({ type: 'members', orgId: a.orgId, members: [...current, { id: u.id, name: u.name, role }] }, { type: 'notice', notices: [{ id: uid('n'), to: u.participant_id, at: Date.now(), code: 'org.added', p: { org: a.orgId }, link: '/org' }] });
      return { state: next };
    }
    case 'create-org': {
      // the signed-in person becomes the first admin, whichever identity they were acting as
      const kind = ORG_KINDS.find((k) => k === a.kind);
      if (!kind) throw bad('kind-invalid');
      const zone = str(a.zone, 40, 'zone', 1);
      if (!c.zones.some((z) => z.id === zone)) throw bad('zone-missing');
      const id = uid('o');
      const org = { id, name: str(a.name, 80, 'name', 2), kind, zone, languages: (Array.isArray(a.languages) ? a.languages : ['en']).filter((x) => x === 'en' || x === 'es'), verified: false };
      const next: AppState = { ...s, community: { ...c, participants: [...c.participants, org] }, members: { ...s.members, [id]: [{ id: ctx.user.id, name: ctx.user.name, role: 'admin' }] } };
      return { state: next, result: id };
    }
    case 'wishlist':
      if (!can(ctx, a.who)) throw forbidden();
      return { state: apply({ type: 'wishlist', who: a.who, kinds: a.kinds.filter((k) => typeof k === 'string' && !!KIND_BY_ID[k]).slice(0, 50) }) };
    case 'read-notices':
      if (!ctx.identities.has(a.who)) throw forbidden();
      return { state: apply({ type: 'read-notices', who: a.who, at: Math.min(Date.now(), Number(a.at) || Date.now()) }) };
    case 'request-verification': {
      const org = c.participants.find((p) => p.id === a.request.orgId);
      if (!org || !can(ctx, org.id, 'admin')) throw forbidden('org-admins-only');
      if (org.verified) throw conflict('already-verified');
      return { state: apply({ type: 'request-verification', request: { id: uid('vr'), orgId: org.id, by: ctx.user.id, note: str(a.request.note, 1000, 'note', 10), at: Date.now(), status: 'pending' } }) };
    }
    case 'decide-verification':
      if (!isCoord(ctx, actingAs)) throw forbidden('coordinators-only');
      if (!s.verifications.some((v) => v.id === a.id && v.status === 'pending')) throw conflict('not-pending');
      return { state: apply({ type: 'decide-verification', id: a.id, status: a.status === 'approved' ? 'approved' : 'rejected', by: ctx.user.id, note: str(a.note, 500, 'note') }) };
    case 'add-campaign': case 'update-campaign': {
      const raw = a.type === 'add-campaign' ? a.campaign : { ...(c.campaigns ?? []).find((x) => x.id === a.id)!, ...a.patch };
      const existing = a.type === 'update-campaign' ? (c.campaigns ?? []).find((x) => x.id === a.id) : undefined;
      if (a.type === 'update-campaign' && !existing) throw bad('campaign-missing');
      const organizerId = existing?.organizerId ?? raw.organizerId;
      if (!can(ctx, organizerId) && !(existing && isCoord(ctx, actingAs))) throw forbidden();
      const zone = str(raw.zone, 40, 'zone', 1);
      if (!c.zones.some((z) => z.id === zone)) throw bad('zone-missing');
      const camp: Campaign = {
        id: existing?.id ?? pickId(raw.id, (x) => (c.campaigns ?? []).some((k) => k.id === x), 'c'), organizerId, title: str(raw.title, 100, 'title', 3), description: str(raw.description, 1500, 'description'),
        theme: (['winter', 'school', 'relief', 'event', 'general'] as const).find((t) => t === raw.theme) ?? 'general', zone,
        startsAt: Number(raw.startsAt) || Date.now(), endsAt: Number(raw.endsAt) || Date.now() + 30 * 864e5,
        status: raw.status === 'closed' ? 'closed' : 'active', createdAt: existing?.createdAt ?? Date.now(), openToRequests: bool(raw.openToRequests), synthetic: false,
      };
      if (camp.endsAt <= camp.startsAt) throw bad('dates-invalid');
      return { state: apply(a.type === 'add-campaign' ? { type: 'add-campaign', campaign: camp } : { type: 'update-campaign', id: camp.id, patch: camp }), result: camp.id };
    }
    case 'set-business': {
      if (!can(ctx, a.orgId, 'admin')) throw forbidden('admins-only');
      const org = c.participants.find((x) => x.id === a.orgId);
      if (!org || org.kind === 'individual' || org.kind === 'family') throw bad('not-an-organization');
      const p = a.profile;
      if (!p || typeof p !== 'object') throw bad('profile-invalid');
      const money = (v: unknown) => int(Math.round(Number(v) || 0), 0, 10_000_000, 'amount');
      if (!Array.isArray(p.sites) || p.sites.length > 20) throw bad('sites');
      const sites = p.sites.map((x, i) => {
        if (!x || typeof x !== 'object') throw bad('sites');
        const zone = str(x.zone, 40, 'zone', 1);
        if (!c.zones.some((z) => z.id === zone)) throw bad('zone-missing');
        return { id: /^[a-z0-9-]{1,40}$/.test(String(x.id)) ? String(x.id) : `site-${i + 1}`, name: str(x.name, 60, 'site-name', 2), zone };
      });
      const profile = {
        sites, disposalCentsPerUnit: money(p.disposalCentsPerUnit), storageCentsPerUnitMonth: money(p.storageCentsPerUnitMonth),
        monthsStored: int(Math.round(Number(p.monthsStored) || 0), 0, 60, 'months'), kgPerUnit: Math.max(0, Math.min(5000, Math.round((Number(p.kgPerUnit) || 0) * 10) / 10)), updatedAt: Date.now(),
      };
      return { state: apply({ type: 'set-business', orgId: a.orgId, profile }) };
    }
    case 'set-policy': {
      if (!isCoord(ctx, actingAs)) throw forbidden('coordinators-only');
      const p = a.policy;
      if (!p || typeof p !== 'object') throw bad('policy-invalid');
      const num = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number(v) || 0));
      const policy = {
        // only known fields are taken from the request; anything else is ignored
        ...s.settings.policy, id: str(p.id, 30, 'policy-id', 1),
        urgencyWeight: (Array.isArray(p.urgencyWeight) ? p.urgencyWeight : s.settings.policy.urgencyWeight).slice(0, 4).map((x) => num(x, 0, 100)) as AppState['settings']['policy']['urgencyWeight'],
        qualityWeight: num(p.qualityWeight, 0, 100), coverageBonus: num(p.coverageBonus, 0, 100), essentialBonus: num(p.essentialBonus, 0, 100),
        distanceCost: num(p.distanceCost, 0, 10), volunteerCost: num(p.volunteerCost, 0, 50), stabilityBonus: num(p.stabilityBonus, 0, 50),
      };
      return { state: { ...s, settings: { ...s.settings, policy } } };
    }
  }
  throw bad('unknown-action');
}

/** Reject any state that breaks inventory consistency (over-allocation, duplicates, incompatible items). */
export function assertConsistent(next: AppState) {
  const v = invariantViolations(next);
  if (v.length) throw conflict('inconsistent', v);
}

export const newHandoffCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export { LOCKED_STATES };
