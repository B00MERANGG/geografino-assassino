import { describe, expect, it } from 'vitest';
import '../src/side'; // first, as in the page: the files of the matches need it
import { READY, Referee, madeOf, points } from '../src/duel';
import { larger, ratio, rules } from '../src/duels/size';
import { seeded } from '../src/random';

describe('bigger or smaller with friends', () => {
  it('asks both the same ten pairs', () => {
    expect(madeOf(rules, rules.deal('pairs', seeded('x')))).toBe(madeOf(rules, rules.deal('pairs', seeded('x'))));
    expect(madeOf(rules, rules.deal('pairs', seeded('x')))).not.toBe(madeOf(rules, rules.deal('pairs', seeded('y'))));
  });
  it('gets closer in size, never too close, with no country twice', () => {
    const left = [];
    for (let i = 0; i < 200; i++) {
      const list = rules.deal('pairs', seeded(`${i}`)), sizes = list.map(ratio);
      expect(list.length).toBe(10);
      expect(new Set(list.flat()).size).toBe(20);
      expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(1.12);
      left.push(list.filter((q) => larger(q) === q[0]).length);
    }
    const mean = left.reduce((a, b) => a + b) / left.length;
    expect(mean).toBeGreaterThan(4.5); // the larger one is as often on either side
    expect(mean).toBeLessThan(5.5);
  });
  it('knows the larger one', () => {
    for (const q of rules.deal('pairs', seeded('x'))) {
      expect(rules.judge(q, larger(q).id)).toBe('point');
      expect(rules.judge(q, q.find((c) => c !== larger(q))!.id)).toBeUndefined();
      expect(rules.judge(q, 'nowhere')).toBeUndefined();
    }
  });
  it('plays a whole match with one try each', () => {
    const r = new Referee(() => rules, { id: 'a', name: 'Ann' }, { game: 'size', option: 'pairs' }, () => 'test');
    const pass = (ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
    const guess = (id: string, answer: string) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms: 1000 });
    r.hear({ t: 'hello', id: 'b', name: 'Bo' });
    r.start();
    pass(READY);
    rules.deal('pairs', seeded('test')).forEach((q, i) => {
      const yes = larger(q).id, no = q.find((c) => c.id !== yes)!.id;
      guess('a', no);
      if (i === 0) guess('b', no); // both wrong: nothing left to wait for
      else { guess('a', yes); expect(r.match.phase).toBe('play'); guess('b', yes); pass(500); }
      expect(r.match.phase).toBe('shown');
      pass(rules.shown!);
    });
    expect(r.match.phase).toBe('over');
    expect(points(r.match)).toEqual([0, 9]);
  });
});
