/**
 * Builds an Adaption-ready training file from Relay's SYNTHETIC, hand-labelled request examples.
 *   npx tsx scripts/adaption-dataset.ts
 * Writes adaption/train.jsonl with two columns that map directly to Adaption's column_mapping:
 *   prompt      — the instruction + the REDACTED request text (what the model will see in production)
 *   completion  — the target JSON (only catalog ids)
 * Only the dev split is used. The test split stays held out so the evaluation is fair.
 * Add your own real-world-style examples (written by you, no real personal data) to data/extraction/dev.jsonl first.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { redact } from '../src/engine/extract';
import { FUNCTIONS } from '../src/engine/catalog';

export const INSTRUCTION = `Extract the resources requested as JSON: {"needs":[{"fn","kind","quantity","requires"}],"canPickUp":true|false|null,"urgency":1|2|3}. fn must be one of: ${FUNCTIONS.map((f) => f.id).join(', ')}. Output JSON only.`;

const rows = readFileSync(new URL('../data/extraction/dev.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { id: string; text: string; expected: unknown });
mkdirSync(new URL('../adaption/', import.meta.url), { recursive: true });
const out = rows.map((r) => JSON.stringify({ id: r.id, prompt: `${INSTRUCTION}\n\nRequest: ${redact(r.text).clean}`, completion: JSON.stringify(r.expected) }));
writeFileSync(new URL('../adaption/train.jsonl', import.meta.url), out.join('\n') + '\n');
console.log(`wrote adaption/train.jsonl (${out.length} rows, synthetic, redacted). Test split held out.`);
