import { RAD, toVec, type Vec } from './world';

/** Fixed random numbers, so the sky is always the same. */
let seed = 20261222;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Roughly a bell curve, from -1 to 1. */
const spread = () => (random() + random() + random()) / 1.5 - 1;

// The Milky Way, where it really is: its centre lies in Sagittarius.
const CORE = toVec([266.4, -28.94]), POLE = toVec([192.86, 27.13]);
const SIDE: Vec = [POLE[1] * CORE[2] - POLE[2] * CORE[1], POLE[2] * CORE[0] - POLE[0] * CORE[2], POLE[0] * CORE[1] - POLE[1] * CORE[0]];
function galactic(lon: number, lat: number): Vec {
  const [a, b, c] = toVec([lon, lat]);
  return [a * CORE[0] + b * SIDE[0] + c * POLE[0], a * CORE[1] + b * SIDE[1] + c * POLE[1], a * CORE[2] + b * SIDE[2] + c * POLE[2]];
}

export interface StarGroup { colour: string; alpha: number; size: number; stars: Vec[] }
const COLOURS = ['#ffffff', '#cfdcff', '#ffe9cf'];
/** Faint stars in groups that are drawn alike. Many more of them along the Milky Way. */
export const starGroups: StarGroup[] = [[0.34, 0.8, 1000], [0.62, 1, 330], [0.95, 1.5, 80]].flatMap(([alpha, size, count]) =>
  COLOURS.map((colour) => ({
    colour, alpha, size,
    stars: Array.from({ length: count }, (_, i) => {
      if (i % 5 < 3) return galactic(spread() * (i % 2 ? 180 : 80), spread() * 11);
      const z = random() * 2 - 1, a = random() * 2 * Math.PI, r = Math.sqrt(1 - z * z);
      return [r * Math.cos(a), r * Math.sin(a), z] as Vec;
    }),
  })));

/** Glowing clouds of the Milky Way; `size` in radians. */
export const clouds = Array.from({ length: 130 }, () => {
  const lon = random() * 360, near = (1 + Math.cos(lon * RAD)) / 2;
  // Two bands with a dark lane of dust between them, as in the real sky.
  const lat = (random() < 0.5 ? -1 : 1) * (1.6 + 1.6 * near) + spread() * 3;
  return { at: galactic(lon, lat), size: 0.05 + 0.13 * random() * (0.5 + near), alpha: 0.03 + 0.09 * near * random(), warm: random() < near * 0.6 };
});

/** The brightest real stars: right ascension in hours, declination in degrees, magnitude, and 1 if it is orange. */
const BRIGHT: [number, number, number, number?][] = [
  [6.75, -16.7, -1.5], [6.4, -52.7, -0.7], [14.66, -60.8, -0.3], [14.26, 19.2, 0, 1], [18.62, 38.8, 0], [5.28, 46, 0.1], [5.24, -8.2, 0.1],
  [7.66, 5.2, 0.3], [5.92, 7.4, 0.5, 1], [1.63, -57.2, 0.5], [14.06, -60.4, 0.6], [19.85, 8.9, 0.8], [12.44, -63.1, 0.8], [4.6, 16.5, 0.9, 1],
  [13.42, -11.2, 1], [16.49, -26.4, 1, 1], [7.76, 28, 1.1, 1], [22.96, -29.6, 1.2], [20.69, 45.3, 1.3], [12.8, -59.7, 1.3], [10.14, 12, 1.4],
  [6.98, -29, 1.5], [7.58, 31.9, 1.6], [12.52, -57.1, 1.6, 1], [17.56, -37.1, 1.6], [5.42, 6.3, 1.6], [5.44, 28.6, 1.7], [5.6, -1.2, 1.7],
  [5.68, -1.9, 1.8], [12.9, 56, 1.8], [11.06, 61.8, 1.8, 1], [7.14, -26.4, 1.8], [13.79, 49.3, 1.9], [17.62, -43, 1.9], [6.63, 16.4, 1.9],
  [2.5, 89.3, 2], [6.38, -18, 2], [10.33, 19.8, 2, 1], [0.14, 29.1, 2.1], [5.8, -9.7, 2.1], [11.82, 14.6, 2.1], [13.4, 54.9, 2.1],
  [5.53, -0.3, 2.2], [20.37, 40.3, 2.2], [0.68, 56.5, 2.2, 1], [0.15, 59.1, 2.3], [0.95, 60.7, 2.3], [16.01, -22.6, 2.3], [16.84, -34.3, 2.3, 1],
  [11.03, 56.4, 2.4], [21.74, 9.9, 2.4, 1], [23.06, 28.1, 2.4, 1], [23.08, 15.2, 2.5], [11.9, 53.7, 2.4], [20.77, 34, 2.5], [1.43, 60.2, 2.7],
];
export const bright = BRIGHT.map(([ra, dec, mag, orange]) => ({ at: toVec([ra * 15, dec]), size: 13 - 3 * mag, orange: !!orange }));
