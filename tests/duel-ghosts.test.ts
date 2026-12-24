import { describe, expect, it } from 'vitest';
import { GHOSTS } from '../src/ghosts';
import { GRACE, READY, Referee, madeOf, points } from '../src/duel';
import { ghostsDuel, rules } from '../src/duels/ghosts';
import { seeded } from '../src/random';
import { countries } from '../src/world';

const deal = (seed: string) => rules.deal(ghostsDuel.options({ region: 'World' })[0].id, seeded(seed));

describe('ghost countries with friends', () => {
  it('gives both the same six ghosts and years', () => {
    for (let i = 0; i < 40; i++) {
      const list = deal(`s${i}`);
      expect(new Set(list.map((q) => q.name)).size).toBe(6);
      expect(madeOf(rules, list)).toBe(madeOf(rules, deal(`s${i}`)));
      for (const q of list) {
        expect(q.options).toHaveLength(4);
        expect(q.options.filter((y) => y >= q.from && y <= q.to), q.name).toEqual([q.right]);
      }
    }
    expect(madeOf(rules, deal('a'))).not.toBe(madeOf(rules, deal('b')));
  });
  it('knows right places and years from wrong ones', () => {
    const list = Array.from({ length: 100 }, (_, i) => deal(`j${i}`)).flat();
    expect(new Set(list.map((q) => q.name)).size).toBe(GHOSTS.length);
    for (const q of list) {
      for (const c of countries) expect(rules.judge(q, `place:${c.id}`), `${q.name} ${c.id}`).toBe([...q.lands, ...q.also].includes(c.id) ? 'place' : undefined);
      for (const y of q.options) expect(rules.judge(q, `year:${y}`)).toBe(y === q.right ? 'year' : undefined);
      for (const a of ['', 'place:', 'year:', q.lands[0], String(q.right), `place:${q.right}`, `year:${q.right}.0`]) expect(rules.judge(q, a), a).toBeUndefined();
      expect(rules.prizes(q)).toEqual(['place', 'year']);
    }
  });
  it('plays a whole match', () => {
    const r = new Referee((id) => (id === 'ghosts' ? rules : undefined), { id: 'a', name: 'Ann' }, { game: 'ghosts', option: 'ghosts' }, () => 'test');
    const pass = (ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
    const guess = (id: string, answer: string) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms: 100 });
    const go = () => { for (const id of ['a', 'b']) r.hear({ t: 'on', id, no: r.match.no, at: r.match.at, phase: 'shown' }); };
    const list = deal('test'), wrong = (i: number) => list[i].options.filter((y) => y !== list[i].right).map((y) => `year:${y}`);
    r.hear({ t: 'hello', id: 'b', name: 'Bo' });
    r.start();
    pass(READY);
    guess('b', `year:${list[0].right}`); // the year may come first
    pass(GRACE);
    expect([r.match.phase, points(r.match)]).toEqual(['play', [0, 1]]);
    guess('a', `place:${list[0].lands[0]}`);
    pass(GRACE);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [1, 1]]);
    go();
    for (const y of wrong(1)) guess('a', y);
    guess('a', `place:${list[1].lands[0]}`); // out after three wrong ones
    pass(GRACE);
    expect([r.match.phase, points(r.match)]).toEqual(['play', [1, 1]]);
    for (const y of wrong(1)) guess('b', y);
    expect(r.match.phase).toBe('shown');
    go();
    for (let i = 2; i < 6; i++) {
      guess('b', `place:${list[i].lands[0]}`);
      guess('b', `year:${list[i].right}`);
      pass(GRACE);
      expect(r.match.phase).toBe('shown');
      go();
    }
    expect([r.match.phase, points(r.match)]).toEqual(['over', [1, 9]]);
  });
});
