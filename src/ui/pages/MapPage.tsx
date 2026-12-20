import type { Community, PlanResult } from '../../engine/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, type CategoryId } from '../../engine/catalog';
import { approx, buildMap, DEFAULT_FILTERS, type FlowMark, type MapFilters, type Pt, type TransportFilter } from '../../engine/mapdata';
import { participant, participantName, zoneName } from '../common';
import { fnLabel, kindLabel, unmetLabel, useT } from '../i18n';
import { CAT_ICON, CAT_TONE, Icon, ICON_PATHS } from '../icons';
import { COORDINATOR, useStore } from '../store';

type Layer = 'resources' | 'requests' | 'orgs' | 'coverage' | 'routes' | 'shortages';
const LAYERS: Layer[] = ['resources', 'requests', 'orgs', 'coverage', 'routes', 'shortages'];
const DEFAULT_LAYERS: Layer[] = ['resources', 'requests', 'routes', 'shortages'];
type SelType = 'resource' | 'request' | 'org' | 'driver' | 'zone' | 'flow';
type Sel = { type: SelType; id: string } | null;
type View = { s: number; tx: number; ty: number };
type Item = { zone: string; kind: 'resource' | 'request'; id: string; x: number; y: number; cat: CategoryId; done: boolean; urgency: number };

const K = 40; // world px per km before zoom
const PAD = 1.85; // km margin around the town
const CELL = 30; // cluster cell in screen px
const LAYER_ICON: Record<Layer, string> = { resources: 'gift', requests: 'hand', orgs: 'users', coverage: 'truck', routes: 'route', shortages: 'alert' };
const ICON_PATH = (name: string) => ICON_PATHS[name] ?? ICON_PATHS.info!;

/** The community map. Other pages (Relay Winter) can embed it with their own community, plan and simulated road closures. */
export function MapPage({ community, result, closed = [], embedded = false }: { community?: Community; result?: PlanResult; closed?: string[]; embedded?: boolean } = {}) {
  const { t, lang } = useT();
  const store = useStore();
  const { state, mode } = store;
  const c = community ?? state.community;
  const plan = result ?? store.plan;
  const meId = state.settings.actingAs;
  const me = participant(c, meId);
  const [f, setF] = useState<MapFilters>({ ...DEFAULT_FILTERS, origin: me?.zone });
  const [layers, setLayers] = useState<Set<Layer>>(new Set(DEFAULT_LAYERS));
  const [sel, setSel] = useState<Sel>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const d = useMemo(() => buildMap(c, plan, f), [c, plan, f]);
  const canSeeNames = meId === COORDINATOR;

  // ---- geometry: world (km) → screen px through a pan/zoom transform ----
  const xs = c.zones.map((z) => z.x), ys = c.zones.map((z) => z.y);
  const minX = Math.min(...xs) - PAD, maxX = Math.max(...xs) + PAD, minY = Math.min(...ys) - PAD, maxY = Math.max(...ys) + PAD;
  const WW = (maxX - minX) * K, WH = (maxY - minY) * K;
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 900, h: 560 });
  const fit = useCallback((w: number, h: number): View => { const s = Math.min(w / WW, h / WH); return { s, tx: (w - WW * s) / 2, ty: (h - WH * s) / 2 }; }, [WW, WH]);
  const [view, setView] = useState<View>(() => fit(900, 560));
  const fitted = useRef(true);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight;
      setSize({ w, h });
      if (fitted.current) setView(fit(w, h));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);
  const base = fit(size.w, size.h).s;
  const minS = base * 0.85, maxS = base * 7;
  const zoomAt = (factor: number, cx: number, cy: number) => {
    fitted.current = false;
    setView((v) => { const s = Math.max(minS, Math.min(maxS, v.s * factor)); const k = s / v.s; return { s, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k }; });
  };
  const resetView = () => { setSel(null); fitted.current = true; setView(fit(size.w, size.h)); };
  const S = (p: Pt) => ({ x: (p.x - minX) * K * view.s + view.tx, y: (maxY - p.y) * K * view.s + view.ty });
  const km = K * view.s;
  const zoomPct = Math.round((view.s / base) * 100);

  // wheel zoom (non-passive so the page itself doesn't scroll while zooming)
  const zoomRef = useRef(zoomAt);
  zoomRef.current = zoomAt;
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomRef.current(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // drag to pan, two-finger pinch to zoom (pointer events cover mouse, pen and touch)
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; moved: boolean; pinch?: number } | null>(null);
  const local = (e: React.PointerEvent) => { const r = svgRef.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('[data-mark]')) return; // markers handle their own clicks
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    const pts = [...pointers.current.values()];
    drag.current = { ...local(e), moved: false, pinch: pts.length === 2 ? Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) : undefined };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const pts = [...pointers.current.values()];
    if (pts.length === 2 && drag.current.pinch) {
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      zoomAt(dist / drag.current.pinch, (pts[0]!.x + pts[1]!.x) / 2, (pts[0]!.y + pts[1]!.y) / 2);
      drag.current.pinch = dist; drag.current.moved = true;
      return;
    }
    const dx = p.x - drag.current.x, dy = p.y - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
    if (drag.current.moved) { fitted.current = false; setView((v) => ({ ...v, tx: v.tx + dx, ty: v.ty + dy })); }
    drag.current.x = p.x; drag.current.y = p.y;
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (drag.current && !drag.current.moved && pointers.current.size === 0) setSel(null); // a tap on empty map clears the selection
    if (pointers.current.size === 0) drag.current = null;
    else if (pointers.current.size === 1) drag.current = { ...[...pointers.current.values()][0]!, moved:true, pinch:0 };
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) { if (e.key === 'Escape') setSel(null); return; }
    const step = 60;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => setView((v) => ({ ...v, tx: v.tx + step })), ArrowRight: () => setView((v) => ({ ...v, tx: v.tx - step })),
      ArrowUp: () => setView((v) => ({ ...v, ty: v.ty + step })), ArrowDown: () => setView((v) => ({ ...v, ty: v.ty - step })),
      '+': () => zoomAt(1.3, size.w / 2, size.h / 2), '=': () => zoomAt(1.3, size.w / 2, size.h / 2), '-': () => zoomAt(1 / 1.3, size.w / 2, size.h / 2),
      '0': resetView, Escape: () => setSel(null),
    };
    const fn = keys[e.key];
    if (fn) { e.preventDefault(); if (e.key !== '0') fitted.current = false; fn(); }
  };

  // ---- selection → the chain of handoffs it is part of ----
  const on = (l: Layer) => layers.has(l);
  const toggle = (l: Layer) => setLayers((s) => { const n = new Set(s); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  const drivers = useMemo(() => d.coverage.map((v) => ({ ...v, ...approx(c, v.zone, v.id) })), [d.coverage, c]);
  const related = useMemo(() => {
    if (!sel || sel.type === 'zone') return null;
    const fl = d.flows.filter((x) =>
      (sel.type === 'resource' && x.listingId === sel.id) || (sel.type === 'request' && x.goalId === sel.id) || (sel.type === 'driver' && x.transportId === sel.id) || (sel.type === 'flow' && x.id === sel.id)
      || (sel.type === 'org' && (c.listings.find((l) => l.id === x.listingId)?.ownerId === sel.id || c.goals.find((g) => g.id === x.goalId)?.requesterId === sel.id)));
    return { flows: new Set(fl.map((x) => x.id)), listings: new Set(fl.map((x) => x.listingId)), goals: new Set(fl.map((x) => x.goalId)), drivers: new Set(fl.map((x) => x.transportId).filter(Boolean) as string[]) };
  }, [sel, d.flows, c]);
  const hl = (type: 'listing' | 'goal' | 'driver', id: string) => !!related && (type === 'listing' ? related.listings.has(id) : type === 'goal' ? related.goals.has(id) : related.drivers.has(id));

  // ---- clustering in screen space (re-computed on every zoom) ----
  const overview = zoomPct < 185 && !related;
  const position = (m: Pt & {zone:string}, side:number) => {
    if (!overview) return S(m);
    const p = S(c.zones.find(z=>z.id===m.zone) ?? m);
    return { x:p.x + (on('resources') && on('requests') ? side * (size.w < 500 ? 12 : 16) : 0), y:p.y };
  };
  const items: Item[] = [
    ...(on('resources') ? d.resources.map((m) => ({ kind: 'resource' as const, id: m.id, zone:m.zone, ...position(m,-1), cat: m.category as CategoryId, done: m.left === 0, urgency: 0 })) : []),
    ...(on('requests') ? d.requests.map((m) => ({ kind: 'request' as const, id: m.id, zone:m.zone, ...position(m,1), cat: (m.categories[0] ?? 'household') as CategoryId, done: m.matched >= m.needed, urgency: m.urgency })) : []),
  ];
  const cells = new Map<string, Item[]>();
  for (const it of items) {
    const keep = sel && ((sel.type === it.kind && sel.id === it.id) || hl(it.kind === 'resource' ? 'listing' : 'goal', it.id));
    const k = overview ? it.kind + it.zone : keep || view.s >= maxS ? `solo-${it.id}` : `${it.kind}-${Math.floor(it.x / CELL)}-${Math.floor(it.y / CELL)}`;
    cells.set(k, [...(cells.get(k) ?? []), it]);
  }
  const groups = [...cells.values()];
  const maxMissing = Math.max(1, ...d.zones.map((z) => z.missing));
  const select = (s: Sel) => setSel((cur) => (cur && s && cur.type === s.type && cur.id === s.id ? null : s));
  const activate = (e: React.KeyboardEvent, fn: () => void) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
  const zoomTo = (members: Item[]) => {
    fitted.current = false;
    const cx = members.reduce((s, m) => s + m.x, 0) / members.length, cy = members.reduce((s, m) => s + m.y, 0) / members.length;
    setView((v) => { const s = Math.min(maxS, v.s * 2.2); const k = s / v.s; return { s, tx: size.w / 2 - (cx - v.tx) * k, ty: size.h / 2 - (cy - v.ty) * k }; });
  };
  const flowPath = (fl: FlowMark) => {
    const a = S(fl.from), b = S(fl.to);
    if (fl.route !== 'volunteer') return `M${a.x} ${a.y} L${b.x} ${b.y}`;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y; // volunteer legs curve so they read apart from direct handoffs
    return `M${a.x} ${a.y} Q${mx - dy * 0.18} ${my + dx * 0.18} ${b.x} ${b.y}`;
  };
  const selPoint = (): { x: number; y: number } | null => {
    if (!sel) return null;
    const find = (arr: (Pt & { id: string })[]) => { const m = arr.find((x) => x.id === sel.id); return m ? S(m) : null; };
    if (sel.type === 'resource') return find(d.resources);
    if (sel.type === 'request') return find(d.requests);
    if (sel.type === 'org') return find(d.orgs);
    if (sel.type === 'driver') return find(drivers);
    if (sel.type === 'zone') return find(d.zones);
    const fl = d.flows.find((x) => x.id === sel.id); if (!fl) return null; const a = S(fl.from), b = S(fl.to); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const sp = selPoint();
  const goalTitle = (goalId: string) => {
    const g = c.goals.find((x) => x.id === goalId); if (!g) return '';
    const household = ['family', 'individual'].includes(participant(c, g.requesterId)?.kind ?? '');
    return household && g.requesterId !== meId && !canSeeNames ? t('map.d.household', { zone: zoneName(c, g.zone) }) : g.title;
  };
  const origin = S({x:minX,y:maxY});
  const popW = Math.min(290, size.w - 16);

  return (
    <div className="map-page">
      {!embedded && <div className="page-head">
        <div><h1>{t('map.title')}</h1><p className="muted" style={{ maxWidth: '52rem' }}>{t('map.lede')}</p></div>
        {mode==='demo' && <span className="tag" title={t('map.fictionalLong')}><Icon name="info" size={14} /> {t('map.fictional')}</span>}
      </div>}

      <div className="map-shell">
        <div className="map-stage panel">
          <div className="map-toolbar" role="group" aria-label={t('map.layers')}>
            {LAYERS.map((l) => (
              <button key={l} type="button" className={`layer-chip lc-${l} ${on(l) ? 'on' : ''}`} aria-pressed={on(l)} onClick={() => {setSel(null); toggle(l)}}>
                <Icon name={LAYER_ICON[l]} size={16} />{t(`map.l.${l}`)}
              </button>
            ))}
            <button type="button" className="layer-chip filters-btn" aria-expanded={filtersOpen} aria-controls="map-filters" onClick={() => setFiltersOpen((x) => !x)}><Icon name="layers" size={16} />{t('map.filters')}</button>
          </div>
          {filtersOpen && (
            <div id="map-filters" className="map-filters-pop">
              <div className="mf-grid">
                <div className="field"><label htmlFor="mf-cat">{t('map.f.category')}</label>
                  <select id="mf-cat" value={f.categories[0] ?? ''} onChange={(e) => setF({ ...f, categories: e.target.value ? [e.target.value] : [] })}>
                    <option value="">{t('map.f.all')}</option>{CATEGORIES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
                  </select></div>
                <div className="field"><label htmlFor="mf-urg">{t('map.f.urgency')}</label>
                  <select id="mf-urg" value={f.minUrgency} onChange={(e) => setF({ ...f, minUrgency: Number(e.target.value) as 1 | 2 | 3 })}>
                    <option value={1}>{t('map.f.urg1')}</option><option value={2}>{t('map.f.urg2')}</option><option value={3}>{t('map.f.urg3')}</option>
                  </select></div>
                <div className="field"><label htmlFor="mf-tr">{t('map.f.transport')}</label>
                  <select id="mf-tr" value={f.transport} onChange={(e) => setF({ ...f, transport: e.target.value as TransportFilter })}>
                    {(['any', 'volunteer', 'self', 'blocked'] as const).map((x) => <option key={x} value={x}>{t(`map.f.tr.${x}`)}</option>)}
                  </select></div>
                <div className="field"><label htmlFor="mf-dist">{t('map.f.distance')}</label>
                  <select id="mf-dist" value={f.maxKm ?? ''} onChange={(e) => setF({ ...f, maxKm: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">{t('map.f.anyDist')}</option>{[2, 4, 6, 9].map((k) => <option key={k} value={k}>{t('map.f.within', { k })}</option>)}
                  </select></div>
                <div className="field"><label htmlFor="mf-from">{t('map.f.from')}</label>
                  <select id="mf-from" value={f.origin ?? ''} onChange={(e) => setF({ ...f, origin: e.target.value })} disabled={f.maxKm === undefined}>
                    {c.zones.map((z) => <option key={z.id} value={z.id}>{t('map.f.of', { zone: z.name })}</option>)}
                  </select></div>
                <label className="check mf-check"><input type="checkbox" checked={f.availableOnly} onChange={(e) => setF({ ...f, availableOnly: e.target.checked })} />{t('map.f.available')}</label>
              </div>
              <div className="row" style={{ justifyContent: 'space-between', gap: '.5rem', flexWrap: 'wrap' }}>
                <p className="small muted" style={{ margin: 0 }}>{t('map.f.transport.help')}</p>
                <button className="ghost small-btn" onClick={() => { setF({ ...DEFAULT_FILTERS, origin: me?.zone }); setLayers(new Set(DEFAULT_LAYERS)); setSel(null); resetView(); }}>{t('map.reset')}</button>
              </div>
            </div>
          )}

          <div className="map-wrap" ref={wrapRef}>
            <svg ref={svgRef} className="imap" width={size.w} height={size.h} tabIndex={0} role="application" aria-label={t('map.ariaInteractive')} aria-describedby="map-help"
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
              <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" className="arrow-head" /></marker></defs>
              <rect x={0} y={0} width={size.w} height={size.h} className="imap-bg" />
              <defs>
                <pattern id="streets" width="86" height="74" patternUnits="userSpaceOnUse" patternTransform={`translate(${origin.x} ${origin.y}) scale(${km/40}) rotate(-18)`}>
                  <path d="M0 0H86V74H0Z M0 38H86 M34 0V38 M62 38V74" fill="none" stroke="white" strokeWidth="3"/>
                  <rect x="4" y="4" width="26" height="30" rx="5" fill="#dae9d7"/>
                </pattern>
              </defs>
              <rect width={size.w} height={size.h} fill="url(#streets)" />
              <svg x={view.tx} y={view.ty} width={WW*view.s} height={WH*view.s} viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible" aria-hidden>
                <path d="M-90 75 Q10 105 34 68 T65 55 Q75 69 85 40 T180 20" fill="none" stroke="#b9dfe2" strokeWidth="3"/>
              </svg>
              {c.zones.map((z) => { const p = S(z); return <circle key={`za${z.id}`} cx={p.x} cy={p.y} r={1.05 * km} className="zone-area" />; })}
              {drivers.filter((v) => on('coverage') || (sel?.type === 'driver' && sel.id === v.id) || hl('driver', v.id)).map((v) => { const p = S(v); const active = sel?.type === 'driver' && sel.id === v.id; return <circle key={`cv${v.id}`} cx={p.x} cy={p.y} r={v.rangeKm * km} className={`cover ${active ? 'active' : ''} ${v.trips >= v.maxTrips ? 'full' : ''}`} />; })}
              {f.origin && f.maxKm !== undefined && (() => { const z = c.zones.find((x) => x.id === f.origin); if (!z) return null; const p = S(z); return <circle cx={p.x} cy={p.y} r={f.maxKm * km} className="radius" />; })()}
              {on('shortages') && d.zones.filter((z) => z.missing > 0).map((z) => { const p = S(z); const r = (0.3 + 0.7 * Math.sqrt(z.missing / maxMissing)) * km; return (
                <g key={`s${z.id}`} data-mark role="button" tabIndex={0} className={`shortage-g ${sel?.type === 'zone' && sel.id === z.id ? 'sel' : ''}`} aria-label={t('map.zoneAria', { zone: z.name, missing: z.missing, blocked: z.transportBlocked })}
                  onClick={() => select({ type: 'zone', id: z.id })} onKeyDown={(e) => activate(e, () => select({ type: 'zone', id: z.id }))}>
                  <circle cx={p.x} cy={p.y} r={r} className="shortage" />
                  {z.transportBlocked > 0 && <circle cx={p.x} cy={p.y} r={r + 4} className="bottleneck" />}
                </g>); })}
              {on('routes') && d.flows.map((fl) => {
                const isHl = related?.flows.has(fl.id);
                const w = 1.2 + Math.min(3, Math.sqrt(fl.quantity) * 0.8);
                return (
                  <g key={fl.id} data-mark tabIndex={0} role="button" aria-label={`${fnLabel(lang,fl.fn)} ×${fl.quantity} · ${t(`route.${fl.route}`)} · ${t(`state.${fl.state}`)}`}
                    onKeyDown={e=>activate(e,()=>select({type:'flow',id:fl.id}))} className={`flow-g ${related ? (isHl ? 'hl' : 'dim') : ''}`} onClick={() => select({ type: 'flow', id: fl.id })}>
                    <title>{`${fnLabel(lang, fl.fn)} ×${fl.quantity} · ${t(`route.${fl.route}`)} · ${t(`state.${fl.state}`)}`}</title>
                    <path d={flowPath(fl)} className="flow-hit" />
                    <path d={flowPath(fl)} className={`flow r-${fl.route} s-${fl.state}`} strokeWidth={isHl ? w + 1.5 : w} markerEnd={isHl ? 'url(#arrow)' : undefined} />
                  </g>
                );
              })}
              {drivers.filter((v) => on('coverage') || (sel?.type === 'driver' && sel.id === v.id) || hl('driver', v.id)).map((v) => { const p = S(v); const isSel = sel?.type === 'driver' && sel.id === v.id; return (
                <g key={`dv${v.id}`} data-mark role="button" tabIndex={0} className={`m-driver ${isSel ? 'sel' : ''} ${hl('driver', v.id) ? 'hl' : ''} ${related && !hl('driver', v.id) && !isSel ? 'dim' : ''}`}
                  aria-label={t('map.driverAria', { vehicle: t(`veh.${v.vehicle}`), zone: zoneName(c, v.zone), trips: v.trips, max: v.maxTrips })}
                  onClick={() => select({ type: 'driver', id: v.id })} onKeyDown={(e) => activate(e, () => select({ type: 'driver', id: v.id }))}>
                  <rect x={p.x - 11} y={p.y - 11} width={22} height={22} rx={6} />
                  <path d={ICON_PATH('truck')} className="ico" transform={`translate(${p.x - 8} ${p.y - 8}) scale(.6667)`} />
                </g>); })}
              {on('orgs') && d.orgs.map((o) => { const p = S(o); const isSel = sel?.type === 'org' && sel.id === o.id; return (
                <g key={o.id} data-mark role="button" tabIndex={0} className={`m-org ${isSel ? 'sel' : ''} ${related && !isSel ? 'dim' : ''}`} aria-label={`${o.name}${o.verified ? ` (${t('c.verified')})` : ''}`}
                  onClick={() => select({ type: 'org', id: o.id })} onKeyDown={(e) => activate(e, () => select({ type: 'org', id: o.id }))}>
                  <rect x={p.x - 6.5} y={p.y - 6.5} width={13} height={13} rx={3} transform={`rotate(45 ${p.x} ${p.y})`} />
                </g>); })}
              {groups.map((g) => {
                if (g.length > 1) {
                  const cx = g.reduce((s, m) => s + m.x, 0) / g.length, cy = g.reduce((s, m) => s + m.y, 0) / g.length;
                  const k = g[0]!.kind;
                  const r = overview ? (size.w < 500 ? 12 : 16) : 11 + Math.min(10, Math.sqrt(g.length) * 2.6);
                  return (
                    <g key={`cl-${k}-${g[0]!.id}`} data-mark role="button" tabIndex={0} className={`m-cluster ${k} ${related ? 'dim' : ''}`}
                      aria-label={t(k === 'resource' ? 'map.clusterRes' : 'map.clusterReq', { n: g.length })} onClick={() => zoomTo(g)} onKeyDown={(e) => activate(e, () => zoomTo(g))}>
                      <circle cx={cx} cy={cy} r={r} />
                      <text x={cx} y={cy + 4} textAnchor="middle">{g.length}</text>
                    </g>
                  );
                }
                const m = g[0]!;
                const isSel = sel?.type === m.kind && sel.id === m.id;
                const isHl = hl(m.kind === 'resource' ? 'listing' : 'goal', m.id);
                const dim = related && !isHl && !isSel ? 'dim' : '';
                if (m.kind === 'resource') {
                  const rm = d.resources.find((x) => x.id === m.id)!;
                  const tone = CAT_TONE[m.cat] ?? CAT_TONE.household;
                  return (
                    <g key={m.id} data-mark role="button" tabIndex={0} className={`m-res ${m.done ? 'used' : ''} ${isSel ? 'sel' : ''} ${isHl ? 'hl' : ''} ${dim}`}
                      aria-label={t('map.resAria', { kind: kindLabel(lang, rm.kind), left: rm.left, units: rm.units, zone: zoneName(c, rm.zone) })}
                      onClick={() => select({ type: 'resource', id: m.id })} onKeyDown={(e) => activate(e, () => select({ type: 'resource', id: m.id }))}>
                      <circle cx={m.x} cy={m.y} r={isSel ? 13 : 10.5} style={{ fill: tone.bg, stroke: tone.ink }} />
                      <path d={ICON_PATH(CAT_ICON[m.cat] ?? 'gift')} className="ico" style={{ stroke: tone.ink }} transform={`translate(${m.x - 7} ${m.y - 7}) scale(.5833)`} />
                    </g>
                  );
                }
                const rq = d.requests.find((x) => x.id === m.id)!;
                const big = isSel ? 1.25 : 1;
                return (
                  <g key={m.id} data-mark role="button" tabIndex={0} className={`m-req u${m.urgency} ${m.done ? 'met' : ''} ${isSel ? 'sel' : ''} ${isHl ? 'hl' : ''} ${dim}`}
                    aria-label={t('map.reqAria', { what: rq.fns.map((x) => fnLabel(lang, x)).join(', '), matched: rq.matched, needed: rq.needed, zone: zoneName(c, rq.zone) })}
                    onClick={() => select({ type: 'request', id: m.id })} onKeyDown={(e) => activate(e, () => select({ type: 'request', id: m.id }))}>
                    <path d={`M${m.x} ${m.y - 12 * big} L${m.x + 11 * big} ${m.y + 7 * big} L${m.x - 11 * big} ${m.y + 7 * big} Z`} />
                    <text x={m.x} y={m.y + 4.5} textAnchor="middle" className="req-n">{rq.needed - rq.matched > 0 ? rq.needed - rq.matched : '✓'}</text>
                  </g>
                );
              })}
              {closed.map((zid) => { const z = c.zones.find((x) => x.id === zid); if (!z) return null; const p = S(z); return <g key={`closed-${zid}`} className="closed-zone" role="img" aria-label={t('win.map.closed', { zone: z.name })}><circle cx={p.x} cy={p.y} r={1.3 * km} /><text x={p.x} y={p.y + 1.3 * km + 14} textAnchor="middle">{t('win.map.closed', { zone: z.name })}</text></g>; })}
              {c.zones.map((z) => { const p = S(z); return <text key={`t${z.id}`} x={p.x} y={p.y - (overview ? (size.w < 500 ? 16 : 22) : 1.1 * km + 4)} textAnchor="middle" className="zone-label" aria-hidden="true">{z.name}</text>; })}
              <g className="scalebar" aria-hidden="true"><line x1={14} y1={size.h - 16} x2={14 + km} y2={size.h - 16} /><text x={14} y={size.h - 22}>1 km</text></g>
              <text x={size.w - 12} y={size.h - 12} textAnchor="end" className="watermark" aria-hidden="true">{t('map.watermark')}</text>
            </svg>

            <div className="map-zoom" role="group" aria-label={t('map.zoom')}>
              <button type="button" onClick={() => zoomAt(1.4, size.w / 2, size.h / 2)} aria-label={t('map.zoomIn')} title={t('map.zoomIn')}><Icon name="plus" size={18} /></button>
              <span className="zoom-pct" aria-live="polite">{zoomPct}%</span>
              <button type="button" onClick={() => zoomAt(1 / 1.4, size.w / 2, size.h / 2)} aria-label={t('map.zoomOut')} title={t('map.zoomOut')}><Icon name="minus" size={18} /></button>
              <button type="button" onClick={resetView} aria-label={t('map.resetView')} title={t('map.resetView')}><Icon name="reset" size={18} /></button>
            </div>

            {sel && sp && (
              <div className="map-pop" role="dialog" aria-label={t('map.detail')} style={{ width: popW, maxHeight: Math.min(size.h-16, 220), left: Math.max(8, Math.min(size.w - popW - 8, sp.x + 14)), top: Math.max(8, Math.min(size.h - 230, sp.y - 20)) }}>
                <button className="ghost map-pop-x" onClick={() => setSel(null)} aria-label={t('c.close')}><Icon name="x" size={16} /></button>
                <Popup />
              </div>
            )}
          </div>
          <p id="map-help" className="small muted map-help">{t('map.help')}</p>
          <ul className="legend small" aria-label={t('map.legend')}>
            <li><span className="lg lg-res" />{t('map.lg.res')}</li><li><span className="lg lg-req" />{t('map.lg.req2')}</li><li><span className="lg lg-org" />{t('map.lg.org')}</li>
            <li><span className="lg lg-drv" />{t('map.lg.drv')}</li><li><span className="lg lg-vol" />{t('map.lg.vol')}</li><li><span className="lg lg-self" />{t('map.lg.self')}</li><li><span className="lg lg-short" />{t('map.lg.short')}</li><li><span className="lg lg-bn" />{t('map.lg.bn')}</li>
          </ul>
        </div>

        <aside className="panel map-side" aria-labelledby="ms-h">
          <h2 id="ms-h" className="h3">{t('map.summary')}</h2>
          <div className="map-stats">
            <div><b>{d.resources.reduce((s, x) => s + x.left, 0)}</b><span>{t('map.st.free')}</span></div>
            <div><b>{d.zones.reduce((s, z) => s + z.missing, 0)}</b><span>{t('map.st.missing')}</span></div>
            <div><b>{d.flows.length}</b><span>{t('map.st.routes')}</span></div>
            <div><b>{d.zones.reduce((s, z) => s + z.transportBlocked, 0)}</b><span>{t('map.st.blocked')}</span></div>
          </div>
          <h3 className="h3" style={{ marginTop: '1rem' }}>{t('map.areas')}</h3>
          <div className="table-wrap" tabIndex={0} role="region" aria-label={t('map.areas')}><table className="small">
            <thead><tr><th>{t('map.col.area')}</th><th className="num">{t('map.col.missing')}</th><th className="num">{t('map.col.supply')}</th><th className="num">{t('map.col.blocked')}</th></tr></thead>
            <tbody>{[...d.zones].sort((a, b) => b.missing - a.missing).map((z) => <tr key={z.id} className={sel?.type === 'zone' && sel.id === z.id ? 'row-sel' : ''}><td><button className="linklike" onClick={() => setSel({ type: 'zone', id: z.id })}>{z.name}</button></td><td className="num">{z.missing}</td><td className="num">{z.supplyLeft}</td><td className="num">{z.transportBlocked || ''}</td></tr>)}</tbody>
          </table></div>
          <p className="small muted" style={{ marginTop: '.75rem' }}>{t('map.privacy')}</p>
        </aside>
      </div>
    </div>
  );

  function Popup() {
    if (!sel) return null;
    const chainCount = related?.flows.size ?? 0;
    const chain = chainCount > 0 ? <p className="small pop-chain"><Icon name="route" size={14} /> {t('map.chain', { n: chainCount })}</p> : null;
    if (sel.type === 'resource') {
      const m = d.resources.find((x) => x.id === sel.id); const l = c.listings.find((x) => x.id === sel.id); if (!m || !l) return null;
      return <>
        <p className="pop-kicker">{t('map.k.offer')} · {kindLabel(lang, l.kind)}</p>
        <h3>{l.title}</h3>
        <p className="small">{t('map.d.left', { left: m.left, units: m.units })} · {zoneName(c, m.zone)}</p>
        <p className="small muted">{participantName(c, l.ownerId)}{l.canDeliver ? ` · ${t('map.d.delivers')}` : ''}</p>
        {chain}
        {related && [...related.goals].slice(0, 3).map((g) => <p key={g} className="small pop-to">→ {goalTitle(g)}</p>)}
        <a className="btn small-btn primary" href={`#/item/${l.id}`}>{t('map.openItem')}</a>
      </>;
    }
    if (sel.type === 'request') {
      const m = d.requests.find((x) => x.id === sel.id); const g = c.goals.find((x) => x.id === sel.id); if (!m || !g) return null;
      const allowed = g.requesterId === meId || canSeeNames;
      return <>
        <p className="pop-kicker">{t('map.k.request')} · {t(`urg.${m.urgency}`)}</p>
        <h3>{goalTitle(g.id)}</h3>
        <p className="small">{m.fns.map((x) => fnLabel(lang, x)).join(', ')}</p>
        <div className="pop-bar" aria-hidden="true"><span style={{ width: `${(m.matched / Math.max(1, m.needed)) * 100}%` }} /></div>
        <p className="small">{t('map.d.matched', { matched: m.matched, needed: m.needed })}</p>
        {m.reasons.length > 0 && <p className="small muted">{[...new Set(m.reasons)].map((x) => unmetLabel(lang, x)).join('; ')}</p>}
        {chain}
        {allowed && <a className="btn small-btn primary" href={`#/plans/${g.id}`}>{t('map.d.plan')}</a>}
      </>;
    }
    if (sel.type === 'driver') {
      const v = drivers.find((x) => x.id === sel.id); const offer = c.transport.find((x) => x.id === sel.id); if (!v || !offer) return null;
      return <>
        <p className="pop-kicker">{t('map.k.driver')} · {t(`veh.${v.vehicle}`)}</p>
        <h3>{participantName(c, offer.ownerId)}</h3>
        <p className="small">{t('map.d.range', { km: v.rangeKm, zone: zoneName(c, v.zone) })}</p>
        <p className="small">{t('map.d.trips', { trips: v.trips, max: v.maxTrips })}</p>
        {chain}
        <a className="btn small-btn" href="#/volunteer">{t('nav.volunteer')}</a>
      </>;
    }
    if (sel.type === 'flow') {
      const fl = d.flows.find((x) => x.id === sel.id); if (!fl) return null;
      const l = c.listings.find((x) => x.id === fl.listingId); const drv = fl.transportId ? c.transport.find((x) => x.id === fl.transportId) : undefined;
      return <>
        <p className="pop-kicker">{t('map.k.flow')} · <span className={`state ${fl.state}`}>{t(`state.${fl.state}`)}</span></p>
        <h3>{fnLabel(lang, fl.fn)} ×{fl.quantity}</h3>
        <ol className="pop-steps small">
          <li><Icon name="gift" size={14} /> {l ? `${l.title} · ${zoneName(c, l.zone)}` : ''}</li>
          <li><Icon name={fl.route === 'volunteer' ? 'truck' : 'route'} size={14} /> {t(`route.${fl.route}`)}{drv ? ` · ${participantName(c, drv.ownerId)}` : ''}</li>
          <li><Icon name="hand" size={14} /> {goalTitle(fl.goalId)}</li>
        </ol>
        {l && <a className="btn small-btn" href={`#/item/${l.id}`}>{t('map.openItem')}</a>}
      </>;
    }
    if (sel.type === 'org') {
      const p = c.participants.find((x) => x.id === sel.id); if (!p) return null;
      return <>
        <p className="pop-kicker">{t(`pk.${p.kind}`)}</p>
        <h3>{p.name} {p.verified && <span className="verified" title={t('c.verified')}><Icon name="check" size={12} strokeWidth={2.6} /></span>}</h3>
        <p className="small">{zoneName(c, p.zone)} · {t('map.d.orgCounts', { l: c.listings.filter((l) => l.ownerId === p.id && l.status === 'active').length, g: c.goals.filter((g) => g.requesterId === p.id).length })}</p>
        {chain ?? <p className="small muted">{t('map.noChain')}</p>}
      </>;
    }
    const z = d.zones.find((x) => x.id === sel.id); if (!z) return null;
    const top = [...new Set(d.requests.filter((r) => r.zone === z.id && r.matched < r.needed).flatMap((r) => r.fns))].slice(0, 4);
    return <>
      <p className="pop-kicker">{t('map.k.area')}</p>
      <h3>{z.name}</h3>
      <p className="small">{t('map.d.zone', { missing: z.missing, supply: z.supplyLeft, requests: z.requests })}</p>
      {top.length > 0 && <p className="small muted">{t('map.d.short', { list: top.map((x) => fnLabel(lang, x)).join(', ') })}</p>}
      {z.transportBlocked > 0 && <p className="callout warn small">{t('map.d.blocked', { n: z.transportBlocked })}</p>}
      <div className="btn-row">{z.transportBlocked > 0 && <a className="btn small-btn primary" href="#/volunteer">{t('nav.volunteer')}</a>}<a className="btn small-btn" href="#/community">{t('map.whatIf')}</a></div>
    </>;
  }
}
