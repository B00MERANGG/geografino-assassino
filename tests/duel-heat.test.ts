import { describe, expect, it } from 'vitest';
import { GRACE, READY, Referee, madeOf, points, questionsOf, type Rules } from '../src/duel';
import { FAIR, heatDuel, rules } from '../src/duels/heat';
import { seeded } from '../src/random';
import { countries } from '../src/world';

const book = (id: string) => (id === 'heat' ? rules as Rules<any> : undefined);
const pass = (r: Referee, ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
const say = (r: Referee, id: string, answer: string, ms: number) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms });

describe('hot and cold with friends', () => {
  it('hides the same three different countries for both', () => {
    for (const o of heatDuel.options({ region: 'World' })) for (let s = 0; s < 200; s++) {
      const list = rules.deal(o.id, seeded(`s${s}`));
      expect(new Set(list.map((c) => c.id)).size).toBe(3);
      expect(list.every((c) => !c.tiny)).toBe(true);
      expect(madeOf(rules, rules.deal(o.id, seeded(`s${s}`)))).toBe(madeOf(rules, list));
    }
    expect(FAIR.length).toBeGreaterThan(countries.length / 2);
  });
  it('only takes the hidden country', () => {
    const [q] = rules.deal('world', seeded('x'));
    expect(rules.prizes(q)).toEqual([rules.judge(q, q.id)]);
    expect(countries.filter((c) => rules.judge(q, c.id) !== undefined)).toEqual([q]);
    expect(rules.judge(q, '')).toBeUndefined();
  });
  it('plays a whole match, however many wrong guesses it takes', () => {
    const r = new Referee(book, { id: 'a', name: 'Ann' }, { game: 'heat', option: 'world' }, () => 'seed');
    r.hear({ t: 'hello', id: 'b', name: 'Bo' });
    r.start();
    pass(r, READY);
    const list = questionsOf(rules, r.match);
    for (const c of countries.filter((c) => c !== list[0])) say(r, 'b', c.id, 1);
    expect([r.match.phase, points(r.match)]).toEqual(['play', [0, 0]]);
    say(r, 'b', list[0].id, 9000);
    say(r, 'a', list[0].id, 8900); // a little faster, a little later
    pass(r, GRACE + 50);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [1, 0]]);
    pass(r, 5000);
    expect([r.match.phase, r.match.at]).toEqual(['play', 1]);
    say(r, 'b', list[1].id, 100);
    pass(r, GRACE + 5050);
    pass(r, 120_000 + GRACE + 50); // nobody finds the last one
    expect(r.match.phase).toBe('shown');
    pass(r, 5050);
    expect([r.match.phase, points(r.match)]).toEqual(['over', [1, 1]]);
  });
});
