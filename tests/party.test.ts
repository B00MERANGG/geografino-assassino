import { beforeAll, describe, expect, it } from 'vitest';
import { FEWEST, asks, dealAsks, prepareAsks, promptOf } from '../src/party';
import { FAR, prompts, reward } from '../src/questions';
import { seeded } from '../src/random';

describe('the questions of an expedition against a friend', () => {
  beforeAll(() => prepareAsks([...asks]));
  it('are never the questions of the day', () => {
    const daily = new Set(prompts.map((p) => p.text));
    expect(asks.filter((q) => daily.has(q.text)).map((q) => q.text)).toEqual([]);
    expect(new Set(asks.map((q) => q.text)).size).toBe(asks.length);
    expect(asks.length).toBeGreaterThan(300);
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
  it('are mixed, and the same for both players', () => {
    for (let i = 0; i < 200; i++) {
      const list = dealAsks(seeded(`m${i}`));
      expect(list.length).toBe(7);
      expect(new Set(list.map((q) => q.from.kind)).size).toBe(7);
      expect(list.map((q) => q.group).sort()).toEqual(['capitals', 'countries', 'countries', 'lore', 'nature', 'sights', 'sights']);
      expect(dealAsks(seeded(`m${i}`)).map((q) => q.text)).toEqual(list.map((q) => q.text));
    }
  });
  it('take what fits and nothing else', () => {
    const names = (text: string) => promptOf(asks.find((q) => q.text === text)!)!.answers.map((a) => a.name);
    expect(names('Name a country in Africa that starts with M')).toEqual(expect.arrayContaining(['Morocco', 'Mali']));
    expect(names('Name a country in Africa that starts with M')).not.toContain('Mexico');
    expect(names('Name a castle, palace or fort in Germany')).toContain('Neuschwanstein');
    expect(names('Name a cheese that starts with C').every((n) => /^C/.test(n))).toBe(true);
  });
});
