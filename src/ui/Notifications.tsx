import { useEffect, useRef, useState } from 'react';
import { go, participantName } from './common';
import { useT } from './i18n';
import { useStore, type Notice } from './store';

/** In-app notifications for the identity you are acting as (stored with the community; no email/SMS is sent). */
export function Notifications() {
  const { t } = useT();
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const me = state.settings.actingAs;
  const mine = state.notices.filter((n) => n.to === me).slice().reverse();
  const readAt = state.noticesRead[me] ?? 0;
  const unread = mine.filter((n) => n.at > readAt).length;
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close); window.addEventListener('keydown', close);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', close); };
  }, [open]);
  const text = (n: Notice) => {
    const p = { ...n.p } as Record<string, string | number>;
    if (typeof p.from === 'string') p.from = participantName(state.community, p.from);
    if (typeof p.listing === 'string') p.listing = state.community.listings.find((l) => l.id === p.listing)?.title ?? '';
    if (typeof p.goal === 'string') p.goal = state.community.goals.find((g) => g.id === p.goal)?.title ?? '';
    if (typeof p.org === 'string') p.org = participantName(state.community, p.org);
    return t(`nt.${n.code}`, p);
  };
  const toggle = () => {
    setOpen((x) => !x);
    if (!open && unread) void dispatch({ type: 'read-notices', who: me, at: Date.now() });
  };
  return (
    <div className="notif" ref={box}>
      <button className="icon-btn" aria-label={unread ? t('nt.unread', { n: unread }) : t('nt.title')} aria-expanded={open} onClick={toggle}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.5L4.5 16h15L18 12.5V9a6 6 0 0 0-6-6Zm-2 15a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        {unread > 0 && <span className="badge-dot">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="notif-pop" role="dialog" aria-label={t('nt.title')}>
          <h2 style={{ fontSize: '1rem', margin: '0 0 .4rem' }}>{t('nt.title')}</h2>
          {!mine.length && <p className="small muted">{t('nt.none')}</p>}
          <ul className="notif-list">
            {mine.slice(0, 30).map((n) => (
              <li key={n.id} className={n.at > readAt ? 'new' : ''}>
                <button className="linklike" onClick={() => { setOpen(false); if (n.link) go(n.link); }}>{text(n)}</button>
                <span className="small muted">{new Date(n.at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
          <p className="small muted" style={{ margin: '.4rem 0 0' }}>{t('nt.inAppOnly')}</p>
        </div>
      )}
    </div>
  );
}
