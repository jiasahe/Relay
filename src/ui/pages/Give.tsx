import { useMemo, useState } from 'react';
import { CATEGORIES, FN_BY_ID, KIND_BY_ID, KINDS } from '../../engine/catalog';
import { checkMatch } from '../../engine/compat';
import { extractRequest } from '../../engine/extract';
import type { Condition, Listing, ListingMode, Window } from '../../engine/types';
import { findDuplicates, validateListing, type Issue } from '../../engine/validate';
import { participant, toast } from '../common';
import { kindLabel, useT } from '../i18n';
import { uid, useStore } from '../store';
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

export function Give() {
  const { t, lang } = useT();
  const { state, dispatch } = useStore();
  const c = state.community;
  const me = participant(c, state.settings.actingAs);
  const blank: Draft = { title: '', description: '', kind: '', attributes: {}, quantity: 1, condition: 'good', mode: 'donate', lendDays: 30, zone: me?.zone ?? c.zones[0]!.id, groups: [{ days: [5], start: 9, end: 13 }], canDeliver: false, deliveryRangeKm: 5, restrictions: [], recurring: false };
  const [d, setD] = useState<Draft>(blank);
  const [describe, setDescribe] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<Issue[]>([]);
  const [warnings, setWarnings] = useState<Issue[]>([]);
  const [published, setPublished] = useState<Listing | null>(null);
  const [dupOf, setDupOf] = useState<Listing | null>(null);
  const [tab, setTab] = useState<'one' | 'bulk'>('one');
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const kind = KIND_BY_ID[d.kind];
  const category = kind ? FN_BY_ID[kind.fn]?.category : '';

  const toListing = (): Listing => ({
    id: uid('l'), ownerId: state.settings.actingAs, title: d.title.trim(), description: d.description.trim(), kind: d.kind,
    attributes: Object.fromEntries(Object.entries(d.attributes).filter(([, v]) => v !== '').map(([k, v]) => [k, /^\d+$/.test(v) ? Number(v) : v])),
    quantity: d.quantity, condition: d.condition, mode: d.mode, lendDays: d.mode === 'lend' ? d.lendDays : undefined, zone: d.zone,
    windows: groupsToWindows(d.groups), canDeliver: d.canDeliver, deliveryRangeKm: d.canDeliver ? d.deliveryRangeKm : 0,
    restrictions: d.restrictions, status: 'active', createdAt: Date.now(), photo: d.photo,
    ...(d.recurring ? { attributes: { ...Object.fromEntries(Object.entries(d.attributes).filter(([, v]) => v !== '')), recurring: 'weekly' } } : {}),
  });

  const submit = (force = false) => {
    const l = toListing();
    const v = validateListing(l);
    setErrors(v.errors); setWarnings(v.warnings);
    if (v.errors.length) { document.getElementById('give-errors')?.focus(); return; }
    if (!force) {
      const dup = findDuplicates([...c.listings, l]).find(([a, b]) => a.id === l.id || b.id === l.id);
      if (dup) { setDupOf(dup[0].id === l.id ? dup[1] : dup[0]); return; }
    }
    dispatch({ type: 'add-listing', listing: l });
    setPublished(l); setDupOf(null); setD(blank); setDescribe(''); setNote(null);
    toast(t('give.submit'));
  };

  const onPhoto = (file?: File) => {
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 320 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
      cv.getContext('2d')?.drawImage(img, 0, 0, cv.width, cv.height);
      set('photo', cv.toDataURL('image/jpeg', 0.7));
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const err = (field: string) => errors.filter((e) => e.field === field || e.field.startsWith(`${field}.`));

  return (
    <>
      <div className="page-head"><div><h1>{t('give.title')}</h1><p className="muted">{t('give.lede')}</p></div></div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'one'} onClick={() => setTab('one')}>{t('give.title')}</button>
        <button role="tab" aria-selected={tab === 'bulk'} onClick={() => setTab('bulk')}>{t('give.bulk')}</button>
      </div>
      {tab === 'bulk' ? <BulkImport /> : (
        <div className="split">
          <form className="panel" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
            <div className="field">
              <label htmlFor="describe">{t('give.describe')} <span className="muted small">({t('c.optional')})</span></label>
              <textarea id="describe" value={describe} placeholder={t('give.describe.ph')} onChange={(e) => setDescribe(e.target.value)} style={{ minHeight: '4.5rem' }} />
              <button type="button" style={{ marginTop: '.4rem' }} disabled={!describe.trim()} onClick={() => {
                const s = suggestListing(describe);
                if (!s) { setNote(t('give.noSuggest')); return; }
                setD((x) => ({ ...x, ...s, description: describe, attributes: { ...x.attributes, ...(s.attributes ?? {}) } }));
                setNote(t('give.suggested'));
              }}>{t('give.suggest')}</button>
              {note && <p className="callout warn small" role="status" style={{ marginTop: '.5rem' }}>{note}</p>}
            </div>
            {errors.length > 0 && <div id="give-errors" tabIndex={-1} className="callout bad" role="alert"><ul style={{ margin: 0, paddingLeft: '1rem' }}>{errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul></div>}
            {warnings.map((w, i) => <p key={i} className="callout warn" role="status">{w.message}</p>)}
            <fieldset><legend>{t('give.what')}</legend>
              <div className="grid2">
                <div className="field"><label htmlFor="g-cat">{t('disc.category')}</label>
                  <select id="g-cat" value={category ?? ''} onChange={(e) => { const k = KINDS.find((x) => FN_BY_ID[x.fn]?.category === e.target.value); set('kind', k?.id ?? ''); }}>
                    <option value="">—</option>{CATEGORIES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}</select></div>
                <div className="field"><label htmlFor="g-kind">{t('give.kind')}</label>
                  <select id="g-kind" value={d.kind} aria-invalid={err('kind').length > 0} onChange={(e) => { set('kind', e.target.value); if (KIND_BY_ID[e.target.value]?.volume === 0) set('mode', 'service'); else if (d.mode === 'service') set('mode', 'donate'); }}>
                    <option value="">—</option>{KINDS.filter((k) => !category || FN_BY_ID[k.fn]?.category === category).map((k) => <option key={k.id} value={k.id}>{k.label[lang]}</option>)}</select></div>
              </div>
              <div className="field"><label htmlFor="g-title">{t('give.titleF')}</label><input id="g-title" value={d.title} aria-invalid={err('title').length > 0} onChange={(e) => set('title', e.target.value)} />
                {err('title').map((e, i) => <p key={i} className="field-error">{e.message}</p>)}</div>
              <div className="field"><label htmlFor="g-desc">{t('give.desc')} <span className="muted small">({t('c.optional')})</span></label><textarea id="g-desc" value={d.description} onChange={(e) => set('description', e.target.value)} style={{ minHeight: '4rem' }} /></div>
              {kind && kind.matchAttrs.length > 0 && <div className="grid3">{kind.matchAttrs.map((a) => (
                <div className="field" key={a}><label htmlFor={`g-a-${a}`}>{t(`give.attr.${a}`)}</label>
                  <input id={`g-a-${a}`} value={d.attributes[a] ?? ''} aria-invalid={err(`attributes.${a}`).length > 0} placeholder={a === 'size' ? t('type.sizeHint') : a === 'grade' ? t('type.gradeHint') : a === 'language' ? t('type.langHint') : a === 'subject' ? t('type.subjectHint') : ''}
                    onChange={(e) => set('attributes', { ...d.attributes, [a]: e.target.value })} />
                  {err(`attributes.${a}`).map((e, i) => <p key={i} className="field-error">{e.message}</p>)}</div>
              ))}</div>}
              <div className="grid3">
                <div className="field"><label htmlFor="g-qty">{t('c.qty')}</label><input id="g-qty" type="number" min={1} max={10000} value={d.quantity} aria-invalid={err('quantity').length > 0} onChange={(e) => set('quantity', Number(e.target.value))} />
                  {err('quantity').map((e, i) => <p key={i} className="field-error">{e.message}</p>)}</div>
                <div className="field"><label htmlFor="g-cond">{t('c.condition')}</label><select id="g-cond" value={d.condition} onChange={(e) => set('condition', e.target.value as Condition)}>{CONDITIONS.map((x) => <option key={x} value={x}>{t(`cond.${x}`)}</option>)}</select></div>
                <div className="field"><label htmlFor="g-mode">{t('give.mode')}</label><select id="g-mode" value={d.mode} onChange={(e) => set('mode', e.target.value as ListingMode)}>
                  <option value="donate">{t('c.donate')}</option><option value="lend">{t('c.lend')}</option><option value="service">{t('c.service')}</option></select></div>
              </div>
              {d.mode === 'lend' && <div className="field" style={{ maxWidth: '14rem' }}><label htmlFor="g-lend">{t('give.lendDays')}</label><input id="g-lend" type="number" min={1} value={d.lendDays} onChange={(e) => set('lendDays', Number(e.target.value))} /></div>}
              <div className="field"><label htmlFor="g-photo">{t('give.photo')} <span className="muted small">({t('c.optional')})</span></label>
                <input id="g-photo" type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} />
                <p className="hint">{t('give.photo.note')}</p>
                {d.photo && <img src={d.photo} alt="" className="photo-thumb" />}</div>
            </fieldset>
            <fieldset><legend>{t('give.where')}</legend>
              <div className="field"><label htmlFor="g-zone" className="sr-only">{t('give.where')}</label>
                <select id="g-zone" value={d.zone} onChange={(e) => set('zone', e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select>
                <p className="hint">{t('give.where.note')}</p></div>
              <label className="check"><input type="checkbox" checked={d.canDeliver} onChange={(e) => set('canDeliver', e.target.checked)} />{t('give.deliver')}</label>
              {d.canDeliver && <div className="field" style={{ maxWidth: '14rem' }}><label htmlFor="g-range">{t('give.range')}</label><input id="g-range" type="number" min={1} max={50} value={d.deliveryRangeKm} onChange={(e) => set('deliveryRangeKm', Number(e.target.value))} /></div>}
            </fieldset>
            <fieldset><legend>{t('give.when')}</legend>
              <WindowsEditor groups={d.groups} onChange={(g) => set('groups', g)} idPrefix="g" />
              {err('windows').map((e, i) => <p key={i} className="field-error">{e.message}</p>)}
              <label className="check"><input type="checkbox" checked={d.recurring} onChange={(e) => set('recurring', e.target.checked)} />{t('give.recurring')}</label>
            </fieldset>
            <fieldset><legend>{t('give.restrict')} <span className="muted small">({t('c.optional')})</span></legend>
              {[['organizations-only', 'give.restrict.orgs'], ['schools-only', 'give.restrict.schools']].map(([v, k]) => (
                <label key={v} className="check"><input type="checkbox" checked={d.restrictions.includes(v!)} onChange={(e) => set('restrictions', e.target.checked ? [...d.restrictions, v!] : d.restrictions.filter((x) => x !== v))} />{t(k!)}</label>
              ))}
            </fieldset>
            {dupOf && <div className="callout warn" role="alert"><p>{t('give.dup', { title: dupOf.title })}</p><div className="btn-row"><button type="button" onClick={() => submit(true)}>{t('give.duplicateOk')}</button><button type="button" className="ghost" onClick={() => setDupOf(null)}>{t('c.cancel')}</button></div></div>}
            <button className="primary" type="submit">{t('give.submit')}</button>
          </form>
          <aside aria-live="polite">{published && <PublishedMatches listing={published} />}</aside>
        </div>
      )}
    </>
  );
}

function PublishedMatches({ listing }: { listing: Listing }) {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const live = c.listings.find((l) => l.id === listing.id) ?? listing;
  const inPlan = plan.allocations.filter((a) => a.listingId === live.id);
  const compatible = useMemo(() => c.goals.flatMap((g) => g.needs.map((n) => ({ g, n, m: checkMatch(c, n, g, live) }))).filter((x) => x.m.compatibleItem), [c, live]);
  return (
    <div className="panel">
      <h2>{live.title}</h2>
      <p className="muted">{kindLabel(lang, live.kind)} · {live.quantity}</p>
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

function BulkImport() {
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
        <button className="primary" style={{ marginTop: '.75rem' }} disabled={!valid.length} onClick={() => { dispatch({ type: 'add-listings', listings: valid.map((v) => v.listing) }); toast(t('give.bulk.done', { n: valid.length })); setRows(null); setText(''); }}>{t('give.bulk.import', { n: valid.length })}</button>
      </>}
    </div>
  );
}
