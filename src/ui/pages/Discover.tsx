import { Fragment, useMemo, useState } from 'react';
import { pairKey } from '../../engine/allocate';
import { CATEGORIES, FN_BY_ID, KIND_BY_ID, KINDS, type CategoryId } from '../../engine/catalog';
import { checkMatch, jaccard, tokens, zoneDistance } from '../../engine/compat';
import { goalProgress } from '../../engine/analytics';
import { LOCKED_STATES, type Allocation, type Goal, type Listing } from '../../engine/types';
import { Dialog, displayName, participant, Progress, toast, useQuery, zoneName } from '../common';
import { catLabel, fmtWindows, fnLabel, kindLabel, pkLabel, reasonText, useT } from '../i18n';
import { ResourceArt } from '../ResourceArt';
import { CAT_ICON, CAT_TONE, Icon } from '../icons';
import { COORDINATOR, stepAllowed, uid, useStore } from '../store';
import { errorText } from '../errors';

const catOf = (kind: string): CategoryId => (FN_BY_ID[KIND_BY_ID[kind]?.fn ?? '']?.category ?? 'household') as CategoryId;

/** Units of a listing already promised in agreed handoffs (reserved or later). Proposed matches are not promises. */
function promisedByListing(locked: Allocation[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of locked) if (LOCKED_STATES.includes(a.state)) m.set(a.listingId, (m.get(a.listingId) ?? 0) + a.quantity);
  return m;
}

export function Discover() {
  const { t, lang } = useT();
  const { state, plan, dispatch } = useStore();
  const c = state.community;
  const q = useQuery();
  const [tab, setTab] = useState<'offered' | 'needed'>(q.get('tab') === 'needed' ? 'needed' : 'offered');
  const [query, setQuery] = useState(q.get('q') ?? '');
  const [category, setCategory] = useState(q.get('category') ?? '');
  const [fnFilter, setFnFilter] = useState('');
  const [zone, setZone] = useState('');
  const [mode, setMode] = useState('');
  const [sort, setSort] = useState<'newest' | 'nearest' | 'needed'>('newest');
  const [view, setView] = useState<'grid' | 'list'>(() => (localStorage.getItem('relay:discover-view') === 'list' ? 'list' : 'grid'));
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [focus, setFocus] = useState(false);
  const me = participant(c, state.settings.actingAs);
  const promised = useMemo(() => promisedByListing(state.locked), [state.locked]);
  const proposedUnits = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of plan.allocations) if (a.state === 'proposed') m.set(a.listingId, (m.get(a.listingId) ?? 0) + a.quantity);
    return m;
  }, [plan]);
  const demandByFn = useMemo(() => {
    const m = new Map<string, number>();
    const needs = new Map(c.goals.flatMap((g) => g.needs).map((n) => [n.id, n]));
    for (const u of plan.unmet) { const n = needs.get(u.needId); if (n) m.set(n.fn, (m.get(n.fn) ?? 0) + u.missing); }
    return m;
  }, [plan, c.goals]);
  const mostNeeded = [...demandByFn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const qTokens = tokens(query);
  const textMatch = (s: string) => !query.trim() || jaccard(qTokens, tokens(s)) > 0 || norm(s).includes(norm(query).trim());
  const available = (l: Listing) => l.status === 'active' && l.quantity - (promised.get(l.id) ?? 0) > 0;
  const dist = (zoneId: string) => (me ? zoneDistance(c.zones, me.zone, zoneId) : null);

  const gp = useMemo(() => new Map(goalProgress(c, plan).map((g) => [g.goalId, g])), [c, plan]);
  const [completeOnly,setCompleteOnly] = useState(false);
  const completion = useMemo(() => new Set(plan.allocations.filter(a => {
    const g = gp.get(a.goalId);
    return a.state === 'proposed' && g && g.needsMet === g.needs;
  }).map(a=>a.listingId)), [gp,plan]);
  const suggested = KINDS.find(k=>k.fn===fnFilter && k.substituteFit===1) ?? KINDS.find(k=>k.fn===fnFilter);
  const [cursor,setCursor] = useState(-1);
  const all = c.listings.filter((l) => l.status === 'active' || l.status === 'paused');
  const listings = all.filter((l) => {
    const k = KIND_BY_ID[l.kind];
    const hay = `${l.title} ${l.description} ${k?.label.en} ${k?.label.es} ${k?.keywords.join(' ')}`;
    return (!completeOnly || completion.has(l.id)) && (showUnavailable || available(l)) && textMatch(hay) && (!category || catOf(l.kind) === category) && (!fnFilter || k?.fn === fnFilter)
      && (!zone || l.zone === zone) && (!mode || l.mode === mode || (mode === 'delivers' && l.canDeliver));
  }).sort((a, b) => {
    if (sort === 'nearest' && me) return (dist(a.zone) ?? 0) - (dist(b.zone) ?? 0);
    if (sort === 'needed') return (demandByFn.get(KIND_BY_ID[b.kind]?.fn ?? '') ?? 0) - (demandByFn.get(KIND_BY_ID[a.kind]?.fn ?? '') ?? 0);
    return b.createdAt - a.createdAt;
  });
  const hiddenCount = all.filter((l) => !available(l)).length;

  const goals = c.goals.filter((g) => {
    const hay = `${g.title} ${g.needs.map((n) => `${n.label} ${FN_BY_ID[n.fn]?.label.en} ${FN_BY_ID[n.fn]?.label.es}`).join(' ')}`;
    return textMatch(hay) && (!category || g.needs.some((n) => FN_BY_ID[n.fn]?.category === category)) && (!fnFilter || g.needs.some((n) => n.fn === fnFilter)) && (!zone || g.zone === zone);
  }).sort((a, b) => {
    if (sort === 'nearest' && me) return (dist(a.zone) ?? 0) - (dist(b.zone) ?? 0);
    if (sort === 'needed') return (gp.get(a.id)?.coverage ?? 0) - (gp.get(b.id)?.coverage ?? 0);
    return b.createdAt - a.createdAt;
  });

  // search suggestions: catalog items and categories that match what is typed
  const suggestions = query.trim().length >= 2 ? [
    ...KINDS.filter((k) => norm(`${k.label[lang]} ${k.keywords.join(' ')}`).includes(norm(query.trim()))).slice(0, 5).map((k) => ({ key: `k-${k.id}`, icon: CAT_ICON[catOf(k.id)], label: k.label[lang], apply: () => setQuery(k.label[lang]) })),
    ...CATEGORIES.filter((x) => norm(x[lang]).includes(norm(query.trim()))).slice(0, 2).map((x) => ({ key: `c-${x.id}`, icon: CAT_ICON[x.id], label: x[lang], apply: () => { setCategory(x.id); setQuery(''); } })),
  ] : [];

  const saveSearch = async () => {
    const name = window.prompt(t('disc.savedName'), query || catLabel(lang, category) || t('c.all'));
    if (!name) return;
    const r = await dispatch({ type: 'save-search', search: { id: uid('ss'), name, query, category, zone, mode, tab, fn:fnFilter, completeOnly } });
    toast(r.ok ? t('disc.savedOk') : errorText(t,r.error));
  };
  const setViewKeep = (v: 'grid' | 'list') => { setView(v); localStorage.setItem('relay:discover-view', v); };
  const clearAll = () => { setCompleteOnly(false); setQuery(''); setCategory(''); setFnFilter(''); setZone(''); setMode(''); };
  const filtersOn = !!(completeOnly || query || category || fnFilter || zone || mode);
  const count = tab === 'offered' ? listings.length : goals.length;

  return (
    <div className="discover">
      <section className="disc-hero">
        <div>
          <h1>{lang==='es'?'Explora tu comunidad':'Discover nearby'}</h1>
        </div>
        <div className="disc-search" role="search">
          <label htmlFor="q" className="sr-only">{t('c.search')}</label>
          <Icon name="search" className="disc-search-icon" />
          <input id="q" type="search" autoComplete="off" value={query} placeholder={t('disc.placeholder')} aria-label={t('c.search')}
            role="combobox" aria-autocomplete="list" aria-controls="disc-sugg" aria-expanded={focus && suggestions.length > 0}
            aria-activedescendant={focus && suggestions[cursor] ? 'suggestion-'+cursor : undefined}
            onKeyDown={e=>{
              if(e.key==='Escape') {setFocus(false);setCursor(-1)}
              if(!suggestions.length) return;
              if(e.key==='ArrowDown'||e.key==='ArrowUp') {
                e.preventDefault(); setFocus(true);
                setCursor(e.key==='ArrowDown'?(cursor+1)%suggestions.length:cursor<=0?suggestions.length-1:cursor-1);
              }
              if(e.key==='Enter' && focus && suggestions[cursor]) {
                e.preventDefault(); suggestions[cursor]!.apply(); setFocus(false); setCursor(-1);
              }
            }}
            onFocus={() => setFocus(true)} onBlur={() => {setFocus(false);setCursor(-1)}} onChange={(e) => {setQuery(e.target.value);setFocus(true);setCursor(-1)}} />
          {focus && suggestions.length > 0 && (
            <ul id="disc-sugg" className="disc-sugg" role="listbox" aria-label={t('disc.suggestions')}>
              {suggestions.map((s,i) => <li key={s.key} role="presentation"><button type="button" id={"suggestion-"+i} tabIndex={-1} role="option" aria-selected={cursor===i} onMouseDown={(e) => e.preventDefault()} onClick={() => { s.apply(); setFocus(false); }}><Icon name={s.icon ?? 'search'} size={18} />{s.label}</button></li>)}
            </ul>
          )}
        </div>
        {mostNeeded.length > 0 && (
          <div className="disc-needed" aria-label={t('disc.mostNeeded')}>
            <span className="small muted">{t('disc.mostNeeded')}</span>
            {mostNeeded.map(([fn, n]) => (
              <button key={fn} type="button" className={`chip-btn ${fnFilter === fn ? 'on' : ''}`} aria-pressed={fnFilter === fn} onClick={() => {clearAll();setTab('needed');setFnFilter(fnFilter === fn ? '' : fn)}}>
                {fnLabel(lang, fn)} <span className="chip-count">{t('disc.short', { n })}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <nav className="cat-rail" aria-label={t('disc.category')}>
        <button type="button" className={`cat-pill ${!category ? 'on' : ''}`} aria-pressed={!category} onClick={() => setCategory('')}><span className="cat-dot all"><Icon name="grid" size={18} /></span>{t('c.all')}</button>
        {CATEGORIES.map((x) => (
          <button key={x.id} type="button" className={`cat-pill ${category === x.id ? 'on' : ''}`} aria-pressed={category === x.id} onClick={() => setCategory(category === x.id ? '' : x.id)}>
            <span className="cat-dot" style={{ background: CAT_TONE[x.id].bg, color: CAT_TONE[x.id].ink }}><Icon name={CAT_ICON[x.id]} size={18} /></span>{x[lang]}
          </button>
        ))}
      </nav>

      <div className="disc-bar">
        <div className="seg" role="tablist" aria-label={t('disc.title')}>
          <button role="tab" aria-selected={tab === 'offered'} onClick={() => setTab('offered')}>{t('disc.offered')}</button>
          <button role="tab" aria-selected={tab === 'needed'} onClick={() => setTab('needed')}>{t('disc.needed')}</button>
        </div>
        <div className="disc-selects">
          <label className="sel"><span className="sr-only">{t('c.area')}</span>
            <select value={zone} onChange={(e) => setZone(e.target.value)} aria-label={t('c.area')}><option value="">{t('disc.allAreas')}</option>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
          {tab === 'offered' && <label className="sel"><span className="sr-only">{t('disc.mode')}</span>
            <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label={t('disc.mode')}><option value="">{t('disc.allTypes')}</option><option value="donate">{t('c.donate')}</option><option value="lend">{t('c.lend')}</option><option value="service">{t('c.service')}</option><option value="delivers">{t('c.delivers')}</option></select></label>}
          <label className="sel"><span className="sr-only">{t('c.sort')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label={t('c.sort')}><option value="newest">{t('c.newest')}</option><option value="nearest">{t('c.nearest')}</option><option value="needed">{t('c.mostNeeded')}</option></select></label>
        </div>
        {tab === 'offered' && (
          <div className="seg icon-seg" role="group" aria-label={t('disc.view')}>
            <button aria-pressed={view === 'grid'} onClick={() => setViewKeep('grid')} title={t('disc.grid')}><Icon name="grid" size={18} /><span className="sr-only">{t('disc.grid')}</span></button>
            <button aria-pressed={view === 'list'} onClick={() => setViewKeep('list')} title={t('disc.list')}><Icon name="list" size={18} /><span className="sr-only">{t('disc.list')}</span></button>
          </div>
        )}
      </div>

      <div className="disc-status">
        <a href="#/pulse" className="pulse-entry"><Icon name="spark" size={16}/>{lang==='es'?'¿Qué puedo ofrecer?':'What could I offer?'}</a>
        <p className="muted" style={{ margin: 0 }} aria-live="polite">{t('disc.results', { n: count })}</p>
        {fnFilter && <span className="tag brand">{fnLabel(lang, fnFilter)}<button className="tag-x" onClick={() => setFnFilter('')} aria-label={`${t('c.remove')} ${fnLabel(lang, fnFilter)}`}><Icon name="x" size={12} /></button></span>}
        {filtersOn && <button className="ghost small-btn" onClick={clearAll}>{t('disc.clear')}</button>}
         {suggested && <a className="btn primary small-btn" href={`#/give?kind=${suggested.id}`}>{t('nav.give')} · {suggested.label[lang]} →</a>}
        <span className="grow" />
        {tab==='offered' && <label className="check small"><input type="checkbox" checked={completeOnly} onChange={e=>setCompleteOnly(e.target.checked)}/>{lang==='es'?'En planes con todas las necesidades cubiertas':'In fully matched plans'}</label>}
        {tab === 'offered' && <label className="check small" style={{ margin: 0 }}><input type="checkbox" checked={showUnavailable} onChange={(e) => setShowUnavailable(e.target.checked)} />{t('disc.showUnavailable', { n: hiddenCount })}</label>}
        <button className="ghost small-btn" onClick={saveSearch}>☆ {t('disc.save')}</button>
      </div>
      {state.savedSearches.length > 0 && (
        <div className="btn-row" style={{ marginBottom: '1rem' }} aria-label={t('disc.saved')}>
          <span className="muted small">{t('disc.saved')}:</span>
          {state.savedSearches.map((s) => (
            <span key={s.id} className="tag" style={{ gap: '.4rem' }}>
              <button className="ghost small-btn" style={{ minHeight: 26, padding: '0 .2rem' }} onClick={() => { setCompleteOnly(!!s.completeOnly); setTab(s.tab ?? "offered"); setFnFilter(s.fn ?? ""); setQuery(s.query); setCategory(s.category); setZone(s.zone); setMode(s.mode); }}>{s.name}</button>
              <button className="ghost small-btn" style={{ minHeight: 26, padding: '0 .2rem' }} aria-label={`${t('c.remove')} ${s.name}`} onClick={() => dispatch({ type: 'remove-search', id: s.id })}>✕</button>
            </span>
          ))}
        </div>
      )}

      {count === 0 && (
        <div className="empty-state">
          <Icon name="search" size={40} />
          <h2>{t('disc.emptyTitle')}</h2>
          <p className="muted">{t('disc.noResults')}</p>
          <div className="btn-row" style={{ justifyContent: 'center' }}>
            {filtersOn && <button onClick={clearAll}>{t('disc.clear')}</button>}
            <a className="btn primary" href="#/request">{t('nav.request')}</a>
          </div>
        </div>
      )}

      {tab === 'offered' && count > 0 && (
        <ul className={view === 'grid' ? 'item-grid' : 'item-list'} aria-label={t('disc.offered')}>
          {listings.map((l) => renderItem({l,compact:view==='list',promised:promised.get(l.id) ?? 0,proposed:proposedUnits.get(l.id) ?? 0,km:dist(l.zone)}))}
        </ul>
      )}
      {tab === 'needed' && count > 0 && (
        <ul className="need-grid" aria-label={t('disc.needed')}>
          {goals.map((g) => renderNeed(g))}
        </ul>
      )}
    </div>
  );

  function renderNeed(goal: Goal) {
    const p = gp.get(goal.id)!;
    const owner = participant(c, goal.requesterId);
    const lockedUnits = plan.allocations.filter((a) => a.goalId === goal.id && a.state !== 'proposed').reduce((s, a) => s + a.quantity, 0);
    const cats = [...new Set(goal.needs.map((n) => (FN_BY_ID[n.fn]?.category ?? 'household') as CategoryId))];
    return (
      <li key={goal.id} className="need-card">
        <div className="need-icons" aria-hidden="true">
          {cats.slice(0, 4).map((x) => <span key={x} className="cat-dot" style={{ background: CAT_TONE[x].bg, color: CAT_TONE[x].ink }}><Icon name={CAT_ICON[x]} size={18} /></span>)}
        </div>
        <h3><a href={`#/plans/${goal.id}`}>{goal.title}</a></h3>
        <div className="meta"><span>{owner ? pkLabel(lang, owner.kind) : ''}</span><span><Icon name="pin" size={14} /> {zoneName(c, goal.zone)}</span><span>{t('disc.needs', { n: goal.needs.length })}</span></div>
        <p className="small need-list">{goal.needs.map((n) => `${n.quantity}× ${fnLabel(lang, n.fn)}`).join(' · ')}</p>
        <Progress locked={lockedUnits} proposed={p.unitsMatched - lockedUnits} total={p.unitsNeeded} label={t('plans.progress', { a: p.unitsMatched, b: p.unitsNeeded })} />
        <p className="small muted" style={{ margin: '.35rem 0 0' }}>{t('disc.matched', { a: p.needsMet, b: p.needs })}</p>
      </li>
    );
  }

  // Keep anchors mounted when the search input loses focus between pointerdown and click.
  function renderItem({ l, compact, promised: pr, proposed, km }: { l: Listing; compact: boolean; promised: number; proposed: number; km: number | null }) {
    const owner = participant(c, l.ownerId);
    const k = KIND_BY_ID[l.kind];
    const cat = catOf(l.kind);
    const free = l.status==='active' ? Math.max(0, l.quantity - pr) : 0;
    const unavailable = !available(l);
    return (
      <li key={l.id} className={`item-card ${compact ? 'compact' : ''} ${unavailable ? 'is-unavailable' : ''}`}>
        <a className="item-media" href={`#/item/${l.id}`} tabIndex={-1} aria-hidden="true">
          {l.photo ? <img src={l.photo} alt="" loading="lazy" /> : <ResourceArt kind={l.kind} category={cat} />}
          {!l.photo && !compact && <span className="media-tag">{t('disc.illustration')}</span>}
          {unavailable && <span className="media-tag dark">{l.status === 'paused' ? t('disc.paused') : t('disc.allPromised')}</span>}
        </a>
        <div className="item-body">
          <div className="item-kicker">{catLabel(lang, cat)} · {l.mode === 'lend' ? t('c.lending', { n: l.lendDays ?? 0 }) : l.mode === 'service' ? t('c.service') : t('c.donate')}</div>
          <h3 className="item-title"><a href={`#/item/${l.id}`}>{l.title}</a></h3>
          <div className="item-facts">
            <span className={`avail ${free === 0 ? 'none' : ''}`}><b>{free}</b> {t('disc.ofAvail', { n: l.quantity })}</span>
            <span>{t(`cond.${l.condition}`)}</span>
            <span title={t('disc.approxDist')}><Icon name="pin" size={14} /> {km !== null && l.zone !== me?.zone ? `~${km.toFixed(1)} km · ` : ''}{zoneName(c, l.zone)}</span>
          </div>
          {!compact && proposed > 0 && <p className="item-note"><Icon name="route" size={14} /> {t('disc.inPlan', { n: proposed })}{completion.has(l.id) && (lang==='es'?' · Plan completo propuesto':' · Full plan proposed')}</p>}
          <div className="item-foot">
            <span className="item-owner">{owner ? displayName(owner.name) : ''}{owner?.verified ? <span className="verified" title={t('c.verified')}><Icon name="check" size={12} strokeWidth={2.6} /></span> : null}</span>
            {l.canDeliver && <span className="tag brand"><Icon name="truck" size={12} /> {t('c.delivers')}</span>}
            {k && k.volume >= 6 && !l.canDeliver && <span className="tag warn">{t('route.volunteer')}</span>}
            {l.synthetic && <span className="tag">{t('c.synthetic')}</span>}
          </div>
        </div>
      </li>
    );
  }
}

/** A full page for one offered item: what it is, whether it is still available, where the plan sends it, and what you can do. */
export function ItemPage({ id }: { id: string }) {
  const { t, lang } = useT();
  const { state, plan, dispatch } = useStore();
  const c = state.community;
  const [reporting, setReporting] = useState(false);
  const listing = c.listings.find((l) => l.id === id && (l.status !== 'removed'));
  if (!listing) return <div className="empty-state"><Icon name="search" size={40} /><h2>{t('item.missing')}</h2><a className="btn primary" href="#/discover">{t('nav.discover')}</a></div>;
  const me = state.settings.actingAs;
  const meP = participant(c, me);
  const owner = participant(c, listing.ownerId);
  const k = KIND_BY_ID[listing.kind];
  const cat = catOf(listing.kind);
  const going = plan.allocations.filter((a) => a.listingId === listing.id);
  const promised = going.filter((a) => LOCKED_STATES.includes(a.state)).reduce((s, a) => s + a.quantity, 0);
  const proposed = going.filter((a) => a.state === 'proposed').reduce((s, a) => s + a.quantity, 0);
  const free = listing.status==='active' ? Math.max(0, listing.quantity - promised) : 0;
  const mine = going.find((a) => a.state === 'proposed' && c.goals.find((g) => g.id === a.goalId)?.requesterId === me);
  const canReserve = !!mine && (!mine.substitute || mine.approved) && stepAllowed(c, mine, 'reserved', me, me === COORDINATOR);
  const others = c.goals.flatMap((g) => g.needs.map((n) => ({ g, n }))).filter(({ g, n }) => g.requesterId !== listing.ownerId && !going.some((a) => a.needId === n.id))
    .map(({ g, n }) => ({ g, n, m: checkMatch(c, n, g, listing) })).filter((x) => x.m.eligible).sort((a, b) => b.m.score - a.m.score).slice(0, 4);
  const km = meP ? zoneDistance(c.zones, meP.zone, listing.zone) : null;
  const reserve = async () => {
    if (!mine) return;
    const r = await dispatch({ type: 'advance', alloc: mine, to: 'reserved', by: me });
    if (r.ok) toast(t('item.reserved')); else toast(errorText(t, r.error));
  };
  return (
    <article className="item-page">
      <a className="back-link" href="#/discover"><Icon name="arrow" size={16} className="flip" /> {t('nav.discover')}</a>
      <div className="item-hero">
        <div className="item-hero-media">
          {listing.photo ? <img src={listing.photo} alt={t('item.photoAlt', { title: listing.title })} /> : <ResourceArt kind={listing.kind} category={cat} />}
          {!listing.photo && <span className="media-tag">{t('disc.illustrationLong')}</span>}
        </div>
        <div className="item-hero-body">
          <div className="item-kicker">{catLabel(lang, cat)} · {kindLabel(lang, listing.kind)}</div>
          <h1>{listing.title}</h1>
          {listing.description && <p className="lede">{listing.description}</p>}
          <div className="avail-meter" role="img" aria-label={t('item.availAria', { free, total: listing.quantity, proposed })}>
            <div className="avail-track">
              <span className="seg-promised" style={{ width: `${(promised / listing.quantity) * 100}%` }} />
              <span className="seg-proposed" style={{ width: `${(Math.min(proposed, free) / listing.quantity) * 100}%` }} />
            </div>
            <div className="avail-legend small">
              <span><i className="sw free" />{t('item.free', { n: free })}</span>
              <span><i className="sw proposed" />{t('item.proposed', { n: proposed })}</span>
              <span><i className="sw promised" />{t('item.promised', { n: promised })}</span>
            </div>
          </div>
          <div className="item-actions">
            {canReserve && <button className="primary big" onClick={() => void reserve()}><Icon name="check" size={18} />{t('item.reserve')}</button>}
            {!canReserve && free > 0 && me !== listing.ownerId && <a className="btn primary big" href={`#/request?kind=${listing.kind}`}><Icon name="hand" size={18} />{t('item.request')}</a>}
            {me === listing.ownerId && <a className="btn big" href="#/org">{t('item.manage')}</a>}
            <a className="btn" href={`#/passport/${listing.id}`}>{t('pp.open')}</a>
            <button className="ghost danger" onClick={() => setReporting(true)}>{t('c.report')}</button>
          </div>
          {canReserve && mine && <p className="small muted">{t('item.reserveHint', { title: c.goals.find((g) => g.id === mine.goalId)?.title ?? '' })}</p>}
          {!canReserve && free > 0 && me !== listing.ownerId && <p className="small muted">{t('item.requestHint')}</p>}
        </div>
      </div>

      <div className="item-grid-2">
        <section className="panel">
          <h2>{t('item.details')}</h2>
          <dl className="kv">
            <dt>{t('c.qty')}</dt><dd>{listing.quantity}</dd>
            {Object.entries(listing.attributes).map(([key, v]) => <Fragment key={key}><dt>{t(`req.${key}`)}</dt><dd>{String(v)}</dd></Fragment>)}
            <dt>{t('c.condition')}</dt><dd>{t(`cond.${listing.condition}`)}</dd>
            <dt>{t('c.area')}</dt><dd>{zoneName(c, listing.zone)}{km !== null && listing.zone !== meP?.zone ? ` · ~${km.toFixed(1)} km ${t('item.fromYou')}` : ''}</dd>
            <dt>{t('c.when')}</dt><dd>{fmtWindows(lang, listing.windows)}</dd>
            <dt>{t('item.delivery')}</dt><dd>{listing.canDeliver ? t('item.delivers', { n: listing.deliveryRangeKm }) : k && k.volume >= 6 ? t('item.needsDriver') : t('item.pickup')}</dd>
            {listing.mode === 'lend' && <><dt>{t('c.lend')}</dt><dd>{t('c.lending', { n: listing.lendDays ?? 0 })}</dd></>}
          </dl>
          <div className="owner-card">
            <span className="avatar" aria-hidden="true">{(owner ? displayName(owner.name) : '?').slice(0, 1)}</span>
            <div><b>{owner ? displayName(owner.name) : ''}</b>{owner?.verified && <span className="verified" title={t('c.verified')}><Icon name="check" size={12} strokeWidth={2.6} /></span>}
              <div className="small muted">{owner ? pkLabel(lang, owner.kind) : ''} · {owner?.verified ? t('c.verified') : t('c.unverified')}</div></div>
          </div>
          {listing.synthetic && <p className="small muted" style={{ marginTop: '.75rem' }}>{t('item.synthetic')}</p>}
        </section>
        <section className="panel">
          <h2>{t('disc.goingTo')}</h2>
          {going.length === 0 ? <p className="muted">{t('disc.noneYet')}</p> : (
            <ul className="plan-uses">{going.map((a) => {
              const g = c.goals.find((x) => x.id === a.goalId)!;
              return <li key={a.id}><a href={`#/plans/${g.id}`}>{g.title}</a><span className="small">{a.quantity}×</span><span className={`state ${a.state}`}>{t(`state.${a.state}`)}</span></li>;
            })}</ul>
          )}
          <p className="small muted">{t('item.planNote')}</p>
          {others.length > 0 && <>
            <h3 style={{ marginTop: '1rem' }}>{t('disc.couldHelp')}</h3>
            <ul className="list">{others.map(({ g, n, m }) => (
              <li key={pairKey(listing.id, n.id)}><a href={`#/plans/${g.id}`}>{g.title}</a> — {n.label}
                <ul className="reasons">{m.reasons.slice(0, 3).map((r, i) => <li key={i}>{reasonText(lang, r)}</li>)}</ul></li>
            ))}</ul>
          </>}
        </section>
      </div>
      <ReportDialog target={reporting ? { type: 'listing', id: listing.id } : null} onClose={() => setReporting(false)} />
    </article>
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
