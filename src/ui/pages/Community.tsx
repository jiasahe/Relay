import { useEffect, useMemo, useState } from 'react';
import { idleSupply, metrics, unmetByFunction } from '../../engine/analytics';
import { findBottlenecks, type BottleneckResult } from '../../engine/bottleneck';
import { findDuplicates, findStale } from '../../engine/validate';
import { Bars, participantName } from '../common';
import { bnText, fnLabel, kindLabel, useT } from '../i18n';
import { useStore } from '../store';
import { PolicyCompare, WhatIf } from '../WhatIf';

export function Community() {
  const { t, lang } = useT();
  const { state, plan, mode } = useStore();
  const c = state.community;
  const m = useMemo(() => metrics(c, plan), [c, plan]);
  const unmet = useMemo(() => unmetByFunction(c, plan), [c, plan]);
  const idle = useMemo(() => idleSupply(c, plan).slice(0, 8), [c, plan]);
  const [bn, setBn] = useState<BottleneckResult[] | null>(null);
  useEffect(() => {
    setBn(null);
    // computed after first paint: re-runs the allocator once per candidate
    const id = setTimeout(() => setBn(findBottlenecks(c, { policy: state.settings.policy, locked: state.locked }, plan)), 30);
    return () => clearTimeout(id);
  }, [c, plan, state.settings.policy, state.locked]);
  const activeV = c.transport.filter((v) => v.status === 'active');
  const maxTrips = activeV.reduce((s, v) => s + v.maxTrips, 0);
  const stale = findStale(c.listings, plan, state.now).slice(0, 8);
  const dups = findDuplicates(c.listings);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  // zone map data
  const zoneSupply = new Map<string, number>(), zoneDemand = new Map<string, number>();
  const left = new Map<string, number>();
  for (const a of plan.allocations) left.set(a.listingId, (left.get(a.listingId) ?? 0) + a.quantity);
  for (const l of c.listings) if (l.status === 'active') zoneSupply.set(l.zone, (zoneSupply.get(l.zone) ?? 0) + Math.max(0, l.quantity - (left.get(l.id) ?? 0)));
  for (const u of plan.unmet) { const g = c.goals.find((x) => x.id === u.goalId)!; zoneDemand.set(g.zone, (zoneDemand.get(g.zone) ?? 0) + u.missing); }

  return (
    <>
      <div className="page-head"><div><h1>{t('com.title')}</h1>{mode==='demo' && <p className="muted">{t('com.synthetic')}</p>}</div><a className="btn" href="#/simulator">{t('nav.simulator')} →</a></div>
      <div className="stats stats-6">
        <div className="stat"><b>{pct(m.pctUnits)}</b><span>{t('com.units2', { a: m.unitsMatched, b: m.unitsNeeded })}</span></div>
        <div className="stat"><b>{m.recipientsHelped}/{m.goals}</b><span>{t('com.helped2')}</span></div>
        <div className="stat"><b>{m.goalsWithNothing}</b><span>{t('com.nothing', { n: m.unservable })}</span></div>
        <div className="stat"><b>{m.goalsComplete}</b><span>{t('com.complete')}</span></div>
        <div className="stat"><b>{m.jain.toFixed(2)}</b><span>{t('com.fairness')}</span></div>
        <div className="stat"><b>{pct(m.minCoverage)}</b><span>{t('com.minCov')}</span></div>
      </div>
      <details className="explain small">
        <summary>{t('com.explain.q')}</summary>
        <p>{t('com.explain.a', { pct: pct(m.pctUnits), helped: m.recipientsHelped, goals: m.goals, nothing: m.goalsWithNothing, unservable: m.unservable })}</p>
      </details>

      <section className="section panel wi-panel" aria-labelledby="wi-h">
        <div className="section-head"><h2 id="wi-h">{t('wi.title')}</h2><p className="muted">{t('wi.lede')}</p></div>
        <WhatIf />
      </section>

      <section className="section panel" aria-labelledby="pc-h">
        <div className="section-head"><h2 id="pc-h">{t('wi.compare')}</h2><p className="muted">{t('wi.compare.lede')}</p></div>
        <PolicyCompare />
      </section>

      <section className="section panel" aria-labelledby="bn-h">
        <h2 id="bn-h">{t('com.bottlenecks')}</h2>
        <p className="muted small">{t('com.bottlenecks.help')}</p>
        {!bn ? <p aria-busy="true">{t('c.loading')}</p> : bn.length === 0 || (bn[0]!.unitsGain <= 0 && bn[0]!.goalsCompletedGain <= 0) ? <p>{t('com.bn.none')}</p> : (
          <ol className="list" style={{ paddingLeft: 0 }}>
            {bn.filter((b) => b.unitsGain > 0 || b.goalsCompletedGain > 0).slice(0, 6).map((b) => (
              <li key={b.intervention.id} className="row">
                <div className="grow">
                  <b>{bnText(lang, b.intervention, 't')}</b>
                  <p className="small muted" style={{ margin: 0 }}>{bnText(lang, b.intervention, 'd')}</p>
                  <p className="small" style={{ margin: '.2rem 0 0' }}>{b.requestsHelped.slice(0, 4).map((id) => c.goals.find((g) => g.id === id)?.title).join(' · ')}</p>
                </div>
                <div style={{ textAlign: 'right', minWidth: '9rem' }}>
                  {b.goalsCompletedGain > 0 && <div className="tag brand">{t('com.bn.goals', { n: b.goalsCompletedGain })}</div>}
                  <div className="small">{t('com.bn.needs', { n: b.needsMetGain })} · {t('com.bn.units', { n: b.unitsGain })}</div>
                  <div className="small muted">{t('com.bn.helped', { n: b.requestsHelped.length })}</div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="split">
        <section className="panel" aria-labelledby="unmet-h">
          <h2 id="unmet-h">{t('com.unmetBy')}</h2>
          <Bars variant="unmet" rows={unmet.slice(0, 10).map((u) => ({ label: fnLabel(lang, u.fn), value: u.missing, title: `${u.requests}` }))} />
          <h3 style={{ marginTop: '1.25rem' }}>{t('com.recurring')}</h3>
          <p className="small muted">{t('com.recurring.help')}</p>
          <ul className="reasons" style={{ color: 'var(--ink)' }}>{unmet.filter((u) => u.requests >= 2).map((u) => <li key={u.fn}>{fnLabel(lang, u.fn)} — {u.requests}</li>)}</ul>
        </section>
        <section className="panel" aria-labelledby="idle-h">
          <h2 id="idle-h">{t('com.idle')}</h2>
          <Bars variant="alt" rows={idle.map((x) => ({ label: kindLabel(lang, x.kind), value: x.units }))} />
          <h3 style={{ marginTop: '1.25rem' }}>{t('com.transport')}</h3>
          <p>{t('com.trips', { n: m.volunteerTrips, km: m.volunteerKm })} · {t('com.capacity', { used: m.volunteerTrips, max: maxTrips })}</p>
        </section>
      </div>

      <section className="section panel" aria-labelledby="map-h">
        <h2 id="map-h">{t('com.map')}</h2>
        <ZoneMap supply={zoneSupply} demand={zoneDemand} />
      </section>

      <div className="split">
        <section className="panel" aria-labelledby="ev-h">
          <h2 id="ev-h">{t('com.events')}</h2>
          {state.events.length === 0 ? <p className="muted">{t('com.noEvents')}</p> : (
            <ul className="list">{state.events.slice(0, 8).map((e) => (
              <li key={e.id}><b>{e.label}</b><div className="meta"><span>↻ {e.summary.rerouted}</span><span>± {e.summary.changed}</span><span>+ {e.summary.added}</span><span>− {e.summary.removed}</span><span>⚠ {e.summary.atRisk + e.summary.broken}</span><span>{e.summary.unitsBefore} → {e.summary.unitsAfter}</span></div></li>
            ))}</ul>
          )}
        </section>
        <section className="panel" aria-labelledby="stale-h">
          <h2 id="stale-h">{t('com.stale')}</h2>
          <ul className="reasons" style={{ color: 'var(--ink)' }}>{stale.map((l) => <li key={l.id}>{l.title} — {participantName(c, l.ownerId)}</li>)}</ul>
          <h3>{t('com.dups')}</h3>
          {dups.length === 0 ? <p className="muted small">{t('c.none')}</p> : <ul className="reasons" style={{ color: 'var(--ink)' }}>{dups.map(([a, b]) => <li key={a.id + b.id}>{a.title} ≈ {b.title}</li>)}</ul>}
        </section>
      </div>
    </>
  );
}

function ZoneMap({ supply, demand }: { supply: Map<string, number>; demand: Map<string, number> }) {
  const { t } = useT();
  const { state } = useStore();
  const zones = state.community.zones;
  const maxX = Math.max(...zones.map((z) => z.x)), maxY = Math.max(...zones.map((z) => z.y));
  const sx = (x: number) => 50 + (x / maxX) * 640, sy = (y: number) => 30 + ((maxY - y) / maxY) * 300;
  const r = (v: number) => 4 + Math.sqrt(v) * 2.6;
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox="0 0 740 370" className="graph zone-map" role="img" aria-label={t('com.map')}>
        {zones.map((z) => (
          <g key={z.id} transform={`translate(${sx(z.x)},${sy(z.y)})`}>
            <circle r={r(supply.get(z.id) ?? 0)} cx={-10} fill="#1e5e47" fillOpacity={0.25} stroke="#1e5e47" />
            <circle r={r(demand.get(z.id) ?? 0)} cx={10} fill="#9e2f26" fillOpacity={0.25} stroke="#9e2f26" />
            <text y={r(Math.max(supply.get(z.id) ?? 0, demand.get(z.id) ?? 0)) + 16} textAnchor="middle" fontWeight={600}>{z.name}</text>
            <text y={r(Math.max(supply.get(z.id) ?? 0, demand.get(z.id) ?? 0)) + 30} textAnchor="middle" fill="var(--muted)">{supply.get(z.id) ?? 0} · {demand.get(z.id) ?? 0}</text>
          </g>
        ))}
      </svg>
      <figcaption className="legend"><span><i style={{ borderColor: '#1e5e47' }} />{t('com.map.supply')}</span><span><i style={{ borderColor: '#9e2f26' }} />{t('com.map.demand')}</span></figcaption>
      <table className="sr-only"><caption>{t('com.byZone')}</caption><tbody>{zones.map((z) => <tr key={z.id}><th>{z.name}</th><td>{supply.get(z.id) ?? 0}</td><td>{demand.get(z.id) ?? 0}</td></tr>)}</tbody></table>
    </figure>
  );
}
