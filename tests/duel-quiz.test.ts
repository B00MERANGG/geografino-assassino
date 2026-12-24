import { describe, expect, it } from 'vitest';
import '../src/side'; // first, as in the page: the files of the matches need it
import { GRACE, READY, Referee, madeOf, points } from '../src/duel';
import { TRIES } from '../src/game';
import { capitalsDuel, flagsDuel, outlineDuel } from '../src/duels/quiz';
import { lands } from '../src/lands';
import { seeded } from '../src/random';
import { NO_CAPITAL } from '../src/rounds';
import { CONTINENTS, byId } from '../src/world';

const ALL = { capitals: capitalsDuel, flags: flagsDuel, outline: outlineDuel };
const kinds = Object.keys(ALL) as (keyof typeof ALL)[];
const regions = ['World', ...CONTINENTS];
const land = new Set(lands.map((l) => l.id));

describe.each(kinds)('%s with friends', (kind) => {
  const { rules } = ALL[kind];
  it('asks both the same', () => {
    for (const r of regions) expect(madeOf(rules, rules.deal(r, seeded('x')))).toBe(madeOf(rules, rules.deal(r, seeded('x'))));
    expect(madeOf(rules, rules.deal('World', seeded('x')))).not.toBe(madeOf(rules, rules.deal('World', seeded('y'))));
  });
  it.each(regions)('has enough questions for %s, none twice', (region) => {
    for (let i = 0; i < 40; i++) {
      const list = rules.deal(region, seeded(`${i}`));
      // Oceania is mostly specks: only four of its countries have a shape to recognise.
      expect(list.length).toBe(kind === 'outline' && region === 'Oceania' ? 4 : 10);
      expect(new Set(list.map((q) => q.id)).size).toBe(list.length);
      if (region !== 'World') for (const q of list) expect(q.continent).toBe(region);
      expect(list.filter((q) => land.has(q.id)).length).toBe(kind === 'flags' ? 3 : 0);
      if (kind === 'capitals') for (const q of list) expect(NO_CAPITAL.has(q.id)).toBe(false);
      if (kind === 'outline') for (const q of list) expect(byId.get(q.id)!.tiny).toBe(false);
    }
  });
  it('knows right from wrong', () => {
    const [a, b] = rules.deal('World', seeded('x'));
    expect(rules.judge(a, a.id)).toBe('point');
    expect(rules.prizes(a)).toEqual(['point']);
    for (const no of [b.id, '', `${a.id},${b.id}`]) expect(rules.judge(a, no)).toBeUndefined();
  });
  it('plays a whole match', () => {
    const r = new Referee(() => rules, { id: 'a', name: 'Ann' }, { game: kind, option: 'World' }, () => 'test');
    const pass = (ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
    const guess = (id: string, answer: string, ms: number) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms });
    r.hear({ t: 'hello', id: 'b', name: 'Bo' });
    r.start();
    pass(READY);
    const list = rules.deal('World', seeded('test'));
    list.forEach((q, i) => {
      expect([r.match.phase, r.match.at]).toEqual(['play', i]);
      if (i === 0) { // three wrong guesses and Bo is out, so his right answer is too late
        for (let n = 0; n < TRIES; n++) guess('b', `no${n}`, 100 * n);
        guess('b', q.id, 900);
        pass(500);
        expect([r.match.phase, r.match.won[0]]).toEqual(['play', {}]);
        guess('a', q.id, 2000);
      } else if (i === 1) { guess('a', q.id, 1000); guess('b', q.id, 900); } // both, but Bo was faster
      else if (i > 2) guess('b', q.id, 1000); // nobody knows the third
      pass(i === 2 ? rules.time(q, 'World') + 2 * GRACE : 500);
      expect(r.match.phase).toBe('shown');
      pass(rules.shown!);
    });
    expect(r.match.phase).toBe('over');
    expect(points(r.match)).toEqual([1, list.length - 2]);
    expect(r.match.won[2]).toEqual({});
  });
});
