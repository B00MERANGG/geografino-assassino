// Hot and cold against a friend: both look for the same hidden country, each with their own guesses on their own map.
import './heat.css';
import type { Arena } from '../arena';
import { THEM, US } from '../arena';
import { el } from '../dom';
import type { Rules } from '../duel';
import { shuffle } from '../random';
import { gapKm, heading, heatColour } from '../rounds';
import { flagImage, km, plural, pointsOf, readCountry } from '../side';
import { warm } from '../sound';
import { byId, countries, type Country } from '../world';

const HIDDEN = 3;
/** Nobody should have to look for a speck. */
export const FAIR = countries.filter((c) => !c.tiny);

export const rules: Rules<Country> = {
  deal: (_, random) => shuffle(FAIR, random).slice(0, HIDDEN),
  print: (q) => q.id,
  prizes: () => ['country'],
  time: () => 120_000,
  shown: 5000,
  tries: Infinity,
  judge: (q, id) => (id === q.id ? 'country' : undefined),
};

export const heatDuel: Arena<Country> = {
  rules,
  onMap: true,
  options: () => [{ id: 'world', name: 'Open a room', text: 'The whole world' }],
  optionName: () => 'the whole world',
  invite: 'You both look for the same hidden country, and only you see your own guesses. The first to name it gets the point.',
  brief: (list) => `${list.length} hidden countries, two minutes each. A wrong guess costs nothing and tells you how close you are.`,
  play(ring) {
    const { host, q } = ring, { map } = host, goal = pointsOf(map, q), far = new Map<string, number>();
    /** Border to border. Worked out once for every guess. */
    function gap(id: string): number {
      let n = far.get(id);
      if (n === undefined) far.set(id, n = q.borders.includes(id) ? 0 : Math.max(1, gapKm(pointsOf(map, byId.get(id)!), goal)));
      return n;
    }
    let told = false;
    for (const id of ring.tried) map.paint(id, heatColour(gap(id)));
    return {
      ask: 'Guess a country', auto: true,
      draw() {
        const { tried, shown } = ring, by = ring.won.country?.by, last = tried.length ? byId.get(tried[tried.length - 1])! : undefined;
        if (shown && !told) {
          told = true;
          map.paint(q.id, by === undefined ? host.colour(q) : by === ring.us ? US : THEM, { animate: true });
          map.selected = q.id;
          map.flyToCountry(q);
        }
        host.plate.replaceChildren(
          el('p', { className: 'step', textContent: `Country ${ring.at + 1} of ${ring.count}` }),
          el('h2', { textContent: shown ? `It was ${q.name}` : 'Find the hidden country' }),
          ...(shown ? [el('p', { textContent: by === undefined ? 'Nobody found it.' : by === ring.us ? `You were first, with ${plural(tried.length + 1, 'guess', 'guesses')}.` : `${ring.other} was first.` })] : []),
          ...ring.foot(!last ? 'Name any country. The map shows how close you are, border to border.'
            : gap(last.id) ? `${km(gap(last.id))} from ${last.name}. Go ${heading(last, q)}.` : `${last.name} touches it. Go ${heading(last, q)}.`),
          el('ul', { className: 'guesses' }, ...[...tried].sort((a, b) => gap(a) - gap(b)).map((id) => {
            const c = byId.get(id)!, swatch = el('i');
            swatch.style.background = heatColour(gap(id));
            return el('li', { className: c === last ? 'latest' : '' },
              el('button', { type: 'button', onclick: () => map.flyToCountry(c) }, swatch, el('span', { textContent: c.name }), el('em', { textContent: gap(id) ? km(gap(id)) : 'next door' })));
          })));
      },
      enter(text) {
        const c = readCountry(text, host);
        if (!c) return;
        host.clearInput();
        const how = ring.answer(c.id, c.name, true);
        if (how === 'again' && c !== q) { host.flash(false); host.toast(`You tried ${c.name}`); }
        if (how !== 'wrong' || ring.shown) return;
        const colour = heatColour(gap(c.id));
        host.flash(true, colour, true);
        warm(gap(c.id));
        map.paint(c.id, colour, { animate: true });
        map.showFound(c);
      },
    };
  },
  recap: (q, { won, us, name }) => el('div', { className: 'recipe hunted' }, flagImage(q), el('span', {}, q.name,
    el('em', { className: won.country ? '' : 'wrong', textContent: !won.country ? 'Nobody' : won.country.by === us ? 'You' : name(won.country.by) }))),
};
