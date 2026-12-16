import { useMemo, useState } from 'react';
import { CATEGORIES } from '../../engine/catalog';
import { buildMap, DEFAULT_FILTERS, type MapFilters, type TransportFilter } from '../../engine/mapdata';
import { participant, participantName, zoneName } from '../common';
import { fnLabel, kindLabel, unmetLabel, useT } from '../i18n';
import { COORDINATOR, useStore } from '../store';

type Layer = 'resources' | 'requests' | 'orgs' | 'coverage' | 'routes' | 'shortages';
const LAYERS: Layer[] = ['resources', 'requests', 'orgs', 'coverage', 'routes', 'shortages'];
type Sel = { type: 'resource' | 'request' | 'org' | 'driver' | 'zone'; id: string } | null;

const K = 40; // px per km
const PAD = 1.6; // km of margin

export function MapPage() {
  const { t, lang } = useT();
  const { state, plan } = useStore();
  const c = state.community;
  const me = participant(c, state.settings.actingAs);
  const [f, setF] = useState<MapFilters>({ ...DEFAULT_FILTERS, origin: me?.zone });
  const DEFAULT_LAYERS: Layer[] = ['resources', 'requests', 'orgs', 'routes', 'shortages'];
  const [layers, setLayers] = useState<Set<Layer>>(new Set(DEFAULT_LAYERS));
  const [sel, setSel] = useState<Sel>(null);
  const d = useMemo(() => buildMap(c, plan, f), [c, plan, f]);
  const xs = c.zones.map((z) => z.x), ys = c.zones.map((z) => z.y);
  const minX = Math.min(...xs) - PAD, maxX = Math.max(...xs) + PAD, minY = Math.min(...ys) - PAD, maxY = Math.max(...ys) + PAD;
  const W = (maxX - minX) * K, H = (maxY - minY) * K;
  const px = (x: number) => (x - minX) * K;
  const py = (y: number) => (maxY - y) * K; // north up
  const on = (l: Layer) => layers.has(l);
  const toggle = (l: Layer) => setLayers((s) => { const n = new Set(s); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  const key = (e: React.KeyboardEvent, s: Sel) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(s); } };
  const maxMissing = Math.max(1, ...d.zones.map((z) => z.missing));
  const canSeeNames = state.settings.actingAs === COORDINATOR;

  return (
    <>
      <div className="page-head"><div><h1>{t('map.title')}</h1><p className="muted" style={{ maxWidth: '48rem' }}>{t('map.lede')}</p></div></div>
      <div className="map-layout">
        <aside className="panel map-filters" aria-labelledby="mf-h">
          <h2 id="mf-h" className="h3">{t('map.filters')}</h2>
          <fieldset><legend>{t('map.layers')}</legend>
            {LAYERS.map((l) => <label key={l} className="check"><input type="checkbox" checked={on(l)} onChange={() => toggle(l)} /><span className={`swatch sw-${l}`} aria-hidden="true" />{t(`map.l.${l}`)}</label>)}
          </fieldset>
          <div className="field"><label htmlFor="mf-cat">{t('map.f.category')}</label>
            <select id="mf-cat" value={f.categories[0] ?? ''} onChange={(e) => setF({ ...f, categories: e.target.value ? [e.target.value] : [] })}>
              <option value="">{t('map.f.all')}</option>{CATEGORIES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
            </select></div>
          <div className="field"><label htmlFor="mf-urg">{t('map.f.urgency')}</label>
            <select id="mf-urg" value={f.minUrgency} onChange={(e) => setF({ ...f, minUrgency: Number(e.target.value) as 1 | 2 | 3 })}>
              <option value={1}>{t('map.f.urg1')}</option><option value={2}>{t('map.f.urg2')}</option><option value={3}>{t('map.f.urg3')}</option>
            </select></div>
          <label className="check"><input type="checkbox" checked={f.availableOnly} onChange={(e) => setF({ ...f, availableOnly: e.target.checked })} />{t('map.f.available')}</label>
          <div className="field"><label htmlFor="mf-dist">{t('map.f.distance')}</label>
            <div className="row" style={{ gap: '.4rem' }}>
              <select id="mf-dist" value={f.maxKm ?? ''} onChange={(e) => setF({ ...f, maxKm: e.target.value ? Number(e.target.value) : undefined })}>
                <option value="">{t('map.f.anyDist')}</option>{[2, 4, 6, 9].map((k) => <option key={k} value={k}>{t('map.f.within', { k })}</option>)}
              </select>
              <select aria-label={t('map.f.from')} value={f.origin ?? ''} onChange={(e) => setF({ ...f, origin: e.target.value })} disabled={f.maxKm === undefined}>
                {c.zones.map((z) => <option key={z.id} value={z.id}>{t('map.f.of', { zone: z.name })}</option>)}
              </select>
            </div></div>
          <div className="field"><label htmlFor="mf-tr">{t('map.f.transport')}</label>
            <select id="mf-tr" value={f.transport} onChange={(e) => setF({ ...f, transport: e.target.value as TransportFilter })}>
              {(['any', 'volunteer', 'self', 'blocked'] as const).map((x) => <option key={x} value={x}>{t(`map.f.tr.${x}`)}</option>)}
            </select><p className="hint">{t('map.f.transport.help')}</p></div>
          <button className="ghost small-btn" onClick={() => { setF({ ...DEFAULT_FILTERS, origin: me?.zone }); setLayers(new Set(DEFAULT_LAYERS)); }}>{t('map.reset')}</button>
        </aside>

        <div className="panel map-canvas">
          <p className="small muted" style={{ marginTop: 0 }}>{t('map.counts', { r: d.resources.length, q: d.requests.length, o: d.orgs.length, v: d.coverage.length, f: d.flows.length })}</p>
          <svg viewBox={`0 0 ${W} ${H}`} className="cmap" role="group" aria-label={t('map.aria')}>
            <rect x={0} y={0} width={W} height={H} className="cmap-bg" />
            {/* 1 km grid */}
            {Array.from({ length: Math.ceil(maxX - minX) }, (_, i) => <line key={`gx${i}`} x1={i * K} y1={0} x2={i * K} y2={H} className="grid" />)}
            {Array.from({ length: Math.ceil(maxY - minY) }, (_, i) => <line key={`gy${i}`} x1={0} y1={i * K} x2={W} y2={i * K} className="grid" />)}
            {on('coverage') && d.coverage.map((v) => <circle key={v.id} cx={px(v.x)} cy={py(v.y)} r={v.rangeKm * K} className={`cover ${v.trips >= v.maxTrips ? 'full' : ''}`} />)}
            {f.origin && f.maxKm !== undefined && (() => { const z = c.zones.find((x) => x.id === f.origin)!; return <circle cx={px(z.x)} cy={py(z.y)} r={f.maxKm * K} className="radius" />; })()}
            {on('shortages') && d.zones.filter((z) => z.missing > 0).map((z) => (
              <g key={`s${z.id}`} role="button" tabIndex={0} aria-label={t('map.zoneAria', { zone: z.name, missing: z.missing, blocked: z.transportBlocked })} onClick={() => setSel({ type: 'zone', id: z.id })} onKeyDown={(e) => key(e, { type: 'zone', id: z.id })}>
                <circle cx={px(z.x)} cy={py(z.y)} r={14 + 34 * Math.sqrt(z.missing / maxMissing)} className="shortage" />
                {z.transportBlocked > 0 && <circle cx={px(z.x)} cy={py(z.y)} r={18 + 34 * Math.sqrt(z.missing / maxMissing)} className="bottleneck" />}
              </g>
            ))}
            {on('routes') && d.flows.map((fl) => <line key={fl.id} x1={px(fl.from.x)} y1={py(fl.from.y)} x2={px(fl.to.x)} y2={py(fl.to.y)} className={`flow r-${fl.route} s-${fl.state}`} strokeWidth={0.8 + Math.min(2.5, Math.sqrt(fl.quantity) * 0.6)}><title>{fnLabel(lang, fl.fn)} ×{fl.quantity} · {t(`route.${fl.route}`)} · {t(`state.${fl.state}`)}</title></line>)}
            {on('orgs') && d.orgs.map((o) => (
              <g key={o.id} role="button" tabIndex={0} aria-label={`${o.name}${o.verified ? ` (${t('c.verified')})` : ''}`} onClick={() => setSel({ type: 'org', id: o.id })} onKeyDown={(e) => key(e, { type: 'org', id: o.id })}>
                <rect x={px(o.x) - 6} y={py(o.y) - 6} width={12} height={12} rx={2} className={`m-org ${sel?.id === o.id ? 'sel' : ''}`} />
              </g>
            ))}
            {on('resources') && d.resources.map((m) => (
              <g key={m.id} role="button" tabIndex={0} aria-label={t('map.resAria', { kind: kindLabel(lang, m.kind), left: m.left, units: m.units, zone: zoneName(c, m.zone) })} onClick={() => setSel({ type: 'resource', id: m.id })} onKeyDown={(e) => key(e, { type: 'resource', id: m.id })}>
                <circle cx={px(m.x)} cy={py(m.y)} r={4 + Math.min(5, Math.sqrt(m.units))} className={`m-res ${m.left === 0 ? 'used' : ''} ${sel?.id === m.id ? 'sel' : ''}`} />
              </g>
            ))}
            {on('requests') && d.requests.map((m) => (
              <g key={m.id} role="button" tabIndex={0} aria-label={t('map.reqAria', { what: m.fns.map((x) => fnLabel(lang, x)).join(', '), matched: m.matched, needed: m.needed, zone: zoneName(c, m.zone) })} onClick={() => setSel({ type: 'request', id: m.id })} onKeyDown={(e) => key(e, { type: 'request', id: m.id })}>
                <path d={`M${px(m.x)} ${py(m.y) - 8} L${px(m.x) + 7} ${py(m.y) + 5} L${px(m.x) - 7} ${py(m.y) + 5} Z`} className={`m-req u${m.urgency} ${m.matched >= m.needed ? 'met' : ''} ${sel?.id === m.id ? 'sel' : ''}`} />
              </g>
            ))}
            {c.zones.map((z) => <text key={`t${z.id}`} x={px(z.x)} y={py(z.y) - 30} textAnchor="middle" className="zone-label" aria-hidden="true">{z.name}</text>)}
            {on('coverage') && d.coverage.map((v) => <text key={`vt${v.id}`} x={px(v.x)} y={py(v.y) + 30} textAnchor="middle" className="cover-label" aria-hidden="true">🚐</text>)}
          </svg>
          <ul className="legend small" aria-label={t('map.legend')}>
            <li><span className="lg lg-res" />{t('map.lg.res')}</li><li><span className="lg lg-req" />{t('map.lg.req')}</li><li><span className="lg lg-org" />{t('map.lg.org')}</li>
            <li><span className="lg lg-vol" />{t('map.lg.vol')}</li><li><span className="lg lg-self" />{t('map.lg.self')}</li><li><span className="lg lg-short" />{t('map.lg.short')}</li><li><span className="lg lg-bn" />{t('map.lg.bn')}</li>
          </ul>
          <p className="small muted">{t('map.privacy')}</p>
        </div>

        <aside className="panel map-detail" aria-live="polite" aria-labelledby="md-h">
          <h2 id="md-h" className="h3">{t('map.detail')}</h2>
          {!sel && <p className="small muted">{t('map.detail.none')}</p>}
          {sel?.type === 'resource' && (() => { const m = d.resources.find((x) => x.id === sel.id); const l = c.listings.find((x) => x.id === sel.id); if (!m || !l) return null; return <>
            <p><b>{l.title}</b></p><p className="small">{t('map.d.left', { left: m.left, units: m.units })} · {zoneName(c, m.zone)}</p>
            <p className="small">{participantName(c, l.ownerId)}{l.canDeliver ? ` · ${t('map.d.delivers')}` : ''}</p><a className="small" href={`#/discover?q=${encodeURIComponent(l.title)}`}>{t('map.d.find')}</a></>; })()}
          {sel?.type === 'request' && (() => { const m = d.requests.find((x) => x.id === sel.id); if (!m) return null; const g = c.goals.find((x) => x.id === m.id)!; const mine = g.requesterId === state.settings.actingAs; return <>
            <p><b>{m.household && !mine && !canSeeNames ? t('map.d.household', { zone: zoneName(c, m.zone) }) : g.title}</b></p>
            <p className="small">{m.fns.map((x) => fnLabel(lang, x)).join(', ')}</p>
            <p className="small">{t('map.d.matched', { matched: m.matched, needed: m.needed })}</p>
            {m.reasons.length > 0 && <p className="small muted">{m.reasons.map((x) => unmetLabel(lang, x)).join('; ')}</p>}
            {(mine || canSeeNames) && <a className="small" href={`#/plans/${g.id}`}>{t('map.d.plan')}</a>}</>; })()}
          {sel?.type === 'org' && (() => { const p = c.participants.find((x) => x.id === sel.id); if (!p) return null; return <>
            <p><b>{p.name}</b> {p.verified && <span className="tag brand">{t('c.verified')}</span>}</p><p className="small">{t(`pk.${p.kind}`)} · {zoneName(c, p.zone)}</p>
            <p className="small">{t('map.d.orgCounts', { l: c.listings.filter((l) => l.ownerId === p.id && l.status === 'active').length, g: c.goals.filter((g) => g.requesterId === p.id).length })}</p></>; })()}
          {sel?.type === 'zone' && (() => { const z = d.zones.find((x) => x.id === sel.id); if (!z) return null; return <>
            <p><b>{z.name}</b></p><p className="small">{t('map.d.zone', { missing: z.missing, supply: z.supplyLeft, requests: z.requests })}</p>
            {z.transportBlocked > 0 && <p className="callout warn small">{t('map.d.blocked', { n: z.transportBlocked })} <a href="#/volunteer">{t('nav.volunteer')}</a></p>}</>; })()}
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('map.areas')}</h3>
          <div className="table-wrap" tabIndex={0} role="region" aria-label={t('map.areas')}><table className="small">
            <thead><tr><th>{t('map.col.area')}</th><th className="num">{t('map.col.missing')}</th><th className="num">{t('map.col.supply')}</th><th className="num">{t('map.col.blocked')}</th></tr></thead>
            <tbody>{[...d.zones].sort((a, b) => b.missing - a.missing).map((z) => <tr key={z.id}><td><button className="linklike" onClick={() => setSel({ type: 'zone', id: z.id })}>{z.name}</button></td><td className="num">{z.missing}</td><td className="num">{z.supplyLeft}</td><td className="num">{z.transportBlocked || ''}</td></tr>)}</tbody>
          </table></div>
        </aside>
      </div>
    </>
  );
}
