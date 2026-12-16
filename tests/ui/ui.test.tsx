import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/ui/App';
import { DICTS } from '../../src/ui/i18n';
import { initialState } from '../../src/ui/store';
import { csvToListings, parseCsv, suggestListing } from '../../src/ui/pages/Give';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : []; });
}

describe('i18n', () => {
  it('every literal key used with t() exists in English and Spanish', () => {
    const used = new Set<string>();
    for (const f of files('src/ui')) for (const m of readFileSync(f, 'utf8').matchAll(/\bt\(\s*'([a-zA-Z0-9.\-]+)'/g)) used.add(m[1]!);
    const missingEn = [...used].filter((k) => !(k in DICTS.en));
    const missingEs = [...used].filter((k) => !(k in DICTS.es));
    expect(missingEn).toEqual([]);
    expect(missingEs).toEqual([]);
    expect(used.size).toBeGreaterThan(150);
  });
  it('English and Spanish dictionaries have the same keys', () => {
    const en = Object.keys(DICTS.en).sort(), es = Object.keys(DICTS.es).sort();
    expect(en.filter((k) => !es.includes(k))).toEqual([]);
    expect(es.filter((k) => !en.includes(k))).toEqual([]);
  });
  it('placeholders match between languages', () => {
    for (const k of Object.keys(DICTS.en)) {
      const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
      expect(ph(DICTS.es[k]!), k).toBe(ph(DICTS.en[k]!));
    }
  });
});

describe('app renders every page', () => {
  beforeEach(() => { localStorage.clear(); window.location.hash = '#/'; });
  afterEach(() => cleanup());
  const s = () => ({ ...initialState(), settings: { ...initialState().settings, onboarded: true, lang: 'en' as const } });
  it.each(['', 'discover', 'give', 'request', 'plans', 'plans/goal-famA', 'network', 'community', 'simulator', 'scenarios', 'messages', 'org', 'impact', 'settings'])('#/%s', async (route) => {
    window.location.hash = `#/${route}`;
    render(<App initial={s()} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
    expect(document.querySelector('main')!.textContent!.length).toBeGreaterThan(20);
    expect(screen.queryByText('Something went wrong.')).toBeNull();
  });
  it('switches to Spanish', async () => {
    window.location.hash = '#/';
    render(<App initial={s()} />);
    fireEvent.click(screen.getByRole('button', { name: 'ES' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Convertir lo que tenemos/ })).toBeTruthy();
    expect(document.documentElement.lang).toBe('es');
  });
});

describe('give helpers', () => {
  it('suggests listing fields from a description', () => {
    const s = suggestListing('Two kids winter coats, youth S, like new. I can drop off.');
    expect(s).toMatchObject({ kind: 'winter-coat', quantity: 2, condition: 'like-new', canDeliver: true, attributes: { size: 'youth-S' } });
  });
  it('parses quoted CSV and validates each row', () => {
    expect(parseCsv('a,b\n"x, y","he said ""hi"""\n')).toEqual([['a', 'b'], ['x, y', 'he said "hi"']]);
    const rows = csvToListings('title,kind,quantity,condition,zone,mode,can_deliver,delivery_km,days,start,end,attributes\nChairs,chair,4,good,a,donate,no,0,Mon;Tue,10,16,\nBad,nope,0,good,zz,donate,no,0,,9,8,', 'o', ['a']);
    expect(rows[0]!.errors).toEqual([]);
    expect(rows[0]!.listing.windows).toHaveLength(2);
    expect(rows[1]!.errors.map((e) => e.code)).toEqual(expect.arrayContaining(['kind-missing', 'quantity-range', 'zone-missing', 'windows-missing']));
  });
});
