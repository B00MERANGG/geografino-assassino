// Rules of the smaller games. No DOM, no map.
import { soundsLike } from './alike';
import { withinOneTypo } from './match';
import { normalize } from './normalize';
import { pick, type Random } from './random';
import { byId, countries, dot, type Country } from './world';

export type RoundKind = 'soundings' | 'heat' | 'route' | 'capitals' | 'flags' | 'outline' | 'size' | 'explore' | 'blend' | 'ghosts' | 'clock';

export function today(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

// ---- Hot and cold ------------------------------------------------------------------

/** Kilometres between the nearest points of two outlines given as unit vectors (x y z x y z...). */
export function gapKm(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let best = -1;
  for (let i = 0; i < a.length; i += 3) for (let j = 0; j < b.length; j += 3) {
    const d = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2];
    if (d > best) best = d;
  }
  return Math.acos(Math.min(1, best)) * 6371;
}

const COLD = [[0, '#c8321f'], [600, '#ec6a2b'], [2000, '#f6a63a'], [4500, '#f7d57e'], [9000, '#f3ecd2'], [15000, '#b9d3d6']] as const;
export function heatColour(km: number): string {
  const i = Math.max(1, COLD.findIndex(([k]) => k >= km) === -1 ? COLD.length - 1 : COLD.findIndex(([k]) => k >= km));
  const [k0, a] = COLD[i - 1], [k1, b] = COLD[i];
  const t = Math.max(0, Math.min(1, (km - k0) / (k1 - k0)));
  const ch = (s: number) => Math.round(((parseInt(a.slice(1), 16) >> s) & 255) * (1 - t) + ((parseInt(b.slice(1), 16) >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

// ---- Neighbours --------------------------------------------------------------------

/** Shortest way over land between two countries, both included. `allowed` limits which countries can be crossed. */
export function route(from: string, to: string, allowed: (id: string) => boolean = () => true): string[] | undefined {
  const via = new Map<string, string>([[from, '']]);
  const queue = [from];
  for (const id of queue) {
    if (id === to) {
      const path = [to];
      while (path[0] !== from) path.unshift(via.get(path[0])!);
      return path;
    }
    for (const b of byId.get(id)!.borders) if (!via.has(b) && (b === to || allowed(b))) { via.set(b, id); queue.push(b); }
  }
  return undefined;
}

/** How well a country fits the trip: on a shortest way, a small detour, or no help at all. */
export function fit(from: string, to: string, id: string): 'on' | 'near' | 'off' {
  const steps = (a: string, b: string) => (route(a, b)?.length ?? Infinity) - 1;
  const extra = steps(from, id) + steps(id, to) - steps(from, to);
  return extra === 0 ? 'on' : extra <= 2 ? 'near' : 'off';
}
/** Guesses allowed when the shortest way crosses `need` countries. */
export const allowance = (need: number) => need + Math.min(5, need + 1);

/** Two countries with two to five others between them. */
export function routePair(random: Random = Math.random): [Country, Country] {
  const land = countries.filter((c) => c.borders.length);
  for (;;) {
    const a = pick(land, random), b = pick(land, random);
    const way = route(a.id, b.id) ?? [], between = way.length - 2;
    if (way.some((id, i) => id === 'FRA' && [way[i - 1], way[i + 1]].some((n) => n === 'BRA' || n === 'SUR'))) continue; // not across the ocean
    if (between >= 2 && between <= 5) return [a, b];
  }
}

// ---- Short quizzes -------------------------------------------------------------------

/** Disputed, or without an official capital: not a question with one right answer. */
export const NO_CAPITAL = new Set(['NRU']);

const allCapitals = countries.flatMap((c) => c.capitalKeys.map((k) => [k, c.id] as const));
const capitalNames = new Set(allCapitals.map(([k]) => k));
let lastHeard = { key: '', id: undefined as string | undefined };
/** Exactly, with one slip, or spelled by ear when no other capital sounds like that. */
export function isCapital(c: Country, text: string): boolean {
  const key = normalize(text);
  if (!key) return false;
  if (c.capitalKeys.includes(key)) return true;
  if (capitalNames.has(key)) return false; // Rome is no slip for Lomé
  if (c.capitalKeys.some((k) => k.length >= 4 && key.length >= 4 && withinOneTypo(k, key))) return true;
  if (lastHeard.key !== key) lastHeard = { key, id: allCapitals.some(([k]) => k.length >= 4 && key.length >= 4 && withinOneTypo(k, key)) ? undefined : soundsLike(key, allCapitals) };
  return lastHeard.id === c.id;
}

/** So many in a row is a perfect round of Bigger or smaller. */
export const STREAK = 30;
/** Two countries whose sizes differ enough to be a fair question, closer together as the streak grows. `not` was in the last question. */
export function sizePair(streak: number, keep?: Country, random: Random = Math.random, not?: Country): [Country, Country] {
  const most = Math.max(1.6, 12 / (1 + streak * 0.35));
  for (let i = 0; ; i++) {
    const a = keep ?? pick(countries, random), b = pick(countries, random);
    const ratio = Math.max(a.km2, b.km2) / Math.min(a.km2, b.km2);
    if (a !== b && b !== not && ratio >= 1.12 && (ratio <= most || i > 400)) return [a, b];
  }
}

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Compass direction to set off in to get from a to b. */
export function heading(a: Country, b: Country): string {
  const [lon, lat] = a.at.map((v) => (v * Math.PI) / 180);
  const east = [-Math.sin(lon), Math.cos(lon), 0] as const;
  const north = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)] as const;
  const angle = Math.atan2(dot(b.vec, [...east]), dot(b.vec, [...north]));
  return POINTS[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
}

/** Days in a row up to today; yesterday still counts while today isn't over. */
export function streak(days: string[], day = today()): number {
  const before = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const all = new Set(days);
  let d = all.has(day) ? day : before(day), n = 0;
  while (all.has(d)) { n++; d = before(d); }
  return n;
}
