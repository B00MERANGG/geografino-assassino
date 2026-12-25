import { beforeAll, describe, expect, it } from 'vitest';
import { enough, MOST } from '../src/crowd';
import { FEWEST, asks, prepareAsks, promptOf } from '../src/party';
import { FAR, reward } from '../src/questions';
import { asked } from '../src/selection';

describe('the questions of an expedition with friends', () => {
  beforeAll(() => prepareAsks([...asks]));
  it('are never the questions of the day', () => {
    const daily = new Set(Object.values(asked).flat());
    expect(asks.filter((q) => daily.has(q.text)).map((q) => q.text)).toEqual([]);
    expect(new Set(asks.map((q) => q.text)).size).toBe(asks.length);
    expect(asks.length).toBeGreaterThan(170);
  });
  it('all have enough answers, from close by to as far as it gets', () => {
    for (const q of asks) {
      const p = promptOf(q)!, km = p.answers.map((a) => reward(p, a.id));
      expect(p.answers.length, q.text).toBeGreaterThanOrEqual(FEWEST);
      expect(new Set(p.answers.map((a) => a.id)).size, q.text).toBe(p.answers.length);
      expect(km[km.length - 1], q.text).toBe(FAR);
      expect(km.every((x, i) => !i || x >= km[i - 1]), q.text).toBe(true);
    }
  });
  it('are enough of every kind for ten people', () => {
    const big = asks.filter((q) => promptOf(q)!.answers.length >= enough(MOST));
    for (const g of ['countries', 'cities', 'sights', 'nature', 'lore']) expect(big.filter((q) => q.group === g).length, g).toBeGreaterThan(4);
    expect(big.length).toBeGreaterThan(90);
  });
  it('take what fits and nothing else', () => {
    const names = (text: string) => promptOf(asks.find((q) => q.text === text)!)!.answers.map((a) => a.name);
    expect(names('Name a city in South America')).toEqual(expect.arrayContaining(['Lima', 'Cartagena', 'Valencia'])); // Spain has the last two as well
    expect(names('Name a tower or skyscraper in Asia')).not.toContain('Ostankino Tower');
    expect(names('Name an ancient city or ruin in Europe')).not.toContain('Troy');
    expect(names('Name a lake in Asia')).toContain('Lake Baikal');
    expect(names('Name a capital city that starts with a letter from A to F')).toEqual(expect.arrayContaining(['Berlin', 'Cairo']));
    expect(names('Name a capital city that starts with a letter from A to F').every((n) => /^[a-f]/i.test(n))).toBe(true);
    expect(names('Name a castle, palace or fort in the United Kingdom')).toContain('Windsor Castle');
    expect(names('Name a country in Oceania')).toContain('Fiji');
    expect(names('Name a city that starts with C').filter((n) => !n.normalize('NFD').toUpperCase().startsWith('C'))).toEqual([]);
  });
});
