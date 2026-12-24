// Clock detective against a friend: both read the same clues, and the closest pin gets the point.
import { THEM, US, type Arena } from '../arena';
import { CITIES, clues, credit, kmBetween, weather, type City } from '../detective';
import { el } from '../dom';
import type { Rules, Who } from '../duel';
import { shuffle } from '../random';
import { button, km, tap } from '../side';
import { warm } from '../sound';
import { byId, type LonLat } from '../world';
import './clock.css';

const CASES = 5;
/** So long before the end a pin that was not confirmed goes in by itself, so that it still reaches the referee in time. */
const LAST = 700;

/** "lon,lat" as a place, or undefined when it is none. */
export function readPin(answer: string): LonLat | undefined {
  if (!/^-?\d{1,3}(\.\d{1,9})?,-?\d{1,2}(\.\d{1,9})?$/.test(answer)) return undefined;
  const [lon, lat] = answer.split(',').map(Number);
  return Math.abs(lon) <= 180 && Math.abs(lat) <= 90 ? [lon, lat] : undefined;
}
export const writePin = ([lon, lat]: LonLat) => `${lon.toFixed(3)},${lat.toFixed(3)}`;

export const rules: Rules<City> = {
  deal: (_, random) => shuffle(CITIES, random).slice(0, CASES),
  print: (q) => q.name,
  prizes: () => ['closest'],
  time: () => 45_000,
  tries: Infinity, // one pin each; a guess can't be wrong, only far
  judge: () => undefined,
  measure(q, answer) { const at = readPin(answer); return at ? kmBetween(at, q.at) : NaN; },
};

/** The weather in the cities of this match, by name. It is asked once for all of them, and again only for what failed or is old. */
const reports = new Map<string, { since: number; text: Promise<string | undefined> }>();
function forecast(cities: City[]) {
  const now = Date.now(), ask = cities.filter((q) => now - (reports.get(q.name)?.since ?? -Infinity) > 18e5);
  if (!ask.length) return;
  const all = weather(ask);
  ask.forEach((q, i) => reports.set(q.name, { since: now, text: all.then((r) => r[i], () => { reports.delete(q.name); return undefined; }) }));
}

const minuteNow = () => Math.floor(Date.now() / 6e4);
const placeOf = (q: City) => `${q.name}, ${byId.get(q.country)!.name}`;
/** How far off somebody was. */
const off = (q: City, answer: string | null) => (answer === null ? 'no pin' : `${km(rules.measure!(q, answer))} off`);

export const clockDuel: Arena<City> = {
  rules,
  onMap: true,
  options: () => [{ id: 'now', name: 'Open a room', text: `${CASES} cities, right now` }],
  optionName: () => `${CASES} cities`,
  invite: 'You both see the same clock, sun and weather. The closest pin on the map gets the point.',
  brief(list) {
    forecast(list); // one call for the whole match, while the two get ready
    return `${list.length} cities, 45 seconds each. Put a pin on the map and confirm it. The closest gets the point.`;
  },
  play(ring) {
    const { host, q, us } = ring, { map, plate } = host, them = (1 - us) as Who;
    let pin: LonLat | undefined, report = 'Calling…', minute = 0, told = false, closed = false, before = ring.clock;
    forecast([q]); // only when it isn't known yet, as after a reload
    void reports.get(q.name)?.text.then((text) => { report = text ?? 'No report today'; if (!closed && !told) draw(); });
    const mine = () => { const a = ring.given[us]; return a === null ? pin : readPin(a); };
    const settle = () => { if (pin && ring.can) ring.answer(writePin(pin)); };

    function draw() {
      if (ring.shown) return tell();
      minute = minuteNow();
      const at = mine();
      map.pins = at ? [{ at, colour: US }] : [];
      const [status, ...more] = ring.foot(pin ? 'You can still move your pin.' : `Read the clues, then ${tap().toLowerCase()} the map. The closest gets the point.`);
      plate.replaceChildren(
        el('p', { className: 'step', textContent: `City ${ring.at + 1} of ${ring.count}` }),
        el('h2', { textContent: 'Where is this, right now?' }),
        ...(pin && ring.can ? [button('This is the place', settle)] : []),
        status, ...clues(q, report), ...more, credit());
    }
    function tell() {
      const { given, won } = ring, by = won.closest?.by;
      const row = (who: Who, name: string, colour: string) => el('li', {}, el('i', { style: `background:${colour}` }), el('span', { textContent: name }), el('em', { textContent: off(q, given[who]) }));
      plate.replaceChildren(
        el('p', { className: 'step', textContent: `City ${ring.at + 1} of ${ring.count}` }),
        el('h2', { textContent: placeOf(q) }),
        el('p', { className: 'task', textContent: by === undefined ? 'Nobody put a pin.' : by === us ? 'You were closest: a point for you.' : `${ring.other} was closest.` }),
        el('ul', { className: 'guesses' }, row(us, 'You', US), row(them, ring.other, THEM)),
        ...ring.foot(''));
      if (told) return;
      told = true;
      const [ours, theirs] = [us, them].map((who) => (given[who] === null ? undefined : readPin(given[who]!)));
      map.pins = [...(ours ? [{ at: ours, colour: US, name: 'You' }] : []), ...(theirs ? [{ at: theirs, colour: THEM, name: ring.other }] : []), { at: q.at, colour: '#ffd166', name: q.name }];
      if (ours && by !== us) warm(kmBetween(ours, q.at));
      host.refresh(); // first, so that the camera knows how much of the map the panel covers
      map.flyToPlace(q.at);
    }
    return {
      draw,
      click(_, place) {
        if (!place || !ring.can) return;
        const first = !pin;
        pin = place;
        if (first) { draw(); host.refresh(); } else map.pins = [{ at: place, colour: US }];
      },
      tick() {
        if (ring.shown) return;
        const gap = before - ring.clock; // a page in the background ticks slowly
        before = ring.clock;
        if (ring.clock <= Math.max(LAST, 2 * gap)) settle();
        else if (minuteNow() !== minute) draw();
      },
      close() { closed = true; },
    };
  },
  recap: (q, { won, given, us, name }) => {
    const by = won.closest?.by, them = (1 - us) as Who;
    const line = (who: Who, label: string) => el('em', { className: by === who ? '' : 'far', textContent: `${label}: ${off(q, given[who])}` });
    return el('div', { className: 'recipe' }, el('span', {}, placeOf(q), line(us, 'You'), line(them, name(them))));
  },
};
