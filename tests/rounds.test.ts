import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../src/game';
import { allowance, fit, gapKm, heading, heatColour, isCapital, route, routePair, sizePair } from '../src/rounds';
import { FAME, STOPS, dailyPrompts, fill, forgive, landNamed, prompts, rank, read, reward, tripPrompts } from '../src/questions';
import { batch2 } from '../src/batch-2';
import { lands } from '../src/lands';
import { about } from '../src/notes';
import { THEMES, asked } from '../src/selection';
import { seeded } from '../src/random';
import { SPECIAL, ask } from '../src/wording';
import { byId, countries } from '../src/world';
import { existsSync } from 'node:fs';

const OLD = ['Name a drink that a country is famous for', 'Name a country with a coast on the Baltic Sea', 'Name a country that ends in “land”', 'Name a province or region of China', 'Name a landmark in Morocco', 'Name an Italian island', 'Name a capital city that starts with M'];
const c = (id: string) => byId.get(id)!;

beforeAll(() => fill(prompts), 60000); // the long lists too

describe('expedition', () => {
  it('ranks every country once', () => expect([...FAME].sort()).toEqual(countries.map((x) => x.id).sort()));
  it('has a list for every question it asks, and enough of them on every theme', () => {
    const texts = new Set(prompts.map((p) => p.text));
    expect(texts.size).toBe(prompts.length);
    for (const t of THEMES) {
      expect(asked[t].filter((x) => !texts.has(x)), t).toEqual([]);
      expect(new Set(asked[t]).size, t).toBe(asked[t].length);
      expect(asked[t].length, t).toBeGreaterThanOrEqual(45);
    }
  });
  it('asks about geography, and nothing that only a few people can answer', () => {
    const all = Object.values(asked).flat().join('\n');
    expect(all).not.toMatch(/god|pirate|creature|cheese|battle|ruler|conquer|shipwreck|legend|8,000|glacier|canton|Nigeria|Kosovo/i);
    expect(all).toContain('Name a piece of traditional clothing that a country is famous for');
  });
  it('keeps the questions of a trip that was begun', () => {
    const day = '2026-12-24', now = dailyPrompts(day), texts = now.map((p) => p.text);
    expect(tripPrompts(day, texts)).toEqual(now);
    expect(tripPrompts('2026-12-20', texts)).toEqual(now); // whatever the day has now
    expect(tripPrompts(day, ['gone', ...texts.slice(1)])).toEqual(now);
    // What the game of before asked on that day, for trips from then.
    expect(tripPrompts(day).map((p) => p.text)).toEqual(OLD);
  });
  it('still finds the questions that are asked in other words now', () => {
    const texts = ['Name an island of Indonesia', ...dailyPrompts('2026-12-24').map((p) => p.text).slice(1)];
    expect(tripPrompts('2026-12-24', texts)[0].text).toBe('Name an Indonesian island');
    for (const t of ['Name one of the seven emirates of the UAE', 'Name a country with a coast on the Black Sea', 'Name a country with a coast on the Baltic Sea', 'Name a country with just four letters', 'Name a country bigger than India']) expect(prompts.some((p) => p.text === t), t).toBe(true);
  });
  it('asks on the last days of 2026 what the game asked before', () => {
    expect(dailyPrompts('2026-12-25').map((p) => p.text)).toEqual(['Name a capital city with five letters or fewer', 'Name a famous statue', 'Name a lake in Europe', 'Name a city in Colombia', 'Name a country with just four letters', 'Name a piece of traditional clothing that a country is famous for', 'Name a country that shares a border with Iraq']);
    expect(dailyPrompts('2026-12-26').map((p) => p.text)).toContain('Name a landmark in Rome or the Vatican');
  });
  it('never asks two things that are nearly the same on one day', () => {
    const day = (i: number) => new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10);
    for (const same of [/starts with/, /ends in/, /flag/, /border/, /island/, /Sea\b/, /landlocked/, /river/, /Ital|Rome|Venice/, /France|French|Paris/, /Spain|Spanish|Barcelona/, /German|Berlin/, /Greece|Greek/, /Japan/, /China/, /United States|US state/, /km²/]) {
      for (let i = 0; i < 120; i++) expect(dailyPrompts(day(i)).filter((p) => same.test(p.text)).length, `${day(i)} ${same}`).toBeLessThan(2);
    }
  });
  it('gives enough to choose from, the best known first', () => {
    const of = new Map(prompts.map((p) => [p.text, p]));
    const few = Object.values(asked).flat().filter((t) => of.get(t)!.answers.length < 7 && !/shares a border/.test(t));
    expect(few).toEqual([]);
    const first = (t: string, n = 8) => of.get(t)!.answers.slice(0, n).map((a) => a.name);
    expect(first('Name a famous airport')).toContain('Heathrow');
    expect(first('Name a country with a star on its flag')).toContain('United States');
    expect(first('Name a country or territory that starts with G')).toEqual(expect.arrayContaining(['Germany', 'Greece', 'Greenland']));
    expect(first('Name a food or drink named after a place')).toContain('Champagne');
  });
  it('has the new lists right where it is easy to be wrong', () => {
    const has = (t: string, yes: string, no: string) => {
      const p = prompts.find((x) => x.text === t)!, ids = new Set(p.answers.map((a) => a.id));
      expect(yes.split(' ').filter((id) => !ids.has(id)), t).toEqual([]);
      expect(no.split(' ').filter((id) => ids.has(id)), t).toEqual([]);
    };
    has('Name a country with more than 100 million people', 'IND VNM COD EGY', 'DEU TUR IRN');
    has('Name a country with fewer than 1 million people', 'FJI BTN LUX VAT', 'EST MUS QAT');
    has('Name a country that has land south of the Equator', 'IDN KEN COL SOM', 'VEN ETH PHL NGA');
    has('Name a country on the Tropic of Cancer', 'MEX EGY IND', 'TUN IRN JPN');
    has('Name a country in Africa that is bigger than Germany', 'TZA NAM ZMB', 'GHA UGA TUN');
    has('Name a country in Europe that is smaller than Belgium', 'SVN ALB MKD', 'BEL NLD CHE');
    has('Name a country without the letter A in its name', 'PER GRC', 'ESP ITA');
    has('Name a country with the same letter twice in a row in its name', 'GRC MAR PHL', 'ESP');
    has('Name a country that shares a border with just one other country', 'PRT DNK CAN QAT', 'ESP JPN');
    has('Name a country you reach from Germany by crossing just one other', 'ESP ITA SVK', 'FRA POL DEU PRT');
    has('Name a country in the Arab League', 'TUN PSE COM', 'IRN TUR');
    has('Name a capital city farther north than Paris', 'GBR KAZ', 'AUT FRA MNG');
    has('Name a capital that isn’t the biggest city of its country', 'AUS BRA TUR USA', 'FRA EGY JPN');
    has('Name a country with a cross on its flag', 'GBR GEO TON', 'FRA');
    has('Name a country without any red on its flag', 'ARG SWE NGA', 'CHN ESP ZAF');
    has('Name a country whose flag has three vertical stripes', 'ITA NGA MEX', 'NLD ESP');
  });
  it('keeps every name rule in the new lists', () => {
    for (const [, text, answers, flag] of batch2) {
      expect(answers, text).not.toMatch(/Tel Aviv|Ben Gurion|Eilat|Ashdod|Ashkelon|Netanya|Ariel\b/i);
      for (const own of answers.matchAll(/@([^;|\n]*)/g)) expect(byId.has(own[1].trim()), `${text}: ${own[0]}`).toBe(true);
      expect(flag === undefined || byId.has(flag), text).toBe(true);
    }
    // Under an answer stands at least where it is.
    const p = prompts.find((x) => x.text === 'Name a famous airport')!;
    expect(about(p, p.answers[0])).toBe('United Kingdom.');
  });
  it('knows a territory from a country', () => {
    const of = (t: string) => prompts.find((p) => p.text === t)!.answers;
    const theirs = of('Name a territory that belongs to another country').map((a) => a.name);
    expect(theirs).toEqual(expect.arrayContaining(['Bermuda', 'Aruba', 'Puerto Rico', 'Åland', 'Svalbard', 'Ascension Island', 'Zanzibar']));
    for (const apart of ['Abkhazia', 'South Ossetia', 'Northern Cyprus', 'Somaliland', 'Transnistria', 'Western Sahara', 'Palestine', 'Kosovo', 'Taiwan']) expect(theirs).not.toContain(apart);
    const both = of('Name a country or territory that starts with A');
    expect(both.find((a) => a.name === 'Aruba')).toMatchObject({ flag: 'ABW', note: 'Part of the Kingdom of the Netherlands' });
    expect(both.map((a) => a.name)).toEqual(expect.arrayContaining(['Austria', 'Abkhazia', 'Anguilla', 'Algeria']));
    expect(of('Name a country that starts with A').map((a) => a.name)).not.toContain('Aruba');
    expect(landNamed('Bermuda')?.what).toBe('British territory');
    expect(landNamed('puerto rico')?.id).toBe('PRI');
    expect(landNamed('Abkhazia')?.name).toBe('Abkhazia');
    for (const t of ['Tunisia', 'Palestine', 'Taiwan', 'Bermda', 'Georgia', 'xyz', '']) expect(landNamed(t), t).toBeUndefined();
  });
  it('goes a whole month without repeating a question, also after the change at the end of 2026', () => {
    const day = (i: number) => new Date(Date.UTC(2026, 11, 24 + i)).toISOString().slice(0, 10);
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
      expect(p.answers.filter((a) => a.flag && !byId.has(a.flag) && !lands.some((l) => l.id === a.flag)), p.text).toEqual([]);
      // Of thousands of cities only some, or it takes a minute.
      const some = p.answers.filter((_, i) => i < 400 || i % 20 === 0);
      expect(some.filter((a) => read(p.answers, a.name)?.id !== a.id).map((a) => a.name), p.text).toEqual([]);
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
    for (const p of prompts) for (const a of p.topic === 'cities' ? p.answers.slice(0, 40) : p.answers) expect(forgive(p.answers.filter((b) => b !== a), a.name), `${p.text}: ${a.name}`).toBeUndefined();
  });
  it('gives everyone the same seven questions on a day, one from each theme', () => {
    const a = dailyPrompts('2026-12-22');
    expect(dailyPrompts('2026-12-22')).toEqual(a);
    expect(THEMES.map((t) => a.filter((p) => asked[t].includes(p.text)).length)).toEqual(THEMES.map(() => 1));
    const next = dailyPrompts('2026-12-23').map((p) => p.text);
    for (const p of a) expect(next).not.toContain(p.text);
  });
  it('scores 0 for wrong, 100 for obvious, 1000 for obscure', () => {
    for (const p of prompts) {
      const step = Math.ceil(p.answers.length / 200), all = p.answers.filter((_, i, l) => i % step === 0 || i === l.length - 1).map((a) => reward(p, a.id));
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
    const g = new Game(JSON.parse(JSON.stringify(Game.fresh('type', 'World', ['FRA', 'TUN']).save())));
    expect(g.total).toBe(2);
    expect(g.has(c('JPN'))).toBe(false);
    g.add('FRA'); g.add('TUN');
    expect(g.complete).toBe(true);
  });
});
