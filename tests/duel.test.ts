import { describe, expect, it } from 'vitest';
import { BLENDED, LEVELS, PARTS } from '../src/blend';
import { GRACE, READY, Referee, SHOWN, flagsOf, madeOf, newCode, points, readCode, type Match } from '../src/duel';

const A = { id: 'a', name: 'Ann' }, B = { id: 'b', name: ' Bo  ' };
function started() {
  const r = new Referee({ level: 'normal', host: A }, () => 'test');
  r.hear({ t: 'hello', ...B });
  pass(r, READY);
  return r;
}
const pass = (r: Referee, ms: number) => { for (let t = 0; t < ms; t += 50) r.tick(50); };
const guess = (r: Referee, id: string, place: string, ms: number) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, place, ms });
const flag = (r: Referee) => flagsOf(r.match)[r.match.at];

describe('one against one', () => {
  it('starts when the second player comes, and turns a third away', () => {
    const r = new Referee({ level: 'normal', host: A });
    expect(r.match.phase).toBe('lobby');
    r.hear({ t: 'hello', ...B });
    expect([r.match.phase, r.match.players[1].name]).toEqual(['ready', 'Bo']);
    expect(r.hear({ t: 'hello', id: 'c', name: 'Cy' })).toEqual({ changed: false, full: 'c' });
    pass(r, READY);
    expect(r.match.phase).toBe('flag');
  });
  it('gives both players the same flags', () => {
    const r = started(), other = JSON.parse(JSON.stringify(r.match)) as Match;
    expect(madeOf(flagsOf(other))).toBe(r.match.made);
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
    expect([points(r.match), r.match.phase]).toEqual([[0, 0], 'flag']);
    guess(r, 'a', f.pattern[0], 1);
    pass(r, GRACE);
    expect(points(r.match)).toEqual([1, 0]);
    r.hear({ t: 'on', id: 'a', no: 1, at: 0, phase: 'flag' });
    expect(r.match.phase).toBe('shown');
  });
  it('ends a flag when time is up, and an answer in the last moment counts', () => {
    const r = started(), f = flag(r);
    pass(r, LEVELS.normal.ms - 100);
    guess(r, 'b', f.colours[0], 1);
    pass(r, 100);
    expect([points(r.match), r.match.phase]).toEqual([[0, 1], 'shown']);
    pass(r, SHOWN);
    expect([r.match.at, r.match.phase, r.match.left]).toEqual([1, 'flag', LEVELS.normal.ms]);
  });
  it('plays a whole game and a rematch with other flags', () => {
    let seed = 0;
    const r = new Referee({ level: 'hard', host: A }, () => `s${seed++}`);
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
    const back = new Referee(JSON.parse(JSON.stringify(r.match)) as Match);
    guess(back, 'b', flag(back).colours[0], 1);
    pass(back, GRACE);
    expect(points(back.match)).toEqual([1, 1]);
    expect(back.hear({ t: 'hello', ...B })).toEqual({ changed: true });
    back.hear({ t: 'bye', id: 'b' });
    expect([back.match.phase, back.match.gone]).toEqual(['over', 1]);
  });
  it('does not lose a flag while the page is asleep', () => {
    const r = started();
    r.tick(600000);
    expect([r.match.phase, r.match.left]).toEqual(['flag', LEVELS.normal.ms - 1500]);
  });
  it('reads the code of a room however it is typed', () => {
    for (let i = 0; i < 50; i++) { const c = newCode(); expect(readCode(` ${c.toLowerCase()} `)).toBe(c); }
    expect([readCode('ABC'), readCode('AEIO'), readCode('')]).toEqual([undefined, undefined, undefined]);
  });
});
