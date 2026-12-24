// Turns world-atlas + world-countries into the small files the game loads.
// Run with: npm run data
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature, mergeArcs, quantize } from 'topojson-client';
import * as simp from 'topojson-simplify';
import { geoArea, geoContains, geoDistance } from 'd3-geo';
import { normalize } from '../src/normalize.ts';
import { aliases, areas, capitals, capitalAliases, languages, localCapitals, moreBorders } from './aliases.mjs';

/**
 * How to show Crimea, which the source map draws as part of Russia:
 *  'ukraine-striped'  part of Ukraine, with stripes marking the Russian occupation since 2014
 *  'ukraine'          part of Ukraine, no stripes
 *  'russia'           as in the source file
 */
const CRIMEA = 'ukraine-striped';

const require = createRequire(import.meta.url);
const world = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'));
const source = JSON.parse(readFileSync(require.resolve('world-countries/countries.json'), 'utf8'));
const fail = (msg) => { throw new Error(msg); };

// ---- Countries -------------------------------------------------------------
const EXTRA = new Set(['VAT', 'PSE', 'UNK', 'TWN']);
// Palestine is one country on this map, from the river to the sea (see below).
const quiz = source.filter((c) => (c.unMember || EXTRA.has(c.cca3)) && c.cca3 !== 'ISR');
if (quiz.length !== 196) fail(`expected 196 countries, got ${quiz.length}`);

const continentOf = (c) =>
  c.region === 'Americas' ? (c.subregion === 'South America' ? 'South America' : 'North America') : c.region;

function keysFor(c) {
  // Long official names nobody types, but which would make "inde" and "etats-unis" wait.
  const skipOfficial = c.cca3 === 'KIR' || c.cca3 === 'MEX';
  const names = [c.name.common, skipOfficial || /^Independent/.test(c.name.official) ? '' : c.name.official];
  for (const lang of ['fra', 'ara']) {
    const t = c.translations[lang];
    // world-countries calls DR Congo just "الكونغو"; that is the other Congo's name.
    if (t && !(c.cca3 === 'COD' && lang === 'ara')) names.push(t.common, skipOfficial ? '' : t.official);
  }
  names.push(...(aliases[c.cca3] ?? []));
  const keys = new Set();
  for (const n of names) {
    const k = normalize(n);
    if (!k) continue;
    keys.add(k);
    if (/^sainte/.test(k)) keys.add(k.replace(/^sainte/, 'ste')).add(k.replace(/^sainte/, 'st'));
    else if (/^saint/.test(k)) keys.add(k.replace(/^saint/, 'st'));
    if (/^ال.{3,}/.test(k)) keys.add(k.slice(2));
  }
  return [...keys];
}

// ---- Shapes ----------------------------------------------------------------
const geoms = world.objects.countries.geometries;
const byNumeric = new Map(quiz.filter((c) => c.ccn3).map((c) => [c.ccn3, c.cca3]));
for (const g of geoms) {
  const name = g.properties.name;
  const code = name === 'Kosovo' ? 'UNK' : g.id === '376' ? 'REST' : name === 'Ashmore and Cartier Is.' ? undefined : byNumeric.get(g.id);
  g.properties = code ? { c: code } : { t: name };
  delete g.id;
}
const shapeOf = (code) => geoms.filter((g) => g.properties.c === code);
const polys = (g) => (g.type === 'Polygon' ? [g.arcs] : g.arcs);

const objects = { countries: { type: 'GeometryCollection', geometries: geoms } };
if (CRIMEA !== 'russia') {
  const russia = shapeOf('RUS')[0];
  const ukraine = shapeOf('UKR')[0];
  const isCrimea = (arcs) => geoContains(feature(world, { type: 'Polygon', arcs }), [34.4, 45.3]);
  const crimea = polys(russia).filter(isCrimea);
  if (crimea.length !== 1) fail('Crimea not found as its own polygon in Russia');
  if (geoArea(feature(world, { type: 'Polygon', arcs: crimea[0] })) > 0.002) fail('Crimea polygon is too large');
  russia.arcs = polys(russia).filter((p) => !crimea.includes(p));
  const before = polys(ukraine).length;
  const merged = mergeArcs(world, [ukraine, { type: 'Polygon', arcs: crimea[0] }]);
  ukraine.type = 'MultiPolygon';
  ukraine.arcs = merged.arcs;
  console.log(`Crimea: Ukraine polygons ${before} -> ${merged.arcs.length} (joined if unchanged)`);
  if (CRIMEA === 'ukraine-striped') objects.striped = { type: 'Polygon', arcs: crimea[0] };
}
joinPalestine();
world.objects = objects;

/** Palestine is drawn whole. The source file counts the Golan Heights in with it, so those go back to Syria first. */
function joinPalestine() {
  const { scale: [kx, ky], translate: [tx, ty] } = world.transform;
  const steps = (points) => points.map((p, i) => (i ? [p[0] - points[i - 1][0], p[1] - points[i - 1][1]] : p));
  const whole = (arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [x += dx, y += dy]); };
  const grid = ([lon, lat]) => [Math.round((lon - tx) / kx), Math.round((lat - ty) / ky)];
  const [rest] = shapeOf('REST'), [palestine] = shapeOf('PSE'), [syria] = shapeOf('SYR');
  const used = () => polys(rest)[0][0];
  /** Cut the border at the point nearest to `at`, for every country that shares it. Returns that point. */
  const cut = (at) => {
    const q = grid(at);
    let best = { d: Infinity };
    for (const n of used()) {
      const id = n < 0 ? ~n : n;
      whole(world.arcs[id]).forEach((p, i, all) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best.d) best = { d, id, i, all }; });
    }
    const { id, i, all } = best;
    if (i === 0 || i === all.length - 1) return all[i];
    world.arcs[id] = steps(all.slice(0, i + 1));
    const next = world.arcs.push(steps(all.slice(i))) - 1;
    for (const g of geoms) if (g.arcs) g.arcs = JSON.parse(JSON.stringify(g.arcs), (_, v) => (Array.isArray(v) && typeof v[0] === 'number' ? v.flatMap((n) => (n === id ? [id, next] : n === ~id ? [~next, ~id] : [n])) : v));
    return all[i];
  };
  const north = cut([35.6278, 33.2746]), south = cut([35.6098, 32.6826]);
  // The line of 1923: down the upper Jordan, along the east of Lake Tiberias, to the Yarmouk.
  const line = [[35.66, 33.23], [35.64, 33.15], [35.628, 33.05], [35.625, 32.95], [35.638, 32.89], [35.652, 32.83], [35.65, 32.76]].map(grid);
  const mid = world.arcs.push(steps([north, ...line, south])) - 1;
  const ring = used();
  const start = (n) => { const a = whole(world.arcs[n < 0 ? ~n : n]); return String(n < 0 ? a.at(-1) : a[0]); };
  const i = ring.findIndex((n) => start(n) === String(north)), j = ring.findIndex((n) => start(n) === String(south));
  if (i < 0 || j < 0) fail('the Golan Heights could not be cut out');
  const run = (a, b) => (a < b ? ring.slice(a, b) : [...ring.slice(a), ...ring.slice(0, b)]);
  const one = [...run(j, i), mid], two = [...run(i, j), ~mid]; // south to north and back down the line; the other side of it
  const golan = [one, two].find((r) => geoContains(feature(world, { type: 'Polygon', arcs: [r] }), [35.8, 33]));
  const size = golan && geoArea(feature(world, { type: 'Polygon', arcs: [golan] })) * 40589641;
  if (!(size > 800 && size < 1600)) fail(`the Golan Heights measure ${size} km²`);
  const main = golan === one ? two : one;
  const join = (g, extra) => { g.arcs = mergeArcs(world, [g, { type: 'Polygon', arcs: [extra] }]).arcs; g.type = 'MultiPolygon'; };
  join(syria, golan);
  join(palestine, main);
  geoms.splice(geoms.indexOf(rest), 1);
  console.log(`Palestine: ${palestine.arcs.length} polygon(s), Syria: ${syria.arcs.length}, Golan Heights ${size.toFixed(0)} km²`);
}

const countPoints = (t) => t.arcs.reduce((n, a) => n + a.length, 0);
/** Drop rings that simplification collapsed or turned inside out: on a sphere those would fill the whole globe. */
function clean(topo) {
  for (const g of topo.objects.countries.geometries) {
    if (!g.type || !g.arcs) { g.type = null; continue; }
    const ok = [];
    for (const p of polys(g)) {
      const area = (ring) => geoArea(feature(topo, { type: 'Polygon', arcs: [ring] }));
      const real = p.map((ring) => ({ ring, a: area(ring) })).filter(({ a }) => a > 1e-9 && a < 4 * Math.PI - 1e-9);
      // The coast is the ring that encloses less than half the globe. (Antarctica lists an empty ring at the pole first.)
      const outer = real.filter(({ a }) => a < 6);
      if (outer.length === 1) ok.push([outer[0].ring, ...real.filter((r) => r !== outer[0]).map((r) => r.ring)]);
    }
    if (ok.length) { g.type = 'MultiPolygon'; g.arcs = ok; } else { g.type = null; delete g.arcs; }
  }
  topo.objects.countries.geometries = topo.objects.countries.geometries.filter((g) => g.type);
  return topo;
}
clean(world);
const weighted = simp.presimplify(world, simp.sphericalTriangleArea);
const level = (minArea, minRing) => {
  let t = simp.simplify(weighted, minArea);
  t = simp.filter(t, simp.filterWeight(t, minRing, simp.sphericalRingArea));
  return compact(t);
};
/** Drop the simplification weight stored with each point, then delta-encode. */
const compact = (t) => clean(quantize({ ...t, arcs: t.arcs.map((a) => a.map(([x, y]) => [x, y])) }, 1e5));
// 0: whole-world view, 1: a continent, 2: everything, 3: whole-world view of the globe while it spins.
const levels = [level(5e-6, 1e-5), level(5e-7, 1e-6), compact(weighted), level(3e-5, 5e-5)];
// The striped area only matters when zoomed in.
delete levels[0].objects.striped;
delete levels[3].objects.striped;
levels.forEach((t, i) => {
  const json = JSON.stringify(t);
  writeFileSync(new URL(`../src/data/world-${i}.json`, import.meta.url), json);
  console.log(`world-${i}: ${countPoints(t)} points, ${(json.length / 1024).toFixed(0)} KB, ${t.objects.countries.geometries.length} shapes`);
});

// ---- Anchor point (label, dot, fly-to target): the roomiest spot inside the largest polygon ---
function anchorOf(code) {
  const g = shapeOf(code)[0];
  if (!g) fail(`no shape for ${code}`);
  const list = polys(g).map((arcs) => feature(world, { type: 'Polygon', arcs }).geometry);
  const main = list.sort((a, b) => geoArea(b) - geoArea(a))[0];
  let prev;
  const rings = main.coordinates.map((r) => r.map(([x, y]) => {
    if (prev !== undefined) x += Math.round((prev - x) / 360) * 360;
    prev = x;
    return [x, y];
  }));
  const ys = rings[0].map((p) => p[1]);
  const cos = Math.cos(((Math.min(...ys) + Math.max(...ys)) / 2) * Math.PI / 180);
  const flat = rings.map((r) => r.map(([x, y]) => [x * cos * 0.6, y])); // squash: labels are wide, so prefer wide spots
  const dist = (px, py) => {
    let inside = false, min = Infinity;
    for (const r of flat) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], [bx, by] = r[j];
      if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
      min = Math.min(min, (ax + t * dx - px) ** 2 + (ay + t * dy - py) ** 2);
    }
    return (inside ? 1 : -1) * Math.sqrt(min);
  };
  const xs = flat[0].map((p) => p[0]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let best = [(x0 + x1) / 2, (y0 + y1) / 2, -Infinity];
  for (let pass = 0; pass < 4; pass++) {
    const nx = (x1 - x0) / 24, ny = (y1 - y0) / 24;
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
      const x = x0 + i * nx, y = y0 + j * ny, d = dist(x, y);
      if (d > best[2]) best = [x, y, d];
    }
    [x0, x1, y0, y1] = [best[0] - 1.5 * nx, best[0] + 1.5 * nx, best[1] - 1.5 * ny, best[1] + 1.5 * ny];
  }
  const lon = ((best[0] / cos / 0.6 + 540) % 360) - 180;
  const at = [+lon.toFixed(3), +best[1].toFixed(3)];
  // How far the country extends around the anchor, ignoring distant or minor parts (Alaska, French Guiana...).
  const area = geoArea(main);
  const parts = list.filter((p) => p === main || (geoArea(p) > area * 0.05 && geoDistance(p.coordinates[0][0], at) < 0.4));
  const reach = Math.max(...parts.flatMap((p) => p.coordinates[0].map((q) => geoDistance(q, at))));
  // Room for a name: the width of the country along the anchor's parallel, centred on the anchor.
  let left = Infinity, right = Infinity;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j];
    if (ay > best[1] === by > best[1]) continue;
    const gap = ((bx - ax) * (best[1] - ay)) / (by - ay) + ax - best[0] / cos / 0.6;
    if (gap < 0) left = Math.min(left, -gap); else right = Math.min(right, gap);
  }
  const room = (2 * Math.min(left, right) * Math.PI / 180) * Math.cos((best[1] * Math.PI) / 180);
  return { at, room: +room.toFixed(4), area: +area.toPrecision(4), reach: +reach.toFixed(4) };
}

const inQuiz = new Map(quiz.map((c) => [c.cca3, c]));
// Land neighbours, both ways round (the source lists India as a neighbour of Sri Lanka, but not the reverse).
const bordersOf = (c) => [...c.borders.filter((b) => inQuiz.get(b)?.borders.includes(c.cca3)), ...(moreBorders[c.cca3] ?? [])];
const capitalKeys = (c, names) => [...new Set([...names, ...(capitalAliases[c.cca3] ?? []), ...(localCapitals[c.cca3]?.split('|') ?? [])].map(normalize))];
mkdirSync(new URL('../public/flags/', import.meta.url), { recursive: true });

const out = quiz.map((c) => {
  const shapes = shapeOf(c.cca3).length;
  const dotOnly = c.cca3 === 'TUV';
  if (shapes !== (dotOnly ? 0 : 1)) fail(`${c.name.common} has ${shapes} shapes`);
  // Tuvalu has no shape in the 50m file: a dot on Funafuti.
  const { at, area, reach, room } = dotOnly ? { at: [179.2, -8.52], area: 0, reach: 0, room: 0 } : anchorOf(c.cca3);
  if (c.cca3 === 'KIR') at.splice(0, 2, 173, 1.42); // Tarawa, the capital, rather than remote Kiritimati
  copyFileSync(require.resolve(`world-countries/data/${c.cca3.toLowerCase()}.svg`), new URL(`../public/flags/${c.cca3}.svg`, import.meta.url));
  return {
    id: c.cca3, name: c.name.common, continent: continentOf(c),
    capital: (capitals[c.cca3] ?? c.capital).join(' / '), at, area, reach, room, keys: keysFor(c),
    capitalKeys: capitalKeys(c, capitals[c.cca3] ?? c.capital), borders: bordersOf(c), km2: areas[c.cca3] ?? c.area, landlocked: c.landlocked,
    languages: languages[c.cca3] ?? [...Object.values(c.languages), ...(c.cca3 === 'ZAF' ? ['South African Sign Language'] : [])], euro: (!!c.currencies.EUR && c.cca3 !== 'ZWE') || c.cca3 === 'BGR',
  };
}).sort((a, b) => a.name.localeCompare(b.name, 'en'));

// ---- Checks on the answers ---------------------------------------------------
const owner = new Map();
for (const c of out) for (const k of c.keys) {
  if (owner.has(k) && owner.get(k) !== c.id) fail(`"${k}" means both ${owner.get(k)} and ${c.id}`);
  owner.set(k, c.id);
}
const waits = [];
for (const [k, id] of owner) {
  const o = [...owner].find(([k2, id2]) => id2 !== id && k2.startsWith(k));
  if (o) waits.push(`${k}(${id})<${o[0]}`);
}
console.log('Answers that must wait:', waits.join(', '));
const per = {};
out.forEach((c) => (per[c.continent] = (per[c.continent] ?? 0) + 1));
console.log(out.length, 'countries', per);
writeFileSync(new URL('../src/data/countries.json', import.meta.url), JSON.stringify(out));
if (process.argv.includes('-v')) console.log(out.filter((c) => c.area < 2e-4).map((c) => [c.id, c.at.join(), (c.area * 40589641).toFixed(0)].join(':')).join(' '),
  ['USA','RUS','FRA','NOR','IDN','FJI','NZL','CHL','VNM','UKR'].map((i)=>i+out.find(c=>c.id===i).at));
