// One stopwatch for whichever small game is open, and the book in which every finished round is written.
import { today } from './rounds';
import { store } from './storage';

/** The day whose round is being played, or nothing for practice. */
let dayPlayed: string | undefined;
let since = 0, banked = 0, running = false, written = false;
export const watch = {
  /** `from`: time that was already played. `done`: the round was finished and written down before, and is only shown again. */
  start(from = 0, done = false) { banked = from; since = done ? 0 : Date.now(); running = !done; written = done; },
  ofTheDay(day?: string) { dayPlayed = day; },
  /** The clock stands still while the menu is open. */
  hold(on: boolean) {
    if (on && since) { banked += Date.now() - since; since = 0; } else if (!on && running && !since) since = Date.now();
  },
  stop() { this.hold(true); running = false; },
  /** Take back time that nobody played: the computer was asleep. */
  skip(ms: number) { if (since) since = Math.min(Date.now(), since + ms); },
  ms: () => banked + (since ? Date.now() - since : 0),
};

/** What the last finished round has to say for itself, beside "New game". */
export let verdict = '';

export interface Round { /** Fewer is better. */ lower?: boolean; /** Measured by the game itself. */ ms?: number; /** Written down once on this day, however often it is shown. */ day?: string; /** The record before this round, when the round has raised it already. */ old?: number }
/** A round is over: write it down and return the best score so far. Without a score it was given up. */
export function finishRound(key: string, value?: number, { lower = false, ms, day, ...more }: Round = {}): number | undefined {
  watch.stop();
  if (written) { verdict = ''; return store.record(key); }
  const took = ms ?? watch.ms(), old = 'old' in more ? more.old : store.record(key), before = store.log(key);
  const kind = key.split(/[|-]/)[0], of = day ?? dayPlayed;
  const same = value !== undefined && old === value, first = old === undefined;
  store.play(kind); // it may have been started on another day
  if (!of || !store.rounds(kind).some((r) => !r.p && r.d === of)) {
    store.write(key, { value, ms: took, lower });
    store.keepRound(kind, { d: of ?? today(), v: value, ms: took, ...(of ? {} : { p: 1 as const }) });
  }
  const best = value === undefined ? store.record(key) : store.bump(key, value, lower);
  const fastest = same && (before?.bestMs === undefined || took < before.bestMs);
  verdict = value === undefined ? '' : first ? 'First one done' : !same && best === value ? 'New best' : fastest ? 'Your fastest yet' : same ? 'As good as your best' : `Best: ${old!.toLocaleString('en')}`;
  return best;
}
