import { errorText } from '../errors';
import { useMemo, useRef, useState } from 'react';
import { FN_BY_ID, KIND_BY_ID, KINDS, kindOf } from '../../engine/catalog';
import { plan as allocate } from '../../engine/allocate';
import { goalProgress } from '../../engine/analytics';
import { proposalsOf } from '../../shared/state';
import { checkMatch } from '../../engine/compat';
import { extractRequest } from '../../engine/extract';
import type { Condition, Listing, ListingMode, Window } from '../../engine/types';
import { findDuplicates, validateListing, type Issue } from '../../engine/validate';
import { participant, toast, useQuery } from '../common';
import { kindLabel, useT } from '../i18n';
import { uid, useStore } from '../store';
import { CameraCapture, FilePick, VoiceButton, cameraSupported, voiceSupported } from '../capture';
import { KindPicker } from '../KindPicker';
import { WindowsEditor, groupsToWindows, type WindowGroup } from './WindowsEditor';

const CONDITIONS: Condition[] = ['new', 'like-new', 'good', 'fair'];

interface Draft {
  title: string; description: string; kind: string; attributes: Record<string, string>; quantity: number; condition: Condition; mode: ListingMode;
  lendDays: number; zone: string; groups: WindowGroup[]; canDeliver: boolean; deliveryRangeKm: number; restrictions: string[]; recurring: boolean; photo?: string;
}

/** Suggest listing fields from a free-text description (same offline reader as requests). */
export function suggestListing(text: string): Partial<Draft> | null {
  const e = extractRequest(text);
  const first = e.needs[0];
  if (!first) return null;
  const t = text.toLowerCase();
  const kind = first.kind ?? KINDS.find((k) => k.fn === first.fn && k.substituteFit === 1)?.id ?? KINDS.find((k) => k.fn === first.fn)?.id;
  if (!kind) return null;
  const attributes: Record<string, string> = {};
  const size = t.match(/\b(youth|adult|kids)[\s-]?(xs|s|m|l|xl|\d{1,2})\b/);
  if (size) attributes.size = `${size[1]}-${size[2]!.toUpperCase().replace(/^(\d+)$/, '$1')}`;
  for (const [k, v] of Object.entries(first.requires)) if (typeof v !== 'boolean') attributes[k] = String(v);
  const condition: Condition = /\bnew in box|brand new|nuevo\b/.test(t) ? 'new' : /like new|como nuevo/.test(t) ? 'like-new' : /\bworn|used|usad/.test(t) ? 'fair' : 'good';
  const mode: ListingMode = KIND_BY_ID[kind]!.volume === 0 ? 'service' : /\b(lend|loan|borrow|prestar|préstamo|prestamo)\b/.test(t) ? 'lend' : 'donate';
  const canDeliver = /\b(can deliver|can drop off|drop off|i deliver|puedo entregar|puedo llevar)\b/.test(t);
  return { kind, quantity: first.quantity, attributes, condition, mode, canDeliver, title: text.split(/[.,\n]/)[0]!.slice(0, 70) };
}

type When = 'flexible' | 'evenings' | 'weekends' | 'custom';
const WHEN_WINDOWS: Record<Exclude<When, 'custom'>, Window[]> = {
  flexible: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: 9, end: 18 })),
  evenings: [0, 1, 2, 3, 4].map((day) => ({ day, start: 17, end: 20 })),
  weekends: [5, 6].map((day) => ({ day, start: 9, end: 17 })),
};
interface Prefs { zone?: string; canDeliver?: boolean; deliveryRangeKm?: number; when?: When }
const PREFS_KEY = 'relay:give-prefs';
const loadPrefs = (): Prefs => { try { return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Prefs; } catch { return {}; } };

interface Draft2 extends Draft {
  custom?: Listing['custom']; photos: string[]; when: When; recurringEvery: '' | 'weekly' | 'monthly';
  details: NonNullable<Listing['details']>;
}

export function Give() {
  const { t, lang } = useT();
  const { state, dispatch, mode, plan:currentPlan } = useStore();
  const c = state.community;
  const me = participant(c, state.settings.actingAs);
  const isOrg = !!me && !['individual', 'family'].includes(me.kind);
  const prefs = useMemo(loadPrefs, []);
  const campaignParam = useQuery().get('campaign') ?? '';
  const campaign = (c.campaigns ?? []).find((k) => k.id === campaignParam && k.status === 'active');
  const [onlyDrive, setOnlyDrive] = useState(true);
  const suggestedId = useQuery().get('kind');
  const suggestion = KINDS.find(k=>k.id===suggestedId);
  const blank = (): Draft2 => ({
    title: '', description: '', kind: '', attributes: {}, quantity: 1, condition: 'good', mode: 'donate', lendDays: 14,
    zone: prefs.zone && c.zones.some((z) => z.id === prefs.zone) ? prefs.zone : me?.zone ?? c.zones[0]!.id,
    groups: [{ days: [5], start: 9, end: 13 }], canDeliver: prefs.canDeliver ?? false, deliveryRangeKm: prefs.deliveryRangeKm ?? 5,
    restrictions: [], recurring: false, photos: [], when: prefs.when ?? 'flexible', recurringEvery: '', details: {},
  });
  const [d, setD] = useState<Draft2>(() => suggestion ? { ...blank(), kind:suggestion.id, mode:suggestion.volume===0?'service':'donate' } : blank());
  const [method, setMethod] = useState<'' | 'camera' | 'text'>('');
  const [describe, setDescribe] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<Issue[]>([]);
  const [warnings, setWarnings] = useState<Issue[]>([]);
  const [published, setPublished] = useState<{ listing: Listing; seconds: number } | null>(null);
  const [dupOf, setDupOf] = useState<Listing | null>(null);
  const [tab, setTab] = useState<'one' | 'bulk'>('one');
  const [busy, setBusy] = useState(false);
  const started = useRef<number | null>(null);
  const begin = () => { if (started.current === null) started.current = Date.now(); };
  const set = <K extends keyof Draft2>(k: K, v: Draft2[K]) => { begin(); setD((x) => ({ ...x, [k]: v })); };

  const kind = kindOf({ kind: d.kind, custom: d.custom });
  const category = kind ? FN_BY_ID[kind.fn]?.category : undefined;
  const isService = !!kind && kind.volume === 0;
  const isFood = category === 'food';
  const isBulky = !!kind && kind.volume >= 6;
  const attrs = kind && !d.custom ? kind.matchAttrs : [];

  const applySuggestion = (text: string) => {
    const s = suggestListing(text);
    if (!s) { setNote(t('give.noSuggest')); return; }
    begin();
    setD((x) => ({ ...x, ...s, custom: undefined, title: '', description: text, attributes: { ...x.attributes, ...(s.attributes ?? {}) } }));
    setNote(t('give.suggested'));
  };

  const toListing = (): Listing => {
    const label = d.custom?.label ?? (kind ? kind.label[lang] : '');
    const windows = d.when === 'custom' ? groupsToWindows(d.groups) : WHEN_WINDOWS[d.when];
    const details = Object.fromEntries(Object.entries(d.details).filter(([, v]) => v !== '' && v !== undefined)) as Listing['details'];
    return {
      id: uid('l'), ownerId: state.settings.actingAs, title: (d.title.trim() || label).slice(0, 80), description: d.description.trim(), kind: d.kind, custom: d.custom,
      attributes: Object.fromEntries(Object.entries(d.attributes).filter(([k, v]) => v !== '' && attrs.includes(k)).map(([k, v]) => [k, /^\d+$/.test(v) ? Number(v) : v])),
      quantity: d.quantity, condition: isService ? 'good' : d.condition, mode: isService ? 'service' : d.mode, lendDays: d.mode === 'lend' ? d.lendDays : undefined, zone: d.zone,
      windows, canDeliver: !isService && d.canDeliver, deliveryRangeKm: !isService && d.canDeliver ? d.deliveryRangeKm : 0,
      restrictions: campaign && onlyDrive ? [...new Set([...d.restrictions, 'campaign-only'])] : d.restrictions, campaignId: campaign?.id, status: 'active', createdAt: Date.now(), photo: d.photos[0], photos: d.photos.length ? d.photos : undefined,
      recurring: d.recurringEvery || undefined, details: details && Object.keys(details).length ? details : undefined,
    };
  };

  const [preview,setPreview]=useState<{draft:Draft2; base:typeof currentPlan; placed:number; gain:number; full:number}|null>(null);
  const previewOffer=()=>{
    const l=toListing();
    const errors=validateListing(l).errors;
    if(errors.length){setErrors(errors);setTimeout(()=>document.getElementById('give-errors')?.focus(),0);return}
    setErrors([]);
    const options={policy:state.settings.policy,locked:state.locked,previous:proposalsOf(currentPlan)};
    const withOffer={...c,listings:[...c.listings,l]};
    const before=goalProgress(c,allocate(c,options));
    const result=allocate(withOffer,options);
    const after=goalProgress(withOffer,result);
    const placed=result.allocations.filter(a=>a.listingId===l.id).reduce((n,a)=>n+a.quantity,0);
    const gain=after.reduce((sum,g,i)=>sum+g.unitsMatched-before[i]!.unitsMatched,0);
    const full=after.filter((g,i)=>g.needsMet===g.needs && before[i]!.needsMet<g.needs).length;
    setPreview({draft:d,base:currentPlan,placed,gain,full});
  };

  const submit = async (force = false) => {
    const l = toListing();
    const v = validateListing(l);
    const errs = [...v.errors];
    if (d.custom && !d.custom.fn) errs.push({ field: 'kind', code: 'custom-fn', message: t('err.custom-fn-invalid') });
    setErrors(errs); setWarnings(v.warnings);
    if (errs.length) { setTimeout(() => document.getElementById('give-errors')?.focus(), 0); return; }
    if (!force) {
      const dup = findDuplicates([...c.listings, l]).find(([a, b]) => a.id === l.id || b.id === l.id);
      if (dup) { setDupOf(dup[0].id === l.id ? dup[1] : dup[0]); return; }
    }
    setBusy(true);
    const r = await dispatch({ type: 'add-listing', listing: l });
    setBusy(false);
    if (!r.ok) { toast(errorText(t, r.error)); return; }
    const id = Array.isArray(r.result) && typeof r.result[0] === 'string' ? r.result[0] : l.id;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ zone: d.zone, canDeliver: d.canDeliver, deliveryRangeKm: d.deliveryRangeKm, when: d.when } satisfies Prefs)); } catch { /* ignore */ }
    const seconds = started.current ? Math.round((Date.now() - started.current) / 1000) : 0;
    setPublished({ listing: { ...l, id }, seconds }); setDupOf(null); setD(blank()); setDescribe(''); setNote(null); setMethod(''); started.current = null;
    toast(t('give.listed'));
  };

  const err = (field: string) => errors.filter((e) => e.field === field || e.field.startsWith(`${field}.`));
  const addPhotos = (urls: string[]) => { begin(); setD((x) => ({ ...x, photos: [...x.photos, ...urls].slice(0, 4) })); };
  const zoneName = c.zones.find((z) => z.id === d.zone)?.name ?? '';

  return (
    <>
      <div className="page-head"><div><h1>{t('give.title')}</h1><p className="muted">{t('give.lede2')}</p></div></div>
      {isOrg && (
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'one'} onClick={() => setTab('one')}>{t('give.one')}</button>
          <button role="tab" aria-selected={tab === 'bulk'} onClick={() => setTab('bulk')}>{t('give.bulk')}</button>
        </div>
      )}
      {tab === 'bulk' && isOrg ? <BulkImport /> : (
        <div className="split">
          <form className="give-form" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
            {campaign && (
              <div className={`callout camp-callout theme-${campaign.theme}`}>
                <b>{t('camp.givingTo', { title: campaign.title })}</b>
                <label className="check"><input type="checkbox" checked={onlyDrive} onChange={(e) => setOnlyDrive(e.target.checked)} />{t('camp.onlyDrive')}</label>
                <a className="small" href="#/give">{t('camp.notDrive')}</a>
              </div>
            )}
            <section className="panel" aria-labelledby="g-start">
              <h2 id="g-start" className="h3">{t('give.start')}</h2>
              <div className="methods">
                {cameraSupported() && <button type="button" className={`method${method === 'camera' ? ' on' : ''}`} aria-pressed={method === 'camera'} onClick={() => { begin(); setMethod(method === 'camera' ? '' : 'camera'); }}>
                  <span className="mi" aria-hidden="true">◉</span><b>{t('give.m.camera')}</b><span className="small muted">{t('give.m.camera.d')}</span></button>}
                <FilePick label={t('give.m.upload')} multiple onFiles={addPhotos} />
                <button type="button" className={`method${method === 'text' ? ' on' : ''}`} aria-pressed={method === 'text'} onClick={() => { begin(); setMethod('text'); setTimeout(() => document.getElementById('describe')?.focus(), 0); }}>
                  <span className="mi" aria-hidden="true">✎</span><b>{t('give.m.text')}</b><span className="small muted">{t('give.m.text.d')}</span></button>
              </div>
              {method === 'camera' && <CameraCapture onPhoto={(u) => addPhotos([u])} onClose={() => setMethod('')} />}
              {d.photos.length > 0 && (
                <div className="photo-row">
                  {d.photos.map((p, i) => (
                    <figure key={i} className="photo-thumb-wrap">
                      <img src={p} alt={t('give.photo.n', { n: i + 1 })} className="photo-thumb" />
                      <button type="button" className="small-btn ghost" onClick={() => setD((x) => ({ ...x, photos: x.photos.filter((_, j) => j !== i) }))}>{t('c.remove')}<span className="sr-only"> {t('give.photo.n', { n: i + 1 })}</span></button>
                    </figure>
                  ))}
                  <p className="hint" style={{ flexBasis: '100%' }}>{t('give.photo.noVision')}</p>
                </div>
              )}
              {method === 'text' && (
                <div className="field" style={{ marginTop: '.75rem' }}>
                  <label htmlFor="describe">{t('give.describe')}</label>
                  <textarea id="describe" value={describe} placeholder={t('give.describe.ph')} onChange={(e) => setDescribe(e.target.value)} style={{ minHeight: '4rem' }} />
                  <div className="btn-row" style={{ marginTop: '.4rem' }}>
                    <button type="button" disabled={!describe.trim()} onClick={() => applySuggestion(describe)}>{t('give.suggest')}</button>
                    <VoiceButton lang={lang} onText={(txt, final) => { setDescribe(txt); if (final && txt) applySuggestion(txt); }} />
                  </div>
                  {voiceSupported() && <p className="hint">{t('voice.privacy')}</p>}
                  {note && <p className="callout plain small" role="status" style={{ marginTop: '.5rem' }}>{note}</p>}
                </div>
              )}
            </section>

            <section className="panel" aria-labelledby="g-basics">
              <h2 id="g-basics" className="h3">{t('give.basics')}</h2>
              {errors.length > 0 && <div id="give-errors" tabIndex={-1} className="callout bad" role="alert"><ul style={{ margin: 0, paddingLeft: '1rem' }}>{errors.map((e, i) => <li key={i}>{t(`verr.${e.code}`) !== `verr.${e.code}` ? t(`verr.${e.code}`) : e.message}</li>)}</ul></div>}
              {warnings.map((w, i) => <p key={i} className="callout warn" role="status">{w.message}</p>)}
              <KindPicker value={{ kind: d.kind, custom: d.custom }} invalid={err('kind').length > 0}
                onChange={(v) => { begin(); setD((x) => ({ ...x, kind: v.kind, custom: v.custom, mode: kindOf(v)?.volume === 0 ? 'service' : x.mode === 'service' ? 'donate' : x.mode })); }} />
              {attrs.length > 0 && <div className="grid3">{attrs.map((a) => (
                <div className="field" key={a}><label htmlFor={`g-a-${a}`}>{t(`give.attr.${a}`)}</label>
                  <input id={`g-a-${a}`} value={d.attributes[a] ?? ''} aria-invalid={err(`attributes.${a}`).length > 0} placeholder={a === 'size' ? t('type.sizeHint') : a === 'grade' ? t('type.gradeHint') : a === 'language' ? t('type.langHint') : a === 'subject' ? t('type.subjectHint') : ''}
                    onChange={(e) => set('attributes', { ...d.attributes, [a]: e.target.value })} /></div>
              ))}</div>}
              <div className="row wrap" style={{ gap: '1rem', alignItems: 'end' }}>
                <div className="field">
                  <span className="label" id="g-qty-l">{isService ? t('give.qty.service') : t('c.qty')}</span>
                  <div className="stepper" role="group" aria-labelledby="g-qty-l">
                    <button type="button" aria-label={t('c.less')} disabled={d.quantity <= 1} onClick={() => set('quantity', Math.max(1, d.quantity - 1))}>−</button>
                    <input id="g-qty" type="number" inputMode="numeric" min={1} max={10000} value={d.quantity} aria-labelledby="g-qty-l" aria-invalid={err('quantity').length > 0} onChange={(e) => set('quantity', Math.max(0, Math.round(Number(e.target.value))))} />
                    <button type="button" aria-label={t('c.more')} onClick={() => set('quantity', Math.min(10000, d.quantity + 1))}>+</button>
                  </div>
                </div>
                {!isService && (
                  <fieldset className="chips"><legend>{t('c.condition')}</legend>
                    {CONDITIONS.map((x) => <label key={x} className="chip"><input type="radio" name="g-cond" checked={d.condition === x} onChange={() => set('condition', x)} />{t(`cond.${x}`)}</label>)}
                  </fieldset>
                )}
              </div>
              {!isService && (
                <fieldset className="chips"><legend>{t('give.howGive')}</legend>
                  <label className="chip"><input type="radio" name="g-mode" checked={d.mode === 'donate'} onChange={() => set('mode', 'donate')} />{t('give.mode.donate')}</label>
                  <label className="chip"><input type="radio" name="g-mode" checked={d.mode === 'lend'} onChange={() => set('mode', 'lend')} />{t('give.mode.lend')}</label>
                </fieldset>
              )}
              {d.mode === 'lend' && !isService && (
                <div className="field" style={{ maxWidth: '16rem' }}><label htmlFor="g-lend">{t('give.lendDays')}</label><input id="g-lend" type="number" min={1} max={365} value={d.lendDays} onChange={(e) => set('lendDays', Number(e.target.value))} />
                  <p className="hint">{t('give.lend.help')}</p></div>
              )}
              {isFood && (
                <fieldset><legend>{t('give.food')}</legend>
                  <div className="grid2">
                    <div className="field"><label htmlFor="g-bb">{t('give.food.bestBefore')}</label><input id="g-bb" type="date" value={d.details.bestBefore ?? ''} onChange={(e) => set('details', { ...d.details, bestBefore: e.target.value })} /></div>
                    <div className="field"><label htmlFor="g-store">{t('give.food.storage')}</label>
                      <select id="g-store" value={d.details.storage ?? ''} onChange={(e) => set('details', { ...d.details, storage: (e.target.value || undefined) as 'shelf' | 'fridge' | 'frozen' | undefined })}>
                        <option value="">—</option><option value="shelf">{t('give.food.shelf')}</option><option value="fridge">{t('give.food.fridge')}</option><option value="frozen">{t('give.food.frozen')}</option></select></div>
                  </div>
                  <label className="check"><input type="checkbox" checked={!!d.details.sealed} onChange={(e) => set('details', { ...d.details, sealed: e.target.checked })} />{t('give.food.sealed')}</label>
                  <div className="field"><label htmlFor="g-allerg">{t('give.food.allergens')} <span className="muted small">({t('c.optional')})</span></label><input id="g-allerg" value={d.details.allergens ?? ''} maxLength={120} onChange={(e) => set('details', { ...d.details, allergens: e.target.value })} /></div>
                  <p className="hint">{t('give.food.note')}</p>
                </fieldset>
              )}
            </section>

            <section className="panel" aria-labelledby="g-handoff">
              <h2 id="g-handoff" className="h3">{isService ? t('give.handoff.service') : t('give.handoff')}</h2>
              <p className="small">{t('give.area', { zone: zoneName })} <label htmlFor="g-zone" className="sr-only">{t('give.where')}</label>
                <select id="g-zone" className="inline-select" value={d.zone} onChange={(e) => set('zone', e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></p>
              <p className="hint">{t('give.where.note')}</p>
              <fieldset className="chips"><legend>{t('give.when2')}</legend>
                {(['flexible', 'evenings', 'weekends', 'custom'] as When[]).map((w) => <label key={w} className="chip"><input type="radio" name="g-when" checked={d.when === w} onChange={() => set('when', w)} />{t(`give.when.${w}`)}</label>)}
              </fieldset>
              {d.when === 'flexible' && <p className="hint">{t('give.when.flexible.help')}</p>}
              {d.when === 'custom' && <><WindowsEditor groups={d.groups} onChange={(g) => set('groups', g)} idPrefix="g" />{err('windows').map((e, i) => <p key={i} className="field-error">{e.message}</p>)}</>}
              {!isService && (
                <div className={isBulky ? 'callout plain' : ''} style={{ marginTop: '.6rem' }}>
                  {isBulky && <p className="small" style={{ marginTop: 0 }}>{t('give.bulky')}</p>}
                  <label className="check"><input type="checkbox" checked={d.canDeliver} onChange={(e) => set('canDeliver', e.target.checked)} />{t('give.deliver')}</label>
                  {d.canDeliver && <div className="field" style={{ maxWidth: '14rem' }}><label htmlFor="g-range">{t('give.range')}</label><input id="g-range" type="number" min={1} max={50} value={d.deliveryRangeKm} onChange={(e) => set('deliveryRangeKm', Number(e.target.value))} /></div>}
                </div>
              )}
            </section>

            <details className="panel advanced">
              <summary>{t('give.advanced')}</summary>
              <div className="field"><label htmlFor="g-title">{t('give.titleF')} <span className="muted small">({t('give.titleAuto')})</span></label><input id="g-title" value={d.title} maxLength={80} onChange={(e) => set('title', e.target.value)} placeholder={d.custom?.label ?? kind?.label[lang] ?? ''} /></div>
              <div className="field"><label htmlFor="g-desc">{t('give.desc')}</label><textarea id="g-desc" value={d.description} onChange={(e) => set('description', e.target.value)} style={{ minHeight: '3.5rem' }} /></div>
              <div className="field"><label htmlFor="g-rec">{t('give.recurring2')}</label>
                <select id="g-rec" value={d.recurringEvery} onChange={(e) => set('recurringEvery', e.target.value as Draft2['recurringEvery'])}><option value="">{t('give.rec.none')}</option><option value="weekly">{t('give.rec.weekly')}</option><option value="monthly">{t('give.rec.monthly')}</option></select>
                <p className="hint">{t('give.rec.help')}</p></div>
              {!isService && <div className="grid2">
                <div className="field"><label htmlFor="g-dim">{t('give.dim')}</label><input id="g-dim" value={d.details.dimensions ?? ''} maxLength={60} placeholder="120 × 60 × 75 cm" onChange={(e) => set('details', { ...d.details, dimensions: e.target.value })} /></div>
                <div className="field"><label htmlFor="g-kg">{t('give.weight')}</label><input id="g-kg" type="number" min={0} max={2000} value={d.details.weightKg ?? ''} onChange={(e) => set('details', { ...d.details, weightKg: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
              </div>}
              <fieldset><legend>{t('give.restrict')}</legend>
                {[['organizations-only', 'give.restrict.orgs'], ['schools-only', 'give.restrict.schools']].map(([v, k]) => (
                  <label key={v} className="check"><input type="checkbox" checked={d.restrictions.includes(v!)} onChange={(e) => set('restrictions', e.target.checked ? [...d.restrictions, v!] : d.restrictions.filter((x) => x !== v))} />{t(k!)}</label>
                ))}
              </fieldset>
            </details>

            {dupOf && <div className="callout warn" role="alert"><p>{t('give.dup', { title: dupOf.title })}</p><div className="btn-row"><button type="button" onClick={() => void submit(true)}>{t('give.duplicateOk')}</button><button type="button" className="ghost" onClick={() => setDupOf(null)}>{t('c.cancel')}</button></div></div>}
            {preview && preview.draft===d && preview.base===currentPlan && <div role="status" className="preview-offer">
              <b>{lang==='es'?'Proyección privada':'Private preview'} · {preview.placed}/{d.quantity} {lang==='es'?'de tu oferta asignados':'from your offer matched'}</b>
              <div>{lang==='es'?'Cambio neto de unidades':'Net change in matched units'} {preview.gain>0?'+':''}{preview.gain} · {lang==='es'?'Planes nuevos al 100%':'Newly fully matched plans'} {preview.full}</div>
              <small>{lang==='es'?'Nada publicado ni reservado.':'Nothing published or reserved.'}</small>
            </div>}
            <div className="submit-bar">
              <button type="button" onClick={previewOffer} disabled={busy}>{lang==='es'?'Simular aporte':'Preview impact'}</button>
              <button className="primary big" type="submit" disabled={busy}>{busy ? t('c.working') : t('give.submit')}</button>
              <span className="small muted">{mode === 'live' ? t('give.submit.live') : t('give.submit.demo')}</span>
            </div>
          </form>
          <aside aria-live="polite">{published && <PublishedMatches listing={published.listing} seconds={published.seconds} />}</aside>
        </div>
      )}
    </>
  );
}

function PublishedMatches({ listing, seconds }: { listing: Listing; seconds?: number }) {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const live = c.listings.find((l) => l.id === listing.id) ?? listing;
  const inPlan = plan.allocations.filter((a) => a.listingId === live.id);
  const compatible = useMemo(() => c.goals.flatMap((g) => g.needs.map((n) => ({ g, n, m: checkMatch(c, n, g, live) }))).filter((x) => x.m.compatibleItem), [c, live]);
  return (
    <div className="panel">
      <h2>{live.title}</h2>
      <p className="muted">{live.custom?.label ?? kindLabel(lang, live.kind)} · {live.quantity}</p>
      {!!seconds && <p className="small muted">{t('give.timed', { n: seconds })}</p>}
      {inPlan.length === 0 && compatible.length === 0 ? <p>{t('give.doneNone')}</p> : <>
        <p>{t('give.done')}</p>
        <ul className="list">
          {inPlan.map((a) => { const g = c.goals.find((x) => x.id === a.goalId)!; return <li key={a.id}><a href={`#/plans/${g.id}`}>{g.title}</a> · {a.quantity}× · <span className={`state ${a.state}`}>{t(`state.${a.state}`)}</span></li>; })}
          {compatible.filter((x) => !inPlan.some((a) => a.needId === x.n.id)).slice(0, 5).map(({ g, n }) => <li key={n.id}><a href={`#/plans/${g.id}`}>{g.title}</a> · {n.label}</li>)}
        </ul>
      </>}
    </div>
  );
}

// ---------------------------------------------------------------- CSV import
const SAMPLE = `title,kind,quantity,condition,zone,mode,can_deliver,delivery_km,days,start,end,attributes
Office chairs from our move,chair,12,good,harbor,donate,no,0,Mon;Tue;Wed,10,16,
Kids winter coats,winter-coat,6,like-new,oldtown,donate,yes,8,Sat,9,13,size=youth-M
Spare laptops (wiped),laptop,3,good,north,donate,yes,10,Fri,12,17,
Tutoring in math,tutor,6,good,uni,service,no,6,Tue;Thu,16,19,subject=math
Broken row,unknown-kind,0,good,nowhere,donate,no,0,,9,8,`;

const DAY_NAMES: Record<string, number> = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6, lun: 0, mar: 1, mie: 2, jue: 3, vie: 4, sab: 5, dom: 6 };

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

export function csvToListings(text: string, ownerId: string, zones: string[]): Array<{ row: number; listing: Listing; errors: Issue[] }> {
  const [head, ...rows] = parseCsv(text);
  if (!head) return [];
  const idx = (name: string) => head.findIndex((h) => h.trim().toLowerCase() === name);
  return rows.map((r, i) => {
    const get = (n: string) => (idx(n) >= 0 ? (r[idx(n)] ?? '').trim() : '');
    const days = get('days').split(/[;|]/).map((x) => DAY_NAMES[x.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3)]).filter((x): x is number => x !== undefined);
    const start = Number(get('start')), end = Number(get('end'));
    const windows: Window[] = days.map((day) => ({ day, start, end }));
    const attributes = Object.fromEntries(get('attributes').split(';').filter(Boolean).map((kv) => kv.split('=').map((x) => x.trim())).filter((p) => p.length === 2 && p[0]).map(([k, v]) => [k!, /^\d+$/.test(v!) ? Number(v) : v!]));
    const zone = zones.includes(get('zone')) ? get('zone') : '';
    const kind = get('kind');
    const mode = (['donate', 'lend', 'service'].includes(get('mode')) ? get('mode') : KIND_BY_ID[kind]?.volume === 0 ? 'service' : 'donate') as ListingMode;
    const listing: Listing = {
      id: uid('l'), ownerId, title: get('title'), description: '', kind, attributes, quantity: Number(get('quantity')),
      condition: (CONDITIONS.includes(get('condition') as Condition) ? get('condition') : 'good') as Condition, mode, lendDays: mode === 'lend' ? Number(get('lend_days') || 30) : undefined,
      zone, windows, canDeliver: /^(y|yes|true|1|si|sí)$/i.test(get('can_deliver')), deliveryRangeKm: Number(get('delivery_km') || 0), restrictions: [], status: 'active', createdAt: Date.now() + i,
    };
    return { row: i + 2, listing, errors: validateListing(listing).errors };
  });
}

export function BulkImport({ site, zone }: { site?: string; zone?: string } = {}) {
  const { t } = useT();
  const { state, dispatch } = useStore();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ReturnType<typeof csvToListings> | null>(null);
  const valid = rows?.filter((r) => !r.errors.length) ?? [];
  return (
    <div className="panel">
      <p className="muted small">{t('give.bulk.help')}</p>
      <div className="field"><label htmlFor="csv">{t('give.bulk.paste')}</label><textarea id="csv" className="mono" value={text} onChange={(e) => { setText(e.target.value); setRows(null); }} style={{ minHeight: '10rem', fontSize: '.85rem' }} /></div>
      <div className="field"><label htmlFor="csv-file">{t('c.import')} (.csv)</label><input id="csv-file" type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await f.text()); setRows(null); } }} /></div>
      <div className="btn-row">
        <button type="button" className="ghost" onClick={() => { setText(SAMPLE); setRows(null); }}>{t('give.bulk.sample')}</button>
        <button type="button" disabled={!text.trim()} onClick={() => setRows(csvToListings(text, state.settings.actingAs, state.community.zones.map((z) => z.id)))}>{t('give.bulk.preview', { n: Math.max(0, parseCsv(text).length - 1) })}</button>
      </div>
      {rows && <>
        <p style={{ marginTop: '1rem' }}><span className="tag brand">{t('give.bulk.valid', { n: valid.length })}</span> <span className="tag bad">{t('give.bulk.invalid', { n: rows.length - valid.length })}</span></p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label={t('give.bulk.paste')}><table>
          <thead><tr><th>#</th><th>{t('give.titleF')}</th><th>{t('give.kind')}</th><th className="num">{t('c.qty')}</th><th>{t('c.status')}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.row}><td>{r.row}</td><td>{r.listing.title || '—'}</td><td>{r.listing.kind || '—'}</td><td className="num">{r.listing.quantity}</td>
            <td>{r.errors.length ? <span className="field-error">{r.errors.map((e) => e.message).join(' ')}</span> : '✓'}</td></tr>)}</tbody>
        </table></div>
        <button className="primary" style={{ marginTop: '.75rem' }} disabled={!valid.length} onClick={async () => { const r = await dispatch({ type: 'add-listings', listings: valid.map((v) => (site ? { ...v.listing, site, zone: zone ?? v.listing.zone } : v.listing)) }); if (!r.ok) { toast(errorText(t, r.error)); return; } toast(t('give.bulk.done', { n: valid.length })); setRows(null); setText(''); }}>{t('give.bulk.import', { n: valid.length })}</button>
      </>}
    </div>
  );
}
