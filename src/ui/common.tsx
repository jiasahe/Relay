import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Allocation, AllocationState, Community, Participant, PlanResult } from '../engine/types';
import { stateLabel, translate, useT, type Lang } from './i18n';

// ---------- routing (hash based: works offline and from any static host) ----------
function subscribe(cb: () => void) { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); }
export function useRoute(): string[] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return hash.replace(/^#\/?/, '').split('?')[0]!.split('/').filter(Boolean).map(decodeURIComponent);
}
export function useQuery(): URLSearchParams {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return new URLSearchParams(hash.split('?')[1] ?? '');
}
export const go = (path: string) => { window.location.hash = path.startsWith('#') ? path : `#${path}`; };

// ---------- brand ----------
export function Logo({ size = 28 }: { size?: number }) {
  // three people/places joined by one line: the hand-off
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M6 22 C 11 8, 21 8, 26 22" fill="none" stroke="#1e5e47" strokeWidth="3" strokeLinecap="round" />
      <circle cx="6" cy="22" r="4" fill="#1e5e47" />
      <circle cx="16" cy="11.6" r="3.2" fill="#b4521a" />
      <circle cx="26" cy="22" r="4" fill="#1c211f" />
    </svg>
  );
}

// ---------- small pieces ----------
export function StateBadge({ state }: { state: AllocationState | 'unmet' }) {
  const { t, lang } = useT();
  return <span className={`state ${state}`}>{state === 'unmet' ? t('plan.unmet') : stateLabel(lang, state)}</span>;
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useT();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} aria-labelledby="dlg-title">
      {open && (
        <>
          <div className="dialog-head"><h2 id="dlg-title" style={{ margin: 0 }}>{title}</h2><button className="ghost" onClick={onClose} aria-label={t('c.close')}>✕</button></div>
          <div className="dialog-body">{children}</div>
        </>
      )}
    </dialog>
  );
}

let toastSet: ((s: string | null) => void) | null = null;
export function toast(msg: string) { toastSet?.(msg); }
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { toastSet = setMsg; return () => { toastSet = null; }; }, []);
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 4200); return () => clearTimeout(id); }, [msg]);
  return <div aria-live="polite" role="status">{msg && <div className="toast">{msg}</div>}</div>;
}

export function Bars({ rows, max, unit = '', variant }: { rows: Array<{ label: string; value: number; title?: string }>; max?: number; unit?: string; variant?: 'unmet' | 'alt' }) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars" role="list">
      {rows.map((r) => (
        <div className="bar-row" role="listitem" key={r.label} title={r.title}>
          <span>{r.label}</span>
          <span className="bar-track" aria-hidden="true"><span className={`bar-fill ${variant ?? ''}`} style={{ width: `${(100 * r.value) / m}%`, display: 'block' }} /></span>
          <span className="num mono">{Number.isInteger(r.value) ? r.value : r.value.toFixed(2)}{unit}</span>
        </div>
      ))}
    </div>
  );
}

export function Progress({ locked, proposed, total, label }: { locked: number; proposed: number; total: number; label: string }) {
  const pct = (x: number) => `${total ? (100 * x) / total : 0}%`;
  return (
    <div className="progress" role="img" aria-label={label}>
      <span className="p-locked" style={{ width: pct(locked) }} />
      <span className="p-proposed" style={{ width: pct(proposed) }} />
    </div>
  );
}

// ---------- selectors ----------
export function byId<T extends { id: string }>(xs: T[]): Map<string, T> { return new Map(xs.map((x) => [x.id, x])); }

/** The live server replaces names the viewer may not see with "Household 3F2A" / "Neighbour 3F2A"; show those in the reader's language. */
let nameLang: Lang = 'en';
export function setNameLang(l: Lang) { nameLang = l; }
export function displayName(name: string): string {
  const m = /^(Household|Neighbour) ([0-9A-F]{4})$/.exec(name);
  return m ? translate(nameLang, m[1] === 'Household' ? 'anon.household' : 'anon.neighbour', { tag: m[2]! }) : name;
}
export function participantName(c: Community, id: string): string {
  const n = c.participants.find((p) => p.id === id)?.name;
  return n === undefined ? id : displayName(n);
}
export function participant(c: Community, id: string): Participant | undefined {
  return c.participants.find((p) => p.id === id);
}
export function zoneName(c: Community, id: string): string {
  return c.zones.find((z) => z.id === id)?.name ?? id;
}
export function remaining(c: Community, r: PlanResult): Map<string, number> {
  const used = new Map<string, number>();
  for (const a of r.allocations) used.set(a.listingId, (used.get(a.listingId) ?? 0) + a.quantity);
  return new Map(c.listings.map((l) => [l.id, Math.max(0, l.quantity - (used.get(l.id) ?? 0))]));
}
export function allocsForGoal(r: PlanResult, goalId: string): Allocation[] { return r.allocations.filter((a) => a.goalId === goalId); }

export const isOrg = (p?: Participant) => !!p && !['individual', 'family'].includes(p.kind);

export function download(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
