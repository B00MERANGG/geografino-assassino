import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawOf, practiceOf } from '../src/daily';
import { firstLands, lands, usualLands } from '../src/lands';
import { normalize } from '../src/normalize';
import { seeded, shuffle } from '../src/random';
import { FLAG_SETS, LANDS, allFlags, dealFlags, flagNames, isFlagOf, isFlagSet, placeById, readFlag, twinsOf, type FlagSet } from '../src/side';
import { rulesOf } from '../src/duels/quiz';
import { CONTINENTS, countries } from '../src/world';

const sources: Record<string, [file: string, licence: string, decimals?: number]> = JSON.parse(readFileSync('scripts/flags-sources.json', 'utf8'));
const all = [...countries, ...lands], sets = Object.keys(FLAG_SETS) as FlagSet[];
const quiet = { flash() {}, toast() {} };

describe('the flag files', () => {
  const files = readdirSync('public/flags').map((f) => f.replace(/\.svg$/, ''));
  it('are there for every place, and none is left over', () => {
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    expect(files.toSorted()).toEqual(all.map((c) => c.id).toSorted());
  });
  it('are only drawings: no programs, pictures or addresses', () => {
    for (const f of files) {
      const svg = readFileSync(`public/flags/${f}.svg`, 'utf8');
      expect(/<\s*(script|foreignObject|image|iframe|animate|set)\b|\son\w+\s*=|javascript:|@import|<!ENTITY/i.exec(svg)?.[0], f).toBeUndefined();
      expect(/href\s*=\s*["'](?!#)[^"']*|url\(\s*["']?(?!["']?#)[^)]*/i.exec(svg)?.[0], f).toBeUndefined();
    }
  });
  it('have a free source each, and are small', () => {
    const later = lands.filter((l) => !firstLands.includes(l)).map((l) => l.id);
    expect(Object.keys(sources).toSorted()).toEqual(later.toSorted());
    for (const [id, [file, licence]] of Object.entries(sources)) {
      expect(statSync(`public/flags/${id}.svg`).size, id).toBeLessThanOrEqual(150 * 1024);
      expect(readFileSync(`public/flags/${id}.svg`, 'utf8'), id).not.toMatch(/<text/); // the letters would differ from one device to the next
      if (file !== 'drawn') { expect(file, id).toMatch(/\.svg$/i); expect(licence, id).toMatch(/^(Public domain|CC0|Copyrighted free use)/); }
    }
  });
});

describe('the places', () => {
  it('have a name, a description and spellings that can be typed', () => {
    for (const l of lands) {
      expect(l.name, l.id).toBe(l.name.trim());
      expect(l.keys[0], l.id).toBe(normalize(l.name));
      expect(l.keys.every((k) => k.length > 1), l.id).toBe(true);
      expect(l.what.length, l.id).toBeGreaterThan(5);
      expect(l.what, l.id).not.toMatch(/—|=/);
      expect(existsSync(`public/flags/${l.id}.svg`), l.id).toBe(true);
    }
  });
  it('are all shown under a name that the owner of the game wants', () => {
    for (const l of lands) expect(`${l.keys.join()} ${l.what}`, l.id).not.toMatch(/isra[eë]l|telaviv|اسرائيل/i);
    expect(readFileSync('scripts/flags-sources.json', 'utf8')).not.toMatch(/isra[eë]l/i);
  });
  it('call Crimea a part of Ukraine', () => expect(lands.find((l) => l.name === 'Crimea')!.what).toBe('Part of Ukraine'));
  it('are territories or states, and every one comes up somewhere', () => {
    for (const l of lands) expect(l.usual || l.region, l.id).toBe(true);
    for (const l of lands) if (l.group === 'territory') expect(l.usual, l.id).toBe(true); else expect(l.region, l.id).toBe(true);
    expect(FLAG_SETS['US states']).toHaveLength(50);
    expect(FLAG_SETS['Territories and islands'].length).toBeGreaterThan(90);
    expect(FLAG_SETS['States and regions'].length).toBeGreaterThan(75);
  });
});

describe('a round of flags', () => {
  it('keeps seven countries and three others in the usual rounds', () => {
    const states = new Set(lands.filter((l) => !l.usual).map((l) => l.id));
    for (const r of ['World', ...CONTINENTS]) for (let i = 0; i < 30; i++) {
      const { deal, random } = practiceOf(`${r}${i}`), list = dealFlags(r, deal, random);
      expect(new Set(list).size).toBe(10);
      expect(list.filter((c) => 'what' in c).length).toBe(LANDS);
      expect(list.some((c) => states.has(c.id))).toBe(false);
      if (r !== 'World') expect(list.every((c) => c.continent === r)).toBe(true);
    }
  });
  it.each(sets)('has ten different ones of %s, the same for the same seed', (set) => {
    const met = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const round = () => { const { deal, random } = practiceOf(`${i}`); return dealFlags(set, deal, random); };
      const list = round(), whats = list.map((c) => ('what' in c ? c.what : ''));
      expect(new Set(list).size).toBe(10);
      expect(list.every((c) => (FLAG_SETS[set] as unknown[]).includes(c))).toBe(true);
      expect(round()).toEqual(list);
      if (set === 'States and regions') expect(Math.max(...whats.map((w) => whats.filter((x) => x === w).length))).toBeLessThanOrEqual(2);
      for (const c of list) met.add(c.id);
    }
    expect(met.size).toBeGreaterThan(FLAG_SETS[set].length * 0.95);
  });
  it.each(sets)('of %s with friends is the same for everybody', (set) => {
    expect(rulesOf('flags').deal(set, seeded('friends'))).toEqual(rulesOf('flags').deal(set, seeded('friends')));
    expect(JSON.stringify(rulesOf('flags').deal(set, seeded('friends')))).not.toBe(JSON.stringify(rulesOf('flags').deal('World', seeded('friends'))));
  });
  it('deals a round from before the new flags as it was', () => {
    const was: Record<string, string> = {
      '2026-12-24': 'HKG JPN SYC FLK HTI KIR COL GB-SCT YEM RWA',
      '2026-12-25': 'GTM ERI GB-ZET MOZ PRI IND SUR SOM LBN CXR',
      '2026-12-26': 'UKR SXM BRA PRT VGB NER MMR NOR VAT ABW',
    };
    for (const [day, ids] of Object.entries(was)) {
      const { deal, random } = drawOf('flags', day);
      expect(dealFlags('World', deal, random, true).map((c) => c.id).join(' ')).toBe(ids);
    }
  });
  it('knows its own choices from others', () => {
    for (const s of sets) expect(isFlagSet(s)).toBe(true);
    for (const s of ['World', 'Africa', 'Moon', '', undefined, 'toString']) expect(isFlagSet(s)).toBe(false);
  });
});

describe('an answer', () => {
  it('is right with every spelling, whoever else has the name', () => {
    for (const [where, list] of [['World', [...countries, ...usualLands]] as const, ...sets.map((s) => [s, FLAG_SETS[s]] as const)])
      for (const c of list) for (const k of c.keys) expect(readFlag(k, quiet, c, flagNames(where)), `${where}: ${k}`).toBe(c);
  });
  it('names only one place in the usual rounds', () => {
    const owner = new Map<string, string>();
    for (const c of [...countries, ...usualLands]) for (const k of c.keys) { expect(owner.get(k) ?? c.id, k).toBe(c.id); owner.set(k, c.id); }
  });
  it('is no guess when it is no flag of this choice', () => {
    expect(readFlag('France', quiet, FLAG_SETS['US states'][0], flagNames('US states'))).toBeUndefined();
    expect(readFlag('Texas', quiet, FLAG_SETS['US states'][0], flagNames('US states'))!.id).toBe('US-TX');
    expect(readFlag('Georgia', quiet, undefined, allFlags)!.id).toBe('GEO');
    expect(readFlag('Georgia', quiet, undefined, flagNames('US states'))!.id).toBe('US-GA');
  });
  it('may be the twin of the flag, and nobody else', () => {
    expect(isFlagOf('IDN', 'MCO') && isFlagOf('MCO', 'IDN') && isFlagOf('FRA', 'FRA')).toBe(true);
    expect(isFlagOf('FRA', 'NLD')).toBe(false);
    for (const c of all) for (const t of twinsOf(c.id)) { expect(placeById.has(t), t).toBe(true); expect(twinsOf(t)).toContain(c.id); }
  });
  it('to a small slip is still taken in the states', () => {
    expect(readFlag('Massachusets', quiet, undefined, flagNames('US states'))!.id).toBe('US-MA');
    expect(shuffle(FLAG_SETS['US states'], seeded('a'))).toHaveLength(50);
  });
});
