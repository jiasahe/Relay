/**
 * Relay for Business — computed from the same plan and handoff records as the community app.
 *
 * Savings are the business's OWN cost inputs × units:
 *   estimated = units the current plan expects to leave (proposed + agreed + handed over) × (disposal + storage × months)
 *   realized  = units actually handed over (delivered / completed) × the same per-unit figure
 * Integer cents throughout. These are cost-avoidance estimates from the business's inputs, not accounting figures,
 * and nothing here says anything about tax treatment.
 */
import { FN_BY_ID, kindOf } from './catalog';
import { LOCKED_STATES, type Allocation, type Community, type Listing, type PlanResult, type Window } from './types';

export interface CostInputs { disposalCentsPerUnit: number; storageCentsPerUnitMonth: number; monthsStored: number; kgPerUnit: number }
export interface HistoryLike { state: string; at: number; by: string }

const DONE = new Set(['delivered', 'completed']);
const HOUSEHOLD = new Set(['individual', 'family']);

export const perUnitCents = (k: CostInputs) => Math.round(k.disposalCentsPerUnit) + Math.round(k.storageCentsPerUnitMonth) * Math.round(k.monthsStored);

export interface StockRow { listing: Listing; proposed: number; agreed: number; done: number; free: number; category: string }
export interface PickupGroup { key: string; window?: Window; route: Allocation['route']; transportId?: string; site: string; zone: string; items: number; lines: Array<{ title: string; quantity: number }>; requests: number; agreed: boolean }
export interface RecordRow { allocId: string; date: number; item: string; kind: string; quantity: number; state: string; recipient: string; recipientType: 'household' | 'organization'; route: string; site: string; mode: Listing['mode'] }

export interface BusinessReport {
  stock: StockRow[];
  units: { listed: number; proposed: number; agreed: number; done: number };
  savings: { perUnit: number; estimated: number; realized: number };
  kg: { estimated: number; realized: number };
  byCategory: Array<{ category: string; done: number; agreed: number }>;
  recipients: { households: number; organizations: number };
  pickups: PickupGroup[];
  records: RecordRow[];
  lending: { lentOut: StockRow[]; borrowed: Allocation[] };
  volunteering: { hoursOffered: number; hoursMatched: number; hoursDone: number };
  recurringDue: Listing[];
}

export function businessReport(c: Community, r: PlanResult, orgId: string, costs: CostInputs, history: Record<string, HistoryLike[]> = {}): BusinessReport {
  const mine = c.listings.filter((l) => l.ownerId === orgId && l.status !== 'removed');
  const mineIds = new Set(mine.map((l) => l.id));
  const allocs = r.allocations.filter((a) => mineIds.has(a.listingId));
  const byListing = (id: string) => allocs.filter((a) => a.listingId === id);
  const isService = (l: Listing) => (kindOf(l)?.volume ?? 1) === 0;

  const stock: StockRow[] = mine.map((l) => {
    const as = byListing(l.id);
    const sum = (f: (a: Allocation) => boolean) => as.filter(f).reduce((s, a) => s + a.quantity, 0);
    const proposed = sum((a) => !LOCKED_STATES.includes(a.state));
    const agreed = sum((a) => LOCKED_STATES.includes(a.state) && !DONE.has(a.state));
    const done = sum((a) => DONE.has(a.state));
    return { listing: l, proposed, agreed, done, free: Math.max(0, l.quantity - proposed - agreed - done), category: FN_BY_ID[kindOf(l)?.fn ?? '']?.category ?? 'other' };
  });
  const goods = stock.filter((s) => !isService(s.listing));
  const tot = (k: 'proposed' | 'agreed' | 'done') => goods.reduce((s, x) => s + x[k], 0);
  const units = { listed: goods.filter((s) => s.listing.status === 'active').reduce((s, x) => s + x.listing.quantity, 0), proposed: tot('proposed'), agreed: tot('agreed'), done: tot('done') };
  const pu = perUnitCents(costs);
  const expected = units.proposed + units.agreed + units.done;

  const cats = new Map<string, { done: number; agreed: number }>();
  for (const s of goods) { const e = cats.get(s.category) ?? { done: 0, agreed: 0 }; e.done += s.done; e.agreed += s.agreed; cats.set(s.category, e); }

  const goalOwner = (goalId: string) => c.goals.find((g) => g.id === goalId)?.requesterId ?? '';
  const doneAllocs = allocs.filter((a) => DONE.has(a.state));
  const recips = new Set(doneAllocs.map((a) => goalOwner(a.goalId)));
  const kindOfP = (id: string) => c.participants.find((p) => p.id === id)?.kind ?? 'individual';

  // coordinated pickups: group every planned movement of this business's stock by window + route + driver + site
  const groups = new Map<string, PickupGroup>();
  const goalsBy = new Map<string, Set<string>>();
  for (const a of allocs) {
    if (a.route === 'none') continue;
    const l = mine.find((x) => x.id === a.listingId)!;
    if (isService(l)) continue;
    const w = a.window;
    const key = `${w ? `${w.day}-${w.start}-${w.end}` : 'tbd'}|${a.route}|${a.transportId ?? ''}|${l.site ?? l.zone}`;
    const g = groups.get(key) ?? { key, window: w, route: a.route, transportId: a.transportId, site: l.site ?? '', zone: l.zone, items: 0, lines: [], requests: 0, agreed: true };
    g.items += a.quantity;
    const line = g.lines.find((x) => x.title === l.title);
    if (line) line.quantity += a.quantity; else g.lines.push({ title: l.title, quantity: a.quantity });
    g.agreed = g.agreed && LOCKED_STATES.includes(a.state);
    goalsBy.set(key, (goalsBy.get(key) ?? new Set()).add(a.goalId));
    g.requests = goalsBy.get(key)!.size;
    groups.set(key, g);
  }
  const pickups = [...groups.values()].sort((a, b) => (a.window?.day ?? 9) - (b.window?.day ?? 9) || (a.window?.start ?? 0) - (b.window?.start ?? 0));

  // records: only agreed-or-later handoffs; households are never named
  const records: RecordRow[] = allocs.filter((a) => LOCKED_STATES.includes(a.state)).map((a) => {
    const l = mine.find((x) => x.id === a.listingId)!;
    const who = goalOwner(a.goalId);
    const household = HOUSEHOLD.has(kindOfP(who));
    const h = history[a.id] ?? [];
    return {
      allocId: a.id, date: h.length ? h[h.length - 1]!.at : 0, item: l.title, kind: l.custom?.label ?? l.kind, quantity: a.quantity, state: a.state,
      recipient: household ? 'Household (not named)' : (c.participants.find((p) => p.id === who)?.name ?? 'Organisation'), recipientType: household ? 'household' as const : 'organization' as const,
      route: a.route, site: l.site ?? '', mode: l.mode,
    };
  }).sort((a, b) => b.date - a.date);

  const borrowed = r.allocations.filter((a) => goalOwner(a.goalId) === orgId && c.listings.find((l) => l.id === a.listingId)?.mode === 'lend');
  const svc = stock.filter((s) => isService(s.listing));
  const recurringDue = mine.filter((l) => l.recurring && l.status === 'active' && stock.find((s) => s.listing.id === l.id)!.free === 0);

  return {
    stock, units,
    savings: { perUnit: pu, estimated: expected * pu, realized: units.done * pu },
    kg: { estimated: Math.round(expected * costs.kgPerUnit), realized: Math.round(units.done * costs.kgPerUnit) },
    byCategory: [...cats.entries()].map(([category, v]) => ({ category, ...v })).filter((x) => x.done + x.agreed > 0),
    recipients: { households: [...recips].filter((id) => HOUSEHOLD.has(kindOfP(id))).length, organizations: [...recips].filter((id) => !HOUSEHOLD.has(kindOfP(id))).length },
    pickups, records,
    lending: { lentOut: stock.filter((s) => s.listing.mode === 'lend'), borrowed },
    volunteering: { hoursOffered: svc.reduce((s, x) => s + x.listing.quantity, 0), hoursMatched: svc.reduce((s, x) => s + x.proposed + x.agreed, 0), hoursDone: svc.reduce((s, x) => s + x.done, 0) },
    recurringDue,
  };
}

const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Downloadable transaction record. States facts only; makes no claim about value or tax treatment. */
export function recordsCsv(rows: RecordRow[], orgName: string): string {
  const head = [
    `# Relay transaction record for ${orgName}. Generated ${new Date().toISOString().slice(0, 10)}.`,
    '# This lists handoffs agreed or completed through Relay. It states no monetary value and is not a tax receipt.',
    '# Whether any donation is tax-deductible depends on the recipient and your jurisdiction; ask a qualified tax professional.',
    'date,item,kind,quantity,status,recipient_type,recipient,route,site,mode,reference',
  ];
  return [...head, ...rows.map((r) => [r.date ? new Date(r.date).toISOString().slice(0, 10) : '', r.item, r.kind, r.quantity, r.state, r.recipientType, r.recipient, r.route, r.site, r.mode, r.allocId].map(esc).join(','))].join('\n');
}

export const fmtMoney = (cents: number, lang: string) => (cents / 100).toLocaleString(lang === 'es' ? 'es-US' : 'en-US', { style: 'currency', currency: 'USD' });
