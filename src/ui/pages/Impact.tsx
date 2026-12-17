import { useMemo } from 'react';
import { findBottlenecks } from '../../engine/bottleneck';
import { KIND_BY_ID } from '../../engine/catalog';
import { COORDINATOR, useStore } from '../store';
import { bnText, kindLabel, useT } from '../i18n';

/** Typical weight per item, in kg. ASSUMPTIONS for a labelled estimate — not measurements. */
export const KG_PER_ITEM: Record<string, number> = {
  laptop: 2, chromebook: 1.3, desktop: 9, tablet: 0.5, charger: 0.3, hotspot: 0.2, 'twin-bed': 30, 'full-bed': 40, mattress: 15, cot: 6,
  desk: 25, table: 20, chair: 7, dresser: 35, shelf: 15, 'winter-coat': 1.2, shoes: 0.8, 'school-kit': 1, backpack: 0.6, textbook: 1.2,
  'bedding-set': 2, 'kitchen-kit': 5, 'food-box': 8, 'microscope-compound': 4, 'microscope-digital': 0.4, 'microscope-stereo': 3, 'slides-kit': 0.5,
  goggles: 0.1, 'tool-kit': 4, 'office-box': 6, 'lumber-bundle': 25,
};

export function Impact() {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const completed = state.locked.filter((a) => a.state === 'completed');
  const mineGiven = completed.filter((a) => me === COORDINATOR || c.listings.find((l) => l.id === a.listingId)?.ownerId === me);
  const mineReceived = completed.filter((a) => me === COORDINATOR || c.goals.find((g) => g.id === a.goalId)?.requesterId === me);
  const kg = completed.reduce((s, a) => s + (KG_PER_ITEM[c.listings.find((l) => l.id === a.listingId)?.kind ?? ''] ?? 0) * a.quantity, 0);
  const inPlan = plan.allocations.reduce((s, a) => s + a.quantity, 0);
  const strategic = useMemo(() => findBottlenecks(c, { policy: state.settings.policy, locked: state.locked }, plan).filter((b) => b.intervention.kind === 'supply' && b.unitsGain > 0).slice(0, 5), [c, plan, state.settings.policy, state.locked]);
  return (
    <>
      <div className="page-head"><div><h1>{t('imp.title')}</h1><p className="muted">{t('imp.lede')}</p></div></div>
      <div className="stats">
        <div className="stat"><b>{completed.length}</b><span>{t('imp.completed')}</span></div>
        <div className="stat"><b>{mineGiven.reduce((s, a) => s + a.quantity, 0)}</b><span>{t('imp.given')}</span></div>
        <div className="stat"><b>{mineReceived.reduce((s, a) => s + a.quantity, 0)}</b><span>{t('imp.received')}</span></div>
        <div className="stat"><b>{inPlan}</b><span>{t('imp.inPlan')}</span></div>
        <div className="stat"><b>{kg.toFixed(1)} kg</b><span>{t('imp.kg')}*</span></div>
      </div>
      <p className="small muted" style={{ marginTop: '.5rem' }}>* {t('imp.kg.note')}</p>
      {completed.length === 0 && <div className="empty" style={{ marginTop: '1rem' }}><p>{t('imp.none')}</p><a className="btn" href="#/plans">{t('nav.plans')}</a></div>}
      <section className="section panel">
        <h2>{t('imp.strategic')}</h2>
        <p className="muted small">{t('imp.strategic.help')}</p>
        <ol>{strategic.map((b) => <li key={b.intervention.id}>{bnText(lang, b.intervention, 't')} — {t('com.bn.helped', { n: b.requestsHelped.length })}, {t('com.bn.units', { n: b.unitsGain })}</li>)}</ol>
        <a className="btn primary" href="#/give">{t('nav.give')}</a>
      </section>
      <details className="panel">
        <summary>{t('imp.assumptions')}</summary>
        <table style={{ marginTop: '.5rem', maxWidth: '30rem' }}><tbody>
          {Object.entries(KG_PER_ITEM).filter(([k]) => KIND_BY_ID[k]).map(([k, v]) => <tr key={k}><td>{kindLabel(lang, k)}</td><td className="num">{v} kg</td></tr>)}
        </tbody></table>
      </details>
    </>
  );
}
