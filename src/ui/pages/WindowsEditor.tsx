import type { Window } from '../../engine/types';
import { fmtHour, useT } from '../i18n';

export interface WindowGroup { days: number[]; start: number; end: number }

export const groupsToWindows = (gs: WindowGroup[]): Window[] => gs.flatMap((g) => g.days.map((day) => ({ day, start: g.start, end: g.end })));
export function windowsToGroups(ws: Window[]): WindowGroup[] {
  const m = new Map<string, number[]>();
  for (const w of ws) { const k = `${w.start}-${w.end}`; m.set(k, [...(m.get(k) ?? []), w.day]); }
  return [...m.entries()].map(([k, days]) => { const [start, end] = k.split('-').map(Number); return { days: days.sort(), start: start!, end: end! }; });
}

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 6:00 … 22:00

export function WindowsEditor({ groups, onChange, idPrefix }: { groups: WindowGroup[]; onChange: (g: WindowGroup[]) => void; idPrefix: string }) {
  const { t } = useT();
  const upd = (i: number, patch: Partial<WindowGroup>) => onChange(groups.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  return (
    <div>
      {groups.map((g, i) => (
        <div key={i} style={{ borderTop: i ? '1px solid var(--line)' : undefined, paddingTop: i ? '.75rem' : 0, marginBottom: '.75rem' }}>
          <div className="days" role="group" aria-label={t('c.when')}>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <label key={d}><input type="checkbox" checked={g.days.includes(d)} onChange={(e) => upd(i, { days: e.target.checked ? [...g.days, d].sort() : g.days.filter((x) => x !== d) })} />{t(`day.${d}`)}</label>
            ))}
          </div>
          <div className="row" style={{ marginTop: '.5rem', alignItems: 'end', flexWrap: 'wrap' }}>
            <div><label htmlFor={`${idPrefix}-s${i}`}>{t('give.from')}</label>
              <select id={`${idPrefix}-s${i}`} value={g.start} onChange={(e) => upd(i, { start: Number(e.target.value) })}>{HOURS.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}</select></div>
            <div><label htmlFor={`${idPrefix}-e${i}`}>{t('give.to')}</label>
              <select id={`${idPrefix}-e${i}`} value={g.end} onChange={(e) => upd(i, { end: Number(e.target.value) })}>{HOURS.map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}</select></div>
            {groups.length > 1 && <button type="button" className="ghost small-btn" onClick={() => onChange(groups.filter((_, j) => j !== i))}>{t('c.remove')}</button>}
          </div>
        </div>
      ))}
      <button type="button" className="ghost small-btn" onClick={() => onChange([...groups, { days: [5], start: 10, end: 14 }])}>+ {t('c.add')}</button>
    </div>
  );
}
