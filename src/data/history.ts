/**
 * SYNTHETIC weekly history for the demo community — 104 weeks ending the week of Dec 14 2026.
 * GENERATED, not observed: seasonal shapes are assumptions written below (school items peak in August, coats in
 * Oct–Jan, food and toys in Nov–Dec), plus seeded random noise. Use it to demonstrate the analysis, never as evidence
 * about real communities. Because seasonality is built into the generator, a seasonal forecast doing well on it
 * proves nothing about real-world demand.
 */
export interface WeekRow { week: number; start: number; fn: string; requested: number; donated: number }

const END = Date.UTC(2026, 11, 14);
const WEEKS = 104;
const PROFILE: Record<string, { base: number; donate: number; peak: number[]; amp: number }> = {
  // peak = months (0 = Jan) where demand rises; amp = how much
  'school-kit': { base: 3, donate: 3.2, peak: [7, 8], amp: 6 },
  computing: { base: 2, donate: 1.4, peak: [7, 8, 0], amp: 2.5 },
  coat: { base: 1, donate: 1.3, peak: [9, 10, 11, 0], amp: 4 },
  'food-box': { base: 6, donate: 6.5, peak: [10, 11], amp: 1.8 },
  meal: { base: 1, donate: 1, peak: [10, 11], amp: 5 },
  toys: { base: 1, donate: 1.2, peak: [11], amp: 6 },
  sleeping: { base: 1.2, donate: 0.8, peak: [7, 8], amp: 1.5 },
  bedding: { base: 1.5, donate: 1.7, peak: [10, 11, 0], amp: 1.6 },
  desk: { base: 0.8, donate: 1.6, peak: [7], amp: 1.5 },
  hygiene: { base: 2.5, donate: 2.2, peak: [11, 0], amp: 1.4 },
};
export const HISTORY_FNS = Object.keys(PROFILE);

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function poisson(lambda: number, r: () => number) { const L = Math.exp(-lambda); let k = 0, p = 1; do { k++; p *= r(); } while (p > L && k < 200); return k - 1; }

export function syntheticHistory(seed = 2026): WeekRow[] {
  const r = rng(seed);
  const out: WeekRow[] = [];
  for (let w = 0; w < WEEKS; w++) {
    const start = END - (WEEKS - 1 - w) * 7 * 864e5;
    const month = new Date(start).getUTCMonth();
    const growth = 1 + 0.15 * (w / WEEKS); // the platform grows a little
    for (const [fn, p] of Object.entries(PROFILE)) {
      const season = p.peak.includes(month) ? p.amp : 1;
      out.push({ week: w, start, fn, requested: poisson(p.base * season * growth, r), donated: poisson(p.donate * growth * (p.peak.includes(month) ? 1 + (p.amp - 1) * 0.55 : 1), r) });
    }
  }
  return out;
}
