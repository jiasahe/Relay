/**
 * Small, explainable forecasters with an honest backtest. Methods:
 *   naive     — next week = this week
 *   ma4       — mean of the last 4 weeks
 *   seasonal  — same week last year, scaled by the recent level ratio (last 8 weeks vs the same 8 weeks a year ago)
 * The backtest forecasts each of the last `holdout` weeks using only earlier weeks and reports mean absolute error.
 * Nothing here is a claim that one method is best in general; the table shows which did best on this data.
 */
export type ForecastMethod = 'naive' | 'ma4' | 'seasonal';
export const METHODS: ForecastMethod[] = ['naive', 'ma4', 'seasonal'];

export function predict(series: number[], t: number, m: ForecastMethod, horizon = 1): number {
  // forecast index t + horizon - 1 using series[0..t-1]
  const last = series[t - 1] ?? 0;
  if (m === 'naive') return last;
  if (m === 'ma4') { const xs = series.slice(Math.max(0, t - 4), t); return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0; }
  const target = t + horizon - 1;
  if (target - 52 < 0 || t - 60 < 0) return predict(series, t, 'ma4');
  const recent = series.slice(t - 8, t).reduce((s, x) => s + x, 0);
  const ago = series.slice(t - 60, t - 52).reduce((s, x) => s + x, 0);
  const ratio = ago > 0 ? Math.min(3, Math.max(0.33, recent / ago)) : 1;
  return (series[target - 52] ?? 0) * ratio;
}

export function backtest(series: number[], holdout = 16): Record<ForecastMethod, number> {
  const out = {} as Record<ForecastMethod, number>;
  for (const m of METHODS) {
    let err = 0;
    for (let t = series.length - holdout; t < series.length; t++) err += Math.abs(predict(series, t, m) - series[t]!);
    out[m] = err / holdout;
  }
  return out;
}

export function forecastAhead(series: number[], m: ForecastMethod, weeks = 4): number[] {
  return Array.from({ length: weeks }, (_, h) => Math.max(0, predict(series, series.length, m, h + 1)));
}
