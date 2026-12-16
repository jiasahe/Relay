import { useMemo, useState } from 'react';
import { plan, POLICIES } from '../../engine/allocate';
import { goalProgress, metrics, type Metrics } from '../../engine/analytics';
import { applyDisruption, replan, replanNaive } from '../../engine/replan';
import type { Method, Policy } from '../../engine/types';
import { toast } from '../common';
import { fnLabel, useT } from '../i18n';
import { FUNCTIONS } from '../../engine/catalog';
import { useStore } from '../store';

const METHODS: Method[] = ['relay', 'fcfs', 'nearest', 'manual'];
type Key = keyof Metrics;
// higher is better unless listed here
const LOWER_BETTER: Key[] = ['goalsWithNothing', 'volunteerTrips', 'volunteerKm', 'unresolvedDependencies', 'ms'];
// context metrics: shown, but neither "better" nor "worse" on their own (fewer trips can simply mean less help)
const NEUTRAL: Key[] = ['substitutes', 'volunteerTrips', 'volunteerKm', 'ms'];
const ROWS: Array<{ key: Key; fmt: (m: Metrics) => string }> = [
  { key: 'unitsMatched', fmt: (m) => `${m.unitsMatched} / ${m.unitsNeeded}` },
  { key: 'needsFullyMet', fmt: (m) => `${m.needsFullyMet} / ${m.needs}` },
  { key: 'recipientsHelped', fmt: (m) => `${m.recipientsHelped} / ${m.goals}` },
  { key: 'goalsComplete', fmt: (m) => String(m.goalsComplete) },
  { key: 'goalsWithNothing', fmt: (m) => String(m.goalsWithNothing) },
  { key: 'minCoverage', fmt: (m) => `${Math.round(m.minCoverage * 100)}%` },
  { key: 'jain', fmt: (m) => m.jain.toFixed(3) },
  { key: 'utilization', fmt: (m) => `${Math.round(m.utilization * 100)}%` },
  { key: 'substitutes', fmt: (m) => String(m.substitutes) },
  { key: 'volunteerTrips', fmt: (m) => String(m.volunteerTrips) },
  { key: 'volunteerKm', fmt: (m) => String(m.volunteerKm) },
  { key: 'unresolvedDependencies', fmt: (m) => String(m.unresolvedDependencies) },
  { key: 'ms', fmt: (m) => m.ms.toFixed(1) },
];

export function Simulator() {
  const { t, lang } = useT();
  const { state, dispatch } = useStore();
  const [focusFn, setFocusFn] = useState('computing');
  const c = state.community;
  const [policy, setPolicy] = useState<Policy>(state.settings.policy);
  const results = useMemo(() => METHODS.map((method) => {
    const r = plan(c, { method, policy });
    return { method, r, m: metrics(c, r), cov: goalProgress(c, r).map((g) => g.coverage).sort((a, b) => a - b) };
  }), [c, policy]);
  const [disrupt, setDisrupt] = useState<null | { n: number; stable: number; naive: number; stableUnits: number; naiveUnits: number; base: number }>(null);

  const setW = (patch: Partial<Policy>) => setPolicy((p) => ({ ...p, ...patch, id: 'custom' }));
  const urg = policy.urgencyWeight;

  const runDisruptions = () => {
    const base = results[0]!.r;
    const used = [...new Set(base.trips.map((x) => x.transportId))];
    let stable = 0, naive = 0, su = 0, nu = 0;
    for (const v of used) {
      const c2 = applyDisruption(c, { type: 'cancel-transport', transportId: v });
      const a = replan(c2, base, { policy });
      const b = replanNaive(c2, base, { policy });
      stable += a.diff.disruption; naive += b.diff.disruption; su += a.diff.unitsAfter; nu += b.diff.unitsAfter;
    }
    const n = Math.max(1, used.length);
    setDisrupt({ n: used.length, stable: stable / n, naive: naive / n, stableUnits: su / n, naiveUnits: nu / n, base: base.allocations.reduce((s, x) => s + x.quantity, 0) });
  };

  // Who got the scarce items? Per request, units of one resource function under each method.
  function ScarceTable() {
    const rows = c.goals.flatMap((g) => g.needs.filter((n) => n.fn === focusFn).map((n) => ({ g, n })));
    const fns = FUNCTIONS.filter((f) => c.goals.some((g) => g.needs.some((n) => n.fn === f.id)));
    const got = (method: number, needId: string) => results[method]!.r.allocations.filter((a) => a.needId === needId).reduce((s, a) => s + a.quantity, 0);
    return (
      <section className="section panel" aria-labelledby="sc-h">
        <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <h2 id="sc-h">{t('sim.scarce')}</h2>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="sc-fn">{t('sim.scarce.fn')}</label>
            <select id="sc-fn" value={focusFn} onChange={(e) => setFocusFn(e.target.value)}>{fns.map((f) => <option key={f.id} value={f.id}>{fnLabel(lang, f.id)}</option>)}</select>
          </div>
        </div>
        <div className="table-wrap" tabIndex={0} role="region" aria-label={t('sim.scarce')}>
          <table>
            <thead><tr><th scope="col">{t('sim.scarce.request')}</th><th className="num" scope="col">{t('sim.scarce.asked')}</th>{results.map((x) => <th key={x.method} className="num" scope="col">{t(`sim.method.${x.method}`)}</th>)}</tr></thead>
            <tbody>{rows.map(({ g, n }) => (
              <tr key={n.id}><th scope="row">{g.title}<div className="small muted">{n.label}</div></th><td className="num">{n.quantity}</td>{results.map((x, i) => <td key={x.method} className="num">{got(i, n.id)}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    );
  }

  const best = (key: Key) => {
    const vals = results.map((x) => x.m[key] as number);
    return LOWER_BETTER.includes(key) ? Math.min(...vals) : Math.max(...vals);
  };
  return (
    <>
      <div className="page-head"><div><h1>{t('sim.title')}</h1><p className="muted">{t('sim.lede')}</p></div></div>
      <div className="split wr">
        <section className="panel" aria-labelledby="pol-h">
          <h2 id="pol-h">{t('sim.policy')}</h2>
          <div className="btn-row" role="group" aria-label={t('sim.policy')}>
            {Object.values(POLICIES).map((p) => <button key={p.id} aria-pressed={policy.id === p.id} className={policy.id === p.id ? 'primary small-btn' : 'small-btn'} onClick={() => setPolicy(p)}>{t(`sim.pol.${p.id}`)}</button>)}
          </div>
          <div style={{ marginTop: '1rem' }}>
            <Slider id="w-urg" label={t('sim.w.urgency')} value={urg[3]} min={4} max={60} onChange={(v) => setW({ urgencyWeight: [0, urg[1], Math.round((urg[1] + v) / 2), v] })} />
            <Slider id="w-cov" label={t('sim.w.coverage')} value={policy.coverageBonus} min={0} max={60} onChange={(v) => setW({ coverageBonus: v })} />
            <Slider id="w-q" label={t('sim.w.quality')} value={policy.qualityWeight} min={0} max={30} onChange={(v) => setW({ qualityWeight: v })} />
            <Slider id="w-dist" label={t('sim.w.distance')} value={policy.distanceCost} min={0} max={3} step={0.05} onChange={(v) => setW({ distanceCost: v })} />
            <Slider id="w-vol" label={t('sim.w.volunteer')} value={policy.volunteerCost} min={0} max={20} onChange={(v) => setW({ volunteerCost: v })} />
          </div>
          <details><summary>JSON</summary><pre className="mono small" style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(policy, null, 1)}</pre></details>
          <button style={{ marginTop: '.5rem' }} onClick={() => { dispatch({ type: 'settings', patch: { policy } }); toast(t('sim.useInApp')); }}>{t('sim.useInApp')}</button>
          <p className="small muted" style={{ marginTop: '1rem' }}>{t('sim.manual.help')}</p>
        </section>
        <section aria-labelledby="cmp-h">
          <h2 id="cmp-h">{t('sim.metric')}</h2>
          <div className="table-wrap panel" style={{ padding: 0 }} tabIndex={0} role="region" aria-label={t('sim.metric')}>
            <table>
              <thead><tr><th>{t('sim.metric')}</th>{results.map((x) => <th key={x.method} className="num" scope="col">{t(`sim.method.${x.method}`)}</th>)}</tr></thead>
              <tbody>
                {ROWS.map(({ key, fmt }) => {
                  const b = best(key);
                  const relay = results[0]!.m[key] as number;
                  const worse = !NEUTRAL.includes(key) && relay !== b;
                  return (
                    <tr key={key}>
                      <th scope="row" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '.9rem', color: 'var(--ink)' }}>{t(`m.${key}`)}{worse && <span className="tag bad" style={{ marginLeft: '.4rem' }}>{t('sim.worse')}</span>}</th>
                      {results.map((x) => <td key={x.method} className="num" style={(x.m[key] as number) === b && !NEUTRAL.includes(key) ? { fontWeight: 700 } : undefined}>{fmt(x.m)}</td>)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <ScarceTable />
      <section className="section panel" aria-labelledby="cov-h">
        <h2 id="cov-h">{t('sim.coverage')}</h2>
        <CoverageChart series={results.map((x) => ({ name: t(`sim.method.${x.method}`), values: x.cov }))} />
      </section>

      <section className="section panel" aria-labelledby="dis-h">
        <h2 id="dis-h">{t('sim.disrupt')}</h2>
        <p className="muted">{t('sim.disrupt.help')}</p>
        <button onClick={runDisruptions}>{t('sim.disrupt.run', { n: new Set(results[0]!.r.trips.map((x) => x.transportId)).size })}</button>
        {disrupt && (
          <table style={{ marginTop: '1rem', maxWidth: '40rem' }}>
            <thead><tr><th /><th className="num">{t('sim.disrupt.changes')}</th><th className="num">{t('m.unitsMatched')}</th></tr></thead>
            <tbody>
              <tr><th scope="row">{t('sim.stable')}</th><td className="num">{disrupt.stable.toFixed(2)}</td><td className="num">{disrupt.stableUnits.toFixed(1)} / {disrupt.base}</td></tr>
              <tr><th scope="row">{t('sim.naive')}</th><td className="num">{disrupt.naive.toFixed(2)}</td><td className="num">{disrupt.naiveUnits.toFixed(1)} / {disrupt.base}</td></tr>
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

function Slider({ id, label, value, min, max, step = 1, onChange }: { id: string; label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}: <span className="mono">{value}</span></label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

const COLORS = ['#1e5e47', '#b4521a', '#3c4f9b', '#8b8577'];
function CoverageChart({ series }: { series: Array<{ name: string; values: number[] }> }) {
  const W = 820, H = 220, pad = 36;
  const n = Math.max(...series.map((s) => s.values.length));
  const x = (i: number) => pad + (i / Math.max(1, n - 1)) * (W - pad * 2);
  const y = (v: number) => H - pad - v * (H - pad * 2);
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="graph" role="img" aria-label={series.map((s) => `${s.name}: ${s.values.map((v) => Math.round(v * 100)).join(', ')}`).join('; ')}>
        {[0, 0.5, 1].map((v) => <g key={v}><line x1={pad} x2={W - pad} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={4} y={y(v) + 4} fontSize={11} fill="var(--muted)">{v * 100}%</text></g>)}
        {series.map((s, si) => <polyline key={s.name} fill="none" stroke={COLORS[si]} strokeWidth={si === 0 ? 3 : 2} strokeDasharray={si === 0 ? undefined : '5 4'} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />)}
      </svg>
      <figcaption className="legend">{series.map((s, si) => <span key={s.name}><i style={{ borderColor: COLORS[si], borderTopStyle: si === 0 ? 'solid' : 'dashed' }} />{s.name}</span>)}</figcaption>
    </figure>
  );
}
