import { describe, expect, it } from 'vitest';
import { blends } from '../src/blend';
import { DAILY, drawOf, newSeed, practiceOf } from '../src/daily';
import { routePair, sizePair, type RoundKind } from '../src/rounds';
import { countries } from '../src/world';

const day = (i: number) => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10);

describe('rounds of the day', () => {
  it('are the same for everyone on a day, and different the next day', () => {
    for (const kind of DAILY as Set<RoundKind>) {
      const round = (d: string) => {
        const draw = drawOf(kind, d);
        let pair = sizePair(0, undefined, draw.random);
        const chain = Array.from({ length: 12 }, (_, i) => { pair = sizePair(i + 1, pair[1], draw.random); return pair[1].id; });
        return JSON.stringify([draw.deal(countries, 10).map((c) => c.id), chain, routePair(draw.random).map((c) => c.id), blends('normal', draw.random).map((m) => [m.pattern, m.colours, m.emblem]), blends('hard', draw.random).map((m) => m.emblem)]);
      };
      expect(round(day(0)), kind).toBe(round(day(0)));
      expect(round(day(0)), kind).not.toBe(round(day(1)));
    }
  });
  it('ask everything before anything comes back', () => {
    const days = Math.floor(countries.length / 10);
    const start = Array.from({ length: 400 }, (_, i) => i).find((i) => (Math.floor(Date.parse(day(i)) / 864e5) * 10) % countries.length < 10)!;
    const asked = Array.from({ length: days }, (_, i) => drawOf('capitals', day(start + i)).deal(countries, 10)).flat();
    expect(new Set(asked).size).toBe(days * 10);
    const hidden = Array.from({ length: countries.length }, (_, i) => drawOf('heat', day(i)).deal(countries, 1)[0]);
    expect(new Set(hidden).size).toBe(countries.length);
  });
  it('leave practice rounds to chance', () => {
    const rounds = Array.from({ length: 5 }, () => practiceOf(newSeed()).deal(countries, 10).map((c) => c.id).join());
    expect(new Set(rounds).size).toBe(5);
    expect(new Set(rounds[0].split(',')).size).toBe(10);
  });
});
