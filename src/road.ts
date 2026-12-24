// The road of the expedition: a paper map that is only drawn where somebody has been, and the cars on it.
import { el } from './dom';
import { FAR, STOPS, type Prompt } from './questions';
import { seeded } from './random';
import { svg } from './shapes';

const PX = 0.6; // screen pixels per km
const END = STOPS * FAR;
const SIGHT = 250; // how far ahead of the car the map gets drawn, in px
const SHEET = END * PX, BEHIND = 2600, AHEAD = 2200; // with friends the road never ends: sheets are taped on ahead and dropped behind

/** Where the road is, in px from the middle line of the map. */
const road = (x: number) => 40 * Math.sin(x / 190) + 22 * Math.sin(x / 83 + 1);

/** Written on the map along the way. */
export const PLACES: [number, string][] = [
  [330, 'Last petrol station'], [800, 'Sheep'], [1150, 'More sheep'], [1600, 'Are we there yet?'], [2100, 'Wrong turn'], [2600, 'Scenic route, allegedly'],
  [3150, 'Phone signal ends here'], [3700, 'Sand'], [4150, 'Even more sand'], [4650, 'Do not feed the locals'], [5200, 'Map-maker stopped for lunch'],
  [5750, 'Nobody asked you to come here'], [6300, 'Dragons, probably'], [7000, 'Edge of the paper'],
];

/** Small drawings, each standing on the point 0,0. Classes: a, b, c = tints, l = line only. */
const ART: Record<string, string> = {
  house: '<path class="c" d="M-15 0V-17H15V0Z"/><path class="b" d="M-20-16L0-33 20-16Z"/><path class="k" d="M-4 0V-10H4V0Z"/>',
  tree: '<path class="l" d="M0 0V-12"/><path class="a" d="M0-10C-16-9-17-24-8-27-7-38 8-38 9-27 18-24 16-9 0-10Z"/>',
  sheep: '<path class="l" d="M-6 0V-6M6 0V-6"/><path class="w" d="M-11-8Q-15-17-6-18 0-23 6-18 14-17 11-8 0-3-11-8Z"/><path class="k" d="M10-17Q18-18 17-11 12-9 10-13Z"/>',
  hill: '<path class="a" d="M-34 0Q-14-30 6-12 18-26 38 0Z"/><path class="l" d="M-14-15Q-8-9-8-3M18-13Q22-8 22-3"/>',
  pine: '<path class="l" d="M0 0V-8"/><path class="a" d="M-12-7L0-24 12-7ZM-9-18L0-34 9-18Z"/>',
  mountain: '<path class="d" d="M-36 0L-8-48 6-26 14-36 38 0Z"/><path class="w" d="M-8-48L-17-32-9-35-4-29 1-34Z"/><path class="l" d="M-4-24L-8-10M16-24L20-10"/>',
  dune: '<path class="s" d="M-36 0Q-10-24 8-15 24-10 38 0Z"/><path class="l" d="M8-15Q-4-8 0 0"/>',
  cactus: '<path class="a" d="M-4 0V-34Q0-39 4-34V-20H9V-28Q12-31 15-28V-14H4V0ZM-4-10H-14V-23Q-11-26-8-23V-16H-4Z"/>',
  palm: '<path class="l" d="M0 0Q5-16 1-30"/><path class="a" d="M1-30Q-12-40-20-28-9-32 1-30-10-26-12-16-3-26 1-30 12-41 21-29 10-33 1-30 11-26 13-16 5-25 1-30Z"/>',
  volcano: '<path class="d" d="M-36 0L-9-36H9L36 0Z"/><path class="b" d="M-9-36H9L5-24 1-30-4-20Z"/><path class="w" d="M-3-39Q-16-46-5-53-4-64 8-57 20-54 12-46 8-38-3-39Z"/>',
  peak: '<path class="w" d="M-30 0L-4-58 8-30 15-40 32 0Z"/><path class="l" d="M-4-58L-2-36-9-22-3-8M15-40L14-22 19-10"/>',
  dragon: '<path class="b" d="M-46 0Q-44-22-30-22T-14 0ZM-10 0Q-8-26 7-26T24 0ZM28 0Q26-34 44-44 52-50 60-42L72-38 60-32Q46-30 46 0Z"/><path class="l" d="M-60 0Q-56-10-52-8M72-38L84-42M72-38L84-34"/><circle class="k" cx="55" cy="-40" r="1.8"/>',
  igloo: '<path class="w" d="M-28 0Q-28-30 0-30T28 0Z"/><path class="k" d="M-9 0V-9Q0-18 9-9V0Z"/><path class="l" d="M-26-12H-12M12-12H26M-18-22H18M-6-30V-22M8-22V-15"/>',
  iceberg: '<path class="w" d="M-34 0L-24-26-12-20 0-46 14-24 22-30 36 0Z"/><path class="l" d="M0-46L-4-26 4-12M-24-26L-20-10M22-30L20-12"/>',
  penguin: '<path class="k" d="M-9 0Q-14-26 0-32 14-26 9 0Z"/><path class="w" d="M-5-1Q-9-18 0-22 9-18 5-1Z"/><path class="s" d="M0-24L9-22 0-20Z"/><circle class="w" cx="2" cy="-27" r="1.4"/>',
  crater: '<path class="d" d="M-34-4Q-34-13 0-13T34-4Q34 4 0 4T-34-4Z"/><path class="l" d="M-24-4Q-22-9 0-9T24-4"/>',
  rocket: '<path class="b" d="M-9-12L-18 0H-8ZM9-12L18 0H8Z"/><path class="w" d="M-10-4Q-14-34 0-54 14-34 10-4Z"/><circle class="glass" cx="0" cy="-30" r="5"/><path class="l" d="M-10-12H10"/>',
  visitor: '<path class="a" d="M-10 0Q-14-20 0-20T10 0Z"/><path class="l" d="M-5-19L-9-32M5-19L9-32"/><circle class="w" cx="-9" cy="-34" r="4"/><circle class="w" cx="9" cy="-34" r="4"/><circle class="w" cx="0" cy="-11" r="5"/><circle class="k" cx="1" cy="-11" r="2"/>',
  boulder: '<path class="d" d="M-20 0L-16-16-2-22 14-14 20 0Z"/><path class="l" d="M-2-22L2-10 12-6"/>',
  windmill: '<path class="w" d="M-10 0L-6-36H6L10 0Z"/><path class="b" d="M-8-36L0-46 8-36Z"/><path class="l" d="M0-36L20-54M0-36L-20-18M0-36L18-18M0-36L-18-54M14-58L24-48M-14-14L-24-24M24-22L14-12M-24-50L-14-60"/>',
  tent: '<path class="b" d="M-26 0L0-32 26 0Z"/><path class="k" d="M-8 0L0-20 8 0Z"/><path class="l" d="M0-32V-40"/>',
  balloon: '<path class="b" d="M0-84C26-84 26-54 6-40H-6C-26-54-26-84 0-84Z"/><path class="s" d="M0-84C10-84 10-54 3-40H-3C-10-54-10-84 0-84Z"/><path class="l" d="M-6-40L-5-28M6-40L5-28"/><path class="c" d="M-6-28H6V-18H-6Z"/>',
  bones: '<path class="w" d="M-18-4Q-24-10-17-11-16-17-11-11L9-7Q14-12 16-5 22-2 15 1 12 6 8 0L-12-5Q-16 0-18-4Z"/>',
};
/** What grows where: up to so many km, these drawings. */
const LAND: [number, string[]][] = [
  [750, ['house', 'house', 'tree', 'tree']], [1500, ['sheep', 'sheep', 'tree', 'hill']], [2500, ['hill', 'pine', 'pine', 'tree']], [3500, ['mountain', 'pine', 'hill']],
  [4450, ['dune', 'dune', 'cactus', 'bones']], [5500, ['palm', 'palm', 'volcano', 'hill']], [6200, ['peak', 'peak', 'mountain', 'bones']], [1e9, ['dragon', 'peak', 'volcano', 'bones']],
];

/** What comes after the edge of the paper: another sheet, and another. They take turns. */
const MORE: { paper: string; places: [number, string][]; land: [number, string[]][] }[] = [
  { paper: 'ice', land: [[1400, ['pine', 'peak', 'iceberg']], [4200, ['iceberg', 'igloo', 'penguin', 'peak']], [1e9, ['iceberg', 'penguin', 'penguin', 'bones']]],
    places: [[330, 'Somebody taped on more map'], [1000, 'Colder than it looks'], [1700, 'Snow'], [2200, 'More snow'], [2800, 'Penguins, clearly lost'], [3500, 'Do not lick the signpost'], [4200, 'Ice cream sold out'], [4900, 'Your toes were here'], [5600, 'The heater gave up'], [6400, 'Next sheet, please']] },
  { paper: 'moon', land: [[1500, ['boulder', 'crater', 'peak']], [4600, ['crater', 'crater', 'rocket', 'boulder']], [1e9, ['crater', 'visitor', 'visitor', 'rocket']]],
    places: [[330, 'This is not on any map'], [1000, 'Is that the Moon?'], [1700, 'Yes, that is the Moon'], [2400, 'No parking'], [3000, 'Very quiet here'], [3700, 'Free parking after all'], [4400, 'Do not wave back'], [5200, 'They only want to talk'], [5900, 'Return your rental car here'], [6500, 'Down again']] },
  { paper: 'fields', land: [[1500, ['windmill', 'tree', 'hill']], [3200, ['balloon', 'tent', 'tree', 'sheep']], [5000, ['house', 'windmill', 'sheep', 'tree']], [1e9, ['palm', 'dune', 'cactus', 'tent']]],
    places: [[330, 'Grass, at last'], [1000, 'Mind the windmills'], [1700, 'The same sheep again'], [2400, 'Camping, no vacancies'], [3000, 'Hot air'], [3700, 'You have been here before'], [4300, 'No, you have not'], [5000, 'Petrol, finally'], [5700, 'Out of petrol again'], [6400, 'The map-maker is still at lunch']] },
];

const CAR = `<g class="body"><path class="b" d="M36-49H58V-41H36ZM60-55H80V-41H60Z"/><path class="s" d="M40-57H56V-49H40Z"/><path class="l" d="M30-41H84M44-49V-41M70-55V-41"/>
  <path class="car" d="M6-10V-24Q7-30 14-31L26-32 35-41H76L88-29 107-25Q114-23 114-15V-10Z"/><path class="glass" d="M31-31L38-38H52V-31ZM56-31V-38H74L81-31Z"/>
  <path class="l" d="M54-31V-12M60-25H66"/><path class="w" d="M108-22H114V-16H108Z"/><path class="k" d="M2-12H118V-8H2Z"/></g>
  <g class="wheel" transform="translate(28 -9)"><g><circle class="k" r="11"/><circle class="w" r="5"/><path class="l" d="M-5 0H5M0-5V5"/></g></g>
  <g class="wheel" transform="translate(92 -9)"><g><circle class="k" r="11"/><circle class="w" r="5"/><path class="l" d="M-5 0H5M0-5V5"/></g></g>`;

/** A small picture of a car in this colour. */
export const smallCar = (colour: string) => el('span', { className: 'small-car', ariaHidden: 'true', innerHTML: `<svg viewBox="0 -60 120 66" style="--paint:${colour}">${CAR}</svg>` });

/** `moved` is told how far the car is. With a `fleet` there are several cars, and the map follows a point that isn't one of them. */
export function makeRoad(moved: (km: number) => void, fleet?: { name: string; colour: string }[]) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const land = svg('svg', { class: 'land', width: 1, height: 1 });
  land.setAttribute('aria-hidden', 'true');
  const chart = svg('g'), camps = svg('g', { class: 'camps' }), track = svg('path', { class: 'track' }), papers = el('div', { className: 'papers-laid' });
  interface Sheet { paper: HTMLElement; drawn: SVGElement; /** Still blank, nearest last. */ hidden: { x: number; node: Element }[] }
  const sheets = new Map<number, Sheet>();
  /** Everything on sheet `n`, not drawn yet. */
  function sheet(n: number): Sheet {
    const from = n * SHEET, extra = n ? MORE[(n - 1) % MORE.length] : undefined;
    const random = seeded(n ? `sheet ${n}` : 'the lie of the land'), land = extra?.land ?? LAND;
    const spots: { x: number; y: number; node: SVGElement }[] = [];
    for (const [km, name] of extra?.places ?? PLACES) {
      const x = from + Math.min(km * PX, SHEET - 70), y = road(x) + 74; // the last one has to stay on the paper
      const t = svg('text', { x, y }, svg('tspan'));
      t.textContent = name;
      spots.push({ x, y, node: t });
    }
    const signs = spots.map(({ x, y }) => ({ x, y }));
    for (let gx = n ? 60 : -1000; gx < SHEET - 90; gx += 104) for (let gy = -640; gy < 460; gy += 82) {
      const x = from + gx + random() * 70, y = gy + random() * 44 + (gx % 208 ? 38 : 0);
      const kinds = land.find(([to]) => (x - from) / PX < to)![1], kind = kinds[Math.floor(random() * kinds.length)];
      if (random() < 0.16 || (y > road(x) - 26 && y < road(x) + 62) || signs.some((s) => Math.abs(s.x - x) < 150 && y > s.y - 24 && y < s.y + 62)) continue;
      const g = svg('g', { transform: `translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.85 + random() * 0.4).toFixed(2)})` });
      const art = svg('g', { class: 'art' });
      art.innerHTML = ART[kind];
      g.append(art);
      spots.push({ x, y, node: g });
    }
    spots.sort((a, b) => a.y - b.y); // what is nearer stands in front
    const drawn = svg('g', { class: extra?.paper ?? '' }), paper = el('div', { className: extra ? `paper more ${extra.paper}` : 'paper' });
    for (const s of spots) { s.node.classList.add('blank'); drawn.append(s.node); }
    if (extra) {
      paper.style.left = `${from + 10}px`; // it begins under the torn edge of the one before
      drawn.prepend(...[-430, -235, -95, 130, 290].map((y, i) => svg('path', { class: 'tape', d: 'M-44-13L44-13 48-6 43 0 48 7 44 13-44 13-48 6-43 0-48-7Z', transform: `translate(${from + 54} ${y}) rotate(${[-7, 5, -3, 6, -5][i]})` })));
    }
    paper.style.width = `${extra ? SHEET + 50 : SHEET + 60 + 1100}px`;
    return { paper, drawn, hidden: spots.map((s) => ({ x: s.x, node: s.node })).sort((a, b) => b.x - a.x) };
  }
  /** The sheets around a point: new ones ahead, and none that nobody can see any more. */
  function lay(x: number) {
    const first = fleet ? Math.max(0, Math.floor((x - BEHIND) / SHEET)) : 0, last = fleet ? Math.max(0, Math.floor((x + AHEAD) / SHEET)) : 0;
    for (const [n, s] of sheets) if (n < first || n > last) { s.paper.remove(); s.drawn.remove(); sheets.delete(n); }
    for (let n = first; n <= last; n++) if (!sheets.has(n)) {
      const s = sheet(n);
      sheets.set(n, s);
      papers.prepend(s.paper); // under the others
      chart.append(s.drawn);
    }
  }
  const rig = (cls: string) => {
    const car = svg('g', { class: cls }), body = svg('g', { transform: 'translate(-60 12)' });
    body.innerHTML = CAR;
    car.append(body);
    return car;
  };
  const car = rig('rig');
  const others = (fleet ?? []).map(({ name, colour }) => {
    const g = rig('rig one'), t = svg('text', { x: 0, y: -54 });
    g.style.setProperty('--paint', colour);
    t.textContent = name;
    g.append(t);
    return g;
  });
  land.append(chart, track, camps, ...(fleet ? others : [car]));
  const world = el('div', { className: 'world' }, papers, land);

  let start = -1000, skipped = 0; // of the line behind the cars only the last part is drawn; its dashes stay where they were
  const path = (x: number) => {
    if (x < start) start = -1000, skipped = 0;
    while (x - start > 5000) for (let i = 0; i < 100; i++, start += 10) skipped += Math.hypot(10, road(start + 10) - road(start));
    let d = `M${start} ${road(start).toFixed(1)}`;
    for (let q = start + 10; q < x; q += 10) d += `L${q} ${road(q).toFixed(1)}`;
    return d;
  };
  const put = (g: SVGElement, x: number) => {
    const tilt = (Math.atan2(road(x + 12) - road(x - 12), 24) * 180) / Math.PI;
    g.setAttribute('transform', `translate(${x} ${road(x)}) rotate(${(tilt * 0.7).toFixed(1)})`);
  };
  const draw = (x: number) => { lay(x); for (const { hidden } of sheets.values()) while (hidden.length && hidden[hidden.length - 1].x < x + SIGHT) hidden.pop()!.node.classList.remove('blank'); };
  /** Something that drives. `set` puts it somewhere. */
  function driver(car: SVGElement, set: (km: number) => void) {
    let shown = 0, frame = 0;
    let arrive: (() => void) | undefined; // what still has to happen at the end of this drive
    const place = (km: number) => { shown = km; set(km); };
    return {
      place,
      get km() { return shown; },
      to(to: number, then?: () => void) {
        cancelAnimationFrame(frame);
        arrive?.(); // a quick player sets off again before the car has stopped
        arrive = then;
        const from = shown, start = performance.now(), ms = calm ? 0 : Math.min(2300, 800 + Math.abs(to - from) * 1.5);
        car.classList.toggle('driving', to > from && !calm);
        const step = (now: number) => {
          const t = ms ? Math.min(1, Math.max(0, (now - start) / ms)) : 1;
          place(from + (to - from) * (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2));
          if (t < 1) frame = requestAnimationFrame(step);
          else { car.classList.remove('driving'); arrive = undefined; then?.(); }
        };
        step(start);
      },
      stop() { cancelAnimationFrame(frame); },
    };
  }
  const me = driver(car, (km) => {
    const x = km * PX;
    world.style.transform = `translate3d(${-x}px,0,0)`;
    put(car, x);
    track.setAttribute('d', path(x));
    track.style.strokeDashoffset = `${skipped % 21}`;
    while (fleet && camps.firstElementChild && +camps.firstElementChild.getAttribute('data-x')! < x - BEHIND) camps.firstElementChild.remove();
    draw(x);
    moved(km);
  });
  const cars = others.map((g) => Object.assign(driver(g, (km) => put(g, km * PX)), {
    g,
    /** Passing the others means driving in front of them. */
    ahead() { land.append(g); },
  }));
  function camp(at: number, p: Prompt, id: string, fresh: boolean) {
    const x = at * PX - 84, flag = p.answers.find((a) => a.id === id)?.flag;
    const g = svg('g', { class: fresh ? 'camp new' : 'camp', transform: `translate(${x} ${road(x) + 8})`, 'data-x': x });
    const up = svg('g', {}, svg('path', { class: 'l', d: 'M0 0V-52' }), flag
      ? svg('image', { href: `${import.meta.env.BASE_URL}flags/${flag}.svg`, x: 1, y: -52, width: 34, height: 23, preserveAspectRatio: 'xMidYMid slice' })
      : svg('path', { class: 'b', d: 'M1-52L34-41 1-30Z' }));
    if (flag) up.append(svg('rect', { class: 'l', x: 1, y: -52, width: 34, height: 23 }));
    g.append(up);
    camps.append(g);
  }
  return { world, me, cars, camp, /** Take the flags down again, and begin with clean paper. */ clear() { camps.replaceChildren(); for (const s of sheets.values()) { s.paper.remove(); s.drawn.remove(); } sheets.clear(); } };
}
