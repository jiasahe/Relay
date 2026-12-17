import { useMemo, useState } from 'react';
import { plan as runPlan } from '../../engine/allocate';
import { idleSupply, metrics, unmetByFunction, type Metrics } from '../../engine/analytics';
import { findBottlenecks, mkListing, mkVol, type BottleneckResult } from '../../engine/bottleneck';
import { KINDS } from '../../engine/catalog';
import { backtest, forecastAhead, METHODS, type ForecastMethod } from '../../engine/forecast';
import type { Community, UnmetReason, Vehicle, Window } from '../../engine/types';
import { HISTORY_FNS, syntheticHistory } from '../../data/history';
import { bnText, fnLabel, kindLabel, unmetLabel, useT } from '../i18n';
import { useStore } from '../store';

const CAP: Record<Vehicle, number> = { car: 8, suv: 14, van: 30, truck: 80 };
const WINDOWS: Record<string, Window[]> = {
  weekdays: [0, 1, 2, 3, 4].map((day) => ({ day, start: 9, end: 17 })),
  evenings: [0, 1, 2, 3, 4].map((day) => ({ day, start: 17, end: 20 })),
  saturday: [{ day: 5, start: 9, end: 17 }],
};

function Spark({ values, forecast, label }: { values: number[]; forecast: number[]; label: string }) {
  const all = [...values, ...forecast];
  const max = Math.max(1, ...all);
  const W = 220, H = 44, n = all.length;
  const x = (i: number) => (i / (n - 1)) * W, y = (v: number) => H - 2 - (v / max) * (H - 6);
  const path = (vs: number[], off: number) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i + off).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="spark" role="img" aria-label={label}>
      <path d={path(values, 0)} className="spark-hist" />
      <path d={path([values[values.length - 1] ?? 0, ...forecast], values.length - 1)} className="spark-fc" />
    </svg>
  );
}

export function Insights() {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const opts = { policy: state.settings.policy, locked: state.locked };

  // ---- synthetic history + forecasts (labelled) ----
  const hist = useMemo(() => {
    const rows = syntheticHistory();
    return HISTORY_FNS.map((fn) => {
      const req = rows.filter((r) => r.fn === fn).map((r) => r.requested);
      const don = rows.filter((r) => r.fn === fn).map((r) => r.donated);
      const err = backtest(req);
      const best = METHODS.reduce((a, b) => (err[b] < err[a] ? b : a), 'naive' as ForecastMethod);
      const shortWeeks = req.slice(-52).filter((v, i) => v > (don.slice(-52)[i] ?? 0)).length;
      const lastYear = req.slice(-52);
      return { fn, req, don, err, best, fc: forecastAhead(req, best, 4), shortWeeks, peakMonth: new Date(rows.filter((r) => r.fn === fn).slice(-52)[lastYear.indexOf(Math.max(...lastYear))]!.start).getUTCMonth() };
    }).sort((a, b) => b.shortWeeks - a.shortWeeks);
  }, []);
  const wins = METHODS.map((m) => ({ m, n: hist.filter((h) => h.best === m).length }));

  // ---- real, from today's plan ----
  const unmet = useMemo(() => unmetByFunction(c, plan).slice(0, 8), [c, plan]);
  const idle = useMemo(() => idleSupply(c, plan).slice(0, 8), [c, plan]);
  const reasons = useMemo(() => {
    const m = new Map<UnmetReason, number>();
    for (const u of plan.unmet) m.set(u.reason, (m.get(u.reason) ?? 0) + u.missing);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [plan]);
  const drivers = c.transport.filter((x) => x.status === 'active').map((x) => ({ x, used: plan.trips.filter((tr) => tr.transportId === x.id).length }));
  const [unlock, setUnlock] = useState<BottleneckResult[] | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <div className="page-head"><div><h1>{t('ins.title')}</h1><p className="muted" style={{ maxWidth: '50rem' }}>{t('ins.lede')}</p></div></div>

      <section className="panel" aria-labelledby="ins-now">
        <h2 id="ins-now" className="h3">{t('ins.now')} <span className="tag brand">{t('ins.computed')}</span></h2>
        <div className="split">
          <div>
            <h3 className="h3">{t('ins.unmet')}</h3>
            {unmet.length ? <ol className="list">{unmet.map((u) => <li key={u.fn}>{fnLabel(lang, u.fn)} — <b>{u.missing}</b> <span className="small muted">{t('ins.unmet.row', { n: u.requests })}</span></li>)}</ol> : <p className="small">{t('ins.none')}</p>}
            <h3 className="h3">{t('ins.why')}</h3>
            <ul className="list">{reasons.map(([r, n]) => <li key={r}>{unmetLabel(lang, r)} — <b>{n}</b></li>)}</ul>
          </div>
          <div>
            <h3 className="h3">{t('ins.transport')}</h3>
            <div className="table-wrap" tabIndex={0} role="region" aria-label={t('ins.transport')}><table className="small">
              <thead><tr><th>{t('ins.col.driver')}</th><th className="num">{t('ins.col.trips')}</th></tr></thead>
              <tbody>{drivers.sort((a, b) => b.used / b.x.maxTrips - a.used / a.x.maxTrips).map(({ x, used }) => <tr key={x.id}><td>{t(`veh.${x.vehicle}`)} · {c.zones.find((z) => z.id === x.zone)?.name}</td><td className="num">{used} / {x.maxTrips}{used >= x.maxTrips ? ` · ${t('ins.full')}` : ''}</td></tr>)}</tbody>
            </table></div>
            <h3 className="h3">{t('ins.excess')}</h3>
            {idle.length ? <ul className="list">{idle.map((i) => <li key={i.kind}>{kindLabel(lang, i.kind)} — <b>{i.units}</b></li>)}</ul> : <p className="small">{t('ins.none')}</p>}
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="ins-unlock" style={{ marginTop: '1rem' }}>
        <h2 id="ins-unlock" className="h3">{t('ins.unlock')} <span className="tag brand">{t('ins.computed')}</span></h2>
        <p className="small muted">{t('ins.unlock.help')}</p>
        <button disabled={busy} onClick={() => { setBusy(true); setTimeout(() => { setUnlock(findBottlenecks(c, opts, plan)); setBusy(false); }, 10); }}>{busy ? t('c.working') : t('ins.unlock.run')}</button>
        {unlock && (() => {
          const rows = unlock.filter((b) => b.intervention.kind === 'supply' && (b.goalsCompletedGain > 0 || b.unitsGain > 0)).sort((a, b) => b.goalsCompletedGain - a.goalsCompletedGain || b.unitsGain - a.unitsGain).slice(0, 6);
          return rows.length ? <ol className="list" style={{ marginTop: '.5rem' }}>{rows.map((b) => (
            <li key={b.intervention.id}><b>{bnText(lang, b.intervention, 't')}</b> — {t('ins.unlock.row', { g: b.goalsCompletedGain, n: b.needsMetGain, u: b.unitsGain, r: b.requestsHelped.length })}</li>
          ))}</ol> : <p className="small">{t('ins.unlock.none')}</p>;
        })()}
      </section>

      <WhatIf c={c} base={metrics(c, plan)} opts={opts} />

      <section className="panel" aria-labelledby="ins-hist" style={{ marginTop: '1rem' }}>
        <h2 id="ins-hist" className="h3">{t('ins.season')} <span className="tag">{t('c.synthetic')}</span></h2>
        <p className="callout small">{t('ins.season.warn')}</p>
        <p className="small">{t('ins.season.wins', { naive: wins[0]!.n, ma4: wins[1]!.n, seasonal: wins[2]!.n, total: hist.length })}</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label={t('ins.season')}><table>
          <thead><tr><th>{t('c.what')}</th><th>{t('ins.col.trend')}</th><th className="num">{t('ins.col.short')}</th><th>{t('ins.col.peak')}</th>
            {METHODS.map((m) => <th key={m} className="num">{t('ins.col.mae', { m: t(`ins.m.${m}`) })}</th>)}<th className="num">{t('ins.col.next')}</th></tr></thead>
          <tbody>{hist.map((h) => (
            <tr key={h.fn}>
              <td>{fnLabel(lang, h.fn)}</td>
              <td><Spark values={h.req.slice(-26)} forecast={h.fc} label={t('ins.spark', { fn: fnLabel(lang, h.fn) })} /></td>
              <td className="num">{h.shortWeeks}</td>
              <td>{new Date(Date.UTC(2026, h.peakMonth, 1)).toLocaleString(lang, { month: 'long', timeZone: 'UTC' })}</td>
              {METHODS.map((m) => <td key={m} className={`num${h.best === m ? ' best' : ''}`}>{h.err[m].toFixed(2)}</td>)}
              <td className="num">{Math.round(h.fc.reduce((s, x) => s + x, 0))}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <p className="small muted">{t('ins.season.method')}</p>
      </section>
    </>
  );
}

function WhatIf({ c, base, opts }: { c: Community; base: Metrics; opts: Parameters<typeof runPlan>[1] }) {
  const { t, lang } = useT();
  const [type, setType] = useState<'supply' | 'driver' | 'remove-driver'>('supply');
  const [kind, setKind] = useState('laptop');
  const [qty, setQty] = useState(3);
  const [zone, setZone] = useState(c.zones[0]!.id);
  const [vehicle, setVehicle] = useState<Vehicle>('van');
  const [when, setWhen] = useState('saturday');
  const [driver, setDriver] = useState(c.transport.find((x) => x.status === 'active')?.id ?? '');
  const [out, setOut] = useState<{ m: Metrics; label: string } | null>(null);
  const run = () => {
    let c2: Community = c, label = '';
    if (type === 'supply') { c2 = { ...c, listings: [...c.listings, mkListing('what-if-user', zone, kind, qty, {})] }; label = t('ins.wi.l.supply', { qty, kind: kindLabel(lang, kind), zone: c.zones.find((z) => z.id === zone)!.name }); }
    if (type === 'driver') { c2 = { ...c, transport: [...c.transport, mkVol('what-if-user-v', zone, vehicle, CAP[vehicle], WINDOWS[when]!, 4)] }; label = t('ins.wi.l.driver', { vehicle: t(`veh.${vehicle}`), zone: c.zones.find((z) => z.id === zone)!.name, when: t(`ins.wi.w.${when}`) }); }
    if (type === 'remove-driver') { c2 = { ...c, transport: c.transport.map((x) => (x.id === driver ? { ...x, status: 'cancelled' as const } : x)) }; label = t('ins.wi.l.remove'); }
    setOut({ m: metrics(c2, runPlan(c2, opts)), label });
  };
  const rows: Array<[keyof Metrics, string]> = [['unitsMatched', 'ins.wi.units'], ['needsFullyMet', 'ins.wi.needs'], ['recipientsHelped', 'ins.wi.helped'], ['goalsComplete', 'ins.wi.complete'], ['volunteerTrips', 'ins.wi.trips']];
  return (
    <section className="panel" aria-labelledby="ins-wi" style={{ marginTop: '1rem' }}>
      <h2 id="ins-wi" className="h3">{t('ins.wi')} <span className="tag brand">{t('ins.computed')}</span></h2>
      <p className="small muted">{t('ins.wi.help')} {t('ins.wi.attrs')}</p>
      <form className="row wrap" style={{ gap: '.75rem', alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); run(); }}>
        <div className="field"><label htmlFor="wi-type">{t('ins.wi.type')}</label>
          <select id="wi-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="supply">{t('ins.wi.t.supply')}</option><option value="driver">{t('ins.wi.t.driver')}</option><option value="remove-driver">{t('ins.wi.t.remove')}</option>
          </select></div>
        {type === 'supply' && <>
          <div className="field"><label htmlFor="wi-kind">{t('ins.wi.kind')}</label><select id="wi-kind" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k.id} value={k.id}>{kindLabel(lang, k.id)}</option>)}</select></div>
          <div className="field"><label htmlFor="wi-qty">{t('ins.wi.qty')}</label><input id="wi-qty" type="number" min={1} max={200} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} style={{ width: '6rem' }} /></div>
        </>}
        {type === 'driver' && <>
          <div className="field"><label htmlFor="wi-veh">{t('ins.wi.vehicle')}</label><select id="wi-veh" value={vehicle} onChange={(e) => setVehicle(e.target.value as Vehicle)}>{(['car', 'suv', 'van', 'truck'] as const).map((v) => <option key={v} value={v}>{t(`veh.${v}`)}</option>)}</select></div>
          <div className="field"><label htmlFor="wi-when">{t('ins.wi.when')}</label><select id="wi-when" value={when} onChange={(e) => setWhen(e.target.value)}>{Object.keys(WINDOWS).map((w) => <option key={w} value={w}>{t(`ins.wi.w.${w}`)}</option>)}</select></div>
        </>}
        {type !== 'remove-driver' && <div className="field"><label htmlFor="wi-zone">{t('ins.wi.zone')}</label><select id="wi-zone" value={zone} onChange={(e) => setZone(e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>}
        {type === 'remove-driver' && <div className="field"><label htmlFor="wi-drv">{t('ins.wi.driver')}</label><select id="wi-drv" value={driver} onChange={(e) => setDriver(e.target.value)}>{c.transport.filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{t(`veh.${x.vehicle}`)} · {c.zones.find((z) => z.id === x.zone)?.name}</option>)}</select></div>}
        <button className="primary" type="submit">{t('ins.wi.run')}</button>
      </form>
      {out && (
        <div style={{ marginTop: '.75rem' }} aria-live="polite">
          <p className="small"><b>{out.label}</b></p>
          <div className="table-wrap"><table className="small">
            <thead><tr><th /><th className="num">{t('ins.wi.today')}</th><th className="num">{t('ins.wi.with')}</th><th className="num">{t('ins.wi.change')}</th></tr></thead>
            <tbody>{rows.map(([k, label]) => { const d = (out.m[k] as number) - (base[k] as number); return <tr key={k}><td>{t(label)}</td><td className="num">{base[k] as number}</td><td className="num">{out.m[k] as number}</td><td className="num"><b>{d > 0 ? `+${d}` : d}</b></td></tr>; })}</tbody>
          </table></div>
          <p className="small muted">{t('ins.wi.note')}</p>
        </div>
      )}
    </section>
  );
}
