import { useMemo, useState } from 'react';
import { plan as runPlan } from '../../engine/allocate';
import { extractRequest } from '../../engine/extract';
import { experiment } from '../../engine/pulse';
import { applyDisruption, replan, type PlanDiff } from '../../engine/replan';
import type { Allocation, Community, Goal, PlanResult } from '../../engine/types';
import { WINTER_TRIALS, winterScenario, type WinterTrialId } from '../../data/winter';
import { participantName, zoneName } from '../common';
import { fmtWindows, unmetLabel, useT } from '../i18n';
import { Icon } from '../icons';
import { MapPage } from './MapPage';

type Status = 'served' | 'partial' | 'unserved' | 'risk';
const sumFor = (r: PlanResult, needId: string) => r.allocations.filter((a) => a.needId === needId && !r.atRisk.includes(a.id)).reduce((s, a) => s + a.quantity, 0);

function households(c: Community, r: PlanResult) {
  return c.goals.map((g) => {
    const lines = g.needs.map((n) => ({ n, got: Math.min(n.quantity, sumFor(r, n.id)), unmet: r.unmet.filter((u) => u.needId === n.id), risk: r.allocations.some((a) => a.needId === n.id && r.atRisk.includes(a.id)) }));
    const need = lines.reduce((s, l) => s + l.n.quantity, 0), got = lines.reduce((s, l) => s + l.got, 0);
    const status: Status = lines.some((l) => l.risk) ? 'risk' : got >= need ? 'served' : got > 0 ? 'partial' : 'unserved';
    return { g, lines, need, got, status };
  });
}

export function Winter() {
  const { t, lang } = useT();
  const [applied, setApplied] = useState<WinterTrialId[]>([]);
  const [extra, setExtra] = useState<Goal[]>([]);
  const [locked, setLocked] = useState<PlanResult | null>(null);
  const [cancelled, setCancelled] = useState<string | null>(null);

  const base = useMemo(() => { const c = winterScenario(); return { ...c, participants: [...c.participants, ...extra.map((g) => ({ id: g.requesterId, name: t('win.you'), kind: 'family' as const, zone: g.zone, languages: ['en', 'es'], verified: false }))], goals: [...c.goals, ...extra] }; }, [extra]);
  const community = useMemo(() => applied.reduce((c, id) => WINTER_TRIALS[id].apply(c), base), [base, applied]);
  const current = useMemo(() => runPlan(community, {}), [community]);
  const recovery = useMemo((): { c: Community; after: PlanResult; diff: PlanDiff } | null => {
    if (!locked || !cancelled) return null;
    const c = applyDisruption(community, { type: 'cancel-transport', transportId: cancelled });
    return { c, ...replan(c, locked) };
  }, [locked, cancelled, community]);
  const view = recovery ? { c: recovery.c, r: recovery.after } : { c: community, r: locked ?? current };
  const hh = households(view.c, view.r);
  const exp = useMemo(() => experiment(community, {}), [community]);
  const pulse = useMemo(() => (Object.keys(WINTER_TRIALS) as WinterTrialId[]).filter((id) => !applied.includes(id)).map((id) => {
    const r = exp.test([WINTER_TRIALS[id]]);
    const served = (res: PlanResult, c: Community) => households(c, res).filter((h) => h.status === 'served').length;
    const reasons = (res: PlanResult) => { const m = new Map<string, number>(); for (const u of res.unmet) m.set(u.reason, (m.get(u.reason) ?? 0) + u.missing); return m; };
    const before = reasons(exp.base), after = reasons(r.result);
    const top = [...before.entries()].sort((a, b) => b[1] - a[1])[0];
    return { id, kind: WINTER_TRIALS[id].kind, gain: r.gain, servedBefore: served(exp.base, community), servedAfter: served(r.result, r.community), blockedBefore: r.blockedBefore, blockedAfter: r.blockedAfter, top, after };
  }).sort((a, b) => (a.kind === b.kind ? (b.servedAfter - b.servedBefore) - (a.servedAfter - a.servedBefore) || b.gain - a.gain : a.kind === 'help' ? -1 : 1)), [exp, applied, community]);

  const drivers = view.c.transport;
  const tripsBy = new Map<string, number>(); for (const tr of view.r.trips) tripsBy.set(tr.transportId, (tripsBy.get(tr.transportId) ?? 0) + 1);
  const seats = view.c.listings.filter((l) => l.kind === 'warming-seat' && l.status === 'active');
  const seatsUsed = view.r.allocations.filter((a) => seats.some((l) => l.id === a.listingId)).reduce((s, a) => s + a.quantity, 0);
  const supply = view.c.listings.filter((l) => l.kind !== 'warming-seat' && l.status === 'active').reduce((s, l) => s + l.quantity, 0);
  const closed = applied.includes('closure') ? ['harbor'] : [];
  const disruptions = (applied.includes('closure') ? 1 : 0) + view.c.transport.filter((x) => x.status === 'cancelled').length;
  const lockAll = () => { setLocked({ ...current, allocations: current.allocations.map((a): Allocation => ({ ...a, state: 'reserved' })) }); setCancelled(null); };
  const toggle = (id: WinterTrialId) => { setApplied((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); setLocked(null); setCancelled(null); };
  const name = (id: string) => participantName(view.c, id);

  return (
    <div className="win">
      <p className="win-sim" role="note"><Icon name="alert" size={16} /> {t('win.sim')}</p>
      <section className="win-hero">
        <div><p className="eyebrow">{t('win.eyebrow')}</p><h1>{t('win.title')}</h1><p className="lede">{t('win.lede')}</p></div>
        <ol className="win-steps">
          <li className={!applied.length ? 'now' : 'done'}>{t('win.step1')}</li>
          <li className={applied.length && !locked ? 'now' : locked ? 'done' : ''}>{t('win.step2')}</li>
          <li className={locked ? 'now' : ''}>{t('win.step3')}</li>
        </ol>
      </section>

      <div className="win-kpis" aria-label={t('win.kpis')}>
        <div><b>{view.c.goals.length}</b><span>{t('win.k.households')}</span></div>
        <div className={hh.some((h) => h.status !== 'served') ? 'bad' : ''}><b>{hh.filter((h) => h.status !== 'served').length}</b><span>{t('win.k.unfulfilled')}</span></div>
        <div><b>{supply}</b><span>{t('win.k.supply')}</span></div>
        <div><b>{seatsUsed}/{seats.reduce((s, l) => s + l.quantity, 0)}</b><span>{t('win.k.seats', { n: seats.length })}</span></div>
        <div><b>{drivers.filter((d) => d.status === 'active').length}</b><span>{t('win.k.drivers', { trips: view.r.trips.length, max: drivers.filter((d) => d.status === 'active').reduce((s, d) => s + d.maxTrips, 0) })}</span></div>
        <div><b>{view.r.allocations.length}</b><span>{t('win.k.deliveries')}</span></div>
        <div className={disruptions ? 'bad' : ''}><b>{disruptions}</b><span>{t('win.k.disruptions')}</span></div>
      </div>

      <section className="section panel" aria-labelledby="wp-h">
        <div className="section-head"><h2 id="wp-h">{t('win.pulse.title')}</h2><p className="muted">{t('win.pulse.lede')}</p></div>
        {applied.length > 0 && <p className="win-applied"><b>{t('win.applied')}</b> {applied.map((id) => <button key={id} className="chip-btn on" onClick={() => toggle(id)} aria-label={t('win.remove', { what: t(`win.t.${id}`) })}>{t(`win.t.${id}`)} ✕</button>)}</p>}
        <ul className="win-pulse">
          {pulse.map((p) => {
            const d = p.servedAfter - p.servedBefore;
            const why = p.gain > 0 ? t('win.why.gain', { n: p.gain, b: p.blockedBefore, a: p.blockedAfter })
              : p.gain < 0 ? t('win.why.loss', { n: -p.gain, b: p.blockedBefore, a: p.blockedAfter })
              : d !== 0 ? t('win.why.shift', { b: p.servedBefore, a: p.servedAfter })
              : p.top ? t('win.why.none', { n: p.top[1], reason: unmetLabel(lang, p.top[0] as never) }) : t('win.why.done');
            return (
              <li key={p.id} className={`win-trial ${p.kind} ${p.gain > 0 ? 'pos' : p.gain < 0 ? 'neg' : 'zero'}`}>
                <div className="wt-head"><Icon name={({ driver: 'truck', center: 'home', blankets: 'gift', closure: 'alert', vehicle: 'x' } as const)[p.id]} /><b>{t(`win.t.${p.id}`)}</b>{p.kind === 'stress' && <span className="tag warn">{t('win.stress')}</span>}</div>
                <div className="wt-nums">
                  <span><b className="num">{p.gain > 0 ? '+' : ''}{p.gain}</b> {t('win.units')}</span>
                  <span><b className="num">{p.servedBefore} → {p.servedAfter}</b> {t('win.served')}{d !== 0 && <em className={d > 0 ? 'up' : 'down'}> ({d > 0 ? '+' : ''}{d})</em>}</span>
                </div>
                <p className="small">{why}</p>
                <button className={p.kind === 'help' && p.gain > 0 ? 'primary small-btn' : 'small-btn'} onClick={() => toggle(p.id)}>{p.kind === 'help' ? t('win.apply') : t('win.simulate')}</button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="win-grid">
        <section className="panel" aria-labelledby="wh-h">
          <h2 id="wh-h" className="h3">{t('win.hh.title')}</h2>
          <ul className="win-hh">
            {hh.sort((a, b) => ['risk', 'unserved', 'partial', 'served'].indexOf(a.status) - ['risk', 'unserved', 'partial', 'served'].indexOf(b.status)).map((h) => (
              <li key={h.g.id} className={`st-${h.status}`}>
                <div className="win-hh-top"><span className={`win-st ${h.status}`}>{t(`win.st.${h.status}`)}</span><b>{name(h.g.requesterId)}</b><span className="small muted">{zoneName(view.c, h.g.zone)} · {h.g.title}</span><span className="num small">{h.got}/{h.need}</span></div>
                <ul className="win-lines">{h.lines.map((l) => {
                  const a = view.r.allocations.find((x) => x.needId === l.n.id);
                  const how = a ? `${t(`route.${a.route}`)}${a.transportId ? ` · ${name(view.c.transport.find((x) => x.id === a.transportId)?.ownerId ?? '')}` : ''}${a.window ? ` · ${fmtWindows(lang, [a.window])}` : ''}` : '';
                  return <li key={l.n.id}>{l.got >= l.n.quantity && !l.risk ? '✓' : l.risk ? '⚠' : '○'} {l.n.quantity}× {l.n.label}{a && <span className="muted"> — {l.risk ? t('win.lostDriver') : how}</span>}{l.unmet.length > 0 && <span className="win-why"> — {unmetLabel(lang, l.unmet[0]!.reason)}</span>}</li>;
                })}</ul>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel" aria-labelledby="wr-h">
          <h2 id="wr-h" className="h3">{t('win.rec.title')}</h2>
          <p className="small muted">{t('win.rec.lede')}</p>
          {!locked ? <button className="primary" onClick={lockAll}><Icon name="check" size={16} /> {t('win.rec.confirm', { n: current.allocations.length })}</button> : <>
            <p className="small"><Icon name="check" size={14} /> {t('win.rec.locked', { n: locked.allocations.length })}</p>
            <div className="btn-row">{community.transport.filter((d) => d.status === 'active' && locked.allocations.some((a) => a.transportId === d.id)).map((d) => (
              <button key={d.id} className={cancelled === d.id ? 'danger' : ''} aria-pressed={cancelled === d.id} onClick={() => setCancelled(cancelled === d.id ? null : d.id)}>{t('win.rec.cancel', { who: participantName(community, d.ownerId) })}</button>
            ))}</div>
            {recovery && <div className="win-rec-out" aria-live="polite">
              <div className="win-rec-nums">
                <div><b>{recovery.diff.kept.length}</b><span>{t('win.rec.kept')}</span></div>
                <div className="ok"><b>{recovery.diff.rerouted.length}</b><span>{t('win.rec.rerouted')}</span></div>
                <div className={recovery.diff.atRisk.length ? 'bad' : ''}><b>{recovery.diff.atRisk.length}</b><span>{t('win.rec.unresolved')}</span></div>
              </div>
              {recovery.diff.rerouted.slice(0, 4).map((x) => <p key={x.after.id} className="small">↻ {view.c.listings.find((l) => l.id === x.after.listingId)?.title} → {name(view.c.goals.find((g) => g.id === x.after.goalId)?.requesterId ?? '')}: {participantName(view.c, view.c.transport.find((d) => d.id === x.before.transportId)?.ownerId ?? '')} → {x.after.transportId ? participantName(view.c, view.c.transport.find((d) => d.id === x.after.transportId)?.ownerId ?? '') : t(`route.${x.after.route}`)}</p>)}
              {recovery.diff.atRisk.length > 0 ? <p className="callout warn small">{t('win.rec.honest', { list: [...new Set(recovery.diff.atRisk.map((a) => name(view.c.goals.find((g) => g.id === a.goalId)?.requesterId ?? '')))].join(', ') })}</p> : <p className="callout small">{t('win.rec.allok')}</p>}
            </div>}
            <button className="ghost small-btn" onClick={() => { setLocked(null); setCancelled(null); }}>{t('win.rec.reset')}</button>
          </>}
          <RequestForm onAdd={(g) => { setExtra((x) => [...x, g]); setLocked(null); setCancelled(null); }} n={extra.length} />
        </section>
      </div>

      <section className="section" aria-labelledby="wm-h">
        <h2 id="wm-h">{t('win.map.title')}</h2>
        <p className="muted small">{t('win.map.lede')}</p>
        <MapPage community={{ ...view.c, zones: base.zones }} result={view.r} closed={closed} embedded />
      </section>
    </div>
  );
}

function RequestForm({ onAdd, n }: { onAdd: (g: Goal) => void; n: number }) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [zone, setZone] = useState('east');
  const [msg, setMsg] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ex = extractRequest(text);
    if (!ex.needs.length) { setMsg(t('win.req.none')); return; }
    const id = `w-req-${n + 1}`;
    onAdd({ id, requesterId: `w-req-fam-${n + 1}`, title: ex.cleanText.slice(0, 60), text: ex.cleanText, zone, windows: [{ day: 5, start: 8, end: 20 }], canPickUp: ex.canPickUp ?? false, pickupRangeKm: ex.canPickUp ? 1 : 0, createdAt: Date.UTC(2026, 11, 20), synthetic: true,
      needs: ex.needs.map((d, i) => ({ id: `${id}-n${i}`, goalId: id, fn: d.fn, kind: d.kind, label: d.label, quantity: d.quantity, urgency: 3, requires: d.requires, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true })) });
    setMsg(t('win.req.added', { list: ex.needs.map((d) => `${d.quantity}× ${d.label}`).join(', ') }));
    setText('');
  };
  return (
    <form className="win-req" onSubmit={submit}>
      <h3 className="h3">{t('win.req.title')}</h3>
      <label htmlFor="win-req-text" className="small">{t('win.req.label')}</label>
      <textarea id="win-req-text" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('win.req.ph')} />
      <div className="row" style={{ gap: '.5rem', alignItems: 'end', flexWrap: 'wrap' }}>
        <div className="field" style={{ margin: 0 }}><label htmlFor="win-req-zone" className="small">{t('c.area')}</label>
          <select id="win-req-zone" value={zone} onChange={(e) => setZone(e.target.value)}>{winterScenario().zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
        <button className="primary small-btn" disabled={!text.trim()}>{t('win.req.add')}</button>
        <button type="button" className="ghost small-btn" onClick={() => setText(t('win.req.sample'))}>{t('edu.j.useSample')}</button>
      </div>
      <p className="small" aria-live="polite">{msg}</p>
    </form>
  );
}
