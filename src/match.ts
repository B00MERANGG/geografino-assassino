import { soundsLike } from './alike';
import { normalize } from './normalize';
import { isPlace } from './places';

export interface Answer { id: string; keys: string[] }

export type Match =
  | { type: 'none' }
  /** The text is a full answer. `wait` means it could still grow into another unfound country. */
  | { type: 'hit'; id: string; wait: boolean };

/** True if a and b differ by at most one insertion, deletion, substitution or swap of neighbours. */
export function withinOneTypo(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length > b.length) [a, b] = [b, a];
  if (b.length - a.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** How many letters are missing, extra, wrong or swapped with their neighbour; 3 when that is more than `most`. */
export function typos(a: string, b: string, most: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > most) return 3;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > most && Math.min(...last) > most) return 3; // it only gets worse
    before = last; last = row;
  }
  return last[b.length] <= most ? last[b.length] : 3;
}

const TYPO_MIN_LENGTH = 4;

export class Matcher {
  private owner = new Map<string, string>();
  private entries: [string, string][];

  constructor(answers: Answer[]) {
    for (const a of answers) for (const k of a.keys) this.owner.set(k, a.id);
    this.entries = [...this.owner];
  }

  /** `open(id)` says whether a country can still be found. */
  match(text: string, open: (id: string) => boolean): Match {
    const key = normalize(text);
    const id = this.owner.get(key);
    if (!id) return { type: 'none' };
    const wait = this.entries.some(([k, other]) =>
      other !== id && k.length > key.length && k.startsWith(key) && open(other));
    return { type: 'hit', id, wait };
  }

  /** The only country within one typo of the text, or else the only one that sounds like it. Never when the text is the right name of another place. */
  fuzzy(text: string): string | undefined {
    const key = normalize(text);
    if (key.length < TYPO_MIN_LENGTH || (isPlace(key) && !this.owner.has(key))) return undefined;
    const ids = new Set<string>();
    for (const [k, id] of this.entries) {
      if (k.length >= TYPO_MIN_LENGTH && withinOneTypo(key, k)) ids.add(id);
    }
    if (ids.size) return ids.size === 1 ? [...ids][0] : undefined;
    return soundsLike(key, this.entries);
  }

  /** How `text` relates to the known answers: a full one, the start of one, or neither. */
  progress(text: string): 'full' | 'prefix' | 'no' {
    const key = normalize(text);
    if (this.owner.has(key)) return 'full';
    return this.entries.some(([k]) => k.startsWith(key)) ? 'prefix' : 'no';
  }
}
