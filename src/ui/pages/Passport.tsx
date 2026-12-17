import { Fragment, useEffect, useState } from 'react';
import { displayName, participant, zoneName } from '../common';
import { kindLabel, pkLabel, useT } from '../i18n';
import { COORDINATOR, partiesOf, useStore } from '../store';

const HOUSEHOLD = new Set(['individual', 'family']);

/**
 * Resource passport: one item's own record — what it is, its condition and checks, and every handoff it has been
 * through (including loans coming back). Households are never named unless you are one of the people involved.
 */
export function Passport({ id }: { id: string }) {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const l = c.listings.find((x) => x.id === id);
  const [qr, setQr] = useState('');
  const url = `${location.origin}${location.pathname}#/passport/${id}`;
  useEffect(() => { import('qrcode').then((m) => m.default.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })).then(setQr).catch(() => setQr('')); }, [url]);
  if (!l) return <div className="empty"><p>{t('pp.notFound')}</p></div>;
  const me = state.settings.actingAs;
  const owner = participant(c, l.ownerId);
  const who = (pid: string, allocParties: string[]) => {
    const p = participant(c, pid);
    if (!p) return t('pp.someone');
    if (HOUSEHOLD.has(p.kind) && pid !== me && me !== COORDINATOR && !allocParties.includes(me)) return t('pp.household', { zone: zoneName(c, p.zone) });
    return displayName(p.name);
  };
  const handoffs = [...state.locked, ...plan.allocations.filter((a) => a.state === 'proposed')].filter((a, i, arr) => a.listingId === id && arr.findIndex((b) => b.id === a.id) === i);
  const d = l.details ?? {};
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">{t('pp.eyebrow')}</p><h1>{l.custom?.label ?? l.title}</h1>
        <div className="meta"><span>{l.custom?.label ?? kindLabel(lang, l.kind)}</span><span>{t(`cond.${l.condition}`)}</span><span>{zoneName(c, l.zone)}</span>{l.synthetic && <span className="tag">{t('c.synthetic')}</span>}</div></div></div>
      <div className="split">
        <section className="panel" aria-labelledby="pp-what">
          <h2 id="pp-what" className="h3">{t('pp.item')}</h2>
          {l.photo && <img src={l.photo} alt="" style={{ maxHeight: 180, borderRadius: 8 }} />}
          <dl className="kv">
            <dt>{t('c.qty')}</dt><dd>{l.quantity}</dd>
            {Object.entries(l.attributes).map(([k, v]) => <Fragment key={k}><dt>{t(`req.${k}`)}</dt><dd>{String(v)}</dd></Fragment>)}
            <dt>{t('pp.from')}</dt><dd>{owner ? (HOUSEHOLD.has(owner.kind) ? t('pp.neighbour', { zone: zoneName(c, owner.zone) }) : owner.name) : '—'}{owner && !HOUSEHOLD.has(owner.kind) && <> · {pkLabel(lang, owner.kind)} · {owner.verified ? t('c.verified') : t('c.unverified')}</>}</dd>
            <dt>{t('pp.mode')}</dt><dd>{t(`pp.mode.${l.mode}`, { days: l.lendDays ?? 0 })}</dd>
            <dt>{t('pp.listed')}</dt><dd>{new Date(l.createdAt).toLocaleDateString(lang)}</dd>
            {d.dimensions && <><dt>{t('give.dim')}</dt><dd>{d.dimensions}</dd></>}
            {d.weightKg != null && <><dt>{t('give.weight')}</dt><dd>{d.weightKg}</dd></>}
            {d.bestBefore && <><dt>{t('pp.bestBefore')}</dt><dd>{d.bestBefore}</dd></>}
            {d.sealed != null && <><dt>{t('pp.sealed')}</dt><dd>{d.sealed ? t('c.yes') : t('c.no')}</dd></>}
            {d.allergens && <><dt>{t('pp.allergens')}</dt><dd>{d.allergens}</dd></>}
            {l.restrictions.length > 0 && <><dt>{t('pp.restrictions')}</dt><dd>{l.restrictions.map((r) => t(`r.${r === 'organizations-only' ? 'orgs-only' : r}`)).join(', ')}</dd></>}
          </dl>
          <p className="small muted">{t('pp.selfReported')}</p>
        </section>
        <section className="panel" aria-labelledby="pp-qr">
          <h2 id="pp-qr" className="h3">{t('pp.qr')}</h2>
          {qr ? <div className="qr" style={{ maxWidth: 180 }} role="img" aria-label={t('pp.qr.aria')} dangerouslySetInnerHTML={{ __html: qr }} /> : null}
          <p className="small muted">{t('pp.qr.help')}</p>
          <button className="small-btn" onClick={() => window.print()}>{t('pp.print')}</button>
        </section>
      </div>
      <section className="panel" aria-labelledby="pp-chain" style={{ marginTop: '1rem' }}>
        <h2 id="pp-chain" className="h3">{t('pp.chain')}</h2>
        {!handoffs.length ? <p className="small">{t('pp.chain.none')}</p> : <ol className="timeline">
          {handoffs.map((a) => {
            const g = c.goals.find((x) => x.id === a.goalId);
            const parties = partiesOf(c, a);
            const h = state.history[a.id] ?? [];
            return (
              <li key={a.id}>
                <b>{a.quantity}× → {g ? who(g.requesterId, parties) : '—'}</b> <span className={`state ${a.state}`}>{t(`state.${a.state}`)}</span>
                <span className="small muted"> · {t(`route.${a.route}`)}</span>
                {h.length > 0 && <ol className="journey">{h.map((e, i) => <li key={i}>{new Date(e.at).toLocaleString(lang)} — {t(`state.${e.state}`)}{e.state === 'delivered' ? ` · ${t('pp.verified')}` : ''}</li>)}</ol>}
                {l.mode === 'lend' && a.state === 'completed' && <p className="small">{t('pp.loanBack')}</p>}
              </li>
            );
          })}
        </ol>}
      </section>
    </>
  );
}
