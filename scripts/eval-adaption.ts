/**
 * Evaluates the REMOTE extractor (Adaption-hosted model via server/extract-proxy.ts) on the held-out test set,
 * with exactly the same scoring as rules-v1. Usage (needs credentials in your environment):
 *   ADAPTION_API_KEY=... ADAPTION_ENDPOINT=https://<base>/api/v1/chat/completions ADAPTION_MODEL=<model id> \
 *     npx tsx scripts/eval-adaption.ts
 * Without credentials it evaluates nothing and says so. It never reports a number it did not measure.
 */
import { writeFileSync } from 'node:fs';
import { extractRequest, type Extraction } from '../src/engine/extract';
import { mergeRemote } from '../src/engine/adapters/adaption';
import { extractRemote } from '../server/extract-proxy';
import { evaluate, load } from './eval-extraction';

if (!process.env.ADAPTION_API_KEY || !process.env.ADAPTION_ENDPOINT) {
  console.log('Adaption is not configured (ADAPTION_API_KEY / ADAPTION_ENDPOINT unset). Nothing was evaluated.');
  process.exit(2);
}
const test = load('test');
const answers = new Map<string, Extraction>();
let remoteUsed = 0;
for (const ex of test) {
  const local = extractRequest(ex.text);
  const merged = mergeRemote(local, await extractRemote(ex.text));
  if (merged.extractor === 'adaption-remote') remoteUsed++;
  answers.set(ex.text, merged);
}
const remote = evaluate(test, (t) => answers.get(t)!);
const rules = evaluate(test, extractRequest);
const out = { measuredAt: new Date().toISOString(), model: process.env.ADAPTION_MODEL ?? '', examples: test.length, remoteAnswered: remoteUsed, remote, rules };
writeFileSync(new URL('../bench/results/extraction-adaption.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ remoteAnswered: `${remoteUsed}/${test.length}`, remote, rules }, null, 1).slice(0, 3000));
console.log('If the remote extractor is worse than rules-v1, keep rules-v1 as the default and say so.');
