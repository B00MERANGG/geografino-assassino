import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACTS, factOf } from '../src/facts';

interface Source { fact: string; kind: string; about: string[]; sources: string[] }
const raw = readFileSync('scripts/facts-sources.json', 'utf8');
const sources = JSON.parse(raw) as Source[];
const sourceOf = new Map(sources.map(s => [s.fact, s]));
const day = (i: number) => new Date(Date.UTC(2026, 11, 24 + i)).toISOString().slice(0, 10);
const places = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => factOf(day(from + i)).place);

describe('the fact of the day', () => {
  it('does not repeat for at least a year, from any day on', () => {
    expect(FACTS.length).toBeGreaterThan(365);
    expect(new Set(FACTS.map(f => f.text)).size).toBe(FACTS.length);
    expect(new Set(FACTS.map(f => f.place)).size).toBe(FACTS.length);
    for (const start of [-400, 0, 200, 5000])
      expect(new Set(Array.from({ length: FACTS.length }, (_, i) => factOf(day(start + i)))).size).toBe(FACTS.length);
  });
  it('keeps the days that people have already seen', () => {
    expect(places(-6, 1)).toEqual(['Edinburgh', 'Diomede Islands', 'Anguilla', 'Almaty', 'Svalbard', 'Scotland', 'Australia', 'Chimborazo']);
  });
  it('changes country and kind from day to day', () => {
    const near: string[] = [];
    FACTS.forEach((f, i) => {
      const a = sourceOf.get(f.text)!;
      const next = [1, 2, 3].map(k => sourceOf.get(FACTS[(i + k) % FACTS.length].text)!);
      if (next[0].kind === a.kind || next.some(n => n.about.some(c => a.about.includes(c)))) near.push(f.place);
    });
    expect(near).toEqual([]);
  });
  it('is about the whole world, no country too often', () => {
    const times = new Map<string, number>();
    for (const c of sources.flatMap(s => s.about)) times.set(c, (times.get(c) ?? 0) + 1);
    expect([...times].filter(([, n]) => n > 10)).toEqual([]);
    expect(times.size).toBeGreaterThan(180);
  });
});

describe('the text of a fact', () => {
  it('fits the menu of a phone', () => {
    expect(FACTS.filter(f => f.text.length > 145 || f.text.length < 25).map(f => f.place)).toEqual([]);
  });
  it('is one clean line of plain writing', () => {
    expect(FACTS.filter(f => /[—"'`\n]| {2}|^\s|\s$/.test(f.text) || !/^\p{Lu}.*(\.|\.tv|\.ai)$/u.test(f.text)).map(f => f.text)).toEqual([]);
  });
  it('follows the rule about names', () => {
    expect(raw + readFileSync('src/facts.ts', 'utf8')).not.toMatch(/israel|\bISR\b|tel[ _]aviv/i);
  });
  it('has a point on the globe', () => {
    for (const { at: [lon, lat], place } of FACTS) expect(Math.abs(lon) <= 180 && Math.abs(lat) <= 90, place).toBe(true);
  });
  it('has a source, and no source is left over', () => {
    expect(sources.map(s => s.fact)).toEqual(FACTS.map(f => f.text));
    expect(sources.filter(s => !s.sources.length || !s.sources.every(u => /^https:\/\/\S+$/.test(u))).map(s => s.fact)).toEqual([]);
  });
});
