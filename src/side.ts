// The smaller games: what their panel or page shows and what an answer does.
import { TRIES, type Mode } from './game';
import type { Hit, WorldMap } from './map';
import { Matcher } from './match';
import { geoPath } from 'd3-geo';
import { blender } from './blend';
import { beam, desk, pinned, stamp, ticket } from './desk';
import type { Draw } from './daily';
import { detective } from './detective';
import { expedition } from './expedition';
import { ghosts } from './ghosts';
import { firstLands, lands, usualLands, type Land } from './lands';
import { normalize } from './normalize';
import { el } from './dom';
import { pick, shuffle } from './random';
import { fitTo, mainland, pathOf, silhouette, svg } from './shapes';
import { NO_CAPITAL,
  STREAK, allowance, fit, gapKm, heading, heatColour, isCapital, route, routePair, sizePair, type RoundKind,
} from './rounds';
import { play, warm } from './sound';
import { store } from './storage';
import { convoy } from './convoy';
import { versus } from './versus';
import { finishRound } from './watch';
import { byId, countries, type Continent, type Country, type LonLat } from './world';

export interface SideHost {
  map: WorldMap;
  matcher: Matcher;
  plate: HTMLElement;
  region: Continent | 'World';
  /** Only in the Flags game: one of its own choices instead of a region. */
  set?: FlagSet;
  colour(c: Pick<Country, 'continent'>): string;
  toast(text: string, ms?: number): void;
  /** Also makes the sound of a right or wrong answer; `mute` when the game makes its own. */
  flash(good: boolean, colour?: string, mute?: boolean): void;
  clearInput(): void;
  /** Open the front page. */
  menu(): void;
  passport(): void;
  stats(): void;
  /** Where the questions come from: the day, or chance. */
  draw: Draw;
  /** A match with friends: the code of their room, or '' to open one. */
  friend?: string;
  versus(): void;
  /** Go to the room with this code, for this game. */
  meet(kind: RoundKind | Mode, code: string): void;
  /** In a match: which game is on, and whether the map or the notebook is in view. */
  scene(kind: RoundKind | Mode, onMap: boolean, /** The game draws the whole page, bar included. */ own?: boolean): void;
  /** What `state()` said when this round of the day was left. */
  saved?: unknown;
  /** For the end screen of a round of the day: the result to copy. Nothing after a practice round. */
  ending(squares: string, said: string): HTMLElement[];
  /** Something on the top bar changed. */
  refresh(): void;
}
export interface SideView {
  score: string; of: string;
  /** What to type; undefined when there is nothing to type. */
  ask?: string;
  /** The answer is a country: take it as soon as the name is complete, as in the big game. */
  auto?: boolean;
  clock?: number;
  /** The clock counts up, so there is no hurry to show at its start. */
  up?: boolean;
  noClock?: boolean;
  /** Nothing hangs on the clock just now, so it stays black near the end. */
  calm?: boolean;
  over: boolean;
  /** Beside "New game", instead of how the round compares. */
  said?: string;
  canGiveUp?: boolean;
}
export interface Side {
  readonly kind: RoundKind | Mode;
  /** The names it knows, when these are more than the countries. */
  names?: Matcher;
  view(): SideView;
  /** Enter was pressed. */
  enter(text: string): void;
  click?(hit: Hit | undefined, place?: LonLat): void;
  tick?(): void;
  pause?(on: boolean): void;
  /** The computer was asleep for so long. */
  slept?(ms: number): void;
  giveUp?(): void;
  /** The player leaves. When everything is answered and only the result was still to come, this is it. */
  wrap?(): void;
  close(): void;
  /** Enough to go on later with a round of the day. */
  state?(): unknown;
}

/** Games that need the map. The others get the whole page to themselves. */
export const onMap = (kind: RoundKind | Mode) => kind === 'type' || kind === 'find' || kind === 'heat' || kind === 'explore' || kind === 'ghosts' || kind === 'clock';

export const flagUrl = (c: { id: string }) => `${import.meta.env.BASE_URL}flags/${c.id}.svg`;
export function flagImage(c: { id: string }, alt = '') {
  const img = el('img', { className: 'flag', src: flagUrl(c), alt });
  // Lost on the way: once more, a little later.
  img.onerror = () => { img.onerror = null; setTimeout(() => { img.src = `${flagUrl(c)}?again`; }, 1500); };
  return img;
}
export const button = (text: string, onclick: () => void, className = 'solid') => el('button', { type: 'button', textContent: text, onclick, className });
/** Two clicks within this many ms are one double click. */
export const DOUBLE = 600;
export const km = (n: number) => `${Math.round(n).toLocaleString('en')} km`;
/** What to do with the map, in the word that suits the screen. */
export const tap = () => (matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click');
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function startSide(kind: RoundKind | Mode, host: SideHost): Side {
  if (host.friend !== undefined) return kind === 'soundings' ? convoy(host, host.friend) : versus(kind, host, host.friend || undefined);
  if (onMap(kind)) {
    host.map.clearMarks();
    host.map.selected = undefined;
    host.map.setGame(() => true);
  }
  host.plate.setAttribute('aria-live', kind === 'soundings' || kind === 'clock' ? 'off' : 'polite'); // a ticking clock is not worth reading out
  switch (kind) {
    case 'soundings': return expedition(host);
    case 'heat': return heat(host);
    case 'route': return crossing(host);
    case 'size': return bigger(host);
    case 'explore': return explore(host);
    case 'blend': return blender(host);
    case 'ghosts': return ghosts(host);
    case 'clock': return detective(host);
    case 'type': case 'find': throw new Error('Only with friends');
    default: return quiz(kind, host);
  }
}

/** The country a typed answer means, or undefined after telling the player it is not one. */
export function readCountry(text: string, host: SideHost): Country | undefined {
  const m = host.matcher.match(text, () => false);
  const id = m.type === 'hit' ? m.id : host.matcher.fuzzy(text);
  if (id) return byId.get(id);
  if (text.trim()) { host.flash(false); host.toast(`No country called “${text.trim()}”`); }
  return undefined;
}

// ---- Hot and cold ------------------------------------------------------------------

export function pointsOf(map: WorldMap, c: Country): ArrayLike<number> {
  const rings = map.polysOf(c.id).flatMap((p) => p.rings[0] ? [p.rings[0]] : []);
  const count = rings.reduce((n, r) => n + r.length / 3, 0);
  const every = Math.max(1, Math.ceil(count / 700));
  const out: number[] = [];
  let i = 0;
  for (const r of rings) for (let j = 0; j < r.length; j += 3) if (i++ % every === 0) out.push(r[j], r[j + 1], r[j + 2]);
  return out.length ? out : c.vec;
}

function heat(host: SideHost): Side {
  const { map, plate } = host;
  const goal = host.draw.deal(countries, 1)[0];
  const saved = host.saved as { tried: [string, number][]; done?: 'won' | 'lost' } | undefined;
  const tried: { c: Country; km: number }[] = (saved?.tried ?? []).map(([id, km]) => ({ c: byId.get(id)!, km }));
  let done: 'won' | 'lost' | undefined;
  map.reset();
  function draw() {
    const latest = tried[tried.length - 1];
    const sorted = [...tried].sort((a, b) => a.km - b.km);
    plate.replaceChildren(
      el('p', { className: 'step', textContent: 'Hot and cold' }),
      el('h2', { textContent: done === 'won' ? `${goal.name}!` : done ? `It was ${goal.name}` : 'Find the hidden country' }),
      el('p', { textContent: done ? `${plural(tried.length, 'guess', 'guesses')}. The best possible is 1. Your best: ${store.record('heat') ?? 'none yet'}.`
        : !latest ? 'Name any country. The map shows how close you are, border to border.'
          : latest.km === 0 ? `${latest.c.name} touches it. Go ${heading(latest.c, goal)}.`
            : `${km(latest.km)} from ${latest.c.name}. Go ${heading(latest.c, goal)}.` }),
      el('ul', { className: 'guesses' }, ...sorted.map((t) => {
        const swatch = el('i');
        swatch.style.background = t.c === goal ? 'var(--ink)' : heatColour(t.km);
        return el('li', { className: t === latest ? 'latest' : '' },
          el('button', { type: 'button', onclick: () => map.flyToCountry(t.c) }, swatch, el('span', { textContent: t.c.name }),
            el('em', { textContent: t.c === goal ? 'found' : t.km ? km(t.km) : 'next door' })));
      })),
      ...(done ? host.ending(tried.map((t) => (t.c === goal ? '🟩' : t.km < 1 ? '🟥' : t.km < 1000 ? '🟧' : t.km < 3000 ? '🟨' : '🟦')).join(''), done === 'won' ? `${plural(tried.length, 'guess', 'guesses')} (best possible: 1)` : 'Not found') : []));
    host.refresh();
  }
  function end(how: 'won' | 'lost') {
    done = how;
    map.paint(goal.id, host.colour(goal), { animate: true });
    map.selected = goal.id;
    map.flyToCountry(goal);
    finishRound('heat', how === 'won' ? tried.length : undefined, { lower: true });
  }
  for (const t of tried) if (t.c !== goal) map.paint(t.c.id, heatColour(t.km));
  if (saved?.done) end(saved.done);
  draw();
  return {
    kind: 'heat',
    view: () => ({ score: String(tried.length), of: tried.length === 1 ? 'guess' : 'guesses', ask: done ? undefined : 'Guess a country', auto: !done, over: !!done, canGiveUp: !done }),
    enter(text) {
      if (done) return;
      const c = readCountry(text, host);
      if (!c) return;
      host.clearInput();
      if (tried.some((t) => t.c === c)) { host.flash(false); host.toast(`You tried ${c.name}`); return; }
      const gap = c === goal || c.borders.includes(goal.id) ? 0 : Math.max(1, gapKm(pointsOf(map, c), pointsOf(map, goal)));
      tried.push({ c, km: gap });
      if (c === goal) { host.flash(true, host.colour(c)); end('won'); } else {
        const colour = heatColour(gap);
        host.flash(true, colour, true);
        warm(gap);
        map.paint(c.id, colour, { animate: true });
        map.showFound(c);
      }
      draw();
    },
    giveUp() { if (!done) { end('lost'); draw(); } },
    close() {},
    state: () => ({ tried: tried.map((t) => [t.c.id, t.km]), done }),
  };
}

// ---- Neighbours ----------------------------------------------------------------------

export const FITS = { on: '#5f9a5b', near: '#dda945', off: '#ad3f31' };

export type Fit = keyof typeof FITS;
export const tripKey = () => el('p', { className: 'key', innerHTML: `<i style="--c:${FITS.on}"></i>on the way <i style="--c:${FITS.near}"></i>a detour <i style="--c:${FITS.off}"></i>far off` });

/** The two ends of a trip, and a sketch of them with what was named so far; once that failed, also the rest of `way`. The matches use it too. */
export function tripPicture({ map, plate }: Pick<SideHost, 'map' | 'plate'>, from: Country, to: Country, shortest: string[]) {
  // About one unit per pixel, so that names stay readable and shapes don't shrink to dots.
  const W = 350, H = plate.clientWidth < 700 ? 270 : 370;
  // The frame leaves room for the whole trip, so that it doesn't jump about.
  const projection = fitTo(shortest.map((id) => mainland(map, byId.get(id)!)), W, H, 30);
  /** Both ends up close, each as large as fits, however far apart or small they are. */
  const ends = el('div', { className: 'ends' }, ...[from, to].map((c) => el('figure', {},
    svg('svg', { viewBox: '0 0 300 190', 'aria-hidden': 'true' }, svg('path', { d: silhouette(map, c, 300, 190, 8) })), el('figcaption', { textContent: c.name }))));

  function picture(named: readonly { c: Country; fit: Fit }[], done?: 'won' | 'lost', way = shortest) {
    const box = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'trip', role: 'img', 'aria-label': `${from.name}, ${to.name} and the countries you named` });
    const add = (c: Country, fill: string, cls = '') => {
      box.append(svg('path', { d: pathOf(projection, mainland(map, c)), style: `fill:${fill}`, class: cls }));
      if (!c.tiny) return;
      const [x, y] = projection(c.at)!;
      box.append(svg('circle', { cx: x, cy: y, r: 5, style: `fill:${fill}` }));
    };
    if (done === 'lost') for (const id of way.slice(1, -1)) if (!named.some((n) => n.c.id === id)) add(byId.get(id)!, 'none', 'missed');
    named.forEach((n, i) => add(n.c, FITS[n.fit], i === named.length - 1 && !done ? 'new' : ''));
    for (const c of [from, to]) add(c, 'var(--ink)');
    // Names go under the shapes, or above one of them if they would touch.
    const spots = [from, to].map((c) => {
      const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(mainland(map, c));
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2, r = Math.max(x1 - x0, y1 - y0) / 2;
      if (r < 13) box.append(svg('circle', { cx: x, cy: y, r: 15, class: 'ring' })); // too small to notice otherwise
      const half = c.name.length * 4.3 + 4;
      return { c, half, x: Math.max(half, Math.min(W - half, x)), top: Math.min(y0, r < 13 ? y - 15 : y0) - 7, y: Math.max(y1, r < 13 ? y + 15 : y1) + 16 };
    });
    const [a, b] = spots;
    if (Math.abs(a.x - b.x) < a.half + b.half && Math.abs(a.y - b.y) < 20) { const up = a.top < b.top ? a : b; up.y = up.top; }
    for (const q of spots) {
      const t = svg('text', { x: q.x, y: Math.max(16, Math.min(H - 8, q.y)) });
      t.textContent = q.c.name;
      box.append(t);
    }
    return box;
  }
  return { ends, picture };
}

/** From one country to another by memory. Only countries that were named appear; nothing shows what lies between. */
function crossing(host: SideHost): Side {
  const { plate } = host;
  const [from, to] = routePair(host.draw.random);
  const saved = host.saved as { named: [string, 'on' | 'near' | 'off'][]; done?: 'won' | 'lost' } | undefined;
  const shortest = route(from.id, to.id)!;
  const need = shortest.length - 2, most = allowance(need);
  const table = desk(plate);
  const named: { c: Country; fit: 'on' | 'near' | 'off' }[] = (saved?.named ?? []).map(([id, fit]) => ({ c: byId.get(id)!, fit }));
  let done = saved?.done;
  const { ends, picture } = tripPicture(host, from, to, shortest);
  const has = (id: string) => named.some((n) => n.c.id === id);
  function end(how: 'won' | 'lost') {
    done = how;
    // Trips differ in length, so what counts is how many countries it took more than the shortest way.
    finishRound('route', how === 'won' ? named.length - need : undefined, { lower: true });
  }
  function draw() {
    const way = done === 'won' ? route(from.id, to.id, has)! : shortest;
    table.open([el('p', { className: 'step', textContent: 'The trail' }), picture(named, done)], [
      el('h2', {}, `${from.name} to ${to.name}`),
      el('p', { textContent: done === 'won' ? (named.length === need ? 'The shortest way there is. Well travelled.' : `You got there with ${named.length}. The shortest way needs ${need}.`)
        : done ? 'You didn’t make it. This was one of the shortest ways:'
          : `Which countries would you cross by land? Name them in any order. It can be done in ${need}; you have ${plural(most - named.length, 'guess', 'guesses')} left.` }),
      ends,
      done ? el('ol', { className: 'way' }, ...way.map((id) => el('li', { textContent: byId.get(id)!.name })))
        : el('ul', { className: 'trail' }, ...named.map((n) => {
          const li = el('li', { textContent: n.c.name, title: { on: 'On a shortest way', near: 'A detour', off: 'Far off the way' }[n.fit] });
          li.style.setProperty('--c', FITS[n.fit]);
          return li;
        })),
      ...(done ? host.ending(named.map((n) => ({ on: '🟩', near: '🟨', off: '🟥' })[n.fit]).join(''), done === 'won' ? `${plural(named.length, 'country', 'countries')} (best possible: ${need})` : 'Didn’t arrive') : [tripKey()])], false);
    host.refresh();
  }
  draw();
  return {
    kind: 'route',
    view: () => ({ score: String(most - named.length), of: most - named.length === 1 ? 'guess left' : 'guesses left', ask: done ? undefined : 'Name a country on the way', auto: !done, over: !!done, canGiveUp: !done }),
    enter(text) {
      if (done) return;
      const c = readCountry(text, host);
      if (!c) return;
      host.clearInput();
      if (c === from || c === to || has(c.id)) { host.flash(false); host.toast(`${c.name} is already there`); return; }
      const how = fit(from.id, to.id, c.id);
      named.push({ c, fit: how });
      host.flash(how !== 'off', FITS[how]);
      if (route(from.id, to.id, has)) end('won'); else if (named.length >= most) end('lost');
      draw();
    },
    giveUp() { if (!done) { end('lost'); draw(); } },
    close() {},
    state: () => ({ named: named.map((n) => [n.c.id, n.fit]), done }),
  };
}

// ---- Capitals, flags, outlines ----------------------------------------------------------

const ROUNDS = 10;
/** How many of the ten flags are of a territory, an island or a region. */
export const LANDS = 3;
/** Every flag there is to guess in a region: the countries, and the rest. */
export const flagged = (region: Continent | 'World') => [countries, usualLands].map((l) => l.filter((c) => region === 'World' || c.continent === region));
export const allFlags = new Matcher([...countries, ...usualLands]);
export const placeById = new Map<string, Country | Land>([...countries, ...lands].map((c) => [c.id, c]));

/** What the Flags game has beside the regions. The key is also the name. */
export const FLAG_SETS = {
  'Territories and islands': lands.filter((l) => l.group === 'territory'),
  'US states': lands.filter((l) => l.what === 'US state'),
  'States and regions': lands.filter((l) => l.region),
};
export type FlagSet = keyof typeof FLAG_SETS;
export const isFlagSet = (x: unknown): x is FlagSet => typeof x === 'string' && Object.hasOwn(FLAG_SETS, x);
const setNames = new Map<string, Matcher>();
/** The names that count in a round. A country is no wrong guess where only states are asked. */
export function flagNames(where: string): Matcher {
  if (!isFlagSet(where) || where === 'Territories and islands') return allFlags;
  if (!setNames.has(where)) setNames.set(where, new Matcher(FLAG_SETS[where]));
  return setNames.get(where)!;
}
/** Ten flags. `where` is a region or one of the sets; `older` deals as it was done before there were sets. */
export function dealFlags(where: string, deal: Draw['deal'], random: Draw['random'], older = false): (Country | Land)[] {
  if (isFlagSet(where)) {
    // Two of a country at most, so that a round isn't all Japan and Brazil.
    const met = new Map<string, number>(), state = (l: Land) => (where === 'States and regions' ? l.what : l.id);
    return deal<Land>(FLAG_SETS[where], 1e4).filter((l) => { const n = met.get(state(l)) ?? 0; met.set(state(l), n + 1); return n < 2; }).slice(0, ROUNDS);
  }
  const [own, more] = flagged(where as Continent | 'World');
  const extra = deal<Country | Land>(older ? firstLands.filter((l) => more.includes(l)) : more, LANDS);
  return shuffle([...extra, ...deal<Country | Land>(own, ROUNDS - extra.length)], random);
}
export const askFlag = (where: string) => (where === 'US states' ? 'Name the state' : where === 'States and regions' ? 'Name the state or region' : where === 'Territories and islands' ? 'Name the territory' : 'Name the country or territory');
/** Flags that nobody can tell apart: either name is right. */
const TWINS = [['IDN', 'MCO'], ['TCD', 'ROU'], ['ES-TF', 'GB-SCT'], ['EC-W', 'SLE']];
export const twinsOf = (id: string) => TWINS.filter((t) => t.includes(id)).flatMap((t) => t.filter((x) => x !== id));
export const isFlagOf = (id: string, answer: string) => id === answer || twinsOf(id).includes(answer);
/** For under the answer: who else has this flag. */
export const alsoWears = (id: string) => twinsOf(id).map((x) => `The flag of ${placeById.get(x)!.name} looks the same.`).join(' ');
/** The place a typed answer means, or undefined after telling the player there is none. Of two places with one name it is `shown`, the one whose flag is on the page. */
export function readFlag(text: string, host: Pick<SideHost, 'flash' | 'toast'>, shown?: Country | Land, names = allFlags): Country | Land | undefined {
  if (!text.trim()) return undefined;
  if (shown?.keys.includes(normalize(text))) return shown;
  const m = names.match(text, () => false);
  const id = m.type === 'hit' ? m.id : names.fuzzy(text), place = id ? placeById.get(id) : undefined;
  if (!place) { host.flash(false); host.toast(`No flag for “${text.trim()}” in this game`); }
  return place && shown && place.name === shown.name ? shown : place;
}

/** A country cut out of coloured paper. */
export function cutout(map: WorldMap, c: Country, colour: string) {
  const d = silhouette(map, c, 300, 220, 12);
  return svg('svg', { viewBox: '0 0 306 226', class: 'cutout', role: 'img', 'aria-label': 'Outline of a country' },
    svg('path', { d, class: 'under', transform: 'translate(5 6)' }), svg('path', { d, style: `fill:${colour}` }));
}
export const PAPERS = ['#c9685a', '#2f6f73', '#c89b4a', '#5d7d4a', '#8a5a86'];

function quiz(kind: 'capitals' | 'flags' | 'outline', host: SideHost): Side {
  const { map, plate, region } = host;
  const pool = countries.filter((c) => (region === 'World' || c.continent === region) && (kind !== 'outline' || !c.tiny) && (kind !== 'capitals' || !NO_CAPITAL.has(c.id)));
  const where = kind === 'flags' && host.set || region;
  const saved = host.saved as { marks: boolean[]; shown: boolean; tried: string[]; wrong: string[]; tries: number; /** The questions; rounds from before they were kept are dealt again, from what there was then. */ asked?: string[] } | undefined;
  const list: (Country | Land)[] = saved?.asked ? saved.asked.map((id) => placeById.get(id)!)
    : kind === 'flags' ? dealFlags(where, host.draw.deal, host.draw.random, !!saved)
      : shuffle(host.draw.deal(pool, ROUNDS), host.draw.random);
  if (list.some((c) => !c)) throw new Error('A question of the saved round is gone');
  const capitalOf = (c: Country | Land) => 'capital' in c ? c.capital : '';
  const key = `${kind}|${where}`;
  const marks: boolean[] = saved?.marks ?? [];
  let tries = 0, shown = false;
  let tried: string[] = []; // wrong guesses for this question; the same one only counts once
  let wrong: string[] = []; // and how they are written on the page
  let timer: ReturnType<typeof setTimeout> | undefined;
  const table = desk(plate);
  let onPage = -1; // the question the notebook is open at
  const right = () => marks.filter(Boolean).length;
  const over = () => marks.length >= list.length && !shown;
  const current = () => list[marks.length - (shown ? 1 : 0)];

  const thumb = (c: Country | Land, i: number) => (kind === 'outline' ? cutout(map, c as Country, PAPERS[i % PAPERS.length]) : flagImage(c));
  /** What was met so far, stuck in the notebook, and room for the ones to come. */
  const album = () => el('ol', { className: 'album' }, ...list.map((c, i) => {
    const seen = i < marks.length;
    const li = el('li', { title: seen ? `${c.name}: ${marks[i] ? 'right' : 'missed'}` : '', className: seen ? (marks[i] ? 'yes' : 'no') : '' });
    if (seen) li.append(thumb(c, i), el('span', { className: 'sr', textContent: li.title }));
    return li;
  }));
  /** "Show answer" comes up where "Next" was: a second click there means the first button. */
  let asked = 0;
  function next() {
    clearTimeout(timer);
    asked = performance.now();
    shown = false;
    tries = 0;
    tried = [];
    wrong = [];
    host.toast('', 0);
    host.clearInput();
    if (over()) {
      const best = finishRound(key, right());
      table.open([
          el('p', { className: 'step', textContent: { flags: 'Flags you have seen', capitals: 'Capitals you have been to', outline: 'Shapes you know' }[kind] }),
          el('div', { className: 'big' }, String(right()), el('small', { textContent: ` / ${list.length}` })),
          el('p', { textContent: right() === list.length ? 'Every single one. Nothing left to learn here.' : `Your best: ${best} / ${list.length}.` }),
          el('div', { className: 'stamps' }, ...list.flatMap((c, i) => (marks[i] ? [stamp(i, kind === 'capitals' ? capitalOf(c).split(' / ')[0] : c.name, `No. ${i + 1}`)] : []))),
          ...host.ending(marks.map((m) => (m ? '🟩' : '🟥')).join(''), `${right()} / ${list.length}`),
        ], [el('ul', { className: 'met' }, ...list.map((c, i) => el('li', { className: marks[i] ? '' : 'no' },
          thumb(c, i), el('b', {}, c.name, ...(kind === 'capitals' ? [el('small', { textContent: capitalOf(c) })] : [])), el('em', { textContent: marks[i] ? 'right' : 'missed' }))))], true);
      host.refresh();
      return;
    }
    draw();
  }
  function draw() {
    const c = current();
    const title = shown ? (kind === 'capitals' ? capitalOf(c) : c.name)
      : kind === 'capitals' ? `What is the capital of ${c.name}?` : kind === 'flags' ? 'Whose flag is this?' : 'Which country is this?';
    const n = marks.length - (shown ? 1 : 0), good = marks[n];
    const about = kind === 'capitals' ? `Capital of ${c.name}` : ['what' in c ? c.what : `Capital: ${c.capital}`, kind === 'flags' ? alsoWears(c.id) : ''].filter(Boolean).join('. ');
    const object = kind === 'capitals' ? ticket(c.name, shown ? capitalOf(c) : '', `${n + 1}`)
      : pinned(kind === 'flags' ? flagImage(c, shown ? `Flag of ${c.name}` : 'A flag') : cutout(map, c as Country, PAPERS[n % PAPERS.length]), kind === 'outline' ? 'bare' : '');
    table.open([el('p', { className: 'step', textContent: `${{ flags: 'Flag', capitals: 'Ticket', outline: 'Shape' }[kind]} ${n + 1} of ${list.length}` }), object,
      ...(shown ? [stamp(n, kind === 'capitals' ? capitalOf(c).split(' / ')[0] : c.name, `No. ${n + 1}`, good)] : [])],
    [el('h2', { textContent: title }), el('p', { textContent: shown ? about : `${where === 'States and regions' && 'what' in c ? `${c.what}. ` : ''}${plural(TRIES - tries, 'try', 'tries')} left` }),
      ...(wrong.length && !shown ? [el('p', { className: 'crossed' }, ...wrong.map((t) => el('s', { textContent: t })))] : []),
      album(), shown ? button({ flags: 'Next flag', capitals: 'Next ticket', outline: 'Next shape' }[kind], next) : button('Show answer', () => { if (performance.now() - asked > DOUBLE) settle(false); }, 'plain')], n !== onPage);
    onPage = n;
    host.refresh();
  }
  function settle(good: boolean) {
    marks.push(good);
    shown = true;
    host.toast('', 0);
    host.clearInput();
    draw();
    if (good) timer = setTimeout(next, 1600);
  }
  next();
  if (saved && !saved.shown && saved.tries && !over()) { ({ tries, tried, wrong } = saved); draw(); }
  return {
    kind,
    names: kind === 'flags' ? flagNames(where) : undefined,
    view: () => ({
      score: String(right()), of: `of ${list.length}`, over: over(),
      ask: over() ? undefined : shown ? 'Enter for the next one' : kind === 'capitals' ? 'Name the capital, then Enter' : kind === 'flags' ? askFlag(where) : 'Name the country', auto: kind !== 'capitals' && !over() && !shown,
    }),
    enter(text) {
      if (over()) return;
      if (shown) return next();
      if (!text.trim()) return;
      const c = current();
      let good: boolean;
      let guessed: string, remark: string;
      if (kind === 'capitals') {
        good = isCapital(c as Country, text);
        const of = good ? [] : countries.filter((x) => isCapital(x, text));
        if (!good && !of.length) { host.flash(false); host.toast(`“${text.trim()}” isn’t a capital`); return; }
        guessed = of.map((x) => x.id).join();
        remark = of.length === 1 ? `${of[0].capital.split(' / ')[0]} is the capital of ${of[0].name}` : `Not “${text.trim()}”`;
      } else {
        const guess = kind === 'flags' ? readFlag(text, host, c, flagNames(where)) : readCountry(text, host);
        if (!guess) return; // a slip of the keyboard, not a guess
        good = kind === 'flags' ? isFlagOf(c.id, guess.id) : guess === c;
        guessed = guess.id;
        remark = `Not ${guess.name}`;
      }
      host.flash(good, host.colour(c));
      if (good) return settle(true);
      host.clearInput();
      if (tried.includes(guessed)) return host.toast('You tried that one');
      tried.push(guessed);
      wrong.push(kind === 'capitals' ? text.trim() : placeById.get(guessed)?.name ?? byId.get(guessed)!.name);
      host.toast(remark);
      if (++tries >= TRIES) settle(false); else draw();
    },
    wrap() { if (shown && marks.length >= list.length) next(); },
    close() { clearTimeout(timer); },
    state: () => ({ marks, shown, tried, wrong, tries, asked: list.map((c) => c.id) }),
  };
}

// ---- Bigger or smaller -------------------------------------------------------------------

export const area = (c: Country) => `${c.km2 < 10 ? c.km2 : Math.round(c.km2).toLocaleString('en')} km²`;
/** Both countries at one scale: the larger one fills its box. */
export function toScale(map: WorldMap, pair: readonly Country[], c: Country) {
  const shapes = pair.map((q) => mainland(map, q)), k = Math.min(...shapes.map((q) => fitTo([q], 220, 150, 6).scale()));
  const i = pair.indexOf(c), p = fitTo([shapes[i]], 220, 150, 6).scale(k).translate([0, 0]), [[x0, y0], [x1, y1]] = geoPath(p).bounds(shapes[i]);
  return svg('svg', { viewBox: '0 0 220 150', class: 'cutout', 'aria-hidden': 'true' }, svg('path', { d: pathOf(p.translate([110 - (x0 + x1) / 2, 75 - (y0 + y1) / 2]), shapes[i]), style: `fill:${i ? '#2f6f73' : '#c9685a'}` }));
}

function bigger(host: SideHost): Side {
  const { map, plate } = host;
  const table = desk(plate, true);
  const saved = host.saved as { streak: number; chosen?: string; old?: number } | undefined, { random } = host.draw;
  const old = saved ? saved.old : store.record('size'); // the record goes up during the round
  let streak = 0, over = false, busy = false;
  let pair = sizePair(0, undefined, random);
  while (streak < Math.min(saved?.streak ?? 0, STREAK - 1)) pair = sizePair(++streak, pair[1], random, pair[0]);
  let last: Country | undefined; // the wrong choice that ended it
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Chosen with the keyboard, so that is where it goes on. */
  let byKeys = false;
  function show() {
    busy = false;
    draw();
    if (byKeys) plate.querySelector<HTMLElement>('.pans button')?.focus();
  }
  function draw(chosen?: Country) {
    const large = pair[0].km2 > pair[1].km2 ? pair[0] : pair[1];
    const ready = pair.every((c) => map.polysOf(c.id).length);
    table.open([
      el('p', { className: 'step', textContent: `Best streak: ${Math.min(STREAK, store.record('size') ?? 0)} / ${STREAK}` }),
      el('h2', { textContent: streak === STREAK ? 'A perfect round!' : over || chosen ? `${large.name} is larger` : 'Which one is larger?' }),
      beam(!chosen ? '' : large === pair[0] ? 'left' : 'right'),
      el('div', { className: `pans ${!chosen ? '' : large === pair[0] ? 'left' : 'right'}` }, ...pair.map((c) => {
        const b = el('button', { type: 'button', disabled: !!chosen, onclick: () => choose(c) }, chosen && ready ? toScale(map, pair, c) : flagImage(c),
          el('b', { textContent: c.name }), el('span', { textContent: chosen ? area(c) : ' ' }));
        b.classList.toggle('yes', !!chosen && c === large);
        b.classList.toggle('no', chosen === c && c !== large);
        return b;
      })),
      el('p', { textContent: over ? `Your streak: ${streak} / ${STREAK}` : chosen ? 'Both drawn at the same scale.' : 'By area, lakes included.' }),
      ...(over ? host.ending('', `${streak} / ${STREAK} in a row`) : [])], [], !chosen);
    host.refresh();
  }
  function choose(c: Country) {
    if (busy || over) return;
    busy = true;
    byKeys = !!plate.querySelector('.pans button:focus-visible');
    const other = c === pair[0] ? pair[1] : pair[0];
    play(c.km2 > other.km2 ? 'good' : 'bad');
    if (c.km2 > other.km2) {
      streak++;
      if (streak === STREAK) return end(c);
      store.bump('size', streak);
      draw(c);
      timer = setTimeout(() => { pair = sizePair(streak, pair[1], random, pair[0]); show(); }, 1500);
    } else end(c);
  }
  function end(c: Country) { over = true; if (streak < STREAK) last = c; finishRound('size', streak, { old }); draw(c); }
  if (saved?.streak === STREAK) { streak = STREAK; end(pair[0].km2 > pair[1].km2 ? pair[0] : pair[1]); } else if (saved?.chosen) end(byId.get(saved.chosen)!); else show();
  return {
    kind: 'size',
    view: () => ({ score: String(streak), of: `of ${STREAK} in a row`, over }),
    enter() {},
    close() { clearTimeout(timer); },
    state: () => ({ streak, chosen: last?.id, old }),
  };
}

// ---- Atlas ---------------------------------------------------------------------------------

function explore(host: SideHost): Side {
  const { map, plate } = host;
  let timer: ReturnType<typeof setTimeout> | undefined;
  for (const c of countries) map.paint(c.id, host.colour(c));
  map.reset();
  const spin = () => {
    const c = pick(countries, Math.random);
    clearTimeout(timer);
    map.selected = undefined;
    plate.replaceChildren(el('p', { className: 'step', textContent: 'Round and round it goes' }), el('h2', { textContent: '…' }));
    timer = setTimeout(() => show(c), map.whirl(c));
  };
  function show(c?: Country, fly = false) {
    clearTimeout(timer);
    map.selected = c?.id;
    map.redraw();
    if (!c) {
      plate.replaceChildren(el('p', { className: 'step', textContent: 'The atlas' }), el('h2', { textContent: 'Pick a country' }),
        el('p', { textContent: `${tap()} the map, type a name, or let the globe decide.` }), button('Spin the globe', spin));
      return;
    }
    if (fly) map.flyToCountry(c);
    const facts = el('dl');
    for (const [k, v] of [['Capital', c.capital], ['Area', `${c.km2 < 10 ? c.km2 : Math.round(c.km2).toLocaleString('en')} km²`],
      [c.languages.length > 1 ? 'Languages' : 'Language', c.languages.join(', ')]]) facts.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
    plate.replaceChildren(
      flagImage(c, `Flag of ${c.name}`), el('h2', { textContent: c.name }), el('p', { textContent: c.continent }), facts,
      c.borders.length ? el('p', { className: 'next' }, 'Next door: ', ...c.borders.map((id) => button(byId.get(id)!.name, () => show(byId.get(id)!, true), 'plain')))
        : el('p', { textContent: 'No land borders' }),
      button('Spin the globe', spin));
    plate.scrollTop = 0;
  }
  show();
  return {
    kind: 'explore',
    view: () => ({ score: String(countries.length), of: 'countries', ask: 'Look up a country, then Enter', over: false }),
    enter(text) {
      const c = readCountry(text, host);
      if (c) { host.clearInput(); show(c, true); }
    },
    click(hit) { if (hit?.country) show(hit.country); else if (hit) host.toast(hit.name); else show(); },
    close() { clearTimeout(timer); },
  };
}
