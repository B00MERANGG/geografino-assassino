import { beforeAll, describe, expect, it } from 'vitest';
import { AWAY, Keeper, MOST, READ, SHOWN, alive, askOf, barOf, enough, legOf, limitOf, living, newer, row, timeFor, votesFor, type Party } from '../src/crowd';
import { asks, prepareAsks, promptOf } from '../src/party';
import { reward } from '../src/questions';
import { seeded } from '../src/random';

const room = (n: number, seed = 's', hearts = 3, seconds = 10) => {
  const k = new Keeper({ id: 'p0', name: 'P0' }, undefined, seeded(seed));
  for (let i = 1; i < n; i++) k.hear({ t: 'hello', id: `p${i}`, name: `P${i}` });
  k.set(hearts, seconds);
  return k;
};
const list = (p: Party) => promptOf(askOf(legOf(p)))!;
const room2 = () => { const k = room(2); k.start(); return k.party; };
const free = (p: Party) => list(p).answers.filter((a) => !legOf(p).said.some((s) => s.id === a.id));
const say = (k: Keeper, answer: string, by = k.party.turn) => k.hear({ t: 'say', id: k.party.seats[by].id, no: k.party.no, at: k.party.legs.length - 1, k: legOf(k.party).said.length, answer }).changed;
/** Time passes and everybody is still there, unless named. */
const wait = (k: Keeper, ms: number, silent: string[] = []) => { for (; ms > 0; ms -= 500) { for (const s of k.party.seats) if (!s.gone && !silent.includes(s.id)) k.hear({ t: 'ping', id: s.id, host: k.party.host }); k.tick(Math.min(500, ms)); } };
const plain = (p: Party) => free(p)[0].id;

describe('an expedition with up to ten people', () => {
  beforeAll(() => prepareAsks([...asks]));
  it('starts with two or more, the hearts and seconds that were chosen, and has ten seats', () => {
    const k = room(1);
    k.start();
    expect(k.party.phase).toBe('lobby');
    for (let i = 1; i < 12; i++) expect(k.hear({ t: 'hello', id: `p${i}`, name: '' }).full).toBe(i < MOST ? undefined : `p${i}`);
    expect(new Set(k.party.seats.map((s) => s.name)).size).toBe(MOST);
    k.set(99, 1);
    expect([k.party.hearts, k.party.seconds]).toEqual([10, 5]);
    k.set(5, 32);
    k.start();
    expect(k.party).toMatchObject({ phase: 'play', seconds: 30, left: 30000 + READ });
    expect(k.party.seats.every((s) => s.hearts === 5)).toBe(true);
    expect(list(k.party).answers.length).toBeGreaterThanOrEqual(enough(MOST));
  });
  it('takes turns on one question, without repeating an answer or speaking out of turn', () => {
    const k = room(3);
    k.start();
    const p = () => k.party, a = plain(p()), first = p().turn;
    expect(say(k, 'nonsense')).toBe(false);
    expect(say(k, a, (first + 1) % 3)).toBe(false);
    expect(say(k, a)).toBe(true);
    expect(p()).toMatchObject({ turn: (first + 1) % 3, left: 10000 });
    expect(p().legs.length).toBe(1);
    expect(say(k, a)).toBe(false);
    // The same message twice, as after a bad connection, counts once.
    const m = { t: 'say' as const, id: p().seats[p().turn].id, no: 1, at: 0, k: 1, answer: plain(p()) };
    expect([k.hear(m).changed, k.hear(m).changed]).toEqual([true, false]);
  });
  it('costs a heart when the time is up or somebody gives up, and then comes something new', () => {
    const k = room(2);
    k.start();
    const who = k.party.turn, q = legOf(k.party).q;
    wait(k, 10000 + READ + 1500);
    expect(k.party.phase).toBe('shown');
    expect(k.party.seats[who].hearts).toBe(2);
    wait(k, SHOWN);
    expect(k.party).toMatchObject({ phase: 'play', turn: 1 - who });
    expect(legOf(k.party).q).not.toBe(q);
    k.hear({ t: 'pass', id: k.party.seats[1 - who].id, no: 1, at: 1, k: 0 });
    expect(k.party.seats[1 - who].hearts).toBe(2);
    expect(legOf(k.party)).toMatchObject({ loser: 1 - who, gaveUp: true });
  });
  it('fills a bar with every answer, the rarer the more, and a full one is always a heart more', () => {
    const k = room(2);
    k.start();
    const who = k.party.turn, seat = () => k.party.seats[who], easy = free(k.party)[0].id, km = reward(list(k.party), easy);
    say(k, easy);
    expect([seat().fuel, seat().hearts, k.party.seats[1 - who].fuel]).toEqual([km, 3, undefined]);
    say(k, plain(k.party));
    const first = barOf(seat());
    seat().fuel = first - 50;
    const rare = free(k.party).reverse()[0].id, far = reward(list(k.party), rare);
    say(k, rare);
    expect([seat().hearts, seat().fuel, legOf(k.party).said[2].heart]).toEqual([4, far - 50, true]); // above what they began with
    expect(barOf(seat())).toBeGreaterThan(first);
    // And it begins empty in the next game.
    k.party.phase = 'over';
    k.again();
    k.start();
    expect(k.party.seats.every((s) => !s.fuel && !s.won && s.hearts === 3)).toBe(true);
  });
  it('goes on to the next question after enough answers, sooner when few are known, and nobody pays for it', () => {
    for (const n of [2, 7, 10]) for (const seed of 'abcdef') {
      const k = room(n, seed);
      k.start();
      const l = list(k.party), limit = limitOf(l, n);
      expect(limit).toBeGreaterThanOrEqual(Math.min(n, l.answers.length));
      expect(limit).toBeLessThanOrEqual(30);
      for (let i = 0; i < limit; i++) { expect(k.party.phase).toBe('play'); say(k, plain(k.party)); }
      expect(k.party.phase).toBe('shown');
      expect(legOf(k.party).loser).toBeUndefined();
      expect(k.party.seats.every((s) => s.hearts >= 3)).toBe(true);
      const last = legOf(k.party).said.at(-1)!.by;
      wait(k, SHOWN);
      expect(k.party).toMatchObject({ phase: 'play', turn: (last + 1) % n });
    }
    const as = (known: number, all: number) => limitOf({ ...list(room2()), byHand: known, answers: Array.from({ length: all }, (_, i) => ({ id: String(i), name: '', keys: [] })) }, 2);
    expect([as(400, 3000), as(30, 200), as(8, 60), as(12, 12), as(6, 6)]).toEqual([30, 18, 10, 9, 5]);
  });
  it('skips a question when more than half want that, which costs nothing', () => {
    const vote = (k: Keeper, i: number, on = true, at = k.party.legs.length - 1) => k.hear({ t: 'skip', id: k.party.seats[i].id, no: k.party.no, at, on }).changed;
    for (const [n, need] of [[2, 2], [3, 2], [4, 3], [10, 6]]) {
      const k = room(n);
      k.start();
      say(k, plain(k.party));
      const turn = k.party.turn, q = legOf(k.party).q;
      expect(votesFor(k.party)).toBe(need);
      for (let i = 0; i < need - 1; i++) expect(vote(k, i)).toBe(true);
      expect(vote(k, 0)).toBe(false); // nobody votes twice
      expect(k.party.phase).toBe('play');
      vote(k, 0, false);
      vote(k, need - 1);
      expect(k.party.phase).toBe('play'); // one of them changed their mind
      vote(k, 0);
      expect(k.party).toMatchObject({ phase: 'shown' });
      expect(legOf(k.party)).toMatchObject({ skipped: true });
      expect(legOf(k.party).loser).toBeUndefined();
      expect(k.party.seats.every((s) => s.hearts === 3)).toBe(true);
      wait(k, SHOWN);
      expect(k.party).toMatchObject({ phase: 'play', turn }); // whose turn it was begins
      expect(legOf(k.party).q).not.toBe(q);
      expect(legOf(k.party).votes).toBeUndefined();
      expect(vote(k, 0, true, 0)).toBe(false); // too late, that question is over
    }
  });
  it('counts only the votes of those who still play', () => {
    const k = room(5, 's', 1);
    k.start();
    const vote = (i: number) => k.hear({ t: 'skip', id: k.party.seats[i].id, no: 1, at: k.party.legs.length - 1, on: true }).changed;
    k.hear({ t: 'hello', id: 'late', name: 'Late' });
    expect(vote(5)).toBe(false);
    const others = [1, 2, 3, 4].filter((i) => i !== k.party.turn);
    vote(others[0]); vote(others[1]);
    expect(k.party.phase).toBe('play');
    k.hear({ t: 'bye', id: k.party.seats[others[2]].id }); // now two of four, still not more than half
    expect(k.party.phase).toBe('play');
    const gone = [0, 1, 2, 3, 4].find((i) => !others.includes(i) && i !== 0) ?? others[0];
    k.hear({ t: 'bye', id: k.party.seats[gone].id });
    expect(k.party.phase).toBe(others.slice(0, 2).includes(gone) ? 'play' : 'shown'); // two of three
  });
  it('gives a little less time from the eleventh question on', () => {
    const at = (legs: number, seconds = 15) => timeFor({ seconds, legs: Array(legs) } as unknown as Party);
    expect([at(1), at(10), at(11), at(15), at(60)]).toEqual([15, 15, 14, 10, 4]);
    expect(at(60, 5)).toBe(4);
  });
  it('ends after a while, also when everybody plays well', () => {
    for (const n of [2, 4, 10]) for (const seed of 'abc') {
      const k = room(n, seed), r = seeded(seed + n);
      k.start();
      for (let i = 0; k.party.phase !== 'over' && i < 9000; i++) {
        if (k.party.phase !== 'play') { wait(k, SHOWN); continue; }
        const open = free(k.party), all = list(k.party).answers.length;
        // The more has been said, and the less time there is, the harder it is to think of another one.
        if (r() < 0.03 + 0.5 * (1 - open.length / all) + legOf(k.party).said.length * 0.006 + 0.03 * (k.party.seconds - timeFor(k.party))) k.hear({ t: 'pass', id: k.party.seats[k.party.turn].id, no: k.party.no, at: k.party.legs.length - 1, k: legOf(k.party).said.length });
        else say(k, open[Math.floor(r() ** 2 * open.length)].id);
      }
      expect(k.party.phase).toBe('over');
      expect(k.party.legs.length, `${n} people`).toBeLessThan(n * 14);
    }
  });
  it('goes on until one is left, for every number of people', () => {
    for (let n = 2; n <= MOST; n++) for (let g = 0; g < 4; g++) {
      const k = room(n, `${n}-${g}`, 1 + (g % 3), 5), r = seeded(`${n}+${g}`);
      k.start();
      const seen: number[] = [];
      let farthest = 0;
      for (let i = 0; k.party.phase !== 'over'; i++) {
        expect(i).toBeLessThan(5000);
        if (k.party.phase === 'play') {
          expect(alive(k.party.seats[k.party.turn])).toBe(true);
          if (!legOf(k.party).said.length) seen.push(legOf(k.party).q);
          const f = free(k.party);
          if (r() < 0.75) expect(say(k, f[Math.floor(r() * f.length)].id)).toBe(true); else wait(k, 11000);
          const { at, front } = row(k.party);
          expect(at.filter((x) => x !== undefined).every((x) => x <= front && x > -MOST * 183)).toBe(true);
          expect(front).toBeGreaterThanOrEqual(farthest); // nobody is ever sent back home
          farthest = front;
        } else wait(k, SHOWN);
      }
      expect(new Set(seen).size).toBe(seen.length);
      expect(living(k.party).length).toBe(1);
      expect(k.party.seats.map((s) => s.out ?? n).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      k.again();
      expect(k.party.seats.length).toBe(n);
      k.start();
      expect(k.party).toMatchObject({ no: 2, phase: 'play' });
    }
  });
  it('asks something else in the next game', () => {
    const k = room(2, 'again', 3), seen: number[] = [];
    for (let game = 0; game < 6; game++) {
      k.start();
      while (k.party.phase !== 'over') { if (k.party.phase === 'play') { seen.push(legOf(k.party).q); k.hear({ t: 'pass', id: k.party.seats[k.party.turn].id, no: k.party.no, at: k.party.legs.length - 1, k: 0 }); } else wait(k, SHOWN); }
      k.again();
    }
    expect(seen.length).toBeGreaterThan(25);
    expect(new Set(seen).size).toBe(seen.length);
  });
  it('asks something else in the next game after a refresh or a change of keeper too', () => {
    for (let seed = 0; seed < 40; seed++) {
      let k = room(2, `r${seed}`, 2);
      const seen: number[] = [];
      for (let game = 0; game < 3; game++) {
        k.start();
        while (k.party.phase !== 'over') { if (k.party.phase === 'play') { seen.push(legOf(k.party).q); k.hear({ t: 'pass', id: k.party.seats[k.party.turn].id, no: k.party.no, at: k.party.legs.length - 1, k: 0 }); k = new Keeper({ id: k.party.host, name: '' }, k.party, seeded(`${seed}.${seen.length}`)); } else wait(k, SHOWN); }
        k.again();
      }
      expect(new Set(seen).size).toBe(seen.length);
    }
  });
  it('goes on without somebody who leaves, and ends when only one stays', () => {
    const k = room(3);
    k.start();
    const who = k.party.turn, id = k.party.seats[who].id;
    if (id === 'p0') k.hand(); else k.hear({ t: 'bye', id });
    expect(k.party.phase).toBe('play');
    expect(k.party.turn).toBe((who + 1) % 3);
    k.hear({ t: 'bye', id: k.party.seats[k.party.turn].id });
    expect(k.party.phase).toBe('shown');
    wait(k, SHOWN);
    expect(k.party.phase).toBe('over');
  });
  it('doesn’t wait long for somebody who lost the connection, and takes them back', () => {
    const k = room(3, 'x', 5, 60);
    k.start();
    while (k.party.turn !== 1) say(k, plain(k.party));
    wait(k, AWAY + 500, ['p1']);
    expect(k.party.seats[1].away).toBe(true);
    wait(k, 3500, ['p1']);
    expect(k.party.seats[1].hearts).toBe(4);
    k.hear({ t: 'hello', id: 'p1', name: 'P1' });
    expect(k.party.seats[1].away).toBeUndefined();
    expect(k.party.seats.length).toBe(3);
  });
  it('lets a late guest watch, and play the next time', () => {
    const k = room(2);
    k.start();
    k.hear({ t: 'hello', id: 'z', name: 'Zoe' });
    expect(alive(k.party.seats[2])).toBe(false);
    k.hear({ t: 'bye', id: 'p1' });
    wait(k, SHOWN);
    k.again();
    expect(k.party.seats.map((s) => s.name)).toEqual(['P0', 'Zoe']);
    k.start();
    expect(living(k.party).length).toBe(2);
  });
  it('can be kept by somebody else, whose word then counts', () => {
    const k = room(3);
    k.start();
    say(k, plain(k.party));
    const b = new Keeper({ id: 'p1', name: 'P1' }, k.party);
    expect(newer(b.party, k.party)).toBe(true);
    expect(newer(k.party, b.party)).toBe(false);
    expect(b.party.legs).toEqual(k.party.legs);
    b.tick(500);
    expect(b.party.seats[0].away).toBe(true);
    // After a reload it is still the same one.
    expect(new Keeper({ id: 'p1', name: 'P1' }, b.party).party.term).toBe(b.party.term);
  });
});
