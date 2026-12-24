import { beforeEach, describe, expect, it, vi } from 'vitest';
const disk = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, v); }, removeItem: (k: string) => { disk.delete(k); } });
const { store } = await import('../src/storage');
const { finishRound, watch } = await import('../src/watch');
const watching = await import('../src/watch');
const round = (day: string, over: boolean, state: unknown = 0) => ({ day, over, state, ms: 5 });
beforeEach(() => { disk.clear(); vi.useFakeTimers(); vi.setSystemTime('2026-12-24T12:00:00'); watch.ofTheDay(undefined); });

describe('keeping rounds', () => {
  it('keeps every round of the big games, and one round of the day', () => {
    for (const v of [3, 1]) store.keepRound('type', { d: '2026-12-24', v, of: 197, ms: 9 });
    expect(store.rounds('type').map((r) => r.v)).toEqual([3, 1]);
    for (const v of [3, 1]) store.keepRound('heat', { d: '2026-12-24', v, ms: 9 });
    expect(store.rounds('heat')).toHaveLength(1);
  });
  it('is not undone by another window', () => {
    store.saveDaily('heat', round('2026-12-24', true));
    store.saveDaily('heat', round('2026-12-24', false));
    expect(store.daily('heat', '2026-12-24')?.over).toBe(true);
    store.saveDaily('heat', round('2026-12-23', true));
    expect(store.daily('heat', '2026-12-24')).toBeTruthy();
    store.saveDaily('heat', round('2026-12-25', false));
    expect(store.daily('heat', '2026-12-25')).toBeTruthy();
    store.saveTrip({ day: '2026-12-24', results: [{ km: 5 }, { km: 6 }] });
    store.saveTrip({ day: '2026-12-24', results: [{ km: 5 }], left: 9 });
    expect(store.trip()?.results).toHaveLength(2);
    store.saveTrip({ day: '2026-12-25', results: [] });
    expect(store.trip()?.day).toBe('2026-12-25');
  });
  it('writes down a trip that ends after midnight, and the next one too', () => {
    vi.setSystemTime('2026-12-25T00:05:00');
    watch.start(); finishRound('soundings', 1000, { ms: 1, day: '2026-12-24' });
    watch.start(); finishRound('soundings', 2000, { ms: 1, day: '2026-12-25' });
    watch.start(); finishRound('soundings', 2000, { ms: 1, day: '2026-12-25' });
    expect(store.rounds('soundings').map((r) => r.d)).toEqual(['2026-12-24', '2026-12-25']);
    expect(store.log('soundings')?.rounds).toBe(2);
    expect(store.days()).toEqual(['2026-12-25']);
  });
  it('says when a streak is a new best', () => {
    const play = (streak: number) => { const old = store.record('size'); watch.start(); store.bump('size', streak); finishRound('size', streak, { old }); return watching.verdict; };
    expect(play(2)).toBe('First one done');
    expect(play(8)).toBe('New best');
    expect(play(3)).toBe('Best: 8');
  });
  it('does not count the hours asleep', () => {
    watch.start();
    vi.advanceTimersByTime(3_600_000);
    watch.skip(3_600_000);
    vi.advanceTimersByTime(4000);
    expect(watch.ms()).toBe(4000);
  });
});
