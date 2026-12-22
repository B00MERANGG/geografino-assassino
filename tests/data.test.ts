import { describe, expect, it } from 'vitest';
import { geoArea, geoContains, geoDistance } from 'd3-geo';
import { feature } from 'topojson-client';
import countries from '../src/data/countries.json';
import w0 from '../src/data/world-0.json';
import w1 from '../src/data/world-1.json';
import w2 from '../src/data/world-2.json';
import w3 from '../src/data/world-3.json';

const shapes = (w: any) => (feature(w, w.objects.countries) as any).features as any[];
const full = shapes(w2);
const of = (id: string) => full.filter((f) => f.properties.c === id);

describe('map data', () => {
  it('has 196 countries', () => expect(countries).toHaveLength(196));
  it('gives every country exactly one shape, and Tuvalu a dot', () => {
    for (const c of countries) expect(of(c.id), c.name).toHaveLength(c.id === 'TUV' ? 0 : 1);
    expect(full.filter((f) => f.properties.c)).toHaveLength(195);
  });
  it('keeps every other shape out of the quiz', () => {
    const names = full.filter((f) => !f.properties.c).map((f) => f.properties.t);
    expect(names).toEqual(expect.arrayContaining(['Greenland', 'Ashmore and Cartier Is.', 'W. Sahara', 'Antarctica']));
    expect(names).toHaveLength(45);
  });
  it('puts each anchor inside its own country', () => {
    for (const c of countries) {
      if (c.id === 'TUV') continue;
      const near = of(c.id)[0].geometry.coordinates.flat(2).some((p: any) => geoDistance(p, c.at as any) < 0.01);
      expect(geoContains(of(c.id)[0], c.at as [number, number]) || near, c.name).toBe(true);
    }
  });
  it('shows Crimea as part of Ukraine', () => {
    expect(geoContains(of('UKR')[0], [34.4, 45.3])).toBe(true);
    expect(geoContains(of('RUS')[0], [34.4, 45.3])).toBe(false);
  });
  it('keeps Antarctica at every level of detail', () => {
    for (const w of [w0, w1, w2, w3]) {
      const a = shapes(w).find((f) => f.properties.t === 'Antarctica');
      expect(geoArea(a)).toBeCloseTo(0.3, 1);
      expect(geoContains(a, [60, -80])).toBe(true);
    }
  });
  it('has no inside-out polygon at any level of detail', () => {
    for (const w of [w0, w1, w2, w3]) for (const f of shapes(w)) for (const p of f.geometry.coordinates) {
      expect(geoArea({ type: 'Polygon', coordinates: p })).toBeLessThan(3);
    }
  });
});
