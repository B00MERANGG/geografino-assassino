// Country shapes as SVG, for the pages and tiles that don't use the big map.
import { geoAzimuthalEqualArea, geoPath, type GeoProjection } from 'd3-geo';
import type { WorldMap } from './map';
import { dot, type Country } from './world';

const NS = 'http://www.w3.org/2000/svg';
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...kids: Node[]) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...kids);
  return e;
}

/** A country without far-off islands and territories, which would shrink the rest to a speck. */
export function mainland(map: WorldMap, c: Country): GeoJSON.MultiPolygon {
  const near = map.polysOf(c.id).filter((p) => dot(p.mid, c.vec) > Math.cos(Math.max(c.reach * 1.1, 0.02)));
  return { type: 'MultiPolygon', coordinates: near.map((p) => p.geo.coordinates) };
}

/** Flat view of a few countries, filling a box of w by h. */
export function fitTo(shapes: GeoJSON.MultiPolygon[], w: number, h: number, pad: number): GeoProjection {
  const all: GeoJSON.MultiPolygon = { type: 'MultiPolygon', coordinates: shapes.flatMap((s) => s.coordinates) };
  // Middle of the outlines as a point on the sphere.
  let x = 0, y = 0, z = 0;
  for (const poly of all.coordinates) for (const [lon, lat] of poly[0]) {
    const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180;
    x += Math.cos(b) * Math.cos(a); y += Math.cos(b) * Math.sin(a); z += Math.sin(b);
  }
  const lon = (Math.atan2(y, x) * 180) / Math.PI, lat = (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI;
  return geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[pad, pad], [w - pad, h - pad]], all);
}

export const pathOf = (projection: GeoProjection, shape: GeoJSON.Geometry) => geoPath(projection)(shape) ?? '';

export function silhouette(map: WorldMap, c: Country, w: number, h: number, pad = 8): string {
  const shape = mainland(map, c);
  return shape.coordinates.length ? pathOf(fitTo([shape], w, h, pad), shape) : '';
}
