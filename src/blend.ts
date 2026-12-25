// Flag blender: made-up flags, each with the pattern of one country, the colours of another and the emblem of a third.
import { oldBlends } from './blend-old';
import { drawOf } from './daily';
import { desk } from './desk';
import { el } from './dom';
import { TRIES } from './game';
import { lands } from './lands';
import { canMeet } from './online';
import { EMBLEMS, LEAF, PALETTES, PATTERNS } from './patterns';
import { seeded, shuffle, type Random } from './random';
import { today } from './rounds';
import { DOUBLE, allFlags, button, flagUrl, placeById, plural, readFlag, type Side, type SideHost } from './side';
import { store } from './storage';
import { finishRound, watch } from './watch';
import { byId } from './world';

export { EMBLEMS, PALETTES, PATTERNS };
export type Level = 'normal' | 'hard';
/** What a flag is made of. Now and then there are two emblems and no pattern, or a small pattern sewn on a big one. */
type Kind = 'one' | 'emblems' | 'patch';
interface Plan { colours: number[]; kind?: Kind }
export const LEVELS: Record<Level, { name: string; text: string; ms: number; plan: Plan[] }> = {
  normal: { name: 'Normal', text: 'Every country, and now and then a well-known territory. 60 seconds a flag.', ms: 60000,
    plan: [{ colours: [2] }, { colours: [2] }, { colours: [3] }, { colours: [2, 3], kind: 'emblems' }, { colours: [3, 4] }, { colours: [3], kind: 'patch' }, { colours: [4] }, { colours: [4, 5] }] },
  hard: { name: 'Hard', text: 'Territories and islands in nearly every flag. 45 seconds a flag.', ms: 45000,
    plan: [{ colours: [2] }, { colours: [3] }, { colours: [2, 3], kind: 'emblems' }, { colours: [2] }, { colours: [3] }, { colours: [3, 4], kind: 'patch' }, { colours: [3, 4] }, { colours: [4, 5] }] },
};

export const PARTS = ['pattern', 'colours', 'emblem'] as const;
export type Part = (typeof PARTS)[number];
/** For each part every right answer, the one to show first. */
export type Mash = Record<Part, string[]> & { svg: string; kind?: Kind };
export const BLENDED = LEVELS.normal.plan.length * PARTS.length;
const LABEL: Record<Part, string> = { pattern: 'Pattern', colours: 'Colours', emblem: 'Emblem' };
const OTHER: Partial<Record<Kind, Partial<Record<Part, string>>>> = { emblems: { pattern: '1st emblem', emblem: '2nd emblem' }, patch: { pattern: 'Big pattern', emblem: 'Patch' } };
export const labelOf = (m: Mash, p: Part) => OTHER[m.kind!]?.[p] ?? LABEL[p];

// ---- Which parts go together --------------------------------------------------------

const all = (lists: (string[] | undefined)[]) => [...new Set(lists.flatMap((x) => x ?? []))];
/** Every pattern with everybody who has it or one like it. */
const LOOKS = PATTERNS.map((p) => {
  const kin = p.kin ? PATTERNS.filter((x) => x.kin === p.kin) : [p];
  return { p, key: `p:${p.kin ?? p.ids[0]}`, right: all(kin.flatMap((x) => [x.ids, x.also])) };
});
type Look = (typeof LOOKS)[number];
const DYES = PALETTES.map((q) => ({ q, key: `c:${q.set}`, right: all([q.leads.map((x) => x.id), q.also]) }));
type Dye = (typeof DYES)[number];
/** Look-alikes, such as the moons with a star, share a key. */
const MARKS = EMBLEMS.map((e) => { const right = all([[e.id], e.as, e.also]); return { id: e.id, as: e.as ?? [e.id], key: `e:${[...right].sort()[0]}`, right }; });
type Mark = (typeof MARKS)[number];
/** Nobody may answer for two parts: that would be a real flag, or very close to one. */
const apart = (a: string[], b: string[]) => { for (const id of a) if (b.includes(id)) return false; return true; };

/** Black, white and red only on layouts that recall nothing from the 1930s; no other set makes a flag of a violent movement by accident. */
const CALM = new Set(['SLB', 'MHL', 'PAN', 'post', 'KIR', 'NPL', 'COG', 'wedge', 'wedge-on-bars', 'CUB', 'arrow', 'ERI', 'CHL', 'canton-on-stripes', 'BES', 'BLR']);
/** And black with white alone only where it makes no cross, disc or wheel. */
const STARK = ['plain', 'disc', 'nordic', 'cross', 'CHE', 'GB-SCT', 'BTN', 'MKD'];
function fair({ p, right, key }: Look, d: Dye): boolean {
  const kin = key.slice(2), set = d.q.set;
  if (set === 'RWK' && !CALM.has(kin)) return false;
  if (set === 'KW' && STARK.includes(kin)) return false;
  if (set === 'RK' && ['falling', 'BTN'].includes(kin)) return false;
  if (['RW', 'MW', 'RK'].includes(set) && kin === 'MKD') return false; // nor a rising sun
  return p.colours === set.length && apart(right, d.right);
}
/** Stars with six points are never blue and white. */
const SIX = new Set(['BES', 'BDI']);
function proper(e: Mark, set: string, kin = ''): boolean {
  const red = /[RM]/.test(set);
  if (['KHM', 'AGO'].includes(e.id) && set === 'RY') return false;
  if (['ALB', 'MNE', 'SRB', 'MDA', 'EGY', 'IMN', 'IT-82', 'GE-AB'].includes(e.id) && red && /K/.test(set) && /W/.test(set)) return false;
  if (SIX.has(e.id) && /[BS]/.test(set) && /W/.test(set)) return false;
  if (e.right.includes('TUR') && ['CHE', 'cross'].includes(kin)) return false; // a moon on a big cross
  return !(e.id === 'MOZ' && kin === 'plain');
}
/** Which pattern can take which colours. */
let pairs: boolean[][] | undefined;
const matches = () => pairs ??= LOOKS.map((l) => DYES.map((d) => fair(l, d)));

const rgb = (hex: string) => { const h = hex.length === 4 ? [...hex.slice(1)].map((x) => x + x) : hex.slice(1).match(/../g)!; return h.map((x) => parseInt(x, 16)); };
const lights = new Map<string, number>();
const light = (hex: string) => {
  const known = lights.get(hex);
  if (known !== undefined) return known;
  const [r, g, b] = rgb(hex).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  lights.set(hex, l);
  return l;
};
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const isRed = (hex: string) => { const [r, g, b] = rgb(hex); return r > 100 && g < r * 0.4 && b < r * 0.5; };
/** The flag's own colour that shows best on the emblem's place, so that the emblem never gives a colour away. */
function inkFor(colours: string[], on: number[]): { ink: string; clear: number } {
  const score = (c: string) => Math.min(...on.map((i) => contrast(c, colours[i])));
  const ink = [...colours].sort((a, b) => score(b) - score(a))[0];
  return { ink, clear: score(ink) };
}
/** The colours take different places every time, as long as the emblem can be seen. */
function sew(colours: string[], on: number[], round: number[] | undefined, random: Random): { cloth: string[]; ink: string } | undefined {
  let best: { cloth: string[]; ink: string; clear: number } | undefined;
  for (let i = 0; i < 16; i++) {
    const cloth = shuffle(colours, random), { ink, clear } = inkFor(cloth, on);
    if (round && light(cloth[on[0]]) > 0.85 && round.some((x) => isRed(cloth[x]))) continue; // no dark sign on a white disc in a red field
    if (clear >= 2 && clear > (best?.clear ?? 0)) best = { cloth, ink, clear };
    if (clear >= 3) break;
  }
  return best;
}

/** The colours of a patch are only some of a set, so the rules for black with white, and with red, are checked again. */
function decent(c: string[], kin: string): boolean {
  if (!c.some((x) => light(x) < 0.01) || !c.some((x) => light(x) > 0.95)) return true;
  return c.length === 2 ? !STARK.includes(kin) : !c.some(isRed) || CALM.has(kin);
}

let masks = 0;
function emblem(id: string, x: number, y: number, r: number, ink: string): string {
  const at = `x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"`, m = `emblem${++masks}`;
  if (id === 'CAN') return `<path transform="translate(${x} ${y}) scale(${(r / 215).toFixed(3)}) translate(-500 -262)" d="${LEAF}" fill="${ink}"/>`;
  return `<mask id="${m}" maskUnits="userSpaceOnUse" ${at}><image href="${import.meta.env.BASE_URL}emblems/${id}.svg" ${at}/></mask><rect ${at} fill="${ink}" mask="url(#${m})"/>`;
}
/** Every mask on a page needs a name of its own, also after the flag was kept somewhere. */
const renamed = (m: Mash): Mash => { const id = `emblem${++masks}`; let n = 0; return { ...m, svg: m.svg.replace(/id="emblem\d+"/g, () => `id="${id}-${++n}"`).replace(/url\(#emblem\d+\)/g, (() => { let k = 0; return () => `url(#${id}-${++k})`; })()) }; };

// ---- Whose turn it is ---------------------------------------------------------------

const place = (id: string) => !byId.has(id);
/** Parts of a country, such as the states of the US: only in hard, and seldom. */
const states = new Set(lands.filter((l) => !l.usual).map((l) => l.id));
/** Territories that many people have heard of. In normal the others are rare. */
const KNOWN = new Set(['PRI', 'GRL', 'HKG', 'BMU', 'ABW', 'FRO', 'GB-ENG', 'GB-SCT', 'GB-WLS', 'CUW', 'GIB', 'PYF', 'MAC', 'CYM', 'GUM', 'IMN', 'JEY', 'NCL', 'FLK', 'CXR',
  'ES-CN', 'PT-30', 'PT-20', 'IT-82', 'FR-20R', 'TZ-ZAN', 'EC-W']);
/** Where everybody can be the one who is shown. */
const ROLES = new Map<string, { look: number[]; dye: number[]; mark: number[] }>();
const role = (id: string) => { let r = ROLES.get(id); if (!r) ROLES.set(id, r = { look: [], dye: [], mark: [] }); return r; };
LOOKS.forEach((l, i) => l.p.ids.forEach((id) => role(id).look.push(i)));
DYES.forEach((d, i) => d.q.leads.forEach((x) => role(x.id).dye.push(i)));
MARKS.forEach((m, i) => m.as.forEach((id) => role(id).mark.push(i)));

/** Every round of eight draws on this memory: one line for each flag shown, newest last. */
export const MEMORY = 240;
/** What was shown lately comes up again as late as possible: the same pattern, colours and emblem, but also the same country. */
export function blends(level: Level = 'normal', random: Random = Math.random, recent: string[] = []): Mash[] {
  const hard = level === 'hard', { plan } = LEVELS[level], fits = matches();
  // About one or two flags with a territory in normal, nearly every flag in hard.
  const far = new Set(shuffle(plan.map((_, i) => i), random).slice(0, hard ? 6 : random() < 0.5 ? 1 : 2));
  /** Every pattern, set, emblem and country, and which flag had it last. */
  const last = new Map<string, number>();
  recent.forEach((flag, i) => { for (const t of flag.split(' ')) last.set(t, i); });
  return plan.map(({ colours, kind = 'one' }, at) => {
    /** 0 when it was not seen for so many flags. In the same round it only comes back when there is nothing else. */
    const late = (key: string, span: number) => { const i = last.get(key), n = recent.length - i!; return i === undefined || n > span ? 0 : (n <= at ? 20 : n <= 16 ? 4 : 0) + 1 - n / (span + 1); };
    const cost = new Map<string, number>();
    const turn = (id: string) => {
      let c = cost.get(id);
      if (c === undefined) {
        const odd = states.has(id) ? (hard ? 0.9 : 99) : !hard && place(id) && !KNOWN.has(id) ? 0.7 : 0;
        cost.set(id, c = 2 * late(`@${id}`, MEMORY) + 0.5 * random() + odd);
      }
      return c;
    };
    const first = (ids: string[], places: boolean) => { let best: string | undefined; for (const id of ids) if ((places || !place(id)) && (!best || turn(id) < turn(best))) best = id; return best; };
    for (const id of ROLES.keys()) turn(id); // always asked in the same order, so that chance falls the same way for everybody
    const looks = LOOKS.map((l) => { const id = first(l.p.ids, hard); return { id, cost: id ? turn(id) + 3 * late(l.key, 72) : 0 }; });
    const dyes = DYES.map((d) => { const id = first(d.q.leads.map((x) => x.id), hard); return { id, cost: id ? turn(id) + 3 * late(d.key, 48) : 0 }; });
    const marks = MARKS.map((e) => { const id = first(e.as, hard); return { e, id, cost: id ? turn(id) + 3 * late(e.key, 120) : 0 }; }).sort((a, b) => a.cost - b.cost);

    interface Choice { cost: number; look?: number; dye: number; mark?: Mark; a?: string; b: string; c?: string }
    const sizes = (d: number) => colours.includes(DYES[d].q.set.length), quiet = (d: number) => !['RWK', 'KW'].includes(DYES[d].q.set);
    /** Those that can be used here, the best first. */
    const line = (list: { id?: string; cost: number }[], ok: (i: number) => boolean) => list.map((_, i) => i).filter((i) => list[i].id && ok(i)).sort((a, b) => list[a].cost - list[b].cost);
    const bestLooks = line(looks, (i) => colours.includes(LOOKS[i].p.colours)), bestDyes = line(dyes, (i) => sizes(i) && (kind !== 'emblems' || quiet(i)));
    const some = (list: number[], ok: (i: number) => boolean, most = 3) => { const out: number[] = []; for (const i of list) if (ok(i) && out.push(i) === most) break; return out; };
    const led = (id: string, right: string[]) => { const rest = shuffle(right.filter((x) => x !== id), random); return [id, ...rest.filter((x) => !place(x)), ...rest.filter(place)]; };
    const keep = (keys: string[], ids: string[]) => { const flag = [...keys, ...ids.map((id) => `@${id}`)]; for (const t of flag) last.set(t, recent.length); recent.push(flag.join(' ')); };
    // The one whose turn it is takes a part, and the others are chosen around it.
    const stars = [...ROLES.keys()].filter((id) => place(id) === far.has(at) && (kind === 'one' || role(id).dye.length || role(id)[kind === 'patch' ? 'look' : 'mark'].length)).sort((a, b) => turn(a) - turn(b));
    const choices: Choice[] = [];
    while (stars.length) {
      for (const star of stars.splice(0, 16)) {
        const { look, dye, mark } = role(star), own = turn(star);
        const extra = (key: string, span: number) => 3 * late(key, span) - 0.3; // a star is worth a little more than chance
        for (const m of mark) if (kind !== 'patch') {
          const { right } = MARKS[m], cost = own + extra(MARKS[m].key, 120), more = { mark: MARKS[m], c: star };
          if (kind === 'emblems') { for (const i of some(bestDyes, (i) => apart(DYES[i].right, right))) choices.push({ cost: cost + dyes[i].cost, dye: i, b: dyes[i].id!, ...more }); continue; }
          for (const i of some(bestLooks, (i) => apart(LOOKS[i].right, right))) for (const j of some(bestDyes, (j) => fits[i][j] && apart(DYES[j].right, right), 1))
            choices.push({ cost: cost + (looks[i].cost + dyes[j].cost) / 2, look: i, a: looks[i].id, dye: j, b: dyes[j].id!, ...more });
        }
        for (const d of dye) if (sizes(d) && (kind !== 'emblems' || quiet(d))) {
          const cost = own + extra(DYES[d].key, 48);
          if (kind === 'emblems') choices.push({ cost, dye: d, b: star });
          else for (const i of some(bestLooks, (i) => fits[i][d])) choices.push({ cost: cost + looks[i].cost, look: i, a: looks[i].id, dye: d, b: star });
        }
        if (kind !== 'emblems') for (const l of look) if (colours.includes(LOOKS[l].p.colours))
          for (const i of some(bestDyes, (i) => fits[l][i])) choices.push({ cost: own + extra(LOOKS[l].key, 72) + dyes[i].cost, look: l, a: star, dye: i, b: dyes[i].id! });
      }
      while (choices.length) {
        let best = 0;
        for (let i = 1; i < choices.length; i++) if (choices[i].cost < choices[best].cost) best = i;
        if (choices[best].cost > 3.5 && stars.length) break; // seen a moment ago: look further
        const { look, dye, mark, a, b, c } = choices.splice(best, 1)[0];
        const d = DYES[dye], { set } = d.q, shades = d.q.leads.find((x) => x.id === b)!.colours, taken = [...d.right];
        const free = (kin: string, ...not: string[][]) => marks.find(({ e, id }) => id && proper(e, set, kin) && not.every((x) => apart(x, e.right)));
        if (kind === 'emblems') {
          const one = mark ? { e: mark, id: c } : free('', taken), two = one && free('', taken, one.e.right);
          if (!one || !two || !proper(one.e, set)) continue;
          const cloth = Array.from({ length: 12 }, () => shuffle(shades, random)).find((c) => c.slice(1).every((x) => contrast(x, c[0]) >= 2));
          if (!cloth) continue;
          const [l, r] = random() < 0.5 ? [one, two] : [two, one];
          keep([d.key, one.e.key, two.e.key], [b, one.id!, two.id!]);
          return { kind, svg: `<rect width="900" height="600" fill="${cloth[0]}"/>${emblem(l.e.id, 235, 300, 180, cloth[1])}${emblem(r.e.id, 665, 300, 180, cloth.at(-1)!)}`, pattern: led(l.id!, l.e.right), colours: led(b, d.right), emblem: led(r.id!, r.e.right) };
        }
        const l = LOOKS[look!], { p } = l, [x, y, r, ...on] = p.spot, cloth = sew(shades, on, p.round, random);
        if (!cloth) continue;
        if (kind === 'patch') {
          if (p.notBig || p.round || r < 105) continue;
          const small = line(looks, (i) => !LOOKS[i].p.notSmall && LOOKS[i].p.colours <= shades.length && LOOKS[i].key !== l.key).filter((i) => apart(LOOKS[i].right, l.right) && apart(LOOKS[i].right, d.right)).map((i) => ({ s: LOOKS[i], id: looks[i].id }))[0];
          if (!small) continue;
          const w = Math.round(r * 2.25), h = Math.round(w * 2 / 3), left = Math.round(x - w / 2), top = Math.round(y - h / 2);
          // The small one starts with the colour that stands out most from the cloth under it.
          const plain = (c: string) => Number(contrast(c, cloth.cloth[on[0]]) >= 1.6), kin = small.s.key.slice(2);
        const rest = Array.from({ length: 8 }, () => shuffle(shades, random).sort((q, v) => plain(v) - plain(q)).slice(0, small.s.p.colours)).find((c) => decent(c, kin));
        if (!rest) continue;
          keep([l.key, d.key, small.s.key], [a!, b, small.id!]);
          return { kind, svg: `${p.draw(...cloth.cloth)}<rect x="${left - 9}" y="${top - 9}" width="${w + 18}" height="${h + 18}" fill="#e8d6ae" stroke="#24180f" stroke-width="3"/><svg x="${left}" y="${top}" width="${w}" height="${h}" viewBox="0 0 900 600">${small.s.p.draw(...rest)}</svg><rect x="${left - 4.5}" y="${top - 4.5}" width="${w + 9}" height="${h + 9}" fill="none" stroke="#b9493a" stroke-width="4" stroke-dasharray="14 9"/>`,
            pattern: led(a!, l.right), colours: led(b, d.right), emblem: led(small.id!, small.s.right) };
        }
        const got = mark ? { e: mark, id: c } : free(l.key.slice(2), taken, l.right), e = got?.e;
        if (!e || !proper(e, set, l.key.slice(2))) continue;
        keep([l.key, d.key, e.key], [a!, b, got!.id!]);
        return { svg: p.draw(...cloth.cloth) + emblem(e.id, x, y, r, cloth.ink), pattern: led(a!, l.right), colours: led(b, d.right), emblem: led(got!.id!, e.right) };
      }
    }
    throw new Error('No mash-up left');
  });
}

const DAY = 864e5, dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
/** The round of the day knows what the days before it had: counted from the first of every four weeks, so that everybody gets the same. */
export function ofDay(level: Level, day: string, also: string[] = []): Mash[] {
  const t = Date.parse(`${day}T00:00:00Z`), seen: string[] = [];
  let round: Mash[] = [];
  for (let i = t - (Math.floor(t / DAY) % 28) * DAY; i <= t; i += DAY) round = blends(level, drawOf('blend', dayOf(i)).random, seen);
  also.push(...seen.slice(-round.length));
  return round;
}

export function mix(m: Mash): HTMLElement {
  const box = el('div', { className: 'blend' });
  box.innerHTML = `<svg viewBox="0 0 900 600" preserveAspectRatio="none" role="img" aria-label="A made-up flag">${m.svg}</svg>`;
  return box;
}

/** What this player saw lately, so that the next round is about other flags, also after a night's sleep. */
const SEEN = 'world-countries.blended';
const lately = (): string[] => { try { const x = JSON.parse(localStorage.getItem(SEEN) ?? '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
const saw = (list: string[]) => { try { localStorage.setItem(SEEN, JSON.stringify(list.slice(-MEMORY))); } catch { /* storage full or blocked */ } };
export const nameOf = (id: string) => placeById.get(id)!.name;
/** A flag of cloth, with its seam. */
export const sewn = (flag: HTMLElement) => el('div', { className: 'cloth' }, flag);
export const blendRecord = (level: Level) => `blend-${level}`;

export function blender(host: SideHost): Side {
  const { plate } = host;
  let level: Level | undefined;
  let rounds: Mash[] = [];
  let at = 0, wrong = 0, total = 0, settled = false, late = false, over = false, left = 0, last = 0;
  let named: Partial<Record<Part, string>> = {};
  let tried: string[] = [];
  let got: Partial<Record<Part, string>>[] = []; // what was found in every flag so far
  let picture: HTMLElement;
  const table = desk(plate);
  const day = today();
  interface Kept { level?: Level; got: typeof got; named: typeof named; tried: string[]; wrong: number; left: number; settled: boolean; over: boolean; /** The flags themselves, so that a round can go on after an update of the game. */ flags?: Mash[]; /** Before Christmas 2026 only which ones they were. */ made?: string; seed?: string; before?: string[] }
  const saved = host.saved as Kept | undefined;
  const deal = (l: Level) => {
    const seen = lately(), flags = host.draw.practice ? blends(l, host.draw.random, seen) : ofDay(l, day, seen);
    saw(seen);
    return flags;
  };
  function restore(k: Kept): Mash[] {
    if (k.flags) return k.flags.map(renamed);
    const old = oldBlends(k.level!, host.draw.practice ? seeded(k.seed ?? '') : host.draw.random, k.before);
    if (k.made !== old.map((m) => PARTS.map((p) => m[p][0]).join('-')).join()) throw new Error('These are not the flags of the saved round');
    return old;
  }

  function choose() {
    table.open([el('p', { className: 'step', textContent: 'The sewing table' }), sewn(mix(blends()[0]))], [
      el('h2', { textContent: 'Three flags in one' }),
      el('p', { textContent: 'One gave the pattern, one the colours and one the emblem. Name all three before the time runs out. Some flags have two emblems, or a patch with a second pattern.' }),
      el('div', { className: 'levels' }, ...(Object.keys(LEVELS) as Level[]).map((l) => {
        const best = store.record(blendRecord(l)), b = button('', () => start(l), 'level');
        b.append(el('b', { textContent: LEVELS[l].name }), el('span', { textContent: LEVELS[l].text }), el('small', { textContent: best === undefined ? 'Not played yet' : `Best: ${best} / ${BLENDED}` }));
        return b;
      })),
      ...(canMeet && host.draw.practice ? [button('Play with friends', () => host.versus(), 'plain')] : [])], true);
    host.refresh();
  }
  function start(l: Level) {
    level = l;
    watch.start(); // choosing a level is not playing yet
    rounds = deal(l);
    got = [];
    at = 0;
    show();
  }
  let shownAt = 0;
  function show() {
    wrong = 0; named = {}; tried = [];
    host.toast('', 0);
    settled = late = false;
    left = LEVELS[level!].ms;
    shownAt = last = performance.now();
    picture = sewn(mix(rounds[at]));
    draw(true);
  }
  function part(p: Part): HTMLElement {
    const answers = rounds[at][p], hit = named[p];
    const id = hit || (settled ? answers[0] : '');
    const title = el('i', { textContent: labelOf(rounds[at], p) });
    if (!id) return el('li', { className: 'open' }, title, el('b'), el('span', { textContent: '?' }));
    const rest = settled ? answers.filter((a) => a !== id).slice(0, 3).map(nameOf) : [];
    return el('li', { className: hit ? '' : 'wrong' }, title, el('img', { src: flagUrl({ id }), alt: '' }), el('span', { textContent: nameOf(id) }),
      ...(rest.length ? [el('small', { textContent: `Also right: ${rest.join(', ')}` })] : []));
  }
  function draw(turn = false) {
    const n = PARTS.filter((p) => named[p]).length;
    table.open([el('p', { className: 'step', textContent: `${LEVELS[level!].name}, flag ${at + 1} of ${rounds.length}` }), picture], [
      el('h2', { textContent: !settled ? 'Which three flags are in it?' : n === PARTS.length ? 'You got all three' : late ? 'Out of time' : 'It was made of these' }),
      el('ul', { className: 'parts' }, ...PARTS.map(part)),
      ...(settled ? [button(at + 1 < rounds.length ? 'Next flag' : 'See the result', next)]
        : [el('p', { textContent: `In any order. ${plural(TRIES - wrong, 'wrong guess', 'wrong guesses')} left.` }), button('Show answer', () => { if (performance.now() - shownAt > DOUBLE) settle(); }, 'plain')])], turn);
    host.refresh();
  }
  function settle(time = false) {
    if (settled || over) return;
    settled = true;
    got.push(named);
    late = time;
    host.clearInput();
    draw();
  }
  function next() {
    host.clearInput();
    if (at + 1 < rounds.length) { at++; return show(); }
    over = true;
    const best = finishRound(blendRecord(level!), total);
    table.open([
      el('p', { className: 'step', textContent: 'Flags you took apart' }), el('div', { className: 'big' }, String(total), el('small', { textContent: ` / ${BLENDED}` })),
      el('p', { textContent: `${LEVELS[level!].name}. Your best: ${best} / ${BLENDED}` }),
      ...(host.draw.practice ? [button(`${rounds.length} more flags`, () => { over = false; total = 0; start(level!); })] : []),
      ...host.ending(got.map((g) => PARTS.map((p) => (g[p] ? '🟩' : '🟥')).join('')).join(' '), `${total} / ${BLENDED}, ${LEVELS[level!].name.toLowerCase()}`)],
      rounds.map((m, i) => el('div', { className: 'recipe' }, mix(m), el('span', {}, ...PARTS.map((p) => el('em', { className: got[i][p] ? '' : 'wrong', textContent: `${labelOf(m, p)}: ${nameOf(got[i][p] ?? m[p][0])}${got[i][p] ? '' : ', missed'}` }))))), true);
    host.refresh();
  }
  if (saved?.level) {
    level = saved.level;
    rounds = restore(saved);
    got = saved.got;
    for (const g of [...got, ...(saved.settled ? [] : [saved.named])]) total += PARTS.filter((p) => g[p]).length;
    if (got.length) { at = got.length - 1; next(); } else show();
    if (!saved.settled && !over) { ({ named, tried, wrong, left } = saved); draw(); }
  } else choose();
  return {
    kind: 'blend',
    names: allFlags,
    view: () => ({
      score: level ? String(total) : '', of: level ? `of ${BLENDED}` : '', over,
      clock: level && !settled && !over ? left : undefined,
      ask: over || !level ? undefined : settled ? 'Enter for the next one' : 'Name a country or territory', auto: !!level && !over && !settled,
    }),
    enter(text) {
      if (over || !level) return;
      if (settled) return next();
      const c = readFlag(text, host);
      if (!c) return;
      host.clearInput();
      const p = PARTS.find((x) => rounds[at][x].includes(c.id));
      if (p && named[p]) { host.flash(false); host.toast(`You already have the ${labelOf(rounds[at], p).toLowerCase()}`); return; }
      host.flash(!!p, host.colour(c));
      if (!p && tried.includes(c.id)) return host.toast(`You tried ${c.name}`);
      if (!p) tried.push(c.id);
      if (p) { named[p] = c.id; total++; } else { wrong++; host.toast(`Not ${c.name}`); }
      if (wrong >= TRIES || PARTS.every((x) => named[x])) settle(); else draw();
    },
    tick() {
      if (!level || settled || over) return;
      const now = performance.now();
      left -= Math.min(1500, now - last); // a longer gap means the menu was open or the page asleep
      last = now;
      if (left <= 0) { left = 0; settle(true); }
    },
    pause(on) { if (!on) last = performance.now(); },
    wrap() { if (settled && !over && at + 1 >= rounds.length) next(); },
    close() {},
    state: () => ({ level, got, named, tried, wrong, left, settled, over, flags: rounds }),
  };
}
