import { useMemo, useState } from 'react';
import { plan as runPlan, type PlanOptions } from '../../engine/allocate';
import { mkListing, mkVol } from '../../engine/bottleneck';
import { checkMatch } from '../../engine/compat';
import { extractRequest } from '../../engine/extract';
import { experiment, type Trial } from '../../engine/pulse';
import type { Community, Goal, Window } from '../../engine/types';
import { FREE_RESOURCES, isEduGoal, withEducation } from '../../data/education';
import { participantName, zoneName } from '../common';
import { fmtWindows, kindLabel, reasonText, unmetLabel, useT } from '../i18n';
import { CategoryArt, Icon } from '../icons';
import { useStore } from '../store';

const AVAIL: Record<string, Window[]> = {
  sat: [{ day: 5, start: 9, end: 13 }],
  evenings: [0, 1, 2, 3, 4].map((day) => ({ day, start: 16, end: 19 })),
};
const TASK: Record<string, string> = { computing: 'edu.task.computing', connectivity: 'edu.task.connectivity', calculator: 'edu.task.calculator', textbook: 'edu.task.textbook', tutoring: 'edu.task.tutoring', 'school-kit': 'edu.task.kit' };

export function Education() {
  const { t } = useT();
  const { state } = useStore();
  const edu = useMemo(() => withEducation(state.community), [state.community]);
  const opts: PlanOptions = { policy: state.settings.policy, locked: state.locked };
  return (
    <div className="edu">
      <section className="edu-hero">
        <div>
          <p className="eyebrow">{t('edu.eyebrow')}</p>
          <h1>{t('edu.title')}</h1>
          <p className="lede">{t('edu.lede')}</p>
          <div className="btn-row" style={{ marginTop: '1rem' }}>
            <a className="btn primary big" href="#/education" onClick={(e) => { e.preventDefault(); document.getElementById('edu-journey')?.scrollIntoView({ behavior: 'smooth' }); }}>{t('edu.cta.journey')}</a>
            <a className="btn big" href="#/education" onClick={(e) => { e.preventDefault(); document.getElementById('edu-pulse')?.scrollIntoView({ behavior: 'smooth' }); }}>{t('edu.cta.pulse')}</a>
          </div>
          <p className="small muted">{t('edu.synthetic')}</p>
        </div>
        <ul className="edu-kinds" aria-label={t('edu.kinds')}>
          {(['laptop', 'graphing-calculator', 'textbook', 'microscope-stereo', 'school-kit', 'hotspot', 'tutor'] as const).map((k) => <li key={k}><span aria-hidden="true" className="edu-kind-art"><CategoryArt category={k === 'tutor' ? 'services' : k === 'laptop' || k === 'hotspot' ? 'electronics' : k === 'microscope-stereo' ? 'lab' : 'school'} size={22} /></span>{t(`edu.kind.${k}`)}</li>)}
        </ul>
      </section>

      <section id="edu-journey" className="section panel" aria-labelledby="ej-h">
        <div className="section-head"><h2 id="ej-h">{t('edu.j.title')}</h2><p className="muted">{t('edu.j.lede')}</p></div>
        <Journey edu={edu} opts={opts} />
      </section>

      <section id="edu-pulse" className="section panel" aria-labelledby="ep-h">
        <div className="section-head"><h2 id="ep-h">{t('edu.p.title')}</h2><p className="muted">{t('edu.p.lede')}</p></div>
        <EduPulse edu={edu} opts={opts} />
      </section>

      <section className="section" aria-labelledby="er-h">
        <div className="section-head"><h2 id="er-h">{t('edu.r.title')}</h2><p className="muted">{t('edu.r.lede')}</p></div>
        <div className="edu-three">
          <div className="edu-type"><Icon name="gift" /><b>{t('edu.type.physical')}</b><span className="small muted">{t('edu.type.physical.d')}</span></div>
          <div className="edu-type"><Icon name="book" /><b>{t('edu.type.free')}</b><span className="small muted">{t('edu.type.free.d')}</span></div>
          <div className="edu-type"><Icon name="users" /><b>{t('edu.type.tutor')}</b><span className="small muted">{t('edu.type.tutor.d')}</span></div>
        </div>
        <ul className="edu-res">
          {FREE_RESOURCES.map((r) => (
            <li key={r.id} className="edu-res-card">
              <span className="tag">{t(`edu.subj.${r.subject}`)}</span>
              <h3><a href={r.url} target="_blank" rel="noopener noreferrer">{r.name}<span className="sr-only"> ({t('edu.r.external')})</span></a></h3>
              <p className="small">{t(`edu.res.${r.id}`)}</p>
              <p className="small muted">{r.es ? t('edu.r.es') : t('edu.r.enOnly')} · {t('edu.r.free')}</p>
            </li>
          ))}
        </ul>
        <p className="small muted">{t('edu.r.note')}</p>
      </section>
    </div>
  );
}

function Journey({ edu, opts }: { edu: Community; opts: PlanOptions }) {
  const { t, lang } = useT();
  const [text, setText] = useState('');
  const [avail, setAvail] = useState<'sat' | 'evenings'>('sat');
  const [zone, setZone] = useState('east');
  const [submitted, setSubmitted] = useState<string | null>(null);
  const sample = () => setText(t('edu.j.sample'));
  const run = useMemo(() => {
    if (!submitted) return null;
    const ex = extractRequest(submitted);
    if (!ex.needs.length) return { ex, goal: null, r: null, c: edu };
    const goal: Goal = {
      id: 'edu-learner', requesterId: 'edu-learner-fam', title: t('edu.j.goalTitle'), text: ex.cleanText, zone, windows: AVAIL[avail]!,
      canPickUp: ex.canPickUp ?? false, pickupRangeKm: ex.canPickUp ? 3 : 0, createdAt: Date.UTC(2026, 11, 20), synthetic: true,
      needs: ex.needs.map((n, i) => ({ id: `edu-learner-n${i}`, goalId: 'edu-learner', fn: n.fn, kind: n.kind, label: n.label, quantity: n.quantity, urgency: n.urgency, requires: n.requires, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true })),
    };
    const c: Community = { ...edu, participants: [...edu.participants, { id: 'edu-learner-fam', name: 'Your household', kind: 'family', zone, languages: [ex.language], verified: false }], goals: [...edu.goals, goal] };
    const t0 = performance.now();
    const r = runPlan(c, opts);
    return { ex, goal, r, c, ms: performance.now() - t0 };
  }, [submitted, avail, zone, edu]);

  return (
    <div className="edu-journey">
      <ol className="edu-steps" aria-label={t('edu.j.steps')}>
        {[1, 2, 3, 4, 5].map((i) => <li key={i} className={run ? 'done' : i === 1 ? 'now' : ''}><span aria-hidden="true">{i}</span>{t(`edu.j.s${i}`)}</li>)}
      </ol>
      <form className="edu-form" onSubmit={(e) => { e.preventDefault(); setSubmitted(text.trim() || null); }}>
        <label htmlFor="edu-text"><b>{t('edu.j.ask')}</b></label>
        <textarea id="edu-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('edu.j.placeholder')} aria-describedby="edu-text-hint" />
        <p id="edu-text-hint" className="hint">{t('edu.j.hint')}</p>
        <div className="row" style={{ gap: '.75rem', flexWrap: 'wrap' }}>
          <div className="field" style={{ margin: 0 }}><label htmlFor="edu-zone">{t('edu.j.where')}</label>
            <select id="edu-zone" value={zone} onChange={(e) => setZone(e.target.value)}>{edu.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
          <div className="field" style={{ margin: 0 }}><label htmlFor="edu-avail">{t('edu.j.when')}</label>
            <select id="edu-avail" value={avail} onChange={(e) => setAvail(e.target.value as 'sat' | 'evenings')}><option value="sat">{t('edu.j.sat')}</option><option value="evenings">{t('edu.j.evenings')}</option></select></div>
        </div>
        <div className="btn-row"><button type="submit" className="primary big" disabled={!text.trim()}>{t('edu.j.find')}</button><button type="button" className="ghost" onClick={sample}>{t('edu.j.useSample')}</button></div>
      </form>

      <div aria-live="polite">
        {run && !run.goal && <p className="callout warn">{t('edu.j.noNeeds')}</p>}
        {run?.goal && run.r && <>
          <h3>{t('edu.j.understood')}</h3>
          <ul className="need-chips">{run.goal.needs.map((n) => <li key={n.id} className="need-chip">{n.quantity}× {n.label}</li>)}
            <li className="need-chip">{run.goal.canPickUp ? t('edu.j.canPick') : t('edu.j.noCar')}</li>
            {run.ex.removed.length > 0 && <li className="need-chip">{t('edu.j.removed', { n: run.ex.removed.length })}</li>}</ul>
          <h3 style={{ marginTop: '1rem' }}>{t('edu.j.plan')}</h3>
          <ul className="edu-match">
            {run.goal.needs.map((n) => {
              const a = run.r.allocations.find((x) => x.needId === n.id);
              const u = run.r.unmet.find((x) => x.needId === n.id);
              const l = a ? run.c.listings.find((x) => x.id === a.listingId) : undefined;
              const why = a && l ? checkMatch(run.c, n, run.goal!, l).reasons.slice(0, 4) : [];
              const drv = a?.transportId ? run.c.transport.find((x) => x.id === a.transportId) : undefined;
              return (
                <li key={n.id} className={a ? 'ok' : 'gap'}>
                  <div className="edu-match-head"><Icon name={a ? 'check' : 'alert'} /><b>{n.label}</b>{a && <span className="state proposed">{t('state.proposed')}</span>}</div>
                  {a && l ? <>
                    <p>{t('edu.j.from', { item: l.title, who: participantName(run.c, l.ownerId), zone: zoneName(run.c, l.zone) })}</p>
                    <p>{t(`route.${a.route}`)}{drv ? ` · ${participantName(run.c, drv.ownerId)}` : ''}{a.window ? ` · ${fmtWindows(lang, [a.window])}` : ''}{a.distanceKm !== undefined ? ` · ${a.distanceKm} km` : ''}</p>
                    <details><summary>{t('edu.j.why')}</summary><ul className="reasons">{why.map((r, i) => <li key={i}>{reasonText(lang, r)}</li>)}</ul></details>
                    {TASK[n.fn] && <p className="edu-task"><Icon name="spark" size={16} /> {t(TASK[n.fn]!)}</p>}
                  </> : <p>{u ? unmetLabel(lang, u.reason) : ''}. {t('edu.j.tryPulse')}</p>}
                </li>
              );
            })}
          </ul>
          <p className="small muted">{t('edu.j.ran', { ms: (run.ms ?? 0).toFixed(0) })}</p>
        </>}
      </div>
    </div>
  );
}

function EduPulse({ edu, opts }: { edu: Community; opts: PlanOptions }) {
  const { t, lang } = useT();
  const exp = useMemo(() => experiment(edu, opts), [edu]);
  const eduGoals = useMemo(() => new Set(edu.goals.filter(isEduGoal).map((g) => g.id)), [edu]);
  const trials: { id: string; trial: Trial }[] = [
    { id: 'driver', trial: { id: 'driver', apply: (c) => ({ ...c, transport: [...c.transport, mkVol('edu-what-if-driver', 'oldtown', 'car', 8, [...AVAIL.evenings!, ...AVAIL.sat!], 4)] }) } },
    { id: 'calc5', trial: { id: 'calc5', apply: (c) => ({ ...c, listings: [...c.listings, mkListing('edu-what-if-calc', 'oldtown', 'graphing-calculator', 5, {})] }) } },
    { id: 'shift', trial: { id: 'shift', apply: (c) => ({ ...c, listings: c.listings.map((l) => (l.ownerId === 'edu-tech' || l.id === 'edu-l-hotspots' ? { ...l, canDeliver: true, deliveryRangeKm: 10, windows: [...l.windows, ...AVAIL.sat!] } : l)) }) } },
    { id: 'hotspot3', trial: { id: 'hotspot3', apply: (c) => ({ ...c, listings: [...c.listings, mkListing('edu-what-if-hot', 'oldtown', 'hotspot', 3, {})] }) } },
  ];
  const results = useMemo(() => trials.map(({ id, trial }) => {
    const r = exp.test([trial]);
    const rows = r.rows.filter((g) => eduGoals.has(g.goalId));
    const reasonsBefore = new Map<string, number>(); const reasonsAfter = new Map<string, number>();
    for (const u of exp.base.unmet) if (eduGoals.has(u.goalId)) reasonsBefore.set(u.reason, (reasonsBefore.get(u.reason) ?? 0) + u.missing);
    for (const u of r.result.unmet) if (eduGoals.has(u.goalId)) reasonsAfter.set(u.reason, (reasonsAfter.get(u.reason) ?? 0) + u.missing);
    const removed = [...reasonsBefore.entries()].map(([k, v]) => ({ k, d: v - (reasonsAfter.get(k) ?? 0) })).filter((x) => x.d > 0);
    return { id, units: rows.reduce((s, g) => s + g.delta, 0), helped: rows.filter((g) => g.delta > 0), completed: rows.filter((g) => g.full && !g.wasFull).length, removed, unmetAfter: [...reasonsAfter.values()].reduce((s, x) => s + x, 0) };
  }).sort((a, b) => b.completed - a.completed || b.units - a.units), [exp, eduGoals]);
  const unmetBefore = exp.base.unmet.filter((u) => eduGoals.has(u.goalId)).reduce((s, u) => s + u.missing, 0);
  const bySchool = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of exp.base.unmet) if (eduGoals.has(u.goalId)) { const g = edu.goals.find((x) => x.id === u.goalId)!; m.set(g.requesterId, (m.get(g.requesterId) ?? 0) + u.missing); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [exp, eduGoals, edu]);
  const [sel, setSel] = useState<string>('');
  const cur = results.find((r) => r.id === sel) ?? results[0]!;
  const max = Math.max(1, ...results.map((r) => r.units));
  const maxS = Math.max(1, ...bySchool.map((x) => x[1]));
  return (
    <div className="ep">
      <div className="ep-rank" role="radiogroup" aria-label={t('edu.p.choose')}>
        {results.map((r, i) => (
          <button key={r.id} role="radio" aria-checked={cur.id === r.id} className={`ep-opt ${cur.id === r.id ? 'on' : ''}`} onClick={() => setSel(r.id)}>
            <span className="ep-rankn">{i + 1}</span>
            <span className="ep-opt-body"><b>{t(`edu.p.q.${r.id}`)}</b>
              <span className="ep-bar" aria-hidden="true"><span style={{ width: `${(Math.max(0, r.units) / max) * 100}%` }} /></span>
              <span className="small">{t('edu.p.sum', { units: r.units, req: r.helped.length, done: r.completed })}</span></span>
          </button>
        ))}
      </div>
      <div className="ep-detail" aria-live="polite">
        <h3>{t(`edu.p.q.${cur.id}`)}</h3>
        <div className="ep-ba">
          <div><span className="small muted">{t('edu.p.before')}</span><b>{unmetBefore}</b><span className="small">{t('edu.p.unmetUnits')}</span></div>
          <Icon name="arrow" />
          <div><span className="small muted">{t('edu.p.after')}</span><b>{cur.unmetAfter}</b><span className="small">{t('edu.p.unmetUnits')}</span></div>
        </div>
        <h4>{t('edu.p.why')}</h4>
        {cur.removed.length === 0 ? <p className="small">{t('edu.p.noEffect')}</p> : <ul className="reasons" style={{ color: 'var(--ink)' }}>{cur.removed.map((x) => <li key={x.k}>{t('edu.p.removed', { n: x.d, reason: unmetLabel(lang, x.k as never) })}</li>)}</ul>}
        <h4>{t('edu.p.who')}</h4>
        {cur.helped.length === 0 ? <p className="small muted">{t('edu.p.none')}</p> : <ul className="wi-changed">{cur.helped.slice(0, 6).map((g) => <li key={g.goalId}><span>{edu.goals.find((x) => x.id === g.goalId)?.title}</span><span className="wi-mini" aria-hidden="true"><span className="b" style={{ width: `${(g.prior / g.unitsNeeded) * 100}%` }} /><span className="g" style={{ width: `${(g.delta / g.unitsNeeded) * 100}%` }} /></span><span className="small num">{g.prior} → <b>{g.unitsMatched}</b>/{g.unitsNeeded}</span></li>)}</ul>}
      </div>
      <div className="ep-schools">
        <h3>{t('edu.p.schools')}</h3>
        <ul className="pc">{bySchool.map(([id, n]) => <li key={id} className="pc-row" style={{ listStyle: 'none' }}><span className="pc-name">{participantName(edu, id)}</span><span className="pc-track"><span className="pc-bar" style={{ width: `${(n / maxS) * 100}%`, background: '#b4503c' }} /></span><span className="pc-val">{n}</span></li>)}</ul>
        <p className="small muted">{t('edu.p.note')} {kindLabel(lang, 'laptop') ? '' : ''}</p>
      </div>
    </div>
  );
}
