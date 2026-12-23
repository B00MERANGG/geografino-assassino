import { beforeEach, describe, expect, it, vi } from 'vitest';
const box = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) });
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { Game } = await import('../src/game');
const { beats, store } = await import('../src/storage');
const { visa } = await import('../src/passport');
const { streak } = await import('../src/rounds');
const { finishRound } = await import('../src/watch');

beforeEach(() => box.clear());

describe('scores', () => {
  const all = { found: 196, total: 196 };
  it('puts more countries first, then fewer mistakes, then less time', () => {
    expect(beats({ ...all, ms: 9, wrong: 9 }, { found: 195, total: 196, ms: 1, wrong: 0 })).toBe(true);
    expect(beats({ ...all, ms: 9, wrong: 0 }, { ...all, ms: 1, wrong: 1 })).toBe(true);
    expect(beats({ ...all, ms: 9, wrong: 1 }, { ...all, ms: 5, wrong: 1 })).toBe(false);
  });
  it('keeps scores from when rounds had a time limit', () => {
    box.set('world-countries.best', JSON.stringify({ 'type|World|15': { found: 150, total: 196, ms: 900000 }, 'type|World|5': { found: 90, total: 196, ms: 300000 } }));
    expect(store.best('type', 'World')?.found).toBe(150);
    expect(store.offerBest('type', 'World', { found: 149, total: 196, ms: 1, wrong: 0 })).toBe(false);
    expect(store.offerBest('type', 'World', { found: 151, total: 196, ms: 1000000, wrong: 4 })).toBe(true);
    expect(visa('type')).toMatchObject({ best: '151 / 196, 4 mistakes', time: '16:40', perfect: false });
  });
  it('counts mistakes and has no time limit', () => {
    const g = Game.fresh('type', 'World');
    g.play(); g.mistake(); g.mistake();
    expect(new Game(g.save()).wrong).toBe(2);
  });
  it('remembers the time of the best round, not of a worse one', () => {
    finishRound('flags|World', 8, { ms: 60000 });
    finishRound('flags|World', 6, { ms: 20000 });
    finishRound('flags|World', 8, { ms: 50000 });
    expect(visa('flags')).toMatchObject({ best: '8 / 10', time: '0:50', rounds: 3 });
    finishRound('heat', 5, { ms: 9000, lower: true });
    finishRound('heat', undefined, { ms: 1000, lower: true });
    finishRound('heat', 3, { ms: 8000, lower: true });
    expect(visa('heat')).toMatchObject({ best: '3 guesses, 1 is the best possible', time: '0:08', rounds: 3 });
  });
  it('writes the trip of the day down once', () => {
    const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    for (let i = 0; i < 3; i++) finishRound('soundings', 2000, { ms: 90000, day });
    expect(visa('soundings').rounds).toBe(1);
  });
});
it('counts days in a row, also across a month', () => {
  expect(streak(['2026-11-29', '2026-11-30', '2026-12-01'], '2026-12-01')).toBe(3);
  expect(streak(['2026-11-30', '2026-12-01'], '2026-12-02')).toBe(2);
  expect(streak(['2026-11-30'], '2026-12-02')).toBe(0);
});
