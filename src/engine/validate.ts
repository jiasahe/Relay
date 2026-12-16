/** Validation, safety screening, duplicate and stale-listing detection. */
import { kindOf, PROHIBITED_TERMS } from './catalog';
import { jaccard, tokens } from './compat';
import { redact } from './extract';
import type { Goal, Listing, PlanResult } from './types';

export interface Issue { field: string; code: string; message: string }

export function validateListing(l: Partial<Listing>): { errors: Issue[]; warnings: Issue[] } {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const k = l.kind ? kindOf({ kind: l.kind, custom: l.custom }) : undefined;
  if (!l.title || l.title.trim().length < 3) errors.push({ field: 'title', code: 'title-short', message: 'Add a short title (3+ characters).' });
  if (!k) errors.push({ field: 'kind', code: 'kind-missing', message: 'Choose what kind of item or service this is.' });
  if (!Number.isInteger(l.quantity) || (l.quantity ?? 0) < 1 || (l.quantity ?? 0) > 10000) errors.push({ field: 'quantity', code: 'quantity-range', message: 'Quantity must be a whole number from 1 to 10,000.' });
  if (!l.zone) errors.push({ field: 'zone', code: 'zone-missing', message: 'Choose an approximate area (neighbourhood).' });
  if (!l.windows?.length) errors.push({ field: 'windows', code: 'windows-missing', message: 'Add at least one time when it can be picked up or provided.' });
  for (const w of l.windows ?? []) if (!(w.day >= 0 && w.day <= 6 && w.start >= 0 && w.end <= 24 && w.end - w.start >= 1)) { errors.push({ field: 'windows', code: 'window-invalid', message: 'Each time window must be at least one hour long.' }); break; }
  if (l.mode === 'lend' && !(l.lendDays && l.lendDays > 0)) errors.push({ field: 'lendDays', code: 'lend-days', message: 'For lending, say how many days it can be borrowed.' });
  if (l.canDeliver && !(l.deliveryRangeKm && l.deliveryRangeKm > 0)) errors.push({ field: 'deliveryRangeKm', code: 'delivery-range', message: 'Say how far you can deliver.' });
  if (k) for (const a of k.matchAttrs) if (l.attributes?.[a] === undefined || l.attributes[a] === '') errors.push({ field: `attributes.${a}`, code: 'attr-missing', message: `Add the ${a} so it reaches the right person.` });
  const text = `${l.title ?? ''} ${l.description ?? ''}`.toLowerCase();
  const banned = PROHIBITED_TERMS.find((t) => new RegExp(`\\b${t}\\b`).test(text));
  if (banned) errors.push({ field: 'title', code: 'prohibited', message: `Relay can't coordinate "${banned}". Please use a licensed channel for this item.` });
  const { removed } = redact(`${l.title ?? ''} ${l.description ?? ''}`);
  if (removed.length) warnings.push({ field: 'description', code: 'private-info', message: `Remove private details (${[...new Set(removed.map((r) => r.type))].join(', ')}). Exact pickup details are shared only after a match is confirmed.` });
  return { errors, warnings };
}

export function validateGoal(g: Partial<Goal>): Issue[] {
  const errors: Issue[] = [];
  if (!g.title || g.title.trim().length < 3) errors.push({ field: 'title', code: 'title-short', message: 'Give the request a short title.' });
  if (!g.needs?.length) errors.push({ field: 'needs', code: 'needs-empty', message: 'Add at least one thing you need.' });
  for (const n of g.needs ?? []) {
    if (!Number.isInteger(n.quantity) || n.quantity < 1 || n.quantity > 10000) { errors.push({ field: 'needs', code: 'need-quantity', message: `"${n.label}": quantity must be 1–10,000.` }); }
    for (const d of n.dependsOn) if (!g.needs!.some((m) => m.id === d)) errors.push({ field: 'needs', code: 'dependency-missing', message: `"${n.label}" depends on an item that is not in this request.` });
  }
  if (!g.windows?.length) errors.push({ field: 'windows', code: 'windows-missing', message: 'Add when you are available.' });
  if (!g.zone) errors.push({ field: 'zone', code: 'zone-missing', message: 'Choose your approximate area.' });
  return errors;
}

/** Likely duplicate listings: same owner, same kind, similar title. */
export function findDuplicates(listings: Listing[]): Array<[Listing, Listing]> {
  const out: Array<[Listing, Listing]> = [];
  const active = listings.filter((l) => l.status === 'active');
  for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
    const a = active[i]!, b = active[j]!;
    if (a.ownerId !== b.ownerId || a.kind !== b.kind) continue;
    if (JSON.stringify(a.attributes) !== JSON.stringify(b.attributes)) continue;
    if (jaccard(tokens(a.title), tokens(b.title)) >= 0.6) out.push([a, b]);
  }
  return out;
}

/** Stale: listed more than `days` ago and nothing allocated from it in the current plan. */
export function findStale(listings: Listing[], plan: PlanResult | null, now: number, days = 14): Listing[] {
  const used = new Set(plan?.allocations.map((a) => a.listingId) ?? []);
  return listings.filter((l) => l.status === 'active' && now - l.createdAt > days * 86_400_000 && !used.has(l.id));
}
