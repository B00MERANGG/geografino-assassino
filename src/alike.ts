// Names compared by their sound, for everything that has no single spelling in Latin letters: "Nwakshot" is Nouakchott.

/** What a name sounds like, one sign per sound. X = sh or ch, J = j or dj; vowels are a, i (also e, y) and u (also o, w). */
export function sounds(key: string): string {
  return key
    .replace(/[^a-z0-9]/g, '')
    .replace(/dsch/g, 'J').replace(/sch|tch|tsh|ch|sh/g, 'X')
    .replace(/dj|dzh|zh|dg(?=[ei])|j/g, 'J')
    .replace(/gu(?=[eiy])/g, 'G').replace(/g(?=[eiy])/g, 'J').replace(/G/g, 'g')
    .replace(/ph/g, 'f').replace(/([tdgkrbw])h/g, '$1')
    .replace(/qu(?=[aeiouy])/g, 'k').replace(/q|ck/g, 'k').replace(/x/g, 'ks')
    .replace(/ts|tz/g, 's').replace(/c(?=[eiy])|z/g, 's').replace(/c/g, 'k')
    .replace(/h/g, '')
    .replace(/ou|oo|ow/g, 'u').replace(/[ow]/g, 'u').replace(/[ey]/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

const VOWELS = 'aiu';
const isVowel = (c: string) => VOWELS.includes(c);
/** Consonants that change into each other from one language to the next. */
const CLOSE: Record<string, number> = {};
for (const [pair, cost] of Object.entries({
  Jg: 0.35, sX: 0.45, kX: 0.6, gk: 0.45, JX: 0.5, Js: 0.7, dt: 0.45, bp: 0.45, bv: 0.45, fv: 0.45, ds: 0.7, mn: 0.7, lr: 0.8, vu: 0.35, Ji: 0.35, gu: 0.6,
})) CLOSE[pair] = CLOSE[pair[1] + pair[0]] = cost;
const swap = (a: string, b: string) => (a === b ? 0 : CLOSE[a + b] ?? (isVowel(a) && isVowel(b) ? 0.25 : 1));
const loose = (c: string) => (isVowel(c) ? 0.25 : 1);

/** How far apart two names sound; gives up and returns `most` + 1 once it is more than that. */
export function apart(a: string, b: string, most: number): number {
  let last = [0];
  for (let j = 1; j <= b.length; j++) last[j] = last[j - 1] + loose(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    const row = [last[0] + loose(a[i - 1])];
    let least = row[0];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + loose(a[i - 1]), row[j - 1] + loose(b[j - 1]), last[j - 1] + swap(a[i - 1], b[j - 1]));
      if (row[j] < least) least = row[j];
    }
    if (least > most) return most + 1;
    last = row;
  }
  return last[b.length] > most ? most + 1 : last[b.length];
}

const bones = (s: string) => { let n = 0; for (const c of s) if (!isVowel(c)) n++; return n; };
/** How much a name of so many consonants may be off. */
const leeway = (n: number) => (n < 2 ? 0.25 : n < 3 ? 0.5 : n < 4 ? 0.75 : n < 6 ? 1 : n < 9 ? 1.4 : 1.9);
/** The runner-up has to be this much farther off, or it is anybody's guess. */
const CLEAR = 0.25;

const heard = new Map<string, { s: string; n: number }>();
function hear(key: string) {
  let h = heard.get(key);
  if (!h) { const s = sounds(key); heard.set(key, h = { s, n: bones(s) }); }
  return h;
}

/** The one name that sounds like `key` (already normalized), if there is exactly one. */
export function soundsLike(key: string, names: Iterable<readonly [string, string]>): string | undefined {
  if (key.length < 4 || /[^a-z0-9]/.test(key)) return undefined;
  const s = sounds(key), n = bones(s);
  let best = 9, second = 9, found: string | undefined;
  for (const [name, id] of names) {
    if (name.length < 4 || /[^a-z0-9]/.test(name)) continue;
    const h = hear(name);
    if (Math.abs(h.n - n) > 2) continue;
    const most = leeway(Math.min(n, h.n)) + CLEAR;
    const d = apart(s, h.s, most);
    if (d > most) continue;
    const over = d - (most - CLEAR) > 1e-9 ? d + 5 : d; // too far to be meant, but close enough to cast doubt
    if (id === found) { if (over < best) best = over; } else if (over < best) { second = best; best = over; found = id; } else if (over < second) second = over;
  }
  const real = (x: number) => (x >= 5 && x < 9 ? x - 5 : x);
  return found && best < 5 && real(second) - best >= CLEAR - 1e-9 ? found : undefined;
}
