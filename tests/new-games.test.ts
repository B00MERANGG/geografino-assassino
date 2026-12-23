import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLENDED, EMBLEMS, PALETTES, PARTS, PATTERNS, blends } from '../src/blend';
import { CITIES, kmBetween, local, points, sky, sun } from '../src/detective';
import { FACTS, factOf } from '../src/facts';
import { lands } from '../src/lands';
import { GHOSTS, year, years } from '../src/ghosts';
import { seeded } from '../src/random';
import { byId, countries } from '../src/world';

describe('territories in the Flags game', () => {
  it('has a flag file for each, and none looks the same as another', () => {
    const files = [...lands, ...countries].map((c) => readFileSync(`public/flags/${c.id}.svg`, 'utf8'));
    expect(new Set(files).size).toBe(files.length);
  });
  it('never shares a name with a country or another territory', () => {
    const owner = new Map<string, string>();
    for (const c of [...countries, ...lands]) for (const k of c.keys) {
      expect(k, c.id).not.toBe('');
      expect(owner.get(k) ?? c.id, k).toBe(c.id);
      owner.set(k, c.id);
    }
  });
});

describe('fact of the day', () => {
  it('has a new one every day for two months', () => {
    const day = (i: number) => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10);
    expect(new Set(Array.from({ length: 62 }, (_, i) => factOf(day(i)).text)).size).toBe(62);
    expect(factOf(day(0))).toBe(factOf(day(0)));
  });
  it('is short and has a real place', () => {
    for (const q of FACTS) {
      expect(q.text.length, q.place).toBeLessThanOrEqual(160);
      expect(Math.abs(q.at[0]) <= 180 && Math.abs(q.at[1]) <= 90, q.place).toBe(true);
    }
  });
});

describe('flag blender', () => {
  const known = new Set([...byId.keys(), ...lands.map((l) => l.id)]);
  it('knows everyone it mentions, and has a picture of every emblem', () => {
    for (const id of [...PATTERNS.flatMap((p) => [p.id, ...p.also ?? []]), ...PALETTES.flatMap((p) => p.ids), ...EMBLEMS.flatMap((e) => [e.id, ...e.also ?? []])]) expect(known.has(id), id).toBe(true);
    for (const e of EMBLEMS) if (e.id !== 'CAN') expect(existsSync(`public/emblems/${e.id}.svg`), e.id).toBe(true);
  });
  it('uses every colour of the palette in every pattern', () => {
    for (const p of PATTERNS) {
      const c = ['#111111', '#222222', '#333333', '#444444'].slice(0, p.colours);
      const svg = p.draw(...c);
      for (const x of c) expect(svg, p.id).toContain(x);
      expect(svg, p.id).not.toMatch(/undefined|NaN/);
    }
  });
  it.each(['normal', 'hard'] as const)('makes fair %s flags: nothing twice, nobody right for two parts', (level) => {
    let far = 0;
    for (let i = 0; i < 500; i++) {
      const all = blends(level, seeded(`b${i}`));
      expect(all.length * 3).toBe(BLENDED);
      for (const p of PARTS) expect(new Set(all.map((m) => m[p].join())).size, p).toBe(all.length);
      for (const m of all) {
        const ids = PARTS.flatMap((p) => m[p]);
        expect(new Set(ids).size, ids.join()).toBe(ids.length);
        if (level === 'normal') expect(ids.every((id) => byId.has(id)), ids.join()).toBe(true);
        else if (PARTS.some((p) => !byId.has(m[p][0]))) far++;
      }
    }
    if (level === 'hard') expect(far / 4000).toBeGreaterThan(0.5); // most hard flags hold a territory or an island
  });
});

describe('variety in the blender', () => {
  const key = (m: { pattern: string[]; colours: string[]; emblem: string[] }) => [m.pattern[0], m.colours.join(), m.emblem[0]];
  it('gets round to everything', () => {
    const seen = { pattern: new Set<string>(), emblem: new Set<string>() };
    for (const level of ['normal', 'hard'] as const) for (let i = 0; i < 1500; i++) for (const m of blends(level, seeded(`v${level}${i}`))) { seen.pattern.add(m.pattern[0]); seen.emblem.add(m.emblem[0]); }
    expect(PATTERNS.filter((p) => !seen.pattern.has(p.id)).map((p) => p.id)).toEqual([]);
    expect(EMBLEMS.filter((e) => !seen.emblem.has(e.id)).map((e) => e.id)).toEqual([]);
  });
  it('repeats no emblem and no pattern in two rounds of practice on end', () => {
    for (let i = 0; i < 100; i++) {
      const recent: string[] = [], random = seeded(`r${i}`);
      const all = [...blends('normal', random, recent), ...blends('normal', random, recent)].map(key);
      expect(new Set(all.map((k) => k[2])).size).toBe(16);
      expect(new Set(all.map((k) => k[0])).size).toBeGreaterThanOrEqual(14);
    }
  });
  it('puts the same colours in different places', () => {
    const cloth = new Set<string>();
    for (let i = 0; i < 400; i++) for (const m of blends('normal', seeded(`c${i}`))) if (m.pattern[0] === 'JAM' && m.colours.includes('FRA')) cloth.add(m.svg.split('<mask')[0]);
    expect(cloth.size).toBeGreaterThan(1);
  });
});

describe('ghost countries', () => {
  it('points at real countries, each once', () => {
    expect(new Set(GHOSTS.map((g) => g.name)).size).toBe(GHOSTS.length);
    for (const g of GHOSTS) {
      const ids = [...g.lands, ...g.also];
      for (const id of ids) expect(byId.has(id), `${g.name}: ${id}`).toBe(true);
      expect(new Set(ids).size, g.name).toBe(ids.length);
      expect(g.from, g.name).toBeLessThan(g.to);
    }
  });
  it('offers four years, only one of them right', () => {
    let latest = 0, n = 0;
    for (const g of GHOSTS) for (let i = 0; i < 50; i++) {
      const { options, right } = years(g, seeded(`${g.name}${i}`));
      expect(new Set(options).size).toBe(4);
      expect(options.filter((y) => y >= g.from && y <= g.to), g.name).toEqual([right]);
      expect(Math.max(...options)).toBeLessThanOrEqual(2015);
      n++; if (options[3] === right) latest++;
    }
    expect(latest / n).toBeLessThan(0.45); // "always the last one" must not work
  });
  it('writes old years', () => expect([-814, 395, 1922].map(year)).toEqual(['814 BC', 'AD 395', '1922']));
});

describe('clock detective', () => {
  const at = (name: string) => CITIES.find((c) => c.name === name)!;
  const times = (name: string, y: number, m: number, d: number) => {
    const c = at(name), s = sun(c.at, y, m, d);
    return typeof s === 'string' ? s : [local(s.rise, c.zone).minutes, local(s.set, c.zone).minutes];
  };
  const near = (got: ReturnType<typeof times>, rise: string, set: string) => {
    const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    expect(Math.abs((got[0] as number) - min(rise))).toBeLessThanOrEqual(3);
    expect(Math.abs((got[1] as number) - min(set))).toBeLessThanOrEqual(3);
  };
  it('knows when the sun rises and sets', () => {
    near(times('London', 2024, 12, 21), '08:04', '15:53');
    near(times('London', 2024, 6, 21), '04:43', '21:21');
    near(times('New York', 2024, 6, 21), '05:25', '20:31');
    near(times('Sydney', 2024, 12, 22), '05:41', '20:05');
  });
  it('knows polar night and midnight sun', () => {
    expect(times('Tromsø', 2024, 12, 21)).toBe('down');
    expect(times('Tromsø', 2024, 6, 21)).toBe('up');
  });
  it('has cities in real countries and time zones that fit where they are', () => {
    expect(new Set(CITIES.map((c) => c.name)).size).toBe(CITIES.length);
    const now = new Date('2026-01-15T12:00:00Z');
    for (const c of CITIES) {
      expect(kmBetween(c.at, byId.get(c.country)!.at), c.name).toBeLessThan(c.country === 'RUS' || c.country === 'USA' ? 8000 : 4500);
      const off = ((local(now, c.zone).minutes - 720 - c.at[0] * 4 + 2160) % 1440) - 720;
      expect(Math.abs(off), c.name).toBeLessThan(c.name === 'Kashgar' ? 200 : 155);
    }
  });
  it('gives points by distance', () => {
    expect(points(0, false)).toBe(1000);
    expect(points(150, false)).toBe(1000);
    expect(points(0, true)).toBe(700);
    expect(points(9000, false)).toBeLessThan(20);
    expect(kmBetween(at('London').at, at('New York').at)).toBeCloseTo(5570, -2);
  });
  it('names the weather', () => expect([0, 3, 45, 61, 71, 80, 95].map(sky)).toEqual(['Clear sky', 'Overcast', 'Fog', 'Rain', 'Snow', 'Showers', 'Thunderstorm']));
});
