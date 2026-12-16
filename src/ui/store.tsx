/**
 * App state: the community + every human decision (reservations, confirmations, approvals,
 * messages, reports). Persisted to localStorage on this device only — nothing is sent anywhere.
 * The plan itself is never stored: it is recomputed from this state by the engine.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { createCommunity } from '../data/seed';
import { plan as runPlan, POLICIES } from '../engine/allocate';
import { applyDisruption, diffPlans, type Disruption } from '../engine/replan';
import { LOCKED_STATES, type Allocation, type AllocationState, type Community, type Goal, type Listing, type PlanResult, type Policy } from '../engine/types';
import type { Lang } from './i18n';

export interface Message { id: string; thread: string; from: string; text: string; at: number; system?: boolean }
export interface Report { id: string; targetType: 'listing' | 'goal' | 'participant'; targetId: string; reason: string; note: string; by: string; at: number; status: 'open' | 'dismissed' | 'removed' }
export interface ReplanEvent {
  id: string; at: number; label: string; disruption: Disruption;
  summary: { kept: number; rerouted: number; changed: number; added: number; removed: number; atRisk: number; broken: number; unitsBefore: number; unitsAfter: number };
  details: { rerouted: Array<{ id: string; from?: string; to?: string }>; added: string[]; removed: string[]; changed: Array<{ id: string; from: number; to: number }>; atRisk: string[]; broken: string[] };
}
export interface SavedSearch { id: string; name: string; query: string; category: string; zone: string; mode: string }
export interface Member { id: string; name: string; role: 'admin' | 'editor' | 'viewer' }
export interface HistoryEntry { state: AllocationState | 'released' | 'declined'; at: number; by: string }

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
  settings: { lang: Lang; actingAs: string; textScale: number; reduceMotion: boolean; policy: Policy; onboarded: boolean };
  /** Demo clock (the community is dated December 2026). */
  now: number;
}

const KEY = 'relay:v2';
export const DEMO_NOW = Date.UTC(2026, 11, 16, 15);
export const COORDINATOR = 'corps';

export function initialState(): AppState {
  return {
    version: 2, community: createCommunity(), locked: [], approvals: [], history: {}, messages: [], reports: [], events: [],
    savedSearches: [], members: { corps: [{ id: 'm1', name: 'Coordinator (you)', role: 'admin' }] }, wishlist: {},
    settings: { lang: (typeof navigator !== 'undefined' && navigator.language?.startsWith('es')) ? 'es' : 'en', actingAs: COORDINATOR, textScale: 1, reduceMotion: false, policy: POLICIES.balanced!, onboarded: false },
    now: DEMO_NOW,
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw) as AppState; if (s.version === 2) return s; }
  } catch { /* corrupted storage → start fresh */ }
  return initialState();
}

let idSeq = 0;
export const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

/** Short handoff code shown to the recipient and typed by whoever delivers. */
export function handoffCode(allocId: string): string {
  let h = 2166136261;
  for (const ch of allocId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return String((h >>> 0) % 1_000_000).padStart(6, '0');
}

export type Action =
  | { type: 'reset' }
  | { type: 'replace'; state: AppState }
  | { type: 'settings'; patch: Partial<AppState['settings']> }
  | { type: 'add-listing'; listing: Listing }
  | { type: 'add-listings'; listings: Listing[] }
  | { type: 'update-listing'; id: string; patch: Partial<Listing> }
  | { type: 'add-goal'; goal: Goal }
  | { type: 'update-goal'; goal: Goal }
  | { type: 'approve'; allocId: string; by: string }
  | { type: 'decline'; alloc: Allocation; by: string }
  | { type: 'advance'; alloc: Allocation; to: AllocationState; by: string }
  | { type: 'release'; allocId: string; by: string }
  | { type: 'disrupted'; community: Community; locked: Allocation[]; event: ReplanEvent }
  | { type: 'message'; message: Message }
  | { type: 'report'; report: Report }
  | { type: 'moderate'; reportId: string; status: Report['status'] }
  | { type: 'save-search'; search: SavedSearch }
  | { type: 'remove-search'; id: string }
  | { type: 'members'; orgId: string; members: Member[] }
  | { type: 'wishlist'; who: string; kinds: string[] }
  | { type: 'scenario'; state: Partial<AppState> };

const push = (h: AppState['history'], id: string, e: HistoryEntry) => ({ ...h, [id]: [...(h[id] ?? []), e] });

function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'reset': return { ...initialState(), settings: { ...s.settings, onboarded: true, policy: POLICIES.balanced! } };
    case 'replace': return a.state;
    case 'settings': return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'add-listing': return { ...s, community: { ...s.community, listings: [...s.community.listings, a.listing] } };
    case 'add-listings': return { ...s, community: { ...s.community, listings: [...s.community.listings, ...a.listings] } };
    case 'update-listing': return { ...s, community: { ...s.community, listings: s.community.listings.map((l) => (l.id === a.id ? { ...l, ...a.patch } : l)) } };
    case 'add-goal': return { ...s, community: { ...s.community, goals: [...s.community.goals, a.goal] } };
    case 'update-goal': return { ...s, community: { ...s.community, goals: s.community.goals.map((g) => (g.id === a.goal.id ? a.goal : g)) } };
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
      return { ...s, locked, history: push(s.history, a.alloc.id, { state: a.to, at: Date.now(), by: a.by }) };
    }
    case 'release': return { ...s, locked: s.locked.filter((x) => x.id !== a.allocId), history: push(s.history, a.allocId, { state: 'released', at: Date.now(), by: a.by }) };
    case 'disrupted': return { ...s, community: a.community, locked: a.locked, events: [a.event, ...s.events] };
    case 'message': return { ...s, messages: [...s.messages, a.message] };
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
    case 'scenario': return { ...s, ...a.state };
  }
}

interface Ctx {
  state: AppState;
  dispatch: (a: Action) => void;
  plan: PlanResult;
  /** Apply a disruption and replan, keeping every reserved/confirmed allocation. */
  disrupt: (d: Disruption, label: string) => ReplanEvent;
}

const StoreCtx = createContext<Ctx | null>(null);

/** Plan for a given state. Locked allocations stay; substitutes the user approved count as approved. */
export function computePlan(s: Pick<AppState, 'community' | 'locked' | 'approvals' | 'settings'>, previous?: Allocation[]): PlanResult {
  const r = runPlan(s.community, { policy: s.settings.policy, locked: s.locked, previous });
  const approved = new Set(s.approvals);
  return { ...r, allocations: r.allocations.map((a) => (approved.has(a.id) ? { ...a, approved: true } : a)) };
}

export function StoreProvider({ children, initial }: { children: ReactNode; initial?: AppState }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => initial ?? load());
  const prev = useRef<Allocation[] | undefined>(undefined);

  // Debounced save, flushed immediately when the page is hidden or closed so a quick reload never loses a change.
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(latest.current)); } catch { /* storage full or disabled */ } };
    const t = setTimeout(save, 150);
    window.addEventListener('pagehide', save);
    return () => { clearTimeout(t); window.removeEventListener('pagehide', save); };
  }, [state]);

  const plan = useMemo(() => {
    const r = computePlan(state, prev.current);
    prev.current = r.allocations.filter((a) => !LOCKED_STATES.includes(a.state));
    return r;
  }, [state.community, state.locked, state.approvals, state.settings.policy]); // eslint-disable-line react-hooks/exhaustive-deps

  const disrupt = useCallback((d: Disruption, label: string): ReplanEvent => {
    const before = plan;
    const community = applyDisruption(state.community, d);
    const after = computePlan({ ...state, community }, before.allocations.filter((a) => !LOCKED_STATES.includes(a.state)));
    const diff = diffPlans(before, after);
    const brokenIds = new Set(diff.broken.map((b) => b.id));
    // locked allocations whose item vanished are released (the people involved are told in Messages)
    const locked = state.locked.filter((x) => !brokenIds.has(x.id)).map((x) => {
      const now = after.allocations.find((y) => y.id === x.id);
      return now ? { ...x, transportId: now.transportId, tripId: now.tripId, window: now.window, quantity: now.quantity } : x;
    });
    const event: ReplanEvent = {
      id: uid('ev'), at: Date.now(), label, disruption: d,
      summary: { kept: diff.kept.length, rerouted: diff.rerouted.length, changed: diff.changed.length, added: diff.added.length, removed: diff.removed.length, atRisk: diff.atRisk.length, broken: diff.broken.length, unitsBefore: diff.unitsBefore, unitsAfter: diff.unitsAfter },
      details: {
        rerouted: diff.rerouted.map((x) => ({ id: x.after.id, from: x.before.transportId, to: x.after.transportId })),
        added: diff.added.map((x) => x.id), removed: diff.removed.map((x) => x.id),
        changed: diff.changed.map((x) => ({ id: x.after.id, from: x.before.quantity, to: x.after.quantity })),
        atRisk: diff.atRisk.map((x) => x.id), broken: diff.broken.map((x) => x.id),
      },
    };
    dispatch({ type: 'disrupted', community, locked, event });
    for (const r of event.details.rerouted) {
      dispatch({ type: 'message', message: { id: uid('m'), thread: r.id, from: 'relay', at: Date.now(), system: true, text: `transport-changed|${r.from ?? ''}|${r.to ?? ''}` } });
    }
    for (const b of event.details.broken) dispatch({ type: 'message', message: { id: uid('m'), thread: b, from: 'relay', at: Date.now(), system: true, text: 'item-withdrawn' } });
    return event;
  }, [plan, state]);

  const value = useMemo(() => ({ state, dispatch, plan, disrupt }), [state, plan, disrupt]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}
