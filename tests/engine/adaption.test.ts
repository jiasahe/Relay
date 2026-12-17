import { describe, expect, it } from 'vitest';
import { extractVia, mergeRemote, sanitizeRemote } from '../../src/engine/adapters/adaption';
import { extractRequest } from '../../src/engine/extract';

describe('adaption adapter (no network)', () => {
  const text = 'I need a laptop for homework. Call me at 555-201-3344.';
  it('sends only the redacted text', async () => {
    let sent = '';
    await extractVia(text, async (clean) => { sent = clean; return null; });
    expect(sent).not.toContain('555-201-3344');
  });
  it('falls back to rules on error, timeout, or a malformed answer', async () => {
    expect((await extractVia(text, async () => { throw new Error('down'); })).extractor).toBe('rules-v1');
    expect((await extractVia(text, () => new Promise(() => undefined), 20)).extractor).toBe('rules-v1');
    expect((await extractVia(text, async () => ({ needs: [{ fn: 'rocket', quantity: 1 }] }))).extractor).toBe('rules-v1');
  });
  it('uses a valid answer, dropping unknown functions and absurd quantities', async () => {
    const r = await extractVia(text, async () => ({ needs: [{ fn: 'computing', quantity: 2 }, { fn: 'made-up', quantity: 1 }, { fn: 'coat', quantity: 1e9 }], canPickUp: true }));
    expect(r.extractor).toBe('adaption-remote');
    expect(r.needs.map((n) => n.fn)).toEqual(['computing']);
    expect(r.canPickUp).toBe(true);
    // redaction from the local pass is kept
    expect(r.cleanText).not.toContain('555-201-3344');
  });
  it('sanitizeRemote rejects non-objects', () => {
    expect(sanitizeRemote('nope')).toBeNull();
    expect(mergeRemote(extractRequest(text), null).extractor).toBe('rules-v1');
  });
});
