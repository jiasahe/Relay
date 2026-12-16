/**
 * Min-cost flow by successive shortest paths (SPFA / Bellman-Ford on the residual graph).
 *
 * Used as a MAX-VALUE flow: arc costs are negative values, and augmentation stops as soon
 * as the cheapest remaining path is no longer profitable (cost >= 0). Because the input
 * graph is a DAG, the residual graph never has negative cycles and the result is optimal
 * for the (convex, piecewise-linear) objective encoded on the arcs.
 *
 * Costs are integers (callers scale by 1000) so comparisons are exact.
 */
export interface Arc {
  to: number;
  rev: number;
  cap: number;
  cost: number;
  /** Caller tag for reading results back. -1 for reverse/internal arcs. */
  tag: number;
  original: number;
}

export class FlowGraph {
  readonly adj: Arc[][] = [];

  addNode(): number {
    this.adj.push([]);
    return this.adj.length - 1;
  }

  addArc(from: number, to: number, cap: number, cost: number, tag = -1): void {
    if (cap <= 0) return;
    const a = this.adj[from]!;
    const b = this.adj[to]!;
    a.push({ to, rev: b.length, cap, cost, tag, original: cap });
    b.push({ to: from, rev: a.length - 1, cap: 0, cost: -cost, tag: -1, original: 0 });
  }

  /** Augment while profitable. Returns total cost, flow and iterations. */
  run(s: number, t: number, maxIterations = 100_000): { cost: number; flow: number; iterations: number } {
    const n = this.adj.length;
    let cost = 0;
    let flow = 0;
    let iterations = 0;
    const dist = new Array<number>(n);
    const inQ = new Array<boolean>(n);
    const prevNode = new Array<number>(n);
    const prevArc = new Array<number>(n);
    while (iterations < maxIterations) {
      dist.fill(Number.POSITIVE_INFINITY);
      inQ.fill(false);
      prevNode.fill(-1);
      dist[s] = 0;
      const queue: number[] = [s];
      inQ[s] = true;
      let head = 0;
      while (head < queue.length) {
        const u = queue[head++]!;
        inQ[u] = false;
        const du = dist[u]!;
        const arcs = this.adj[u]!;
        for (let i = 0; i < arcs.length; i++) {
          const e = arcs[i]!;
          if (e.cap > 0 && du + e.cost < dist[e.to]!) {
            dist[e.to] = du + e.cost;
            prevNode[e.to] = u;
            prevArc[e.to] = i;
            if (!inQ[e.to]) {
              inQ[e.to] = true;
              queue.push(e.to);
            }
          }
        }
      }
      if (dist[t] === Number.POSITIVE_INFINITY || dist[t]! >= 0) break; // no profitable path left
      let push = Number.POSITIVE_INFINITY;
      for (let v = t; v !== s; v = prevNode[v]!) push = Math.min(push, this.adj[prevNode[v]!]![prevArc[v]!]!.cap);
      for (let v = t; v !== s; v = prevNode[v]!) {
        const e = this.adj[prevNode[v]!]![prevArc[v]!]!;
        e.cap -= push;
        this.adj[v]![e.rev]!.cap += push;
      }
      cost += push * dist[t]!;
      flow += push;
      iterations++;
    }
    return { cost, flow, iterations };
  }

  /** Flow on every tagged arc. */
  tagged(): Array<{ tag: number; flow: number }> {
    const out: Array<{ tag: number; flow: number }> = [];
    for (const arcs of this.adj) for (const e of arcs) if (e.tag >= 0 && e.original - e.cap > 0) out.push({ tag: e.tag, flow: e.original - e.cap });
    return out;
  }
}
