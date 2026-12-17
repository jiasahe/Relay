/**
 * App state provider with two modes behind one interface:
 *  - DEMO: the synthetic Riverbend community, the shared reducer runs here, saved to localStorage only.
 *  - LIVE: a real shared community on the Relay server. Actions are sent to the server, which checks
 *    permissions and consistency, then every signed-in browser receives the new state (Server-Sent Events).
 *    When offline, the last copy is shown read-only.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { createCommunity } from '../data/seed';
import { withSeasonalDrives } from '../data/seasonal';
import { demoBusinessProfiles } from '../data/business';
import { POLICIES } from '../engine/allocate';
import type { Disruption } from '../engine/replan';
import { LOCKED_STATES, type Allocation, type PlanResult } from '../engine/types';
import { COORDINATOR, computePlan, disruptActions, emptyState, reducer, uid, type Action, type AppState, type ReplanEvent } from '../shared/state';
import { api, ApiError, type Health, type LiveView, type Me } from './live';

export * from '../shared/state';

const KEY = 'relay:v2';
const MODE_KEY = 'relay:mode';
const SETTINGS_KEY = 'relay:live-settings';
const CACHE_KEY = 'relay:live-cache';
export const DEMO_NOW = Date.UTC(2026, 11, 16, 15);
export type Mode = 'demo' | 'live';

export function initialState(): AppState {
  const s = emptyState(withSeasonalDrives(createCommunity()), POLICIES.balanced!, DEMO_NOW);
  return {
    ...s,
    members: { corps: [{ id: 'm1', name: 'Coordinator (you)', role: 'admin' }] },
    business: demoBusinessProfiles(),
    settings: { ...s.settings, lang: (typeof navigator !== 'undefined' && navigator.language?.startsWith('es')) ? 'es' : 'en' },
  };
}

function migrate(s: AppState): AppState {
  // older saved demo states predate notices/verifications/campaigns
  const base = initialState();
  // saved before the seasonal drives existed → add them (their own records only)
  const community = s.community.campaigns ? s.community : withSeasonalDrives(s.community);
  return { ...base, ...s, notices: s.notices ?? [], noticesRead: s.noticesRead ?? {}, verifications: s.verifications ?? [], business: s.business ?? demoBusinessProfiles(), community };
}
function loadDemo(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw) as AppState; if (s.version === 2) return migrate(s); }
  } catch { /* corrupted storage → start fresh */ }
  return initialState();
}

/** Short handoff code for DEMO mode only (derived from the id, so not secure). Live mode uses random one-time codes from the server. */
export function handoffCode(allocId: string): string {
  let h = 2166136261;
  for (const ch of allocId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return String((h >>> 0) % 1_000_000).padStart(6, '0');
}

export interface Result { ok: boolean; error?: string; detail?: unknown; result?: unknown }

interface Ctx {
  mode: Mode;
  state: AppState;
  /** Demo: applied at once. Live: sent to the server; resolves when the server has accepted or refused it. */
  dispatch: (a: Action | LiveOnlyAction) => Promise<Result>;
  plan: PlanResult;
  /** Apply a disruption and replan, keeping every reserved/confirmed allocation. */
  disrupt: (d: Disruption, label: string) => Promise<ReplanEvent | null>;
  /** live only */
  me: Me | null;
  codes: Record<string, string>;
  online: boolean;
  syncing: boolean;
  /** handoff code the recipient shows (demo: derived; live: one-time code from the server) */
  codeFor: (allocId: string) => string | undefined;
  setMode: (m: Mode) => void;
  signedIn: (v: LiveView) => void;
  signOut: () => Promise<void>;
  liveAvailable: boolean | null;
  health: Health | null;
}
export type LiveOnlyAction =
  | { type: 'create-org'; name: string; kind: string; zone: string; languages: string[] }
  | { type: 'add-member'; orgId: string; email: string; role: 'admin' | 'editor' | 'viewer' }
  | { type: 'set-policy'; policy: AppState['settings']['policy'] };

const StoreCtx = createContext<Ctx | null>(null);

function readMode(): Mode { try { return localStorage.getItem(MODE_KEY) === 'live' ? 'live' : 'demo'; } catch { return 'demo'; } }

export function StoreProvider({ children, initial }: { children: ReactNode; initial?: AppState }) {
  const [mode, setModeState] = useState<Mode>(initial ? 'demo' : readMode());
  const [demo, demoDispatch] = useReducer(reducer, undefined, () => initial ?? loadDemo());
  const [live, setLive] = useState<LiveView | null>(() => { try { const c = localStorage.getItem(CACHE_KEY); return c ? JSON.parse(c) as LiveView : null; } catch { return null; } });
  const [liveSettings, setLiveSettings] = useState<AppState['settings']>(() => {
    try { const s = localStorage.getItem(SETTINGS_KEY); if (s) return JSON.parse(s); } catch { /* ignore */ }
    return { ...initialState().settings, onboarded: true };
  });
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [liveAvailable, setLiveAvailable] = useState<boolean | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const prev = useRef<Allocation[] | undefined>(undefined);

  // ---- demo persistence (debounced, flushed on pagehide) ----
  const latest = useRef(demo);
  latest.current = demo;
  useEffect(() => {
    if (mode !== 'demo' || initial) return;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(latest.current)); } catch { /* storage full or disabled */ } };
    const t = setTimeout(save, 150);
    window.addEventListener('pagehide', save);
    return () => { clearTimeout(t); window.removeEventListener('pagehide', save); };
  }, [demo, mode, initial]);

  useEffect(() => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(liveSettings)); } catch { /* ignore */ } }, [liveSettings]);
  useEffect(() => { if (!initial) api.health().then((h) => { setHealth(h); setLiveAvailable(!!h); }).catch(() => setLiveAvailable(false)); }, [initial]);

  // ---- live sync ----
  // responses can arrive out of order (a refetch started before our own action finished): never go backwards
  const newest = useRef<{ user: string; version: number }>({ user: '', version: -1 });
  const acceptView = useCallback((v: LiveView) => {
    if (v.me.id === newest.current.user && v.version < newest.current.version) return;
    newest.current = { user: v.me.id, version: v.version };
    setLive(v);
    setOnline(true);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(v)); } catch { /* quota: offline copy is best effort */ }
    setLiveSettings((s) => (v.me.identities.some((i) => i.id === s.actingAs) ? s : { ...s, actingAs: v.me.participantId }));
  }, []);
  const refresh = useCallback(async () => {
    setSyncing(true);
    try { acceptView(await api.state()); } catch (e) {
      if (e instanceof ApiError && e.status === 401) { setLive(null); try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ } } else setOnline(false);
    } finally { setSyncing(false); }
  }, [acceptView]);
  useEffect(() => { if (mode === 'live' && !initial) void refresh(); }, [mode, initial, refresh]);
  const signedInId = live?.me.id;
  useEffect(() => {
    if (mode !== 'live' || initial || !signedInId) return;
    // the server pushes only a version number; we refetch our (permission-filtered) view when it changes
    let lastVersion = -1;
    const es = new EventSource('/api/events');
    es.onmessage = (m) => { const v = Number(JSON.parse(m.data).version); if (v !== lastVersion) { lastVersion = v; void refresh(); } };
    es.onopen = () => setOnline(true);
    const back = () => { void refresh(); };
    window.addEventListener('online', back);
    return () => { es.close(); window.removeEventListener('online', back); };
  }, [mode, initial, refresh, signedInId]);

  const liveState: AppState | null = useMemo(() => {
    if (!live) return null;
    const { policy, ...rest } = live.state;
    return { ...emptyState(rest.community, policy, rest.now), ...rest, settings: { ...liveSettings, policy } };
  }, [live, liveSettings]);

  const state: AppState = mode === 'live' && liveState ? liveState : mode === 'live' ? { ...emptyState({ ...createCommunity(), listings: [], goals: [], transport: [], campaigns: [] }), settings: liveSettings } : demo;

  const plan = useMemo(() => {
    if (mode === 'live') return live?.plan ?? computePlan(state);
    const r = computePlan(demo, prev.current);
    prev.current = r.allocations.filter((a) => !LOCKED_STATES.includes(a.state));
    return r;
  }, [mode, live?.plan, demo.community, demo.locked, demo.approvals, demo.settings.policy]); // eslint-disable-line react-hooks/exhaustive-deps

  const dispatch = useCallback(async (a: Action | LiveOnlyAction): Promise<Result> => {
    if (mode === 'demo') {
      if (a.type === 'create-org' || a.type === 'add-member' || a.type === 'set-policy') {
        if (a.type === 'set-policy') demoDispatch({ type: 'settings', patch: { policy: a.policy } });
        return { ok: a.type === 'set-policy', error: a.type === 'set-policy' ? undefined : 'live-only' };
      }
      demoDispatch(a);
      return { ok: true };
    }
    if (a.type === 'settings') {
      const { policy, ...rest } = a.patch;
      setLiveSettings((s) => ({ ...s, ...rest }));
      if (policy) return dispatch({ type: 'set-policy', policy });
      return { ok: true };
    }
    if (!online) return { ok: false, error: 'offline' };
    try {
      const r = await api.action(liveSettings.actingAs, a);
      acceptView(r);
      return { ok: true, result: r.result };
    } catch (e) {
      if (e instanceof ApiError) return { ok: false, error: e.code, detail: e.detail };
      setOnline(false);
      return { ok: false, error: 'offline' };
    }
  }, [mode, online, liveSettings.actingAs, acceptView]);

  const disrupt = useCallback(async (d: Disruption, label: string): Promise<ReplanEvent | null> => {
    if (mode === 'live') {
      const r = await dispatch({ type: 'disrupt', disruption: d, label } as unknown as Action);
      return r.ok ? (r.result as ReplanEvent) : null;
    }
    const { actions, event } = disruptActions(demo, plan, d, label, uid('ev'));
    for (const x of actions) demoDispatch(x);
    return event;
  }, [mode, demo, plan, dispatch]);

  const setMode = useCallback((m: Mode) => { try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ } setModeState(m); }, []);
  const signOut = useCallback(async () => { await api.logout().catch(() => undefined); setLive(null); try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ } }, []);
  const codes = live?.codes ?? {};
  const codeFor = useCallback((id: string) => (mode === 'live' ? codes[id] : handoffCode(id)), [mode, codes]);

  const value = useMemo<Ctx>(() => ({
    mode, state, dispatch, plan, disrupt, me: mode === 'live' ? live?.me ?? null : null, codes, online, syncing, codeFor,
    setMode, signedIn: acceptView, signOut, liveAvailable, health,
  }), [health, mode, state, dispatch, plan, disrupt, live?.me, codes, online, syncing, codeFor, setMode, acceptView, signOut, liveAvailable]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}

/** The coordinator id is the same in both modes. */
export { COORDINATOR };
