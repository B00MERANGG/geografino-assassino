// Capitals, Flags and Outlines with friends: ten questions, and the first right answer gets the point.
import './quiz.css';
import { colourOf, type Arena, type Ring } from '../arena';
import { pinned, stamp, ticket } from '../desk';
import { el } from '../dom';
import type { Rules } from '../duel';
import { TRIES } from '../game';
import type { Land } from '../lands';
import { pick, shuffle } from '../random';
import { NO_CAPITAL, isCapital } from '../rounds';
import { PAPERS, alsoWears, askFlag, cutout, dealFlags, flagImage, flagNames, flagUrl, isFlagOf, placeById, plural, readCountry, readFlag, type SideHost } from '../side';
import { byId, countries, type Country } from '../world';

type Kind = 'capitals' | 'flags' | 'outline';
type Place = Country | Land;
const COUNT = 10;

const inRegion = (region: string) => countries.filter((c) => region === 'World' || c.continent === region);
const poolOf = (kind: Kind, region: string) => inRegion(region).filter((c) => (kind !== 'outline' || !c.tiny) && (kind !== 'capitals' || !NO_CAPITAL.has(c.id)));
/** Some countries have several; a stamp has room for one. */
const capitalOf = (c: Place) => ('capital' in c ? c.capital : '');
const shortly = (c: Place) => capitalOf(c).split(' / ')[0];

/** An answer is the id of a place. A wrong capital is the place it does belong to, so that two spellings of it count once. */
export const rulesOf = (kind: Kind): Rules<Place> => ({
  deal(region, random) {
    const some = <T>(list: readonly T[], n: number) => shuffle(list, random).slice(0, n);
    return kind === 'flags' ? dealFlags(region, some, random) : shuffle<Place>(some(poolOf(kind, region), COUNT), random);
  },
  print: (q) => q.id,
  prizes: () => ['point'],
  time: () => (kind === 'outline' ? 25000 : 20000),
  shown: 3500,
  tries: TRIES,
  judge: (q, id) => ((kind === 'flags' ? isFlagOf(q.id, id) : id === q.id) ? 'point' : undefined),
});

/** "Bo was first", with a square in the colour of whoever it was. Also for the other games with one point. */
export function first(ring: Ring): HTMLElement {
  const w = ring.won.point, square = el('i');
  if (w) square.style.setProperty('--who', colourOf(w.by));
  return el('p', { className: 'first' }, square, !w ? 'Nobody got this one.' : w.by === ring.us ? 'You were first.' : `${ring.name(w.by)} was first.`);
}
/** One line of the list at the end. */
export function line(picture: Node, name: string, about: string, by: string, us: boolean): HTMLElement {
  return el('ul', { className: 'met' }, el('li', { className: us ? 'us' : by ? '' : 'no' }, picture, el('b', {}, name, ...(about ? [el('small', { textContent: about })] : [])), el('em', { textContent: us ? 'you' : by || 'nobody' })));
}

/** Typed freely, so it can be no capital at all: that is a slip, not a guess. */
function sayCapital(text: string, ring: Ring<Place>) {
  if (!text.trim()) return;
  const { host, q } = ring, of = isCapital(q as Country, text) ? [q as Country] : countries.filter((c) => isCapital(c, text));
  if (!of.length) { host.flash(false); host.toast(`“${text.trim()}” isn’t a capital`); return; }
  const id = of.map((c) => c.id).join(), before = ring.tried.includes(id), how = ring.answer(id, '', true);
  if (how === 'no') return;
  host.clearInput();
  if (how !== 'wrong' && !before) return;
  host.flash(false);
  host.toast(before ? 'You tried that one' : of.length === 1 ? `${shortly(of[0])} is the capital of ${of[0].name}` : `Not “${text.trim()}”`);
}
const tried = (kind: Kind, id: string) => (kind === 'capitals' ? id.split(',').map((x) => shortly(byId.get(x)!)).join(' / ') : placeById.get(id)!.name);

function quizDuel(kind: Kind): Arena<Place> {
  const thing = { capitals: 'ticket', flags: 'flag', outline: 'shape' }[kind];
  const paper = (host: SideHost, c: Place, n: number) => cutout(host.map, c as Country, PAPERS[n % PAPERS.length]);
  const picture = (host: SideHost, c: Place, n: number) => pinned(kind === 'flags' ? flagImage(c, 'A flag') : paper(host, c, n), kind === 'outline' ? 'bare' : '');
  return {
    rules: rulesOf(kind),
    options: ({ region, set }: Pick<SideHost, 'region' | 'set'>) => [{ id: kind === 'flags' && set || region, name: 'Open a room', text: kind === 'flags' && set || (region === 'World' ? 'The whole world' : region) }],
    optionName: (id) => (id === 'World' ? 'the whole world' : id.replace(/^(Terr|Stat)/, (s) => s.toLowerCase())),
    invite: `Everybody sees the same ${{ capitals: 'country', flags: 'flag', outline: 'outline' }[kind]}. The first to name ${kind === 'capitals' ? 'its capital' : 'it'} gets the point.`,
    brief(list) {
      // The flags are fetched now, so that nobody has to wait for one during the match.
      if (kind === 'flags') for (const c of list) new Image().src = flagUrl(c);
      return `${plural(list.length, thing)}, a point for each. ${TRIES} wrong guesses and you are out of that one.`;
    },
    cover(host) {
      const c = pick(poolOf(kind, host.region), Math.random);
      return kind === 'capitals' ? ticket(c.name, '', '2') : picture(host, c, 0);
    },
    play(ring) {
      const { host, q, at } = ring;
      const object = kind === 'capitals' ? undefined : picture(host, q, at);
      const crossed = el('p', { className: 'crossed' }), under = el('div');
      let shown = false;
      function open(turn: boolean) {
        const by = ring.won.point?.by, us = by === ring.us;
        const title = shown ? (kind === 'capitals' ? capitalOf(q) : q.name)
          : kind === 'capitals' ? `What is the capital of ${q.name}?` : kind === 'flags' ? 'Whose flag is this?' : 'Which country is this?';
        const about = kind === 'capitals' ? `Capital of ${q.name}` : ['what' in q ? q.what : `Capital: ${q.capital}`, kind === 'flags' ? alsoWears(q.id) : ''].filter(Boolean).join('. ');
        ring.table.open([el('p', { className: 'step', textContent: `${thing[0].toUpperCase()}${thing.slice(1)} ${at + 1} of ${ring.count}` }),
          object ?? ticket(q.name, shown ? capitalOf(q) : '', `${at + 1}`),
          ...(shown ? [stamp(at, kind === 'capitals' ? shortly(q) : q.name, `No. ${at + 1}`, us, us ? 'Yours' : by === undefined ? 'Missed' : ring.name(by))] : [])],
        [el('h2', { textContent: title }), ...(shown ? [el('p', { textContent: about }), first(ring)] : [...(ring.option === 'States and regions' && 'what' in q ? [el('p', { textContent: q.what })] : []), crossed]), under], turn);
      }
      return {
        ask: kind === 'capitals' ? 'Name the capital, then Enter' : kind === 'flags' ? askFlag(ring.option) : 'Name the country',
        auto: kind !== 'capitals', names: kind === 'flags' ? flagNames(ring.option) : undefined,
        draw(turn) {
          // Only a new page moves; the stamp comes down once.
          const fresh = turn || shown !== ring.shown;
          shown = ring.shown;
          crossed.replaceChildren(...ring.tried.map((id) => el('s', { textContent: tried(kind, id) })));
          under.replaceChildren(...ring.foot(`Name it before ${ring.other} does.`));
          if (fresh) open(turn);
        },
        enter(text) {
          if (kind === 'capitals') return sayCapital(text, ring);
          const c = kind === 'flags' ? readFlag(text, host, q, flagNames(ring.option)) : readCountry(text, host);
          if (c && ring.answer(c.id, c.name) !== 'no') host.clearInput();
        },
      };
    },
    recap(q, { won: { point }, us, name, host }) {
      const n = countries.indexOf(q as Country);
      return line(kind === 'outline' ? paper(host, q, n) : flagImage(q), q.name, kind === 'capitals' ? capitalOf(q) : '', point ? name(point.by) : '', point?.by === us);
    },
  };
}

export const capitalsDuel = quizDuel('capitals');
export const flagsDuel = quizDuel('flags');
export const outlineDuel = quizDuel('outline');
