// Over the border against a friend: the same trip for both, and whoever connects the two countries first gets the point.
import type { Arena } from '../arena';
import { THEM, US } from '../arena';
import { el } from '../dom';
import type { Rules } from '../duel';
import { allowance, fit, route, routePair } from '../rounds';
import { FITS, plural, readCountry, tripKey, tripPicture } from '../side';
import { byId, type Country } from '../world';

const TRIPS = 3;
export interface Trip { from: Country; to: Country; /** A shortest way, both ends included. */ way: string[] }
const need = (q: Trip) => q.way.length - 2;
export const most = (q: Trip) => allowance(need(q));
const through = (q: Trip, ids: string[]) => route(q.from.id, q.to.id, (id) => ids.includes(id));

/** An answer is everything you named, in one go: "FRA-DEU-POL". */
export const rules: Rules<Trip> = {
  deal(_, random) {
    const list: Trip[] = [];
    while (list.length < TRIPS) {
      const [from, to] = routePair(random);
      if (!list.some((t) => [t.from, t.to].some((c) => c === from || c === to))) list.push({ from, to, way: route(from.id, to.id)! });
    }
    return list;
  },
  print: (q) => `${q.from.id}-${q.to.id}`,
  prizes: () => ['trip'],
  time: () => 90_000,
  shown: 6000,
  tries: Infinity,
  judge(q, answer) {
    const ids = answer.split('-');
    return ids.length <= most(q) && through(q, ids) ? 'trip' : undefined;
  },
};

// The referee only hears of a complete way, so what you named is kept here, for when the page is reloaded.
const KEY = 'geografino.trip';
function named(key: string): string[] {
  try { const k = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return k?.key === key ? (k.ids as string[]).filter((id) => byId.has(id)) : []; } catch { return []; }
}
const keep = (key: string, ids: string[]) => { try { sessionStorage.setItem(KEY, JSON.stringify({ key, ids })); } catch { /* blocked storage */ } };
const forget = () => { try { sessionStorage.removeItem(KEY); } catch { /* blocked storage */ } };

const chips = (ids: string[], colour: (id: string) => string) => el('ul', { className: 'trail' }, ...ids.map((id) => {
  const li = el('li', { textContent: byId.get(id)!.name });
  li.style.setProperty('--c', colour(id));
  return li;
}));

export const routeDuel: Arena<Trip> = {
  rules,
  options: () => [{ id: 'trips', name: 'Open a room', text: `${TRIPS} trips over land` }],
  optionName: () => `${TRIPS} trips`,
  invite: 'You both get the same trip over land. Name countries in between; the first whose countries connect the two ends gets the point.',
  brief: (list) => `${list.length} trips, a minute and a half each. Any way over land will do, as long as you are first.`,
  play(ring) {
    const { host, q } = ring, { from, to } = q, key = `${ring.at}-${rules.print(q)}`, ids = named(key);
    const { ends, picture } = tripPicture(host, from, to, q.way);
    const how = new Map(ids.map((id) => [id, fit(from.id, to.id, id)]));
    let there = !!through(q, ids), said = false, sketch: SVGElement | undefined, sketched = '';
    const left = () => most(q) - ids.length;
    /** The way of whoever got there first. */
    const arrived = () => (ring.won.trip ? through(q, ring.won.trip.id.split('-')) : undefined);
    /** Drawn again only when there is something new on it. */
    function sketchNow() {
      const done = !ring.shown ? undefined : ring.won.trip?.by === ring.us ? 'won' : 'lost', now = `${ids.length}${done}`;
      if (now === sketched) { sketch!.querySelector('.new')?.classList.remove('new'); return sketch!; }
      sketched = now;
      return sketch = picture(ids.map((id) => ({ c: byId.get(id)!, fit: how.get(id)! })), done, arrived());
    }
    /** You arrived, or have no guesses left: tell the referee, once. Also after a reload, in case that came in between. */
    function settle() {
      if (said || !ring.can || (!there && left() > 0)) return;
      said = true;
      if (there) ring.answer(ids.join('-'), undefined, true); else ring.on();
    }
    function result(): Node[] {
      const w = ring.won.trip, ours = w?.by === ring.us, theirs = arrived(), best = theirs?.length === q.way.length;
      return [
        el('h2', { textContent: !w ? 'Nobody got there' : `${ours ? 'You' : ring.other} got there first` }),
        ...(theirs ? [el('p', { textContent: best ? 'The shortest way there is:' : `With ${plural(theirs.length - 2, 'country', 'countries')} in between:` }), chips(theirs.slice(1, -1), () => (ours ? US : THEM))] : []),
        ...(best ? [] : [el('p', { textContent: `The shortest way needs ${need(q)}, for example:` }), chips(q.way.slice(1, -1), () => FITS.on)]),
      ];
    }
    function draw(turn: boolean) {
      ring.table.open([el('p', { className: 'step', textContent: `Trip ${ring.at + 1} of ${ring.count}` }), sketchNow()], [
        ...(ring.shown ? result() : [
          el('h2', { textContent: `${from.name} to ${to.name}` }),
          el('p', { textContent: !there && !left() ? 'That was your last guess, and it is not a way yet.' : `Name the countries you would cross by land, in any order. ${need(q)} are enough.` }),
          ends, chips(ids, (id) => FITS[how.get(id)!])]),
        ...ring.foot(there ? `You made it. Was ${ring.other} faster?` : `Get there before ${ring.other}. ${plural(left(), 'guess', 'guesses')} left.`), ...(ring.shown ? [] : [tripKey()])], turn);
    }
    return {
      ask: 'Name a country on the way', auto: true, draw,
      enter(text) {
        if (there || !left()) return host.clearInput();
        const c = readCountry(text, host);
        if (!c) return;
        host.clearInput();
        if (c === from || c === to || ids.includes(c.id)) { host.flash(false); host.toast(`${c.name} is already there`); return; }
        const f = fit(from.id, to.id, c.id);
        ids.push(c.id);
        how.set(c.id, f);
        keep(key, ids);
        there = !!through(q, ids);
        host.flash(f !== 'off', FITS[f]);
        draw(false);
        settle();
      },
      tick: settle,
      close: forget,
    };
  },
  recap(q, { won, us, name }) {
    const w = won.trip, way = w && through(q, w.id.split('-'));
    return el('div', { className: 'recipe' }, el('span', {}, `${q.from.name} to ${q.to.name}`,
      el('em', { className: w ? '' : 'wrong', textContent: !w ? 'Nobody' : `${w.by === us ? 'You' : name(w.by)}: ${way!.slice(1, -1).map((id) => byId.get(id)!.name).join(', ')}` })));
  },
};
