import { ResourceArt } from '../ResourceArt';
import { Icon } from '../icons';
import { useMemo, useState } from 'react';
import { campaignProgress, campaignWhatIfs, type CampaignProgress } from '../../engine/campaign';
import { FN_BY_ID, KIND_BY_ID, KINDS, type CategoryId } from '../../engine/catalog';
import type { Campaign, CampaignTheme, Goal, Need } from '../../engine/types';
import { go, isOrg, participant, participantName, Progress, toast, zoneName } from '../common';
import { errorText } from '../errors';
import { fnLabel, kindLabel, unmetLabel, useT } from '../i18n';
import { COORDINATOR, uid, useStore } from '../store';

/** Restrained seasonal mark: a small evergreen sprig with warm lights. No religious symbols. */
export function SeasonMark({ theme, size = 44 }: { theme: CampaignTheme; size?: number }) {
  if (theme === 'winter') return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="season-mark">
      <path d="M24 6v36" stroke="#2f5d46" strokeWidth="2" strokeLinecap="round" />
      {[12, 19, 26, 33].map((y, i) => <g key={y}><path d={`M24 ${y}l${-9 + i} ${6 - i * 0.5}`} stroke="#2f5d46" strokeWidth="2" strokeLinecap="round" /><path d={`M24 ${y}l${9 - i} ${6 - i * 0.5}`} stroke="#2f5d46" strokeWidth="2" strokeLinecap="round" /></g>)}
      <circle cx="16" cy="20" r="1.8" fill="#c98a2b" /><circle cx="31" cy="27" r="1.8" fill="#c98a2b" /><circle cx="19" cy="35" r="1.8" fill="#c98a2b" />
    </svg>
  );
  const glyph: Record<CampaignTheme, string> = { winter: '', school: '✎', relief: '✚', event: '◎', general: '◇' };
  return <span className={`season-glyph theme-${theme}`} aria-hidden="true" style={{ width: size, height: size }}>{glyph[theme]}</span>;
}

function pct(n: number, d: number) { return d ? Math.round((100 * n) / d) : 0; }

export function useCampaigns() {
  const { state, plan } = useStore();
  return useMemo(() => (state.community.campaigns ?? []).map((k) => campaignProgress(state.community, plan, k.id, state.now)).filter((x): x is CampaignProgress => !!x),
    [state.community, plan, state.now]);
}

/** Homepage banner: shown only while at least one winter drive is active; numbers come from the plan. */
export function SeasonBanner() {
  const { t } = useT();
  const active = useCampaigns().filter((p) => p.campaign.status === 'active');
  if (!active.some((p) => p.campaign.theme === 'winter')) return null;
  const all = active;
  const needed = all.reduce((s, p) => s + p.units.needed, 0), proposed = all.reduce((s, p) => s + p.units.proposed, 0), agreed = all.reduce((s, p) => s + p.units.agreed, 0);
  return (
    <section className="season-banner" aria-labelledby="season-h">
      <SeasonMark theme="winter" size={52} />
      <div className="grow">
        <h2 id="season-h">{t('camp.banner.title')}</h2>
        <p>{t('camp.banner.text', { n: all.length })}</p>
        <Progress locked={agreed} proposed={proposed - agreed} total={needed} label={t('camp.progress.aria', { agreed, proposed, needed })} />
        <p className="small muted">{t('camp.banner.stats', { agreed, proposed, needed })}</p>
      </div>
      <a className="btn primary" href="#/campaigns">{t('camp.banner.cta')}</a>
    </section>
  );
}

export function Campaigns() {
  const { t } = useT();
  const { state } = useStore();
  const all = useCampaigns();
  const me = participant(state.community, state.settings.actingAs);
  const canCreate = state.settings.actingAs === COORDINATOR || isOrg(me);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <div className="page-head"><div><h1>{t('camp.title')}</h1><p className="muted">{t('camp.lede')}</p></div>
        {canCreate && <button className="primary" onClick={() => setCreating((x) => !x)}>{t('camp.new')}</button>}</div>
      {creating && <CreateCampaign onDone={() => setCreating(false)} />}
      {!all.length && <div className="empty"><p>{t('camp.none')}</p></div>}
      <div className="camp-grid">
        {all.map((p) => <CampaignCard key={p.campaign.id} p={p} />)}
      </div>
      <p className="small muted" style={{ marginTop: '1rem' }}>{t('camp.howComputed')}</p>
    </>
  );
}

function CampaignCard({ p }: { p: CampaignProgress }) {
  const { t, lang } = useT();
  const { state } = useStore();
  const k = p.campaign;
  return (
    <article className={`panel camp-card theme-${k.theme}`}>
      <a className="camp-band" href={`#/campaigns/${k.id}`} tabIndex={-1} aria-hidden="true">
        <ResourceArt kind={KINDS.find(kind=>kind.fn===p.lines[0]?.fn)?.id ?? ''} category={(FN_BY_ID[p.lines[0]?.fn ?? '']?.category ?? 'household') as CategoryId} />
        <span className="camp-band-mark"><SeasonMark theme={k.theme} /></span>
      </a>
      <div>
        <h2 className="camp-title"><a href={`#/campaigns/${k.id}`}>{k.title}</a></h2>
        <div className="meta"><span>{participantName(state.community, k.organizerId)}</span><span>{zoneName(state.community, k.zone)}</span>
          <span>{k.status === 'closed' ? t('camp.closed') : t('camp.daysLeft', { n: p.daysLeft })}</span>{k.synthetic && <span className="tag">{t('c.synthetic')}</span>}</div>
      </div>
      <div className="camp-big"><b>{Math.round((p.units.proposed / Math.max(1, p.units.needed)) * 100)}%</b><span>{t('camp.big', { proposed: p.units.proposed, needed: p.units.needed, agreed: p.units.agreed })}</span></div>
      <Progress locked={p.units.agreed} proposed={p.units.proposed - p.units.agreed} total={p.units.needed} label={t('camp.progress.aria', { agreed: p.units.agreed, proposed: p.units.proposed, needed: p.units.needed })} />
      <ul className="camp-lines">{p.lines.slice(0, 3).map((l) => (
        <li key={l.fn}><span>{fnLabel(lang, l.fn)}</span><span className="camp-line-bar" aria-hidden="true"><span style={{ width: `${(Math.min(l.proposed, l.needed) / Math.max(1, l.needed)) * 100}%` }} /></span><span className="mono small">{l.proposed}/{l.needed}</span></li>
      ))}</ul>
      <div className="btn-row camp-actions">{k.status === 'active' && <a className="btn primary" href={`#/give?campaign=${k.id}`}><Icon name="gift" size={16} /> {t('camp.give')}</a>}<a className="btn" href={`#/campaigns/${k.id}`}>{t('camp.open')}</a></div>
    </article>
  );
}

export function CampaignPage({ id }: { id: string }) {
  const { t, lang } = useT();
  const { state, plan, dispatch, mode } = useStore();
  const c = state.community;
  const p = useMemo(() => campaignProgress(c, plan, id, state.now), [c, plan, id, state.now]);
  const [whatIfs, setWhatIfs] = useState<ReturnType<typeof campaignWhatIfs> | null>(null);
  const [busy, setBusy] = useState(false);
  if (!p) return <div className="empty"><p>{t('camp.notFound')}</p><a href="#/campaigns">{t('camp.title')}</a></div>;
  const k = p.campaign;
  const goals = c.goals.filter((g) => g.campaignId === id);
  const pledges = c.listings.filter((l) => l.campaignId === id && l.status === 'active');
  const me = state.settings.actingAs;
  const isOrganizer = me === k.organizerId || me === COORDINATOR;
  const remainingUnits = p.units.needed - p.units.proposed;
  const runWhatIf = () => { setBusy(true); setTimeout(() => { setWhatIfs(campaignWhatIfs(c, plan, id, { policy: state.settings.policy })); setBusy(false); }, 10); };
  const whatIfText = (w: NonNullable<typeof whatIfs>[number]) => {
    if (w.code === 'supply') return t('camp.wi.supply', { units: w.p.units ?? 0, kind: kindLabel(lang, String(w.p.kind)), attrs: w.p.attrs ? ` (${w.p.attrs})` : '' });
    if (w.code === 'vol-weekday') return t('camp.wi.volWeekday', { vehicle: t(`veh.${w.p.vehicle}`) });
    if (w.code === 'vol-weekend') return t('camp.wi.volWeekend');
    return t('camp.wi.window');
  };
  return (
    <>
      <p><a href="#/campaigns">← {t('camp.title')}</a></p>
      <div className={`page-head camp-head theme-${k.theme}`}>
        <div className="row" style={{ gap: '.9rem', alignItems: 'flex-start' }}>
          <SeasonMark theme={k.theme} size={56} />
          <div>
            <h1>{k.title}</h1>
            <div className="meta"><span>{participantName(c, k.organizerId)}</span><span>{zoneName(c, k.zone)}</span>
              <span>{new Date(k.startsAt).toLocaleDateString(lang)} – {new Date(k.endsAt).toLocaleDateString(lang)}</span>{k.synthetic && <span className="tag">{t('c.synthetic')}</span>}</div>
            <p style={{ maxWidth: '46rem' }}>{k.description}</p>
          </div>
        </div>
        <div className="btn-row">
          {k.status === 'active' && <a className="btn primary" href={`#/give?campaign=${k.id}`}>{t('camp.give')}</a>}
          {k.status === 'active' && k.openToRequests && <a className="btn" href={`#/request?campaign=${k.id}`}>{t('camp.ask')}</a>}
          {isOrganizer && <button onClick={async () => { const r = await dispatch({ type: 'update-campaign', id: k.id, patch: { status: k.status === 'active' ? 'closed' : 'active' } }); if (!r.ok) toast(errorText(t, r.error)); }}>{k.status === 'active' ? t('camp.close') : t('camp.reopen')}</button>}
        </div>
      </div>

      <section className="panel" aria-labelledby="cp-progress">
        <h2 id="cp-progress" className="h3">{t('camp.progress')}</h2>
        <Progress locked={p.units.agreed} proposed={p.units.proposed - p.units.agreed} total={p.units.needed} label={t('camp.progress.aria', { agreed: p.units.agreed, proposed: p.units.proposed, needed: p.units.needed })} />
        <div className="stats" style={{ marginTop: '.75rem' }}>
          <div className="stat"><b>{pct(p.units.done, p.units.needed)}%</b><span>{t('camp.s.done')}</span></div>
          <div className="stat"><b>{pct(p.units.agreed, p.units.needed)}%</b><span>{t('camp.s.agreed')}</span></div>
          <div className="stat"><b>{pct(p.units.proposed, p.units.needed)}%</b><span>{t('camp.s.ifConfirmed')}</span></div>
          <div className="stat"><b>{p.donors}</b><span>{t('camp.s.donors')}</span></div>
          <div className="stat"><b>{p.daysLeft}</b><span>{t('camp.s.daysLeft')}</span></div>
        </div>
        <p className="small muted">{t('camp.s.note')}</p>
      </section>

      <div className="split" style={{ marginTop: '1rem' }}>
        <section className="panel" aria-labelledby="cp-needs">
          <h2 id="cp-needs" className="h3">{t('camp.needs')}</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label={t('camp.needs')}><table>
            <thead><tr><th>{t('c.what')}</th><th className="num">{t('camp.col.needed')}</th><th className="num">{t('camp.col.matched')}</th><th className="num">{t('camp.col.agreed')}</th><th>{t('camp.col.why')}</th></tr></thead>
            <tbody>{p.lines.map((l) => (
              <tr key={l.fn}><td>{fnLabel(lang, l.fn)}</td><td className="num">{l.needed}</td><td className="num">{l.proposed}</td><td className="num">{l.agreed}</td>
                <td className="small">{l.proposed >= l.needed ? '✓' : l.reasons.map((r) => unmetLabel(lang, r)).join('; ') || '—'}</td></tr>
            ))}</tbody>
          </table></div>
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('camp.transport')}</h3>
          <p className="small">{t('camp.transport.text', { vol: p.transport.byVolunteer, donor: p.transport.byDonor, pickup: p.transport.byPickup })}</p>
          {p.transport.blockedByTransport > 0 && <p className="callout warn small">{t('camp.transport.blocked', { n: p.transport.blockedByTransport })} <a href="#/volunteer">{t('nav.volunteer')}</a></p>}
        </section>
        <section className="panel" aria-labelledby="cp-help">
          <h2 id="cp-help" className="h3">{t('camp.whatHelps')}</h2>
          {remainingUnits <= 0 ? <p>{t('camp.allMatched')}</p> : <>
            <p className="small muted">{t('camp.whatHelps.help')}</p>
            <button onClick={runWhatIf} disabled={busy}>{busy ? t('c.working') : t('camp.whatHelps.run')}</button>
            {whatIfs && (whatIfs.length ? <ol className="list" style={{ marginTop: '.6rem' }}>{whatIfs.slice(0, 5).map((w) => <li key={w.id}>{whatIfText(w)} → <b>{t('camp.wi.gain', { n: w.unitsGain })}</b></li>)}</ol>
              : <p className="small" style={{ marginTop: '.6rem' }}>{t('camp.wi.none')}</p>)}
          </>}
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('camp.requests')} ({goals.length})</h3>
          <ul className="list">{goals.map((g) => <li key={g.id}><a href={`#/plans/${g.id}`}>{g.title}</a> <span className="small muted">· {participantName(c, g.requesterId)}</span></li>)}</ul>
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('camp.pledges')} ({pledges.length})</h3>
          <ul className="list">{pledges.map((l) => <li key={l.id}>{l.quantity}× {l.custom?.label ?? kindLabel(lang, l.kind)} <span className="small muted">· {participantName(c, l.ownerId)}</span></li>)}</ul>
          {mode === 'demo' && <p className="small muted">{t('camp.demoNote')}</p>}
        </section>
      </div>
    </>
  );
}

// ---------- create, from a reusable template ----------
interface Template { id: string; theme: CampaignTheme; needs: Array<[string, number, string?]> }
const TEMPLATES: Template[] = [
  { id: 'winter-clothing', theme: 'winter', needs: [['coat', 20, 'winter-coat'], ['warm-layers', 20], ['bedding', 10, 'blanket']] },
  { id: 'toys-books', theme: 'winter', needs: [['toys', 30], ['books', 40]] },
  { id: 'meals', theme: 'winter', needs: [['meal', 25], ['event-help', 6]] },
  { id: 'essentials', theme: 'winter', needs: [['hygiene', 20], ['bedding', 10], ['kitchen', 5]] },
  { id: 'back-to-school', theme: 'school', needs: [['school-kit', 30], ['backpack', 30], ['computing', 5]] },
  { id: 'relief', theme: 'relief', needs: [['bedding', 30], ['hygiene', 30], ['food-box', 30], ['sleeping', 5]] },
  { id: 'event', theme: 'event', needs: [['event-help', 20], ['seating', 30]] },
];

function CreateCampaign({ onDone }: { onDone: () => void }) {
  const { t, lang } = useT();
  const { state, dispatch } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const [tpl, setTpl] = useState<Template>(TEMPLATES[0]!);
  const [title, setTitle] = useState(t(`camp.tpl.${TEMPLATES[0]!.id}`));
  const [desc, setDesc] = useState('');
  const [zone, setZone] = useState(participant(c, me)?.zone ?? c.zones[0]!.id);
  const [weeks, setWeeks] = useState(3);
  const [open, setOpen] = useState(true);
  const [qty, setQty] = useState<number[]>(TEMPLATES[0]!.needs.map((n) => n[1]));
  const [busy, setBusy] = useState(false);
  const pick = (x: Template) => { setTpl(x); setTitle(t(`camp.tpl.${x.id}`)); setQty(x.needs.map((n) => n[1])); };
  const submit = async () => {
    setBusy(true);
    const now = Date.now();
    const campaign: Campaign = { id: uid('camp'), organizerId: me, title: title.trim(), description: desc.trim(), theme: tpl.theme, zone, startsAt: now, endsAt: now + weeks * 7 * 864e5, status: 'active', createdAt: now, openToRequests: open };
    const r = await dispatch({ type: 'add-campaign', campaign });
    if (!r.ok) { setBusy(false); toast(errorText(t, r.error)); return; }
    const cid = typeof r.result === 'string' ? r.result : campaign.id;
    const gid = uid('goal');
    const needs: Need[] = tpl.needs.map(([fn, , kind], i) => ({ id: `${gid}-n${i}`, goalId: gid, fn, kind, label: kind ? KIND_BY_ID[kind]!.label[lang] : FN_BY_ID[fn]!.label[lang], quantity: qty[i] ?? 1, urgency: 2 as const, requires: {}, prefers: {}, acceptSubstitutes: true, dependsOn: [], essential: true })).filter((n) => n.quantity > 0);
    const goal: Goal = { id: gid, requesterId: me, title: title.trim(), text: '', zone, windows: [0, 1, 2, 3, 4].map((day) => ({ day, start: 10, end: 17 })).concat([{ day: 5, start: 9, end: 14 }]), canPickUp: true, pickupRangeKm: 10, needs, createdAt: now, campaignId: cid };
    const g = needs.length ? await dispatch({ type: 'add-goal', goal }) : { ok: true };
    setBusy(false);
    if (!g.ok) { toast(errorText(t, (g as { error?: string }).error)); return; }
    toast(t('camp.created'));
    onDone();
    go(`/campaigns/${cid}`);
  };
  return (
    <form className="panel" style={{ marginBottom: '1rem' }} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h2 className="h3">{t('camp.new')}</h2>
      <fieldset className="chips"><legend>{t('camp.template')}</legend>
        {TEMPLATES.map((x) => <label key={x.id} className="chip"><input type="radio" name="tpl" checked={tpl.id === x.id} onChange={() => pick(x)} />{t(`camp.tpl.${x.id}`)}</label>)}
      </fieldset>
      <div className="grid2">
        <div className="field"><label htmlFor="cc-title">{t('camp.f.title')}</label><input id="cc-title" required minLength={3} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="field"><label htmlFor="cc-zone">{t('camp.f.zone')}</label><select id="cc-zone" value={zone} onChange={(e) => setZone(e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor="cc-desc">{t('camp.f.desc')}</label><textarea id="cc-desc" maxLength={1500} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('camp.f.desc.ph')} /></div>
      <fieldset><legend>{t('camp.f.goal')}</legend>
        <div className="grid3">{tpl.needs.map(([fn, , kind], i) => (
          <div className="field" key={fn + i}><label htmlFor={`cc-q-${i}`}>{kind ? kindLabel(lang, kind) : fnLabel(lang, fn)}</label>
            <input id={`cc-q-${i}`} type="number" min={0} max={10000} value={qty[i] ?? 0} onChange={(e) => setQty((q) => q.map((x, j) => (j === i ? Math.max(0, Number(e.target.value)) : x)))} /></div>
        ))}</div>
        <p className="hint">{t('camp.f.goal.help')}</p>
      </fieldset>
      <div className="row wrap" style={{ gap: '1rem', alignItems: 'end' }}>
        <div className="field"><label htmlFor="cc-weeks">{t('camp.f.weeks')}</label><input id="cc-weeks" type="number" min={1} max={26} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} style={{ width: '6rem' }} /></div>
        <label className="check"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />{t('camp.f.open')}</label>
      </div>
      <div className="btn-row" style={{ marginTop: '.6rem' }}><button className="primary" type="submit" disabled={busy || title.trim().length < 3}>{t('camp.f.create')}</button><button type="button" className="ghost" onClick={onDone}>{t('c.cancel')}</button></div>
    </form>
  );
}
