import { describe, expect, it } from 'vitest';
import { BLENDED, LEVELS, PARTS } from '../src/blend';
import { GRACE, READY, Referee, SHOWN, madeOf, newCode, points, questionsOf, readCode, type Match, type Rules } from '../src/duel';
import { rules } from '../src/duels/blend';

const A = { id: 'a', name: 'Ann' }, B = { id: 'b', name: ' Bo  ' };
function started() {
  const r = new Referee(book, { game: 'blend', option: 'normal', host: A }, () => 'test');
  r.hear({ t: 'hello', ...B });
  pass(r, READY);
  return r;
}
/** Whoever is closest to twenty. */
const near: Rules<number> = { deal: () => [20, 20], print: String, prizes: () => ['closest'], time: () => 5000, tries: 1, judge: () => undefined, measure: (q, a) => Math.abs(q - Number(a)) };
/** No limit, and three things to find. */
const free: Rules<string> = { deal: () => ['abc'], print: String, prizes: (q) => [...q], time: () => 0, tries: Infinity, judge: (q, a) => (q.includes(a) ? a : undefined) };
const book = (id: string) => ({ blend: rules, near, free } as Record<string, Rules<any>>)[id];
const flagsOf = (m: Match) => questionsOf(rules, m);
const madeFrom = (m: Match) => madeOf(rules, flagsOf(m));
const pass = (r: Referee, ms: number) => { for (let t = 0; t < ms; t += 50) r.tick(50); };
const guess = (r: Referee, id: string, answer: string, ms: number) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms });
const flag = (r: Referee) => flagsOf(r.match)[r.match.at];

describe('one against one', () => {
  it('starts when the second player comes, and turns a third away', () => {
    const r = new Referee(book, { game: 'blend', option: 'normal', host: A });
    expect(r.match.phase).toBe('lobby');
    r.hear({ t: 'hello', ...B });
    expect([r.match.phase, r.match.players[1].name]).toEqual(['ready', 'Bo']);
    expect(r.hear({ t: 'hello', id: 'c', name: 'Cy' })).toEqual({ changed: false, full: 'c' });
    pass(r, READY);
    expect(r.match.phase).toBe('play');
  });
  it('gives both players the same flags', () => {
    const r = started(), other = JSON.parse(JSON.stringify(r.match)) as Match;
    expect(madeFrom(other)).toBe(r.match.made);
  });
  it('gives the point to the first, once', () => {
    const r = started(), f = flag(r);
    guess(r, 'a', f.pattern[0], 5000);
    pass(r, GRACE);
    guess(r, 'b', f.pattern[0], 4000); // too late: it was given already
    pass(r, GRACE);
    expect(points(r.match)).toEqual([1, 0]);
  });
  it('lets the faster one win when the messages cross', () => {
    const r = started(), f = flag(r);
    guess(r, 'a', f.emblem[0], 5000);
    pass(r, 100);
    guess(r, 'b', f.emblem[0], 4900);
    pass(r, GRACE);
    expect(points(r.match)).toEqual([0, 1]);
  });
  it('stops somebody after three wrong guesses, and the other plays on', () => {
    const r = started(), f = flag(r), not = ['FRA', 'DEU', 'BRA', 'CHN', 'KEN', 'PER', 'NOR', 'JPN'].filter((id) => !PARTS.some((p) => f[p].includes(id)));
    for (const id of not.slice(0, 3)) guess(r, 'b', id, 1);
    guess(r, 'b', f.pattern[0], 1);
    pass(r, GRACE);
    expect([points(r.match), r.match.phase]).toEqual([[0, 0], 'play']);
    guess(r, 'a', f.pattern[0], 1);
    pass(r, GRACE);
    expect(points(r.match)).toEqual([1, 0]);
    r.hear({ t: 'on', id: 'a', no: 1, at: 0, phase: 'play' });
    expect(r.match.phase).toBe('shown');
  });
  it('ends a flag when time is up, and an answer in the last moment counts', () => {
    const r = started(), f = flag(r);
    pass(r, LEVELS.normal.ms - 100);
    guess(r, 'b', f.colours[0], 1);
    pass(r, 50 + GRACE);
    guess(r, 'a', f.emblem[0], LEVELS.normal.ms - 5); // was on its way when the time ran out
    expect(r.match.phase).toBe('play');
    guess(r, 'a', f.pattern[0], LEVELS.normal.ms + 5);
    pass(r, 50);
    expect([points(r.match), r.match.phase]).toEqual([[1, 1], 'shown']);
    pass(r, SHOWN);
    expect([r.match.at, r.match.phase, r.match.left]).toEqual([1, 'play', LEVELS.normal.ms]);
  });
  it('plays a whole game and a rematch with other flags', () => {
    let seed = 0;
    const r = new Referee(book, { game: 'blend', option: 'hard', host: A }, () => `s${seed++}`);
    r.hear({ t: 'hello', ...B });
    pass(r, READY);
    while (r.match.phase !== 'over') {
      const f = flag(r);
      PARTS.forEach((p, i) => guess(r, i ? 'a' : 'b', f[p][0], 10));
      pass(r, GRACE + 50);
      expect(r.match.phase).toBe('shown');
      for (const id of ['a', 'b']) r.hear({ t: 'on', id, no: r.match.no, at: r.match.at, phase: 'shown' });
    }
    expect(points(r.match)).toEqual([16, 8]);
    expect(BLENDED).toBe(24);
    const made = r.match.made;
    r.hear({ t: 'on', id: 'a', no: 1, at: 7, phase: 'over' });
    expect(r.match.phase).toBe('over');
    r.hear({ t: 'on', id: 'b', no: 1, at: 7, phase: 'over' });
    expect([r.match.phase, r.match.no, points(r.match)]).toEqual(['ready', 2, [0, 0]]);
    expect(r.match.made).not.toBe(made);
  });
  it('goes on after a reload, and ends when the friend leaves', () => {
    const r = started();
    guess(r, 'a', flag(r).pattern[0], 1);
    pass(r, GRACE);
    const back = new Referee(book, JSON.parse(JSON.stringify(r.match)) as Match);
    guess(back, 'b', flag(back).colours[0], 1);
    pass(back, GRACE);
    expect(points(back.match)).toEqual([1, 1]);
    expect(back.hear({ t: 'hello', ...B })).toEqual({ changed: true });
    back.hear({ t: 'bye', id: 'b' });
    expect([back.match.phase, back.match.gone]).toEqual(['over', 1]);
  });
  it('gives the point to the closest when both have answered', () => {
    const r = new Referee(book, { game: 'near', option: '', host: A });
    r.hear({ t: 'hello', ...B });
    pass(r, READY);
    guess(r, 'a', '26', 10);
    guess(r, 'a', '20', 20); // one answer each
    guess(r, 'b', 'nonsense', 30);
    expect([r.match.phase, points(r.match)]).toEqual(['play', [0, 0]]);
    guess(r, 'b', '15', 40);
    expect([r.match.phase, r.match.won[0].closest]).toEqual(['shown', { by: 1, id: '15' }]);
    pass(r, SHOWN);
    guess(r, 'a', '99', 10); // the only one in time
    pass(r, 5000 + GRACE + 50);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [1, 1]]);
  });
  it('knows no limit where there is none, and lets both agree on another game', () => {
    const r = new Referee(book, { game: 'free', option: '', host: A });
    r.hear({ t: 'hello', ...B });
    pass(r, READY + 60000);
    expect([r.match.phase, r.match.left]).toEqual(['play', 60000]);
    guess(r, 'a', 'a', 1); guess(r, 'b', 'x', 1); guess(r, 'b', 'b', 1);
    pass(r, GRACE);
    r.hear({ t: 'on', id: 'a', no: 1, at: 0, phase: 'play' });
    expect(r.match.phase).toBe('play');
    guess(r, 'b', 'c', 1);
    pass(r, GRACE);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [1, 2]]);
    pass(r, SHOWN);
    r.hear({ t: 'on', id: 'a', no: 1, at: 0, phase: 'over' });
    r.hear({ t: 'pick', id: 'b', no: 1, game: 'near', option: '' });
    r.hear({ t: 'pick', id: 'b', no: 1, game: 'chess', option: '' });
    expect([r.match.phase, r.match.on]).toEqual(['over', [false, true]]);
    r.hear({ t: 'on', id: 'a', no: 1, at: 0, phase: 'over' }); // meant for a rematch, sent before the wish arrived
    expect(r.match.phase).toBe('over');
    r.hear({ t: 'on', id: 'a', no: 1, at: 0, phase: 'over', next: 'near|' });
    expect([r.match.phase, r.match.game, r.match.no]).toEqual(['ready', 'near', 2]);
  });
  it('counts a message that comes twice once', () => {
    const r = started(), not = ['FRA', 'DEU', 'BRA', 'CHN', 'KEN'].find((id) => !PARTS.some((p) => flag(r)[p].includes(id)))!;
    guess(r, 'b', not, 1);
    expect(guess(r, 'b', not, 1).changed).toBe(false);
    expect(r.match.wrong).toEqual([0, 1]);
  });
  it('gives the seat of somebody who is gone to the next one, and takes the same one back', () => {
    const r = started(), C = { id: 'c', name: 'Cy' };
    expect(r.hear({ t: 'hello', ...C }).full).toBe('c');
    r.stop();
    expect([r.match.phase, r.match.gone]).toEqual(['over', 1]);
    r.hear({ t: 'hello', ...B });
    expect(r.match.gone).toBe(undefined);
    r.hear({ t: 'hello', ...C }, true);
    expect([r.match.phase, r.match.no, r.match.players.map((p) => p.name)]).toEqual(['ready', 2, ['Ann', 'Cy']]);
  });
  it('does not lose a flag while the page is asleep', () => {
    const r = started();
    r.tick(600000);
    expect([r.match.phase, r.match.left]).toEqual(['play', LEVELS.normal.ms - 1500]);
  });
  it('reads the code of a room however it is typed', () => {
    for (let i = 0; i < 50; i++) { const c = newCode(); expect(readCode(` ${c.toLowerCase()} `)).toBe(c); }
    expect([readCode('ABC'), readCode('AEIO'), readCode('')]).toEqual([undefined, undefined, undefined]);
  });
});
