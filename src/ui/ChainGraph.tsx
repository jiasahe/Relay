import { useMemo, useState, type KeyboardEvent } from 'react';
import { useT } from './i18n';

export interface GNode { id: string; col: 0 | 1 | 2; label: string; sub?: string; emphasis?: boolean }
export interface GEdge { id: string; from: string; to: string; cls: 'proposed' | 'locked' | 'risk'; title: string }

/** Three-column flow graph: donors → drivers → recipients. Keyboard and screen-reader accessible. */
export function ChainGraph({ nodes, edges, titles, height: minH = 0, onSelect }: {
  nodes: GNode[]; edges: GEdge[]; titles: [string, string, string]; height?: number; onSelect?: (id: string | null) => void;
}) {
  const { t } = useT();
  const [sel, setSel] = useState<string | null>(null);
  const W = 860, colX = [16, 330, 640], nodeW = 204, nodeH = 40, gap = 12, top = 44;
  const layout = useMemo(() => {
    const pos = new Map<string, { x: number; y: number }>();
    const cols: GNode[][] = [[], [], []];
    for (const n of nodes) cols[n.col]!.push(n);
    const heights = cols.map((c) => c.length * (nodeH + gap));
    const H = Math.max(minH, top + Math.max(...heights, nodeH) + 16);
    cols.forEach((c, ci) => {
      const offset = top + (H - top - 16 - heights[ci]!) / 2;
      c.forEach((n, i) => pos.set(n.id, { x: colX[ci]!, y: offset + i * (nodeH + gap) }));
    });
    return { pos, H };
  }, [nodes, minH]);
  const connected = useMemo(() => {
    if (!sel) return null;
    // everything reachable forwards and backwards from the selected node
    const s = new Set([sel]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const e of edges) {
        if (s.has(e.from) && !s.has(e.to) && nodes.find((n) => n.id === e.from)?.col !== 2) { s.add(e.to); changed = true; }
        if (s.has(e.to) && !s.has(e.from) && nodes.find((n) => n.id === e.to)?.col !== 0) { s.add(e.from); changed = true; }
      }
    }
    return s;
  }, [sel, edges, nodes]);
  const choose = (id: string) => { const next = sel === id ? null : id; setSel(next); onSelect?.(next); };
  const onKey = (e: KeyboardEvent, id: string) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(id); } };
  const { pos, H } = layout;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="graph" role="group" aria-label={titles.join(' → ')}>
      {titles.map((tt, i) => <text key={tt} x={colX[i]! + 4} y={24} className="col-title">{tt}</text>)}
      {edges.map((e) => {
        const a = pos.get(e.from), b = pos.get(e.to);
        if (!a || !b) return null;
        const x1 = a.x + nodeW, y1 = a.y + nodeH / 2, x2 = b.x, y2 = b.y + nodeH / 2, mx = (x1 + x2) / 2;
        const dim = connected && !(connected.has(e.from) && connected.has(e.to));
        return <path key={e.id} d={`M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`} className={`edge ${e.cls}${dim ? ' dim' : ''}`}><title>{e.title}</title></path>;
      })}
      {nodes.map((n) => {
        const p = pos.get(n.id)!;
        const dim = connected && !connected.has(n.id);
        return (
          <g key={n.id} className={`node${sel === n.id ? ' sel' : ''}${dim ? ' dim' : ''}`} transform={`translate(${p.x},${p.y})`} tabIndex={0} role="button"
            aria-pressed={sel === n.id} aria-label={`${n.label}${n.sub ? `, ${n.sub}` : ''}`} onClick={() => choose(n.id)} onKeyDown={(e) => onKey(e, n.id)}>
            <rect width={nodeW} height={nodeH} rx={8} style={n.emphasis ? { fill: 'var(--brand-tint)', stroke: 'var(--brand)' } : undefined} />
            <text x={10} y={n.sub ? 17 : 25} fontWeight={600}>{clip(n.label, 26)}<title>{n.label}{n.sub ? ` — ${n.sub}` : ''}</title></text>
            {n.sub && <text x={10} y={32} fill="var(--muted)" fontSize={11}>{clip(n.sub, 32)}</text>}
          </g>
        );
      })}
      {!nodes.length && <text x={W / 2} y={H / 2} textAnchor="middle" fill="var(--muted)">{t('c.empty')}</text>}
    </svg>
  );
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function GraphLegend() {
  const { t } = useT();
  return (
    <div className="legend" aria-label={t('plan.legend')}>
      <span><i style={{ borderColor: '#c79a2c', borderTopStyle: 'dashed' }} />{t('state.proposed')}</span>
      <span><i style={{ borderColor: 'var(--brand)' }} />{t('state.reserved')} / {t('state.confirmed')} / …</span>
      <span><i style={{ borderColor: 'var(--s-unmet)', borderTopStyle: 'dotted' }} />{t('plan.atRisk')}</span>
    </div>
  );
}
