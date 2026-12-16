import { describe, expect, it } from 'vitest';
import { evaluate, load } from '../../scripts/eval-extraction';
import { extractBaseline, extractRequest } from '../../src/engine/extract';
import { findDuplicates, findStale, validateGoal, validateListing } from '../../src/engine/validate';
import { goal, listing, need } from './helpers';

describe('request extraction', () => {
  it('turns an informal Spanish request into structured needs', () => {
    const e = extractRequest('Acabamos de llegar. Tenemos dos hijos, de 3er y 7º grado. Necesitamos camas, útiles, mochilas y una computadora para la tarea en casa. No tenemos carro.');
    expect(e.language).toBe('es');
    expect(e.canPickUp).toBe(false);
    const fns = e.needs.map((n) => n.fn);
    expect(fns).toEqual(expect.arrayContaining(['sleeping', 'school-kit', 'backpack', 'computing']));
    expect(e.needs.find((n) => n.fn === 'sleeping')!.quantity).toBe(2);
    expect(e.needs.filter((n) => n.fn === 'school-kit').map((n) => n.requires.grade)).toEqual([3, 7]);
    expect(e.needs.find((n) => n.fn === 'computing')!.requires.home).toBe(true);
  });
  it('removes sensitive details and never needs immigration status', () => {
    const e = extractRequest("I'm undocumented, I live at 42 Elm Street Apt 3, call 555-201-3344. I need a bed.");
    expect(e.cleanText).not.toMatch(/undocumented|Elm|555/);
    expect(new Set(e.removed.map((r) => r.type))).toEqual(new Set(['immigration', 'street-address', 'phone']));
    expect(e.needs.map((n) => n.fn)).toEqual(['sleeping']);
  });
  it('handles negation ("a cot won\'t work")', () => {
    const e = extractRequest("She needs a real bed, a cot won't work.");
    expect(e.needs).toHaveLength(1);
    expect(e.needs[0]!.kind).toBeUndefined();
    expect(e.needs[0]!.requires.permanent).toBe(true);
  });
  it('asks a question when a size is missing', () => {
    expect(extractRequest('Need a winter coat').questions.length).toBeGreaterThan(0);
  });
  it('beats the keyword baseline on the held-out synthetic test set', () => {
    const ex = load('test');
    const rules = evaluate(ex, extractRequest);
    const base = evaluate(ex, extractBaseline);
    expect(rules.f1).toBeGreaterThan(base.f1);
    expect(rules.quantityAccuracy).toBeGreaterThan(base.quantityAccuracy);
  });
});

describe('validation', () => {
  it('rejects invalid listings with actionable messages', () => {
    const { errors } = validateListing({ title: 'x', quantity: 0, windows: [], kind: 'winter-coat', attributes: {} });
    const codes = errors.map((e) => e.code);
    expect(codes).toEqual(expect.arrayContaining(['title-short', 'quantity-range', 'windows-missing', 'zone-missing', 'attr-missing']));
  });
  it('blocks prohibited items and warns about private details', () => {
    expect(validateListing({ title: 'Leftover prescription medication', kind: 'office-box', quantity: 1, zone: 'a', windows: [{ day: 1, start: 9, end: 12 }] }).errors.map((e) => e.code)).toContain('prohibited');
    const w = validateListing({ title: 'Desk', description: 'Come to 12 Oak Street', kind: 'desk', quantity: 1, zone: 'a', windows: [{ day: 1, start: 9, end: 12 }] });
    expect(w.errors).toHaveLength(0);
    expect(w.warnings[0]!.code).toBe('private-info');
  });
  it('validates goals and dependencies', () => {
    const n = need('charging', 1, { dependsOn: ['missing'] });
    expect(validateGoal(goal('g', [n])).map((e) => e.code)).toContain('dependency-missing');
    expect(validateGoal(goal('g', [])).map((e) => e.code)).toContain('needs-empty');
  });
  it('finds duplicates and stale listings', () => {
    const a = listing('chair', 2, { ownerId: 'o', title: 'Blue office chairs' });
    const b = listing('chair', 1, { ownerId: 'o', title: 'Blue office chairs (2)' });
    const c = listing('chair', 1, { ownerId: 'p', title: 'Blue office chairs' });
    expect(findDuplicates([a, b, c])).toHaveLength(1);
    const old = listing('desk', 1, { createdAt: 0 });
    expect(findStale([old], null, 15 * 86_400_000)).toHaveLength(1);
    expect(findStale([old], null, 3 * 86_400_000)).toHaveLength(0);
  });
});
