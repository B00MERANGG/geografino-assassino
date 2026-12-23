// One stopwatch for whichever small game is open, and the book in which every finished round is written.
import { store } from './storage';

let since = 0, banked = 0, running = false, written = false;
export const watch = {
  /** `from`: time that was already played. `done`: the round was finished and written down before, and is only shown again. */
  start(from = 0, done = false) { banked = from; since = done ? 0 : Date.now(); running = !done; written = done; },
  /** The clock stands still while the menu is open. */
  hold(on: boolean) {
    if (on && since) { banked += Date.now() - since; since = 0; } else if (!on && running && !since) since = Date.now();
  },
  stop() { this.hold(true); running = false; },
  ms: () => banked + (since ? Date.now() - since : 0),
};

/** What the last finished round has to say for itself, beside "New game". */
export let verdict = '';

export interface Round { /** Fewer is better. */ lower?: boolean; /** Measured by the game itself. */ ms?: number; /** Written down once on this day, however often it is shown. */ day?: string }
/** A round is over: write it down and return the best score so far. Without a score it was given up. */
export function finishRound(key: string, value?: number, { lower = false, ms, day }: Round = {}): number | undefined {
  watch.stop();
  if (written) { verdict = ''; return store.record(key); }
  const took = ms ?? watch.ms(), old = store.record(key), before = store.log(key);
  const same = value !== undefined && old === value, first = old === undefined;
  if (!day || before?.day !== day) store.write(key, { value, ms: took, lower });
  const best = value === undefined ? old : store.bump(key, value, lower);
  const fastest = same && (before?.bestMs === undefined || took < before.bestMs);
  verdict = value === undefined ? '' : first ? 'First one done' : !same && best === value ? 'New best' : fastest ? 'Your fastest yet' : same ? 'As good as your best' : `Best: ${old!.toLocaleString('en')}`;
  return best;
}
