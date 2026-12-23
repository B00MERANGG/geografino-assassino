import { geoContains, geoDistance, geoGraticule, geoInterpolate, geoNaturalEarth1, geoPath } from 'd3-geo';
import type { GeoContext } from 'd3-geo';
import { interpolateZoom } from 'd3-interpolate';
import { pointer, select } from 'd3-selection';
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomTransform } from 'd3-zoom';
import { bright, clouds, starGroups } from './sky';
import { RAD, countries, dot, toVec, type Continent, type Country, type Level, type LonLat, type Poly, type Shape, type Vec } from './world';

export type Projection = 'flat' | 'globe';
export type Mark = 'found' | 'missed' | 'wrong';
export interface Hit { country?: Country; name: string }
export interface Pin { at: LonLat; colour: string; name?: string }
export interface Insets { top: number; right: number; bottom: number; left: number }
type Point = [number, number];

export interface Palette {
  space: string; sea: string; seaEdge: string; grid: string; land: string; other: string;
  border: string; missed: string; wrong: string; ink: string; hover: string;
  /** Country names that don't fit inside their country. */
  outInk: string; outHalo: string;
  /** Names of oceans, and the lines engraved along coasts. */
  water: string; coast: string;
  /** What the flat map lies on, and the scale printed along its edge. */
  table: string; ring: string; ringInk: string;
  /** The darker band along the inside of every border. */
  band: string;
  continents: Record<Continent, string>;
}

const FONT = "'Libre Caslon Text', Georgia, serif";
/** Atlas convention: water is lettered in italics. */
const WATER_FONT = "'Libre Caslon Text', Georgia, serif";
const TRACKING = 0.07; // letter-spacing of country names, in em
const OCEANS: [string, LonLat][] = [
  ['Pacific Ocean', [-150, 22]], ['Atlantic Ocean', [-42, 30]], ['Indian Ocean', [78, -22]], ['Pacific Ocean', [-122, -30]],
  ['Atlantic Ocean', [-14, -24]], ['Southern Ocean', [70, -57]], ['Pacific Ocean', [160, 24]],
];
const PULSE_MS = 1200;
const UNIT = 100; // flat-map units per radian; shapes are cached at this scale
const MAX_ZOOM = 70;
/** Pixels per radian above which the next level of detail is needed. */
const DETAIL = [560, 1900];
/** Points we can afford to project per frame while the globe is moving. */
const MOVING_POINTS = 9000;

const flatProjection = geoNaturalEarth1().scale(UNIT).translate([0, 0]).precision(0.01);
const [[, FLAT_TOP], [FLAT_RIGHT]] = geoPath(flatProjection).bounds({ type: 'Sphere' });

/** Centre and extent (degrees of arc) of each continent. */
const REGION_VIEW: Record<Continent, [number, number, number, number]> = {
  Africa: [17, 1, 76, 78],
  Europe: [14, 53, 46, 38],
  Asia: [88, 27, 104, 76],
  'North America': [-92, 40, 84, 72],
  'South America': [-60, -22, 52, 72],
  Oceania: [153, -17, 82, 62],
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lettering = (c: Country) => (c.tiny ? c.name : c.name.toUpperCase());
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** Forwards drawing to a Path2D while recording its bounding box. */
class BoxedPath implements GeoContext {
  path = new Path2D();
  box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  private grow(x: number, y: number) {
    const b = this.box;
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x;
    if (y > b[3]) b[3] = y;
  }
  beginPath() {}
  moveTo(x: number, y: number) { this.grow(x, y); this.path.moveTo(x, y); }
  lineTo(x: number, y: number) { this.grow(x, y); this.path.lineTo(x, y); }
  arc(x: number, y: number, r: number, a: number, b: number) { this.path.arc(x, y, r, a, b); }
  closePath() { this.path.closePath(); }
}

const toFlat = (geo: GeoJSON.Geometry | { type: 'Sphere' }) => {
  const out = new BoxedPath();
  geoPath(flatProjection, out)(geo as GeoJSON.Geometry);
  return { path: out.path, box: out.box };
};

interface Flight { start: number; ms: number; at: (t: number) => void }

export class WorldMap {
  mode: Projection = 'flat';
  /** `place` is where on Earth the click was, undefined beside the globe. */
  onClick: (hit: Hit | undefined, touch: boolean, place?: LonLat) => void = () => {};
  /** For the menu: radius in pixels of a globe that only spins, without names, dots or zoom. */
  orb = 0;
  /** Called after every frame drawn, to move things that are pinned to the map. */
  onDraw?: () => void;
  /** Country to outline, e.g. the one whose hints are open. */
  selected?: string;

  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private levels: (Level | undefined)[] = [];
  private marks = new Map<string, { mark: Mark; since: number; tint?: string }>();
  private inPlay: (c: Country) => boolean = () => true;
  private hover?: Hit;

  /** What is on screen. `cur` eases towards `target`, which d3-zoom controls. */
  private cur = { x: 0, y: 0, k: 1 };
  private target = { x: 0, y: 0, k: 1 };
  private tau = 0; // easing time in ms; 0 = follow immediately
  private anchor: Point = [0, 0];
  private centre: LonLat = [12, 8]; // globe only
  private ball: Point = [0, 0]; // where the globe sits; follows the free part of the screen
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** Boxes of the labels on screen, for tests. */
  labelBoxes: [number, number, number, number][] = [];
  private flight?: Flight;
  private stuck: Pin[] = [];
  private dragging = false;
  private trail: { t: number; x: number; y: number }[] = [];

  private frame = 0;
  private last = 0;
  private dirty = true;
  private settle?: ReturnType<typeof setTimeout>;
  private moving = false;
  private shown = new Map<string, number>(); // label -> time it appeared
  private widths = new Map<string, number>();
  private tags = new Map<string, HTMLCanvasElement>();
  private stripes?: CanvasPattern | null;
  /** Globe axes: towards the viewer, right and up. */
  private eye: Vec = [1, 0, 0];
  private right: Vec = [0, 1, 0];
  private up: Vec = [0, 0, 1];
  private reach = Math.PI / 2;
  /** The map without dots, labels and effects, kept while only those change or while the flat map moves. */
  private base2d = document.createElement('canvas').getContext('2d')!;
  private snap?: { x: number; y: number; k: number; lon: number; lat: number; mode: Projection; mx: number; my: number };
  private batch?: { key: number; fills: Map<string, Path2D>; lines: Path2D; coast: Path2D };
  private flatSphere = toFlat({ type: 'Sphere' }).path;
  private flatGrid = toFlat(geoGraticule().step([20, 20])()).path;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private byArea = [...countries].sort((a, b) => b.size - a.size);
  private zoomer = zoom<HTMLCanvasElement, unknown>();

  constructor(private canvas: HTMLCanvasElement, private palette: Palette) {
    this.ctx = canvas.getContext('2d')!;
    this.bindGestures();
    document.fonts?.addEventListener('loadingdone', () => { this.widths.clear(); this.tags.clear(); this.redraw(); });
  }

  // ---- Public API ----------------------------------------------------------

  setLevel(n: number, level: Level) { this.levels[n] = level; this.stale(); this.redraw(); }

  setPalette(p: Palette) { this.palette = p; this.stripes = undefined; this.tags.clear(); this.stale(); this.redraw(); }

  setGame(inPlay: (c: Country) => boolean) { this.inPlay = inPlay; this.stale(); this.redraw(); }

  clearMarks() { this.marks.clear(); this.shown.clear(); this.stale(); this.redraw(); }

  mark(id: string, mark: Mark | undefined, animate = false) {
    if (mark) this.marks.set(id, { mark, since: animate ? performance.now() : -Infinity });
    else this.marks.delete(id);
    this.stale();
    this.redraw();
  }

  /** Give a country any colour. */
  paint(id: string, tint: string, { animate = false } = {}) {
    this.marks.set(id, { mark: 'found', tint, since: animate ? performance.now() : -Infinity });
    this.stale();
    this.redraw();
  }

  /** The most detailed outline loaded so far. */
  polysOf(id: string): Poly[] { return this.bestLevel(2)?.shapes.find((s) => s.country?.id === id)?.polys ?? []; }

  /** The simplest outline, for small pictures. */
  roughPolysOf(id: string): Poly[] { return (this.levels[3] ?? this.bestLevel(2))?.shapes.find((q) => q.country?.id === id)?.polys ?? []; }

  private stale() { this.snap = undefined; this.batch = undefined; }

  redraw() {
    this.dirty = true;
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  /** Set the canvas size and how much of each edge is covered by bars and panels. */
  resize(w: number, h: number, insets: Insets) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const first = !this.w;
    const centre = first ? undefined : this.centreOf(); // before the free part of the screen changes
    const scale = first ? 0 : this.scale;
    const base = first ? 0 : this.base();
    this.insets = insets;
    this.redraw();
    if (w === this.w && h === this.h && dpr === this.dpr) {
      if (Math.abs(this.base() - base) > 0.01) this.refit(centre!, scale);
      return;
    }
    this.w = w; this.h = h; this.dpr = dpr;
    this.ball = this.safeCentre();
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.tags.clear();
    this.stale();
    this.updateExtent();
    if (first) this.place(...this.homeView());
    else { this.flight = undefined; this.place(centre!, scale); }
    this.draw(performance.now()); // now, so that resizing doesn't flash an empty canvas
  }

  /** A side panel opened or closed: the zoom range changed, but nothing on screen should jump. */
  private refit(centre: LonLat, scale: number) {
    const ball = this.ball;
    this.flight = undefined;
    this.updateExtent();
    this.place(centre, scale, 0.1);
    this.ball = ball;
    if (this.cur.k < 1) this.reset();
  }

  setMode(mode: Projection) {
    if (mode === this.mode) return;
    const centre = this.centreOf();
    const wasOut = this.cur.k < 1.02;
    const scale = this.scale;
    this.flight = undefined;
    this.mode = mode;
    this.updateExtent();
    this.place(centre, wasOut ? 0 : scale);
  }

  zoomBy(factor: number) {
    if (this.flight) this.cancelFlight();
    const [x, y] = this.safeCentre();
    const t = this.target;
    const k = clamp(t.k * factor, 1, this.maxK());
    const r = k / t.k;
    this.anchor = [x, y];
    this.setTarget({ k, x: x - (x - t.x) * r, y: y - (y - t.y) * r }, 110);
  }

  reset() { this.fly(...this.homeView()); }

  flyToRegion(region: Continent) {
    const [lon, lat, w, h] = REGION_VIEW[region];
    const { width, height } = this.safeSize();
    this.fly([lon, lat], Math.min(width / (w * RAD), height / (h * RAD)));
  }

  /** Turn the globe to a place, optionally starting from another. */
  turnTo(to: LonLat, from?: LonLat) {
    if (from) this.place(from, this.scale);
    this.fly(to, this.scale);
  }

  /** Where something stands that rises from the globe; `height` in globe radii. `front` runs from 1 (facing us) to -1. */
  raise(p: LonLat, height: number): { foot: Point; tip: Point; front: number } {
    this.syncGlobe();
    const v = toVec(p), x = this.scale * dot(v, this.right), y = -this.scale * dot(v, this.up);
    const at = (k: number): Point => [this.ball[0] + x * k, this.ball[1] + y * k];
    return { foot: at(1), tip: at(1 + height), front: dot(v, this.eye) };
  }

  /** Pins stuck in the map. */
  get pins() { return this.stuck; }
  set pins(p: Pin[]) { this.stuck = p; this.redraw(); }

  private placeAt(x: number, y: number): LonLat | undefined {
    if (this.mode === 'globe') {
      this.syncGlobe();
      return Math.hypot(x - this.ball[0], y - this.ball[1]) > this.scale ? undefined : this.invertGlobe(x, y);
    }
    const z = this.scale / UNIT;
    return this.invertFlat((x - this.cur.x) / z, (y - this.cur.y) / z);
  }

  /** Go to a spot, not too close, so that what surrounds it stays in view. */
  flyToPlace(p: LonLat) { this.fly(p, Math.min(this.scale, this.base() * 1.6)); }

  /** Show several countries at once. */
  flyToAll(some: Country[]) {
    if (some.length === 1) return this.fly(some[0].at, this.fitScale(some[0], clamp(70 / some[0].size, this.base() * 1.5, this.base() * 6)));
    const sum = [0, 1, 2].map((i) => some.reduce((n, c) => n + c.vec[i], 0)), l = Math.hypot(...sum) || 1;
    const mid: Vec = [sum[0] / l, sum[1] / l, sum[2] / l];
    const reach = Math.max(...some.map((c) => Math.acos(Math.min(1, dot(c.vec, mid))) + Math.min(c.reach, 0.35)));
    const { width, height } = this.safeSize();
    this.fly([Math.atan2(mid[1], mid[0]) / RAD, Math.asin(clamp(mid[2], -1, 1)) / RAD], (0.46 * Math.min(width, height)) / reach);
  }

  /** Go to a country, close enough to see it well. */
  flyToCountry(c: Country) {
    this.fly(c.at, this.fitScale(c, clamp(110 / Math.max(c.size, 1e-6), 0, 5200)));
  }

  /** Spin the globe a few times and stop at a country. Returns how long that takes, in ms. */
  whirl(c: Country): number {
    if (this.mode === 'flat' || this.calm.matches) { this.flyToCountry(c); return this.calm.matches ? 0 : 1500; }
    const [lon, lat] = this.centre, s0 = this.scale;
    const turn = ((lon - c.at[0] + 720) % 360) + 720;
    const s1 = clamp(this.fitScale(c, 60 / Math.max(c.size, 1e-6)), this.base(), 1500);
    const ms = 2600;
    this.flight = {
      start: performance.now(), ms,
      at: (t) => {
        const u = easeOut(t), out = Math.min(1, t * 4), zoomIn = Math.max(0, t - 0.6) / 0.4;
        const s = s0 + (this.base() - s0) * out + (s1 - this.base()) * zoomIn * zoomIn * (3 - 2 * zoomIn);
        this.centre = [((lon - turn * u + 1980) % 360) - 180, lat + (c.at[1] - lat) * u];
        this.cur = { x: this.w / 2, y: this.h / 2, k: s / this.base() };
        this.target = { ...this.cur };
        this.tau = 0;
      },
    };
    this.redraw();
    return ms;
  }

  /** After a correct answer: move only if the country is out of view or too small to make out. */
  showFound(c: Country) {
    const visible = !this.flight && this.inView(c);
    const legible = c.size * this.scale >= 6 || this.scale >= 1500;
    if (visible && legible) return;
    this.fly(c.at, this.fitScale(c, clamp(this.scale, Math.min(1600, 34 / Math.max(c.size, 1e-6)), 2600)));
  }

  /** Turn to a country that is out of sight, without zooming. */
  turnIfHidden(c: Country) { if (!this.inView(c)) this.turnTo(c.at); }

  private inView(c: Country): boolean {
    const at = this.project(c.at), i = this.insets;
    return !!at && at[0] > i.left + 12 && at[0] < this.w - i.right - 12 && at[1] > i.top + 12 && at[1] < this.h - i.bottom - 12;
  }

  /** Longitude and latitude at the middle of the screen. */
  centreOf(): LonLat {
    if (this.mode === 'globe') return [...this.centre];
    const z = this.scale / UNIT;
    const [mx, my] = this.safeCentre();
    return this.invertFlat((mx - this.cur.x) / z, (my - this.cur.y) / z);
  }

  /** Pixels per radian at the centre of the map. */
  get scale() { return this.cur.k * this.base(); }

  project(p: LonLat): Point | undefined {
    if (this.mode === 'flat') {
      const q = flatProjection(p)!;
      const z = this.scale / UNIT;
      return [q[0] * z + this.cur.x, q[1] * z + this.cur.y];
    }
    this.syncGlobe();
    const v = toVec(p);
    if (dot(v, this.eye) < 0.05) return undefined;
    return [this.ball[0] + this.scale * dot(v, this.right), this.ball[1] - this.scale * dot(v, this.up)];
  }

  hit(x: number, y: number, touch: boolean): Hit | undefined {
    const near = this.nearestDot(x, y);
    const direct = this.shapeAt(x, y);
    if (near && near.d <= near.r + (touch ? 6 : 3)) {
      // Beside a small neighbour (Qatar and Bahrain), the closer centre wins.
      const at = direct?.country && this.inPlay(direct.country) ? this.project(direct.country.at) : undefined;
      if (!at || Math.hypot(at[0] - x, at[1] - y) >= near.d) return near.c;
    }
    if (direct?.country && this.inPlay(direct.country)) return direct;
    if (near && near.d <= near.r + (touch ? 18 : 10)) return near.c;
    if (direct) return direct;
    // Just off a coast or an islet: look around the pointer.
    const r = touch ? 12 : 6;
    for (let a = 0; a < 8; a++) {
      const s = this.shapeAt(x + r * Math.cos((a * Math.PI) / 4), y + r * Math.sin((a * Math.PI) / 4));
      if (s) return s;
    }
    return undefined;
  }

  // ---- Camera ----------------------------------------------------------------

  /** Pixels per radian when fully zoomed out. */
  private base() {
    if (this.orb) return this.orb;
    // Use the layout viewport, so that a phone keyboard opening doesn't change the zoom range.
    const h = Math.max(200, window.innerHeight - 110);
    const w = Math.max(200, this.w - this.insets.left - this.insets.right);
    if (this.mode === 'globe') return Math.min(w, h) * 0.45;
    return UNIT * Math.min((w - 16) / (2 * FLAT_RIGHT), h / (-2 * FLAT_TOP));
  }

  private homeView(): [LonLat, number] {
    if (this.mode === 'globe') return [[15, 15], this.base()];
    const { width, height } = this.safeSize();
    // A whole-world strip is tiny on a tall phone, so start a bit closer there.
    const fill = (0.8 * height) / (-2 * FLAT_TOP) * UNIT;
    return width < height ? [[16, 14], Math.max(this.base(), fill)] : [[0, 0], this.base()];
  }

  private maxK() {
    if (this.orb) return 1;
    const flatBase = UNIT * Math.min((this.w - 16) / (2 * FLAT_RIGHT), window.innerHeight / (-2 * FLAT_TOP));
    return (MAX_ZOOM * Math.max(flatBase, 200)) / this.base();
  }

  private safeSize() {
    const i = this.insets;
    return { width: Math.max(120, this.w - i.left - i.right - 24), height: Math.max(100, this.h - i.top - i.bottom - 24) };
  }

  private safeCentre(): Point {
    const i = this.insets;
    return [(i.left + this.w - i.right) / 2, (i.top + this.h - i.bottom) / 2];
  }

  /** `wanted`, lowered if the country would not fit on screen. */
  private fitScale(c: Country, wanted: number) {
    const { width, height } = this.safeSize();
    return Math.min(wanted, (0.46 * Math.min(width, height)) / Math.max(c.reach, 1e-4));
  }

  private updateExtent() {
    this.zoomer.scaleExtent([1, this.maxK()]).extent([[0, 0], [this.w, this.h]]);
  }

  private invertFlat(x: number, y: number): LonLat {
    const p = flatProjection.invert!([clamp(x, -FLAT_RIGHT, FLAT_RIGHT), clamp(y, FLAT_TOP * 0.999, -FLAT_TOP * 0.999)])!;
    return [clamp(p[0], -180, 180), clamp(p[1], -90, 90)];
  }

  /** Flat map: keep the middle of the screen on the map. */
  private constrain<T extends { x: number; y: number; k: number }>(t: T) {
    if (this.mode === 'globe') return { x: t.x, y: t.y, k: t.k };
    const z = (t.k * this.base()) / UNIT;
    const [mx, my] = this.safeCentre();
    return {
      k: t.k,
      x: clamp(t.x, mx - FLAT_RIGHT * z, mx + FLAT_RIGHT * z),
      y: clamp(t.y, my + FLAT_TOP * z, my - FLAT_TOP * z),
    };
  }

  private setTarget(t: { x: number; y: number; k: number }, tau: number) {
    this.target = this.constrain(t);
    this.tau = this.calm.matches ? 0 : tau;
    this.syncZoomer();
    this.redraw();
  }

  /** Tell d3-zoom where the view is, without firing its events. */
  private syncZoomer(t = this.target) {
    (this.canvas as unknown as { __zoom: ZoomTransform }).__zoom = zoomIdentity.translate(t.x, t.y).scale(t.k);
  }

  /** Jump so that `centre` is in the middle of the screen. */
  private place(centre: LonLat, scale: number, minK = 1) {
    const [mx, my] = this.safeCentre();
    const k = clamp(scale / this.base(), minK, this.maxK());
    if (this.mode === 'globe') {
      this.centre = centre;
      this.ball = [mx, my];
      this.cur = { x: mx, y: my, k };
    } else {
      const q = flatProjection(centre)!;
      const z = (k * this.base()) / UNIT;
      this.cur = this.constrain({ x: mx - q[0] * z, y: my - q[1] * z, k });
    }
    this.target = { ...this.cur };
    this.syncZoomer();
    this.touchMoving();
    this.redraw();
  }

  /** Smoothly bring a place to the middle of the free part of the screen. */
  private fly(to: LonLat, scale: number) {
    const s1 = clamp(scale, this.base(), this.maxK() * this.base());
    const s0 = this.scale;
    const [px, py] = this.safeCentre();
    let set: (u: number, s: number) => void;
    let distance: number; // in radians
    if (this.mode === 'globe') {
      const from = this.centre;
      const end = to;
      const path = geoInterpolate(from, end);
      distance = geoDistance(from, end);
      set = (u, s) => {
        const k = s / this.base();
        this.centre = distance > 1e-9 ? path(u) : end;
        this.cur = { x: this.w / 2, y: this.h / 2, k };
      };
    } else {
      const q = flatProjection(to)!;
      const z0 = s0 / UNIT;
      const ax = (this.w / 2 - this.cur.x) / z0, ay = (this.h / 2 - this.cur.y) / z0;
      const bx = q[0] - ((px - this.w / 2) * UNIT) / s1, by = q[1] - ((py - this.h / 2) * UNIT) / s1;
      distance = Math.hypot(bx - ax, by - ay) / UNIT;
      set = (u, s) => {
        const z = s / UNIT;
        this.cur = this.constrain({
          k: s / this.base(), x: this.w / 2 - (ax + (bx - ax) * u) * z, y: this.h / 2 - (ay + (by - ay) * u) * z,
        });
      };
    }
    // Zoom out, travel, zoom in: along the path of van Wijk & Nuij.
    const width = this.w;
    const path = interpolateZoom([0, 0, width / s0], [distance, 0, width / s1]);
    const at = (t: number) => {
      const [u, , w] = t >= 1 ? [distance, 0, width / s1] : path(t);
      set(distance > 1e-9 ? u / distance : 1, Math.max(width / w, Math.min(s0, this.base())));
      this.target = { ...this.cur };
      this.tau = 0;
    };
    if (this.calm.matches) { at(1); this.syncZoomer(); this.flight = undefined; this.redraw(); return; }
    this.flight = { start: performance.now(), ms: clamp(path.duration * 0.55, 380, 1500), at };
    this.redraw();
  }

  private cancelFlight() {
    this.flight = undefined;
    this.target = { ...this.cur };
    this.syncZoomer();
  }

  /** Globe centre that puts `place` at screen point `p`, keeping north up. */
  private centreFor(place: LonLat, p: Point, scale: number): LonLat {
    let x = (p[0] - this.ball[0]) / scale, y = -(p[1] - this.ball[1]) / scale;
    const r = Math.hypot(x, y);
    if (r > 0.95) { x *= 0.95 / r; y *= 0.95 / r; }
    const z = Math.sqrt(1 - x * x - y * y);
    const lat = place[1] * RAD;
    const turn = Math.asin(clamp(x / Math.max(Math.cos(lat), 1e-6), -1, 1));
    const phi = Math.atan2(Math.sin(lat), Math.cos(lat) * Math.cos(turn)) - Math.atan2(y, z);
    return [((place[0] - turn / RAD + 540) % 360) - 180, clamp(phi / RAD, -90, 90)];
  }

  /** Move the view from `cur` to `next`. On the globe this turns and scales it under the pointer. */
  private moveTo(next: { x: number; y: number; k: number }) {
    if (this.mode === 'globe') {
      const [px, py] = this.anchor;
      const c = this.cur;
      const from: Point = [((px - next.x) / next.k) * c.k + c.x, ((py - next.y) / next.k) * c.k + c.y];
      const R = this.scale;
      const off = Math.hypot(from[0] - this.ball[0], from[1] - this.ball[1]) / R;
      this.syncGlobe();
      const grabbed = off < 0.85 ? this.invertGlobe(from[0], from[1]) : undefined;
      const s = next.k * this.base();
      if (grabbed && Math.abs(grabbed[1]) < 78 && Math.abs(this.centre[1]) < 80) {
        this.centre = this.centreFor(grabbed, this.anchor, s);
      } else if (Math.abs(next.k / c.k - 1) < 1e-6) {
        const lat = this.centre[1];
        const lon = this.centre[0] - (px - from[0]) / s / RAD / Math.max(0.25, Math.cos(lat * RAD));
        this.centre = [((lon + 540) % 360) - 180, clamp(lat + (py - from[1]) / s / RAD, -90, 90)];
      }
    }
    this.cur = next;
  }

  private bindGestures() {
    const { canvas } = this;
    const sel = select(canvas);
    // Catch the map where it is drawn, not where it was heading. Runs before d3-zoom's own handlers.
    canvas.addEventListener('pointerdown', () => {
      this.cancelFlight();
      this.trail = [];
    }, { capture: true });
    canvas.addEventListener('wheel', () => { if (this.flight) this.cancelFlight(); }, { capture: true, passive: true });

    this.zoomer
      .clickDistance(5)
      .constrain((t) => {
        const c = this.constrain(t);
        return zoomIdentity.translate(c.x, c.y).scale(c.k);
      })
      .on('start', (e: D3ZoomEvent<HTMLCanvasElement, unknown>) => {
        this.dragging = !!e.sourceEvent && e.sourceEvent.type !== 'wheel';
      })
      .on('zoom', (e: D3ZoomEvent<HTMLCanvasElement, unknown>) => {
        const ev = e.sourceEvent as MouseEvent | TouchEvent | WheelEvent | undefined;
        if (!ev) return;
        const touches = 'touches' in ev ? [...ev.touches].slice(0, 2) : [];
        const pts = touches.length ? touches.map((t) => pointer(t, canvas)) : [pointer(ev, canvas)];
        this.anchor = [
          pts.reduce((n, p) => n + p[0], 0) / pts.length,
          pts.reduce((n, p) => n + p[1], 0) / pts.length,
        ];
        const { x, y, k } = e.transform;
        this.target = { x, y, k };
        this.tau = ev.type === 'wheel' && !this.calm.matches ? 70 : 0;
        if (ev.type !== 'wheel') {
          if (pts.length === 1) this.trail.push({ t: performance.now(), x: this.anchor[0], y: this.anchor[1] });
          else this.trail = [];
          if (this.trail.length > 12) this.trail.shift();
        }
        this.redraw();
      })
      .on('end', () => {
        if (this.dragging) this.glide();
        this.dragging = false;
        this.redraw();
      });
    sel.call(this.zoomer).on('dblclick.zoom', null);

    canvas.addEventListener('click', (e) => {
      const [x, y] = pointer(e, canvas);
      const touch = (e as PointerEvent).pointerType === 'touch';
      this.onClick(this.hit(x, y, touch), touch, this.placeAt(x, y));
    });
    let pending = false;
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || e.buttons || pending) return;
      pending = true;
      const [x, y] = pointer(e, canvas);
      requestAnimationFrame(() => {
        pending = false;
        if (this.moving) return;
        this.setHover(this.hit(x, y, false));
      });
    });
    canvas.addEventListener('pointerleave', () => this.setHover(undefined));
  }

  private setHover(hit?: Hit) {
    if (this.orb || hit?.name === this.hover?.name) return;
    this.hover = hit;
    this.canvas.style.cursor = hit?.country && this.inPlay(hit.country) ? 'pointer' : '';
    this.redraw();
  }

  /** Let a flicked map coast to a stop. */
  private glide() {
    const now = performance.now();
    const recent = this.trail.filter((p) => now - p.t < 90);
    this.trail = [];
    if (this.calm.matches || recent.length < 2) return;
    const a = recent[0], b = recent[recent.length - 1];
    const dt = Math.max(b.t - a.t, 16);
    const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt; // px per ms
    if (Math.hypot(vx, vy) < 0.15) return;
    const tau = 260;
    this.setTarget({ x: this.target.x + vx * tau, y: this.target.y + vy * tau, k: this.target.k }, tau);
  }

  // ---- Frame loop --------------------------------------------------------------

  private touchMoving() {
    this.moving = true;
    clearTimeout(this.settle);
    this.settle = setTimeout(() => { this.moving = false; this.redraw(); }, 140);
  }

  private tick = (now: number) => {
    this.frame = 0;
    if (!this.w) return;
    const dt = Math.min(64, now - this.last || 16);
    this.last = now;
    let again = false;
    if (this.flight) {
      const t = clamp((now - this.flight.start) / this.flight.ms, 0, 1);
      this.flight.at(t);
      if (t >= 1) { this.flight = undefined; this.syncZoomer(); } else again = true;
      this.touchMoving();
      this.dirty = true;
    } else {
      const c = this.cur, g = this.target;
      const gap = Math.max(Math.abs(g.x - c.x), Math.abs(g.y - c.y), (Math.abs(g.k - c.k) / c.k) * this.w);
      if (gap > 0) {
        const f = this.tau && gap > 0.3 ? 1 - Math.exp(-dt / this.tau) : 1;
        this.moveTo(f === 1 ? { ...g } : { x: c.x + (g.x - c.x) * f, y: c.y + (g.y - c.y) * f, k: c.k + (g.k - c.k) * f });
        this.touchMoving();
        this.dirty = true;
        again = f !== 1;
      }
    }
    if (this.mode === 'globe') {
      const [mx, my] = this.safeCentre(), [bx, by] = this.ball;
      if (mx !== bx || my !== by) {
        const near = this.calm.matches || Math.hypot(mx - bx, my - by) < 0.5;
        const f = near ? 1 : 1 - Math.exp(-dt / 110);
        this.ball = near ? [mx, my] : [bx + (mx - bx) * f, by + (my - by) * f];
        this.touchMoving();
        this.dirty = true;
        again ||= !near;
      }
    }
    if (this.dirty) again = this.draw(now) || again;
    this.dirty = again;
    if (again && !this.frame) this.frame = requestAnimationFrame(this.tick);
  };

  // ---- Drawing -------------------------------------------------------------------

  private syncGlobe() {
    const lon = this.centre[0] * RAD, lat = this.centre[1] * RAD;
    const sl = Math.sin(lon), cl = Math.cos(lon), sp = Math.sin(lat), cp = Math.cos(lat);
    this.eye = [cp * cl, cp * sl, sp];
    this.right = [-sl, cl, 0];
    this.up = [-sp * cl, -sp * sl, cp];
    const [bx, by] = this.ball;
    const view = Math.hypot(Math.max(bx, this.w - bx), Math.max(by, this.h - by)) / this.scale;
    this.reach = view >= 1 ? Math.PI / 2 : Math.asin(view);
  }

  /** Place under a screen point that is on the globe. Call syncGlobe first. */
  private invertGlobe(sx: number, sy: number): LonLat {
    const x = (sx - this.ball[0]) / this.scale, y = -(sy - this.ball[1]) / this.scale;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const [a, b, c] = [0, 1, 2].map((i) => x * this.right[i] + y * this.up[i] + z * this.eye[i]);
    return [Math.atan2(b, a) / RAD, Math.asin(clamp(c, -1, 1)) / RAD];
  }

  private bestLevel(n: number): Level | undefined {
    for (let i = n; i >= 0; i--) if (this.levels[i]) return this.levels[i];
    return this.levels.find((l) => l);
  }

  private pickLevel(): Level | undefined {
    const s = this.scale;
    const n = s < DETAIL[0] ? 0 : s < DETAIL[1] ? 1 : 2;
    if (this.mode === 'flat' || !this.moving) return this.bestLevel(n);
    for (let i = n; i >= 0; i--) {
      const level = this.levels[i];
      if (!level) continue;
      let points = 0;
      for (const shape of level.shapes) for (const p of shape.polys) if (this.onGlobe(p)) points += p.points;
      if (points <= MOVING_POINTS) return level;
    }
    return this.levels[3] ?? this.bestLevel(0);
  }

  private onGlobe(p: Poly) {
    const a = this.reach + p.radius;
    return a >= Math.PI || dot(p.mid, this.eye) > Math.cos(a);
  }

  /**
   * Project polygons onto the globe. Same picture as d3's orthographic projection, but much faster:
   * the points are ready-made unit vectors, and those behind the globe slide to its rim instead of being
   * clipped. That works because no landmass spans more than a quarter turn.
   */
  private globePath(polys: Poly[], path = new Path2D()): Path2D {
    const R = this.scale, [cx, cy] = this.ball;
    const [ex, ey, ez] = this.eye, [rx, ry] = this.right, [ux, uy, uz] = this.up;
    const near = this.moving ? 1 : 0.25; // squared px: skip points closer than this to the previous one
    for (const poly of polys) {
      const whole = dot(poly.mid, this.eye) > Math.sin(Math.min(poly.radius, Math.PI / 2)); // all on the near side
      if (!whole && !this.anyInFront(poly.rings[0])) continue;
      for (const v of poly.rings) {
        let px = NaN, py = NaN;
        const last = v.length - 3;
        for (let i = 0; i <= last; i += 3) {
          const a = v[i], b = v[i + 1], c = v[i + 2];
          let x = rx * a + ry * b;
          let y = ux * a + uy * b + uz * c;
          if (!whole && ex * a + ey * b + ez * c < 0) {
            const l = Math.hypot(x, y) || 1;
            x /= l; y /= l;
          }
          x = cx + R * x;
          y = cy - R * y;
          if (i === 0) path.moveTo(x, y);
          else {
            const dx = x - px, dy = y - py;
            if (dx * dx + dy * dy < near && i !== last) continue;
            path.lineTo(x, y);
          }
          px = x; py = y;
        }
        path.closePath();
      }
    }
    return path;
  }

  private anyInFront(v: Float32Array) {
    const [x, y, z] = this.eye;
    for (let i = 0; i < v.length; i += 3) if (v[i] * x + v[i + 1] * y + v[i + 2] * z > 0) return true;
    return false;
  }

  private colour(c: Country | undefined, now: number): string {
    const p = this.palette;
    if (!c || !this.inPlay(c)) return p.other;
    const m = this.marks.get(c.id);
    if (!m) return p.land;
    if (m.tint && m.since === -Infinity) return m.tint;
    if (m.mark === 'missed') return p.missed;
    if (m.mark === 'wrong') return p.wrong;
    const t = this.calm.matches || m.since === -Infinity ? 1 : clamp((now - m.since) / PULSE_MS, 0, 1);
    const full = m.tint ?? p.continents[c.continent];
    return t < 1 && full[0] === '#' ? mix('#ffffff', full, easeOut(t)) : full;
  }

  /** Pieces of the map in view at the current position; `pad` widens the view, in pixels. */
  private visible(level: Level | undefined, pad: number): { shapes: { shape: Shape; polys: Poly[] }[]; striped: Poly[] } {
    let inView = (q: Poly) => this.onGlobe(q);
    if (this.mode === 'flat') {
      const z = this.scale / UNIT;
      const x0 = (-pad - this.cur.x) / z, y0 = (-pad - this.cur.y) / z;
      const x1 = x0 + (this.w + 2 * pad) / z, y1 = y0 + (this.h + 2 * pad) / z;
      inView = (q) => {
        const { box } = (q.flat ??= toFlat(q.geo));
        return box[0] < x1 && box[2] > x0 && box[1] < y1 && box[3] > y0;
      };
    }
    const shapes: { shape: Shape; polys: Poly[] }[] = [];
    for (const shape of level?.shapes ?? []) {
      const polys = shape.polys.filter(inView);
      if (polys.length) shapes.push({ shape, polys });
    }
    return { shapes, striped: (level?.striped ?? []).filter(inView) };
  }

  /** Screen-pixel context for the globe; map units for the flat map. Returns the size of a pixel in those units. */
  private enter(ctx: CanvasRenderingContext2D, pad = 0): number {
    const { dpr } = this;
    if (this.mode === 'globe') { ctx.setTransform(dpr, 0, 0, dpr, dpr * pad, dpr * pad); return 1; }
    const z = this.scale / UNIT;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.cur.x + pad), dpr * (this.cur.y + pad));
    return 1 / z;
  }

  private shapePath(polys: Poly[]): Path2D {
    if (this.mode === 'globe') return this.globePath(polys);
    const path = new Path2D();
    for (const q of polys) path.addPath((q.flat ??= toFlat(q.geo)).path);
    return path;
  }

  /** Sea, land and borders. Countries that are pulsing get their final colour here. */
  private drawBase(ctx: CanvasRenderingContext2D, pad: number) {
    const { palette: p, w, h, dpr } = this;
    const flat = this.mode === 'flat';
    ctx.setTransform(dpr, 0, 0, dpr, dpr * pad, dpr * pad);
    ctx.fillStyle = flat ? p.table : p.space;
    ctx.fillRect(-pad, -pad, w + 2 * pad, h + 2 * pad);
    ctx.lineJoin = !flat && this.moving ? 'bevel' : 'round'; // round corners cost too much on a turning globe
    if (!flat) { this.drawSky(ctx); this.drawBall(ctx); }
    const unit = this.enter(ctx, pad);
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = unit;
    if (flat) {
      ctx.fillStyle = p.sea;
      ctx.fill(this.flatSphere);
      ctx.stroke(this.flatGrid);
    } else ctx.stroke(this.globeGrid());

    this.drawRoses(ctx, unit);

    // One path per colour and one for all borders: far fewer, cheaper draws than one per country.
    const { shapes, striped } = this.visible(this.pickLevel(), pad);
    let batch = this.batch;
    let key = 17;
    if (flat) key = Math.round(2 * Math.log2(this.scale));
    if (flat) for (const { polys } of shapes) for (const q of polys) key = (key * 31 + q.points * 7 + Math.round(q.mid[0] * 1e4)) | 0;
    if (!flat || batch?.key !== key) {
      batch = { key, fills: new Map(), lines: new Path2D(), coast: new Path2D() };
      for (const { shape, polys } of shapes) {
        const colour = this.colour(shape.country, Infinity);
        let path = batch.fills.get(colour);
        if (!path) batch.fills.set(colour, (path = new Path2D()));
        if (flat) for (const q of polys) path.addPath(q.flat!.path);
        else this.globePath(polys, path);
      }
      for (const path of batch.fills.values()) batch.lines.addPath(path);
      // Specks would only get a smudge around them, so they go without water-lines.
      for (const { polys } of shapes) {
        const big = polys.filter((q) => (q.radius - 0.005) * this.scale > 7);
        if (flat) for (const q of big) batch.coast.addPath(q.flat!.path);
        else if (!this.moving) this.globePath(big, batch.coast);
      }
      this.batch = flat ? batch : undefined;
    }
    // Engraved water-lines: wide strokes under the land, so only the seaward half shows.
    ctx.strokeStyle = p.coast;
    const reach = clamp(this.scale / 70, 3.5, 11);
    // Too costly on a turning globe, and too faint to miss there.
    for (const w of !flat && this.moving ? [] : [2.6, 1.6, 0.8]) {
      ctx.lineWidth = unit * reach * w;
      ctx.stroke(batch!.coast);
    }
    for (const [colour, path] of batch!.fills) { ctx.fillStyle = colour; ctx.fill(path); }
    // Hand-tinted edges, as on a printed game board: a soft band that follows each border.
    // Like the water-lines, it waits until a turning globe comes to rest.
    if (flat || !this.moving) {
      ctx.strokeStyle = p.band;
      ctx.lineWidth = unit * clamp(this.scale / 90, 2.5, 9);
      ctx.stroke(batch!.lines);
    }
    const pattern = striped.length ? this.stripePattern() : undefined;
    if (pattern) {
      pattern.setTransform(new DOMMatrix().scale(unit / 2));
      ctx.fillStyle = pattern;
      ctx.fill(this.shapePath(striped));
    }
    ctx.strokeStyle = p.border;
    ctx.lineWidth = unit * this.borderWidth();
    ctx.stroke(batch!.lines);
    if (flat) this.drawNeatline(ctx, unit); else this.drawLight(ctx);
  }

  /** The border of a printed map: a hairline, then a scale in alternating blocks. */
  private drawNeatline(ctx: CanvasRenderingContext2D, unit: number) {
    const { palette: p } = this;
    for (const [colour, width] of [[p.ringInk, 9], [p.ring, 6.5]] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = unit * width;
      ctx.stroke(this.flatSphere);
    }
    ctx.save();
    ctx.setLineDash([17, 17]);
    ctx.strokeStyle = p.ringInk;
    ctx.lineWidth = unit * 3;
    ctx.stroke(this.flatSphere);
    ctx.restore();
  }

  /** Sunlight from the upper left, fading into the night side. Kept light enough to read the map. */
  private drawLight(ctx: CanvasRenderingContext2D) {
    const s = this.scale, [cx, cy] = this.ball;
    if (s > Math.hypot(this.w, this.h)) return;
    const night = ctx.createRadialGradient(cx - s * 0.5, cy - s * 0.5, s * 0.55, cx - s * 0.32, cy - s * 0.32, s * 1.46);
    night.addColorStop(0, '#01040a00');
    night.addColorStop(0.55, '#01040a24');
    night.addColorStop(0.85, '#01040a78');
    night.addColorStop(1, '#01040ac0');
    ctx.fillStyle = night;
    ctx.beginPath();
    ctx.arc(cx, cy, s + 0.5, 0, 2 * Math.PI);
    ctx.fill();
  }

  /** Soft round spots, painted once and then stamped. */
  private spots = new Map<string, HTMLCanvasElement>();
  private spot(stops: [number, string][]): HTMLCanvasElement {
    const key = stops.join();
    let c = this.spots.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 128;
    const t = c.getContext('2d')!;
    const g = t.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, colour] of stops) g.addColorStop(at, colour);
    t.fillStyle = g;
    t.fillRect(0, 0, 128, 128);
    this.spots.set(key, c);
    return c;
  }

  /** Outer space: the real bright stars, the Milky Way, and a thin line of air around the Earth. It all turns with the globe. */
  private drawSky(ctx: CanvasRenderingContext2D) {
    const { w, h, eye, right, up } = this;
    const [cx, cy] = this.ball, s = this.scale;
    if (s > Math.hypot(w, h)) return;
    const f = Math.max(w, h) * 0.72, hidden = s * s;
    let x = 0, y = 0;
    const seen = (v: Vec, margin: number, behind = false) => {
      const depth = -dot(v, eye);
      if (depth < -0.15) return false;
      x = cx + (f * dot(v, right)) / (1 + depth);
      y = cy - (f * dot(v, up)) / (1 + depth);
      return x > -margin && y > -margin && x < w + margin && y < h + margin && (behind || (x - cx) ** 2 + (y - cy) ** 2 > hidden);
    };
    ctx.globalCompositeOperation = 'lighter';
    const warm = this.spot([[0, '#f2dcc6'], [0.35, '#b99c8c80'], [1, '#5a484e00']]);
    const cool = this.spot([[0, '#b9c8f0'], [0.35, '#7088c080'], [1, '#30406000']]);
    for (const c of clouds) {
      const d = c.size * f;
      if (!seen(c.at, d, true)) continue;
      ctx.globalAlpha = c.alpha;
      ctx.drawImage(c.warm ? warm : cool, x - d, y - d, 2 * d, 2 * d);
    }
    for (const g of starGroups) {
      ctx.globalAlpha = g.alpha;
      ctx.fillStyle = g.colour;
      for (const v of g.stars) if (seen(v, 2)) ctx.fillRect(x, y, g.size, g.size);
    }
    ctx.globalAlpha = 1;
    const white = this.spot([[0, '#ffffff'], [0.09, '#ffffff'], [0.16, '#c8d8ff66'], [0.45, '#8fb0ff14'], [1, '#8fb0ff00']]);
    const orange = this.spot([[0, '#fff4e4'], [0.09, '#ffe2bd'], [0.16, '#ffb06a66'], [0.45, '#ff9a4a14'], [1, '#ff9a4a00']]);
    for (const b of bright) if (seen(b.at, 9)) ctx.drawImage(b.orange ? orange : white, x - b.size, y - b.size, 2 * b.size, 2 * b.size);
    ctx.globalCompositeOperation = 'source-over';
    // The atmosphere, brighter towards the sun.
    const ax = cx - s * 0.022, ay = cy - s * 0.022;
    const air = ctx.createRadialGradient(ax, ay, s * 0.97, ax, ay, s * 1.085);
    air.addColorStop(0, '#a9d4ffd0');
    air.addColorStop(0.3, '#5d9df088');
    air.addColorStop(0.62, '#2f66c02c');
    air.addColorStop(1, '#1b3f9000');
    ctx.fillStyle = air;
    ctx.beginPath();
    ctx.arc(ax, ay, s * 1.085, 0, 2 * Math.PI);
    ctx.fill();
  }

  /** Compass roses in the open sea, with rhumb lines running out from them as on old sailing charts. */
  private drawRoses(ctx: CanvasRenderingContext2D, unit: number) {
    const { palette: p } = this;
    const R = this.scale, [cx, cy] = this.ball;
    const globe = this.mode === 'globe';
    const spot = (v: RosePoint): Point => {
      if (globe) return [cx + R * dot(v.vec, this.right), cy - R * dot(v.vec, this.up)];
      return (v.flat ??= flatProjection(v.at) as Point);
    };
    ctx.lineWidth = unit;
    ctx.strokeStyle = p.grid;
    ctx.beginPath();
    if (!globe || !this.moving) for (const rose of ROSES) for (const line of rose.rays) {
      let last: Point | undefined;
      for (const v of line) {
        const q = globe && dot(v.vec, this.eye) < 0 ? undefined : spot(v);
        if (q && last && (globe || Math.abs(q[0] - last[0]) < UNIT)) { ctx.moveTo(...last); ctx.lineTo(...q); }
        last = q;
      }
    }
    ctx.stroke();
    ctx.strokeStyle = p.water;
    ctx.fillStyle = p.water;
    for (const rose of ROSES) {
      if (globe && dot(rose.mid.vec, this.eye) < 0.2) continue;
      const mid = spot(rose.mid), pts = rose.star.map(spot), n = pts.length;
      const half = new Path2D(), all = new Path2D();
      for (let i = 0; i < n; i += 2) {
        const tip = pts[i], a = pts[(i + n - 1) % n], b = pts[i + 1];
        all.moveTo(...mid); all.lineTo(...a); all.lineTo(...tip); all.lineTo(...b); all.closePath();
        half.moveTo(...mid); half.lineTo(...tip); half.lineTo(...b); half.closePath();
      }
      rose.ring.forEach((v, i) => { const q = spot(v); if (i) all.lineTo(...q); else all.moveTo(...q); });
      all.closePath();
      ctx.globalAlpha = 0.75;
      ctx.stroke(all);
      ctx.fill(half);
      ctx.globalAlpha = 1;
    }
  }

  /** Lines up to a pixel wide are much cheaper to draw, which a turning globe needs. */
  private borderWidth() { return clamp(0.55 + this.scale / 1800, 0.65, this.moving && this.mode === 'globe' ? 0.75 : 1.6); }

  private drawBall(ctx: CanvasRenderingContext2D) {
    const { palette: p, w, h } = this;
    const s = this.scale, [cx, cy] = this.ball;
    ctx.fillStyle = p.sea;
    if (s < Math.hypot(w, h)) {
      const sea = ctx.createRadialGradient(cx - s * 0.3, cy - s * 0.35, s * 0.1, cx, cy, s);
      sea.addColorStop(0, p.seaEdge);
      sea.addColorStop(0.75, p.sea);
      sea.addColorStop(1, p.sea);
      ctx.fillStyle = sea;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, s, 0, 2 * Math.PI);
    ctx.fill();
  }

  private globeGrid(): Path2D {
    const path = new Path2D();
    const R = this.scale, [cx, cy] = this.ball;
    for (const line of GRID) {
      let down = false;
      for (const v of line) {
        if (dot(v, this.eye) < 0) { down = false; continue; }
        const x = cx + R * dot(v, this.right), y = cy - R * dot(v, this.up);
        if (down) path.lineTo(x, y); else path.moveTo(x, y);
        down = true;
      }
    }
    return path;
  }

  /** Put the base map on screen, reusing the last picture when it is good enough. */
  private showBase() {
    const { ctx, w, h, dpr, cur, snap, mode } = this;
    const [lon, lat] = this.centre;
    if (mode === 'globe' && this.moving) { this.drawBase(ctx, 0); return; } // every frame differs
    const same = snap && snap.mode === mode && snap.k === cur.k
      && (mode === 'globe' ? snap.lon === lon && snap.lat === lat : snap.x === cur.x && snap.y === cur.y);
    if (!same && !(this.moving && mode === 'flat' && this.snapCovers())) {
      const pad = mode === 'flat' ? Math.round(Math.min(w, h) * 0.2) : 0;
      const c = this.base2d.canvas;
      const cw = Math.round((w + 2 * pad) * dpr), ch = Math.round((h + 2 * pad) * dpr);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      this.drawBase(this.base2d, pad);
      this.snap = { ...cur, lon, lat, mode, mx: pad, my: pad };
    }
    const q = this.snap!;
    const r = cur.k / q.k;
    let x = (cur.x - (q.x + q.mx) * r) * dpr, y = (cur.y - (q.y + q.my) * r) * dpr;
    if (mode === 'globe') x = y = 0;
    if (r === 1) { x = Math.round(x); y = Math.round(y); } // stay sharp while panning
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = mode === 'flat' ? this.palette.table : this.palette.space;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.base2d.canvas, x, y, this.base2d.canvas.width * r, this.base2d.canvas.height * r);
  }

  /** Does the kept picture still show everything needed, at a similar zoom? */
  private snapCovers(): boolean {
    const { cur, snap: q, w, h } = this;
    if (!q || q.mode !== 'flat') return false;
    const r = cur.k / q.k;
    if (r > 1.7 || r < 0.55) return false;
    const z = this.scale / UNIT;
    // Edges of the screen, limited to where there is map at all.
    const x0 = Math.max(0, cur.x - FLAT_RIGHT * z), x1 = Math.min(w, cur.x + FLAT_RIGHT * z);
    const y0 = Math.max(0, cur.y + FLAT_TOP * z), y1 = Math.min(h, cur.y - FLAT_TOP * z);
    const left = cur.x - (q.x + q.mx) * r, top = cur.y - (q.y + q.my) * r;
    return left <= x0 + 1 && top <= y0 + 1 && left + (w + 2 * q.mx) * r >= x1 - 1 && top + (h + 2 * q.my) * r >= y1 - 1;
  }

  /** Returns true while something is still animating. */
  private draw(now: number): boolean {
    const { ctx, palette: p, dpr } = this;
    const s = this.scale;
    if (this.mode === 'globe') this.syncGlobe();
    this.showBase();
    let busy = false;
    const unit = this.enter(ctx);
    ctx.lineJoin = 'round';
    const level = this.pickLevel();
    const pathOf = (name: string) => {
      const shape = level?.shapes.find((q) => q.name === name);
      return shape && this.shapePath(this.mode === 'globe' ? shape.polys.filter((q) => this.onGlobe(q)) : shape.polys);
    };
    if (!this.calm.matches) for (const [id, m] of this.marks) {
      if (m.mark !== 'found' || now - m.since >= PULSE_MS) continue;
      const c = countries.find((q) => q.id === id)!;
      const path = pathOf(c.name);
      if (!path) continue;
      ctx.fillStyle = this.colour(c, now);
      ctx.fill(path);
      ctx.strokeStyle = p.border;
      ctx.lineWidth = unit * this.borderWidth();
      ctx.stroke(path);
    }
    const outline = (name: string | undefined, colour: string, width: number) => {
      if (!name) return;
      ctx.strokeStyle = colour;
      ctx.lineWidth = unit * width;
      const path = pathOf(name);
      if (path) ctx.stroke(path);
    };
    const selected = countries.find((c) => c.id === this.selected);
    if (this.hover?.country && this.inPlay(this.hover.country)) outline(this.hover.name, p.hover, 1.6);
    outline(selected?.name, p.hover, 2.6);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const spots = this.orb ? [] : this.dots();
    for (const { c, x, y, r } of spots) {
      const active = c === selected || (c === this.hover?.country && this.inPlay(c));
      ctx.beginPath();
      ctx.arc(x, y, active ? r + 1.5 : r, 0, 2 * Math.PI);
      ctx.fillStyle = this.colour(c, now);
      ctx.fill();
      ctx.lineWidth = active ? 2 : 1;
      ctx.strokeStyle = active ? p.hover : p.border;
      ctx.stroke();
    }

    if (!this.calm.matches) for (const [id, m] of this.marks) {
      const t = (now - m.since) / PULSE_MS;
      if (m.mark !== 'found' || t >= 1) continue;
      busy = true;
      const c = countries.find((q) => q.id === id)!;
      const at = this.project(c.at);
      if (!at) continue;
      for (const lag of [0, 0.22]) {
        const u = (t - lag) / (1 - lag);
        if (u <= 0) continue;
        ctx.globalAlpha = (1 - u) * 0.9;
        ctx.strokeStyle = m.tint ?? p.continents[c.continent];
        ctx.lineWidth = 3.5 * (1 - u) + 0.5;
        ctx.beginPath();
        ctx.arc(at[0], at[1], 6 + easeOut(u) * clamp(c.size * s * 0.8, 34, 130), 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (!this.orb) busy = this.drawLabels(now, spots) || busy;
    this.drawPins();
    this.onDraw?.();
    return busy;
  }

  private drawPins() {
    const { ctx, palette: p } = this;
    ctx.lineJoin = 'round';
    for (const { at, colour, name } of this.stuck) {
      const q = this.project(at);
      if (!q) continue;
      const [x, y] = q;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 8, y - 20);
      ctx.arc(x, y - 24, 9, Math.PI * 0.85, Math.PI * 0.15);
      ctx.closePath();
      ctx.fillStyle = colour;
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      if (!name) continue;
      ctx.font = "700 15px 'Libre Caslon Text', serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4;
      ctx.strokeStyle = p.outHalo;
      ctx.strokeText(name, x, y + 17);
      ctx.fillStyle = p.outInk;
      ctx.fillText(name, x, y + 17);
    }
  }

  private dotRadius() { return clamp(2 + 0.8 * Math.log2(this.scale / 100), 2.4, 5.5); }

  private dots() {
    const r = this.dotRadius();
    const out: { c: Country; x: number; y: number; r: number }[] = [];
    for (const c of countries) {
      if (!c.tiny || c.size * this.scale > 2.4 * r) continue;
      const at = this.project(c.at);
      if (!at || at[0] < -r || at[1] < -r || at[0] > this.w + r || at[1] > this.h + r) continue;
      out.push({ c, x: at[0], y: at[1], r: this.inPlay(c) ? r : r * 0.7 });
    }
    return out;
  }

  private nearestDot(x: number, y: number) {
    let best: { c: Hit; d: number; r: number } | undefined;
    for (const q of this.dots()) {
      if (!this.inPlay(q.c)) continue;
      const d = Math.hypot(q.x - x, q.y - y);
      if (!best || d < best.d) best = { c: { country: q.c, name: q.c.name }, d, r: q.r };
    }
    return best;
  }

  private shapeAt(x: number, y: number): Hit | undefined {
    let p: LonLat;
    if (this.mode === 'flat') {
      const z = this.scale / UNIT;
      const wx = (x - this.cur.x) / z, wy = (y - this.cur.y) / z;
      if (Math.abs(wx) > FLAT_RIGHT || Math.abs(wy) > -FLAT_TOP) return undefined;
      p = flatProjection.invert!([wx, wy]) as LonLat;
      if (Math.abs(p[0]) > 180) return undefined;
    } else {
      if (Math.hypot(x - this.ball[0], y - this.ball[1]) > this.scale) return undefined;
      this.syncGlobe();
      p = this.invertGlobe(x, y);
    }
    const v = toVec(p);
    for (const shape of this.bestLevel(2)?.shapes ?? []) for (const q of shape.polys) {
      if (dot(v, q.mid) >= Math.cos(Math.min(q.radius, Math.PI)) && geoContains(q.geo, p)) {
        return { country: shape.country, name: shape.name };
      }
    }
    return undefined;
  }

  private drawLabels(now: number, spots: { c: Country; x: number; y: number; r: number }[]): boolean {
    const { ctx } = this;
    const s = this.scale;
    type Box = [number, number, number, number];
    const taken: { box: Box; id?: string }[] = spots.map(({ c, x, y, r }) => ({ box: [x - r, y - r, x + r, y + r], id: c.id }));
    const free = (b: Box, id: string) =>
      taken.every((t) => t.id === id || b[0] >= t.box[2] || b[2] <= t.box[0] || b[1] >= t.box[3] || b[3] <= t.box[1]);
    const dotOf = new Map(spots.map((q) => [q.c.id, q]));
    const eye = toVec(this.centre);
    const seen = new Set<string>();
    let busy = false;
    for (const c of this.byArea) {
      const m = this.marks.get(c.id);
      if (!m || m.mark === 'wrong') continue;
      if (this.mode === 'globe' && dot(c.vec, eye) < 0.3) continue;
      const spot = dotOf.get(c.id);
      const px = c.size * s;
      const size = spot || c.tiny ? 11 : Math.round(clamp(px / 8.5, 9.5, 20) * 2) / 2;
      let unitWidth = this.widths.get(c.id);
      if (unitWidth === undefined) {
        ctx.font = `700 100px ${FONT}`;
        const text = lettering(c);
        unitWidth = ctx.measureText(text).width / 100 + (c.tiny ? 0 : TRACKING * text.length);
        this.widths.set(c.id, unitWidth);
      }
      const width = unitWidth * size;
      if (spot || c.tiny ? s < 750 : width > px * 1.7) continue;
      const at = spot ? [spot.x, spot.y] : this.project(c.at);
      if (!at || at[0] < -width || at[0] > this.w + width || at[1] < -30 || at[1] > this.h + 30) continue;
      const hw = width / 2, hh = size * 0.62;
      const gap = spot ? spot.r + 4 : 0;
      const places: Point[] = spot
        ? [[at[0] + gap + hw, at[1]], [at[0] - gap - hw, at[1]], [at[0], at[1] - gap - hh], [at[0], at[1] + gap + hh]]
        : [[at[0], at[1]]];
      const place = places.find(([x, y]) => free([x - hw - 3, y - hh, x + hw + 3, y + hh], c.id));
      if (!place) continue;
      const [x, y] = place;
      taken.push({ box: [x - hw - 3, y - hh, x + hw + 3, y + hh] });
      seen.add(c.id);
      if (!this.shown.has(c.id)) this.shown.set(c.id, now);
      const alpha = this.calm.matches ? 1 : clamp((now - this.shown.get(c.id)!) / 180, 0, 1);
      if (alpha < 1) busy = true;
      ctx.globalAlpha = alpha;
      const inside = !spot && !c.tiny && width - TRACKING * size <= c.room * s * 0.96;
      const tag = this.labelImage(lettering(c), `700 ${size}px ${FONT}`, size, width, c.tiny ? 0 : TRACKING, inside);
      const tw = tag.width / this.dpr, th = tag.height / this.dpr;
      const snapTo = (v: number) => Math.round(v * this.dpr) / this.dpr; // whole pixels keep text sharp
      ctx.drawImage(tag, snapTo(x - tw / 2), snapTo(y - th / 2), tw, th);
    }
    this.drawOceans(free, (box) => taken.push({ box }));
    ctx.globalAlpha = 1;
    this.labelBoxes = taken.slice(spots.length).map((t) => t.box);
    for (const id of this.shown.keys()) if (!seen.has(id)) this.shown.delete(id);
    return busy;
  }

  private drawOceans(free: (b: [number, number, number, number], id: string) => boolean, take: (b: [number, number, number, number]) => void) {
    const { ctx, scale: s } = this;
    if (s > 1500 || s < 110) return;
    const size = Math.round(clamp(s / 17, 11, 30));
    const font = `italic 400 ${size}px ${WATER_FONT}`;
    ctx.globalAlpha = 1;
    for (const [name, place] of OCEANS) {
      if (this.mode === 'globe' && dot(toVec(place), this.eye) < 0.55) continue;
      const at = this.project(place);
      if (!at) continue;
      // Two lines, as on a wall map.
      const words = name.split(' ');
      let width = this.widths.get(name);
      if (width === undefined) {
        ctx.font = `italic 400 100px ${WATER_FONT}`;
        width = Math.max(...words.map((w) => ctx.measureText(w).width / 100 + 0.12 * w.length));
        this.widths.set(name, width);
      }
      const hw = (width * size) / 2;
      const box: [number, number, number, number] = [at[0] - hw, at[1] - size * 1.3, at[0] + hw, at[1] + size * 1.3];
      if (box[0] < 8 || box[2] > this.w - 8 || !free(box, '')) continue;
      take(box);
      words.forEach((w, i) => {
        const tag = this.labelImage(w, font, size, width! * size, 0.12, 'water');
        ctx.drawImage(tag, Math.round(at[0] - tag.width / this.dpr / 2), Math.round(at[1] + (i ? 0.62 : -0.62) * size - tag.height / this.dpr / 2),
          tag.width / this.dpr, tag.height / this.dpr);
      });
    }
  }

  /** Lettering as a picture, because outlined text is slow to draw. `inside`: printed straight on the country, no outline. */
  private labelImage(text: string, font: string, size: number, width: number, tracking: number, inside: boolean | 'water'): HTMLCanvasElement {
    const key = `${text}|${font}|${inside}`;
    let tag = this.tags.get(key);
    if (tag) return tag;
    if (this.tags.size > 600) this.tags.clear();
    tag = document.createElement('canvas');
    tag.width = Math.ceil((width + 10) * this.dpr);
    tag.height = Math.ceil((size * 1.6 + 6) * this.dpr);
    const t = tag.getContext('2d')!;
    t.scale(this.dpr, this.dpr);
    t.font = font;
    t.letterSpacing = `${tracking * size}px`;
    t.textBaseline = 'middle';
    t.textAlign = 'center';
    t.lineJoin = 'round';
    const p = this.palette;
    const x = tag.width / this.dpr / 2 + (tracking * size) / 2, y = tag.height / this.dpr / 2;
    if (!inside) {
      t.lineWidth = 3.2;
      t.strokeStyle = p.outHalo;
      t.strokeText(text, x, y);
    }
    t.fillStyle = inside === 'water' ? p.water : inside ? p.ink : p.outInk;
    t.fillText(text, x, y);
    this.tags.set(key, tag);
    return tag;
  }

  private stripePattern() {
    if (this.stripes !== undefined) return this.stripes;
    const tile = document.createElement('canvas');
    tile.width = tile.height = 12; // drawn at half size
    const t = tile.getContext('2d')!;
    t.strokeStyle = this.palette.border;
    t.globalAlpha = 0.55;
    t.lineWidth = 2.4;
    t.beginPath();
    for (const d of [-12, 0, 12]) { t.moveTo(d - 2, 14); t.lineTo(d + 14, -2); }
    t.stroke();
    return (this.stripes = this.ctx.createPattern(tile, 'repeat'));
  }
}

const GRID: Vec[][] = geoGraticule().step([20, 20])().coordinates.map((line) => line.map(toVec));

interface RosePoint { at: LonLat; vec: Vec; flat?: Point }
function rosePoint([lon, lat]: LonLat, bearing: number, distance: number): RosePoint {
  const a = lat * RAD, b = bearing * RAD, d = distance * RAD;
  const y = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(b));
  const x = lon * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(y));
  const at: LonLat = [((x / RAD + 540) % 360) - 180, y / RAD];
  return { at, vec: toVec(at) };
}
const ROSES = ([[[-19, -44], 8], [[-112, 1], 8], [[88, -36], 7]] as [LonLat, number][]).map(([at, r]) => ({
  mid: rosePoint(at, 0, 0),
  /** Tips and the notches between them, by turns. */
  star: Array.from({ length: 32 }, (_, i) => rosePoint(at, i * 11.25, r * (i % 2 ? 0.2 : i % 8 === 0 ? 1 : i % 4 === 0 ? 0.72 : 0.44))),
  ring: Array.from({ length: 48 }, (_, i) => rosePoint(at, i * 7.5, r * 0.56)),
  rays: Array.from({ length: 16 }, (_, i) => Array.from({ length: 24 }, (_, j) => rosePoint(at, i * 22.5, r * 1.1 + j * 3))),
}));
