import { computePlan, initialState, useStore, type AppState } from '../store';
import { go } from '../common';
import { useT } from '../i18n';
import type { Allocation } from '../../engine/types';
import { applyDisruption, diffPlans } from '../../engine/replan';

/** Scenario setup is real state: it resets the demo, then performs the same actions a person would. */
export function Scenarios() {
  const { t } = useT();
  const { state, dispatch } = useStore();

  const fresh = (): AppState => ({ ...initialState(), settings: { ...state.settings, onboarded: true } });

  const run = (id: string) => {
    const s = fresh();
    switch (id) {
      case 'A': dispatch({ type: 'replace', state: { ...s, settings: { ...s.settings, actingAs: 'famA' } } }); go('/plans/goal-famA'); break;
      case 'B': dispatch({ type: 'replace', state: { ...s, settings: { ...s.settings, actingAs: 'lincoln' } } }); go('/plans/goal-lincoln-lab'); break;
      case 'C': dispatch({ type: 'replace', state: { ...s, settings: { ...s.settings, actingAs: 'northwind' } } }); go('/plans/goal-shelter-room'); break;
      case 'D': dispatch({ type: 'replace', state: s }); go('/simulator'); break;
      case 'E': {
        // 1) the family confirms its whole plan; 2) the volunteer carrying the beds cancels; 3) replan
        const p = computePlan(s);
        const locked: Allocation[] = p.allocations.filter((a) => a.goalId === 'goal-famA').map((a) => ({ ...a, approved: true, state: 'confirmed' }));
        const s1: AppState = { ...s, locked, approvals: locked.map((a) => a.id), settings: { ...s.settings, actingAs: 'famA' } };
        const before = computePlan(s1);
        const bed = before.allocations.find((a) => a.needId === 'famA-beds' && a.transportId);
        if (!bed?.transportId) { dispatch({ type: 'replace', state: s1 }); go('/plans/goal-famA'); break; }
        const community = applyDisruption(s1.community, { type: 'cancel-transport', transportId: bed.transportId });
        const after = computePlan({ ...s1, community }, before.allocations.filter((a) => a.state === 'proposed'));
        const diff = diffPlans(before, after);
        const driver = s1.community.transport.find((v) => v.id === bed.transportId)?.name ?? bed.transportId;
        const s2: AppState = {
          ...s1, community,
          locked: s1.locked.map((x) => { const y = after.allocations.find((z) => z.id === x.id); return y ? { ...x, transportId: y.transportId, tripId: y.tripId, window: y.window } : x; }),
          events: [{
            id: 'ev-scenario-e', at: Date.now(), label: t('ev.cancel', { name: driver }), disruption: { type: 'cancel-transport', transportId: bed.transportId },
            summary: { kept: diff.kept.length, rerouted: diff.rerouted.length, changed: diff.changed.length, added: diff.added.length, removed: diff.removed.length, atRisk: diff.atRisk.length, broken: diff.broken.length, unitsBefore: diff.unitsBefore, unitsAfter: diff.unitsAfter },
            details: { rerouted: diff.rerouted.map((x) => ({ id: x.after.id, from: x.before.transportId, to: x.after.transportId })), added: diff.added.map((x) => x.id), removed: diff.removed.map((x) => x.id), changed: diff.changed.map((x) => ({ id: x.after.id, from: x.before.quantity, to: x.after.quantity })), atRisk: diff.atRisk.map((x) => x.id), broken: diff.broken.map((x) => x.id) },
          }],
          messages: diff.rerouted.map((x, i) => ({ id: `m-e-${i}`, thread: x.after.id, from: 'relay', at: Date.now(), system: true, text: `transport-changed|${x.before.transportId ?? ''}|${x.after.transportId ?? ''}` })),
        };
        dispatch({ type: 'replace', state: s2 });
        go('/plans/goal-famA?replanned=1');
        break;
      }
      case 'F': dispatch({ type: 'replace', state: s }); go('/community'); break;
    }
  };
  return (
    <>
      <div className="page-head"><div><h1>{t('sc.title')}</h1><p className="muted">{t('sc.lede')}</p></div></div>
      <ol className="list panel" style={{ paddingLeft: 0 }}>
        {['A', 'B', 'C', 'D', 'E', 'F'].map((id) => (
          <li key={id} className="row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="mono" aria-hidden="true" style={{ fontSize: '1.4rem', color: 'var(--accent)', width: '2rem' }}>{id}</span>
            <div className="grow"><h3 style={{ margin: 0 }}>{t(`sc.${id}`)}</h3><p className="muted small" style={{ margin: 0 }}>{t(`sc.${id}.d`)}</p></div>
            <button className="primary" onClick={() => run(id)} aria-label={`${t('sc.run')} ${id}: ${t(`sc.${id}`)}`}>{t('sc.run')}</button>
          </li>
        ))}
      </ol>
      <p className="small muted">{t('sc.resetFirst')}</p>
    </>
  );
}
