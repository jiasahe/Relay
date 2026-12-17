/**
 * Adaption Labs adapter — PREPARED, NOT CONNECTED.
 *
 * Status in this build: no Adaption credentials or endpoint were available, so this adapter is
 * inactive and Relay uses the offline rule-based extractor (`rules-v1`). Nothing in the UI claims
 * otherwise (Settings shows the live status from `status()`).
 *
 * Design: the browser never holds an API key. A small server-side proxy that YOU deploy holds the
 * key and calls the model you build/fine-tune with Adaption; this adapter only talks to that proxy
 * (`VITE_RELAY_EXTRACT_URL`). The proxy must return JSON matching `RemoteExtraction` below.
 * Any failure, timeout or malformed answer falls back to the rule-based extractor.
 *
 * See PERSONAL_TASKS.md (task P3) and docs/ADAPTION.md for how to finish this integration.
 */
import { extractRequest, type DraftNeed, type Extraction } from '../extract';
import { FN_BY_ID } from '../catalog';

export interface RemoteExtraction { needs: Array<Pick<DraftNeed, 'fn' | 'quantity' | 'requires'> & { kind?: string }>; canPickUp: boolean | null; urgency?: 1 | 2 | 3 }

const URL_ = (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env?.VITE_RELAY_EXTRACT_URL) || '';

/** Validates a remote answer strictly; unknown functions are dropped, never trusted. */
export function sanitizeRemote(x: unknown): RemoteExtraction | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (!Array.isArray(o.needs)) return null;
  const needs = o.needs.flatMap((n) => {
    if (!n || typeof n !== 'object') return [];
    const r = n as Record<string, unknown>;
    if (typeof r.fn !== 'string' || !FN_BY_ID[r.fn]) return [];
    const q = Number(r.quantity);
    if (!Number.isInteger(q) || q < 1 || q > 10000) return [];
    const requires = r.requires && typeof r.requires === 'object' ? (r.requires as Record<string, string | number | boolean>) : {};
    return [{ fn: r.fn, quantity: q, requires, kind: typeof r.kind === 'string' ? r.kind : undefined }];
  });
  return { needs, canPickUp: typeof o.canPickUp === 'boolean' ? o.canPickUp : null, urgency: o.urgency === 1 || o.urgency === 2 || o.urgency === 3 ? o.urgency : undefined };
}

/** Combine a validated remote answer with the local result (which keeps redaction and questions). */
export function mergeRemote(local: Extraction, remote: RemoteExtraction | null): Extraction {
  if (!remote || !remote.needs.length) return local;
  return {
    ...local, extractor: 'adaption-remote',
    canPickUp: remote.canPickUp ?? local.canPickUp,
    needs: remote.needs.map((n) => ({ ...n, label: FN_BY_ID[n.fn]!.label[local.language], urgency: remote.urgency ?? local.urgency, evidence: '', confidence: 0.8 })),
  };
}

/** Live mode: ask the Relay server's proxy (which holds the key). Any error → the local rules result. */
export async function extractVia(text: string, call: (redacted: string) => Promise<unknown>, timeoutMs = 6000): Promise<Extraction> {
  const local = extractRequest(text);
  try {
    const remote = await Promise.race([call(local.cleanText), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
    return mergeRemote(local, sanitizeRemote(remote));
  } catch {
    return local;
  }
}

export const adaption = {
  isConfigured: () => !!URL_,
  status: () => (URL_ ? `Adaption proxy configured: ${URL_}` : 'Adaption Labs: not connected in this build — using rules-v1 (offline)'),
  /** Remote extraction with strict validation and rule-based fallback. Privacy: sends the REDACTED text only. */
  async extract(text: string, timeoutMs = 4000): Promise<Extraction> {
    const local = extractRequest(text);
    if (!URL_) return local;
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), timeoutMs);
      const res = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: local.cleanText }), signal: ctl.signal });
      clearTimeout(timer);
      if (!res.ok) return local;
      return mergeRemote(local, sanitizeRemote(await res.json()));
    } catch {
      return local;
    }
  },
};
