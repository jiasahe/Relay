/** Browser client for the Relay live server (same origin; session in an HttpOnly cookie). */
import type { AppState } from '../shared/state';
import type { PlanResult } from '../engine/types';

export interface Me { id: string; name: string; email: string; participantId: string; isAdmin: boolean; identities: Array<{ id: string; role: 'admin' | 'editor' | 'viewer' }> }
export interface LiveView {
  version: number;
  state: Omit<AppState, 'settings'> & { policy: AppState['settings']['policy'] };
  plan: PlanResult;
  codes: Record<string, string>;
  me: Me;
}
export interface Health { ok: boolean; community: string; adaption: boolean; zones: Array<{ id: string; name: string }> }
export class ApiError extends Error { constructor(public status: number, public code: string, public detail?: unknown) { super(code); } }

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method, credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-relay-client': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? 'error', (data as { detail?: unknown }).detail);
  return data as T;
}

export const api = {
  async health(): Promise<Health | null> {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 2500);
      const r = await fetch('/api/health', { signal: ctl.signal });
      clearTimeout(t);
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
      const h = await r.json() as Health & { mode?: string };
      return h.mode === 'live' && Array.isArray(h.zones) ? h : null;
    } catch { return null; }
  },
  signup: (b: { email: string; password: string; name: string; zone: string; kind: 'individual' | 'family'; languages: string[] }) => call<LiveView>('POST', '/api/auth/signup', b),
  login: (email: string, password: string) => call<LiveView>('POST', '/api/auth/login', { email, password }),
  logout: () => call<{ ok: boolean }>('POST', '/api/auth/logout', {}),
  state: () => call<LiveView>('GET', '/api/state'),
  action: (actingAs: string, action: unknown) => call<LiveView & { result?: unknown }>('POST', '/api/action', { actingAs, action }),
  share: (goalId: string) => call<{ token: string }>('POST', '/api/share', { goalId }),
  shared: (t: string) => call<{ title: string; zone?: string; needs: Array<{ label: string; quantity: number; matched: number; agreed: number; urgency: number }> }>('GET', `/api/share?t=${encodeURIComponent(t)}`),
  extract: (text: string) => call<unknown>('POST', '/api/extract', { text }),
  exportMine: () => call<unknown>('GET', '/api/me/export'),
};
