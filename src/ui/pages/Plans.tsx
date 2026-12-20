import { useMemo, useState } from 'react';
import { goalProgress } from '../../engine/analytics';
import { checkMatch } from '../../engine/compat';
import { LOCKED_STATES, type Allocation, type AllocationState, type Goal, type Need } from '../../engine/types';
import { ChainGraph, GraphLegend } from '../ChainGraph';
import { displayName, participant, participantName, remaining, toast, useQuery, zoneName } from '../common';
import { Icon } from '../icons';
import { servableGoalIds } from '../../engine/allocate';
import { graphFor } from '../graphData';
import { fmtWindow, fnLabel, kindLabel, pkLabel, reasonText, reqLabel, unmetLabel, useT } from '../i18n';
import { COORDINATOR, stepAllowed, useStore } from '../store';
import { errorText } from '../errors';
import { HandoffCode, ScanCode } from '../Handoff';
import { partiesOf } from '../../shared/state';
import { api } from '../live';

const CONFIRMED_UP: AllocationState[] = ['confirmed', 'collected', 'delivered', 'completed'];

export function Plans() {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const mine = me === COORDINATOR ? c.goals : c.goals.filter((g) => g.requesterId === me);
  const gp = useMemo(() => new Map(goalProgress(c, plan).map((g) => [g.goalId, g])), [c, plan]);
  const servable = useMemo(() => servableGoalIds(c), [c]);
  const [filter, setFilter] = useState<'all' | 'blocked' | 'progress' | 'done'>('all');
  const rows = mine.map((g) => {
    const p = gp.get(g.id)!;
    const allocs = plan.allocations.filter((a) => a.goalId === g.id);
    const confirmed = allocs.filter((a) => CONFIRMED_UP.includes(a.state)).reduce((s, a) => s + a.quantity, 0);
    const reserved = allocs.filter((a) => a.state === 'reserved').reduce((s, a) => s + a.quantity, 0);
    const proposed = allocs.filter((a) => a.state === 'proposed').reduce((s, a) => s + a.quantity, 0);
    const unmet = plan.unmet.filter((u) => u.goalId === g.id);
    const status = p.needsMet === p.needs ? 'done' : p.unitsMatched === 0 ? 'blocked' : 'progress';
    return { g, p, allocs, confirmed, reserved, proposed, unmet, status, missing: p.unitsNeeded - p.unitsMatched };
  });
  const tot = rows.reduce((s, r) => ({ need: s.need + r.p.unitsNeeded, matched: s.matched + r.p.unitsMatched, confirmed: s.confirmed + r.confirmed, zero: s.zero + (r.status === 'blocked' ? 1 : 0) }), { need: 0, matched: 0, confirmed: 0, zero: 0 });
  const order = { blocked: 0, progress: 1, done: 2 } as const;
  const shown = rows.filter((r) => filter === 'all' || r.status === filter).sort((a, b) => order[a.status as keyof typeof order] - order[b.status as keyof typeof order] || a.p.coverage - b.p.coverage);
  return (
    <>
      <div className="page-head">
        <div><h1>{me === COORDINATOR ? t('plans.allTitle') : t('plans.title')}</h1><p className="muted" style={{ margin: 0, maxWidth: '46rem' }}>{t('plans.lede')}</p></div>
        <a className="btn primary" href="#/request">+ {t('plans.new')}</a>
      </div>
      {mine.length === 0 ? <div className="empty-state"><Icon name="hand" size={40} /><h2>{t('plans.none')}</h2><a className="btn primary" href="#/request">{t('plans.new')}</a></div> : <>
        <div className="plans-summary">
          <div><b>{mine.length}</b><span>{t('plans.s.requests')}</span></div>
          <div><b>{tot.matched}<small>/{tot.need}</small></b><span>{t('plans.s.matched')}</span></div>
          <div><b>{tot.confirmed}</b><span>{t('plans.s.confirmed')}</span></div>
          <div><b>{tot.zero}</b><span>{t('plans.s.zero')}</span></div>
        </div>
        <details className="explain small">
          <summary>{t('plans.explain.q')}</summary>
          <p>{t('plans.explain.a')}</p>
        </details>
        <div className="seg plans-filter" role="group" aria-label={t('plans.filter')} style={{ margin: '1rem 0' }}>
          {(['all', 'blocked', 'progress', 'done'] as const).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{t(`plans.f.${f}`)} <span className="muted">{f === 'all' ? rows.length : rows.filter((r) => r.status === f).length}</span></button>)}
        </div>
        <ul className="plan-cards">
          {shown.map(({ g, p, allocs, confirmed, reserved, proposed, unmet, status, missing }) => {
            const owner = participant(c, g.requesterId);
            const givers = new Set(allocs.map((a) => c.listings.find((l) => l.id === a.listingId)?.ownerId)).size;
            const drivers = new Set(allocs.map((a) => a.transportId).filter(Boolean)).size;
            const firstUnmet = unmet[0];
            const completed = allocs.filter(a=>a.state==='completed').reduce((sum,a)=>sum+a.quantity,0);
            const next = allocs.some(a=>a.state==='proposed' && a.substitute && !a.approved) ? (lang==='es'?'Revisar alternativas.':'Review proposed substitutes.')
              : proposed > 0 && (g.requesterId === me || me === COORDINATOR) ? t('plans.next.reserve', { n: proposed })
              : reserved > 0 ? t('plans.next.wait', { n: reserved })
              : status === 'done' && proposed > 0 ? t('plans.next.none')
              : status === 'done' && completed < p.unitsMatched ? t('plans.next.handoff')
              : status === 'done' ? t('state.completed')
              : firstUnmet ? t('plans.next.unmet', { why: unmetLabel(lang, firstUnmet.reason) })
              : t('plans.next.none');
            return (
              <li key={g.id} className={`plan-card st-${status}`}>
                <div className="plan-card-top">
                  <div className="grow">
                    <span className={`plan-status ${status}`}>{t(`plans.st.${status}`)}</span>
                    <h2 className="plan-card-title"><a href={`#/plans/${g.id}`}>{g.title}</a></h2>
                    <div className="meta"><span>{owner ? displayName(owner.name) : ''} · {owner ? pkLabel(lang, owner.kind) : ''}</span><span><Icon name="pin" size={14} /> {zoneName(c, g.zone)}</span></div>
                  </div>
                  <div className="plan-card-count" aria-hidden="true"><b>{p.unitsMatched}</b>/{p.unitsNeeded}</div>
                </div>
                <div className="meta">{Array.from(new Set(allocs.map(a=>a.state))).map(step=><span key={step} className={`state ${step}`}>{t(`state.${step}`)} · {allocs.filter(a=>a.state===step).reduce((sum,a)=>sum+a.quantity,0)}</span>)}</div>
                <div className="tri-bar"  role="img" aria-label={t('plans.triAria', { c: confirmed, m: p.unitsMatched - confirmed, x: missing })}>
                  <span className="b-conf" style={{ width: `${(confirmed / p.unitsNeeded) * 100}%` }} />
                  <span className="b-prop" style={{ width: `${((p.unitsMatched - confirmed) / p.unitsNeeded) * 100}%` }} />
                </div>
                <div className="tri-legend small">
                  <span><i className="sw promised" />{t('plans.l.confirmed', { n: confirmed })}</span>
                  <span><i className="sw proposed" />{t('plans.l.matched', { n: p.unitsMatched - confirmed })}</span>
                  <span><i className="sw free" />{t('plans.l.missing', { n: missing })}</span>
                </div>
                <ul className="need-chips" aria-label={t('plans.needs')}>
                  {g.needs.map((n) => {
                    const got = allocs.filter((a) => a.needId === n.id).reduce((s, a) => s + a.quantity, 0);
                    const cls = got >= n.quantity ? 'ok' : got > 0 ? 'part' : 'none';
                    return <li key={n.id} className={`need-chip ${cls}`}>{cls === 'ok' ? '✓' : cls === 'part' ? '◐' : '○'} {n.label || fnLabel(lang, n.fn)} <span className="muted">{Math.min(got, n.quantity)}/{n.quantity}</span></li>;
                  })}
                </ul>
                <div className="plan-card-foot">
                  <p className="next-action"><Icon name={status === 'blocked' ? 'alert' : status === 'done' ? 'check' : 'arrow'} size={16} /> <span><b>{t('plans.next')}</b> {next}</span></p>
                  <span className="small muted net-sum"><Icon name="users" size={14} /> {t('plans.net', { g: givers, d: drivers })}</span>
                  {status === 'blocked' && !servable.has(g.id) && <span className="small muted">{t('plans.noSupply')}</span>}
                  <a className="btn small-btn" href={`#/plans/${g.id}`}>{t('plans.open')}</a>
                </div>
              </li>
            );
          })}
        </ul>
      </>}
    </>
  );
}

const NEXT: Partial<Record<AllocationState, AllocationState>> = { reserved: 'confirmed', collected: 'delivered', delivered: 'completed' };

export function PlanPage({ goalId }: { goalId: string }) {
  const { t, lang } = useT();
  const { state, plan, dispatch, disrupt, codeFor, mode } = useStore();
  const c = state.community;
  const shareView = useQuery().get('share') === '1';
  const goal = c.goals.find((g) => g.id === goalId);
  const allocs = useMemo(() => plan.allocations.filter((a) => a.goalId === goalId), [plan, goalId]);
  const graph = useMemo(() => graphFor(c, plan, allocs, lang), [c, plan, allocs, lang]);
  if (!goal) return <div className="empty"><p>{t('plan.notFound')}</p><a href="#/plans">{t('nav.plans')}</a></div>;
  const me = state.settings.actingAs;
  const requester = participant(c, goal.requesterId);
  const isProvider = allocs.some((a) => a.state !== 'proposed' && (c.listings.find((l) => l.id === a.listingId)?.ownerId === me || c.transport.find((v) => v.id === a.transportId)?.ownerId === me));
  const canSeePrivate = !shareView && (me === goal.requesterId || me === COORDINATOR || isProvider);
  const met = (n: Need) => allocs.filter((a) => a.needId === n.id).reduce((s, a) => s + a.quantity, 0);
  const fully = goal.needs.filter((n) => met(n) >= n.quantity).length;
  const lockedCount = allocs.filter((a) => LOCKED_STATES.includes(a.state)).length;
  const essentialsMissing = goal.needs.filter((n) => n.essential && met(n) < n.quantity).length;

  const coordinator = me === COORDINATOR;
  const may = (a: Allocation, to: AllocationState) => stepAllowed(c, a, to, me, coordinator);
  const advance = async (a: Allocation, to: AllocationState, code?: string) => {
    const r = await dispatch({ type: 'advance', alloc: a, to, by: me, code });
    if (!r.ok && r.error !== 'wrong-code') toast(errorText(t, r.error));
    return r;
  };
  const reserveAll = async () => {
    for (const a of allocs) if (a.state === 'proposed' && a.approved && !plan.atRisk.includes(a.id) && may(a, 'reserved')) { const r = await advance(a, 'reserved'); if (!r.ok) break; }
  };
  const proposedReady = allocs.filter((a) => a.state === 'proposed' && a.approved && may(a, 'reserved')).length;

  const steps = nextSteps();
  return (
    <>
      <p><a href="#/plans">← {t('nav.plans')}</a></p>
      <div className="page-head">
        <div>
          <h1>{goal.title}</h1>
          <div className="meta">
            {!shareView && <span>{requester?.name}</span>}<span>{requester ? pkLabel(lang, requester.kind) : ''}</span><span>{zoneName(c, goal.zone)}</span>
            {goal.synthetic && <span className="tag">{t('c.synthetic')}</span>}
          </div>
          <p style={{ marginTop: '.5rem' }}>{t('plan.summary', { met: fully, total: goal.needs.length, proposed: allocs.filter((a) => a.state === 'proposed').length, locked: lockedCount })}</p>
          <p className={essentialsMissing ? 'callout warn' : 'callout'} style={{ display: 'inline-block' }}>{essentialsMissing ? t('plan.incomplete', { n: essentialsMissing }) : t('plan.complete')}</p>
        </div>
        <div className="btn-row">
          {!shareView && fully<goal.needs.length && <a className="btn" href={`#/pulse?goal=${encodeURIComponent(goal.id)}`}>{lang==='es'?'Buscar soluciones':'Find ways to fill gaps'} →</a>}
          {!shareView && <button className="primary" disabled={!proposedReady} onClick={reserveAll}>{t('plan.reserveAll')} ({proposedReady})</button>}
          {(me === goal.requesterId || mode === 'demo') && <ShareButton goalId={goal.id} />}
        </div>
      </div>
      <ChangePanel />
      {canSeePrivate && goal.text && <details className="panel" style={{ marginBottom: '1rem' }}><summary>{t('plan.privateText')}</summary><p style={{ marginTop: '.5rem' }} lang={/[ñáéíóú¿]/i.test(goal.text) ? 'es' : undefined}>{goal.text}</p></details>}

      <div className="split">
        <section aria-labelledby="needs-h">
          <h2 id="needs-h">{t('plan.needs')}</h2>
          <ol className="list panel" style={{ paddingLeft: 0 }}>
            {goal.needs.map((n) => <NeedBlock key={n.id} need={n} goal={goal} />)}
          </ol>
        </section>
        <section aria-labelledby="chain-h">
          <h2 id="chain-h">{t('plan.chain')}</h2>
          <ChainGraph nodes={graph.nodes} edges={graph.edges} titles={[t('net.donors'), t('net.drivers'), t('net.recipients')]} />
          <GraphLegend />
          <h2 style={{ marginTop: '1.5rem' }}>{t('plan.next')}</h2>
          <ol className="panel" style={{ paddingLeft: '2rem' }}>{steps.map((s, i) => <li key={i} style={{ margin: '.3rem 0' }}>{s}</li>)}</ol>
        </section>
      </div>
    </>
  );

  function ChangePanel() {
    const touches = (id: string) => goal!.needs.some((n) => id.endsWith(`>${n.id}`));
    const ev = state.events.find((e) => [...e.details.rerouted.map((x) => x.id), ...e.details.added, ...e.details.removed, ...e.details.changed.map((x) => x.id), ...e.details.atRisk, ...e.details.broken].some(touches));
    if (!ev) return null;
    const item = (id: string) => { const [lid, nid] = id.split('>'); const l = c.listings.find((x) => x.id === lid); const n = goal!.needs.find((x) => x.id === nid); return `${n?.label ?? ''} (${l?.title ?? lid})`; };
    const mine = touches;
    const vname = (id?: string) => c.transport.find((v) => v.id === id)?.name ?? '—';
    const lines = [
      ...ev.details.rerouted.filter((x) => mine(x.id)).map((x) => t('plan.changed.rerouted', { item: item(x.id), from: vname(x.from), to: vname(x.to) })),
      ...ev.details.changed.filter((x) => mine(x.id)).map((x) => t('plan.changed.qty', { item: item(x.id), from: x.from, to: x.to })),
      ...ev.details.added.filter(mine).map((x) => t('plan.changed.added', { item: item(x) })),
      ...ev.details.removed.filter(mine).map((x) => t('plan.changed.removed', { item: item(x) })),
      ...ev.details.atRisk.filter(mine).map((x) => t('plan.changed.atRisk', { item: item(x) })),
      ...ev.details.broken.filter(mine).map((x) => t('plan.changed.broken', { item: item(x) })),
    ];
    return (
      <section className="callout" aria-labelledby="chg-h" style={{ marginBottom: '1rem' }}>
        <h2 id="chg-h" style={{ fontSize: '1.1rem' }}>↻ {t('plan.changed')}</h2>
        <p className="small">{t('plan.changed.why', { label: ev.label })}</p>
        {lines.length ? <ul style={{ margin: '0 0 .4rem', paddingLeft: '1.1rem' }}>{lines.map((l, i) => <li key={i}>{l}</li>)}</ul> : <p className="small">{t('plan.changed.none')}</p>}
        <p className="small muted" style={{ margin: 0 }}>{t('plan.changed.units', { a: ev.summary.unitsBefore, b: ev.summary.unitsAfter })}</p>
      </section>
    );
  }

  function nextSteps(): string[] {
    const out: string[] = [];
    for (const n of goal!.needs) {
      for (const a of allocs.filter((x) => x.needId === n.id)) {
        const l = c.listings.find((x) => x.id === a.listingId);
        const donor = l ? participantName(c, l.ownerId) : '';
        const route = a.route === 'volunteer' ? `${c.transport.find((v) => v.id === a.transportId)?.name ?? ''} ${a.window ? fmtWindow(lang, a.window) : ''}` : t(`route.${a.route}`);
        if (a.state === 'proposed' && a.substitute && !a.approved) out.push(t('plan.step.approve', { label: n.label }));
        else if (a.state === 'proposed') out.push(t('plan.step.reserve', { label: n.label, name: donor }));
        else if (a.state === 'reserved') out.push(t('plan.step.confirm', { label: n.label, name: donor }));
        else if (a.state === 'confirmed') out.push(t('plan.step.collect', { label: n.label, route }));
        else if (a.state === 'collected') out.push(t('plan.step.deliver', { label: n.label, code: me === goal!.requesterId ? (codeFor(a.id) ?? '••••••') : '••••••' }));
      }
      const u = plan.unmet.find((x) => x.needId === n.id);
      if (u) out.push(t('plan.step.unmet', { label: n.label, reason: unmetLabel(lang, u.reason) }));
    }
    return out.length ? out : [t('plan.complete')];
  }

  function NeedBlock({ need, goal }: { need: Need; goal: Goal }) {
    const mine = allocs.filter((a) => a.needId === need.id);
    const got = met(need);
    const unmet = plan.unmet.find((u) => u.needId === need.id);
    const dep = need.dependsOn.map((d) => goal.needs.find((x) => x.id === d)?.label).filter(Boolean);
    const left = remaining(c, plan);
    const alternatives = c.listings.filter((l) => l.ownerId !== goal.requesterId && !mine.some((a) => a.listingId === l.id))
      .map((l) => ({ l, m: checkMatch(c, need, goal, l) })).filter((x) => x.m.eligible).sort((a, b) => b.m.score - a.m.score).slice(0, 4);
    return (
      <li>
        <div className="row" style={{ alignItems: 'baseline' }}>
          <div className="grow">
            <h3 style={{ margin: 0 }}>{need.label} <span className="muted" style={{ fontFamily: 'var(--sans)', fontWeight: 400, fontSize: '.92rem' }}>{t('c.of', { a: got, b: need.quantity })}</span></h3>
            <div className="meta">
              <span>{fnLabel(lang, need.fn)}</span>{need.kind && <span>{kindLabel(lang, need.kind)}</span>}
              {Object.entries(need.requires).map(([k, v]) => <span key={k}>{typeof v === 'boolean' ? reqLabel(lang, k) : `${reqLabel(lang, k)}: ${v}`}</span>)}
              <span>{t(`urg.${need.urgency}`)}</span>{need.essential && <span>{t('c.essential')}</span>}
            </div>
            {dep.length > 0 && <p className="small muted" style={{ margin: '.2rem 0 0' }}>{t('plan.dependsOn', { label: dep.join(', ') })}</p>}
          </div>
          {got >= need.quantity ? <span className="tag brand">✓</span> : <span className="state unmet">{t('un.missing', { n: need.quantity - got })}</span>}
        </div>
        <ul className="list" style={{ marginTop: '.4rem' }}>
          {mine.map((a) => <AllocRow key={a.id} a={a} need={need} />)}
        </ul>
        {unmet && (
          <div className="callout bad small" style={{ marginTop: '.5rem' }}>
            <b>{unmetLabel(lang, unmet.reason)}</b> — {t('un.missing', { n: unmet.missing })}.{' '}
            <a href="#/community">{t('plan.whatHelps')} →</a>
          </div>
        )}
        <details style={{ marginTop: '.4rem' }}>
          <summary>{t('plan.alternatives')} ({alternatives.length})</summary>
          {alternatives.length === 0 ? <p className="muted small">{t('plan.noAlternatives')}</p> : (
            <ul className="reasons" style={{ color: 'var(--ink)' }}>
              {alternatives.map(({ l, m }) => <li key={l.id}>{l.title} — {participantName(c, l.ownerId)} · {t('c.left', { n: left.get(l.id) ?? 0 })} · {reasonText(lang, m.reasons[0]!)}{m.substitute ? ` · ${t('r.substitute', { kind: kindLabel(lang, l.kind) })}` : ''}</li>)}
            </ul>
          )}
        </details>
      </li>
    );
  }

  function AllocRow({ a, need }: { a: Allocation; need: Need }) {
    const l = c.listings.find((x) => x.id === a.listingId)!;
    const [code, setCode] = useState('');
    const [codeErr, setCodeErr] = useState(false);
    const g = goal!;
    const check = checkMatch(c, need, g, l);
    const v = c.transport.find((x) => x.id === a.transportId);
    const atRisk = plan.atRisk.includes(a.id);
    const history = state.history[a.id] ?? [];
    const isService = a.route === 'none';
    return (
      <li className="alloc" data-alloc={a.id}>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <div className="grow">
            <div><b>{a.quantity}× {l.title}</b> {a.substitute && <span className="tag warn">{t('r.substitute', { kind: kindLabel(lang, l.kind) })}</span>}</div>
            <div className="meta">
              <span>{t('plan.from', { name: participantName(c, l.ownerId) })}</span>
              <span>{t(`route.${a.route}`)}{v ? `: ${t('route.driver', { name: v.name, vehicle: t(`veh.${v.vehicle}`) })}` : ''}</span>
              {a.window && <span>{fmtWindow(lang, a.window)}</span>}
              <span>{t('c.km', { n: a.distanceKm })}</span>
            </div>
            {atRisk && <p className="field-error">{t('plan.atRisk')}</p>}
          </div>
          <span className={`state ${a.state}`} title={a.state === 'proposed' ? t('state.proposed.help') : undefined}>{t(`state.${a.state}`)}</span>
        </div>
        <details>
          <summary>{t('c.why')}</summary>
          <ul className="reasons">{check.reasons.map((r, i) => <li key={i}>{reasonText(lang, r)}</li>)}</ul>
          {history.length > 0 && <><p className="small" style={{ margin: '.4rem 0 0', fontWeight: 600 }}>{t('plan.history')}</p>
            <ul className="reasons">{history.map((h, i) => <li key={i}>{t(`state.${h.state}`)} · {participantName(c, h.by)} · {new Date(h.at).toLocaleString(lang)}</li>)}</ul></>}
        </details>
        {!shareView && (
          <div className="btn-row" style={{ marginTop: '.4rem' }}>
            {a.state === 'proposed' && a.substitute && !a.approved && may(a, 'reserved') && <>
              <button className="small-btn primary" onClick={() => dispatch({ type: 'approve', allocId: a.id, by: me })}>{t('act.approve')}</button>
              <button className="small-btn" onClick={() => dispatch({ type: 'decline', alloc: a, by: me })}>{t('act.decline')}</button>
            </>}
            {a.state === 'proposed' && (!a.substitute || a.approved) && may(a, 'reserved') && <button className="small-btn primary" onClick={() => advance(a, 'reserved')}>{t('act.reserve')}</button>}
            {a.state === 'reserved' && may(a, 'confirmed') && <button className="small-btn primary" onClick={() => advance(a, NEXT.reserved!)}>{t('act.confirm')}</button>}
            {a.state === 'reserved' && !may(a, 'confirmed') && <span className="small muted">{t('plan.waitDonor')}</span>}
            {(a.state === 'confirmed' || a.state === 'collected') && codeFor(a.id) && (me === g.requesterId || (mode === 'demo' && coordinator)) && <HandoffCode code={codeFor(a.id)!} />}
            {a.state === 'confirmed' && may(a, isService ? 'completed' : 'collected') && (
              <button className="small-btn primary" onClick={() => advance(a, isService ? 'completed' : 'collected')}>{isService ? t('act.complete') : t('act.collect')}</button>
            )}
            {a.state === 'collected' && may(a, 'delivered') && (
              <form className="btn-row" onSubmit={async (e) => {
                e.preventDefault();
                if (mode === 'demo') { if (code.trim() !== codeFor(a.id)) { setCodeErr(true); return; } }
                const r = await advance(a, 'delivered', code.trim());
                setCodeErr(!r.ok && r.error === 'wrong-code');
              }}>
                <label htmlFor={`code-${a.id}`} className="small" style={{ margin: 0 }}>{t('act.codePrompt')}</label>
                <input id={`code-${a.id}`} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} style={{ width: '8rem' }} aria-invalid={codeErr} />
                <ScanCode onCode={setCode} />
                <button className="small-btn primary" type="submit">{t('act.deliver')}</button>
                {codeErr && <span className="field-error" role="alert">{t('act.codeWrong')}</span>}
              </form>
            )}
            {a.state === 'delivered' && may(a, 'completed') && <button className="small-btn primary" onClick={() => advance(a, 'completed')}>{t('act.complete')}</button>}
            {(a.state === 'reserved' || a.state === 'confirmed') && (coordinator || partiesOf(c, a).includes(me)) && <button className="small-btn ghost" onClick={() => { dispatch({ type: 'release', allocId: a.id, by: me }); }}>{t('act.release')}</button>}
            {v && a.state !== 'completed' && a.state !== 'delivered' && (me === COORDINATOR || me === v.ownerId) && (
              <button className="small-btn ghost danger" onClick={() => disrupt({ type: 'cancel-transport', transportId: v.id }, t('ev.cancel', { name: v.name }))}>{t('act.driverCancel')}</button>
            )}
            {a.state !== 'completed' && (me === COORDINATOR || me === l.ownerId) && (
              <button className="small-btn ghost danger" onClick={() => disrupt({ type: 'withdraw-listing', listingId: l.id }, t('ev.withdraw', { title: l.title }))}>{t('act.withdraw')}</button>
            )}
          </div>
        )}
      </li>
    );
  }
}

/** Live: a server-issued, unguessable token for a public read-only page. Demo: a preview of what that page shows. */
function ShareButton({ goalId }: { goalId: string }) {
  const { t } = useT();
  const { mode } = useStore();
  const [url, setUrl] = useState('');
  const make = async () => {
    try {
      const u = mode === 'live' ? `${location.origin}${location.pathname}#/s/${(await api.share(goalId)).token}` : `${location.origin}${location.pathname}#/plans/${goalId}?share=1`;
      setUrl(u);
      await navigator.clipboard?.writeText(u).catch(() => undefined);
      toast(t('plan.shared'));
    } catch (e) { toast(errorText(t, (e as { code?: string }).code)); }
  };
  return (
    <span className="share-wrap">
      <button onClick={() => void make()}>{mode === 'live' ? t('plan.shareLink') : t('plan.sharePreview')}</button>
      {url && <input className="mono small share-url" readOnly value={url} aria-label={t('plan.shareUrl')} onFocus={(e) => e.currentTarget.select()} />}
    </span>
  );
}
