import { describe, expect, it } from 'vitest';
import { BLENDED, LEVELS, PARTS } from '../src/blend';
import { AWAY, GRACE, MOST, READY, Referee, SHOWN, madeOf, newCode, newer, points, questionsOf, readCode, type Match, type Rules } from '../src/duel';
import { rules } from '../src/duels/blend';

const A = { id: 'a', name: 'Ann' }, B = { id: 'b', name: ' Bo  ' };
function started() {
  const r = new Referee(book, A, { game: 'blend', option: 'normal' }, () => 'test');
  r.hear({ t: 'hello', ...B });
  r.start();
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
const pass = (r: Referee, ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
const guess = (r: Referee, id: string, answer: string, ms: number) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms });
const flag = (r: Referee) => flagsOf(r.match)[r.match.at];

describe('a match', () => {
  it('starts when the one who opened the room says so, with ten people at most', () => {
    const r = new Referee(book, A, { game: 'blend', option: 'normal' });
    expect([r.match.phase, r.start()]).toEqual(['lobby', false]);
    r.hear({ t: 'hello', ...B });
    expect([r.match.phase, r.match.players[1].name]).toEqual(['lobby', 'Bo']);
    for (let i = 3; i <= MOST; i++) r.hear({ t: 'hello', id: `p${i}`, name: 'Bo' });
    expect([r.match.players.length, new Set(r.match.players.map((p) => p.name)).size]).toEqual([MOST, MOST]);
    expect(r.hear({ t: 'hello', id: 'one too many', name: 'Cy' })).toEqual({ changed: false, full: 'one too many' });
    expect(r.start()).toBe(true);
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
    const r = new Referee(book, A, { game: 'blend', option: 'hard' }, () => `s${seed++}`);
    r.hear({ t: 'hello', ...B });
    r.start();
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
    r.hear({ t: 'on', id: 'b', no: 1, at: 7, phase: 'over' });
    expect([r.match.phase, r.match.on]).toEqual(['over', [false, true]]);
    r.hear({ t: 'on', id: 'a', no: 1, at: 7, phase: 'over' });
    expect([r.match.phase, r.match.no, points(r.match)]).toEqual(['ready', 2, [0, 0]]);
    expect(r.match.made).not.toBe(made);
  });
  it('goes on after a reload, and ends when the friend leaves', () => {
    const r = started();
    guess(r, 'a', flag(r).pattern[0], 1);
    pass(r, GRACE);
    const back = new Referee(book, A, JSON.parse(JSON.stringify(r.match)) as Match);
    guess(back, 'b', flag(back).colours[0], 1);
    pass(back, GRACE);
    expect(points(back.match)).toEqual([1, 1]);
    expect(back.hear({ t: 'hello', ...B })).toEqual({ changed: true });
    back.hear({ t: 'bye', id: 'b' });
    expect([back.match.phase, back.match.players[1].gone]).toEqual(['over', true]);
  });
  it('gives the point to the closest when both have answered', () => {
    const r = new Referee(book, A, { game: 'near', option: '' });
    r.hear({ t: 'hello', ...B });
    r.start();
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
  it('knows no limit where there is none, and lets them agree on another game', () => {
    const r = new Referee(book, A, { game: 'free', option: '' });
    r.hear({ t: 'hello', ...B });
    r.start();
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
  /** So many people in the middle of a match, all of them there. */
  function crowd(n: number, game = 'blend', option = 'normal') {
    const r = new Referee(book, A, { game, option }, () => 'test'), ids = Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));
    for (const id of ids.slice(1)) r.hear({ t: 'hello', id, name: id.toUpperCase() });
    r.start();
    const all = (ms: number, silent = '') => { for (let t = 0; t < ms; t += 50) { for (const id of ids.slice(1)) if (!silent.includes(id)) r.hear({ t: 'ping', id, host: 'a' }); r.tick(50); } };
    all(READY);
    return { r, ids, all };
  }
  it('gives each point to one of many, and ends a question when nobody can go on', () => {
    const { r, all } = crowd(5), f = flag(r);
    guess(r, 'c', f.pattern[0], 900); guess(r, 'e', f.pattern[0], 800); guess(r, 'b', f.colours[0], 800);
    all(GRACE);
    expect(points(r.match)).toEqual([0, 1, 0, 0, 1]);
    for (const id of ['a', 'b', 'c', 'd']) r.hear({ t: 'on', id, no: 1, at: 0, phase: 'play' });
    expect(r.match.phase).toBe('play');
    r.hear({ t: 'bye', id: 'e' }); // the only one still busy
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [0, 1, 0, 0, 1]]);
  });
  it('gives the point to the closest of many, and to the quickest of two who are equally close', () => {
    const { r } = crowd(4, 'near', '');
    guess(r, 'a', '26', 10); guess(r, 'b', '23', 30); guess(r, 'c', '17', 20); guess(r, 'd', '90', 5);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [0, 0, 1, 0]]);
  });
  it('does not wait for somebody who lost the connection, and takes them back', () => {
    const { r, all } = crowd(3, 'free', '');
    guess(r, 'c', 'a', 1);
    all(AWAY, 'c');
    expect(r.match.players[2].away).toBe(true);
    for (const id of ['a', 'b']) r.hear({ t: 'on', id, no: 1, at: 0, phase: 'play' });
    expect(r.match.phase).toBe('shown');
    r.hear({ t: 'hello', id: 'c', name: 'C' });
    expect([r.match.players[2].away, points(r.match)]).toEqual([undefined, [0, 0, 1]]);
  });
  it('lets somebody in who comes in the middle', () => {
    const { r } = crowd(2);
    r.hear({ t: 'hello', id: 'z', name: 'Zoe' });
    guess(r, 'z', flag(r).emblem[0], 1);
    pass(r, GRACE);
    expect([r.match.phase, points(r.match)]).toEqual(['play', [0, 0, 1]]);
  });
  it('goes on with another referee, also when the first one leaves in the middle of a call', () => {
    const { r } = crowd(3), f = flag(r);
    guess(r, 'c', f.pattern[0], 1);
    expect(r.hand()).toBe(true);
    expect([r.match.host, r.match.term, points(r.match)]).toEqual(['b', 2, [0, 0, 1]]);
    const next = new Referee(book, { id: 'b', name: 'B' }, r.match);
    guess(next, 'b', flag(next).emblem[0], 1);
    for (let t = 0; t < GRACE; t += 50) next.tick(50);
    expect([next.match.phase, points(next.match), next.match.players.map((p) => !!p.gone)]).toEqual(['play', [0, 1, 1], [true, false, false]]);
    const taken = new Referee(book, { id: 'c', name: 'C' }, next.match); // without a word
    taken.tick(50);
    expect([taken.match.term, taken.match.players[1].away, newer(taken.match, next.match)]).toEqual([3, true, true]);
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
