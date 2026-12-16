import { useState } from 'react';
import { FN_BY_ID, FUNCTIONS, KINDS, kindsForFunction } from '../../engine/catalog';
import { extractRequest, type Extraction } from '../../engine/extract';
import type { Goal, Need, Urgency } from '../../engine/types';
import { validateGoal, type Issue } from '../../engine/validate';
import { go, participant, toast } from '../common';
import { fnLabel, useT } from '../i18n';
import { uid, useStore } from '../store';
import { groupsToWindows, WindowsEditor, type WindowGroup } from './WindowsEditor';

interface DraftNeed { key: string; fn: string; kind: string; label: string; quantity: number; urgency: Urgency; essential: boolean; acceptSubstitutes: boolean; requires: Record<string, string | number | boolean>; dependsOn: string; confidence?: number }

const ATTRS_FOR_FN = (fn: string) => [...new Set(kindsForFunction(fn).flatMap((k) => k.matchAttrs))];

export function RequestPage() {
  const { t, lang } = useT();
  const { state, dispatch } = useStore();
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

  const understand = () => {
    const e = extractRequest(text);
    setEx(e);
    setNeeds(e.needs.map((n) => ({ key: uid('dn'), fn: n.fn, kind: n.kind ?? '', label: n.label, quantity: n.quantity, urgency: n.urgency, essential: true, acceptSubstitutes: true, requires: n.requires, dependsOn: '', confidence: n.confidence })));
    if (e.canPickUp !== null) setCanPickUp(e.canPickUp);
    // a neutral default title built from the needs (never from the person's own words, which may be private)
    setTitle(e.needs.map((n) => `${n.quantity > 1 ? `${n.quantity}× ` : ''}${n.label}`).join(', ').slice(0, 80));
    setTimeout(() => document.getElementById('review')?.focus(), 0);
  };
  const upd = (key: string, patch: Partial<DraftNeed>) => setNeeds((xs) => xs.map((n) => (n.key === key ? { ...n, ...patch } : n)));

  const save = () => {
    const gid = uid('goal');
    const idOf = new Map(needs.map((n) => [n.key, `${gid}-${n.key}`]));
    const goal: Goal = {
      id: gid, requesterId: state.settings.actingAs, title: title.trim() || needs.map((n) => fnLabel(lang, n.fn)).join(', '), text: ex?.cleanText ?? text, zone,
      windows: groupsToWindows(groups), canPickUp, pickupRangeKm: canPickUp ? range : 0, createdAt: Date.now(),
      needs: needs.map((n): Need => ({
        id: idOf.get(n.key)!, goalId: gid, fn: n.fn, kind: n.kind || undefined, label: n.label || fnLabel(lang, n.fn), quantity: n.quantity, urgency: n.urgency,
        requires: Object.fromEntries(Object.entries(n.requires).filter(([, v]) => v !== '' && v !== false)), prefers: {}, acceptSubstitutes: n.acceptSubstitutes,
        dependsOn: n.dependsOn ? [idOf.get(n.dependsOn)!] : [], essential: n.essential,
      })),
    };
    const errs = validateGoal(goal);
    setErrors(errs);
    if (errs.length) { document.getElementById('req-errors')?.focus(); return; }
    dispatch({ type: 'add-goal', goal });
    toast(t('req.submit'));
    go(`/plans/${gid}`);
  };

  return (
    <>
      <div className="page-head"><div><h1>{t('req.title')}</h1><p className="muted">{t('req.lede')}</p></div></div>
      <div className="panel">
        <label htmlFor="req-text">{t('req.title')}</label>
        <textarea id="req-text" value={text} placeholder={t('req.text.ph')} onChange={(e) => setText(e.target.value)} />
        <p className="hint muted small">{t('req.never')}</p>
        <div className="btn-row">
          <button className="primary" disabled={!text.trim()} onClick={understand}>{t('req.understand')}</button>
          <button className="ghost" onClick={() => { setEx(null); setNeeds([{ key: uid('dn'), fn: 'computing', kind: '', label: '', quantity: 1, urgency: 2, essential: true, acceptSubstitutes: true, requires: {}, dependsOn: '' }]); }}>{t('req.add')}</button>
        </div>
      </div>

      {(ex || needs.length > 0) && (
        <section className="section" aria-labelledby="review">
          <h2 id="review" tabIndex={-1}>{t('req.review')}</h2>
          <p className="muted">{t('req.review.help')}</p>
          {ex && <p className="small muted">{t('req.extractor', { name: ex.extractor })}</p>}
          {ex && ex.removed.length > 0 && <p className="callout warn" role="status">{t('req.removed', { types: [...new Set(ex.removed.map((r) => t(`sens.${r.type}`)))].join(', ') })}</p>}
          {ex && ex.questions.length > 0 && <div className="callout plain"><b>{t('req.questions')}</b><ul style={{ margin: '.3rem 0 0', paddingLeft: '1.1rem' }}>{ex.questions.map((q) => <li key={q}>{q}</li>)}</ul></div>}
          {errors.length > 0 && <div id="req-errors" tabIndex={-1} className="callout bad" role="alert"><ul style={{ margin: 0, paddingLeft: '1rem' }}>{errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul></div>}
          <div className="panel">
            <div className="field"><label htmlFor="req-title">{t('req.goalTitle')}</label><input id="req-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <ol className="list" style={{ paddingLeft: 0 }}>
              {needs.map((n, i) => (
                <li key={n.key} aria-label={`${i + 1}. ${fnLabel(lang, n.fn)}`}>
                  <div className="grid3">
                    <div className="field"><label htmlFor={`fn-${n.key}`}>{t('c.what')}</label>
                      <select id={`fn-${n.key}`} value={n.fn} onChange={(e) => upd(n.key, { fn: e.target.value, kind: '', requires: {} })}>{FUNCTIONS.map((f) => <option key={f.id} value={f.id}>{f.label[lang]}</option>)}</select>
                      {n.confidence !== undefined && <p className="hint">{t('req.confidence')}: {Math.round(n.confidence * 100)}%</p>}</div>
                    <div className="field"><label htmlFor={`kind-${n.key}`}>{t('give.kind')}</label>
                      <select id={`kind-${n.key}`} value={n.kind} onChange={(e) => upd(n.key, { kind: e.target.value })}><option value="">{t('c.any')}</option>{KINDS.filter((k) => k.fn === n.fn).map((k) => <option key={k.id} value={k.id}>{k.label[lang]}</option>)}</select></div>
                    <div className="field"><label htmlFor={`qty-${n.key}`}>{t('c.qty')}</label><input id={`qty-${n.key}`} type="number" min={1} max={10000} value={n.quantity} onChange={(e) => upd(n.key, { quantity: Number(e.target.value) })} /></div>
                    <div className="field"><label htmlFor={`urg-${n.key}`}>{t('c.urgency')}</label>
                      <select id={`urg-${n.key}`} value={n.urgency} onChange={(e) => upd(n.key, { urgency: Number(e.target.value) as Urgency })}>{[1, 2, 3].map((u) => <option key={u} value={u}>{t(`urg.${u}`)}</option>)}</select></div>
                    {ATTRS_FOR_FN(n.fn).map((a) => (
                      <div className="field" key={a}><label htmlFor={`a-${a}-${n.key}`}>{t(`give.attr.${a}`)}</label>
                        <input id={`a-${a}-${n.key}`} value={String(n.requires[a] ?? '')} placeholder={a === 'size' ? t('type.sizeHint') : a === 'grade' ? t('type.gradeHint') : a === 'language' ? t('type.langHint') : a === 'subject' ? t('type.subjectHint') : ''}
                          onChange={(e) => upd(n.key, { requires: { ...n.requires, [a]: /^\d+$/.test(e.target.value) ? Number(e.target.value) : e.target.value } })} /></div>
                    ))}
                    {needs.length > 1 && <div className="field"><label htmlFor={`dep-${n.key}`}>{t('req.depends')}</label>
                      <select id={`dep-${n.key}`} value={n.dependsOn} onChange={(e) => upd(n.key, { dependsOn: e.target.value })}><option value="">—</option>{needs.filter((m) => m.key !== n.key).map((m) => <option key={m.key} value={m.key}>{fnLabel(lang, m.fn)}</option>)}</select></div>}
                  </div>
                  <div className="btn-row" style={{ gap: '1rem' }}>
                    {(FN_BY_ID[n.fn]?.flags ?? []).map((f) => (
                      <label key={f.key} className="check"><input type="checkbox" checked={n.requires[f.key] === true} onChange={(e) => upd(n.key, { requires: { ...n.requires, [f.key]: e.target.checked } })} />{f[lang]}</label>
                    ))}
                    <label className="check"><input type="checkbox" checked={n.acceptSubstitutes} onChange={(e) => upd(n.key, { acceptSubstitutes: e.target.checked })} />{t('req.substitutes')}</label>
                    <label className="check"><input type="checkbox" checked={n.essential} onChange={(e) => upd(n.key, { essential: e.target.checked })} />{t('c.essential')}</label>
                    <button type="button" className="ghost small-btn" onClick={() => setNeeds((xs) => xs.filter((x) => x.key !== n.key))}>{t('c.remove')}</button>
                  </div>
                </li>
              ))}
            </ol>
            {needs.length === 0 && <p className="field-error">{t('req.noNeeds')}</p>}
            <button type="button" className="ghost" onClick={() => setNeeds((xs) => [...xs, { key: uid('dn'), fn: 'food-box', kind: '', label: '', quantity: 1, urgency: 2, essential: true, acceptSubstitutes: true, requires: {}, dependsOn: '' }])}>+ {t('req.add')}</button>
          </div>
          <div className="panel">
            <div className="grid2">
              <div className="field"><label htmlFor="req-zone">{t('give.where')}</label>
                <select id="req-zone" value={zone} onChange={(e) => setZone(e.target.value)}>{c.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select>
                <p className="hint">{t('give.where.note')}</p></div>
              <div className="field"><label className="check" style={{ marginTop: '1.6rem' }}><input type="checkbox" checked={canPickUp} onChange={(e) => setCanPickUp(e.target.checked)} />{t('req.pickup')}</label>
                {canPickUp && <><label htmlFor="req-range">{t('req.pickupRange')}</label><input id="req-range" type="number" min={1} max={50} value={range} onChange={(e) => setRange(Number(e.target.value))} /></>}</div>
            </div>
            <fieldset><legend>{t('req.availability')}</legend><WindowsEditor groups={groups} onChange={setGroups} idPrefix="r" /></fieldset>
            <button className="primary" onClick={save}>{t('req.submit')}</button>
          </div>
        </section>
      )}
    </>
  );
}
