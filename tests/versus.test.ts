// Whole matches between two pages, over a line that behaves badly.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as H from './two-players';
const { als, net, wait, text, click, has, input } = H;
vi.mock('../src/online', async () => { const h = await import('./two-players'); return { canMeet: true, connect: h.connect }; });
vi.mock('../src/duels', async () => {
  const h = await import('./two-players');
  const quiz = (time: number, tries = 3) => ({ deal: (o: string) => { if (o !== 'o') throw new Error('bad option'); return ['a', 'b', 'c']; }, print: String, prizes: () => ['it'], time: () => time, tries, judge: (q: string, a: string) => (a === q ? 'it' : undefined) });
  const ARENAS: any = {
    flags: h.game('flags', quiz(20000)), outline: h.game('outline', quiz(0)),
    type: h.game('type', { ...quiz(0, Infinity), deal: () => ['abcdef'], prizes: (q: string) => [...q], judge: (q: string, a: string) => (q.includes(a) ? a : undefined) }, { onMap: true }),
    clock: h.game('clock', { ...quiz(20000, 1), measure: (_: string, a: string) => Math.abs(20 - Number(a)) }),
  };
  return { ARENAS, canDuel: (id: string) => id in ARENAS };
});
import { versus, kept } from '../src/versus';

let A: H.Peer, B: H.Peer;
const start = (p: H.Peer, kind: any, code?: string) => als.run(p, () => { p.side = versus(kind, H.host(p), code); });
/** The page goes, with its timers and its line; the tab and the device stay. */
const gone = (p: H.Peer, sameTab = true) => {
  const n = H.peer(p.name); n.disk = p.disk; if (sameTab) n.store = p.store;
  p.frozen = true;
  for (const l of net.rooms.values()) { const i = l.findIndex((x) => x.peer === p); if (i >= 0) l.splice(i, 1); }
  return n;
};
const reload = (p: H.Peer) => { const n = gone(p); als.run(n, () => { const k = kept(); if (k) start(n, k.game, k.code); }); return n; };
const codeOf = (p: H.Peer) => /[A-Z]{4}/.exec(text(p).replace(/ABCD/g, ''))![0];
async function match(kind: string) {
  start(A, kind); input(A, 0, 'Ann'); click(A, 'Open'); await wait(500); const code = codeOf(A);
  start(B, kind, code); input(B, 0, 'Bo'); click(B, 'Join'); await wait(1500); click(A, 'Start'); await wait(4200);
  return code;
}
const view = (p: H.Peer) => als.run(p, () => p.side.view());
const say = (p: H.Peer, t: string) => als.run(p, () => p.side.enter(t));
const score = () => [view(A).score, view(B).score];

beforeEach(() => { H.install(); A = H.peer('A'); B = H.peer('B'); net.rooms.clear(); net.log.length = 0; net.drop = net.dup = () => false; net.delay = () => 40; vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); });

describe('a match between two pages', () => {
  it('gives the point to the first', async () => {
    await match('flags');
    say(B, 'a'); await wait(600);
    expect(score()).toEqual(['0 : 1', '1 : 0']);
  });
  it('brings somebody who closed the tab back to their own seat', async () => {
    const code = await match('type');
    say(B, 'a'); await wait(600);
    B = gone(B, false);
    start(B, 'type', code); click(B, 'Join'); await wait(1500);
    expect(score()).toEqual(['0 : 1', '1 : 0']);
  });
  it('lets the next one in while somebody is gone', async () => {
    const code = await match('type'), C = H.peer('C');
    gone(B); await wait(12000);
    start(C, 'type', code); input(C, 0, 'Cy'); click(C, 'Join'); await wait(1500);
    expect(text(C)).toContain('type 0 PLAY');
    expect(text(A)).toContain('Cy');
    
  });
  it('waits for a host whose page is asleep', async () => {
    start(A, 'flags'); input(A, 0, 'Ann'); click(A, 'Open'); await wait(500);
    const code = codeOf(A); A.frozen = true;
    start(B, 'flags', code); click(B, 'Join'); await wait(30000);
    expect(text(B)).toContain('keeps trying');
    A.frozen = false; await wait(2000); click(A, 'Start'); await wait(4000);
    expect(text(B)).toContain('flags 0 PLAY');
  });
  it('survives a guest who reloads while the host sleeps', async () => {
    await match('type'); A.frozen = true; await wait(11000);
    B = reload(B); await wait(20000);
    B = reload(B); A.frozen = false; await wait(3000);
    expect(text(B)).toContain('type 0 PLAY');
  });
  it('lets you stop when the friend is gone', async () => {
    await match('type'); say(A, 'a'); await wait(600); gone(B); await wait(12000);
    click(A, 'Stop and see');
    expect(text(A)).toContain('Bo left the room');
    expect(text(A)).toContain('1 : 0');
  });
  it('also notices after a reload, and at the end of the match', async () => {
    await match('type'); A = reload(A); gone(B); await wait(12000);
    expect(has(A, 'Stop and see')).toBe(true);
    A = H.peer('A'); B = H.peer('B'); net.rooms.clear();
    await match('type'); for (const x of 'abcdef') say(A, x); await wait(9000); gone(B); await wait(12000);
    expect(text(A)).toContain('connection to Bo is gone');
  });
  it('loses no answer on a bad line', async () => {
    await match('clock'); let n = 0; net.drop = (_, x) => x.t === 'guess' && !n++;
    say(B, '20'); say(A, '90'); await wait(2500);
    expect(score()).toEqual(['0 : 1', '1 : 0']);
  });
  it('agrees about wrong answers that got lost or came twice', async () => {
    await match('outline'); let n = 0; net.drop = (_, x) => x.t === 'guess' && !n++; net.dup = () => true;
    say(B, 'x'); say(B, 'y'); await wait(2500);
    expect(text(B)).toContain('1 wrong guess left');
    say(B, 'z'); await wait(300); click(A, 'give up'); await wait(100); click(A, 'give up'); await wait(500); // no limit, so it asks once more, and a double click doesn't count
    expect(text(A)).toContain('PLAY'); click(A, 'Press again'); await wait(600);
    expect(text(A)).toContain('SHOWN');
  });
  it('counts an answer in the last moment', async () => {
    await match('flags'); net.delay = () => 100;
    await wait(view(B).clock - 100); say(B, 'a'); await wait(700);
    expect(score()).toEqual(['0 : 1', '1 : 0']);
  });
  it('gives nobody an advantage from reloading', async () => {
    await match('flags'); await wait(8000); B = reload(B); await wait(1500);
    say(A, 'a'); await wait(200); say(B, 'a'); await wait(600);
    expect(score()).toEqual(['1 : 0', '0 : 1']);
    await wait(12000); const before = view(A).clock; A = reload(A); await wait(500);
    expect(view(A).clock).toBeLessThan(before + 3100);
  });
  it('keeps going when the tab of the host is hidden', async () => {
    await match('flags'); A.throttle = 60000; A.ran = Date.now();
    say(B, 'a'); await wait(7000);
    expect(view(B).score).toBe('1 : 0');
  });
  it('takes no harm from damaged messages', async () => {
    await match('flags'); const room = [...net.rooms.values()][0], g = room.find((x) => x.peer === B)!, h = room.find((x) => x.peer === A)!;
    const id = net.log.find((x) => x.m.t === 'hello')!.m.id;
    for (const [who, x] of [[g, null], [g, { t: 'match' }], [g, { t: 'match', match: {} }], [h, { t: 'guess', id, no: 1, at: 0, answer: 5, ms: 1 }], [h, { t: 'hello' }], [h, { t: 'pick', id, no: 1, game: 'constructor' }]] as any) als.run(who.peer, () => who.hear(x));
    say(A, 'a'); await wait(600);
    expect(score()).toEqual(['1 : 0', '0 : 1']);
  });
  it('lets somebody come back after the match, for another game', async () => {
    const code = await match('type'); for (const x of 'abcdef') say(A, x); await wait(9000);
    click(B, 'Leave'); await wait(600);
    expect(text(A)).toContain('Bo left the room');
    input(B, 1, code); click(B, 'Join'); await wait(1500);
    expect([text(A), text(B)].some((t) => t.includes('left the room'))).toBe(false);
    click(A, 'Clock detective'); await wait(4500);
    expect(text(B)).toContain('clock 0 PLAY');
    expect(A.scenes.at(-1)).toBe('clock:false');
  });
  it('leaves it to the one who opened the room when the next match starts', async () => {
    await match('type'); for (const x of 'abcdef') say(A, x); await wait(23000);
    click(B, 'Clock detective'); await wait(3000);
    expect(text(A)).toContain('Bo wants to play Clock detective');
    expect(text(B)).toContain('Waiting for Ann to start');
    click(A, 'Play that'); await wait(4500);
    expect([text(A), text(B)].every((t) => t.includes('clock 0 PLAY'))).toBe(true);
  });
  it('goes on without the one who opened the room, and takes them back', async () => {
    await match('type'); say(A, 'a'); await wait(600);
    const old = A; A = gone(A); await wait(3000); say(B, 'b'); await wait(11000); // sent while nobody was there to hear it
    expect(old.frozen).toBe(true);
    expect(view(B).score).toBe('1 : 1');
    expect(text(B)).toContain('connection to Ann is gone');
    als.run(A, () => { const k = kept()!; start(A, k.game, k.code); }); await wait(2500);
    expect(score()).toEqual(['1 : 1', '1 : 1']);
    say(A, 'c'); await wait(700);
    expect(score()).toEqual(['2 : 1', '1 : 2']);
  });
  it('plays with four, of whom the first one leaves', async () => {
    start(A, 'flags'); input(A, 0, 'Ann'); click(A, 'Open'); await wait(500);
    const code = codeOf(A), more = ['Bo', 'Cy', 'Di'].map((n) => { const p = H.peer(n); start(p, 'flags', code); input(p, 0, n); click(p, 'Join'); return p; });
    await wait(1500); expect(text(more[2])).toContain('4 of 10 are here');
    click(A, 'Start'); await wait(4200);
    say(more[1], 'a'); await wait(700);
    expect(text(more[0])).toContain('Cy');
    for (const p of [A, ...more]) click(p, 'ready'); await wait(500);
    als.run(A, () => A.side.close()); await wait(700);
    say(more[2], 'b'); await wait(700);
    expect(more.map((p) => view(p).score)).toEqual(['0', '1', '1']);
    for (const p of more) click(p, 'ready'); await wait(500);
    say(more[2], 'c'); await wait(700); for (const p of more) click(p, 'ready'); await wait(500);
    expect(more.map((p) => /Di won|You won/.exec(text(p))?.[0])).toEqual(['Di won', 'Di won', 'You won']);
    click(more[0], 'Play again'); await wait(4200);
    expect(more.every((p) => text(p).includes('flags 0 PLAY'))).toBe(true);
  });
});
