// The expedition: seven questions, one long drive over a paper map that is only drawn where you have been.
import { stamp } from './desk';
import { el } from './dom';
import { about, factOn, loadNotes } from './notes';
import { rarest, scraps } from './rare';
import { RANKS, STOPS, STOP_MS, FAR, dailyPrompts, fill, forgive, freshPrompts, isName, rank, read, reward, type Prompt, type Reply } from './questions';
import { seeded } from './random';
import { streak, today } from './rounds';
import { svg } from './shapes';
import type { Side, SideHost } from './side';
import { play, soundSwitch } from './sound';
import { normalize } from './normalize';
import { store } from './storage';
import { clock } from './game';
import { finishRound } from './watch';

const PX = 0.6; // screen pixels per km
const END = STOPS * FAR;
const SIGHT = 250; // how far ahead of the car the map gets drawn, in px

/** Where the road is, in px from the middle line of the map. */
const road = (x: number) => 40 * Math.sin(x / 190) + 22 * Math.sin(x / 83 + 1);

/** Written on the map along the way. */
const PLACES: [number, string][] = [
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

const nameOf = (p: Prompt, id: string) => p.answers.find((a) => a.id === id)?.name ?? id;

let ready = '';
/** Today's questions have long lists of answers, which have to be fetched before the trip starts. */
export const tripReady = () => ready === today();
export async function prepareTrip(): Promise<void> {
  const day = today();
  await fill(dailyPrompts(day));
  ready = day;
}

export function expedition(host: SideHost): Side {
  const { plate } = host;
  const day = today();
  const saved = store.trip();
  const mine = saved?.day === day ? saved : undefined;
  let daily = true;
  let list = dailyPrompts(day);
  let results: { id?: string; km: number; ms?: number }[] = mine?.results ?? [];
  let carried = mine?.left;
  let answered = false;
  let left = STOP_MS, since = 0; // since = 0: the clock is stopped
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const remaining = () => Math.max(0, left - (since ? performance.now() - since : 0));
  const over = () => results.length >= STOPS && !answered;
  const total = () => results.reduce((n, r) => n + r.km, 0);
  const far = (n: number) => `${Math.round(n).toLocaleString('en')} km`;
  const keepClock = () => { if (daily && !answered && !over()) store.saveTrip({ day, results, left: remaining() }); };

  // ---- The map ----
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
  const car = svg('g', { class: 'rig' });
  const wreck = svg('g', { transform: 'translate(-60 12)' });
  wreck.innerHTML = CAR;
  car.append(wreck);
  land.append(chart, track, camps, car);
  const world = el('div', { className: 'world' }, paper, land);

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

  // ---- Everything in front of it ----
  const gone = el('b'), pips = el('ol', { className: 'pips' });
  const menu = el('button', { type: 'button', className: 'menu', textContent: 'Menu', onclick: () => host.menu() });
  const card = el('section', { className: 'question' });
  card.setAttribute('aria-live', 'polite');
  /** A misspelled answer waits here until the player says yes. */
  let offer: { text: string; id: string } | undefined;
  const box = el('input', { type: 'text', placeholder: 'Type one answer', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', dir: 'auto' });
  box.setAttribute('aria-label', 'Your answer');
  box.setAttribute('autocorrect', 'off');
  box.setAttribute('autocapitalize', 'off');
  box.oninput = () => { if (offer) { offer = undefined; say.textContent = ''; } };
  const ring = svg('circle', { cx: 32, cy: 32, r: 27, pathLength: 100, class: 'run' });
  const seconds = el('b');
  const dial = el('div', { className: 'dial' }, svg('svg', { viewBox: '0 0 64 64' }, svg('circle', { cx: 32, cy: 32, r: 27 }), ring), seconds);
  dial.setAttribute('role', 'timer');
  const say = el('p', { className: 'say' });
  say.setAttribute('role', 'status');
  const form = el('form', { className: 'reply', onsubmit(e: Event) { e.preventDefault(); submit(); } }, say, dial, box, el('button', { type: 'submit', textContent: 'Go' }));
  const root = el('div', { className: 'trek' }, world, el('header', {}, el('div', { className: 'gone' }, gone, el('span', { textContent: 'from home' })), pips, el('div', { className: 'side-buttons' }, soundSwitch(el('button', { type: 'button', className: 'menu' })), menu)), card, form);
  plate.replaceChildren(root);
  plate.scrollTop = 0;

  // ---- Driving ----
  let shown = 0, frame = 0;
  let show: (() => void) | undefined; // takes the big moment off the screen
  let arrive: (() => void) | undefined; // what still has to happen at the end of this drive
  function place(km: number) {
    shown = km;
    const x = km * PX;
    world.style.transform = `translate3d(${-x}px,0,0)`;
    const tilt = (Math.atan2(road(x + 12) - road(x - 12), 24) * 180) / Math.PI;
    car.setAttribute('transform', `translate(${x} ${road(x)}) rotate(${(tilt * 0.7).toFixed(1)})`);
    let d = `M-1000 ${road(-1000).toFixed(1)}`;
    for (let q = -990; q < x; q += 10) d += `L${q} ${road(q).toFixed(1)}`;
    track.setAttribute('d', d);
    while (hidden.length && hidden[hidden.length - 1].x < x + SIGHT) hidden.pop()!.node.classList.remove('blank');
    gone.textContent = far(km);
  }
  function drive(to: number, then?: () => void) {
    cancelAnimationFrame(frame);
    arrive?.(); // a quick player sets off again before the car has stopped
    arrive = then;
    const from = shown, start = performance.now(), ms = calm ? 0 : Math.min(2300, 800 + Math.abs(to - from) * 1.5);
    root.classList.toggle('driving', to > from && !calm);
    const step = (now: number) => {
      const t = ms ? Math.min(1, Math.max(0, (now - start) / ms)) : 1;
      place(from + (to - from) * (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2));
      if (t < 1) frame = requestAnimationFrame(step);
      else { root.classList.remove('driving'); arrive = undefined; then?.(); }
    };
    step(start);
  }

  // ---- Play ----
  const focus = () => { if (!matchMedia('(pointer: coarse)').matches) (answered || over() ? card.querySelector<HTMLElement>('.go') : box)?.focus({ preventScroll: true }); };
  const dot = (km: number) => { const i = el('i'); i.style.background = rank(km).colour; return i; };
  function drawPips() {
    pips.replaceChildren(...Array.from({ length: STOPS }, (_, i) => {
      const r = results[i], li = el('li', { title: r ? `${rank(r.km).name}, ${far(r.km)}` : `Question ${i + 1}` });
      if (r) li.style.background = rank(r.km).colour;
      li.classList.toggle('now', !answered && i === results.length);
      return li;
    }));
  }
  function showClock() {
    const ms = remaining();
    ring.style.strokeDashoffset = String(100 - (100 * ms) / STOP_MS);
    seconds.textContent = String(Math.ceil(ms / 1000));
    dial.classList.toggle('low', ms <= 6000);
  }
  function ask() {
    answered = false;
    if (over()) return finish();
    left = carried ?? STOP_MS;
    carried = undefined;
    since = performance.now();
    box.value = say.textContent = '';
    root.dataset.stage = 'ask';
    card.replaceChildren(el('p', { className: 'step', textContent: `${daily ? 'Today’s trip' : 'Practice trip'}, question ${results.length + 1} of ${STOPS}` }),
      el('h2', { textContent: list[results.length].text }), el('p', { textContent: 'The rarer your answer, the farther you get.' }));
    drawPips();
    showClock();
    host.refresh();
    focus();
  }
  function wrong(text: string) {
    play('bad');
    say.textContent = text;
    form.classList.remove('shake');
    void form.offsetWidth; // restart the animation
    form.classList.add('shake');
    box.select();
  }
  function didYouMean(text: string, a: Reply) {
    offer = { text, id: a.id };
    const yes = el('button', { type: 'button', className: 'offer', textContent: `Did you mean ${a.name}?`, onclick: () => { if (offer && !answered && !over()) settle(offer.id); } });
    say.replaceChildren(yes, el('span', { textContent: 'Enter for yes, or keep typing' }));
    box.focus({ preventScroll: true });
  }
  /** Nothing counts until Enter or the button. Anything that isn't accepted can be tried again while there is time. */
  function submit() {
    if (answered || over()) return;
    const text = box.value.trim();
    if (!text) return;
    const { answers } = list[results.length], hit = read(answers, text);
    if (hit) return settle(hit.id);
    if (offer?.text === text) return settle(offer.id);
    const near = forgive(answers, text);
    if (near) return didYouMean(text, near);
    const m = host.matcher.match(text, () => false);
    const known = m.type === 'hit' || isName(text);
    wrong(known ? `“${text}” doesn’t fit. Try another` : `“${text}” isn’t on the list. Check the spelling or try another`);
  }
  /** Every answer, the rarest colour first and by name within a colour, with a box to look one up. */
  function answerList(p: Prompt, id?: string) {
    const groups = RANKS.map((r) => ({ r, all: p.answers.filter((a) => rank(reward(p, a.id)) === r).sort((a, b) => a.name.localeCompare(b.name, 'en')) })).filter((g) => g.all.length);
    const rows = new Map<string, HTMLElement>();
    const parts = groups.map(({ r, all }) => {
      const head = el('h3', {}, dot(r.from), r.name);
      return { head, all, list: el('ul', { className: 'others' }, ...all.map((a) => {
        const li = el('li', { className: a.id === id ? 'mine' : '' }, el('span', {}, a.name, el('small', { textContent: about(p, a) })), el('em', { textContent: String(reward(p, a.id)) }));
        rows.set(a.id, li);
        return li;
      })) };
    });
    const note = el('p', { className: 'found' });
    note.setAttribute('role', 'status');
    const look = el('input', { type: 'search', className: 'look', placeholder: 'Would yours have counted?', autocomplete: 'off', spellcheck: false, dir: 'auto' });
    look.setAttribute('aria-label', 'Search the answers');
    look.setAttribute('autocorrect', 'off');
    look.oninput = () => {
      const text = look.value.trim(), part = normalize(text);
      // Another name for it, or a small slip, finds it too.
      const meant = text ? read(p.answers, text) ?? forgive(p.answers, text) : undefined;
      let n = 0;
      for (const { head, all, list } of parts) {
        let here = 0;
        for (const a of all) {
          const on = !part || a.id === meant?.id || normalize(a.name).includes(part);
          rows.get(a.id)!.hidden = !on;
          if (on) here++;
        }
        head.hidden = list.hidden = !here;
        n += here;
      }
      note.textContent = n ? '' : `No, “${text}” isn’t an answer to this one.`;
    };
    return [look, note, ...parts.flatMap((x) => [x.head, x.list])];
  }
  function settle(id?: string) {
    const p = list[results.length];
    left = remaining();
    since = 0;
    offer = undefined;
    const got = id ? reward(p, id) : 0;
    results.push({ id, km: got, ms: STOP_MS - left });
    if (daily) store.saveTrip({ day, results });
    answered = true;
    box.blur();
    root.dataset.stage = 'told';
    const r = rank(got), best = p.answers[p.answers.length - 1];
    const label = el('strong', { className: 'stamp', textContent: r.name });
    label.style.setProperty('--c', r.colour);
    const mine = p.answers.find((a) => a.id === id), fact = mine && factOn(p, mine);
    card.replaceChildren(el('p', { className: 'step', textContent: p.text }),
      el('div', { className: 'verdict' }, el('h2', { textContent: id ? nameOf(p, id) : 'Out of time' }), label, el('b', { className: 'plus', textContent: id ? `+${far(got)}` : '0 km' })),
      ...(mine && about(p, mine) ? [el('p', { className: 'about', textContent: about(p, mine) })] : []),
      ...(fact ? [el('p', { className: 'trivia', textContent: fact })] : []),
      el('p', { textContent: id === best.id ? 'Nobody gets farther than that.' : `Would have got you farthest: ${best.name}` }),
      el('div', { className: 'row' }, el('button', { type: 'button', className: 'go', textContent: results.length < STOPS ? 'Next question' : 'See your trip', onclick: ask })));
    drawPips();
    host.refresh();
    const at = total(), go = () => { drive(at, () => { if (id) camp(at, p, id, true); }); focus(); };
    if (id && id === best.id) {
      play(6);
      show = rarest(root, nameOf(p, id), `+${far(got)}`, () => { show = undefined; scraps(root, label, r.colour, 90); go(); });
      return;
    }
    const level = RANKS.length - 1 - RANKS.indexOf(r);
    play(id ? Math.min(5, level) : 'late');
    if (id) scraps(root, label, r.colour, [0, 0, 8, 18, 36, 64][Math.min(5, level)]);
    go();
  }
  /** One question of the finished trip. All its answers unfold below it; until the trip is over they stay secret. */
  function stopOf(p: Prompt, r: { id?: string; km: number }) {
    const box = el('details', { name: 'stops' }, el('summary', {}, dot(r.km),
      el('span', {}, el('b', { textContent: r.id ? nameOf(p, r.id) : 'No answer' }), el('small', { textContent: p.text }), el('small', { className: 'more', textContent: `All ${p.answers.length} answers` })),
      el('em', {}, far(r.km), el('small', { textContent: rank(r.km).name }))));
    // Some lists are hundreds of lines long, so they are only made when asked for.
    box.addEventListener('toggle', () => { if (box.open && box.childElementCount === 1) box.append(...answerList(p, r.id)); });
    return box;
  }
  function finish() {
    since = 0;
    const sum = total(), took = results.reduce((n, r) => n + (r.ms ?? 0), 0);
    const best = finishRound(daily ? 'soundings' : 'practice', sum, { ms: took, day: daily ? day : undefined })!;
    const passed = PLACES.filter(([km]) => km <= sum).pop();
    root.dataset.stage = 'done';
    drawPips();
    const top = results.reduce((a, r, i) => (r.id && r.km > (results[a].id ? results[a].km : -1) ? i : a), 0);
    const facts = el('dl', { className: 'facts' });
    for (const [k, v] of [
      ['Rarest answer', results[top].id ? `${nameOf(list[top], results[top].id!)}, ${far(results[top].km)}` : 'None this time'],
      ['Answered', `${results.filter((r) => r.id).length} of ${STOPS}`],
      ...(took ? [['Your time', clock(took)]] : []),
      [daily ? 'Your record' : 'Practice record', far(best)],
      ...(daily ? [['Days in a row', String(streak(store.days()))]] : []),
    ]) facts.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
    const seal = stamp(Number(day.slice(-2)), passed ? passed[1] : 'The driveway', new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), true, 'Got as far as');
    const text = `Geografino Assassino, ${day}\n${results.map((r) => rank(r.km).square).join('')} ${far(sum)}`;
    card.replaceChildren(el('p', { className: 'step', textContent: daily ? 'That’s today’s trip. A new one tomorrow.' : 'End of the practice trip' }),
      el('div', { className: 'arrival' }, el('h2', { className: 'sum', textContent: far(sum) }), seal),
      facts,
      el('div', { className: 'row' }, el('button', { type: 'button', className: 'go', textContent: 'My passport', onclick: () => host.passport() }), el('button', { type: 'button', className: 'text', textContent: 'Practice trip', onclick() {
        const next = freshPrompts(Math.random), b = this as HTMLButtonElement;
        b.disabled = true;
        void fill(next).then(() => {
          if (!b.isConnected) return; // left for another game meanwhile
          daily = false; results = []; carried = undefined; list = next;
          drive(0, ask);
          camps.replaceChildren();
        }, () => { b.disabled = false; host.toast('The questions could not be loaded. Check your connection.', 6000); });
      } }), ...(daily ? [el('button', { type: 'button', className: 'text', textContent: 'Copy result', onclick(e: Event) {
        const b = e.currentTarget as HTMLElement;
        const done = (t: string) => { b.textContent = t; };
        if (!navigator.clipboard) return done('Needs an https page');
        navigator.clipboard.writeText(text).then(() => done('Copied'), () => done('Copying was blocked'));
      } })] : [])),
      el('ol', { className: 'log' }, ...results.map((r, i) =>
        el('li', {}, stopOf(list[i], r)))));
    host.refresh();
    focus();
  }

  void loadNotes().catch(() => {}); // without them the game only says less
  place(total());
  results.reduce((km, r, i) => { if (r.id) camp(km + r.km, list[i], r.id, false); return km + r.km; }, 0);
  ask();
  return {
    kind: 'soundings',
    view: () => ({ score: '', of: '', over: false }),
    enter() {},
    tick() {
      if (!since) return;
      showClock();
      if (remaining()) keepClock(); else settle(offer?.id); // the bell counts as a yes to "Did you mean"
    },
    pause(on) {
      if (!over() && !answered) {
        if (on) { left = remaining(); since = 0; } else if (!since) since = performance.now();
      }
      if (!on && !show) focus();
    },
    close() { show?.(); keepClock(); since = 0; cancelAnimationFrame(frame); },
  };
}
