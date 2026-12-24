import { beforeAll, describe, expect, it } from 'vitest';
import { Referee, questionsOf, scoreOf, type Rules } from '../src/duel';
import { rules } from '../src/duels/trek';
import { prepareAsks, promptOf, type Ask } from '../src/party';
import { FAR, reward } from '../src/questions';

const ann = { id: 'a', name: 'Ann' }, bo = { id: 'b', name: 'Bo' };
function start(seed = 'trek') {
  const r = new Referee(() => rules as Rules, { game: 'soundings', option: 'mix', host: ann }, () => seed);
  r.hear({ t: 'hello', ...bo });
  const list = questionsOf(rules, r.match) as Ask[];
  for (let i = 0; i < 40 && r.match.phase === 'ready'; i++) r.tick(100);
  const say = (id: string, answer: string, ms = 3000) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms }).changed;
  const on = () => { for (const p of [ann, bo]) r.hear({ t: 'on', id: p.id, no: r.match.no, at: r.match.at, phase: r.match.phase }); };
  return { r, list, say, on, score: () => scoreOf(rules, list, r.match) };
}

describe('the expedition against a friend', () => {
  beforeAll(async () => { for (const s of ['trek', 'other']) await prepareAsks(start(s).list); });
  it('gives both the same seven questions', () => {
    expect(start().list.map((q) => q.text)).toEqual(start().list.map((q) => q.text));
    expect(start().list.map((q) => q.text)).not.toEqual(start('other').list.map((q) => q.text));
    expect(start().list.length).toBe(7);
  });
  it('goes to the rarer answer, however late it comes, and adds up the way driven', () => {
    const { r, list, say, on, score } = start(), p = promptOf(list[0])!, last = p.answers[p.answers.length - 1];
    expect(say('a', p.answers[0].id, 900)).toBe(true);
    expect(score()).toEqual([0, 0]); // nothing is told while the other still thinks
    expect(say('b', last.id, 20000)).toBe(true);
    expect(r.match.phase).toBe('shown');
    expect(r.match.won[0].farther.by).toBe(1);
    expect(score()).toEqual([reward(p, p.answers[0].id), FAR]);
    on();
    expect(r.match.phase).toBe('play');
    expect(score()).toEqual([reward(p, p.answers[0].id), FAR]);
  });
  it('takes no answer that is not on the list, and only the first one that is', () => {
    const { r, list, say } = start(), p = promptOf(list[0])!;
    expect(say('a', 'nonsense')).toBe(false);
    expect(r.match.given[0]).toEqual([null, null]);
    say('a', p.answers[1].id);
    say('a', p.answers[p.answers.length - 1].id);
    expect(r.match.given[0]).toEqual([p.answers[1].id, null]);
  });
  it('stays where it is without an answer, and ends after the seventh', () => {
    const { r, list, say, on, score } = start();
    let sum = 0;
    for (let i = 0; i < 7; i++) {
      expect(r.match.at).toBe(i);
      const p = promptOf(list[i])!;
      say('a', p.answers[2].id);
      sum += reward(p, p.answers[2].id);
      r.hear({ t: 'on', id: 'b', no: r.match.no, at: i, phase: 'play' });
      expect(r.match.phase).toBe('shown');
      on();
    }
    expect(r.match.phase).toBe('over');
    expect(score()).toEqual([sum, 0]);
  });
  it('goes on by itself when the time is up', () => {
    const { r } = start();
    for (let i = 0; i < 260 && r.match.phase === 'play'; i++) r.tick(100);
    expect(r.match.phase).toBe('shown');
  });
});
