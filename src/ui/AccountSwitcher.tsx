import { useEffect, useMemo, useRef, useState } from 'react';
import type { Participant } from '../engine/types';
import { pkLabel, useT } from './i18n';
import { COORDINATOR, useStore } from './store';

const GROUPS: Array<{ key: string; kinds: Participant['kind'][] }> = [
  { key: 'grp.people', kinds: ['individual', 'family'] },
  { key: 'grp.schools', kinds: ['school', 'university', 'library'] },
  { key: 'grp.nonprofits', kinds: ['nonprofit', 'charity', 'community-center', 'food-pantry', 'shelter', 'volunteer-org', 'public-service'] },
  { key: 'grp.business', kinds: ['business'] },
];

/**
 * Who you are acting as. Live: your own account and the organisations you belong to.
 * Demo: the synthetic personas, searchable and grouped by type (kept apart from real accounts).
 */
export function AccountSwitcher() {
  const { t, lang } = useT();
  const { state, dispatch, mode, me } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const c = state.community;
  const current = state.settings.actingAs;

  const options = useMemo(() => {
    if (mode === 'live') {
      return (me?.identities ?? []).map((i) => ({ p: c.participants.find((x) => x.id === i.id), role: i.role })).filter((x) => x.p).map((x) => ({ id: x.p!.id, name: x.p!.id === COORDINATOR ? t('acting.coordinator') : x.p!.name, kind: x.p!.kind, sub: t(`role.${x.role}`) }));
    }
    const active = c.participants.filter((p) => p.id !== COORDINATOR && (c.goals.some((g) => g.requesterId === p.id) || c.listings.some((l) => l.ownerId === p.id) || c.transport.some((v) => v.ownerId === p.id)));
    return [{ id: COORDINATOR, name: t('acting.coordinator'), kind: 'volunteer-org' as const, sub: t('acting.coordinator.sub') }, ...active.map((p) => ({ id: p.id, name: p.name, kind: p.kind, sub: pkLabel(lang, p.kind) }))];
  }, [mode, me, c, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = options.filter((o) => !q || `${o.name} ${o.sub}`.toLowerCase().includes(q.toLowerCase()));
  const currentOpt = options.find((o) => o.id === current) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close); window.addEventListener('keydown', close);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', close); };
  }, [open]);

  const choose = (id: string) => { void dispatch({ type: 'settings', patch: { actingAs: id } }); setOpen(false); setQ(''); };
  const group = (o: (typeof options)[number]) => (o.id === COORDINATOR ? 'grp.coord' : GROUPS.find((g) => g.kinds.includes(o.kind))?.key ?? 'grp.nonprofits');
  const groups = ['grp.coord', ...GROUPS.map((g) => g.key)].map((key) => ({ key, items: filtered.filter((o) => group(o) === key) })).filter((g) => g.items.length);

  return (
    <div className="switcher" ref={box}>
      <button className="switcher-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((x) => !x)} title={mode === 'demo' ? t('acting.help') : t('acting.help.live')}
        aria-label={`${mode === 'demo' ? t('acting.demoAs') : t('acting.label')}: ${currentOpt?.name ?? '—'}`}>
        <span className="avatar" aria-hidden="true">{(currentOpt?.name ?? '?').slice(0, 1)}</span>
        <span className="switcher-text"><span className="small muted">{mode === 'demo' ? t('acting.demoAs') : t('acting.label')}</span><b>{currentOpt?.name ?? '—'}</b></span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="switcher-pop" role="dialog" aria-label={t('acting.choose')}>
          {options.length > 6 && <input autoFocus type="search" placeholder={t('acting.search')} aria-label={t('acting.search')} value={q} onChange={(e) => setQ(e.target.value)} />}
          {mode === 'demo' && <p className="small muted" style={{ margin: '.4rem .2rem' }}>{t('acting.demoNote')}</p>}
          <div className="switcher-list">
            {groups.map((g) => (
              <div key={g.key} role="group" aria-label={t(g.key)}>
                <div className="switcher-group">{t(g.key)}</div>
                {g.items.map((o) => (
                  <button key={o.id} className={`switcher-item${o.id === current ? ' on' : ''}`} aria-pressed={o.id === current} onClick={() => choose(o.id)}>
                    <span className="avatar" aria-hidden="true">{o.name.slice(0, 1)}</span><span><b>{o.name}</b><br /><span className="small muted">{o.sub}</span></span>
                  </button>
                ))}
              </div>
            ))}
            {!groups.length && <p className="small muted">{t('c.noResults')}</p>}
          </div>
          {mode === 'live' && <a className="small" href="#/org" onClick={() => setOpen(false)}>{t('acting.manageOrgs')}</a>}
        </div>
      )}
    </div>
  );
}
