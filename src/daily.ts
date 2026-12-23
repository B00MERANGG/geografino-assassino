// Rounds of the day: the same for everyone, once a day. Practice rounds are drawn at random, as many as you like.
import { el } from './dom';
import { seeded, shuffle, type Random } from './random';
import type { RoundKind } from './rounds';

/** Games with a round of the day. The expedition has nothing else, and the big map games are the same for everyone anyway. */
export const DAILY: ReadonlySet<string> = new Set<RoundKind>(['heat', 'route', 'capitals', 'flags', 'outline', 'size', 'clock', 'ghosts', 'blend']);

export interface Draw {
  random: Random;
  /** So many from a list. */
  deal<T>(list: readonly T[], count: number): T[];
}
export const practice: Draw = { random: Math.random, deal: (list, count) => shuffle(list).slice(0, count) };

/** Lists go round in a fixed order, so nothing comes back until all the rest has been asked. */
export function drawOf(kind: RoundKind, day: string): Draw {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5);
  return {
    random: seeded(`${kind} ${day}`),
    deal(list, count) {
      const all = shuffle(list, seeded(`${kind} in order`));
      return Array.from({ length: Math.min(count, all.length) }, (_, i) => all[(n * count + i) % all.length]);
    },
  };
}

/** A button that copies a result to paste in a chat, with a link to the game when it is online. */
export function copyButton(text: string, className = 'text') {
  const b = el('button', { type: 'button', className, textContent: 'Copy result' });
  const local = /(^|\.)localhost$|^[\d.]+$/.test(location.hostname);
  b.onclick = () => {
    if (!navigator.clipboard) { b.textContent = 'Needs an https page'; return; }
    navigator.clipboard.writeText(local ? text : `${text}\n${location.origin}${location.pathname}`)
      .then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Copying was blocked'; });
  };
  return b;
}
