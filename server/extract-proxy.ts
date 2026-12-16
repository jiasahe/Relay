/**
 * Server-side proxy for a remote request-understanding model (e.g. one adapted with Adaption Labs).
 * INACTIVE unless ADAPTION_API_KEY and ADAPTION_ENDPOINT are set. The key never reaches the browser.
 * Only redacted text is sent. The answer is validated by the client (sanitizeRemote) before use.
 * See docs/ADAPTION.md for the exact setup steps.
 */
import { redact } from '../src/engine/extract';
import { sanitizeRemote, type RemoteExtraction } from '../src/engine/adapters/adaption';

export async function extractRemote(text: string): Promise<RemoteExtraction | null> {
  const key = process.env.ADAPTION_API_KEY, endpoint = process.env.ADAPTION_ENDPOINT, model = process.env.ADAPTION_MODEL ?? '';
  if (!key || !endpoint || !text.trim()) return null;
  const clean = redact(text).clean;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    // OpenAI-compatible chat-completions shape; adjust in one place if the provider differs.
    const res = await fetch(endpoint, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, temperature: 0, messages: [
        { role: 'system', content: 'Extract the resources requested as JSON: {"needs":[{"fn","kind","quantity","requires"}],"canPickUp":bool|null,"urgency":1|2|3}. Use only ids from the Relay catalog. Output JSON only.' },
        { role: 'user', content: clean },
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
