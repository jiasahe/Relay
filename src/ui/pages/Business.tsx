import { useMemo, useState } from 'react';
import { businessReport, fmtMoney, perUnitCents, recordsCsv, type BusinessReport } from '../../engine/business';
import { CATEGORIES, FN_BY_ID, KINDS } from '../../engine/catalog';
import type { Listing } from '../../engine/types';
import type { BusinessProfile, BusinessSite } from '../../shared/state';
import { download, isOrg, participant, participantName, toast, zoneName } from '../common';
import { errorText } from '../errors';
import { kindLabel, useT } from '../i18n';
import { COORDINATOR, stepAllowed, uid, useStore } from '../store';
import { BulkImport } from './Give';

type Tab = 'overview' | 'stock' | 'pickups' | 'lending' | 'people' | 'records' | 'setup';
const TABS: Tab[] = ['overview', 'stock', 'pickups', 'lending', 'people', 'records', 'setup'];
const DAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAYS_ES = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const EMPTY: BusinessProfile = { sites: [], disposalCentsPerUnit: 0, storageCentsPerUnitMonth: 0, monthsStored: 0, kgPerUnit: 0, updatedAt: 0 };

export function Business() {
  const { t, lang } = useT();
  const { state, plan, dispatch, mode } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const org = participant(c, me);
  const [tab, setTab] = useState<Tab>('overview');
  const profile = state.business?.[me] ?? EMPTY;
  const rep = useMemo(() => (org && isOrg(org) ? businessReport(c, plan, me, profile, state.history) : null), [c, plan, me, profile, state.history, org]);

  if (!org || !isOrg(org) || me === COORDINATOR) {
    const businesses = c.participants.filter((p) => p.kind === 'business');
    return (
      <>
        <div className="page-head enterprise"><a className="btn" href="#/pulse?stock=1">{lang==='es'?'Simular excedentes':'Simulate surplus'} →</a><div><h1>{t('biz.title')}</h1><p className="muted" style={{ maxWidth: '46rem' }}>{t('biz.lede')}</p></div></div>
        <div className="panel"><p>{t('biz.needOrg')}</p>
          {mode === 'demo' && <div className="btn-row">{businesses.map((b) => <button key={b.id} onClick={() => dispatch({ type: 'settings', patch: { actingAs: b.id } })}>{t('biz.openAs', { name: b.name })}</button>)}</div>}
          {mode === 'live' && <a className="btn" href="#/org">{t('biz.createOrg')}</a>}
        </div>
        <FreeNote />
      </>
    );
  }
  const act = async (a: Parameters<typeof dispatch>[0], ok?: string) => { const r = await dispatch(a); if (!r.ok) toast(errorText(t, r.error)); else if (ok) toast(ok); return r; };
  const days = lang === 'es' ? DAYS_ES : DAYS_EN;

  return (
    <>
      <div className="page-head enterprise"><a className="btn" href="#/pulse?stock=1">{lang==='es'?'Simular excedentes':'Simulate surplus'} →</a><div><p className="eyebrow">{t('biz.eyebrow')}</p><h1>{org.name}</h1><p className="muted" style={{ maxWidth: '46rem' }}>{t('biz.lede2')}</p></div>
        {profile.synthetic && <span className="tag">{t('c.synthetic')}</span>}</div>
      <div className="seg biz-tabs" role="tablist" aria-label={t('biz.sections')}>
        {TABS.map((x) => <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? 'on' : ''} onClick={() => setTab(x)}>{t(`biz.tab.${x}`)}</button>)}
      </div>

      {tab === 'overview' && rep && <Overview rep={rep} profile={profile} goSetup={() => setTab('setup')} onConfirm={(a) => act({ type: 'advance', alloc: a, to: 'confirmed', by: me })} />}

      {tab === 'stock' && rep && (
        <>
          <section className="panel">
            <h2 className="h3">{t('biz.stock')}</h2>
            <p className="small muted">{t('biz.stock.help')}</p>
            <div className="table-wrap" tabIndex={0} role="region" aria-label={t('biz.stock')}><table>
              <thead><tr><th>{t('c.what')}</th><th>{t('biz.col.site')}</th><th className="num">{t('biz.col.qty')}</th><th className="num">{t('biz.col.free')}</th><th className="num">{t('biz.col.matched')}</th><th className="num">{t('biz.col.agreed')}</th><th className="num">{t('biz.col.done')}</th><th>{t('biz.col.repeat')}</th><th /></tr></thead>
              <tbody>{rep.stock.map((s) => (
                <tr key={s.listing.id} className={s.listing.status === 'paused' ? 'muted' : undefined}>
                  <td><a href={`#/passport/${s.listing.id}`}>{s.listing.title}</a>{s.listing.status === 'paused' && <span className="tag" style={{ marginLeft: '.3rem' }}>{t('biz.paused')}</span>}</td>
                  <td className="small">{s.listing.site || zoneName(c, s.listing.zone)}</td>
                  <td className="num"><QtyEdit l={s.listing} min={s.agreed + s.done} onSave={(q) => act({ type: 'update-listing', id: s.listing.id, patch: { quantity: q } }, t('biz.saved'))} /></td>
                  <td className="num">{s.free}</td><td className="num">{s.proposed}</td><td className="num">{s.agreed}</td><td className="num">{s.done}</td>
                  <td><select aria-label={t('biz.col.repeat')} value={s.listing.recurring ?? ''} onChange={(e) => act({ type: 'update-listing', id: s.listing.id, patch: { recurring: (e.target.value || undefined) as Listing['recurring'] } })}>
                    <option value="">{t('give.rec.none')}</option><option value="weekly">{t('give.rec.weekly')}</option><option value="monthly">{t('give.rec.monthly')}</option></select></td>
                  <td>{s.listing.status === 'active'
                    ? <button className="small-btn ghost" onClick={() => act({ type: 'update-listing', id: s.listing.id, patch: { status: 'paused' } })}>{t('org.pause')}</button>
                    : <button className="small-btn ghost" onClick={() => act({ type: 'update-listing', id: s.listing.id, patch: { status: 'active' } })}>{t('biz.resume')}</button>}</td>
                </tr>
              ))}</tbody>
            </table></div>
            {rep.recurringDue.length > 0 && (
              <div className="callout" style={{ marginTop: '.75rem' }}>
                <p className="small"><b>{t('biz.renew.title')}</b> {t('biz.renew.help')}</p>
                <ul className="list">{rep.recurringDue.map((l) => <li key={l.id}>{l.title} <button className="small-btn" onClick={() => act({ type: 'add-listing', listing: { ...l, id: uid('l'), createdAt: Date.now(), synthetic: false } }, t('biz.renewed'))}>{t('biz.renew', { n: l.quantity })}</button></li>)}</ul>
              </div>
            )}
          </section>
          <section className="panel" style={{ marginTop: '1rem' }}>
            <h2 className="h3">{t('biz.bulk')}</h2>
            <SiteBulk sites={profile.sites} />
          </section>
        </>
      )}

      {tab === 'pickups' && rep && (
        <section className="panel">
          <h2 className="h3">{t('biz.pickups')}</h2>
          <p className="small muted">{t('biz.pickups.help')}</p>
          {!rep.pickups.length ? <p>{t('biz.pickups.none')}</p> : <ol className="list">{rep.pickups.map((g) => {
            const v = g.transportId ? c.transport.find((x) => x.id === g.transportId) : undefined;
            return (
              <li key={g.key}>
                <div className="row wrap" style={{ gap: '.5rem', alignItems: 'baseline' }}>
                  <b>{g.window ? `${days[g.window.day]} ${g.window.start}:00–${g.window.end}:00` : t('biz.pickups.tbd')}</b>
                  <span className="small">· {t(`biz.route.${g.route}`)}{v ? ` (${v.name}, ${t(`veh.${v.vehicle}`)})` : ''}</span>
                  <span className="small muted">· {g.site || zoneName(c, g.zone)}</span>
                  <span className={`tag ${g.agreed ? 'brand' : ''}`}>{g.agreed ? t('biz.pickups.agreed') : t('biz.pickups.proposed')}</span>
                </div>
                <div className="small">{g.lines.map((l) => `${l.quantity}× ${l.title}`).join(' · ')} — {t('biz.pickups.for', { n: g.requests, items: g.items })}</div>
              </li>
            );
          })}</ol>}
        </section>
      )}

      {tab === 'lending' && rep && <Lending rep={rep} sites={profile.sites} />}

      {tab === 'people' && rep && <People rep={rep} />}

      {tab === 'records' && rep && (
        <section className="panel">
          <h2 className="h3">{t('biz.records')}</h2>
          <p className="callout small">{t('biz.tax')}</p>
          <div className="btn-row" style={{ margin: '.5rem 0' }}>
            <button className="primary" disabled={!rep.records.length} onClick={() => download(`relay-records-${me}.csv`, recordsCsv(rep.records, org.name), 'text/csv')}>{t('biz.records.csv', { n: rep.records.length })}</button>
            <button onClick={() => download(`relay-impact-${me}.csv`, impactCsv(rep, org.name, profile, lang), 'text/csv')}>{t('biz.impact.csv')}</button>
          </div>
          {!rep.records.length ? <p className="small">{t('biz.records.none')}</p> : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label={t('biz.records')}><table className="small">
              <thead><tr><th>{t('biz.col.date')}</th><th>{t('c.what')}</th><th className="num">{t('biz.col.qty')}</th><th>{t('biz.col.status')}</th><th>{t('biz.col.to')}</th></tr></thead>
              <tbody>{rep.records.map((r) => <tr key={r.allocId}><td>{r.date ? new Date(r.date).toLocaleDateString(lang) : '—'}</td><td>{r.item}</td><td className="num">{r.quantity}</td><td>{t(`state.${r.state}`)}</td><td>{r.recipientType === 'household' ? t('biz.household') : r.recipient}</td></tr>)}</tbody>
            </table></div>
          )}
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('biz.history')}</h3>
          <History orgId={me} />
        </section>
      )}

      {tab === 'setup' && <Setup orgId={me} profile={profile} />}
      <FreeNote />
    </>
  );
}

function FreeNote() {
  const { t } = useT();
  return <p className="small muted" style={{ marginTop: '1rem', maxWidth: '50rem' }}>{t('biz.free')}</p>;
}

function Overview({ rep, profile, goSetup, onConfirm }: { rep: BusinessReport; profile: BusinessProfile; goSetup: () => void; onConfirm: (a: import('../../engine/types').Allocation) => Promise<unknown> }) {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const waiting = plan.allocations.filter((a) => a.state === 'reserved' && c.listings.find((l) => l.id === a.listingId)?.ownerId === me && stepAllowed(c, a, 'confirmed', me, false));
  const noCosts = perUnitCents(profile) === 0;
  return (
    <>
      <div className="stats">
        <div className="stat"><b>{rep.units.listed}</b><span>{t('biz.s.listed')}</span></div>
        <div className="stat"><b>{rep.units.proposed}</b><span>{t('biz.s.matched')}</span></div>
        <div className="stat"><b>{rep.units.agreed}</b><span>{t('biz.s.agreed')}</span></div>
        <div className="stat"><b>{rep.units.done}</b><span>{t('biz.s.done')}</span></div>
        <div className="stat"><b>{rep.recipients.households + rep.recipients.organizations}</b><span>{t('biz.s.recipients')}</span></div>
      </div>
      <div className="split" style={{ marginTop: '1rem' }}>
        <section className="panel" aria-labelledby="biz-sav">
          <h2 id="biz-sav" className="h3">{t('biz.savings')}</h2>
          {noCosts ? <p className="small">{t('biz.savings.none')} <button className="linklike" onClick={goSetup}>{t('biz.tab.setup')}</button></p> : <>
            <div className="stats">
              <div className="stat"><b>{fmtMoney(rep.savings.estimated, lang)}</b><span>{t('biz.s.estimated')}</span></div>
              <div className="stat"><b>{fmtMoney(rep.savings.realized, lang)}</b><span>{t('biz.s.realized')}</span></div>
              <div className="stat"><b>{rep.kg.realized} kg</b><span>{t('biz.s.kg', { est: rep.kg.estimated })}</span></div>
            </div>
            <p className="small muted">{t('biz.savings.how', { per: fmtMoney(rep.savings.perUnit, lang) })}</p>
          </>}
        </section>
        <section className="panel" aria-labelledby="biz-wait">
          <h2 id="biz-wait" className="h3">{t('biz.waiting', { n: waiting.length })}</h2>
          {!waiting.length ? <p className="small">{t('biz.waiting.none')}</p> : <>
            <ul className="list">{waiting.map((a) => {
              const l = c.listings.find((x) => x.id === a.listingId)!;
              return <li key={a.id} className="row"><span className="grow">{a.quantity}× {l.title} <span className="small muted">· {t(`biz.route.${a.route}`)}</span></span><button className="small-btn primary" onClick={() => void onConfirm(a)}>{t('biz.confirm')}</button></li>;
            })}</ul>
            <button onClick={async () => { for (const a of waiting) await onConfirm(a); }}>{t('biz.confirmAll', { n: waiting.length })}</button>
          </>}
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('biz.byCat')}</h3>
          {!rep.byCategory.length ? <p className="small muted">{t('biz.byCat.none')}</p> : <ul className="list">{rep.byCategory.map((x) => <li key={x.category}>{CATEGORIES.find((k) => k.id === x.category)?.[lang] ?? x.category}: {t('biz.byCat.row', { done: x.done, agreed: x.agreed })}</li>)}</ul>}
        </section>
      </div>
    </>
  );
}

function QtyEdit({ l, min, onSave }: { l: Listing; min: number; onSave: (q: number) => unknown }) {
  const { t } = useT();
  const [v, setV] = useState(l.quantity);
  return (
    <span className="row" style={{ gap: '.25rem', justifyContent: 'flex-end' }}>
      <input type="number" aria-label={t('biz.col.qty')} min={Math.max(1, min)} max={10000} value={v} onChange={(e) => setV(Number(e.target.value))} style={{ width: '4.5rem' }} />
      {v !== l.quantity && <button className="small-btn" disabled={v < Math.max(1, min)} onClick={() => onSave(v)}>{t('c.save')}</button>}
    </span>
  );
}

function SiteBulk({ sites }: { sites: BusinessSite[] }) {
  const { t } = useT();
  const [site, setSite] = useState(sites[0]?.id ?? '');
  const s = sites.find((x) => x.id === site);
  return (
    <>
      {sites.length > 0 && <div className="field"><label htmlFor="biz-site">{t('biz.bulk.site')}</label>
        <select id="biz-site" value={site} onChange={(e) => setSite(e.target.value)}><option value="">{t('biz.bulk.noSite')}</option>{sites.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
      <BulkImport site={s?.name} zone={s?.zone} />
    </>
  );
}

function Lending({ rep, sites }: { rep: BusinessReport; sites: BusinessSite[] }) {
  const { t, lang } = useT();
  const { state, dispatch } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const equipment = KINDS.filter((k) => ['tools', 'lab', 'electronics', 'facilities', 'office', 'furniture'].includes(FN_CAT(k.fn)));
  const [kind, setKind] = useState(equipment[0]?.id ?? 'tool-kit');
  const [qty, setQty] = useState(1);
  const [days, setDays] = useState(14);
  const [orgsOnly, setOrgsOnly] = useState(true);
  const [site, setSite] = useState(sites[0]?.id ?? '');
  const submit = async () => {
    const s = sites.find((x) => x.id === site);
    const k = KINDS.find((x) => x.id === kind)!;
    const l: Listing = { id: uid('l'), ownerId: me, title: `${k.label[lang]} (${t('biz.lend.loan')})`, description: '', kind, attributes: {}, quantity: qty, condition: 'good', mode: 'lend', lendDays: days,
      zone: s?.zone ?? participant(c, me)!.zone, site: s?.name, windows: [0, 1, 2, 3, 4].map((day) => ({ day, start: 9, end: 17 })), canDeliver: false, deliveryRangeKm: 0,
      restrictions: orgsOnly ? ['organizations-only'] : [], status: 'active', createdAt: Date.now() };
    const r = await dispatch({ type: 'add-listing', listing: l });
    if (!r.ok) toast(errorText(t, r.error)); else toast(t('biz.lend.done'));
  };
  return (
    <div className="split">
      <section className="panel">
        <h2 className="h3">{t('biz.lend')}</h2>
        <p className="small muted">{t('biz.lend.help')}</p>
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="field"><label htmlFor="ln-kind">{t('biz.lend.what')}</label><select id="ln-kind" value={kind} onChange={(e) => setKind(e.target.value)}>{equipment.map((k) => <option key={k.id} value={k.id}>{kindLabel(lang, k.id)}</option>)}</select></div>
          <div className="row wrap" style={{ gap: '.75rem' }}>
            <div className="field"><label htmlFor="ln-qty">{t('biz.col.qty')}</label><input id="ln-qty" type="number" min={1} max={500} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} style={{ width: '5rem' }} /></div>
            <div className="field"><label htmlFor="ln-days">{t('biz.lend.days')}</label><input id="ln-days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value)))} style={{ width: '5rem' }} /></div>
            {sites.length > 0 && <div className="field"><label htmlFor="ln-site">{t('biz.col.site')}</label><select id="ln-site" value={site} onChange={(e) => setSite(e.target.value)}>{sites.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
          </div>
          <label className="check"><input type="checkbox" checked={orgsOnly} onChange={(e) => setOrgsOnly(e.target.checked)} />{t('biz.lend.orgsOnly')}</label>
          <button className="primary" type="submit" style={{ marginTop: '.5rem' }}>{t('biz.lend.submit')}</button>
        </form>
      </section>
      <section className="panel">
        <h2 className="h3">{t('biz.lend.out')}</h2>
        {!rep.lending.lentOut.length ? <p className="small">{t('biz.lend.outNone')}</p> : <ul className="list">{rep.lending.lentOut.map((s) => <li key={s.listing.id}>{s.listing.title} — {t('biz.lend.row', { free: s.free, out: s.agreed + s.done, days: s.listing.lendDays ?? 0 })}</li>)}</ul>}
        <h2 className="h3" style={{ marginTop: '1rem' }}>{t('biz.lend.borrowed')}</h2>
        {!rep.lending.borrowed.length ? <p className="small">{t('biz.lend.borrowedNone')}</p> : <ul className="list">{rep.lending.borrowed.map((a) => { const l = c.listings.find((x) => x.id === a.listingId)!; return <li key={a.id}>{a.quantity}× {l.title} <span className="small muted">· {participantName(c, l.ownerId)} · {t(`state.${a.state}`)}</span></li>; })}</ul>}
        <a className="small" href="#/request">{t('biz.lend.ask')}</a>
      </section>
    </div>
  );
}
const FN_CAT = (fn: string): string => FN_BY_ID[fn]?.category ?? 'other';

function People({ rep }: { rep: BusinessReport }) {
  const { t } = useT();
  const { state, dispatch } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const [hours, setHours] = useState(8);
  const [drive, setDrive] = useState((c.campaigns ?? []).find((k) => k.status === 'active' && k.theme === 'event')?.id ?? '');
  const offer = async () => {
    const z = participant(c, me)!.zone;
    const l: Listing = { id: uid('l'), ownerId: me, title: t('biz.vol.title'), description: '', kind: 'event-volunteer', attributes: {}, quantity: hours, condition: 'good', mode: 'service', zone: z,
      windows: [{ day: 5, start: 9, end: 13 }, ...[0, 1, 2, 3, 4].map((day) => ({ day, start: 12, end: 17 }))], canDeliver: false, deliveryRangeKm: 10, restrictions: [], status: 'active', createdAt: Date.now(), campaignId: drive || undefined };
    const r = await dispatch({ type: 'add-listing', listing: l });
    if (!r.ok) toast(errorText(t, r.error)); else toast(t('biz.vol.done'));
  };
  return (
    <section className="panel">
      <h2 className="h3">{t('biz.vol')}</h2>
      <div className="stats">
        <div className="stat"><b>{rep.volunteering.hoursOffered}</b><span>{t('biz.vol.offered')}</span></div>
        <div className="stat"><b>{rep.volunteering.hoursMatched}</b><span>{t('biz.vol.matched')}</span></div>
        <div className="stat"><b>{rep.volunteering.hoursDone}</b><span>{t('biz.vol.done2')}</span></div>
      </div>
      <form className="row wrap" style={{ gap: '.75rem', alignItems: 'end', marginTop: '.75rem' }} onSubmit={(e) => { e.preventDefault(); void offer(); }}>
        <div className="field"><label htmlFor="bv-h">{t('biz.vol.hours')}</label><input id="bv-h" type="number" min={1} max={500} value={hours} onChange={(e) => setHours(Math.max(1, Number(e.target.value)))} style={{ width: '6rem' }} /></div>
        <div className="field"><label htmlFor="bv-d">{t('biz.vol.drive')}</label><select id="bv-d" value={drive} onChange={(e) => setDrive(e.target.value)}><option value="">{t('biz.vol.anyDrive')}</option>{(c.campaigns ?? []).filter((k) => k.status === 'active').map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}</select></div>
        <button className="primary" type="submit">{t('biz.vol.submit')}</button>
      </form>
      <p className="small muted">{t('biz.vol.help')} <a href="#/volunteer">{t('nav.volunteer')}</a></p>
    </section>
  );
}

function History({ orgId }: { orgId: string }) {
  const { t, lang } = useT();
  const { state } = useStore();
  const c = state.community;
  const mine = new Set(c.listings.filter((l) => l.ownerId === orgId).map((l) => l.id));
  const rows = state.locked.filter((a) => mine.has(a.listingId)).flatMap((a) => (state.history[a.id] ?? []).map((h) => ({ a, h })))
    .sort((x, y) => y.h.at - x.h.at).slice(0, 40);
  if (!rows.length) return <p className="small">{t('biz.history.none')}</p>;
  return <ul className="list small">{rows.map(({ a, h }, i) => { const l = c.listings.find((x) => x.id === a.listingId)!; return <li key={a.id + i}>{new Date(h.at).toLocaleString(lang)} — {a.quantity}× {l.title}: <b>{t(`state.${h.state}`)}</b></li>; })}</ul>;
}

function Setup({ orgId, profile }: { orgId: string; profile: BusinessProfile }) {
  const { t, lang } = useT();
  const { state, dispatch } = useStore();
  const c = state.community;
  const [sites, setSites] = useState<BusinessSite[]>(profile.sites);
  const cents = (s: string) => Math.round((Number(s.replace(',', '.')) || 0) * 100);
  const [disp, setDisp] = useState((profile.disposalCentsPerUnit / 100).toFixed(2));
  const [stor, setStor] = useState((profile.storageCentsPerUnitMonth / 100).toFixed(2));
  const [months, setMonths] = useState(profile.monthsStored);
  const [kg, setKg] = useState(profile.kgPerUnit);
  const save = async () => {
    const p: BusinessProfile = { sites: sites.filter((s) => s.name.trim().length >= 2), disposalCentsPerUnit: cents(disp), storageCentsPerUnitMonth: cents(stor), monthsStored: months, kgPerUnit: kg, updatedAt: Date.now() };
    const r = await dispatch({ type: 'set-business', orgId, profile: p });
    if (!r.ok) toast(errorText(t, r.error)); else toast(t('biz.saved'));
  };
  const per = cents(disp) + cents(stor) * months;
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2 className="h3">{t('biz.sites')}</h2>
      <p className="small muted">{t('biz.sites.help')}</p>
      {sites.map((s, i) => (
        <div className="row wrap" key={s.id} style={{ gap: '.5rem', alignItems: 'end' }}>
          <div className="field"><label htmlFor={`st-n-${i}`}>{t('biz.site.name')}</label><input id={`st-n-${i}`} value={s.name} maxLength={60} onChange={(e) => setSites((x) => x.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} /></div>
          <div className="field"><label htmlFor={`st-z-${i}`}>{t('biz.site.zone')}</label><select id={`st-z-${i}`} value={s.zone} onChange={(e) => setSites((x) => x.map((y, j) => (j === i ? { ...y, zone: e.target.value } : y)))}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
          <button type="button" className="ghost small-btn" onClick={() => setSites((x) => x.filter((_, j) => j !== i))}>{t('biz.site.remove')}</button>
        </div>
      ))}
      <button type="button" className="small-btn" disabled={sites.length >= 20} onClick={() => setSites((x) => [...x, { id: `site-${Date.now().toString(36)}`, name: '', zone: c.zones[0]!.id }])}>{t('biz.site.add')}</button>

      <h2 className="h3" style={{ marginTop: '1.25rem' }}>{t('biz.costs')}</h2>
      <p className="small muted">{t('biz.costs.help')}</p>
      <div className="grid2">
        <div className="field"><label htmlFor="bc-d">{t('biz.cost.disposal')}</label><input id="bc-d" inputMode="decimal" value={disp} onChange={(e) => setDisp(e.target.value)} /></div>
        <div className="field"><label htmlFor="bc-s">{t('biz.cost.storage')}</label><input id="bc-s" inputMode="decimal" value={stor} onChange={(e) => setStor(e.target.value)} /></div>
        <div className="field"><label htmlFor="bc-m">{t('biz.cost.months')}</label><input id="bc-m" type="number" min={0} max={60} value={months} onChange={(e) => setMonths(Math.max(0, Number(e.target.value)))} /></div>
        <div className="field"><label htmlFor="bc-k">{t('biz.cost.kg')}</label><input id="bc-k" type="number" min={0} max={5000} step={0.1} value={kg} onChange={(e) => setKg(Math.max(0, Number(e.target.value)))} /></div>
      </div>
      <p className="small">{t('biz.cost.per', { per: fmtMoney(per, lang) })}</p>
      <p className="small muted">{t('biz.cost.private')}</p>
      <button className="primary" type="submit">{t('c.save')}</button>
    </form>
  );
}

function impactCsv(rep: BusinessReport, org: string, p: BusinessProfile, lang: string): string {
  const rows = [
    `# Relay impact summary for ${org}. Generated ${new Date().toISOString().slice(0, 10)}.`,
    '# Savings are estimates from your own cost inputs, not accounting figures. No tax treatment is implied.',
    'measure,value',
    `units_listed,${rep.units.listed}`, `units_matched_proposed,${rep.units.proposed}`, `units_agreed,${rep.units.agreed}`, `units_handed_over,${rep.units.done}`,
    `recipients_households,${rep.recipients.households}`, `recipients_organizations,${rep.recipients.organizations}`,
    `estimated_avoided_cost_usd,${(rep.savings.estimated / 100).toFixed(2)}`, `realized_avoided_cost_usd,${(rep.savings.realized / 100).toFixed(2)}`,
    `estimated_kg_diverted,${rep.kg.estimated}`, `realized_kg_diverted,${rep.kg.realized}`,
    `volunteer_hours_offered,${rep.volunteering.hoursOffered}`, `volunteer_hours_completed,${rep.volunteering.hoursDone}`,
    `cost_inputs_per_unit_usd,${(perUnitCents(p) / 100).toFixed(2)}`,
    ...rep.byCategory.map((x) => `handed_over_${x.category},${x.done}`),
  ];
  void lang;
  return rows.join('\n');
}
