// Ghost countries against a friend: a point for the first to click where it was, and one for the first to know when.
import type { Arena } from '../arena';
import { el } from '../dom';
import type { Rules } from '../duel';
import { GHOSTS, MIST, WRONG, span, year, years, type Ghost } from '../ghosts';
import { shuffle } from '../random';
import { button, tap } from '../side';
import { byId } from '../world';
import './ghosts.css';

export interface Haunt extends Ghost { options: number[]; right: number }
const HAUNTS = 6, TRIES = 3;
const PRIZES = ['place', 'year'] as const;
type Prize = typeof PRIZES[number];

export const rules: Rules<Haunt> = {
  deal: (_, random) => shuffle(GHOSTS, random).slice(0, HAUNTS).map((q) => ({ ...q, ...years(q, random) })),
  print: (q) => `${q.name} ${q.options}`,
  prizes: () => [...PRIZES],
  time: () => 40_000,
  tries: TRIES,
  judge(q, answer) {
    if (answer === `year:${q.right}`) return 'year';
    return [...q.lands, ...q.also].some((id) => answer === `place:${id}`) ? 'place' : undefined;
  },
};

/** What comes after "place:" or "year:". */
const said = (answer: string) => answer.slice(answer.indexOf(':') + 1);
const nameOf = (id: string) => byId.get(id)?.name ?? id;

export const ghostsDuel: Arena<Haunt> = {
  rules,
  onMap: true,
  options: () => [{ id: 'ghosts', name: 'Open a room', text: `${HAUNTS} places that are gone` }],
  optionName: () => `${HAUNTS} ghosts`,
  invite: 'You both see the same lost country. The first to find where it was gets a point, and so does the first to know when.',
  brief: (list) => `${list.length} ghosts, 40 seconds and two points each: one for the place, one for the year. ${TRIES} wrong guesses and you are out of that ghost.`,
  prize: (_, p, answer) => (p === 'place' ? `the place: ${nameOf(said(answer))}` : `the year: ${year(Number(said(answer)))}`),
  play(ring) {
    const { host, q } = ring, { map, plate } = host, lands = q.lands.map((id) => byId.get(id)!);
    let lit = false;
    /** Right answers on their way to the referee: a second click must not count as a wrong guess. */
    const sent = new Set<Prize>();
    const open = (p: Prize) => ring.can && !ring.won[p] && !sent.has(p);
    function give(p: Prize, value: string | number, name: string) {
      if (!open(p)) return;
      const how = ring.answer(`${p}:${value}`, name);
      if (how === 'right') sent.add(p);
      if (how === 'wrong' && p === 'place' && !lit) map.paint(String(value), WRONG, { animate: true });
    }
    for (const a of ring.tried) if (a.startsWith('place:')) map.paint(said(a), WRONG);

    function row(p: Prize) {
      const w = ring.won[p], us = w?.by === ring.us;
      return el('li', { className: w ? '' : 'open' }, el('span', { textContent: p === 'place' ? 'The place' : 'The year' }), el('em', { className: us ? 'us' : '', textContent: w ? (us ? 'You' : ring.other) : ring.shown ? 'Nobody' : 'A point' }));
    }
    function light() {
      lit = true;
      map.clearMarks(); // the wrong ones have been told, and red beside the answer only confuses
      for (const c of lands) map.paint(c.id, MIST, { animate: true });
      host.refresh(); // first, so that the camera knows how much of the map the panel covers
      map.flyToAll(lands);
    }
    return {
      draw() {
        const { shown, won } = ring, known = shown || !!won.place, dated = shown || !!won.year;
        const part = won.place && q.also.includes(said(won.place.id)) ? `It also held a part of ${nameOf(said(won.place.id))}.` : '';
        plate.replaceChildren(
          el('p', { className: 'step', textContent: `Ghost ${ring.at + 1} of ${ring.count}` }),
          el('h2', { textContent: q.name }),
          // While the year is still open, the map says enough about the place.
          shown ? el('p', { className: 'task', textContent: `It lasted from ${span(q)}. Today: ${lands.map((c) => c.name).join(', ')}. ${part}` }) : el('p', { textContent: `${q.clue} ${part}` }),
          el('div', { className: shown ? 'years told' : 'years' }, ...q.options.map((y) => {
            const b = button(year(y), () => give('year', y, year(y)), ''), wrong = ring.tried.includes(`year:${y}`);
            b.disabled = dated || wrong || !ring.can;
            b.classList.toggle('yes', dated && y === q.right);
            b.classList.toggle('no', wrong);
            return b;
          })),
          el('ul', { className: 'prizes' }, ...PRIZES.map(row)),
          ...ring.foot(won.place ? 'Pick a year in which it existed.' : won.year ? `${tap()} a country where it was.` : `${tap()} a country where it was, and pick a year in which it existed.`));
        if (known && !lit) light();
      },
      click(hit) {
        if (!hit || !open('place')) return;
        if (!hit.country) return host.toast(hit.name); // no country, so no guess
        give('place', hit.country.id, hit.country.name);
      },
    };
  },
  recap: (q, { won, us, name }) => el('div', { className: 'recipe' }, el('span', {}, `${q.name}, ${span(q)}`, ...PRIZES.map((p) => {
    const w = won[p], what = p === 'place' ? nameOf(w ? said(w.id) : q.lands[0]) : year(q.right);
    return el('em', { className: w ? '' : 'wrong', textContent: `${p === 'place' ? 'Place' : 'Year'}: ${what}, ${!w ? 'nobody' : w.by === us ? 'you' : name(w.by)}` });
  }))),
};
