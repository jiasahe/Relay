import { errorText } from '../errors';
import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, FN_BY_ID, FUNCTIONS, KINDS, kindsForFunction } from '../../engine/catalog';
import { VoiceButton, voiceSupported } from '../capture';
import { extractRequest, type Extraction } from '../../engine/extract';
import { extractVia } from '../../engine/adapters/adaption';
import { api } from '../live';
import type { Goal, Need, Urgency } from '../../engine/types';
import { validateGoal, type Issue } from '../../engine/validate';
import { go, participant, toast, useQuery } from '../common';
import { fnLabel, useT } from '../i18n';
import { uid, useStore } from '../store';
import { groupsToWindows, WindowsEditor, type WindowGroup } from './WindowsEditor';

interface DraftNeed { key: string; fn: string; kind: string; label: string; quantity: number; urgency: Urgency; essential: boolean; acceptSubstitutes: boolean; requires: Record<string, string | number | boolean>; dependsOn: string; confidence?: number }

type When = 'evenings' | 'weekends' | 'flexible' | 'custom';
const WHEN_GROUPS: Record<Exclude<When, 'custom'>, WindowGroup[]> = {
  evenings: [{ days: [0, 1, 2, 3, 4], start: 17, end: 20 }, { days: [5], start: 9, end: 15 }],
  weekends: [{ days: [5, 6], start: 9, end: 17 }],
  flexible: [{ days: [0, 1, 2, 3, 4, 5, 6], start: 9, end: 18 }],
};
/** Common needs one tap away (still editable afterwards). */
/** [function, kind used only for the short label] — the need stays open to any kind for that function. */
const QUICK: Array<[string, string]> = [['computing', 'laptop'], ['school-kit', 'school-kit'], ['coat', 'winter-coat'], ['sleeping', 'twin-bed'], ['food-box', 'food-box'], ['desk', 'desk']];

const ATTRS_FOR_FN = (fn: string) => [...new Set(kindsForFunction(fn).flatMap((k) => k.matchAttrs))];

export function RequestPage() {
  const { t, lang } = useT();
  const { state, dispatch, mode, health } = useStore();
  const c = state.community;
  const me = participant(c, state.settings.actingAs);
  const [text, setText] = useState('');
  const [ex, setEx] = useState<Extraction | null>(null);
  const [needs, setNeeds] = useState<DraftNeed[]>([]);
  const [title, setTitle] = useState('');
  const [zone, setZone] = useState(me?.zone ?? c.zones[0]!.id);
  const [canPickUp, setCanPickUp] = useState(false);
  const [range, setRange] = useState(5);
  const [groups, setGroups] = useState<WindowGroup[]>([{ days: [0, 1, 2, 3, 4], start: 17, end: 20 }, { days: [5], start: 9, end: 15 }]);
  const [errors, setErrors] = useState<Issue[]>([]);
  const campaignParam = useQuery().get('campaign') ?? '';
  const campaign = (c.campaigns ?? []).find((k) => k.id === campaignParam && k.status === 'active' && (k.openToRequests || k.organizerId === state.settings.actingAs));
  const [whenSel, setWhenSel] = useState<When>('evenings');
  const [keepText, setKeepText] = useState(false);
  const [busy, setBusy] = useState(false);

  const understand = async () => {
    // live + the server reports an Adaption proxy → try it (redacted text only); otherwise / on any error: rules-v1
    const e = mode === 'live' && health?.adaption ? await extractVia(text, (clean) => api.extract(clean)) : extractRequest(text);
    setEx(e);
    setNeeds(e.needs.map((n) => ({ key: uid('dn'), fn: n.fn, kind: n.kind ?? '', label: n.label, quantity: n.quantity, urgency: n.urgency, essential: true, acceptSubstitutes: true, requires: n.requires, dependsOn: '', confidence: n.confidence })));
    if (e.canPickUp !== null) setCanPickUp(e.canPickUp);
    // a neutral default title built from the needs (never from the person's own words, which may be private)
    setTitle(e.needs.map((n) => `${n.quantity > 1 ? `${n.quantity}× ` : ''}${n.label}`).join(', ').slice(0, 80));
    setTimeout(() => document.getElementById('review')?.focus(), 0);
  };
  const upd = (key: string, patch: Partial<DraftNeed>) => setNeeds((xs) => xs.map((n) => (n.key === key ? { ...n, ...patch } : n)));

  const save = async () => {
    const gid = uid('goal');
    const idOf = new Map(needs.map((n) => [n.key, `${gid}-${n.key}`]));
    const goal: Goal = {
      id: gid, requesterId: state.settings.actingAs, title: title.trim() || needs.map((n) => fnLabel(lang, n.fn)).join(', '), text: keepText ? (ex?.cleanText ?? text) : '', keepText, zone, campaignId: campaign?.id,
      windows: groupsToWindows(whenSel === 'custom' ? groups : WHEN_GROUPS[whenSel]), canPickUp, pickupRangeKm: canPickUp ? range : 0, createdAt: Date.now(),
      needs: needs.map((n): Need => ({
        id: idOf.get(n.key)!, goalId: gid, fn: n.fn, kind: n.kind || undefined, label: n.label || fnLabel(lang, n.fn), quantity: n.quantity, urgency: n.urgency,
        requires: Object.fromEntries(Object.entries(n.requires).filter(([, v]) => v !== '' && v !== false)), prefers: {}, acceptSubstitutes: n.acceptSubstitutes,
        dependsOn: n.dependsOn ? [idOf.get(n.dependsOn)!] : [], essential: n.essential,
      })),
    };
    const errs = validateGoal(goal);
    setErrors(errs);
    if (errs.length) { document.getElementById('req-errors')?.focus(); return; }
    setBusy(true);
    const r = await dispatch({ type: 'add-goal', goal });
    setBusy(false);
    if (!r.ok) { toast(errorText(t, r.error)); return; }
    toast(t('req.submit'));
    go(`/plans/${typeof r.result === 'string' ? r.result : gid}`);
  };

  const when = (w: When) => { setWhenSel(w); if (w !== 'custom') setGroups(WHEN_GROUPS[w]); };
  const quick = (fn: string, kind?: string) => {
    const k = kind ? KINDS.find((x) => x.id === kind) : undefined;
    setEx((x) => x ?? { needs: [], questions: [], removed: [], cleanText: '', extractor: 'manual', canPickUp: null } as unknown as Extraction);
    setNeeds((xs) => [...xs, { key: uid('dn'), fn, kind: '', label: k?.label[lang] ?? fnLabel(lang, fn), quantity: 1, urgency: 2, essential: true, acceptSubstitutes: true, requires: {}, dependsOn: '' }]);
    if (!title) setTitle(k?.label[lang] ?? fnLabel(lang, fn));
  };
  // "Request this" from an item page: #/request?kind=<kind> starts the checklist with that item
  const kindParam = useQuery().get('kind') ?? '';
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !kindParam) return;
    const k = KINDS.find((x) => x.id === kindParam);
    if (!k) return;
    prefilled.current = true;
    quick(k.fn, k.id);
  }, [kindParam]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="page-head"><div><h1>{t('req.title')}</h1><p className="muted">{t('req.lede2')}</p></div></div>
      {campaign && <div className={`callout camp-callout theme-${campaign.theme}`}><b>{t('camp.askingIn', { title: campaign.title })}</b> <a className="small" href="#/request">{t('camp.notDrive')}</a></div>}
      <div className="panel">
        <label htmlFor="req-text">{t('req.say')}</label>
        <textarea id="req-text" value={text} placeholder={t('req.text.ph')} onChange={(e) => setText(e.target.value)} />
        <div className="btn-row" style={{ marginTop: '.5rem' }}>
          <button className="primary" disabled={!text.trim()} onClick={() => void understand()}>{t('req.understand')}</button>
          <VoiceButton lang={lang} onText={(txt, final) => { setText(txt); if (final && txt) setTimeout(() => document.getElementById('req-understand-hint')?.focus(), 0); }} />
        </div>
        {voiceSupported() && <p className="hint">{t('voice.privacy')}</p>}
        <p className="hint" id="req-understand-hint" tabIndex={-1}>{t('req.never')}</p>
        <div className="quick" role="group" aria-label={t('req.quick')}>
          <span className="small muted">{t('req.quick')}</span>
          {QUICK.map(([fn, kind]) => <button key={fn + (kind ?? '')} type="button" className="chip-btn" onClick={() => quick(fn, kind)}>+ {kind ? KINDS.find((k) => k.id === kind)?.label[lang] : fnLabel(lang, fn)}</button>)}
        </div>
      </div>

      {(ex || needs.length > 0) && (
        <section className="section" aria-labelledby="review">
          <h2 id="review" tabIndex={-1}>{t('req.review')}</h2>
          <p className="muted">{t('req.review.help2')}</p>
          {ex && ex.extractor !== 'manual' && <p className="small muted">{t('req.extractor', { name: ex.extractor })}</p>}
          {ex && ex.removed.length > 0 && <p className="callout warn" role="status">{t('req.removed', { types: [...new Set(ex.removed.map((r) => t(`sens.${r.type}`)))].join(', ') })}</p>}
          {errors.length > 0 && <div id="req-errors" tabIndex={-1} className="callout bad" role="alert"><ul style={{ margin: 0, paddingLeft: '1rem' }}>{errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul></div>}
          <ol className="need-cards">
            {needs.map((n, i) => {
              const attrs = ATTRS_FOR_FN(n.fn);
              const missing = attrs.filter((a) => n.requires[a] === undefined || n.requires[a] === '');
              return (
                <li key={n.key} className="panel need-card" aria-label={`${i + 1}. ${n.label || fnLabel(lang, n.fn)}`}>
                  <div className="row wrap" style={{ justifyContent: 'space-between', gap: '.6rem' }}>
                    <div className="field grow" style={{ minWidth: '12rem' }}><label htmlFor={`fn-${n.key}`}>{t('c.what')}</label>
                      <select id={`fn-${n.key}`} value={n.fn} onChange={(e) => upd(n.key, { fn: e.target.value, kind: '', requires: {}, label: fnLabel(lang, e.target.value) })}>
                        {CATEGORIES.map((cat) => <optgroup key={cat.id} label={cat[lang]}>{FUNCTIONS.filter((f) => f.category === cat.id).map((f) => <option key={f.id} value={f.id}>{f.label[lang]}</option>)}</optgroup>)}
                      </select>
                      {n.confidence !== undefined && n.confidence < 0.7 && <p className="hint">{t('req.check')}</p>}</div>
                    <div className="field"><span className="label" id={`qty-l-${n.key}`}>{t('c.qty')}</span>
                      <div className="stepper" role="group" aria-labelledby={`qty-l-${n.key}`}>
                        <button type="button" aria-label={t('c.less')} disabled={n.quantity <= 1} onClick={() => upd(n.key, { quantity: Math.max(1, n.quantity - 1) })}>−</button>
                        <input id={`qty-${n.key}`} type="number" inputMode="numeric" min={1} max={10000} value={n.quantity} aria-labelledby={`qty-l-${n.key}`} onChange={(e) => upd(n.key, { quantity: Math.max(0, Math.round(Number(e.target.value))) })} />
                        <button type="button" aria-label={t('c.more')} onClick={() => upd(n.key, { quantity: n.quantity + 1 })}>+</button>
                      </div></div>
                  </div>
                  <fieldset className="chips"><legend>{t('req.howSoon')}</legend>
                    {([1, 2, 3] as Urgency[]).map((u) => <label key={u} className="chip"><input type="radio" name={`urg-${n.key}`} checked={n.urgency === u} onChange={() => upd(n.key, { urgency: u })} />{t(`urg.${u}`)}</label>)}
                  </fieldset>
                  {attrs.length > 0 && <div className="grid3">{attrs.map((a) => (
                    <div className="field" key={a}><label htmlFor={`a-${a}-${n.key}`}>{t(`req.q.${a}`) !== `req.q.${a}` ? t(`req.q.${a}`) : t(`give.attr.${a}`)} {missing.includes(a) && <span className="muted small">({t('req.ifMatters')})</span>}</label>
                      <input id={`a-${a}-${n.key}`} value={String(n.requires[a] ?? '')} placeholder={a === 'size' ? t('type.sizeHint') : a === 'grade' ? t('type.gradeHint') : a === 'language' ? t('type.langHint') : a === 'subject' ? t('type.subjectHint') : ''}
                        onChange={(e) => upd(n.key, { requires: { ...n.requires, [a]: /^\d+$/.test(e.target.value) ? Number(e.target.value) : e.target.value } })} /></div>
                  ))}</div>}
                  <details className="need-more">
                    <summary>{t('req.more')}</summary>
                    <div className="grid2">
                      <div className="field"><label htmlFor={`kind-${n.key}`}>{t('req.exact')}</label>
                        <select id={`kind-${n.key}`} value={n.kind} onChange={(e) => upd(n.key, { kind: e.target.value })}><option value="">{t('c.any')}</option>{KINDS.filter((k) => k.fn === n.fn).map((k) => <option key={k.id} value={k.id}>{k.label[lang]}</option>)}</select></div>
                      {needs.length > 1 && <div className="field"><label htmlFor={`dep-${n.key}`}>{t('req.depends')}</label>
                        <select id={`dep-${n.key}`} value={n.dependsOn} onChange={(e) => upd(n.key, { dependsOn: e.target.value })}><option value="">—</option>{needs.filter((m) => m.key !== n.key).map((m) => <option key={m.key} value={m.key}>{m.label || fnLabel(lang, m.fn)}</option>)}</select></div>}
                    </div>
                    {(FN_BY_ID[n.fn]?.flags ?? []).map((f) => (
                      <label key={f.key} className="check"><input type="checkbox" checked={n.requires[f.key] === true} onChange={(e) => upd(n.key, { requires: { ...n.requires, [f.key]: e.target.checked } })} />{f[lang]}</label>
                    ))}
                    <label className="check"><input type="checkbox" checked={n.acceptSubstitutes} onChange={(e) => upd(n.key, { acceptSubstitutes: e.target.checked })} />{t('req.substitutes')}</label>
                    <label className="check"><input type="checkbox" checked={n.essential} onChange={(e) => upd(n.key, { essential: e.target.checked })} />{t('c.essential')}</label>
                  </details>
                  <button type="button" className="ghost small-btn" onClick={() => setNeeds((xs) => xs.filter((x) => x.key !== n.key))}>{t('c.remove')}<span className="sr-only"> {n.label}</span></button>
                </li>
              );
            })}
          </ol>
          {needs.length === 0 && <p className="field-error">{t('req.noNeeds')}</p>}
          <button type="button" className="ghost" onClick={() => setNeeds((xs) => [...xs, { key: uid('dn'), fn: 'food-box', kind: '', label: fnLabel(lang, 'food-box'), quantity: 1, urgency: 2, essential: true, acceptSubstitutes: true, requires: {}, dependsOn: '' }])}>+ {t('req.add')}</button>

          <div className="panel" style={{ marginTop: '1rem' }}>
            <h3 className="h3">{t('req.handoff')}</h3>
            <p className="small">{t('give.area', { zone: c.zones.find((z) => z.id === zone)?.name ?? '' })} <label htmlFor="req-zone" className="sr-only">{t('give.where')}</label>
              <select id="req-zone" className="inline-select" value={zone} onChange={(e) => setZone(e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></p>
            <fieldset className="chips"><legend>{t('req.pickupQ')}</legend>
              <label className="chip"><input type="radio" name="req-pick" checked={!canPickUp} onChange={() => setCanPickUp(false)} />{t('req.pick.no')}</label>
              <label className="chip"><input type="radio" name="req-pick" checked={canPickUp} onChange={() => setCanPickUp(true)} />{t('req.pick.yes')}</label>
            </fieldset>
            {canPickUp && <div className="field" style={{ maxWidth: '14rem' }}><label htmlFor="req-range">{t('req.pickupRange')}</label><input id="req-range" type="number" min={1} max={50} value={range} onChange={(e) => setRange(Number(e.target.value))} /></div>}
            <fieldset className="chips"><legend>{t('req.whenQ')}</legend>
              {(['evenings', 'weekends', 'flexible', 'custom'] as When[]).map((w) => <label key={w} className="chip"><input type="radio" name="req-when" checked={whenSel === w} onChange={() => when(w)} />{t(`req.when.${w}`)}</label>)}
            </fieldset>
            {whenSel === 'custom' && <WindowsEditor groups={groups} onChange={setGroups} idPrefix="r" />}
            <details className="need-more">
              <summary>{t('req.more2')}</summary>
              <div className="field"><label htmlFor="req-title">{t('req.goalTitle')}</label><input id="req-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /><p className="hint">{t('req.titlePublic')}</p></div>
              <label className="check"><input type="checkbox" checked={keepText} onChange={(e) => setKeepText(e.target.checked)} />{t('req.keepText')}</label>
              <p className="hint">{t('req.keepText.help')}</p>
            </details>
            <div className="submit-bar">
              <button className="primary big" onClick={() => void save()} disabled={busy}>{busy ? t('c.working') : t('req.submit')}</button>
              <span className="small muted">{t('req.submit.help')}</span>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
