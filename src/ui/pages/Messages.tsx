import { redact } from '../../engine/extract';
import { useState } from 'react';
import { participantName } from '../common';
import { kindLabel, useT } from '../i18n';
import { COORDINATOR, uid, useStore, type Message } from '../store';

/** Renders system messages (stored as codes) in the reader's language. */
export function useMessageText() {
  const { t } = useT();
  const { state } = useStore();
  return (m: Message) => {
    if (!m.system) return m.text;
    const [code, a = '', b = ''] = m.text.split('|');
    const vname = (id: string) => state.community.transport.find((v) => v.id === id)?.name ?? (id || '—');
    switch (code) {
      case 'reserved': return t('msg.sys.reserved', { by: participantName(state.community, a) || a });
      case 'confirmed': return t('msg.sys.confirmed');
      case 'collected': return t('msg.sys.collected');
      case 'delivered': return t('msg.sys.delivered');
      case 'completed': return t('msg.sys.completed');
      case 'transport-changed': return t('msg.sys.transport', { from: vname(a), to: vname(b) });
      case 'item-withdrawn': return t('msg.sys.withdrawn');
      default: return m.text;
    }
  };
}

export function Messages() {
  const { t, lang } = useT();
  const { state, dispatch } = useStore();
  const c = state.community;
  const me = state.settings.actingAs;
  const text = useMessageText();
  const threadIds = [...new Set(state.messages.map((m) => m.thread))];
  // a thread belongs to the people in that allocation (requester, donor, driver); the coordinator sees all
  const visible = threadIds.filter((id) => {
    if (me === COORDINATOR) return true;
    const [listingId, needId] = id.split('>');
    const l = c.listings.find((x) => x.id === listingId);
    const g = c.goals.find((x) => x.needs.some((n) => n.id === needId));
    const a = state.locked.find((x) => x.id === id);
    const driver = c.transport.find((v) => v.id === a?.transportId)?.ownerId;
    return l?.ownerId === me || g?.requesterId === me || driver === me;
  });
  const [open, setOpen] = useState<string | null>(visible[0] ?? null);
  const [draft, setDraft] = useState('');
  const title = (id: string) => {
    const [listingId, needId] = id.split('>');
    const l = c.listings.find((x) => x.id === listingId);
    const g = c.goals.find((x) => x.needs.some((n) => n.id === needId));
    return t('msg.thread', { item: l ? kindLabel(lang, l.kind) : listingId ?? '', who: g?.title ?? '' });
  };
  const thread = state.messages.filter((m) => m.thread === open);
  return (
    <>
      <div className="page-head"><div><h1>{t('msg.title')}</h1><p className="muted">{t('msg.local')}</p></div></div>
      {visible.length === 0 ? <div className="empty"><p>{t('msg.none')}</p><a className="btn" href="#/plans">{t('nav.plans')}</a></div> : (
        <div className="split wl">
          <ul className="list panel" aria-label={t('msg.title')}>
            {visible.map((id) => <li key={id}><button className={open === id ? 'primary small-btn' : 'ghost small-btn'} style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left' }} aria-current={open === id} onClick={() => setOpen(id)}>{title(id)}</button></li>)}
          </ul>
          {open && (
            <section className="panel" aria-label={title(open)}>
              <h2>{title(open)}</h2>
              <div role="log" aria-live="polite" style={{ minHeight: '8rem' }}>
                {thread.map((m) => (
                  <div key={m.id} className={`msg${m.system ? ' sys' : ''}${m.from === me ? ' me' : ''}`}>
                    {!m.system && <div className="small muted">{participantName(c, m.from)}</div>}
                    {text(m)}
                  </div>
                ))}
              </div>
              <form className="row" style={{ marginTop: '.75rem' }} onSubmit={(e) => { e.preventDefault(); if (!draft.trim()) return; dispatch({ type: 'message', message: { id: uid('m'), thread: open, from: me, text: draft.trim(), at: Date.now() } }); setDraft(''); }}>
                <label htmlFor="msg-draft" className="sr-only">{t('msg.ph')}</label>
                <input id="msg-draft" className="grow" value={draft} placeholder={t('msg.ph')} onChange={(e) => setDraft(e.target.value)} />
                <button className="primary" type="submit">{t('msg.send')}</button>
              </form>
              {redact(draft).removed.length > 0 && <p className="callout warn small" role="status">{t('msg.sensitive', { types: [...new Set(redact(draft).removed.map((r) => t(`sens.${r.type}`)))].join(', ') })}</p>}
            </section>
          )}
        </div>
      )}
    </>
  );
}
