// Bigger or smaller against a friend: ten pairs, one try each, and the first right one gets the point.
import './size.css';
import { US, type Arena } from '../arena';
import { beam } from '../desk';
import { el } from '../dom';
import type { Rules } from '../duel';
import { STREAK, sizePair } from '../rounds';
import { area, flagImage, flagUrl, tap, toScale } from '../side';
import type { Country } from '../world';
import { first, line } from './quiz';

export type Pair = [Country, Country];
const COUNT = 10;
export const larger = ([a, b]: Pair) => (a.km2 > b.km2 ? a : b);
export const ratio = ([a, b]: Pair) => Math.max(a.km2, b.km2) / Math.min(a.km2, b.km2);

export const rules: Rules<Pair> = {
  /** No country comes twice, and the pairs get closer in size from the first to the last. */
  deal(_, random) {
    const list: Pair[] = [];
    while (list.length < COUNT) {
      const pair = sizePair((list.length * STREAK) / COUNT, undefined, random);
      if (!list.flat().some((c) => pair.includes(c))) list.push(pair);
    }
    return list.sort((a, b) => ratio(b) - ratio(a));
  },
  print: (q) => q.map((c) => c.id).join('-'),
  prizes: () => ['point'],
  time: () => 10000,
  shown: 3000,
  tries: 1,
  judge: (q, id) => (id === larger(q).id ? 'point' : undefined),
};

export const sizeDuel: Arena<Pair> = {
  rules,
  options: () => [{ id: 'pairs', name: 'Open a room', text: 'Ten pairs, closer and closer in size' }],
  optionName: () => 'ten pairs',
  invite: 'You both see the same two countries. The first to pick the larger one gets the point.',
  brief(list) {
    for (const c of list.flat()) new Image().src = flagUrl(c); // so that nobody has to wait for one during the match
    return `${list.length} pairs, a point for each. One try, so a wrong pick leaves it to your friend.`;
  },
  cover: () => beam(''),
  play(ring) {
    const { host, q } = ring, large = larger(q);
    let mine: string | undefined = ring.tried[0] ?? (ring.won.point?.by === ring.us ? large.id : undefined), shown = false;
    const pans = q.map((c) => el('button', { type: 'button', onclick: () => choose(c) }, flagImage(c), el('b', { textContent: c.name }), el('span', { textContent: ' ' }), el('em')));
    const under = el('div');
    function choose(c: Country) {
      if (!ring.can || (mine && mine !== c.id)) return; // the first choice counts
      const how = ring.answer(c.id, c.name, true);
      if (how === 'no') return;
      mine = c.id;
      if (how === 'wrong') host.flash(false);
      mark();
    }
    /** Your choice is seen at once, your friend's only with the answer. */
    function mark() {
      const theirs = !ring.shown ? undefined : ring.won.point && ring.won.point.by !== ring.us ? large.id : ring.missed[0];
      pans.forEach((b, i) => {
        const c = q[i], own = mine === c.id;
        b.classList.toggle('mine', own);
        b.classList.toggle('yes', ring.shown && c === large);
        b.classList.toggle('no', own && c !== large);
        b.disabled = !ring.can || (!!mine && !own);
        b.lastElementChild!.textContent = [...(own ? ['You'] : []), ...(theirs === c.id ? [ring.other] : [])].join(' and ');
      });
    }
    function open(turn: boolean) {
      const tip = !shown ? '' : large === q[0] ? 'left' : 'right';
      if (shown) pans.forEach((b, i) => {
        if (host.map.polysOf(q[i].id).length) b.firstElementChild!.replaceWith(toScale(host.map, q, q[i]));
        b.querySelector('span')!.textContent = area(q[i]);
      });
      const row = el('div', { className: `pans match ${tip}` }, ...pans);
      row.style.setProperty('--us', US);
      ring.table.open([el('p', { className: 'step', textContent: `Pair ${ring.at + 1} of ${ring.count}` }), el('h2', { textContent: shown ? `${large.name} is larger` : 'Which is larger?' }), beam(tip), row],
        [...(shown ? [first(ring), el('p', { textContent: 'Both drawn at the same scale.' })] : [el('p', { textContent: `By area, lakes included. ${tap() === 'Tap' ? 'Tap one' : 'Click one, or press ← or →'}.` })]), under], turn);
    }
    function key(e: KeyboardEvent) {
      const i = ['ArrowLeft', 'ArrowRight'].indexOf(e.key);
      if (i < 0 || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !ring.can || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      choose(q[i]);
    }
    document.addEventListener('keydown', key);
    return {
      draw(turn) {
        // The buttons stay where they are while you can press them, and the scale tips once.
        const fresh = turn || shown !== ring.shown;
        shown = ring.shown;
        mark();
        under.replaceChildren(...ring.foot(`Be quicker than ${ring.other}.`));
        if (fresh) open(turn);
      },
      close() { document.removeEventListener('keydown', key); },
    };
  },
  recap(q, { won: { point }, us, name }) {
    const large = larger(q), small = q[0] === large ? q[1] : q[0];
    return line(flagImage(large), large.name, `larger than ${small.name}`, point ? name(point.by) : '', point?.by === us);
  },
};
