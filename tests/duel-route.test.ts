import { describe, expect, it } from 'vitest';
import { GRACE, READY, Referee, madeOf, points, questionsOf, type Rules } from '../src/duel';
import { most, routeDuel, rules, type Trip } from '../src/duels/route';
import { seeded } from '../src/random';
import { fit } from '../src/rounds';
import { countries } from '../src/world';

const book = (id: string) => (id === 'route' ? rules as Rules<any> : undefined);
const pass = (r: Referee, ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
const say = (r: Referee, id: string, answer: string, ms: number) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms });
const between = (q: Trip) => q.way.slice(1, -1);
const useless = (q: Trip) => countries.filter((c) => c !== q.from && c !== q.to && fit(q.from.id, q.to.id, c.id) === 'off').map((c) => c.id);

describe('over the border with friends', () => {
  it('gives both the same three trips, with new ends every time', () => {
    for (const o of routeDuel.options({ region: 'World' })) for (let s = 0; s < 200; s++) {
      const list = rules.deal(o.id, seeded(`s${s}`));
      expect(new Set(list.flatMap((q) => [q.from.id, q.to.id])).size).toBe(6);
      for (const q of list) { expect(between(q).length).toBeGreaterThanOrEqual(2); expect(between(q).length).toBeLessThanOrEqual(5); }
      expect(madeOf(rules, rules.deal(o.id, seeded(`s${s}`)))).toBe(madeOf(rules, list));
    }
  });
  it('takes any complete way in any order, within the guesses there are', () => {
    for (const q of rules.deal('trips', seeded('x'))) {
      const way = between(q), off = useless(q), spare = most(q) - way.length;
      expect(rules.prizes(q)).toEqual([rules.judge(q, way.join('-'))]);
      expect(rules.judge(q, [...way].reverse().join('-'))).toBe('trip');
      expect(rules.judge(q, [...off.slice(0, spare), ...way].join('-'))).toBe('trip');
      expect(rules.judge(q, [...off.slice(0, spare + 1), ...way].join('-'))).toBeUndefined();
      expect(rules.judge(q, way.slice(1).join('-'))).toBeUndefined();
      expect(rules.judge(q, q.way.slice(0, 2).join('-'))).toBeUndefined();
      for (const nonsense of ['', '-', 'XXX', 'constructor']) expect(rules.judge(q, nonsense)).toBeUndefined();
    }
  });
  it('plays a whole match', () => {
    const r = new Referee(book, { id: 'a', name: 'Ann' }, { game: 'route', option: 'trips' }, () => 'seed');
    r.hear({ t: 'hello', id: 'b', name: 'Bo' });
    r.start();
    pass(r, READY);
    const list = questionsOf(rules, r.match);
    say(r, 'b', between(list[0]).join('-'), 9000);
    pass(r, GRACE + 50);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [0, 1]]);
    pass(r, 6000);
    // Ann runs out of guesses, and Bo can still arrive.
    r.hear({ t: 'on', id: 'a', no: r.match.no, at: 1, phase: 'play' });
    say(r, 'a', between(list[1]).join('-'), 10);
    pass(r, 1000);
    expect([r.match.phase, points(r.match)]).toEqual(['play', [0, 1]]);
    say(r, 'b', between(list[1]).join('-'), 20_000);
    pass(r, GRACE + 6050);
    for (const id of ['a', 'b']) r.hear({ t: 'on', id, no: r.match.no, at: 2, phase: 'play' });
    expect(r.match.phase).toBe('shown');
    pass(r, 6050);
    expect([r.match.phase, points(r.match)]).toEqual(['over', [0, 2]]);
  });
});
