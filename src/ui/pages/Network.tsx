import { useMemo, useState } from 'react';
import { CATEGORIES, FN_BY_ID, KIND_BY_ID } from '../../engine/catalog';
import { ChainGraph, GraphLegend } from '../ChainGraph';
import { participantName } from '../common';
import { graphFor } from '../graphData';
import { fmtWindow, kindLabel, useT } from '../i18n';
import { useStore } from '../store';

export function Network() {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const [cat, setCat] = useState('electronics');
  const [sel, setSel] = useState<string | null>(null);
  const allocs = useMemo(() => plan.allocations.filter((a) => {
    const l = c.listings.find((x) => x.id === a.listingId);
    return !cat || FN_BY_ID[KIND_BY_ID[l?.kind ?? '']?.fn ?? '']?.category === cat;
  }), [plan, c, cat]);
  const g = useMemo(() => graphFor(c, plan, allocs, lang), [c, plan, allocs, lang]);
  const related = sel ? allocs.filter((a) => {
    const l = c.listings.find((x) => x.id === a.listingId)!;
    return sel === `d:${l.ownerId}` || sel === `r:${a.goalId}` || sel === `v:${a.transportId}`;
  }) : [];
  return (
    <>
      <div className="page-head"><div><h1>{t('net.title')}</h1><p className="muted">{t('net.lede')}</p></div>
        <div style={{ minWidth: '14rem' }}><label htmlFor="net-cat">{t('net.filter')}</label>
          <select id="net-cat" value={cat} onChange={(e) => { setCat(e.target.value); setSel(null); }}><option value="">{t('c.all')}</option>{CATEGORIES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}</select></div>
      </div>
      <ChainGraph nodes={g.nodes} edges={g.edges} titles={[t('net.donors'), t('net.drivers'), t('net.recipients')]} onSelect={setSel} />
      <GraphLegend />
      <div className="panel" style={{ marginTop: '1rem' }} aria-live="polite">
        {!sel ? <p className="muted" style={{ margin: 0 }}>{t('net.select')}</p> : (
          <ul className="list">{related.map((a) => {
            const l = c.listings.find((x) => x.id === a.listingId)!;
            const goal = c.goals.find((x) => x.id === a.goalId)!;
            return <li key={a.id}><b>{a.quantity}× {kindLabel(lang, l.kind)}</b> · {participantName(c, l.ownerId)} → <a href={`#/plans/${goal.id}`}>{goal.title}</a> · <span className={`state ${a.state}`}>{t(`state.${a.state}`)}</span> · {t(`route.${a.route}`)}{a.window ? ` · ${fmtWindow(lang, a.window)}` : ''}</li>;
          })}</ul>
        )}
      </div>
    </>
  );
}
