import { describe, expect, it } from 'vitest';
import { CITIES, kmBetween, type City } from '../src/detective';
import { GRACE, READY, Referee, SHOWN, madeOf, points } from '../src/duel';
import { clockDuel, readPin, rules, writePin } from '../src/duels/clock';
import { seeded } from '../src/random';

const deal = (seed: string) => rules.deal(clockDuel.options({ region: 'World' })[0].id, seeded(seed));
const measure = (q: City, a: string) => rules.measure!(q, a);

describe('clock detective with friends', () => {
  it('gives both the same five cities, and other ones in the next match', () => {
    expect(clockDuel.options({ region: 'World' })).toHaveLength(1);
    for (let i = 0; i < 30; i++) {
      const list = deal(`s${i}`);
      expect(new Set(list.map((q) => q.name)).size).toBe(5);
      expect(madeOf(rules, list)).toBe(madeOf(rules, deal(`s${i}`)));
    }
    expect(madeOf(rules, deal('a'))).not.toBe(madeOf(rules, deal('b')));
  });
  it('measures how far a pin is from the city', () => {
    const london = CITIES.find((c) => c.name === 'London')!, paris = '2.35,48.86';
    expect(measure(london, writePin(london.at))).toBeLessThan(1);
    expect(measure(london, paris)).toBeCloseTo(343, -1);
    expect(measure(london, '-180,-90')).toBeGreaterThan(9000);
    expect(readPin(writePin([-179.99996, 12.3456789]))).toEqual([-180, 12.346]);
    for (const a of CITIES) expect(kmBetween(readPin(writePin(a.at))!, a.at), a.name).toBeLessThan(0.5);
  });
  it('takes nothing that is no place', () => {
    for (const a of ['', ',', '1', '1,', '1,2,3', 'a,b', 'NaN,NaN', '181,0', '-180.1,0', '0,90.5', '1e1,2', ' 1,2', '0x1,2', 'Infinity,0']) expect(measure(CITIES[0], a), a).toBeNaN();
  });
  it('plays a whole match', () => {
    const r = new Referee((id) => (id === 'clock' ? rules : undefined), { id: 'a', name: 'Ann' }, { game: 'clock', option: 'now' }, () => 'test');
    const pass = (ms: number) => { for (let t = 0; t < ms; t += 50) { r.hear({ t: 'ping', id: 'b', host: 'a' }); r.tick(50); } };
    const guess = (id: string, answer: string) => r.hear({ t: 'guess', id, no: r.match.no, at: r.match.at, answer, ms: 100 });
    const list = deal('test');
    r.hear({ t: 'hello', id: 'b', name: 'Bo' });
    r.start();
    pass(READY);
    const [lon, lat] = list[0].at, near = writePin([lon, lat - 1]), far = writePin([lon, lat - 9]);
    guess('a', far);
    guess('a', near); // only one pin counts
    expect(r.match.phase).toBe('play');
    guess('b', near);
    expect([r.match.phase, points(r.match), r.match.given[0]]).toEqual(['shown', [0, 1], [far, near]]);
    pass(SHOWN);
    guess('b', 'nowhere');
    expect(r.match.given[1]).toEqual([null, null]);
    guess('a', '0,0');
    const out = 45_000 + GRACE + 100; // until nothing can come in any more
    pass(out);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [1, 1]]); // the only pin is the closest
    pass(SHOWN + out);
    expect([r.match.phase, points(r.match)]).toEqual(['shown', [1, 1]]); // nobody put a pin
    pass(2 * (SHOWN + out) + SHOWN);
    expect(r.match.phase).toBe('over');
  });
});
