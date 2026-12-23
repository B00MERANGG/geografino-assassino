import { beforeEach, describe, expect, it, vi } from 'vitest';
const box = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { store } = await import('../src/storage');
const { COUNTED, SCALES, count, longest } = await import('../src/stats');
const { finishRound, watch } = await import('../src/watch');
const { today } = await import('../src/rounds');

beforeEach(() => { box.clear(); watch.start(); watch.ofTheDay(); });

describe('keeping rounds', () => {
  it('tells the round of the day from practice', () => {
    watch.ofTheDay('2026-12-24');
    finishRound('flags|World', 7);
    watch.start(); watch.ofTheDay();
    finishRound('flags|Europe', 9);
    expect(store.rounds('flags').map(({ d, v, p }) => ({ d, v, p }))).toEqual([{ d: '2026-12-24', v: 7, p: undefined }, { d: today(), v: 9, p: 1 }]);
  });
  it('does not count a finished round again when it is only shown', () => {
    watch.start(1000, true); watch.ofTheDay('2026-12-24');
    finishRound('heat', 3, { lower: true });
    expect(store.rounds('heat')).toEqual([]);
    watch.start();
    for (let i = 0; i < 2; i++) finishRound('soundings', 4000, { ms: 1, day: today() });
    expect(store.rounds('soundings')).toHaveLength(1);
  });
  it('puts both levels of the blender together and keeps rounds that were given up', () => {
    finishRound('blend-hard', 5); finishRound('blend-normal', 20); finishRound('route', undefined, { lower: true });
    expect(store.rounds('blend')).toHaveLength(2);
    expect(count('route', store.rounds('route')).bars.at(-1)).toEqual({ label: 'Didn’t arrive', count: 1, last: true });
  });
  it('forgets the oldest practice, never a round of the day', () => {
    store.keepRound('size', { d: '2026-01-01', v: 1, ms: 1 });
    for (let i = 0; i < 305; i++) store.keepRound('size', { d: '2026-01-02', v: i, ms: 1, p: 1 });
    const all = store.rounds('size');
    expect(all).toHaveLength(301);
    expect([all[0].p, all[1].v]).toEqual([undefined, 5]);
  });
  it('takes over what is still known from before', () => {
    store.saveTrip({ day: '2026-12-23', results: Array.from({ length: 7 }, () => ({ km: 100, ms: 10 })) });
    store.saveDaily('clock', { day: '2026-12-23', state: 0, ms: 5, over: true, said: '3,210 / 5,000 points' });
    store.saveDaily('heat', { day: '2026-12-23', state: 0, ms: 5, over: true, said: '4 guesses (best possible: 1)' });
    store.saveDaily('flags', { day: '2026-12-23', state: 0, ms: 5, over: false });
    for (let i = 0; i < 2; i++) store.keepOldRounds(7);
    expect(['soundings', 'clock', 'heat', 'flags'].map((k) => store.rounds(k).map((r) => r.v))).toEqual([[700], [3210], [4], []]);
  });
});

describe('counting', () => {
  it('has bars for every game that has a score, from low to high', () => {
    for (const g of COUNTED) {
      const from = SCALES[g.id]!.bars.map(([f]) => f);
      expect(from).toEqual([...from].sort((a, b) => a - b));
    }
  });
  it('sorts scores into bars, and big rounds by their share', () => {
    const r = (v: number, of?: number) => ({ d: '2026-12-24', ms: 1, v, of });
    expect(count('capitals', [r(0), r(10), r(9), r(10)]).bars.map((b) => b.count)).toEqual([1, 0, 0, 0, 1, 2]);
    expect(count('soundings', [r(7000), r(999), r(1000)]).bars.map((b) => b.count)).toEqual([1, 1, 0, 0, 0, 0, 1]);
    const big = count('type', [r(196, 196), r(195, 196), r(6, 12)]);
    expect(big.bars.map((b) => b.count)).toEqual([0, 0, 1, 1, 1]);
    expect(count('heat', [r(2), r(4)]).average).toBe(3);
  });
  it('finds the longest run of days', () => {
    expect(longest([])).toBe(0);
    expect(longest(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-05', '2026-03-01'])).toBe(3);
  });
});
