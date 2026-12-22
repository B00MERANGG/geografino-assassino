import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../src/game';
import { allowance, fit, gapKm, heading, heatColour, isCapital, route, routePair, sizePair } from '../src/rounds';
import { FAME, STOPS, TOPICS, dailyPrompts, fill, forgive, freshPrompts, prompts, rank, read, reward } from '../src/questions';
import { seeded } from '../src/random';
import { SPECIAL, ask } from '../src/wording';
import { byId, countries } from '../src/world';
import { existsSync } from 'node:fs';

const c = (id: string) => byId.get(id)!;

beforeAll(() => fill(prompts)); // the long lists too

describe('expedition', () => {
  it('ranks every country once', () => expect([...FAME].sort()).toEqual(countries.map((x) => x.id).sort()));
  it('has plenty of questions on every topic', () => {
    for (const topic of TOPICS) expect(prompts.filter((p) => p.topic === topic).length, topic).toBeGreaterThanOrEqual(10);
    expect(new Set(prompts.map((p) => p.text)).size).toBe(prompts.length);
  });
  it('goes a whole month without repeating a question', () => {
    for (const topic of TOPICS) expect(prompts.filter((p) => p.topic === topic).length, topic).toBeGreaterThanOrEqual(31);
    const day = (i: number) => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10);
    const all = Array.from({ length: 120 }, (_, i) => dailyPrompts(day(i)).map((p) => p.text));
    for (let i = 0; i + 31 <= all.length; i++) expect(new Set(all.slice(i, i + 31).flat()).size, day(i)).toBe(31 * STOPS);
  });
  it('asks every question as a clear request', () => {
    for (const p of prompts) expect(p.text).toMatch(/^Name (a|an|the|one|someone) /);
    for (const text of SPECIAL) expect(prompts.some((p) => p.text === ask(text)), text).toBe(true);
    expect(prompts.some((p) => p.text === 'Name a landmark in Paris')).toBe(true);
  });
  it('has every member of the clubs', () => {
    const size = (t: string) => prompts.find((p) => p.text === t)!.answers.length;
    expect(['Name a country in the European Union', 'Name a country in NATO', 'Name a country in the Commonwealth'].map(size)).toEqual([27, 32, 56]);
  });
  it('has usable answers', () => {
    for (const p of prompts) {
      expect(new Set(p.answers.map((a) => a.id)).size, p.text).toBe(p.answers.length);
      for (const a of p.answers) {
        expect(read(p.answers, a.name)?.id, `${p.text}: ${a.name}`).toBe(a.id);
        if (a.flag) expect(byId.has(a.flag), `${a.name}: ${a.flag}`).toBe(true);
      }
    }
  });
  it('never lets one name mean two answers of a question', () => {
    const twice = prompts.flatMap((p) => {
      const owner = new Map<string, string>();
      return p.answers.flatMap((a) => a.keys.filter((k) => { const o = owner.get(k); owner.set(k, a.id); return o && o !== a.id && k !== 'jerusalem'; }).map((k) => `${p.text}: ${k}`));
    });
    expect(twice).toEqual([]);
  });
  it('reads names with or without the generic word', () => {
    const museums = prompts.find((p) => p.text === 'Name a famous museum')!.answers;
    for (const t of ['louvre', 'The Louvre', 'Louvre Museum']) expect(read(museums, t)?.id, t).toBe('Louvre');
    const lakes = prompts.find((p) => p.text === 'Name a lake')!.answers;
    expect(read(lakes, 'baikal')?.id).toBe('Lake Baikal');
    expect(read(lakes, 'baikl')).toBeUndefined();
  });
  it('forgives small slips, but never turns one name into another', () => {
    const of = (text: string) => prompts.find((p) => p.text === text)!.answers;
    const lakes = of('Name a lake'), museums = of('Name a famous museum'), africa = countries.filter((c) => c.continent === 'Africa').map((c) => ({ id: c.name, name: c.name, keys: c.keys }));
    expect(forgive(lakes, 'baikl')?.id).toBe('Lake Baikal');
    expect(forgive(lakes, 'Titicacca')?.id).toBe('Lake Titicaca');
    expect(forgive(museums, 'Louvrre')?.id).toBe('Louvre');
    expect(forgive(africa, 'Madagasscer')?.id).toBe('Madagascar');
    expect(forgive(africa.filter((c) => c.name !== 'Niger'), 'Niger')).toBeUndefined();
    for (const t of ['mal', 'xyzzyq', 'Paris', 'Lake']) expect(forgive(africa, t), t).toBeUndefined();
    // The right name of any answer is never read as another answer of the same question.
    for (const p of prompts) for (const a of p.answers) expect(forgive(p.answers.filter((b) => b !== a), a.name), `${p.text}: ${a.name}`).toBeUndefined();
  });
  it('gives everyone the same seven questions on a day, one from each topic', () => {
    const a = dailyPrompts('2026-12-22');
    expect(dailyPrompts('2026-12-22')).toEqual(a);
    expect(new Set(a.map((p) => p.topic)).size).toBe(STOPS);
    const next = dailyPrompts('2026-12-23').map((p) => p.text);
    for (const p of a) expect(next).not.toContain(p.text);
    expect(freshPrompts(Math.random).length).toBe(STOPS);
  });
  it('scores 0 for wrong, 100 for obvious, 1000 for obscure', () => {
    for (const p of prompts) {
      const all = p.answers.map((a) => reward(p, a.id));
      expect([Math.min(...all), Math.max(...all)]).toEqual([100, 1000]);
    }
    const p = prompts.find((q) => q.text.includes('uses the euro'))!;
    expect(reward(p, 'FRA')).toBeLessThan(reward(p, 'SMR'));
    expect(reward(p, 'JPN')).toBe(0);
  });
  it('has a rank for every score', () => {
    expect([0, 100, 250, 640, 1000].map((m) => rank(m).name)).toEqual(['Got lost', 'Your mum’s been there', 'Bit of a drive', 'Bring snacks', 'Geografino Assassino']);
  });
});

describe('neighbours', () => {
  it('has borders both ways round', () => {
    for (const x of countries) for (const b of x.borders) expect(c(b).borders, `${b}-${x.id}`).toContain(x.id);
  });
  it('finds the shortest way', () => {
    expect(route('PRT', 'DEU')).toEqual(['PRT', 'ESP', 'FRA', 'DEU']);
    expect(route('PRT', 'JPN')).toBeUndefined();
    expect(route('PRT', 'DEU', (id) => id === 'ESP')).toBeUndefined();
  });
  it('rates guesses by how much of a detour they are', () => {
    expect(fit('PRT', 'DEU', 'FRA')).toBe('on');
    expect(fit('PRT', 'DEU', 'BEL')).toBe('near');
    expect(fit('PRT', 'DEU', 'CHN')).toBe('off');
    expect(fit('PRT', 'DEU', 'JPN')).toBe('off');
    expect(allowance(6)).toBe(11);
  });
  it('picks pairs that need two to five countries', () => {
    const random = seeded('pairs');
    for (let i = 0; i < 100; i++) {
      const [a, b] = routePair(random);
      const n = route(a.id, b.id)!.length - 2;
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(5);
    }
  });
});

describe('hot and cold', () => {
  it('measures gaps in km', () => {
    expect(gapKm([1, 0, 0], [0, 1, 0])).toBeCloseTo(10007.5, 0);
    expect(gapKm([1, 0, 0], [1, 0, 0])).toBe(0);
  });
  it('has a colour for every distance', () => {
    for (const km of [0, 1, 600, 5000, 14999, 15000, 20015]) expect(heatColour(km)).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
    expect(heatColour(0)).toBe('rgb(200,50,31)');
    expect(heatColour(20015)).toBe('rgb(185,211,214)');
  });
  it('points the right way', () => {
    expect(heading(c('TUN'), c('NOR'))).toBe('north');
    expect(heading(c('FRA'), c('DZA'))).toBe('south');
    expect(heading(c('PRT'), c('ESP'))).toMatch(/east/);
  });
});

describe('quizzes', () => {
  it('accepts capitals in English and French, with one slip', () => {
    expect(isCapital(c('GBR'), 'Londres')).toBe(true);
    expect(isCapital(c('RUS'), 'moscw')).toBe(true);
    expect(isCapital(c('ZAF'), 'cape town')).toBe(true);
    expect(isCapital(c('USA'), 'washington')).toBe(true);
    expect(isCapital(c('PER'), 'Rima')).toBe(true);
    expect(isCapital(c('FRA'), 'London')).toBe(false);
    expect(isCapital(c('FRA'), '')).toBe(false);
  });
  it('has a flag for every country', () => { for (const x of countries) expect(existsSync(`public/flags/${x.id}.svg`), x.id).toBe(true); });
  it('never asks about two countries of nearly the same size', () => {
    const random = seeded('size');
    for (let i = 0; i < 300; i++) {
      const [a, b] = sizePair(i % 30, i % 2 ? c('RUS') : c('VAT'), random);
      expect(Math.max(a.km2, b.km2) / Math.min(a.km2, b.km2)).toBeGreaterThan(1.1);
    }
  });
});

describe('practice round', () => {
  it('holds only the chosen countries, also after saving', () => {
    const g = new Game(JSON.parse(JSON.stringify(Game.fresh('type', 'World', 0, ['FRA', 'TUN']).save())));
    expect(g.total).toBe(2);
    expect(g.has(c('JPN'))).toBe(false);
    g.add('FRA'); g.add('TUN');
    expect(g.complete).toBe(true);
  });
});
