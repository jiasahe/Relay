import { useState } from 'react';
import { KINDS } from '../../engine/catalog';
import { findDuplicates, findStale } from '../../engine/validate';
import { download, isOrg, participant, participantName, toast } from '../common';
import { kindLabel, pkLabel, useT } from '../i18n';
import { COORDINATOR, uid, useStore, type AppState, type Member } from '../store';

export function Org() {
  const { t, lang } = useT();
  const { state, plan, dispatch } = useStore();
  const c = state.community;
  const me = participant(c, state.settings.actingAs);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Member['role']>('editor');
  if (!isOrg(me)) return <><h1>{t('org.title')}</h1><div className="callout plain">{t('org.notOrg')}</div></>;
  const org = me!;
  const members = state.members[org.id] ?? [{ id: 'm0', name: `${org.name} (you)`, role: 'admin' as const }];
  const mine = c.listings.filter((l) => l.ownerId === org.id);
  const allocated = (id: string) => plan.allocations.filter((a) => a.listingId === id).reduce((s, a) => s + a.quantity, 0);
  const stale = findStale(mine, plan, state.now);
  const dups = findDuplicates(mine);
  const reports = state.reports.filter((r) => r.status === 'open');
  const wish = state.wishlist[org.id] ?? [];
  const completed = state.locked.filter((a) => a.state === 'completed');
  const given = completed.filter((a) => mine.some((l) => l.id === a.listingId));
  const received = completed.filter((a) => c.goals.find((g) => g.id === a.goalId)?.requesterId === org.id);

  const exportCsv = () => {
    const rows = [['direction', 'item', 'quantity', 'counterparty', 'state'], ...[...plan.allocations, ...state.locked.filter((a) => a.state === 'completed')]
      .filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i)
      .flatMap((a) => {
        const l = c.listings.find((x) => x.id === a.listingId); const g = c.goals.find((x) => x.id === a.goalId);
        if (!l || !g) return [];
        if (l.ownerId === org.id) return [['given', kindLabel('en', l.kind), String(a.quantity), participantName(c, g.requesterId), a.state]];
        if (g.requesterId === org.id) return [['received', kindLabel('en', l.kind), String(a.quantity), participantName(c, l.ownerId), a.state]];
        return [];
      })];
    download(`relay-impact-${org.id}.csv`, rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  };

  return (
    <>
      <div className="page-head"><div><h1>{org.name}</h1>
        <div className="meta"><span>{pkLabel(lang, org.kind)}</span><span>{org.verified ? `✓ ${t('c.verified')}` : t('c.unverified')}</span><span>{t('c.languages')}: {org.languages.join(', ')}</span></div>
        <p className="small muted">{t('org.verifiedHow')}</p></div>
        <div className="btn-row"><button onClick={exportCsv}>{t('org.export')}</button><a className="btn" href="#/give">{t('give.bulk')}</a></div>
      </div>
      <div className="stats" style={{ marginBottom: '1rem' }}>
        <div className="stat"><b>{mine.filter((l) => l.status === 'active').length}</b><span>{t('org.inventory')}</span></div>
        <div className="stat"><b>{given.reduce((s, a) => s + a.quantity, 0)}</b><span>{t('imp.given')}</span></div>
        <div className="stat"><b>{received.reduce((s, a) => s + a.quantity, 0)}</b><span>{t('imp.received')}</span></div>
      </div>
      <div className="split">
        <section className="panel" aria-labelledby="inv-h">
          <h2 id="inv-h">{t('org.inventory')}</h2>
          {mine.length === 0 ? <p className="muted">{t('c.empty')}</p> : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label={t('org.inventory')}><table>
              <thead><tr><th>{t('give.titleF')}</th><th className="num">{t('c.qty')}</th><th className="num">{t('org.allocated', { n: '' })}</th><th>{t('c.status')}</th><th /></tr></thead>
              <tbody>{mine.map((l) => (
                <tr key={l.id}>
                  <td>{l.title}<div className="small muted">{kindLabel(lang, l.kind)}</div></td>
                  <td className="num">
                    <label className="sr-only" htmlFor={`q-${l.id}`}>{t('c.qty')}</label>
                    <input id={`q-${l.id}`} type="number" min={0} value={l.quantity} style={{ width: '5rem' }} onChange={(e) => dispatch({ type: 'update-listing', id: l.id, patch: { quantity: Math.max(0, Number(e.target.value)) } })} />
                  </td>
                  <td className="num">{allocated(l.id)}</td>
                  <td>{l.status === 'active' ? t('c.available') : l.status === 'paused' ? t('org.pause') : t('org.withdraw')}</td>
                  <td className="btn-row">
                    {l.status === 'active' && <button className="small-btn" onClick={() => dispatch({ type: 'update-listing', id: l.id, patch: { status: 'paused' } })}>{t('org.pause')}</button>}
                    {l.status === 'paused' && <button className="small-btn" onClick={() => dispatch({ type: 'update-listing', id: l.id, patch: { status: 'active' } })}>{t('org.resume')}</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <p className="small muted" style={{ marginTop: '.5rem' }}>{t('org.surplus')}: {stale.length} · {t('com.dups')}: {dups.length}</p>
        </section>
        <section>
          <div className="panel">
            <h2>{t('org.members')}</h2>
            <ul className="list">{members.map((m) => (
              <li key={m.id} className="row" style={{ alignItems: 'center' }}>
                <span className="grow">{m.name}</span>
                <label className="sr-only" htmlFor={`role-${m.id}`}>{t('org.members')}</label>
                <select id={`role-${m.id}`} value={m.role} style={{ width: 'auto' }} onChange={(e) => dispatch({ type: 'members', orgId: org.id, members: members.map((x) => (x.id === m.id ? { ...x, role: e.target.value as Member['role'] } : x)) })}>
                  {(['admin', 'editor', 'viewer'] as const).map((r) => <option key={r} value={r}>{t(`org.role.${r}`)}</option>)}</select>
                {members.length > 1 && <button className="ghost small-btn" onClick={() => dispatch({ type: 'members', orgId: org.id, members: members.filter((x) => x.id !== m.id) })}>{t('c.remove')}</button>}
              </li>))}</ul>
            <form className="row" style={{ marginTop: '.5rem', alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; dispatch({ type: 'members', orgId: org.id, members: [...members, { id: uid('mem'), name: name.trim(), role }] }); setName(''); }}>
              <div className="grow"><label htmlFor="mem-name">{t('org.memberName')}</label><input id="mem-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div><label htmlFor="mem-role" className="sr-only">{t('org.members')}</label><select id="mem-role" value={role} onChange={(e) => setRole(e.target.value as Member['role'])}>{(['admin', 'editor', 'viewer'] as const).map((r) => <option key={r} value={r}>{t(`org.role.${r}`)}</option>)}</select></div>
              <button type="submit">{t('org.addMember')}</button>
            </form>
          </div>
          <div className="panel">
            <h2>{t('org.wishlist')}</h2>
            <p className="small muted">{t('org.wishlist.help')}</p>
            <div className="days">{KINDS.slice(0, 24).map((k) => (
              <label key={k.id}><input type="checkbox" checked={wish.includes(k.id)} onChange={(e) => dispatch({ type: 'wishlist', who: org.id, kinds: e.target.checked ? [...wish, k.id] : wish.filter((x) => x !== k.id) })} />{k.label[lang]}</label>
            ))}</div>
          </div>
          {(org.id === COORDINATOR || org.verified) && (
            <div className="panel">
              <h2>{t('org.moderation')}</h2>
              {reports.length === 0 ? <p className="muted">{t('org.noReports')}</p> : <ul className="list">{reports.map((r) => {
                const target = r.targetType === 'listing' ? c.listings.find((l) => l.id === r.targetId)?.title : c.goals.find((g) => g.id === r.targetId)?.title;
                return <li key={r.id}><b>{target}</b> — {t(`rep.${r.reason}`)}{r.note ? `: ${r.note}` : ''}
                  <div className="btn-row" style={{ marginTop: '.3rem' }}>
                    <button className="small-btn" onClick={() => dispatch({ type: 'moderate', reportId: r.id, status: 'dismissed' })}>{t('org.dismiss')}</button>
                    {r.targetType === 'listing' && <button className="small-btn danger" onClick={() => dispatch({ type: 'moderate', reportId: r.id, status: 'removed' })}>{t('org.takeDown')}</button>}
                  </div></li>;
              })}</ul>}
            </div>
          )}
          <div className="panel">
            <div className="btn-row">
              <button onClick={() => download('relay-demo-data.json', JSON.stringify(state, null, 1), 'application/json')}>{t('org.exportJson')}</button>
              <label className="btn" style={{ margin: 0, fontWeight: 400 }}>{t('org.importJson')}
                <input type="file" accept="application/json" className="sr-only" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  try { const s = JSON.parse(await f.text()) as AppState; if (s.version !== 2 || !s.community) throw new Error('bad'); dispatch({ type: 'replace', state: s }); toast('✓'); } catch { toast(t('c.error')); }
                }} /></label>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
