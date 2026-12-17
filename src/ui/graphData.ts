import type { Allocation, Community, PlanResult } from '../engine/types';
import type { GEdge, GNode } from './ChainGraph';
import { kindLabel, translate, type Lang } from './i18n';

/** Build donor → driver → recipient graph data for a set of allocations. */
export function graphFor(c: Community, plan: PlanResult, allocs: Allocation[], lang: Lang): { nodes: GNode[]; edges: GEdge[] } {
  const nodes = new Map<string, GNode>();
  const edges: GEdge[] = [];
  for (const a of allocs) {
    const l = c.listings.find((x) => x.id === a.listingId);
    const g = c.goals.find((x) => x.id === a.goalId);
    if (!l || !g) continue;
    const owner = c.participants.find((p) => p.id === l.ownerId);
    const dId = `d:${l.ownerId}`;
    const prev = nodes.get(dId);
    const kinds = new Set([...(prev?.sub ? prev.sub.split(', ') : []), kindLabel(lang, l.kind)]);
    nodes.set(dId, { id: dId, col: 0, label: owner?.name ?? l.ownerId, sub: [...kinds].join(', ') });
    const rId = `r:${g.id}`;
    nodes.set(rId, { id: rId, col: 2, label: g.title, sub: c.participants.find((p) => p.id === g.requesterId)?.name, emphasis: true });
    const cls: GEdge['cls'] = plan.atRisk.includes(a.id) ? 'risk' : a.state === 'proposed' ? 'proposed' : 'locked';
    const what = `${a.quantity}× ${kindLabel(lang, l.kind)} — ${translate(lang, `state.${a.state}`)}`;
    if (a.route === 'volunteer' && a.transportId) {
      const v = c.transport.find((x) => x.id === a.transportId);
      const vId = `v:${a.transportId}`;
      nodes.set(vId, { id: vId, col: 1, label: v?.name ?? a.transportId, sub: v ? translate(lang, `veh.${v.vehicle}`) : '' });
      edges.push({ id: `${a.id}:1`, from: dId, to: vId, cls, title: what });
      edges.push({ id: `${a.id}:2`, from: vId, to: rId, cls, title: what });
    } else {
      edges.push({ id: `${a.id}:1`, from: dId, to: rId, cls, title: `${what} · ${translate(lang, `route.${a.route}`)}` });
    }
  }
  return { nodes: [...nodes.values()].sort((a, b) => a.col - b.col || a.label.localeCompare(b.label)), edges };
}
