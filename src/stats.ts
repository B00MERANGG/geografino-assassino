// My stats: every round that was finished, counted per game. Everything stays in this browser.
import { BLENDED } from './blend';
import { DAILY } from './daily';
import { SOLVED } from './detective';
import { el } from './dom';
import { HAUNTED } from './ghosts';
import { GAMES, type GameId } from './menu';
import { long, written } from './passport';
import { FARTHEST } from './questions';
import { STREAK, streak, today } from './rounds';
import { store, type Round } from './storage';

const n = (x: number) => x.toLocaleString('en');
/** Games with a round of the day, the expedition included. */
export const everyDay = (id: GameId) => id === 'soundings' || DAILY.has(id);
export const COUNTED = GAMES.filter((g) => g.id !== 'explore');

interface Scale {
  /** What the average is of. */
  unit: string;
  /** The lowest score of every bar and what is written beside it, in order. */
  bars: [from: number, label: string][];
  /** What a round without a score is called. */
  lost?: string;
  average(v: number): string;
}
const outOf = (most: number, digits = 1) => (v: number) => `${v.toLocaleString('en', { maximumFractionDigits: digits })} / ${n(most)}`;
const TEN: Scale = { unit: 'Average', average: outOf(10), bars: [[0, '0 to 2'], [3, '3 or 4'], [5, '5 or 6'], [7, '7 or 8'], [9, '9'], [10, '10']] };
const NAMED: Scale = { unit: 'Average', average: (v) => `${Math.floor(v)}%`, bars: [[0, 'Under 25%'], [25, '25 to 49%'], [50, '50 to 74%'], [75, '75 to 99%'], [100, 'All']] };
const THOUSANDS = (most: number): [number, string][] => Array.from({ length: most / 1000 }, (_, i) => [i * 1000, i * 1000 + 1000 === most ? `${n(i * 1000)} to ${n(most)}` : `${n(i * 1000)} to ${n(i * 1000 + 999)}`]);
export const SCALES: Partial<Record<GameId, Scale>> = {
  type: NAMED, find: NAMED, capitals: TEN, flags: TEN, outline: TEN,
  soundings: { unit: 'Average', average: (v) => `${n(Math.round(v))} / ${n(FARTHEST)} km`, bars: THOUSANDS(FARTHEST) },
  clock: { unit: 'Average', average: outOf(SOLVED, 0), bars: THOUSANDS(SOLVED) },
  heat: { unit: 'Average guesses', average: (v) => v.toLocaleString('en', { maximumFractionDigits: 1 }), lost: 'Not found', bars: [[1, '1 guess'], [2, '2 or 3'], [4, '4 to 6'], [7, '7 to 10'], [11, '11 to 15'], [16, '16 or more']] },
  route: { unit: 'Average detour', average: (v) => v.toLocaleString('en', { maximumFractionDigits: 1 }), lost: 'Didn’t arrive', bars: [[0, 'Shortest way'], [1, '1 more'], [2, '2 more'], [3, '3 or more']] },
  size: { unit: 'Average', average: outOf(STREAK), bars: [[0, '0 to 4'], [5, '5 to 9'], [10, '10 to 14'], [15, '15 to 19'], [20, '20 to 29'], [30, '30']] },
  ghosts: { unit: 'Average', average: outOf(HAUNTED), bars: [[0, '0 to 3'], [4, '4 to 7'], [8, '8 to 11'], [12, '12 to 15'], [16, '16']] },
  blend: { unit: 'Average', average: outOf(BLENDED), bars: [[0, '0 to 5'], [6, '6 to 11'], [12, '12 to 17'], [18, '18 to 23'], [24, '24']] },
};

/** The most days in a row there ever were. */
export function longest(days: string[]): number {
  let best = 0, run = 0, last = NaN;
  for (const t of [...new Set(days)].sort().map((d) => Date.parse(`${d}T12:00:00Z`))) {
    run = t - last === 864e5 ? run + 1 : 1;
    last = t;
    best = Math.max(best, run);
  }
  return best;
}
const scoreOf = (r: Round) => (r.v === undefined ? undefined : r.of ? (100 * r.v) / r.of : r.v);
export interface Count { rounds: Round[]; average?: number; bars: { label: string; count: number; last: boolean }[] }
/** Sort rounds into the bars of their game. */
export function count(id: GameId, rounds: Round[]): Count {
  const { bars, lost } = SCALES[id]!;
  const place = (r: Round) => { const s = scoreOf(r); return s === undefined ? bars.length : Math.max(0, bars.filter(([from]) => s >= from).length - 1); };
  const at = rounds.map(place), scores = rounds.map(scoreOf).filter((s) => s !== undefined);
  return {
    rounds, average: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : undefined,
    bars: [...bars.map(([, l]) => l), ...(lost ? [lost] : [])].map((label, i) => ({ label, count: at.filter((x) => x === i).length, last: at[at.length - 1] === i })),
  };
}

const WEEKS = 5;
/** The last weeks, Monday first, with the days on which something was played. */
function calendar(day: string) {
  const played = new Set(store.days()), now = new Date(`${day}T12:00:00Z`);
  const first = now.getTime() - ((now.getUTCDay() + 6) % 7) * 864e5 - (WEEKS - 1) * 7 * 864e5;
  const grid = el('ol', { className: 'weeks' });
  for (const d of 'MTWTFSS') { const h = el('li', { className: 'head', textContent: d }); h.setAttribute('aria-hidden', 'true'); grid.append(h); }
  for (let i = 0; i < WEEKS * 7; i++) {
    const date = new Date(first + i * 864e5), key = date.toISOString().slice(0, 10), on = played.has(key);
    const li = el('li', { className: `${on ? 'on' : ''}${key === day ? ' now' : ''}${key > day ? ' ahead' : ''}`, title: `${written(key)}${on ? ', played' : ''}` }, String(date.getUTCDate()));
    if (on) li.append(el('span', { className: 'sr', textContent: ', played' }));
    grid.append(li);
  }
  return grid;
}
const tiles = (list: [string, string][]) => el('dl', { className: 'tiles' }, ...list.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));

/** Fill the page, open at one game. `go` opens that game in the menu. */
export function fillStats(box: HTMLDialogElement, at: GameId, go: (id: GameId) => void) {
  const day = today(), days = store.days(), logs = Object.values(store.logs());
  const all = el('section', { className: 'holder' }, el('h2', { textContent: 'My stats' }),
    tiles([['Days in a row', n(streak(days))], ['Longest run', n(longest(days))], ['Rounds finished', n(logs.reduce((a, l) => a + l.rounds, 0))], ['Time played', long(logs.reduce((a, l) => a + l.ms, 0))]]),
    el('h3', { textContent: 'Days you played' }), calendar(day),
    el('p', { className: 'small', textContent: 'Kept in this browser only. Clearing its data clears this too.' }));

  const choice = el('select', {}, ...COUNTED.map((g) => el('option', { value: g.id, textContent: g.name, selected: g.id === at })));
  choice.setAttribute('aria-label', 'Game');
  const body = el('div', { className: 'counted' });
  const game = el('section', { className: 'one' }, el('div', { className: 'which' }, choice), body);
  function draw() {
    const id = choice.value as GameId, scale = SCALES[id]!, rounds = store.rounds(id);
    // Practice can be repeated until it goes well, so it is counted apart from the round of the day.
    const part = (title: string, some: Round[], daily: boolean) => {
      const c = count(id, some), most = Math.max(1, ...c.bars.map((b) => b.count)), dates = some.map((r) => r.d);
      const solved = scale.lost ? some.filter((r) => r.v !== undefined).length : 0;
      return [el('h3', { textContent: title }), tiles([
        ['Played', n(some.length)],
        ...(daily ? [['Days in a row', n(streak(dates))], ['Longest run', n(longest(dates))]] as [string, string][] : [['Time', long(some.reduce((a, r) => a + r.ms, 0))]] as [string, string][]),
        ...(scale.lost ? [['Solved', `${Math.round((100 * solved) / some.length)}%`]] as [string, string][] : []),
        ...(c.average === undefined ? [] : [[scale.unit, scale.average(c.average)]] as [string, string][]),
      ]), el('ol', { className: 'bars' }, ...c.bars.map((b) => {
        const bar = el('i', {}, el('b', { textContent: n(b.count) }));
        bar.style.setProperty('--w', String(b.count / most));
        return el('li', { className: b.last ? 'last' : '', title: b.last ? 'Your latest round' : '' }, el('span', { textContent: b.label }), bar);
      }))];
    };
    const daily = rounds.filter((r) => !r.p), practice = rounds.filter((r) => r.p);
    const play = el('button', { type: 'button', className: 'solid', textContent: 'Play it', onclick: () => { box.close(); go(id); } });
    body.replaceChildren(...(everyDay(id)
      ? [...(daily.length ? part('Rounds of the day', daily, true) : []), ...(practice.length ? part('Practice', practice, false) : [])]
      : rounds.length ? part('Every round', rounds, false) : []));
    if (!rounds.length) body.append(el('p', { className: 'none', textContent: 'No rounds to count yet. Finish one and it shows up here.' }));
    body.append(play);
  }
  choice.onchange = draw;
  draw();
  const close = el('button', { type: 'button', className: 'close', title: 'Close', innerHTML: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', onclick: () => box.close() });
  close.setAttribute('aria-label', 'Close my stats');
  box.replaceChildren(el('div', { className: 'papers' }, all, game), close);
}
