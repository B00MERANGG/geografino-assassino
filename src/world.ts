import { feature } from 'topojson-client';
import data from './data/countries.json';
import url0 from './data/world-0.json?url';
import url1 from './data/world-1.json?url';
import url2 from './data/world-2.json?url';
import url3 from './data/world-3.json?url';

export const CONTINENTS = ['Africa', 'Europe', 'Asia', 'North America', 'South America', 'Oceania'] as const;
export type Continent = (typeof CONTINENTS)[number];
export type LonLat = [number, number];
export type Vec = [number, number, number];

export interface Country {
  id: string;
  name: string;
  continent: Continent;
  capital: string;
  /** Where the label, dot and camera go. */
  at: LonLat;
  /** Side of a square with the area of the largest landmass, in radians. */
  size: number;
  /** Distance from `at` to the far end of the main landmasses, in radians. */
  reach: number;
  /** Width available for a name at `at`, in radians. */
  room: number;
  /** Small enough to need a dot. */
  tiny: boolean;
  vec: Vec;
  keys: string[];
  capitalKeys: string[];
  /** Countries it shares a land border with. */
  borders: string[];
  km2: number;
  landlocked: boolean;
  languages: string[];
  euro: boolean;
}

export interface Poly {
  geo: GeoJSON.Polygon;
  /** Bounding cap on the sphere. */
  mid: Vec;
  radius: number;
  points: number;
  /** Outline as unit vectors, x y z x y z..., one array per ring. Long edges are split so they follow the sphere. */
  rings: Float32Array[];
  /** Flat-map shape, built on first use. */
  flat?: { path: Path2D; box: [number, number, number, number] };
}

export interface Shape { country?: Country; name: string; polys: Poly[] }
export interface Level { shapes: Shape[]; striped: Poly[] }

export const RAD = Math.PI / 180;

export function toVec([lon, lat]: LonLat | number[]): Vec {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)];
}
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const TINY_AREA = 1.6e-4; // steradians, about 6500 km²

export const countries: Country[] = data.map((c) => ({
  ...c,
  at: c.at as LonLat,
  continent: c.continent as Continent,
  size: Math.sqrt(c.area),
  tiny: c.area < TINY_AREA,
  vec: toVec(c.at),
}));
export const byId = new Map(countries.map((c) => [c.id, c]));

const MAX_EDGE = Math.cos(1.5 * RAD);

function toRing(pts: Vec[]): Float32Array {
  const out: number[] = [...pts[0]];
  const add = (a: Vec, b: Vec) => {
    if (dot(a, b) < MAX_EDGE) {
      const m: Vec = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
      const l = Math.hypot(...m) || 1;
      m[0] /= l; m[1] /= l; m[2] /= l;
      add(a, m);
      add(m, b);
    } else out.push(...b);
  };
  for (let i = 1; i < pts.length; i++) add(pts[i - 1], pts[i]);
  return Float32Array.from(out);
}

function toPoly(coordinates: GeoJSON.Position[][]): Poly {
  const rings = coordinates.map((r) => r.map(toVec));
  const pts = rings[0];
  const sum: Vec = [0, 0, 0];
  for (const p of pts) { sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2]; }
  const len = Math.hypot(...sum) || 1;
  const mid: Vec = [sum[0] / len, sum[1] / len, sum[2] / len];
  let low = 1;
  for (const p of pts) low = Math.min(low, dot(p, mid));
  return {
    geo: { type: 'Polygon', coordinates },
    mid,
    radius: Math.acos(Math.max(-1, low)) + 0.005,
    points: coordinates.reduce((n, r) => n + r.length, 0),
    rings: rings.map(toRing),
  };
}

function toPolys(g: GeoJSON.Geometry): Poly[] {
  if (g.type === 'Polygon') return [toPoly(g.coordinates)];
  if (g.type === 'MultiPolygon') return g.coordinates.map(toPoly);
  return [];
}

/** Load one level of detail: 0 is for the whole world, 2 the full 50m map, 3 a rough one for a spinning globe. */
export async function loadLevel(n: 0 | 1 | 2 | 3): Promise<Level> {
  const res = await fetch([url0, url1, url2, url3][n]);
  if (!res.ok) throw new Error(`Map data failed to load (${res.status})`);
  const topo = await res.json();
  const list = (feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection).features;
  const striped = topo.objects.striped
    ? toPolys((feature(topo, topo.objects.striped) as unknown as GeoJSON.Feature).geometry) : [];
  return {
    striped,
    shapes: list.map((f) => {
      const country = byId.get(f.properties!.c);
      return { country, name: country?.name ?? f.properties!.t, polys: toPolys(f.geometry) };
    }),
  };
}
