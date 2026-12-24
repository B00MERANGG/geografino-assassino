// The road of the expedition: a paper map that is only drawn where somebody has been, and the cars on it.
import { el } from './dom';
import { FAR, STOPS, type Prompt } from './questions';
import { seeded } from './random';
import { svg } from './shapes';

const PX = 0.6; // screen pixels per km
const END = STOPS * FAR;
const SIGHT = 250; // how far ahead of the car the map gets drawn, in px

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
  bones: '<path class="w" d="M-18-4Q-24-10-17-11-16-17-11-11L9-7Q14-12 16-5 22-2 15 1 12 6 8 0L-12-5Q-16 0-18-4Z"/>',
};
/** What grows where: up to so many km, these drawings. */
const LAND: [number, string[]][] = [
  [750, ['house', 'house', 'tree', 'tree']], [1500, ['sheep', 'sheep', 'tree', 'hill']], [2500, ['hill', 'pine', 'pine', 'tree']], [3500, ['mountain', 'pine', 'hill']],
  [4450, ['dune', 'dune', 'cactus', 'bones']], [5500, ['palm', 'palm', 'volcano', 'hill']], [6200, ['peak', 'peak', 'mountain', 'bones']], [1e9, ['dragon', 'peak', 'volcano', 'bones']],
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
  const hidden: { x: number; node: Element }[] = []; // still blank paper, nearest last
  const chart = svg('g'), camps = svg('g', { class: 'camps' }), track = svg('path', { class: 'track' });
  {
    const random = seeded('the lie of the land');
    const spots: { x: number; y: number; node: SVGElement }[] = [];
    for (const [km, name] of PLACES) {
      const x = Math.min(km * PX, END * PX - 70), y = road(x) + 74; // the last one has to stay on the paper
      const t = svg('text', { x, y }, svg('tspan'));
      t.textContent = name;
      spots.push({ x, y, node: t });
    }
    const signs = spots.map(({ x, y }) => ({ x, y }));
    for (let gx = -1000; gx < END * PX - 90; gx += 104) for (let gy = -640; gy < 460; gy += 82) {
      const x = gx + random() * 70, y = gy + random() * 44 + (gx % 208 ? 38 : 0);
      const kinds = LAND.find(([to]) => x / PX < to)![1], kind = kinds[Math.floor(random() * kinds.length)];
      if (random() < 0.16 || (y > road(x) - 26 && y < road(x) + 62) || signs.some((s) => Math.abs(s.x - x) < 150 && y > s.y - 24 && y < s.y + 62)) continue;
      const g = svg('g', { transform: `translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.85 + random() * 0.4).toFixed(2)})` });
      const art = svg('g', { class: 'art' });
      art.innerHTML = ART[kind];
      g.append(art);
      spots.push({ x, y, node: g });
    }
    spots.sort((a, b) => a.y - b.y); // what is nearer stands in front
    for (const s of spots) { s.node.classList.add('blank'); chart.append(s.node); }
    hidden.push(...spots.map((s) => ({ x: s.x, node: s.node })).sort((a, b) => b.x - a.x));
  }
  const paper = el('div', { className: 'paper' });
  paper.style.width = `${END * PX + 60 + 1100}px`;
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
  const world = el('div', { className: 'world' }, paper, land);


  const path = (x: number) => {
    let d = `M-1000 ${road(-1000).toFixed(1)}`;
    for (let q = -990; q < x; q += 10) d += `L${q} ${road(q).toFixed(1)}`;
    return d;
  };
  const put = (g: SVGElement, x: number) => {
    const tilt = (Math.atan2(road(x + 12) - road(x - 12), 24) * 180) / Math.PI;
    g.setAttribute('transform', `translate(${x} ${road(x)}) rotate(${(tilt * 0.7).toFixed(1)})`);
  };
  const draw = (x: number) => { while (hidden.length && hidden[hidden.length - 1].x < x + SIGHT) hidden.pop()!.node.classList.remove('blank'); };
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
    const g = svg('g', { class: fresh ? 'camp new' : 'camp', transform: `translate(${x} ${road(x) + 8})` });
    const up = svg('g', {}, svg('path', { class: 'l', d: 'M0 0V-52' }), flag
      ? svg('image', { href: `${import.meta.env.BASE_URL}flags/${flag}.svg`, x: 1, y: -52, width: 34, height: 23, preserveAspectRatio: 'xMidYMid slice' })
      : svg('path', { class: 'b', d: 'M1-52L34-41 1-30Z' }));
    if (flag) up.append(svg('rect', { class: 'l', x: 1, y: -52, width: 34, height: 23 }));
    g.append(up);
    camps.append(g);
  }
  return { world, me, cars, camp, /** Take the flags down again. */ clear() { camps.replaceChildren(); } };
}
