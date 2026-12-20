/**
 * Shared, framework-free application state: the community plus every human decision
 * (reservations, confirmations, approvals, messages, reports, notifications).
 *
 * The SAME reducer runs in two places:
 *  - demo mode: in the browser, persisted to localStorage (synthetic community);
 *  - live mode: on the server, after permission and consistency checks (server/actions.ts).
 * The plan itself is never stored: it is recomputed from this state by the engine.
 */
import { plan as runPlan, POLICIES } from '../engine/allocate';
import { applyDisruption, diffPlans, type Disruption } from '../engine/replan';
import { checkMatch } from '../engine/compat';
import { LOCKED_STATES, type Allocation, type AllocationState, type Community, type Goal, type Listing, type PlanResult, type Policy, type TransportOffer } from '../engine/types';

export type Lang = 'en' | 'es';
export interface Message { id: string; thread: string; from: string; text: string; at: number; system?: boolean }
export interface Report { id: string; targetType: 'listing' | 'goal' | 'participant'; targetId: string; reason: string; note: string; by: string; at: number; status: 'open' | 'dismissed' | 'removed' }
export interface ReplanEvent {
  id: string; at: number; label: string; disruption: Disruption;
  summary: { kept: number; rerouted: number; changed: number; added: number; removed: number; atRisk: number; broken: number; unitsBefore: number; unitsAfter: number };
  details: { rerouted: Array<{ id: string; from?: string; to?: string }>; added: string[]; removed: string[]; changed: Array<{ id: string; from: number; to: number }>; atRisk: string[]; broken: string[] };
}
export interface SavedSearch { id: string; name: string; query: string; category: string; zone: string; mode: string; tab?: "offered" | "needed"; fn?: string; completeOnly?: boolean; owner?: string }
export interface Member { id: string; name: string; role: 'admin' | 'editor' | 'viewer' }
export interface HistoryEntry { state: AllocationState | 'released' | 'declined'; at: number; by: string }
/** In-app notification for one participant (person or organisation). */
export interface Notice { id: string; to: string; at: number; code: string; p: Record<string, string | number>; link?: string }
export interface VerificationRequest { id: string; orgId: string; by: string; note: string; at: number; status: 'pending' | 'approved' | 'rejected'; decidedBy?: string; decisionNote?: string }

/** Relay for Business: an organisation's own sites and cost inputs. Private to that organisation. Money in integer cents. */
export interface BusinessSite { id: string; name: string; zone: string }
export interface BusinessProfile {
  sites: BusinessSite[];
  /** What it would cost the business to dispose of one unit instead (hauling, landfill, e-waste fees). */
  disposalCentsPerUnit: number;
  /** What storing one unit costs per month. */
  storageCentsPerUnitMonth: number;
  /** How many months the item would otherwise sit in storage. */
  monthsStored: number;
  /** Average weight of one unit, for diversion estimates. */
  kgPerUnit: number;
  updatedAt: number;
  synthetic?: boolean;
}

export interface AppState {
  version: 2;
  community: Community;
  locked: Allocation[];
  approvals: string[];
  history: Record<string, HistoryEntry[]>;
  messages: Message[];
  reports: Report[];
  events: ReplanEvent[];
  savedSearches: SavedSearch[];
  members: Record<string, Member[]>;
  wishlist: Record<string, string[]>;
  notices: Notice[];
  /** participantId → time of the last notice they have read */
  noticesRead: Record<string, number>;
  verifications: VerificationRequest[];
  business?: Record<string, BusinessProfile>;
  settings: { lang: Lang; actingAs: string; textScale: number; reduceMotion: boolean; policy: Policy; onboarded: boolean };
  /** Demo clock (the synthetic community is dated December 2026); live mode uses the real time. */
  now: number;
}

export const COORDINATOR = 'corps';
let idSeq = 0;
export const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(idSeq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export type Action =
  | { type: 'reset' }
  | { type: 'replace'; state: AppState }
  | { type: 'settings'; patch: Partial<AppState['settings']> }
  | { type: 'add-listing'; listing: Listing }
  | { type: 'add-listings'; listings: Listing[] }
  | { type: 'update-listing'; id: string; patch: Partial<Listing> }
  | { type: 'update-listings'; ids: string[]; patch: Partial<Listing> }
  | { type: 'add-goal'; goal: Goal }
  | { type: 'update-goal'; goal: Goal }
  | { type: 'add-transport'; offer: TransportOffer }
  | { type: 'update-transport'; id: string; patch: Partial<TransportOffer> }
  | { type: 'approve'; allocId: string; by: string }
  | { type: 'decline'; alloc: Allocation; by: string }
  | { type: 'advance'; alloc: Allocation; to: AllocationState; by: string; code?: string }
  | { type: 'release'; allocId: string; by: string }
  | { type: 'disrupted'; community: Community; locked: Allocation[]; event: ReplanEvent }
  | { type: 'message'; message: Message }
  | { type: 'report'; report: Report }
  | { type: 'moderate'; reportId: string; status: Report['status'] }
  | { type: 'save-search'; search: SavedSearch }
  | { type: 'remove-search'; id: string }
  | { type: 'members'; orgId: string; members: Member[] }
  | { type: 'wishlist'; who: string; kinds: string[] }
  | { type: 'notice'; notices: Notice[] }
  | { type: 'read-notices'; who: string; at: number }
  | { type: 'request-verification'; request: VerificationRequest }
  | { type: 'decide-verification'; id: string; status: 'approved' | 'rejected'; by: string; note: string }
  | { type: 'add-campaign'; campaign: NonNullable<Community['campaigns']>[number] }
  | { type: 'update-campaign'; id: string; patch: Partial<NonNullable<Community['campaigns']>[number]> }
  | { type: 'set-business'; orgId: string; profile: BusinessProfile }
  | { type: 'scenario'; state: Partial<AppState> };

const push = (h: AppState['history'], id: string, e: HistoryEntry) => ({ ...h, [id]: [...(h[id] ?? []), e] });

/** Who is involved in an allocation (requester, donor, driver). */
export function partiesOf(c: Community, a: Pick<Allocation, 'listingId' | 'goalId' | 'transportId'>): string[] {
  const l = c.listings.find((x) => x.id === a.listingId);
  const g = c.goals.find((x) => x.id === a.goalId);
  const v = a.transportId ? c.transport.find((x) => x.id === a.transportId) : undefined;
  return [...new Set([g?.requesterId, l?.ownerId, v?.ownerId].filter((x): x is string => !!x))];
}

/** Who may move an allocation to a given state. Used by the server (enforced) and the UI (which buttons to show). */
export function stepAllowed(c: Community, a: Allocation, to: AllocationState, actingAs: string, isCoordinator: boolean): boolean {
  const g = c.goals.find((x) => x.id === a.goalId);
  const l = c.listings.find((x) => x.id === a.listingId);
  const v = a.transportId ? c.transport.find((x) => x.id === a.transportId) : undefined;
  if (!g || !l) return false;
  if (isCoordinator) return true;
  const isRequester = actingAs === g.requesterId, isDonor = actingAs === l.ownerId, isDriver = !!v && actingAs === v.ownerId;
  switch (to) {
    case 'reserved': return isRequester;
    case 'confirmed': return isDonor;
    case 'collected': return isDriver || isDonor || (a.route === 'pickup' && isRequester);
    case 'delivered': return isDriver || isDonor || (a.route === 'pickup' && isRequester);
    case 'completed': return isRequester || (a.route === 'none' && isDonor);
    default: return false;
  }
}

const notice = (to: string, code: string, p: Notice['p'], at: number, link?: string): Notice => ({ id: uid('n'), to, at, code, p, link });

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'reset': case 'replace': case 'scenario': return a.type === 'replace' ? a.state : a.type === 'scenario' ? { ...s, ...a.state } : s;
    case 'settings': return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'add-listing': return { ...s, community: { ...s.community, listings: [...s.community.listings, a.listing] } };
    case 'add-listings': return { ...s, community: { ...s.community, listings: [...s.community.listings, ...a.listings] } };
    case 'update-listing': return { ...s, community: { ...s.community, listings: s.community.listings.map((l) => (l.id === a.id ? { ...l, ...a.patch } : l)) } };
    case 'update-listings': { const ids = new Set(a.ids); return { ...s, community: { ...s.community, listings: s.community.listings.map((l) => (ids.has(l.id) ? { ...l, ...a.patch } : l)) } }; }
    case 'add-goal': return { ...s, community: { ...s.community, goals: [...s.community.goals, a.goal] } };
    case 'update-goal': return { ...s, community: { ...s.community, goals: s.community.goals.map((g) => (g.id === a.goal.id ? a.goal : g)) } };
    case 'add-transport': return { ...s, community: { ...s.community, transport: [...s.community.transport, a.offer] } };
    case 'update-transport': return { ...s, community: { ...s.community, transport: s.community.transport.map((v) => (v.id === a.id ? { ...v, ...a.patch } : v)) } };
    case 'approve': return { ...s, approvals: [...new Set([...s.approvals, a.allocId])], history: push(s.history, a.allocId, { state: 'proposed', at: Date.now(), by: a.by }) };
    case 'decline': {
      const goals = s.community.goals.map((g) => (g.id !== a.alloc.goalId ? g : {
        ...g, needs: g.needs.map((n) => {
          if (n.id !== a.alloc.needId) return n;
          const kind = s.community.listings.find((l) => l.id === a.alloc.listingId)?.kind;
          return kind ? { ...n, declinedKinds: [...new Set([...(n.declinedKinds ?? []), kind])] } : n;
        }),
      }));
      return { ...s, community: { ...s.community, goals }, history: push(s.history, a.alloc.id, { state: 'declined', at: Date.now(), by: a.by }) };
    }
    case 'advance': {
      const existing = s.locked.find((x) => x.id === a.alloc.id);
      const locked = existing ? s.locked.map((x) => (x.id === a.alloc.id ? { ...x, state: a.to } : x)) : [...s.locked, { ...a.alloc, approved: true, state: a.to }];
      const at = Date.now();
      const notices = partiesOf(s.community, a.alloc).filter((p) => p !== a.by).map((p) => notice(p, `state.${a.to}`, { listing: a.alloc.listingId, goal: a.alloc.goalId }, at, `/plans/${a.alloc.goalId}`));
      // a system line in the exchange's thread (never contains the handoff code)
      const sys: Message = { id: uid('m'), thread: a.alloc.id, from: 'relay', at, system: true, text: `${a.to}|${a.by}` };
      return { ...s, locked, history: push(s.history, a.alloc.id, { state: a.to, at, by: a.by }), notices: [...s.notices, ...notices], messages: [...s.messages, sys] };
    }
    case 'release': {
      const al = s.locked.find((x) => x.id === a.allocId);
      const at = Date.now();
      const notices = al ? partiesOf(s.community, al).filter((p) => p !== a.by).map((p) => notice(p, 'state.released', { listing: al.listingId, goal: al.goalId }, at, `/plans/${al.goalId}`)) : [];
      return { ...s, locked: s.locked.filter((x) => x.id !== a.allocId), history: push(s.history, a.allocId, { state: 'released', at, by: a.by }), notices: [...s.notices, ...notices] };
    }
    case 'disrupted': return { ...s, community: a.community, locked: a.locked, events: [a.event, ...s.events] };
    case 'message': {
      const [listingId, needId] = a.message.thread.split('>');
      const goal = s.community.goals.find((g) => g.needs.some((n) => n.id === needId));
      const al = s.locked.find((x) => x.id === a.message.thread);
      const parties = goal ? partiesOf(s.community, { listingId: listingId!, goalId: goal.id, transportId: al?.transportId }) : [];
      const notices = a.message.system ? [] : parties.filter((p) => p !== a.message.from).map((p) => notice(p, 'msg.new', { from: a.message.from }, a.message.at, `/messages?thread=${encodeURIComponent(a.message.thread)}`));
      return { ...s, messages: [...s.messages, a.message], notices: [...s.notices, ...notices] };
    }
    case 'report': return { ...s, reports: [...s.reports, a.report] };
    case 'moderate': {
      const r = s.reports.find((x) => x.id === a.reportId);
      let community = s.community;
      if (r && a.status === 'removed' && r.targetType === 'listing') community = { ...community, listings: community.listings.map((l) => (l.id === r.targetId ? { ...l, status: 'removed' } : l)) };
      return { ...s, community, reports: s.reports.map((x) => (x.id === a.reportId ? { ...x, status: a.status } : x)) };
    }
    case 'save-search': return { ...s, savedSearches: [...s.savedSearches, a.search] };
    case 'remove-search': return { ...s, savedSearches: s.savedSearches.filter((x) => x.id !== a.id) };
    case 'members': return { ...s, members: { ...s.members, [a.orgId]: a.members } };
    case 'wishlist': return { ...s, wishlist: { ...s.wishlist, [a.who]: a.kinds } };
    case 'notice': return { ...s, notices: [...s.notices, ...a.notices] };
    case 'read-notices': return { ...s, noticesRead: { ...s.noticesRead, [a.who]: Math.max(s.noticesRead[a.who] ?? 0, a.at) } };
    case 'request-verification': return { ...s, verifications: [...s.verifications.filter((v) => !(v.orgId === a.request.orgId && v.status === 'pending')), a.request] };
    case 'decide-verification': {
      const v = s.verifications.find((x) => x.id === a.id);
      if (!v) return s;
      const participants = s.community.participants.map((p) => (p.id === v.orgId ? { ...p, verified: a.status === 'approved' } : p));
      const n = notice(v.orgId, `verify.${a.status}`, { note: a.note }, Date.now(), '/org');
      return { ...s, community: { ...s.community, participants }, verifications: s.verifications.map((x) => (x.id === a.id ? { ...x, status: a.status, decidedBy: a.by, decisionNote: a.note } : x)), notices: [...s.notices, n] };
    }
    case 'add-campaign': return { ...s, community: { ...s.community, campaigns: [...(s.community.campaigns ?? []), a.campaign] } };
    case 'update-campaign': return { ...s, community: { ...s.community, campaigns: (s.community.campaigns ?? []).map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) } };
    case 'set-business': return { ...s, business: { ...(s.business ?? {}), [a.orgId]: a.profile } };
  }
}

/** Plan for a given state. Locked allocations stay; substitutes the user approved count as approved. */
export function computePlan(s: Pick<AppState, 'community' | 'locked' | 'approvals' | 'settings'>, previous?: Allocation[]): PlanResult {
  const r = runPlan(s.community, { policy: s.settings.policy, locked: s.locked, previous });
  const approved = new Set(s.approvals);
  return { ...r, allocations: r.allocations.map((a) => (approved.has(a.id) ? { ...a, approved: true } : a)) };
}

export const proposalsOf = (p: PlanResult) => p.allocations.filter((a) => !LOCKED_STATES.includes(a.state));

/**
 * Apply a disruption (driver cancels, item withdrawn…) and replan, keeping every reserved/confirmed allocation.
 * Returns the actions to dispatch (one 'disrupted' plus system messages and notices).
 */
export function disruptActions(state: AppState, before: PlanResult, d: Disruption, label: string, eventId = uid('ev')): { actions: Action[]; event: ReplanEvent } {
  const community = applyDisruption(state.community, d);
  const after = computePlan({ ...state, community }, proposalsOf(before));
  const diff = diffPlans(before, after);
  const brokenIds = new Set(diff.broken.map((b) => b.id));
  // locked allocations whose item vanished are released (the people involved are told)
  const locked = state.locked.filter((x) => !brokenIds.has(x.id)).map((x) => {
    const now = after.allocations.find((y) => y.id === x.id);
    return now ? { ...x, transportId: now.transportId, tripId: now.tripId, window: now.window, quantity: now.quantity } : x;
  });
  const at = Date.now();
  const event: ReplanEvent = {
    id: eventId, at, label, disruption: d,
    summary: { kept: diff.kept.length, rerouted: diff.rerouted.length, changed: diff.changed.length, added: diff.added.length, removed: diff.removed.length, atRisk: diff.atRisk.length, broken: diff.broken.length, unitsBefore: diff.unitsBefore, unitsAfter: diff.unitsAfter },
    details: {
      rerouted: diff.rerouted.map((x) => ({ id: x.after.id, from: x.before.transportId, to: x.after.transportId })),
      added: diff.added.map((x) => x.id), removed: diff.removed.map((x) => x.id),
      changed: diff.changed.map((x) => ({ id: x.after.id, from: x.before.quantity, to: x.after.quantity })),
      atRisk: diff.atRisk.map((x) => x.id), broken: diff.broken.map((x) => x.id),
    },
  };
  const actions: Action[] = [{ type: 'disrupted', community, locked, event }];
  const notices: Notice[] = [];
  const touch = (allocId: string, code: string) => {
    const al = state.locked.find((x) => x.id === allocId) ?? before.allocations.find((x) => x.id === allocId);
    if (!al) return;
    for (const p of partiesOf(state.community, al)) notices.push(notice(p, code, { label }, at, `/plans/${al.goalId}`));
  };
  for (const r of event.details.rerouted) {
    actions.push({ type: 'message', message: { id: uid('m'), thread: r.id, from: 'relay', at, system: true, text: `transport-changed|${r.from ?? ''}|${r.to ?? ''}` } });
    touch(r.id, 'replan.rerouted');
  }
  for (const b of event.details.broken) { actions.push({ type: 'message', message: { id: uid('m'), thread: b, from: 'relay', at, system: true, text: 'item-withdrawn' } }); touch(b, 'replan.broken'); }
  for (const r of event.details.atRisk) touch(r, 'replan.atRisk');
  if (notices.length) actions.push({ type: 'notice', notices });
  return { actions, event };
}

/**
 * Consistency rules every stored state must satisfy (checked by the server before committing).
 * Returns a list of human-readable violations; empty means consistent.
 */
export function invariantViolations(s: AppState): string[] {
  const out: string[] = [];
  const c = s.community;
  const byListing = new Map<string, number>(), byNeed = new Map<string, number>();
  const ids = new Set<string>();
  for (const a of s.locked) {
    if (ids.has(a.id)) out.push(`duplicate allocation ${a.id}`);
    ids.add(a.id);
    byListing.set(a.listingId, (byListing.get(a.listingId) ?? 0) + a.quantity);
    byNeed.set(a.needId, (byNeed.get(a.needId) ?? 0) + a.quantity);
    const l = c.listings.find((x) => x.id === a.listingId);
    const g = c.goals.find((x) => x.id === a.goalId);
    const n = g?.needs.find((x) => x.id === a.needId);
    if (!l || !g || !n) { out.push(`allocation ${a.id} points to a missing listing or need`); continue; }
    if (a.quantity < 1) out.push(`allocation ${a.id} has quantity ${a.quantity}`);
    const m = checkMatch(c, n, g, { ...l, status: 'active' });
    if (!m.compatibleItem) out.push(`allocation ${a.id} is not compatible`);
  }
  for (const [lid, q] of byListing) { const l = c.listings.find((x) => x.id === lid); if (l && q > l.quantity) out.push(`listing ${lid} over-allocated: ${q} > ${l.quantity}`); }
  for (const g of c.goals) for (const n of g.needs) { const q = byNeed.get(n.id) ?? 0; if (q > n.quantity) out.push(`need ${n.id} over-filled: ${q} > ${n.quantity}`); }
  return out;
}

export function emptyState(community: Community, policy: Policy = POLICIES.balanced!, now = Date.now()): AppState {
  return {
    version: 2, community, locked: [], approvals: [], history: {}, messages: [], reports: [], events: [],
    savedSearches: [], members: {}, wishlist: {}, notices: [], noticesRead: {}, verifications: [],
    settings: { lang: 'en', actingAs: COORDINATOR, textScale: 1, reduceMotion: false, policy, onboarded: false },
    now,
  };
}
