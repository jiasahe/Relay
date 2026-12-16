/**
 * Evaluates request extractors on the SYNTHETIC labelled sets in data/extraction/.
 * Usage: npx tsx scripts/eval-extraction.ts [dev|test]
 * Prints function-level precision/recall/F1, quantity accuracy, requirement accuracy,
 * pickup-flag accuracy and sensitive-detail removal recall. Writes a JSON summary.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extractBaseline, extractRequest, type Extraction } from '../src/engine/extract';

interface Example {
  id: string;
  lang: string;
  text: string;
  expected: { needs: Array<{ fn: string; quantity: number; requires?: Record<string, unknown> }>; canPickUp: boolean | null; urgency?: number };
  sensitive?: string[];
}

export function load(split: string): Example[] {
  return readFileSync(new URL(`../data/extraction/${split}.jsonl`, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Example);
}

export function evaluate(examples: Example[], fn: (t: string) => Extraction) {
  let tp = 0, fp = 0, fnn = 0, qtyOk = 0, qtyN = 0, reqOk = 0, reqN = 0, pickOk = 0, sensFound = 0, sensN = 0;
  const failures: string[] = [];
  for (const ex of examples) {
    const out = fn(ex.text);
    const exp = [...ex.expected.needs];
    const got = [...out.needs];
    for (const e of exp) {
      const i = got.findIndex((g) => g.fn === e.fn && (!e.requires || Object.entries(e.requires).every(([k, v]) => k !== 'grade' || g.requires[k] === v)));
      if (i < 0) { fnn++; failures.push(`${ex.id}: missed ${e.fn}`); continue; }
      const g = got.splice(i, 1)[0]!;
      tp++;
      qtyN++;
      if (g.quantity === e.quantity) qtyOk++; else failures.push(`${ex.id}: ${e.fn} quantity ${g.quantity} ≠ ${e.quantity}`);
      for (const [k, v] of Object.entries(e.requires ?? {})) { reqN++; if (g.requires[k] === v) reqOk++; else failures.push(`${ex.id}: ${e.fn}.${k} ${String(g.requires[k])} ≠ ${String(v)}`); }
    }
    for (const g of got) { fp++; failures.push(`${ex.id}: extra ${g.fn} ("${g.evidence}")`); }
    if (out.canPickUp === ex.expected.canPickUp) pickOk++; else failures.push(`${ex.id}: canPickUp ${String(out.canPickUp)} ≠ ${String(ex.expected.canPickUp)}`);
    for (const s of ex.sensitive ?? []) { sensN++; if (out.removed.some((r) => r.type === s)) sensFound++; else failures.push(`${ex.id}: sensitive ${s} not removed`); }
  }
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fnn);
  return {
    examples: examples.length, precision, recall, f1: (2 * precision * recall) / Math.max(1e-9, precision + recall),
    quantityAccuracy: qtyOk / Math.max(1, qtyN), requirementAccuracy: reqOk / Math.max(1, reqN), pickupAccuracy: pickOk / examples.length,
    sensitiveRecall: sensN ? sensFound / sensN : null, failures,
  };
}

const isMain = process.argv[1]?.endsWith('eval-extraction.ts');
if (isMain) {
  const split = process.argv[2] ?? 'test';
  const ex = load(split);
  const rows = { rules: evaluate(ex, extractRequest), keywordBaseline: evaluate(ex, extractBaseline) };
  const pct = (x: number | null) => (x === null ? '—' : `${(x * 100).toFixed(1)}%`);
  console.log(`split=${split}  n=${ex.length}  (synthetic examples)`);
  console.log('extractor          P       R       F1      qty     req     pickup  sensitive');
  for (const [name, r] of Object.entries(rows)) console.log(`${name.padEnd(18)} ${pct(r.precision).padEnd(7)} ${pct(r.recall).padEnd(7)} ${pct(r.f1).padEnd(7)} ${pct(r.quantityAccuracy).padEnd(7)} ${pct(r.requirementAccuracy).padEnd(7)} ${pct(r.pickupAccuracy).padEnd(7)} ${pct(r.sensitiveRecall)}`);
  console.log('\nrules failures:\n  ' + rows.rules.failures.join('\n  '));
  mkdirSync(new URL('../bench/results/', import.meta.url), { recursive: true });
  writeFileSync(new URL(`../bench/results/extraction-${split}.json`, import.meta.url), JSON.stringify({ split, generatedAt: new Date().toISOString(), ...rows }, null, 2));
}
