/**
 * Server-side proxy for a remote request-understanding model (e.g. one adapted with Adaption Labs).
 * INACTIVE unless ADAPTION_API_KEY and ADAPTION_ENDPOINT are set. The key never reaches the browser.
 * Only redacted text is sent. The answer is validated by the client (sanitizeRemote) before use.
 * See docs/ADAPTION.md for the exact setup steps.
 */
import { redact } from '../src/engine/extract';
import { sanitizeRemote, type RemoteExtraction } from '../src/engine/adapters/adaption';
import { FUNCTIONS } from '../src/engine/catalog';

// Same instruction as the training file (scripts/adaption-dataset.ts), so train and serve match.
const INSTRUCTION = `Extract the resources requested as JSON: {"needs":[{"fn","kind","quantity","requires"}],"canPickUp":true|false|null,"urgency":1|2|3}. fn must be one of: ${FUNCTIONS.map((f) => f.id).join(', ')}. Output JSON only.`;

export async function extractRemote(text: string): Promise<RemoteExtraction | null> {
  const key = process.env.ADAPTION_API_KEY, endpoint = process.env.ADAPTION_ENDPOINT, model = process.env.ADAPTION_MODEL ?? '';
  if (!key || !endpoint || !text.trim()) return null;
  const clean = redact(text).clean;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    // Adaption documents an OpenAI-compatible endpoint, POST /api/v1/chat/completions (docs.adaptionlabs.ai, read Dec 16 2026).
    // The base URL and the raw-HTTP auth header were NOT stated in the pages read: Bearer is an assumption — verify it.
    const res = await fetch(endpoint, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, temperature: 0, ...(process.env.ADAPTION_JSON_MODE === '1' ? { response_format: { type: 'json_object' } } : {}), messages: [
        { role: 'system', content: INSTRUCTION },
        { role: 'user', content: `Request: ${clean}` },
      ] }),
    });
    clearTimeout(t);
    if (!res.ok) return null;
    const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content ?? '';
    return sanitizeRemote(JSON.parse(content.replace(/^```(json)?|```$/g, '').trim()));
  } catch {
    return null;
  }
}
