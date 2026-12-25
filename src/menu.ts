// The front page: the Earth in space with a lamp for every game, and a small living scene of the one in front.
import { geoAzimuthalEqualArea, geoNaturalEarth1, geoPath } from 'd3-geo';
import { blends, mix } from './blend';
import { CITIES, local } from './detective';
import { el } from './dom';
import { GHOSTS, year } from './ghosts';
import type { Mode } from './game';
import { WorldMap, type Palette } from './map';
import { pick, shuffle } from './random';
import { factOf } from './facts';
import { usualLands } from './lands';
import { heatColour, route, routePair, today, type RoundKind } from './rounds';
import { fitTo, mainland, pathOf, silhouette, svg } from './shapes';
import { RAD, byId, countries, dot, type Country, type Level } from './world';

export type GameId = Mode | RoundKind;
/** Every game is pinned to a place that has something to do with it. `host` is the country that lights up. */
export const GAMES: { id: GameId; name: string; text: string; at: [number, number]; host?: string; colour: string; why: string }[] = [
  { id: 'type', name: 'Name them all', text: 'Type every country in the world from memory and watch the map fill up.',
    at: [172, -42.5], host: 'NZL', colour: '#ffd166', why: 'Pinned to New Zealand, the country that maps tend to leave out.' },
  { id: 'soundings', name: 'The expedition', text: 'Seven questions a day about anything on the map. The rarer your answer, the farther you get.',
    at: [-123.4, -48.9], colour: '#58d6e8', why: 'Pinned to Point Nemo, the spot in the ocean farthest from any land.' },
  { id: 'heat', name: 'Hot and cold', text: 'One country is hidden. Every guess tells you how close you are.',
    at: [39.6, 8.6], host: 'ETH', colour: '#ff8a4c', why: 'Pinned to Ethiopia, home of Dallol, one of the hottest places on Earth.' },
  { id: 'route', name: 'Over the border', text: 'Travel from one country to another, from memory alone.',
    at: [10.4, 51.1], host: 'DEU', colour: '#b9a5ff', why: 'Pinned to Germany, which has nine neighbours.' },
  { id: 'explore', name: 'The atlas', text: 'No score. Look around, or spin the globe and see where you land.',
    at: [-6.5, 31.8], host: 'MAR', colour: '#8fd694', why: 'Pinned to Morocco, home of the Atlas Mountains.' },
  { id: 'find', name: 'Find them', text: 'You get a name and three clicks.',
    at: [-98.5, 39.5], host: 'USA', colour: '#7db7ff', why: 'Pinned to the United States, which runs GPS. You have to manage without.' },
  { id: 'capitals', name: 'Capitals', text: 'Ten countries, ten capitals.',
    at: [24, -29.5], host: 'ZAF', colour: '#f4c95d', why: 'Pinned to South Africa, which has three capitals.' },
  { id: 'flags', name: 'Flags', text: 'Ten flags: countries, territories and islands. Say whose they are.',
    at: [84, 28.2], host: 'NPL', colour: '#ff9db8', why: 'Pinned to Nepal, the only country whose flag isn’t a rectangle.' },
  { id: 'outline', name: 'Outlines', text: 'Ten countries with only their shape to go on.',
    at: [-71, -31], host: 'CHL', colour: '#ffb86b', why: 'Pinned to Chile, which nobody mistakes for anything else.' },
  { id: 'size', name: 'Bigger or smaller', text: 'Pick the larger one. Can you do it 30 times in a row?',
    at: [98, 62], host: 'RUS', colour: '#79dcc0', why: 'Pinned to Russia, the biggest country there is.' },
  { id: 'clock', name: 'Clock detective', text: 'A city somewhere, right now. Work out where from its clock, its sun and its weather.',
    at: [-157.4, 1.9], host: 'KIR', colour: '#ffe9a8', why: 'Pinned to Kiribati, where every new day begins.' },
  { id: 'ghosts', name: 'Ghost countries', text: 'Places that no longer exist. Find where they were, and when.',
    at: [-75, -9.5], host: 'PER', colour: '#a8dcea', why: 'Pinned to Peru, once the heart of the Inca Empire.' },
  { id: 'blend', name: 'Flag blender', text: 'A made-up flag with one country’s pattern, another’s colours and a third one’s emblem. Name all three in time.',
    at: [20.9, 6.6], host: 'CAF', colour: '#e58fe0', why: 'Pinned to the Central African Republic, whose flag blends the French colours with African ones.' },
];
/** The games from west to east, the order in which the arrows go round the world. */
const TOUR = [...GAMES].sort((a, b) => a.at[0] - b.at[0]);

/** A scene changes a little on every step. */
interface Scene { node: Element; step(): void; every: number }
type Colour = (c: Country) => string;

const known = countries.filter((c) => !c.tiny && c.km2 > 60000);

function world(map: WorldMap, w: number, h: number, projection = geoNaturalEarth1().fitExtent([[6, 6], [w - 6, h - 6]], { type: 'Sphere' })) {
  const paths = new Map<Country, SVGPathElement>();
  const box = svg('svg', { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'xMidYMid slice' });
  for (const c of countries) {
    const polys = map.polysOf(c.id);
    if (!polys.length) continue;
    const p = svg('path', { d: pathOf(projection, { type: 'MultiPolygon', coordinates: polys.map((q) => q.geo.coordinates) }) });
    paths.set(c, p);
    box.append(p);
  }
  return { box, paths, projection };
}

function nameThemAll(map: WorldMap, colour: Colour): Scene {
  const { box, paths } = world(map, 640, 330);
  let left = shuffle([...paths.keys()]);
  const ink = (c: Country) => { paths.get(c)!.style.fill = colour(c); };
  // Sweep over the map to colour it in yourself.
  for (const [c, p] of paths) p.addEventListener('pointerenter', () => ink(c));
  left.splice(0, 45).forEach(ink);
  return { node: box, every: 420, step() {
    const c = left.pop();
    if (c) return ink(c);
    for (const p of paths.values()) p.style.fill = '';
    left = shuffle([...paths.keys()]);
  } };
}

function hotAndCold(map: WorldMap): Scene {
  const { box, paths } = world(map, 300, 260, geoAzimuthalEqualArea().rotate([-22, -16]).scale(150).translate([150, 130]));
  const aim = (goal: Country) => {
    for (const [c, p] of paths) p.style.fill = heatColour(c === goal ? 0 : Math.max(0, Math.acos(Math.min(1, dot(c.vec, goal.vec))) * 6371 - 500) * 1.5);
  };
  for (const [c, p] of paths) p.addEventListener('pointerenter', () => aim(c));
  const goals = known.filter((c) => Math.abs(c.at[0] - 22) < 32 && Math.abs(c.at[1] - 16) < 36);
  const step = () => aim(pick(goals, Math.random));
  step();
  return { node: box, every: 2600, step };
}

function overTheBorder(map: WorldMap, colour: Colour): Scene {
  const box = svg('svg', { viewBox: '0 0 300 260' });
  let hidden: SVGPathElement[] = [], rest = 0;
  function fresh() {
    let pair = routePair();
    while (pair.some((c) => c.km2 > 3e6 || c.tiny)) pair = routePair();
    const way = route(pair[0].id, pair[1].id)!.map((id) => byId.get(id)!);
    const shapes = way.map((c) => mainland(map, c));
    const projection = fitTo(shapes, 300, 235, 22);
    const paths = shapes.map((s, i) => svg('path', { d: pathOf(projection, s), style: `fill:${colour(way[i])}` }));
    hidden = paths.slice(1, -1);
    for (const p of hidden) p.style.opacity = '0';
    box.replaceChildren(...paths);
    rest = 2;
  }
  fresh();
  return { node: box, every: 900, step() {
    const p = hidden.shift();
    if (p) p.style.opacity = '1'; else if (!rest--) fresh();
  } };
}

function findThem(map: WorldMap): Scene {
  const { box, paths, projection } = world(map, 300, 260, geoAzimuthalEqualArea().rotate([62, 8]).scale(190).translate([150, 118]));
  const goals = [...paths.keys()].filter((c) => c.continent === 'South America');
  const pin = svg('g', { class: 'pin' }, svg('path', { d: 'M0 0 L-8 -20 A9 9 0 1 1 8 -20 Z' }), svg('circle', { cx: 0, cy: -23, r: 3 }));
  const label = el('b', { className: 'ask' });
  box.append(pin);
  let last: Country | undefined;
  const step = () => {
    if (last) paths.get(last)!.style.fill = '';
    last = pick(goals.filter((c) => c !== last), Math.random);
    const [x, y] = projection(last.at)!;
    pin.style.transform = `translate(${x}px,${y}px)`;
    paths.get(last)!.style.fill = 'var(--hit)';
    label.textContent = `${last.name}?`;
  };
  step();
  return { node: el('div', {}, box, label), every: 1900, step };
}

function expedition(): Scene {
  const line = svg('path', { class: 'track', d: 'M-10 190C70 120 110 220 170 150S250 60 310 90', pathLength: 100 });
  const flag = el('img', { alt: '' });
  let far = 0;
  const step = () => {
    if (far >= 90) far = 0;
    far = Math.min(92, far + 14 + Math.random() * 20);
    line.style.strokeDasharray = `${far} 100`;
    const p = line.getTotalLength?.() ? line.getPointAtLength((line.getTotalLength() * far) / 100) : { x: 150, y: 130 };
    flag.style.left = `${p.x / 3}%`;
    flag.style.top = `${p.y / 2.6}%`;
    flag.src = `${import.meta.env.BASE_URL}flags/${pick(countries, Math.random).id}.svg`;
  };
  setTimeout(step);
  return { node: el('div', { className: 'journey' }, svg('svg', { viewBox: '0 0 300 260', preserveAspectRatio: 'none' }, line), flag), every: 1500, step };
}

function capitals(): Scene {
  const big = el('b'), small = el('i');
  const step = () => { const c = pick(known, Math.random); big.textContent = c.capital.split(' / ')[0]; small.textContent = c.name; };
  step();
  return { node: el('div', { className: 'capital' }, small, big), every: 2100, step };
}

function flags(): Scene {
  const deck = shuffle([...countries, ...usualLands]).slice(0, 24);
  const cards = [0, 1, 2].map(() => el('img', { alt: '' }));
  let i = 0;
  const step = () => {
    cards.push(cards.shift()!);
    cards.forEach((c, n) => { c.className = `card${n}`; });
    cards[2].src = `${import.meta.env.BASE_URL}flags/${deck[i++ % deck.length].id}.svg`;
  };
  step(); step(); step();
  return { node: el('div', { className: 'deck' }, ...cards), every: 1700, step };
}

function outlines(map: WorldMap): Scene {
  const shape = svg('path');
  const step = () => shape.setAttribute('d', silhouette(map, pick(known, Math.random), 300, 235, 30));
  step();
  return { node: svg('svg', { viewBox: '0 0 300 260' }, shape), every: 1800, step };
}

function sizes(map: WorldMap, colour: Colour): Scene {
  const box = svg('svg', { viewBox: '0 0 300 260' });
  const step = () => {
    const pair = shuffle(known.filter((c) => c.reach < 0.32)).slice(0, 2);
    const shapes = pair.map((c) => mainland(map, c));
    // Both at the same scale: whatever lets the larger one fit.
    const scale = Math.min(...shapes.map((s) => fitTo([s], 150, 200, 14).scale()));
    box.replaceChildren(...shapes.map((s, i) => {
      const p = geoAzimuthalEqualArea().rotate([-pair[i].at[0], -pair[i].at[1]]).scale(scale).translate([0, 0]);
      const [[x0, y0], [x1, y1]] = geoPath(p).bounds(s);
      return svg('path', { d: pathOf(p.translate([75 + i * 150 - (x0 + x1) / 2, 118 - (y0 + y1) / 2]), s), style: `fill:${colour(pair[i])}` });
    }));
  };
  step();
  return { node: box, every: 2300, step };
}

function landings(): Scene {
  const big = el('b'), small = el('i', { textContent: 'You land in' });
  const step = () => { big.textContent = pick(countries, Math.random).name; };
  step();
  return { node: el('div', { className: 'capital' }, small, big), every: 1700, step };
}

function blendScene(): Scene {
  const box = el('div', { className: 'mixing' });
  const step = () => box.replaceChildren(mix(blends()[Math.floor(Math.random() * 3)]));
  step();
  return { node: box, every: 2400, step };
}

function ghostScene(): Scene {
  const big = el('b'), small = el('i');
  const step = () => { const q = pick(GHOSTS, Math.random); big.textContent = q.name; small.textContent = `${year(q.from)} – ${year(q.to)}`; };
  step();
  return { node: el('div', { className: 'capital ghost' }, small, big), every: 2300, step };
}

function clockScene(): Scene {
  const big = el('b'), small = el('i', { textContent: 'Somewhere it is' });
  const step = () => { big.textContent = local(new Date(), pick(CITIES, Math.random).zone).text; };
  step();
  return { node: el('div', { className: 'capital hour' }, small, big), every: 1900, step };
}

const UNLIT = '#8a8f94';
const HEIGHT = 0.09; // how far the lamps stand off the globe, in globe radii

/** The front page: the Earth in space with a lamp for every game. Spin it, or pick a lamp, and the nearest game is up. */
export class Board {
  private globe: WorldMap;
  private lamps = new Map<GameId, { button: HTMLButtonElement; stem: SVGLineElement }>();
  private steps = new Map<GameId, HTMLButtonElement>();
  private notes = new Map<GameId, string>();
  private made = new Map<GameId, Scene>();
  private make?: Record<GameId, () => Scene>;
  private now: GameId = 'type';
  private spinning = false; // the player is turning the globe, so the game in front changes with it
  private open = false;
  private timer?: ReturnType<typeof setInterval>;
  private swap?: ReturnType<typeof setTimeout>;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private canvas = el('canvas');
  private stems = svg('svg', { class: 'stems' });
  private ring = svg('svg', { class: 'ring' });
  private scene = el('div', { className: 'scene' });
  private name = el('h2');
  private text = el('p');
  private best = el('p', { className: 'record' });
  private why = el('p', { className: 'why' });
  private panel: HTMLElement;
  private fact = el('button', { type: 'button', className: 'fact', title: 'Show me where' });
  private played = new Set<string>();
  /** Today's rounds that are still to be played, and how long until there are new ones. */
  private rounds = el('div', { className: 'dailies' });
  private until = el('time');
  private notesToday = el('div', { className: 'notes' }, this.rounds, this.fact);
  private todo: GameId[] = [];
  private clockTimer?: ReturnType<typeof setInterval>;
  private day = today();
  /** Midnight passed while the front page was open. */
  onDay?: () => void;
  /** Another game came to the front. */
  onShow?: (id: GameId) => void;
  private count = el('button', { type: 'button', className: 'tally' });
  private play = el('button', { type: 'button', className: 'play', textContent: 'Play' });

  constructor(private root: HTMLElement, palette: Palette, private choose: (id: GameId) => void) {
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ring.setAttribute('aria-hidden', 'true');
    const lamps = el('div', { className: 'lamps' }), steps = el('div', { className: 'stops' });
    for (const g of TOUR) {
      const button = el('button', { type: 'button', className: 'lamp', onclick: () => (this.now === g.id ? this.choose(g.id) : this.aim(g.id)) }, el('i'), el('span', { textContent: g.name }));
      button.tabIndex = -1; // the row of steps does the same for the keyboard
      const stem = svg('line');
      const step = el('button', { type: 'button', title: g.name, onclick: () => this.aim(g.id) });
      step.setAttribute('aria-label', g.name);
      for (const e of [button, step]) e.style.setProperty('--c', g.colour);
      stem.style.stroke = g.colour;
      this.lamps.set(g.id, { button, stem });
      this.steps.set(g.id, step);
      this.stems.append(stem);
      lamps.append(button);
      steps.append(step);
    }
    const arrow = (by: number, label: string, d: string) => {
      const b = el('button', { type: 'button', className: 'arrow', title: label, onclick: () => this.go(by), innerHTML: `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>` });
      b.setAttribute('aria-label', label);
      return b;
    };
    this.play.onclick = () => this.choose(this.now);
    const panel = this.panel = el('section', { className: 'game' }, this.scene, this.name, this.text, this.best, this.play, this.why);
    const nav = el('nav', {}, arrow(-1, 'Next game to the west', 'M15 5l-7 7 7 7'), steps, arrow(1, 'Next game to the east', 'M9 5l7 7-7 7'));
    nav.setAttribute('aria-label', 'Games');
    this.fact.onclick = () => this.showFact();
    this.count.onclick = () => this.fresh();
    root.prepend(this.canvas, this.ring, this.stems, lamps, panel, nav, this.notesToday, this.count);

    this.globe = new WorldMap(this.canvas, palette);
    this.globe.orb = 200;
    this.globe.setMode('globe');
    this.globe.onDraw = () => this.pin();
    this.globe.onClick = (hit) => { const g = GAMES.find((q) => q.host && q.host === hit?.country?.id); if (g) this.aim(g.id); };
    this.setPlayed(this.played);
    this.canvas.addEventListener('pointerdown', () => { this.spinning = true; });
    root.addEventListener('keydown', (e) => {
      const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!by) return;
      e.preventDefault();
      this.go(by);
    });
    new ResizeObserver(() => this.layout()).observe(root);
    this.show('type');
  }

  setLevel(n: number, level: Level) { this.globe.setLevel(n, level); }

  /** The scenes need country shapes, so call this once some are loaded, and again when the colours change. */
  build(map: WorldMap, palette: Palette) {
    const colour: Colour = (c) => palette.continents[c.continent];
    this.globe.setPalette(palette);
    this.make = {
      type: () => nameThemAll(map, colour), find: () => findThem(map), heat: () => hotAndCold(map), route: () => overTheBorder(map, colour),
      explore: landings, soundings: expedition, capitals, flags, outline: () => outlines(map), size: () => sizes(map, colour),
      blend: blendScene, ghosts: ghostScene, clock: clockScene,
    };
    this.made.clear();
    this.showScene();
  }

  record(id: GameId, text: string) { this.notes.set(id, text); if (id === this.now) this.best.textContent = text; }
  /** A game's country stays grey, and its lamp unlit, until it has been played. */
  setPlayed(ids: Set<string>) {
    this.played = ids;
    let n = 0;
    for (const g of GAMES) {
      const done = ids.has(g.id), { button, stem } = this.lamps.get(g.id)!, step = this.steps.get(g.id)!;
      if (done) n++;
      if (g.host) this.globe.paint(g.host, this.tint(g));
      stem.style.stroke = this.tint(g);
      button.classList.toggle('new', !done);
      step.classList.toggle('new', !done);
      step.setAttribute('aria-label', done ? `${g.name}, played` : `${g.name}, not played yet`);
    }
    this.count.replaceChildren(el('b', { textContent: `${n} of ${GAMES.length}` }), ' played', el('span', { textContent: n < GAMES.length ? '. Show me a new one' : '. The whole globe is yours' }));
    this.count.disabled = n === GAMES.length;
  }
  private tint(g: { id: string; colour: string }) { return this.played.has(g.id) ? g.colour : UNLIT; }
  /** The next game to the east that hasn't been played. */
  private fresh() {
    const i = TOUR.findIndex((g) => g.id === this.now);
    const next = [...TOUR.slice(i + 1), ...TOUR.slice(0, i + 1)].find((g) => !this.played.has(g.id));
    if (next) this.aim(next.id);
  }
  /** Which rounds of today are still to be played, of so many. */
  setLeft(left: GameId[], of: number) {
    this.todo = left;
    const names = left.map((id) => GAMES.find((g) => g.id === id)!);
    this.rounds.replaceChildren(
      el('button', { type: 'button', className: 'many', disabled: !left.length, onclick: () => this.nextLeft(), textContent: left.length ? `${left.length} of ${of} daily games left` : 'All of today’s games played' }),
      el('p', { className: 'names' }, ...names.flatMap((g, i) => [...(i ? [', '] : []), el('button', { type: 'button', textContent: g.name, onclick: () => this.aim(g.id) })])),
      el('p', { className: 'until' }, 'New ones in ', this.until));
    this.countDown();
    if (this.open) this.layout();
  }
  /** Go through the ones that are left, from west to east. */
  private nextLeft() {
    const i = TOUR.findIndex((g) => g.id === this.now), next = [...TOUR.slice(i + 1), ...TOUR.slice(0, i + 1)].find((g) => this.todo.includes(g.id));
    if (next) this.aim(next.id);
  }
  private countDown() {
    const now = new Date(), day = today(now);
    if (day !== this.day) { this.day = day; this.showFactOf(); this.onDay?.(); }
    const s = Math.max(0, Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 1000));
    this.until.textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':');
  }
  private showFactOf() { this.fact.replaceChildren(el('i', { textContent: 'Bet you didn’t know' }), el('span', { textContent: factOf(today()).text })); } // a new one every day
  focus() { this.play.focus({ preventScroll: true }); }

  /** Bring a game to the front. */
  aim(id: GameId, from?: [number, number]) {
    this.spinning = false;
    if (this.globe.pins.length) this.globe.pins = [];
    this.show(id);
    const g = GAMES.find((q) => q.id === id)!;
    // A little south of the lamp, so that it stands up towards us.
    this.globe.turnTo([g.at[0], g.at[1] * 0.72], from);
    if (g.host) this.globe.paint(g.host, this.tint(g), { animate: true });
  }
  /** Turn the globe to the place that today's fact is about. */
  private showFact() {
    const q = factOf(today());
    this.spinning = false;
    this.globe.pins = [{ at: q.at, colour: '#ffd166', name: q.place }];
    this.globe.turnTo([q.at[0], q.at[1] * 0.8]);
  }
  private go(by: number) {
    const i = TOUR.findIndex((g) => g.id === this.now);
    this.aim(TOUR[(i + by + TOUR.length) % TOUR.length].id);
  }

  private show(id: GameId) {
    this.now = id;
    this.onShow?.(id);
    const g = GAMES.find((q) => q.id === id)!;
    this.root.style.setProperty('--c', g.colour);
    this.name.textContent = g.name;
    this.text.textContent = g.text;
    this.why.textContent = g.why;
    this.best.textContent = this.notes.get(id) ?? '';
    for (const [k, l] of this.lamps) l.button.classList.toggle('on', k === id);
    for (const [k, s] of this.steps) if (k === id) s.setAttribute('aria-current', 'true'); else s.removeAttribute('aria-current');
    clearTimeout(this.swap);
    this.swap = setTimeout(() => this.showScene(), 160); // not for every game that flies past
  }
  private showScene() {
    clearInterval(this.timer);
    if (!this.make || !this.open) return;
    let scene = this.made.get(this.now);
    if (!scene) this.made.set(this.now, scene = this.make[this.now]());
    if (scene.node.parentNode !== this.scene) this.scene.replaceChildren(scene.node);
    const { step, every } = scene;
    if (!this.calm.matches) this.timer = setInterval(step, every);
  }

  /** Put the lamps where the globe has turned to. */
  private pin() {
    let near = this.now, most = -2;
    /** Where a lamp's name starts and ends. */
    const span = (g: { name: string }, x: number) => {
      const from = x < this.centre[0] - 4 ? x - 16 - g.name.length * 9 : x - 6;
      return [from, from + 22 + g.name.length * 9];
    };
    const mine = GAMES.find((g) => g.id === this.now)!, spot = this.globe.raise(mine.at, HEIGHT).tip, [a0, a1] = span(mine, spot[0]);
    for (const g of GAMES) {
      const { button, stem } = this.lamps.get(g.id)!;
      const { foot, tip, front } = this.globe.raise(g.at, HEIGHT);
      if (front > most) { most = front; near = g.id; }
      const seen = Math.max(0, Math.min(1, (front + 0.02) / 0.2));
      button.style.transform = `translate(${tip[0]}px,${tip[1]}px)`;
      button.style.opacity = stem.style.opacity = String(seen);
      button.style.visibility = seen ? 'visible' : 'hidden';
      const left = tip[0] < this.centre[0] - 4;
      button.classList.toggle('left', left);
      // Names that would run into the ring, or off the screen, wait until the globe has turned a little more.
      const end = tip[0] + (left ? -1 : 1) * (16 + g.name.length * 8.5);
      const [b0, b1] = span(g, tip[0]);
      const hit = Math.abs(tip[1] - spot[1]) < 20 && a0 < b1 && b0 < a1; // would cover the name of the game in front
      const clear = !hit && end > 0 && end < this.root.clientWidth
        && (tip[1] > this.centre[1] - 0.3 * this.globe.orb || Math.hypot(end - this.centre[0], tip[1] - this.centre[1]) < 1.15 * this.globe.orb);
      (button.lastChild as HTMLElement).style.opacity = String(g.id === this.now ? 1 : clear ? Math.max(0, Math.min(1, (front - 0.4) / 0.15)) : 0);
      ['x1', 'y1', 'x2', 'y2'].forEach((k, i) => stem.setAttribute(k, String([...foot, ...tip][i])));
    }
    if (this.spinning && near !== this.now) this.show(near);
  }

  private centre: [number, number] = [0, 0];
  private layout() {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    if (!w || !h) return;
    // Beside the panel on a wide screen, above it on a phone. The name runs around the top.
    const tall = w < 760 && h > w;
    // Today's fact has a column of its own on a wide screen; otherwise it goes above the game.
    const wide = w >= 1100, home = wide || (h <= 560 && w > h) ? this.root : this.panel;
    if (this.notesToday.parentElement !== home) { if (home === this.root) home.append(this.notesToday); else home.prepend(this.notesToday); }
    const side = tall ? 0 : Math.min(400, w * 0.36), foot = tall ? 305 + this.notesToday.offsetHeight : 0, right = wide ? Math.min(250, w * 0.17) : 0;
    const R = Math.max(70, Math.min((w - side - right) / 2.66, (h - foot - 24) / 2.5));
    const x = side + (w - side - right) / 2, y = 12 + R * 1.38 + Math.max(0, (h - foot - 24 - R * 2.5) / 2);
    this.centre = [x, y];
    this.globe.orb = R;
    this.globe.resize(w, h, { left: 2 * x - w, right: 0, top: 2 * y - h, bottom: 0 });
    this.drawRing(x, y, R);
  }

  /** The brass ring of a desk globe, divided into degrees, with the name engraved along it. */
  private drawRing(x: number, y: number, R: number) {
    const at = (deg: number, r: number) => `${x + r * Math.sin(deg * RAD)} ${y - r * Math.cos(deg * RAD)}`;
    let ticks = '';
    for (let d = -80; d <= 80; d += 2) ticks += `M${at(d, R * 1.17)}L${at(d, R * (d % 10 ? 1.183 : 1.2))}`;
    const line = svg('path', { d: `M${at(-80, R * 1.17)}A${R * 1.17} ${R * 1.17} 0 0 1 ${at(80, R * 1.17)}${ticks}` });
    const rail = svg('path', { id: 'nameRail', d: `M${at(-88, R * 1.235)}A${R * 1.235} ${R * 1.235} 0 0 1 ${at(88, R * 1.235)}`, class: 'rail' });
    const words = svg('textPath', { href: '#nameRail', startOffset: '50%' });
    words.textContent = 'Geografino Assassino';
    this.ring.replaceChildren(line, rail, svg('text', { 'font-size': R * 0.2, 'letter-spacing': R * 0.008 }, words));
  }

  /** `still`: after a reload the globe stands where it stood. */
  run(on: boolean, id?: GameId, still = false) {
    this.open = on;
    clearInterval(this.timer);
    clearInterval(this.clockTimer);
    if (!on) return;
    this.clockTimer = setInterval(() => this.countDown(), 1000);
    this.countDown();
    this.showFactOf();
    this.layout();
    const g = GAMES.find((q) => q.id === (id ?? this.now))!;
    if (still) this.aim(g.id, [g.at[0], g.at[1] * 0.72]); else this.aim(g.id, [((g.at[0] - 130 + 540) % 360) - 180, 12]); // the globe swings round as the page opens
    this.showScene();
  }
}
