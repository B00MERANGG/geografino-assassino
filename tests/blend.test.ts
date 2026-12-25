import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLENDED, EMBLEMS, LEVELS, PALETTES, PARTS, PATTERNS, blends, labelOf, ofDay, type Level, type Mash } from '../src/blend';
import { oldBlends } from '../src/blend-old';
import { drawOf } from '../src/daily';
import { rules } from '../src/duels/blend';
import { lands, usualLands } from '../src/lands';
import { seeded } from '../src/random';
import { byId, countries } from '../src/world';

const levels = Object.keys(LEVELS) as Level[];
const day = (i: number) => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10);
/** Rounds one after another, as in practice. */
const evening = (level: Level, rounds: number, seed = 'evening') => {
  const recent: string[] = [], random = seeded(seed);
  return { recent, rounds: Array.from({ length: rounds }, () => blends(level, random, recent)) };
};
const shown = (list: Mash[]) => list.flatMap((m) => PARTS.map((p) => m[p][0]));
const place = (id: string) => !byId.has(id);
const played = { normal: evening('normal', 120), hard: evening('hard', 120) };

describe('what the flag blender knows', () => {
  const leads = { pattern: PATTERNS.flatMap((p) => p.ids), colours: PALETTES.flatMap((q) => q.leads.map((x) => x.id)), emblem: EMBLEMS.flatMap((e) => e.as ?? [e.id]) };
  const known = new Set([...byId.keys(), ...lands.map((l) => l.id)]);
  it('mentions only flags that the game has, and has a picture of every emblem', () => {
    const ids = [...Object.values(leads).flat(), ...PATTERNS.flatMap((p) => p.also ?? []), ...PALETTES.flatMap((q) => q.also), ...EMBLEMS.flatMap((e) => e.also ?? [])];
    expect([...new Set(ids)].filter((id) => !known.has(id))).toEqual([]);
    for (const e of EMBLEMS) if (e.id !== 'CAN') expect(existsSync(`public/emblems/${e.id}.svg`), e.id).toBe(true);
  });
  it('has every country and every territory in at least one part, most countries in two', () => {
    const parts = (id: string) => PARTS.filter((p) => leads[p].includes(id)).length;
    expect([...countries, ...usualLands].filter((c) => !parts(c.id)).map((c) => `${c.name} (${c.id}) is in none of the three parts`)).toEqual([]);
    expect(countries.filter((c) => parts(c.id) >= 2).length).toBeGreaterThan(185);
  });
  it('lists nobody twice in the same place', () => {
    expect(leads.pattern.filter((id, i, a) => a.indexOf(id) !== i && id !== 'ETH')).toEqual([]); // once with its disc and once without
    for (const q of PALETTES) { const ids = [...q.leads.map((x) => x.id), ...q.also]; expect(new Set(ids).size, q.set).toBe(ids.length); }
    expect(new Set(EMBLEMS.map((e) => e.id)).size).toBe(EMBLEMS.length);
  });
  it('gives every set as many colours as it has letters, all from the real flag', () => {
    for (const q of PALETTES) for (const { id, colours } of q.leads) {
      expect(colours.length, `${q.set} ${id}`).toBe(q.set.length);
      expect(new Set(colours).size, `${q.set} ${id}`).toBe(colours.length);
      const svg = readFileSync(`public/flags/${id}.svg`, 'utf8').toLowerCase().replace(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g, (_, ...v) => '#' + v.slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('')).replace(/#([0-9a-f])([0-9a-f])([0-9a-f])\b/g, '#$1$1$2$2$3$3').replace(/\bred\b/g, '#ff0000').replace(/\bwhite\b/g, '#ffffff').replace(/\bblack\b/g, '#000000').replace(/\bnavy\b/g, '#000080').replace(/\bgold\b/g, '#ffd700').replace(/\byellow\b/g, '#ffff00');
      const near = (c: string) => { const v = parseInt(c.length === 4 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1), 16); return [...svg.matchAll(/#([0-9a-f]{6})/g)].some(([, x]) => { const w = parseInt(x, 16); return [16, 8, 0].every((s) => Math.abs(((v >> s) & 255) - ((w >> s) & 255)) < 26); }); };
      // What has no colour of its own is black.
      for (const c of colours) if (c !== '#000') expect(near(c), `${id}: ${c}`).toBe(true);
    }
  });
  it('uses every colour of a set in every pattern, inside the cloth', () => {
    for (const p of PATTERNS) {
      const c = ['#111111', '#222222', '#333333', '#444444', '#555555'].slice(0, p.colours), svg = p.draw(...c);
      for (const x of p.kin === 'plain' ? c.slice(0, 1) : c) expect(svg, p.ids[0]).toContain(x);
      expect(svg, p.ids[0]).not.toMatch(/undefined|NaN/);
      const [x, y, r, ...on] = p.spot;
      expect(x - r >= 0 && y - r >= 0 && x + r <= 900 && y + r <= 600 && on.length > 0 && on.every((i) => i < p.colours), p.ids[0]).toBe(true);
    }
  });
});

describe('a round of the flag blender', () => {
  it.each(levels)('is fair in %s: nobody is right for two parts, and nothing comes twice', (level) => {
    for (const all of [...played[level].rounds, ...Array.from({ length: 60 }, (_, i) => blends(level, seeded(`b${i}`)))]) {
      expect(all.length * PARTS.length).toBe(BLENDED);
      expect(new Set(shown(all)).size).toBe(BLENDED);
      expect(all.filter((m) => m.kind === 'emblems').length).toBe(1);
      expect(all.filter((m) => m.kind === 'patch').length).toBe(1);
      for (const m of all) { const ids = PARTS.flatMap((p) => m[p]); expect(new Set(ids).size, ids.join()).toBe(ids.length); expect(m.svg).not.toMatch(/undefined|NaN/); }
    }
  });
  it('has one or two territories in normal, and one in nearly every flag in hard', () => {
    const per = (level: Level) => played[level].rounds.map((all) => all.filter((m) => PARTS.some((p) => place(m[p][0]))).length);
    expect(Math.min(...per('normal'))).toBe(1);
    expect(Math.max(...per('normal'))).toBe(2);
    expect(Math.min(...per('hard'))).toBeGreaterThanOrEqual(6);
  });
  it('shows every country and every territory sooner or later, none of them often', () => {
    const states = new Set(lands.filter((l) => !l.usual).map((l) => l.id));
    const normal = new Set(shown(played.normal.rounds.flat())), hard = new Set(shown(played.hard.rounds.flat()));
    expect(countries.filter((c) => !normal.has(c.id)).map((c) => c.name)).toEqual([]);
    expect(lands.filter((l) => !states.has(l.id) && !hard.has(l.id)).map((l) => l.name)).toEqual([]);
    expect([...normal].filter((id) => states.has(id))).toEqual([]);
    for (const level of levels) for (const p of PARTS) {
      const count = new Map<string, number>(), flags = played[level].rounds.flat();
      for (const m of flags) count.set(m[p][0], (count.get(m[p][0]) ?? 0) + 1);
      expect(count.size, `${level} ${p}`).toBeGreaterThan(130);
      expect(Math.max(...count.values()) / flags.length, `${level} ${p}`).toBeLessThan(0.035);
    }
  });
  it('waits at least two rounds before a set of colours comes back, and much longer for an emblem or a country', () => {
    for (const level of levels) {
      const last = new Map<string, number>(), gaps: Record<string, number[]> = { p: [], c: [], e: [], '@': [] };
      played[level].recent.forEach((flag, i) => { for (const t of flag.split(' ')) { if (last.has(t)) gaps[t[0]].push(i - last.get(t)!); last.set(t, i); } });
      const low = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 50)];
      expect(low(gaps.c), `${level} colours`).toBeGreaterThanOrEqual(16);
      expect(low(gaps.p), `${level} patterns`).toBeGreaterThanOrEqual(8);
      expect(low(gaps.e), `${level} emblems`).toBeGreaterThanOrEqual(24);
      expect(low(gaps['@']), `${level} countries`).toBeGreaterThanOrEqual(8);
    }
  });
  it('can make more flags than anybody will ever see', () => {
    // Pairs of a pattern and a set of colours, times the emblems of nobody in them, not counting the order of the colours.
    const right = (ids: string[]) => new Set(ids);
    let n = 0;
    for (const p of PATTERNS) {
      const mine = right(PATTERNS.filter((x) => x === p || (p.kin && x.kin === p.kin)).flatMap((x) => [...x.ids, ...x.also ?? []]));
      for (const q of PALETTES) if (q.set.length === p.colours && ![...q.leads.map((x) => x.id), ...q.also].some((id) => mine.has(id)))
        n += p.ids.length * q.leads.length * EMBLEMS.filter((e) => ![e.id, ...e.as ?? [], ...e.also ?? []].some((id) => mine.has(id) || q.leads.some((x) => x.id === id) || q.also.includes(id))).length;
    }
    expect(n).toBeGreaterThan(500_000);
  });
  it('never sews a flag that recalls the 1930s or a violent movement', () => {
    const red = (c: string) => { const [r, g, b] = c.slice(1).match(/../g)!.map((x) => parseInt(x, 16)); return r > 100 && g < r * 0.4 && b < r * 0.5; };
    const long = (svg: string) => svg.replace(/#([0-9a-f])([0-9a-f])([0-9a-f])"/g, '#$1$1$2$2$3$3"');
    for (const level of levels) for (const m of played[level].rounds.flat()) {
      if (m.kind === 'patch') continue;
      const svg = long(m.svg), field = /fill="(#\w+)"/.exec(svg)![1], disc = /<circle[^>]*fill="(#\w+)"/.exec(svg)?.[1], ink = svg.match(/fill="(#\w+)" mask/)?.[1];
      if (m.pattern.includes('JPN') && disc === '#ffffff' && red(field)) expect(ink, m.pattern[0]).toBe('never');
      if (m.colours[0] === 'AFG' || m.colours[0] === 'GB-CON') expect(['JPN', 'CHN', 'SWE', 'GEO', 'CHE']).not.toContain(m.pattern[0]);
    }
  });
  it('says what to name when there are two emblems or two patterns', () => {
    const m = played.normal.rounds.flat();
    expect(PARTS.map((p) => labelOf(m.find((x) => x.kind === 'emblems')!, p))).toEqual(['1st emblem', 'Colours', '2nd emblem']);
    expect(PARTS.map((p) => labelOf(m.find((x) => x.kind === 'patch')!, p))).toEqual(['Big pattern', 'Colours', 'Patch']);
    expect(PARTS.map((p) => labelOf(m.find((x) => !x.kind)!, p))).toEqual(['Pattern', 'Colours', 'Emblem']);
  });
});

describe('the same flags for everybody', () => {
  const plain = (list: Mash[]) => JSON.stringify(list).replace(/emblem\d+/g, '');
  it('on a day, and others on the days after it', () => {
    for (const level of levels) {
      expect(plain(ofDay(level, day(5)))).toBe(plain(ofDay(level, day(5))));
      const week = Array.from({ length: 4 }, (_, i) => ofDay(level, day(i)));
      const seen = week.flatMap((r) => r.map((m) => m.emblem[0]));
      expect(new Set(seen).size).toBeGreaterThanOrEqual(seen.length - 1);
    }
  });
  it('in a room', () => {
    for (const level of levels) {
      const [a, b] = [0, 1].map(() => rules.deal(level, seeded('room')));
      expect(plain(a)).toBe(plain(b));
      expect(a.map(rules.print)).toEqual(b.map(rules.print));
      for (const q of a) for (const p of PARTS) for (const id of q[p]) expect(rules.judge(q, id)).toBe(p);
    }
  });
  it('and a round saved with the version before Christmas 2026 is dealt the same way again', () => {
    const made = (list: Mash[]) => list.map((m) => PARTS.map((p) => m[p][0]).join('-')).join();
    expect(made(oldBlends('normal', drawOf('blend', '2026-12-24').random))).toBe('MNE-NGA-SGP,SWE-CHN-KIR,GUY-BWA-MKD,BTN-GRC-LIE,BHS-IRL-MNE,NPL-MWI-KOR,KWT-MUS-LKA,SYC-BRA-CYP');
    expect(made(oldBlends('hard', drawOf('blend', '2026-12-25').random))).toBe('GB-SCT-CCK-LSO,ASM-MTQ-PYF,GB-ENG-GB-CON-ATF,TTO-FRA-ASM,BEN-DEU-NFK,MNE-ARG-NCL,COG-JAM-GIB,TZA-MUS-AGO');
  });
});
