import { useEffect, useMemo, useState } from 'react';
import { plan as runPlan } from '../engine/allocate';
import { goalProgress, metrics, unmetByFunction, type Metrics } from '../engine/analytics';
import { candidateInterventions, mkVol } from '../engine/bottleneck';
import { KIND_BY_ID } from '../engine/catalog';
import type { Community, PlanResult, Vehicle, Window } from '../engine/types';
import { applyDisruption, diffPlans } from '../engine/replan';
import { computePlan, proposalsOf } from '../shared/state';
import { bnText, useT } from './i18n';
import { Icon } from './icons';
import { useStore } from './store';

type Mode = 'volunteer' | 'donation' | 'window' | 'cancel';
const WEEKDAYS: Window[] = [0, 1, 2, 3, 4].map((day) => ({ day, start: 9, end: 17 }));
const SATURDAY: Window[] = [{ day: 5, start: 9, end: 15 }];
const EVENINGS: Window[] = [0, 1, 2, 3, 4].map((day) => ({ day, start: 17, end: 20 }));
const CAP: Record<Vehicle, number> = { car: 6, suv: 10, van: 30, truck: 40 };

/**
 * "What if?" — adds ONE hypothetical volunteer, donation or pickup window to a copy of the community and re-runs the
 * same planner the app uses (same policy, same locked handoffs). Nothing in the real community changes.
 */
export function WhatIf() {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const unmet = useMemo(() => unmetByFunction(c, plan), [c, plan]);
  const blockedZone = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of plan.unmet) if (u.reason === 'transport-unavailable') { const g = c.goals.find((x) => x.id === u.goalId); if (g) m.set(g.zone, (m.get(g.zone) ?? 0) + u.missing); }
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? c.zones[0]!.id;
  }, [c, plan]);
  const scheduleListings = useMemo(() => {
    // listings with units left over, most useful first: their function is still missing somewhere
    const used = new Map<string, number>();
    for (const a of plan.allocations) used.set(a.listingId, (used.get(a.listingId) ?? 0) + a.quantity);
    const missingFns = new Set(unmet.map((u) => u.fn));
    return c.listings.filter((l) => l.status === 'active' && l.quantity - (used.get(l.id) ?? 0) > 0)
      .sort((a, b) => Number(missingFns.has(fnOf(b.kind))) - Number(missingFns.has(fnOf(a.kind))) || b.quantity - a.quantity).slice(0, 25);
  }, [c, plan, unmet]);

  const [mode, setMode] = useState<Mode>('volunteer');
  const [zone, setZone] = useState(blockedZone);
  const [vehicle, setVehicle] = useState<Vehicle>('van');
  const [days, setDays] = useState<'weekdays' | 'saturday'>('weekdays');
  // donation options come from the bottleneck finder, so they carry the exact kind and attributes (sizes, grades) people asked for
  const supplyOpts = useMemo(() => candidateInterventions(c, plan).filter((i) => i.kind === 'supply'), [c, plan]);
  const [donId, setDonId] = useState('');
  const don = supplyOpts.find((x) => x.id === donId) ?? supplyOpts[0];
  const [listingId, setListingId] = useState(scheduleListings[0]?.id ?? '');
  const es = lang==='es';
  const [cancelId,setCancelId] = useState('');
  const pending = plan.allocations.filter(a=>['proposed','reserved','confirmed'].includes(a.state));
  const options = [
    ...c.transport.filter(v=>v.status==='active' && pending.some(a=>a.transportId===v.id))
      .map(v=>({key:'v-'+v.id, label:(es?'Conductor · ':'Driver · ')+v.name, change:{type:'cancel-transport' as const,transportId:v.id}})),
    ...c.listings.filter(l=>l.status==='active' && pending.some(a=>a.listingId===l.id) && !state.locked.some(a=>a.listingId===l.id))
      .map(l=>({key:'l-'+l.id, label:(es?'Oferta · ':'Offer · ')+l.title, change:{type:'withdraw-listing' as const,listingId:l.id}}))
  ];
  const cancelled = options.find(x=>x.key===cancelId) ?? options[0];
  const [result, setResult] = useState<{ label: string; rerouted:number; risk:number; before: Metrics; after: Metrics; changed: { id: string; title: string; a: number; b: number; of: number }[]; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setResult(null); }, [plan, lang, zone, vehicle, days, donId, listingId, cancelId]);

  const describe = (): string => {
    if (mode==='cancel') return (es?'Cancelación · ':'Cancelled · ')+cancelled?.label;
    if (mode === 'volunteer') return t('wi.label.vol', { vehicle: t(`veh.${vehicle}`), zone: c.zones.find((z) => z.id === zone)?.name ?? '', days: t(`wi.days.${days}`) });
    if (mode === 'donation') return don ? bnText(lang, don, 't') : '';
    return t('wi.label.win', { title: c.listings.find((l) => l.id === listingId)?.title ?? '' });
  };
  const modify = (): Community => {
    if(mode==='cancel' && cancelled) return applyDisruption(c,cancelled.change);
    let copy: Community = { ...c, listings: [...c.listings], transport: [...c.transport] };
    if (mode === 'volunteer') copy.transport.push(mkVol('what-if-vol', zone, vehicle, CAP[vehicle], days === 'weekdays' ? WEEKDAYS : SATURDAY, 4));
    if (mode === 'donation' && don) copy = don.apply(copy);
    if (mode === 'window') copy.listings = copy.listings.map((l) => (l.id === listingId ? { ...l, windows: [...l.windows, ...SATURDAY, ...EVENINGS] } : l));
    return copy;
  };
  const run = () => {
    setBusy(true);
    setTimeout(() => {
      const label = describe();
      const copy = modify();
      const t0 = performance.now();
      const after: PlanResult = computePlan({ ...state, community: copy }, proposalsOf(plan));
      const ms = performance.now() - t0;
      const b = new Map(goalProgress(c, plan).map((g) => [g.goalId, g]));
      const changed = goalProgress(copy, after).filter((g) => g.unitsMatched !== b.get(g.goalId)?.unitsMatched)
        .map((g) => ({ id: g.goalId, title: c.goals.find((x) => x.id === g.goalId)?.title ?? '', a: b.get(g.goalId)?.unitsMatched ?? 0, b: g.unitsMatched, of: g.unitsNeeded }))
        .sort((x, y) => (y.b - y.a) - (x.b - x.a));
      const diff = diffPlans(plan,after);
      setResult({ label, rerouted:diff.rerouted.length, risk:diff.atRisk.length, before: metrics(c, plan), after: metrics(copy, after), changed, ms });
      setBusy(false);
    }, 10);
  };

  const ROWS: { key: keyof Metrics; label: string; fmt: (m: Metrics) => string; better: 'up' | 'down' }[] = [
    { key: 'unitsMatched', label: t('wi.m.units'), fmt: (m) => `${m.unitsMatched}/${m.unitsNeeded}`, better: 'up' },
    { key: 'needsFullyMet', label: t('com.needsMet'), fmt: (m) => `${m.needsFullyMet}/${m.needs}`, better: 'up' },
    { key: 'recipientsHelped', label: t('wi.m.helped'), fmt: (m) => `${m.recipientsHelped}/${m.goals}`, better: 'up' },
    { key: 'goalsComplete', label: t('com.complete'), fmt: (m) => String(m.goalsComplete), better: 'up' },
    { key: 'minCoverage', label: t('com.minCov'), fmt: (m) => `${Math.round(m.minCoverage * 100)}%`, better: 'up' },
    { key: 'jain', label: t('com.fairness'), fmt: (m) => m.jain.toFixed(2), better: 'up' },
    { key: 'volunteerKm', label: t('wi.m.km'), fmt: (m) => `${m.volunteerKm.toFixed(1)} km`, better: 'down' },
  ];

  return (
    <div className="whatif">
      <div className="wi-form">
        <div className="seg" role="tablist" aria-label={t('wi.kind')}>
          {(['volunteer', 'donation', 'window', 'cancel'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setResult(null); }}><Icon name={m === 'volunteer' ? 'truck' : m === 'donation' ? 'gift' : m==='cancel'?'x':'clock'} size={16} /> {t(`wi.mode.${m}`)}</button>
          ))}
        </div>
        <div className="wi-fields">
          {mode==='cancel' && <div className="field wide">
            <label htmlFor="wi-cancel">{es?'¿Qué deja de estar disponible?':'What becomes unavailable?'}</label>
            <select id="wi-cancel" value={cancelled?.key ?? ''} onChange={e=>setCancelId(e.target.value)}>
              {options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
            <p className="hint">{es?'Solo conductores asignados y ofertas propuestas sin reservas.':'Only assigned drivers and proposed offers without reservations are listed.'}</p>
          </div>}
          {mode === 'volunteer' && (
            <div className="field"><label htmlFor="wi-zone">{t('c.area')}</label>
              <select id="wi-zone" value={zone} onChange={(e) => setZone(e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}{z.id === blockedZone && mode === 'volunteer' ? ` — ${t('wi.mostStuck')}` : ''}</option>)}</select></div>
          )}
          {mode === 'volunteer' && <>
            <div className="field"><label htmlFor="wi-veh">{t('wi.vehicle')}</label>
              <select id="wi-veh" value={vehicle} onChange={(e) => setVehicle(e.target.value as Vehicle)}>{(['car', 'suv', 'van'] as const).map((v) => <option key={v} value={v}>{t(`veh.${v}`)} · {t('wi.cap', { n: CAP[v] })}</option>)}</select></div>
            <div className="field"><label htmlFor="wi-days">{t('wi.when')}</label>
              <select id="wi-days" value={days} onChange={(e) => setDays(e.target.value as typeof days)}><option value="saturday">{t('wi.days.saturday')}</option><option value="weekdays">{t('wi.days.weekdays')}</option></select></div>
          </>}
          {mode === 'donation' && (
            <div className="field wide"><label htmlFor="wi-don">{t('wi.what')}</label>
              <select id="wi-don" value={don?.id ?? ''} onChange={(e) => setDonId(e.target.value)}>{supplyOpts.map((o) => <option key={o.id} value={o.id}>{bnText(lang, o, 't')}</option>)}</select>
              <p className="hint">{don ? bnText(lang, don, 'd') : t('wi.noShort')}</p></div>
          )}
          {mode === 'window' && (
            <div className="field wide"><label htmlFor="wi-l">{t('wi.listing')}</label>
              <select id="wi-l" value={listingId} onChange={(e) => setListingId(e.target.value)}>{scheduleListings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select>
              <p className="hint">{t('wi.window.hint')}</p></div>
          )}
        </div>
        <button className="primary big" onClick={run} disabled={busy || (mode==="cancel" && !cancelled) || (mode === 'donation' && !don) || (mode === 'window' && !listingId)} aria-busy={busy}><Icon name="spark" size={18} />{busy ? t('wi.running') : t('wi.run')}</button>
        <p className="small muted" style={{ margin: 0 }}>{t('wi.note')}</p>
      </div>

      <div className="wi-out" aria-live="polite">
        {!result ? <div className="wi-empty"><Icon name="spark" size={28} /><p>{t('wi.empty')}</p></div> : <>
          <p className="wi-label"><b>{result.label}</b> <span className="small muted">{t('wi.ran', { ms: result.ms.toFixed(0) })}</span></p>
          <p className="small">{es?'Rutas reasignadas':'Rerouted handoffs'} · {result.rerouted} / {es?'En riesgo':'At risk'} · {result.risk}</p>
          <table className="wi-table">
            <thead><tr><th>{t('wi.metric')}</th><th className="num">{t('wi.before')}</th><th className="num">{t('wi.after')}</th><th className="num">{t('wi.change')}</th></tr></thead>
            <tbody>{ROWS.map((r) => {
              const raw = (result.after[r.key] as number) - (result.before[r.key] as number);
              const d = r.key === 'jain' && Math.abs(raw) < 0.005 ? 0 : raw;
              const good = r.better === 'up' ? d > 1e-9 : d < -1e-9; const bad = r.better === 'up' ? d < -1e-9 : d > 1e-9;
              const shown = r.key === 'minCoverage' ? `${d > 0 ? '+' : ''}${Math.round(d * 100)} pts` : r.key === 'jain' ? `${d > 0 ? '+' : ''}${d.toFixed(2)}` : r.key === 'volunteerKm' ? `${d > 0 ? '+' : ''}${d.toFixed(1)}` : `${d > 0 ? '+' : ''}${d}`;
              return <tr key={r.key}><td>{r.label}</td><td className="num">{r.fmt(result.before)}</td><td className="num"><b>{r.fmt(result.after)}</b></td><td className={`num delta ${good ? 'good' : bad ? 'bad' : ''}`}>{Math.abs(d) < 1e-9 ? '—' : shown}</td></tr>;
            })}</tbody>
          </table>
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('wi.changed', { n: result.changed.length })}</h3>
          {result.changed.length === 0 ? <p className="small muted">{t('wi.nochange')}</p> : (
            <ul className="wi-changed">{result.changed.map((x) => (
              <li key={x.id}><a href={`#/plans/${x.id}`}>{x.title}</a><span className="wi-mini" aria-hidden="true"><span className="b" style={{ width: `${(Math.min(x.a,x.b) / x.of) * 100}%` }} /><span className="g" style={{ background:x.b<x.a?"var(--s-unmet)":undefined, width: `${(Math.abs(x.b - x.a) / x.of) * 100}%` }} /></span><span className="small num">{x.a} → <b>{x.b}</b>/{x.of}</span></li>
            ))}</ul>
          )}
        </>}
      </div>
    </div>
  );
}

const fnOf = (kind: string) => KIND_BY_ID[kind]?.fn ?? '';

/** Relay's planner against the two simple rules most coordination falls back to, on today's community. */
export function PolicyCompare() {
  const { t } = useT();
  const { state, plan, mode } = useStore();
  const c = state.community;
  const [rows, setRows] = useState<{ id: string; m: Metrics }[] | null>(null);
  useEffect(() => {
    setRows(null);
    const id = setTimeout(() => setRows([
      { id: 'relay', m: metrics(c, plan) },
      { id: 'fcfs', m: metrics(c, runPlan(c, { method: 'fcfs', policy: state.settings.policy, locked: state.locked })) },
      { id: 'nearest', m: metrics(c, runPlan(c, { method: 'nearest', policy: state.settings.policy, locked: state.locked })) },
    ]), 40);
    return () => clearTimeout(id);
  }, [c, plan, state.settings.policy, state.locked]);
  if (!rows) return <p aria-busy="true">{t('c.loading')}</p>;
  const METRICS: { key: string; label: string; v: (m: Metrics) => number; fmt: (x: number) => string; max: number }[] = [
    { key: 'units', label: t('wi.m.unitsPct'), v: (m) => m.pctUnits, fmt: (x) => `${Math.round(x * 100)}%`, max: 1 },
    { key: 'helped', label: t('wi.m.helpedPct'), v: (m) => m.recipientsHelped / Math.max(1, m.goals), fmt: (x) => `${Math.round(x * 100)}%`, max: 1 },
    { key: 'complete', label: t('wi.m.completePct'), v: (m) => m.goalsComplete / Math.max(1, m.goals), fmt: (x) => `${Math.round(x * 100)}%`, max: 1 },
    { key: 'min', label: t('com.minCov'), v: (m) => m.minCoverage, fmt: (x) => `${Math.round(x * 100)}%`, max: 1 },
    { key: 'jain', label: t('com.fairness'), v: (m) => m.jain, fmt: (x) => x.toFixed(2), max: 1 },
  ];
  return (
    <div className="pc">
      {METRICS.map((mt) => (
        <div key={mt.key} className="pc-metric">
          <div className="pc-title">{mt.label}</div>
          {rows.map((r) => { const v = mt.v(r.m); return (
            <div key={r.id} className={`pc-row ${r.id === 'relay' ? 'us' : ''}`}>
              <span className="pc-name">{t(`wi.method.${r.id}`)}</span>
              <span className="pc-track"><span className="pc-bar" style={{ width: `${Math.max(1.5, (v / mt.max) * 100)}%` }} /></span>
              <span className="pc-val">{mt.fmt(v)}</span>
            </div>); })}
        </div>
      ))}
      <p className="small muted" style={{ gridColumn: '1 / -1', margin: 0 }}>{mode==='demo' && t('wi.compare.note')}</p>
    </div>
  );
}
