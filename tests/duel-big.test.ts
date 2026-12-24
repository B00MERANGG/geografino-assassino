import { describe, expect, it } from 'vitest';
import { GRACE, READY, Referee, points, questionsOf, type Rules } from '../src/duel';
import { Names, findDuel, findRules, typeDuel, typeRules } from '../src/duels/big';
import { CONTINENTS, countries } from '../src/world';

const REGIONS = ['World', ...CONTINENTS];
const size = (r: string) => countries.filter((c) => r === 'World' || c.continent === r).length;
const book = (id: string) => ({ type: typeRules, find: findRules } as Record<string, Rules<any>>)[id];
const pass = (r: Referee, ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
const guess = (r: Referee, id: string, answer: string, ms = 1) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms });
const give = (r: Referee, id: string) => r.hear({ t: 'on', id, no: r.match.no, at: r.match.at, phase: r.match.phase });
function started(game: string, option: string) {
  const r = new Referee(book, { id: 'a', name: 'Ann' }, { game, option }, () => 'seed');
  r.hear({ t: 'hello', id: 'b', name: 'Bo' });
    r.start();
  pass(r, READY);
  return r;
}

describe('name them all, with friends', () => {
  it('has every country of the region as a prize', () => {
    for (const option of REGIONS) {
      const list = questionsOf(typeRules, { option, seed: 'x' });
      expect(list).toHaveLength(1);
      expect(new Set(typeRules.prizes(list[0])).size).toBe(size(option));
      expect(list).toEqual(questionsOf(typeRules, { option, seed: 'x' }));
    }
  });
  it('knows what belongs to the region', () => {
    const [q] = questionsOf(typeRules, { option: 'Africa', seed: '' });
    expect([typeRules.judge(q, 'TCD'), typeRules.judge(q, 'FRA'), typeRules.judge(q, 'Chad')]).toEqual(['TCD', undefined, undefined]);
  });
  it('gives each country to the first, and lets one go on when the other gives up', () => {
    const r = started('type', 'South America'), ids: string[] = questionsOf(typeRules, r.match)[0].ids;
    guess(r, 'a', ids[0], 500); guess(r, 'b', ids[0], 400); // Bo was faster, though the message came later
    guess(r, 'b', ids[1]);
    pass(r, GRACE);
    guess(r, 'a', ids[1]); // taken: not a mistake
    expect([points(r.match), r.match.wrong]).toEqual([[0, 2], [0, 0]]);
    give(r, 'b');
    guess(r, 'b', ids[2]);
    pass(r, 60 * 60000);
    expect([r.match.phase, points(r.match)]).toEqual(['play', [0, 2]]);
    for (const id of ids.slice(2)) guess(r, 'a', id);
    pass(r, GRACE + 50);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [ids.length - 2, 2]]);
    pass(r, typeRules.shown!);
    expect(r.match.phase).toBe('over');
  });
  it('ends when both give up', () => {
    const r = started('type', 'World');
    give(r, 'a'); give(r, 'b');
    expect(r.match.phase).toBe('shown');
  });
});

describe('taking names while they are typed', () => {
  const id = (name: string) => countries.find((c) => c.name === name)!.id;
  it('waits only for a longer name that is still open', () => {
    const gone = new Set<string>(), names = new Names((c) => !gone.has(c));
    expect(names.match('niger')).toEqual({ type: 'hit', id: id('Niger'), wait: true });
    gone.add(id('Nigeria'));
    expect(names.match('niger')).toMatchObject({ wait: false });
    gone.add(id('Niger'));
    expect(names.match('niger')).toMatchObject({ wait: true });
    gone.add(id('Chad'));
    expect(names.match('chad')).toMatchObject({ id: id('Chad'), wait: false });
  });
  it('drops the end of a longer spelling, but not the start of the next country', () => {
    const names = new Names(() => true);
    names.took('Egypt');
    expect(names.match('eritrea')).toMatchObject({ id: id('Eritrea') });
    expect(names.match('etunisia')).toMatchObject({ id: id('Tunisia') });
    expect([names.rest('e'), names.rest('Ethiopia'), names.rest('Eritr')]).toEqual(['', 'Ethiopia', 'Eritr']);
    names.took('Russia');
    expect(names.match('n federation chad')).toMatchObject({ id: id('Chad') });
  });
});

describe('find them, with friends', () => {
  it('asks ten different countries of the region, the same from the same seed', () => {
    for (const option of REGIONS) {
      const list = questionsOf(findRules, { option, seed: 'x' });
      expect(new Set(list.map((q) => q.id)).size).toBe(10);
      expect(list.every((q) => option === 'World' || countries.find((c) => c.id === q.id)!.continent === option)).toBe(true);
      expect(list).toEqual(questionsOf(findRules, { option, seed: 'x' }));
      expect(list).not.toEqual(questionsOf(findRules, { option, seed: 'y' }));
      expect([findRules.judge(list[0], list[0].id), findRules.judge(list[0], list[1].id)]).toEqual([list[0].id, undefined]);
    }
  });
  it('plays a whole match', () => {
    const r = started('find', 'World'), list: { id: string }[] = questionsOf(findRules, r.match);
    // Three wrong clicks and Ann is out; Bo still finds it.
    for (const q of list.slice(1, 4)) guess(r, 'a', q.id);
    guess(r, 'a', list[0].id);
    guess(r, 'b', list[0].id);
    pass(r, GRACE + 50);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [0, 1]]);
    pass(r, findRules.shown!);
    for (let i = 1; i < 10; i++) {
      expect([r.match.phase, r.match.at]).toEqual(['play', i]);
      if (i < 9) guess(r, 'a', list[i].id); // nobody finds the last one
      pass(r, i < 9 ? GRACE + 50 : 20000 + GRACE + 100);
      expect(r.match.phase).toBe('shown');
      pass(r, findRules.shown!);
    }
    expect([r.match.phase, points(r.match)]).toEqual(['over', [8, 1]]);
  });
});

it('opens a room for the chosen region', () => {
  for (const d of [typeDuel, findDuel]) {
    expect(d.options({ region: 'World' })).toEqual([{ id: 'World', name: 'Open a room', text: 'The whole world' }]);
    expect(d.options({ region: 'Asia' })[0]).toMatchObject({ id: 'Asia', text: 'Asia' });
  }
});
