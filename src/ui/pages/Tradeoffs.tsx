import { useEffect, useMemo, useState } from 'react';
import {
  candidateList, choose, OBJECTIVES, paretoFront, runCandidate, tradeOffs, weightedScores,
  type Candidate, type ObjectiveId,
} from '../../engine/objectives';
import { toast } from '../common';
import { errorText } from '../errors';
import { useT } from '../i18n';
import { useStore } from '../store';

type Weights = Record<ObjectiveId, number>;
const W0: Weights = { complete: 1, recipients: 1, units: 1, urgent: 1, fairness: 1, transport: 1, stability: 1 };
const PRESETS: Array<{ id: string; w: Weights }> = [
  { id: 'equal', w: W0 },
  { id: 'urgent', w: { ...W0, urgent: 3, complete: 1, recipients: 1, fairness: 0, transport: 0, stability: 1 } },
  { id: 'people', w: { ...W0, recipients: 3, fairness: 2, complete: 0, urgent: 1, transport: 0 } },
  { id: 'complete', w: { ...W0, complete: 3, recipients: 0, fairness: 0, transport: 0 } },
  { id: 'driving', w: { ...W0, transport: 3, units: 1, complete: 0, recipients: 0, urgent: 0, fairness: 0 } },
];

export function fmtObjective(id: ObjectiveId, v: number): string {
  if (id === 'urgent' || id === 'fairness') return `${Math.round(v * 100)}%`;
  if (id === 'transport') return `${Math.round(v)} km`;
  return String(Math.round(v));
}

/** Collapse candidates whose measured outcome is identical — they are the same plan as far as people are concerned. */
function distinct(cs: Candidate[]): Array<Candidate & { same: string[] }> {
  const seen = new Map<string, Candidate & { same: string[] }>();
  for (const x of cs) {
    const sig = OBJECTIVES.map((o) => x.values[o.id].toFixed(4)).join('|');
    const hit = seen.get(sig);
    if (hit) hit.same.push(x.id); else seen.set(sig, { ...x, same: [] });
  }
  return [...seen.values()];
}

export function Tradeoffs() {
  const { t } = useT();
  const { state, plan: current, dispatch, mode } = useStore();
  const c = state.community;
  const [cands, setCands] = useState<Candidate[] | null>(null);
  const [progress, setProgress] = useState(0);
  const [w, setW] = useState<Weights>(W0);
  const [xAxis, setX] = useState<ObjectiveId>('recipients');
  const [yAxis, setY] = useState<ObjectiveId>('urgent');

  // compute candidates in small slices so the page stays responsive
  useEffect(() => {
    let stop = false;
    const list = candidateList();
    const out: Candidate[] = [];
    setCands(null); setProgress(0);
    const base = { locked: state.locked, previous: current.allocations.filter((a) => a.state === 'proposed') };
    const step = (i: number) => {
      if (stop) return;
      if (i >= list.length) { setCands(out); return; }
      out.push(runCandidate(c, list[i]!, current, base));
      setProgress((i + 1) / list.length);
      setTimeout(() => step(i + 1), 0);
    };
    const h = setTimeout(() => step(0), 30);
    return () => { stop = true; clearTimeout(h); };
  }, [c, state.locked]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = (x: Pick<Candidate, 'id' | 'source'>) =>
    x.source === 'sampled' ? t('obj.c.sampled', { n: x.id.replace('mix-', '') }) : t(`obj.c.${x.id}`);
  const activeObjs = OBJECTIVES.filter((o) => w[o.id] > 0).map((o) => o.id);
  const view = useMemo(() => {
    if (!cands) return null;
    const rows = distinct(cands);
    const front = new Set(paretoFront(rows, activeObjs).map((x) => x.id));
    const scores = weightedScores(rows, w);
    const chosen = choose(rows, w);
    const now = rows.find((x) => x.id === state.settings.policy.id) ?? rows.find((x) => x.same.includes(state.settings.policy.id)) ?? rows[0]!;
    return { rows, front, scores, chosen, now };
  }, [cands, w]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = async (x: Candidate) => {
    const r = await dispatch({ type: 'settings', patch: { policy: x.policy } });
    if (r.ok) toast(t('obj.applied', { name: name(x) })); else toast(errorText(t, r.error));
  };

  return (
    <>
      <div className="page-head"><div><h1>{t('obj.title')}</h1><p className="muted" style={{ maxWidth: '50rem' }}>{t('obj.lede')}</p></div></div>
      <p className="callout small" style={{ maxWidth: '52rem' }}>{t('obj.noOneRight')}</p>

      <section className="panel" aria-labelledby="obj-w">
        <h2 id="obj-w" className="h3">{t('obj.weights')}</h2>
        <div className="btn-row" role="group" aria-label={t('obj.presets')}>
          {PRESETS.map((p) => <button key={p.id} className="small-btn" aria-pressed={OBJECTIVES.every((o) => p.w[o.id] === w[o.id])} onClick={() => setW(p.w)}>{t(`obj.p.${p.id}`)}</button>)}
        </div>
        <div className="obj-weights">
          {OBJECTIVES.map((o) => (
            <div className="field" key={o.id}>
              <label htmlFor={`w-${o.id}`}>{t(`obj.o.${o.id}`)} <span className="muted small">— {t(`obj.o.${o.id}.d`)}</span></label>
              <div className="row" style={{ gap: '.5rem' }}>
                <input id={`w-${o.id}`} type="range" min={0} max={3} step={1} value={w[o.id]} onChange={(e) => setW((x) => ({ ...x, [o.id]: Number(e.target.value) }))} aria-valuetext={t(`obj.level.${w[o.id]}`)} />
                <span className="small" style={{ minWidth: '5.5rem' }}>{t(`obj.level.${w[o.id]}`)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {!view ? (
        <div className="panel" role="status" style={{ marginTop: '1rem' }}>{t('obj.computing', { pct: Math.round(progress * 100) })}<progress max={1} value={progress} style={{ width: '100%' }} /></div>
      ) : (
        <>
          <section className="panel" aria-labelledby="obj-pick" style={{ marginTop: '1rem' }}>
            <h2 id="obj-pick" className="h3">{t('obj.pick')}</h2>
            {!view.chosen ? <p>{t('obj.pickNone')}</p> : <>
              <p><b>{name(view.chosen)}</b> {view.front.has(view.chosen.id) && <span className="tag brand">{t('obj.pareto')}</span>} {view.chosen.source === 'baseline' && <span className="tag">{t('obj.baseline')}</span>}</p>
              {view.chosen.id === view.now.id ? <p className="small">{t('obj.sameAsNow')}</p> : <>
                <p className="small muted">{t('obj.vsNow', { name: name(view.now) })}</p>
                <ul className="tradeoffs">
                  {tradeOffs(view.now, view.chosen).filter((d) => d.better !== null).map((d) => (
                    <li key={d.id} className={d.better ? 'gain' : 'loss'}>
                      <span aria-hidden="true">{d.better ? '▲' : '▼'}</span> {t(`obj.o.${d.id}`)}: {fmtObjective(d.id, d.from)} → <b>{fmtObjective(d.id, d.to)}</b>
                      <span className="sr-only">{d.better ? t('obj.better') : t('obj.worse')}</span>
                    </li>
                  ))}
                </ul>
                {tradeOffs(view.now, view.chosen).every((d) => d.better !== false) && <p className="small">{t('obj.dominatesNow')}</p>}
              </>}
              {view.chosen.source === 'baseline'
                ? <p className="small muted">{t('obj.baselineNote')}</p>
                : view.chosen.id !== view.now.id && <button className="primary" onClick={() => void apply(view.chosen!)}>{t('obj.use')}</button>}
              {mode === 'live' && <p className="small muted">{t('obj.liveNote')}</p>}
            </>}
          </section>

          <div className="split" style={{ marginTop: '1rem' }}>
            <section className="panel" aria-labelledby="obj-chart">
              <h2 id="obj-chart" className="h3">{t('obj.chart')}</h2>
              <div className="row wrap" style={{ gap: '.75rem' }}>
                <div className="field"><label htmlFor="ax-x">{t('obj.x')}</label><select id="ax-x" value={xAxis} onChange={(e) => setX(e.target.value as ObjectiveId)}>{OBJECTIVES.map((o) => <option key={o.id} value={o.id}>{t(`obj.o.${o.id}`)}</option>)}</select></div>
                <div className="field"><label htmlFor="ax-y">{t('obj.y')}</label><select id="ax-y" value={yAxis} onChange={(e) => setY(e.target.value as ObjectiveId)}>{OBJECTIVES.map((o) => <option key={o.id} value={o.id}>{t(`obj.o.${o.id}`)}</option>)}</select></div>
              </div>
              <Scatter rows={view.rows} x={xAxis} y={yAxis} name={name} chosen={view.chosen?.id} now={view.now.id} />
              <p className="small muted">{t('obj.chart.help')}</p>
            </section>
            <section className="panel" aria-labelledby="obj-best">
              <h2 id="obj-best" className="h3">{t('obj.bestEach')}</h2>
              <p className="small muted">{t('obj.bestEach.help', { name: name(view.now) })}</p>
              <ul className="list">
                {OBJECTIVES.map((o) => {
                  const best = [...view.rows].sort((a, b) => (o.higherBetter ? b.values[o.id] - a.values[o.id] : a.values[o.id] - b.values[o.id]) || b.values.units - a.values.units)[0]!;
                  const costs = tradeOffs(view.now, best).filter((d) => d.better === false);
                  return (
                    <li key={o.id}><b>{t(`obj.o.${o.id}`)}</b>: {name(best)} ({fmtObjective(o.id, best.values[o.id])})
                      <div className="small">{best.id === view.now.id || !costs.length ? t('obj.noCost') : t('obj.costs', { list: costs.map((d) => `${t(`obj.o.${d.id}`)} ${fmtObjective(d.id, d.from)} → ${fmtObjective(d.id, d.to)}`).join('; ') })}</div></li>
                  );
                })}
              </ul>
            </section>
          </div>

          <section className="panel" aria-labelledby="obj-table" style={{ marginTop: '1rem' }}>
            <h2 id="obj-table" className="h3">{t('obj.table', { n: view.rows.length, total: cands!.length })}</h2>
            <div className="table-wrap" tabIndex={0} role="region" aria-label={t('obj.table', { n: view.rows.length, total: cands!.length })}>
              <table>
                <thead><tr><th>{t('obj.col.plan')}</th>{OBJECTIVES.map((o) => <th key={o.id} className="num">{t(`obj.o.${o.id}`)}</th>)}<th className="num">{t('obj.col.score')}</th><th>{t('obj.col.front')}</th></tr></thead>
                <tbody>
                  {[...view.rows].sort((a, b) => view.scores.get(b.id)! - view.scores.get(a.id)!).map((x) => (
                    <tr key={x.id} className={x.id === view.chosen?.id ? 'row-chosen' : undefined}>
                      <td>{name(x)}{x.same.length > 0 && <span className="small muted"> {t('obj.same', { n: x.same.length })}</span>}{x.id === view.now.id && <span className="tag" style={{ marginLeft: '.3rem' }}>{t('obj.now')}</span>}</td>
                      {OBJECTIVES.map((o) => <td key={o.id} className="num">{fmtObjective(o.id, x.values[o.id])}</td>)}
                      <td className="num">{view.scores.get(x.id)!.toFixed(2)}</td>
                      <td>{view.front.has(x.id) ? '✓' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted">{t('obj.method')}</p>
          </section>
        </>
      )}
    </>
  );
}

function Scatter({ rows, x, y, name, chosen, now }: { rows: Candidate[]; x: ObjectiveId; y: ObjectiveId; name: (c: Candidate) => string; chosen?: string; now: string }) {
  const { t } = useT();
  const W = 420, H = 300, P = 44;
  const xs = rows.map((r) => r.values[x]), ys = rows.map((r) => r.values[y]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const sx = (v: number) => P + (x1 - x0 < 1e-9 ? 0.5 : (v - x0) / (x1 - x0)) * (W - 2 * P);
  const sy = (v: number) => H - P - (y1 - y0 < 1e-9 ? 0.5 : (v - y0) / (y1 - y0)) * (H - 2 * P);
  const front = paretoFront(rows, x === y ? [x] : [x, y]);
  const hx = OBJECTIVES.find((o) => o.id === x)!.higherBetter, hy = OBJECTIVES.find((o) => o.id === y)!.higherBetter;
  const line = [...front].sort((a, b) => a.values[x] - b.values[x]).map((r) => `${sx(r.values[x])},${sy(r.values[y])}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="scatter" role="img" aria-label={t('obj.chart.aria', { x: t(`obj.o.${x}`), y: t(`obj.o.${y}`), n: front.length })}>
      <line x1={P} y1={H - P} x2={W - P} y2={H - P} className="axis" /><line x1={P} y1={P} x2={P} y2={H - P} className="axis" />
      <text x={W / 2} y={H - 10} textAnchor="middle" className="axis-label">{t(`obj.o.${x}`)} {hx ? '→' : '←'} {t('obj.better')}</text>
      <text x={14} y={H / 2} textAnchor="middle" className="axis-label" transform={`rotate(-90 14 ${H / 2})`}>{t(`obj.o.${y}`)} {hy ? '→' : '←'} {t('obj.better')}</text>
      <text x={P} y={H - P + 16} className="tick">{fmtObjective(x, x0)}</text><text x={W - P} y={H - P + 16} textAnchor="end" className="tick">{fmtObjective(x, x1)}</text>
      <text x={P - 4} y={H - P} textAnchor="end" className="tick">{fmtObjective(y, y0)}</text><text x={P - 4} y={P + 4} textAnchor="end" className="tick">{fmtObjective(y, y1)}</text>
      {front.length > 1 && <polyline points={line} className="front-line" />}
      {rows.map((r) => {
        const onFront = front.includes(r);
        return (
          <g key={r.id}>
            <circle cx={sx(r.values[x])} cy={sy(r.values[y])} r={r.id === chosen ? 8 : 5.5} className={`pt${onFront ? ' front' : ''}${r.id === chosen ? ' chosen' : ''}${r.source === 'baseline' ? ' base' : ''}`}><title>{name(r)}: {fmtObjective(x, r.values[x])}, {fmtObjective(y, r.values[y])}</title></circle>
            {(r.id === chosen || r.id === now || r.source === 'baseline') && <text x={sx(r.values[x]) + (sx(r.values[x]) > W / 2 ? -9 : 9)} y={sy(r.values[y]) - 9} textAnchor={sx(r.values[x]) > W / 2 ? 'end' : 'start'} className="pt-label">{r.id === now ? `${name(r)} (${t('obj.now')})` : name(r)}</text>}
          </g>
        );
      })}
    </svg>
  );
}
