import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, FN_BY_ID, FUNCTIONS, KIND_BY_ID, KINDS } from '../engine/catalog';
import { useT } from './i18n';

export interface KindChoice { kind: string; custom?: { label: string; fn: string; bulky: boolean } }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Ranks catalog kinds for a typed query (labels in both languages and keywords). */
export function searchKinds(q: string, limit = 8) {
  const n = norm(q.trim());
  if (!n) return [];
  const words = n.split(/\s+/);
  return KINDS.map((k) => {
    const hay = [k.label.en, k.label.es, ...k.keywords].map(norm);
    let score = 0;
    for (const h of hay) {
      if (h === n) score = Math.max(score, 100);
      else if (h.startsWith(n)) score = Math.max(score, 80);
      else if (h.includes(n)) score = Math.max(score, 60);
      else if (words.every((w) => h.includes(w))) score = Math.max(score, 40);
    }
    return { k, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.k.label.en.localeCompare(b.k.label.en)).slice(0, limit).map((x) => x.k);
}

/**
 * Accessible combobox: type to search the catalog in English or Spanish, or add your own item.
 * A custom item asks only what it is used for (so it can be matched) and whether it is bulky (for transport).
 */
export function KindPicker({ value, onChange, invalid, id = 'g-kind' }: { value: KindChoice; onChange: (v: KindChoice) => void; invalid?: boolean; id?: string }) {
  const { t, lang } = useT();
  const current = value.custom ? value.custom.label : KIND_BY_ID[value.kind]?.label[lang] ?? '';
  const [q, setQ] = useState(current);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [customOpen, setCustomOpen] = useState(!!value.custom);
  // keep the text in step when the choice changes from outside (e.g. filled from a description)
  useEffect(() => { setQ(current); setCustomOpen(!!value.custom); }, [value.kind, value.custom?.label]); // eslint-disable-line react-hooks/exhaustive-deps
  const listId = `${id}-list`;
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchKinds(q), [q]);
  const showCustom = q.trim().length >= 2 && !results.some((k) => norm(k.label[lang]) === norm(q));
  const total = results.length + (showCustom ? 1 : 0);

  const pick = (kindId: string) => { const k = KIND_BY_ID[kindId]!; onChange({ kind: kindId }); setQ(k.label[lang]); setOpen(false); setCustomOpen(false); };
  const pickCustom = () => {
    const fn = value.custom?.fn ?? '';
    onChange({ kind: fn ? `custom:${fn}` : '', custom: { label: q.trim().slice(0, 60), fn, bulky: value.custom?.bulky ?? false } });
    setOpen(false); setCustomOpen(true);
  };

  return (
    <div className="kindpicker">
      <label htmlFor={id}>{t('give.whatIsIt')}</label>
      <input id={id} ref={input} role="combobox" aria-expanded={open && total > 0} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={open && total ? `${id}-opt-${active}` : undefined} aria-invalid={invalid} placeholder={t('give.whatIsIt.ph')} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => q && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(total - 1, a + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === 'Enter' && open && total) { e.preventDefault(); if (active < results.length) pick(results[active]!.id); else pickCustom(); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {open && total > 0 && (
        <ul id={listId} role="listbox" className="combo-list" aria-label={t('give.whatIsIt')}>
          {results.map((k, i) => (
            <li key={k.id} id={`${id}-opt-${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(k.id); }}>
              <b>{k.label[lang]}</b> <span className="small muted">{CATEGORIES.find((c) => c.id === FN_BY_ID[k.fn]?.category)?.[lang]}</span>
            </li>
          ))}
          {showCustom && (
            <li id={`${id}-opt-${results.length}`} role="option" aria-selected={active === results.length} className={active === results.length ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pickCustom(); }}>
              {t('give.custom.add', { label: q.trim() })}
            </li>
          )}
        </ul>
      )}
      {value.kind && !value.custom && <p className="hint">{t('give.kind.chosen', { label: KIND_BY_ID[value.kind]?.label[lang] ?? '' })}</p>}
      {customOpen && value.custom && (
        <div className="custom-kind">
          <p className="small">{t('give.custom.help', { label: value.custom.label })}</p>
          <div className="field">
            <label htmlFor={`${id}-fn`}>{t('give.custom.fn')}</label>
            <select id={`${id}-fn`} value={value.custom.fn} aria-invalid={invalid && !value.custom.fn} onChange={(e) => onChange({ kind: e.target.value ? `custom:${e.target.value}` : '', custom: { ...value.custom!, fn: e.target.value } })}>
              <option value="">—</option>
              {CATEGORIES.map((c) => (
                <optgroup key={c.id} label={c[lang]}>
                  {FUNCTIONS.filter((f) => f.category === c.id).map((f) => <option key={f.id} value={f.id}>{f.label[lang]}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <label className="check"><input type="checkbox" checked={value.custom.bulky} onChange={(e) => onChange({ ...value, custom: { ...value.custom!, bulky: e.target.checked } })} />{t('give.custom.bulky')}</label>
        </div>
      )}
    </div>
  );
}
