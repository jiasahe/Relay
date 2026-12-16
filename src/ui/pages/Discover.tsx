import { Fragment, useMemo, useState } from 'react';
import { pairKey } from '../../engine/allocate';
import { CATEGORIES, FN_BY_ID, KIND_BY_ID } from '../../engine/catalog';
import { checkMatch, jaccard, tokens, zoneDistance } from '../../engine/compat';
import { goalProgress } from '../../engine/analytics';
import type { Goal, Listing } from '../../engine/types';
import { Dialog, displayName, participant, participantName, Progress, remaining, toast, useQuery, zoneName } from '../common';
import { catLabel, fmtWindows, fnLabel, kindLabel, pkLabel, reasonText, useT } from '../i18n';
import { uid, useStore } from '../store';

export function Discover() {
  const { t, lang } = useT();
  const { state, plan, dispatch } = useStore();
  const c = state.community;
  const q = useQuery();
  const [tab, setTab] = useState<'offered' | 'needed'>(q.get('tab') === 'needed' ? 'needed' : 'offered');
  const [query, setQuery] = useState(q.get('q') ?? '');
  const [category, setCategory] = useState(q.get('category') ?? '');
  const [zone, setZone] = useState('');
  const [mode, setMode] = useState('');
  const [sort, setSort] = useState<'newest' | 'nearest' | 'needed'>('newest');
  const [open, setOpen] = useState<Listing | null>(null);
  const [reporting, setReporting] = useState<{ type: 'listing' | 'goal'; id: string } | null>(null);
  const me = participant(c, state.settings.actingAs);
  const left = useMemo(() => remaining(c, plan), [c, plan]);
  const demandByKindFn = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of plan.unmet) { const n = c.goals.flatMap((g) => g.needs).find((x) => x.id === u.needId); if (n) m.set(n.fn, (m.get(n.fn) ?? 0) + u.missing); }
    return m;
  }, [plan, c.goals]);

  const qTokens = tokens(query);
  const textMatch = (s: string) => !query.trim() || jaccard(qTokens, tokens(s)) > 0 || s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(query.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim());

  const listings = c.listings.filter((l) => l.status === 'active').filter((l) => {
    const k = KIND_BY_ID[l.kind];
    const hay = `${l.title} ${l.description} ${k?.label.en} ${k?.label.es} ${k?.keywords.join(' ')}`;
    return textMatch(hay) && (!category || FN_BY_ID[k?.fn ?? '']?.category === category) && (!zone || l.zone === zone) && (!mode || l.mode === mode || (mode === 'delivers' && l.canDeliver));
  }).sort((a, b) => {
    if (sort === 'nearest' && me) return zoneDistance(c.zones, me.zone, a.zone) - zoneDistance(c.zones, me.zone, b.zone);
    if (sort === 'needed') return (demandByKindFn.get(KIND_BY_ID[b.kind]?.fn ?? '') ?? 0) - (demandByKindFn.get(KIND_BY_ID[a.kind]?.fn ?? '') ?? 0);
    return b.createdAt - a.createdAt;
  });

  const gp = useMemo(() => new Map(goalProgress(c, plan).map((g) => [g.goalId, g])), [c, plan]);
  const goals = c.goals.filter((g) => {
    const hay = `${g.title} ${g.needs.map((n) => `${n.label} ${FN_BY_ID[n.fn]?.label.en} ${FN_BY_ID[n.fn]?.label.es}`).join(' ')}`;
    return textMatch(hay) && (!category || g.needs.some((n) => FN_BY_ID[n.fn]?.category === category)) && (!zone || g.zone === zone);
  }).sort((a, b) => {
    if (sort === 'nearest' && me) return zoneDistance(c.zones, me.zone, a.zone) - zoneDistance(c.zones, me.zone, b.zone);
    if (sort === 'needed') return (gp.get(a.id)?.coverage ?? 0) - (gp.get(b.id)?.coverage ?? 0);
    return b.createdAt - a.createdAt;
  });

  const saveSearch = () => {
    const name = window.prompt(t('disc.savedName'), query || catLabel(lang, category) || t('c.all'));
    if (!name) return;
    dispatch({ type: 'save-search', search: { id: uid('ss'), name, query, category, zone, mode } });
  };

  const count = tab === 'offered' ? listings.length : goals.length;
  return (
    <>
      <div className="page-head"><div><h1>{t('disc.title')}</h1><p className="muted">{t('disc.privacy')}</p></div></div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'offered'} onClick={() => setTab('offered')}>{t('disc.offered')}</button>
        <button role="tab" aria-selected={tab === 'needed'} onClick={() => setTab('needed')}>{t('disc.needed')}</button>
      </div>
      <div className="toolbar" role="search">
        <div className="search"><label htmlFor="q">{t('c.search')}</label><input id="q" type="search" value={query} placeholder={t('disc.placeholder')} onChange={(e) => setQuery(e.target.value)} /></div>
        <div><label htmlFor="cat">{t('disc.category')}</label>
          <select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">{t('c.all')}</option>{CATEGORIES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}</select></div>
        <div><label htmlFor="zone">{t('c.area')}</label>
          <select id="zone" value={zone} onChange={(e) => setZone(e.target.value)}><option value="">{t('c.all')}</option>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
        {tab === 'offered' && <div><label htmlFor="mode">{t('disc.mode')}</label>
          <select id="mode" value={mode} onChange={(e) => setMode(e.target.value)}><option value="">{t('c.all')}</option><option value="donate">{t('c.donate')}</option><option value="lend">{t('c.lend')}</option><option value="service">{t('c.service')}</option><option value="delivers">{t('c.delivers')}</option></select></div>}
        <div><label htmlFor="sort">{t('c.sort')}</label>
          <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="newest">{t('c.newest')}</option><option value="nearest">{t('c.nearest')}</option><option value="needed">{t('c.mostNeeded')}</option></select></div>
      </div>
      <div className="row" style={{ alignItems: 'center', marginBottom: '.5rem', flexWrap: 'wrap' }}>
        <p className="grow muted" style={{ margin: 0 }} aria-live="polite">{t('disc.results', { n: count })}</p>
        <button className="ghost" onClick={saveSearch}>☆ {t('disc.save')}</button>
      </div>
      {state.savedSearches.length > 0 && (
        <div className="btn-row" style={{ marginBottom: '1rem' }} aria-label={t('disc.saved')}>
          <span className="muted small">{t('disc.saved')}:</span>
          {state.savedSearches.map((s) => (
            <span key={s.id} className="tag" style={{ gap: '.4rem' }}>
              <button className="ghost small-btn" style={{ minHeight: 26, padding: '0 .2rem' }} onClick={() => { setQuery(s.query); setCategory(s.category); setZone(s.zone); setMode(s.mode); }}>{s.name}</button>
              <button className="ghost small-btn" style={{ minHeight: 26, padding: '0 .2rem' }} aria-label={`${t('c.remove')} ${s.name}`} onClick={() => dispatch({ type: 'remove-search', id: s.id })}>✕</button>
            </span>
          ))}
        </div>
      )}

      {count === 0 && <div className="empty"><p>{t('disc.noResults')}</p><a className="btn primary" href="#/request">{t('nav.request')}</a></div>}
      {tab === 'offered' && (
        <ul className="list panel" aria-label={t('disc.offered')}>
          {listings.map((l) => {
            const owner = participant(c, l.ownerId);
            const k = KIND_BY_ID[l.kind];
            return (
              <li key={l.id} className="row">
                {l.photo ? <img className="photo-thumb" src={l.photo} alt="" /> : null}
                <div className="grow">
                  <button className="ghost" style={{ padding: 0, fontWeight: 700, fontSize: '1.02rem', textAlign: 'left', minHeight: 0 }} onClick={() => setOpen(l)}>{l.title}</button>
                  <div className="meta">
                    <span>{kindLabel(lang, l.kind)}</span>
                    <span>{t('c.left', { n: left.get(l.id) ?? 0 })} / {l.quantity}</span>
                    <span>{zoneName(c, l.zone)}</span>
                    <span>{t(`cond.${l.condition}`)}</span>
                    <span>{owner ? displayName(owner.name) : ""}{owner?.verified ? ' ✓' : ''}</span>
                  </div>
                  <div className="btn-row" style={{ marginTop: '.3rem', gap: '.3rem' }}>
                    {l.mode === 'lend' && <span className="tag">{t('c.lending', { n: l.lendDays ?? 0 })}</span>}
                    {l.mode === 'service' && <span className="tag">{t('c.service')}</span>}
                    {l.canDeliver && <span className="tag brand">{t('c.delivers')}</span>}
                    {k && k.volume >= 6 && !l.canDeliver && <span className="tag warn">{t('route.volunteer')}</span>}
                    {l.synthetic && <span className="tag">{t('c.synthetic')}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {tab === 'needed' && (
        <ul className="list panel" aria-label={t('disc.needed')}>
          {goals.map((g) => <GoalRow key={g.id} goal={g} onReport={() => setReporting({ type: 'goal', id: g.id })} />)}
        </ul>
      )}
      <ListingDialog listing={open} onClose={() => setOpen(null)} onReport={(id) => { setOpen(null); setReporting({ type: 'listing', id }); }} />
      <ReportDialog target={reporting} onClose={() => setReporting(null)} />
    </>
  );

  function GoalRow({ goal, onReport }: { goal: Goal; onReport: () => void }) {
    const p = gp.get(goal.id)!;
    const owner = participant(c, goal.requesterId);
    const lockedUnits = plan.allocations.filter((a) => a.goalId === goal.id && a.state !== 'proposed').reduce((s, a) => s + a.quantity, 0);
    return (
      <li className="row">
        <div className="grow">
          <a href={`#/plans/${goal.id}`} style={{ fontWeight: 700 }}>{goal.title}</a>
          <div className="meta"><span>{owner ? pkLabel(lang, owner.kind) : ''}</span><span>{zoneName(c, goal.zone)}</span><span>{t('disc.needs', { n: goal.needs.length })}</span><span>{t('disc.matched', { a: p.needsMet, b: p.needs })}</span></div>
          <p className="small" style={{ margin: '.3rem 0' }}>{goal.needs.map((n) => `${n.quantity}× ${fnLabel(lang, n.fn)}`).join(' · ')}</p>
          <Progress locked={lockedUnits} proposed={p.unitsMatched - lockedUnits} total={p.unitsNeeded} label={t('plans.progress', { a: p.unitsMatched, b: p.unitsNeeded })} />
        </div>
        <button className="ghost small-btn" onClick={onReport}>{t('c.report')}</button>
      </li>
    );
  }
}

function ListingDialog({ listing, onClose, onReport }: { listing: Listing | null; onClose: () => void; onReport: (id: string) => void }) {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  if (!listing) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const going = plan.allocations.filter((a) => a.listingId === listing.id);
  const others = c.goals.flatMap((g) => g.needs.map((n) => ({ g, n }))).filter(({ g, n }) => g.requesterId !== listing.ownerId && !going.some((a) => a.needId === n.id))
    .map(({ g, n }) => ({ g, n, m: checkMatch(c, n, g, listing) })).filter((x) => x.m.eligible).sort((a, b) => b.m.score - a.m.score).slice(0, 5);
  const owner = participant(c, listing.ownerId);
  return (
    <Dialog open onClose={onClose} title={listing.title}>
      {listing.photo && <img src={listing.photo} alt="" style={{ maxHeight: 200, borderRadius: 8, marginBottom: '.75rem' }} />}
      {listing.description && <p>{listing.description}</p>}
      <dl className="kv">
        <dt>{t('give.kind')}</dt><dd>{kindLabel(lang, listing.kind)}</dd>
        <dt>{t('c.qty')}</dt><dd>{listing.quantity}</dd>
        {Object.entries(listing.attributes).map(([k, v]) => <Fragment key={k}><dt>{t(`req.${k}`)}</dt><dd>{String(v)}</dd></Fragment>)}
        <dt>{t('c.condition')}</dt><dd>{t(`cond.${listing.condition}`)}</dd>
        <dt>{t('c.area')}</dt><dd>{zoneName(c, listing.zone)}</dd>
        <dt>{t('c.when')}</dt><dd>{fmtWindows(lang, listing.windows)}</dd>
        <dt>{t('c.who')}</dt><dd>{owner ? displayName(owner.name) : ""} · {owner ? pkLabel(lang, owner.kind) : ''} · {owner?.verified ? t('c.verified') : t('c.unverified')}</dd>
        {listing.canDeliver && <><dt>{t('c.delivers')}</dt><dd>{t('c.km', { n: listing.deliveryRangeKm })}</dd></>}
      </dl>
      <h3 style={{ marginTop: '1rem' }}>{t('disc.goingTo')}</h3>
      {going.length === 0 ? <p className="muted">{t('disc.noneYet')}</p> : (
        <ul className="list">{going.map((a) => {
          const g = c.goals.find((x) => x.id === a.goalId)!;
          return <li key={a.id}><a href={`#/plans/${g.id}`}>{g.title}</a> — {a.quantity}× · <span className={`state ${a.state}`}>{t(`state.${a.state}`)}</span></li>;
        })}</ul>
      )}
      {others.length > 0 && <>
        <h3 style={{ marginTop: '1rem' }}>{t('disc.couldHelp')}</h3>
        <ul className="list">{others.map(({ g, n, m }) => (
          <li key={pairKey(listing.id, n.id)}><a href={`#/plans/${g.id}`}>{g.title}</a> — {n.label}
            <ul className="reasons">{m.reasons.slice(0, 3).map((r, i) => <li key={i}>{reasonText(lang, r)}</li>)}</ul></li>
        ))}</ul>
      </>}
      <div className="btn-row" style={{ marginTop: '1rem' }}>
        <a className="btn small-btn" href={`#/passport/${listing.id}`} onClick={onClose}>{t('pp.open')}</a>
        <button className="danger small-btn" onClick={() => onReport(listing.id)}>{t('c.report')}</button>
        <span className="muted small">{participantName(c, listing.ownerId)}</span>
      </div>
    </Dialog>
  );
}

export function ReportDialog({ target, onClose }: { target: { type: 'listing' | 'goal'; id: string } | null; onClose: () => void }) {
  const { t } = useT();
  const { state, dispatch } = useStore();
  const [reason, setReason] = useState('unsafe');
  const [note, setNote] = useState('');
  if (!target) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const send = () => {
    dispatch({ type: 'report', report: { id: uid('rep'), targetType: target.type, targetId: target.id, reason, note, by: state.settings.actingAs, at: Date.now(), status: 'open' } });
    toast(t('rep.thanks'));
    setNote('');
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title={t('rep.title')}>
      <fieldset><legend>{t('rep.reason')}</legend>
        {['unsafe', 'scam', 'private', 'other'].map((r) => <label key={r} className="check"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />{t(`rep.${r}`)}</label>)}
      </fieldset>
      <div className="field"><label htmlFor="rep-note">{t('rep.note')}</label><textarea id="rep-note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <button className="primary" onClick={send}>{t('rep.send')}</button>
    </Dialog>
  );
}
