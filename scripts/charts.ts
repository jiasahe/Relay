/**
 * Draws the benchmark charts in docs/charts/*.svg from bench/results/benchmarks.json (measured, synthetic data).
 *   npm run bench && npx tsx scripts/charts.ts
 * Nothing is typed in by hand: change the benchmark and the charts change.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

type Cmp = { relayBetter: number; tie: number; relayWorse: number; meanRelay: number; meanOther: number };
const d = JSON.parse(readFileSync('bench/results/benchmarks.json', 'utf8')) as {
  ranAt: string; node: string;
  perturbed: { n: number; comparison: Record<string, Record<string, Cmp>> };
  scale: Array<{ listings: number; needs: number; ms: number }>;
};
mkdirSync('docs/charts', { recursive: true });

const INK = '#1f2328', MUTED = '#5c6370', GRID = '#e3e1da', SURFACE = '#ffffff';
const BETTER = '#257de0', WORSE = '#f47230', TIE = '#c9c7c0';
const FONT = `font-family="system-ui, -apple-system, Segoe UI, sans-serif"`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const LABELS: Record<string, string> = {
  recipientsHelped: 'Requests helped',
  goalsWithNothing: 'Left with nothing (fewer is better)',
  jain: 'Jain fairness',
  minCoverage: 'Worst-off coverage',
  unitsMatched: 'Units matched',
  needsFullyMet: 'Needs fully met',
  goalsComplete: 'Requests complete',
  volunteerKm: 'Volunteer km (fewer is better)',
};

// ---- 1. better / tie / worse across N perturbed communities, small multiples per baseline ----
{
  const n = d.perturbed.n;
  const panels = ['fcfs', 'nearest'] as const;
  const names = { fcfs: 'vs first-come-first-served', nearest: 'vs nearest donor' };
  const metrics = Object.keys(LABELS);
  const labelW = 250, barW = 300, rowH = 30, gap = 40, top = 108, left = 24;
  const W = left + labelW + panels.length * barW + (panels.length - 1) * gap + 24;
  const H = top + metrics.length * rowH + 56;
  const x0 = (p: number) => left + labelW + p * (barW + gap);
  const sc = (k: number) => (k / n) * barW;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" ${FONT} role="img" aria-labelledby="t1 d1">`;
  s += `<title id="t1">Relay compared with simple baselines over ${n} varied synthetic communities</title><desc id="d1">For each metric, the number of communities where Relay was worse, tied, or better.</desc>`;
  s += `<rect width="${W}" height="${H}" fill="${SURFACE}"/>`;
  s += `<text x="${left}" y="28" font-size="17" font-weight="600" fill="${INK}">In how many of ${n} varied communities was Relay better?</text>`;
  s += `<text x="${left}" y="50" font-size="13" fill="${MUTED}">Synthetic data, deterministic seeds. Same constraints for every method. Source: bench/results/benchmarks.json</text>`;
  // legend
  const lg: Array<[string, string]> = [['Relay worse', WORSE], ['Tie', TIE], ['Relay better', BETTER]];
  let lx = left + labelW;
  for (const [t, c] of lg) { s += `<rect x="${lx}" y="62" width="12" height="12" rx="3" fill="${c}"/><text x="${lx + 18}" y="72" font-size="13" fill="${INK}">${t}</text>`; lx += 30 + t.length * 7.5; }
  panels.forEach((p, pi) => {
    const X = x0(pi);
    s += `<text x="${X}" y="${top - 6}" font-size="13" font-weight="600" fill="${INK}">${names[p]}</text>`;
    metrics.forEach((m, i) => {
      const v = d.perturbed.comparison[p]![m]!;
      const y = top + i * rowH + 6, h = rowH - 12;
      const segs: Array<[number, string]> = [[v.relayWorse, WORSE], [v.tie, TIE], [v.relayBetter, BETTER]];
      let cx = X;
      for (const [k, c] of segs) {
        if (k > 0) {
          const w = Math.max(sc(k) - 2, 1);
          s += `<rect x="${cx}" y="${y}" width="${w}" height="${h}" rx="4" fill="${c}"><title>${esc(LABELS[m]!)} ${names[p]}: ${k} of ${n}</title></rect>`;
          if (w > 22) s += `<text x="${cx + w / 2}" y="${y + h / 2 + 4.5}" text-anchor="middle" font-size="12" fill="${c === TIE ? INK : '#ffffff'}" font-weight="600">${k}</text>`;
        }
        cx += sc(k);
      }
    });
  });
  metrics.forEach((m, i) => { s += `<text x="${left}" y="${top + i * rowH + rowH / 2 + 4}" font-size="13" fill="${INK}">${esc(LABELS[m]!)}</text>`; });
  s += `<text x="${left}" y="${H - 20}" font-size="12" fill="${MUTED}">Read the orange too: Relay loses some runs on units matched, requests complete and volunteer km. Measured ${d.ranAt.slice(0, 10)}.</text>`;
  s += `</svg>`;
  writeFileSync('docs/charts/relay-vs-baselines.svg', s);
}

// ---- 2. planning time as the community grows ----
{
  const pts = d.scale;
  const W = 640, H = 360, L = 64, R = 40, T = 70, B = 56;
  const maxX = Math.max(...pts.map((p) => p.listings)), maxY = Math.ceil(Math.max(...pts.map((p) => p.ms)) / 500) * 500;
  const X = (v: number) => L + (v / maxX) * (W - L - R), Y = (v: number) => H - B - (v / maxY) * (H - T - B);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" ${FONT} role="img" aria-labelledby="t2 d2">`;
  s += `<title id="t2">Planning time as the community grows</title><desc id="d2">${pts.map((p) => `${p.listings} listings: ${p.ms} ms`).join('; ')}</desc>`;
  s += `<rect width="${W}" height="${H}" fill="${SURFACE}"/>`;
  s += `<text x="24" y="28" font-size="17" font-weight="600" fill="${INK}">Full re-plan time grows faster than linearly</text>`;
  s += `<text x="24" y="50" font-size="13" fill="${MUTED}">Copies of the seed community, one machine (Node ${d.node.replace(/^v/, '').split('.')[0]}), milliseconds per full plan</text>`;
  for (let v = 0; v <= maxY; v += 500) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="${MUTED}">${v === 0 ? '0' : `${v / 1000} s`}</text>`;
  for (const p of pts) s += `<text x="${X(p.listings)}" y="${H - B + 20}" text-anchor="middle" font-size="12" fill="${MUTED}">${p.listings}</text>`;
  s += `<text x="${(L + W - R) / 2}" y="${H - 12}" text-anchor="middle" font-size="12" fill="${MUTED}">listings in the community</text>`;
  s += `<polyline fill="none" stroke="${BETTER}" stroke-width="2" stroke-linejoin="round" points="${pts.map((p) => `${X(p.listings)},${Y(p.ms)}`).join(' ')}"/>`;
  for (const p of pts) {
    s += `<circle cx="${X(p.listings)}" cy="${Y(p.ms)}" r="4.5" fill="${BETTER}" stroke="${SURFACE}" stroke-width="2"><title>${p.listings} listings, ${p.needs} needs: ${p.ms} ms</title></circle>`;
    s += `<text x="${X(p.listings) - 8}" y="${Y(p.ms) - 10}" text-anchor="end" font-size="12" fill="${INK}">${p.ms < 1000 ? `${Math.round(p.ms)} ms` : `${(p.ms / 1000).toFixed(1)} s`}</text>`;
  }
  s += `</svg>`;
  writeFileSync('docs/charts/planning-time.svg', s);
}
console.log('wrote docs/charts/relay-vs-baselines.svg, docs/charts/planning-time.svg');
